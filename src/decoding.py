"""Configure RNNT decoding strategy on a loaded NeMo ASRModel.

NeMo 2.8.x API reference (verified against installed source):
  - greedy_batch / greedy:
      cfg.greedy.ngram_lm_model  -> path to .arpa or .nemo (NGramGPULanguageModel, GPU)
      cfg.greedy.ngram_lm_alpha  -> float
      cfg.greedy.boosting_tree   -> BoostingTreeModelConfig
      cfg.greedy.boosting_tree_alpha -> float
  - maes (beam):
      cfg.beam.ngram_lm_model    -> path to KenLM .bin (CPU)
      cfg.beam.ngram_lm_alpha    -> float
      (boosting tree NOT supported with maes)
"""

from __future__ import annotations

from pathlib import Path
from typing import Any, Optional

from omegaconf import OmegaConf, DictConfig


def apply_decoding(asr_model: Any, cfg: DictConfig) -> None:
    """Build and apply the RNNT decoding config from the pipeline config.

    Modifies the model in-place via asr_model.change_decoding_strategy().
    Safe to call multiple times (toggle fusion on/off by re-calling with
    different cfg).
    """
    strategy = cfg.decoding.strategy
    decoding_cfg = _build_decoding_cfg(cfg, strategy)
    asr_model.change_decoding_strategy(decoding_cfg)


def _build_decoding_cfg(cfg: DictConfig, strategy: str) -> DictConfig:
    # Start from the model's current decoding config as a baseline so we
    # preserve any model-specific defaults (e.g. max_symbols_per_step).
    # We do a deep copy so we never mutate the model's config.
    ngram_cfg = cfg.fusion.ngram
    boost_cfg = cfg.fusion.boosting

    if strategy in ("greedy_batch", "greedy"):
        overrides: dict = {"model_type": "rnnt", "strategy": strategy}

        greedy_overrides: dict = {}
        if ngram_cfg.enabled:
            model_path = str(ngram_cfg.model_path)
            if not Path(model_path).exists():
                raise FileNotFoundError(
                    f"N-gram model not found: {model_path}. "
                    "Run scripts/02_build_ngram.sh first."
                )
            greedy_overrides["ngram_lm_model"] = model_path
            greedy_overrides["ngram_lm_alpha"] = float(ngram_cfg.alpha)

        if boost_cfg.enabled:
            word_list = str(boost_cfg.word_list)
            if not Path(word_list).exists():
                raise FileNotFoundError(f"Boost word list not found: {word_list}")
            greedy_overrides["boosting_tree"] = {
                "key_phrases_file": word_list,
                "context_score": 0.2,
                "depth_scaling": 1.0,
                "unk_score": 0.0,
                "final_eos_score": 0.0,
                "score_per_phrase": 0.0,
                "use_triton": True,
                "uniform_weights": True,
            }
            greedy_overrides["boosting_tree_alpha"] = float(boost_cfg.weight)

        if greedy_overrides:
            overrides["greedy"] = greedy_overrides

    elif strategy == "maes":
        # maes uses KenLM CPU path; boosting tree not supported
        overrides = {
            "model_type": "rnnt",
            "strategy": "beam",
            "beam": {
                "search_type": "maes",
                "beam_size": int(ngram_cfg.beam_size),
            },
        }
        if ngram_cfg.enabled:
            model_path = str(ngram_cfg.model_path)
            if not Path(model_path).exists():
                raise FileNotFoundError(f"KenLM model not found: {model_path}")
            overrides["beam"]["ngram_lm_model"] = model_path
            overrides["beam"]["ngram_lm_alpha"] = float(ngram_cfg.alpha)
    else:
        overrides = {"model_type": "rnnt", "strategy": strategy}

    return OmegaConf.create(overrides)


# --------------------------------------------------------------------------- #
# Multi-LM decode-time stacking (federated / "share the LM, not the corpus")   #
# --------------------------------------------------------------------------- #
#
# Instead of merging corpora and training one ARPA, stack several independently
# trained n-gram LMs as separate fusion models, each with its own weight:
#
#     score = acoustic + sum_i  alpha_i * log P_i(token)
#
# Each LM is a standalone artifact (ARPA or .nemo); only the compiled LM is needed
# at decode time, never the training text. NeMo's RNNT greedy_batch computer holds
# `fusion_models` / `fusion_models_alpha` as plain lists iterated dynamically, so we
# let the config path build the first LM (+ optional boosting tree) and then append
# the rest. CUDA graph decoding must be OFF — the captured graph bakes a fixed model
# count and weights, so stacking/patching needs the eager path.
#
# IMPORTANT: every stacked LM must be built with the SAME model tokenizer (same
# vocab_size), since the GPU n-gram operates on token ids.

def _get_computer(asr_model: Any):
    return asr_model.decoding.decoding.decoding_computer


def _model_device(asr_model: Any):
    """The device the model (and hence its fusion models) lives on.

    The decoding computer does not expose a `.device`, so read it from the model
    parameters."""
    return next(asr_model.parameters()).device


def move_stack_to_device(asr_model: Any) -> None:
    """Place every stacked fusion model on the model device (handles the inference-mode
    subtlety inside NeMo's helper)."""
    _get_computer(asr_model)._move_fusion_models_to_device(_model_device(asr_model))


def load_ngram_lm(asr_model: Any, lm_path: str):
    """Load a standalone NGramGPULanguageModel (.arpa or .nemo) on the model's device,
    using the model's vocab. Use to build or edit a fusion stack."""
    from nemo.collections.asr.parts.submodules.ngram_lm import NGramGPULanguageModel

    if not Path(lm_path).exists():
        raise FileNotFoundError(f"n-gram LM not found: {lm_path}")
    computer = _get_computer(asr_model)
    vocab_size = getattr(computer, "_blank_index", None)
    if vocab_size is None:
        vocab_size = asr_model.tokenizer.vocab_size
    lm = NGramGPULanguageModel.from_file(lm_path=str(lm_path), vocab_size=vocab_size)
    lm.to(_model_device(asr_model))
    return lm


def apply_stacked_decoding(
    asr_model: Any,
    lm_specs: list[tuple[str, float]],
    boost_spec: Optional[tuple[str, float]] = None,
    strategy: str = "greedy_batch",
) -> dict:
    """Stack multiple independently-trained n-gram LMs as decode-time fusion models.

    Args:
        lm_specs:   [(lm_path, alpha), ...] — one or more n-gram LMs, no corpus merge.
        boost_spec: optional (word_list_path, weight) GPU boosting tree, stacked too.
        strategy:   "greedy_batch" | "greedy" (the GPU n-gram path).

    Returns dict with `fusion_models` (ordered labels), `alphas`, and `computer`
    (so callers can patch `computer.fusion_models_alpha[i]` live for sweeps).
    """
    if strategy not in ("greedy_batch", "greedy"):
        raise ValueError("stacking requires greedy_batch or greedy (GPU n-gram path)")
    if not lm_specs:
        raise ValueError("lm_specs must contain at least one (path, alpha)")
    for path, _ in lm_specs:
        if not Path(path).exists():
            raise FileNotFoundError(f"n-gram LM not found: {path}")

    # 1) First LM (+ optional boosting tree) via the normal config path, CUDA graph off.
    lm0_path, lm0_alpha = lm_specs[0]
    greedy: dict = {
        "ngram_lm_model": str(lm0_path),
        "ngram_lm_alpha": float(lm0_alpha),
        "use_cuda_graph_decoder": False,
    }
    labels = [f"ngram:{Path(lm0_path).name}"]
    if boost_spec is not None:
        bl, bw = boost_spec
        if not Path(bl).exists():
            raise FileNotFoundError(f"boost word list not found: {bl}")
        greedy["boosting_tree"] = {
            "key_phrases_file": str(bl), "context_score": 0.2, "depth_scaling": 1.0,
            "unk_score": 0.0, "final_eos_score": 0.0, "use_triton": True,
            "uniform_weights": True,
        }
        greedy["boosting_tree_alpha"] = float(bw)
        labels.append(f"boost:{Path(bl).name}")
    asr_model.change_decoding_strategy(
        OmegaConf.create({"model_type": "rnnt", "strategy": strategy, "greedy": greedy})
    )

    # 2) Append the remaining LMs as extra fusion models.
    computer = _get_computer(asr_model)
    for path, alpha in lm_specs[1:]:
        computer.fusion_models.append(load_ngram_lm(asr_model, path))
        computer.fusion_models_alpha.append(float(alpha))
        labels.append(f"ngram:{Path(path).name}")
    if len(lm_specs) > 1:
        move_stack_to_device(asr_model)

    return {
        "fusion_models": labels,
        "alphas": list(computer.fusion_models_alpha),
        "computer": computer,
    }

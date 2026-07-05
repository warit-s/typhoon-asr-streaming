"""Load and validate pipeline config from YAML, merging base + model-specific overrides."""

from __future__ import annotations

import os
from pathlib import Path
from typing import Any

from omegaconf import OmegaConf, DictConfig

_BASE = Path(__file__).parent.parent / "configs" / "base.yaml"

_REQUIRED_KEYS = [
    "model.source",
    "model.type",
    "decoding.strategy",
    "normalization.profile",
    "eval.dataset",
    "eval.split",
    "eval.audio_column",
    "eval.text_column",
]

_VALID_STRATEGIES = {"greedy_batch", "greedy", "maes", "beam"}
_VALID_BACKENDS = {"ngpu_lm", "kenlm"}


def load_config(override_yaml: str | Path | None = None) -> DictConfig:
    """Return merged config (base + optional model-specific overrides).

    Args:
        override_yaml: Path to a model-specific YAML (e.g. configs/typhoon.yaml).
                       When None, returns the base config unchanged.
    """
    cfg = OmegaConf.load(_BASE)
    if override_yaml is not None:
        override = OmegaConf.load(override_yaml)
        cfg = OmegaConf.merge(cfg, override)

    _validate(cfg)
    return cfg


def _validate(cfg: DictConfig) -> None:
    errors: list[str] = []

    for key in _REQUIRED_KEYS:
        try:
            val = OmegaConf.select(cfg, key)
            if val is None:
                errors.append(f"Required key '{key}' is null")
        except Exception:
            errors.append(f"Required key '{key}' is missing")

    strategy = OmegaConf.select(cfg, "decoding.strategy")
    if strategy not in _VALID_STRATEGIES:
        errors.append(f"decoding.strategy must be one of {_VALID_STRATEGIES}, got '{strategy}'")

    backend = OmegaConf.select(cfg, "fusion.ngram.backend")
    if backend not in _VALID_BACKENDS:
        errors.append(f"fusion.ngram.backend must be one of {_VALID_BACKENDS}, got '{backend}'")

    # kenlm backend requires maes strategy
    ngram_enabled = OmegaConf.select(cfg, "fusion.ngram.enabled")
    if ngram_enabled and backend == "kenlm" and strategy != "maes":
        errors.append("fusion.ngram.backend='kenlm' requires decoding.strategy='maes'")

    # ngpu_lm backend requires greedy_batch or greedy strategy
    if ngram_enabled and backend == "ngpu_lm" and strategy not in {"greedy_batch", "greedy"}:
        errors.append("fusion.ngram.backend='ngpu_lm' requires decoding.strategy in {greedy_batch, greedy}")

    # boosting not supported with maes
    boost_enabled = OmegaConf.select(cfg, "fusion.boosting.enabled")
    if boost_enabled and strategy == "maes":
        errors.append("fusion.boosting is not supported with decoding.strategy='maes'")

    if errors:
        raise ValueError("Config validation failed:\n" + "\n".join(f"  - {e}" for e in errors))

"""Build a KenLM n-gram model tokenized with the ASR model's own tokenizer.

Flow:
  1. Normalize corpus with the model's normalization profile.
  2. Tokenize each line using the model's tokenizer (the same encoding NeMo uses).
  3. Call NeMo's train_kenlm.py via subprocess (requires KenLM lmplz/build_binary binaries).
  4. Emit .arpa + optional .bin; the .arpa can be loaded directly by NGramGPULanguageModel.

Contamination guard: aborts if any TVSpeech reference sentence appears in the corpus.
"""

from __future__ import annotations

import hashlib
import os
import subprocess
import sys
import tempfile
from pathlib import Path
from typing import Any, Optional

from omegaconf import DictConfig

from src.normalize import normalize

_NEMO_TRAIN_KENLM = (
    Path(__file__).parent.parent.parent / "NeMo" /
    "scripts" / "asr_language_modeling" / "ngram_lm" / "train_kenlm.py"
)


def build_ngram(
    cfg: DictConfig,
    corpus_paths: list[str],
    model_source: str,
    order: int,
    out_path: str,
    kenlm_bin_path: str,
    contamination_check_path: Optional[str] = None,
    skip_contamination_check: bool = False,
) -> Path:
    """Build a KenLM n-gram artifact for the given model and corpus.

    Args:
        cfg: Pipeline config (used for normalization profile).
        corpus_paths: List of paths to plaintext corpus files (one sentence per line).
        model_source: NeMo model source (HF id or .nemo path) — used by train_kenlm.py
                      to load the correct tokenizer.
        order: N-gram order (e.g. 4).
        out_path: Destination path for the binary KenLM model (e.g. data/ngram/model.bin).
                  The .arpa intermediate is also preserved as <out_path>.arpa.
        kenlm_bin_path: Path to the KenLM bin/ directory containing lmplz + build_binary.
        contamination_check_path: Optional path to a file of held-out reference sentences.
                                  Build is aborted if any overlap is detected.

    Returns:
        Path to the built .arpa file (loadable by NGramGPULanguageModel.from_file).
    """
    out_path = Path(out_path)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    arpa_path = out_path.with_suffix(".arpa")

    profile = cfg.normalization.profile

    # 1. Normalize corpus
    normalized_lines = _load_and_normalize(corpus_paths, profile)

    # 2. Contamination guard (skip when deliberately using test data, e.g. closed ablation)
    if contamination_check_path is not None and not skip_contamination_check:
        _check_contamination(normalized_lines, contamination_check_path, profile)
    elif skip_contamination_check:
        print("[ngram_build] Contamination check SKIPPED (intentional closed-set condition).")

    # 3. Write normalized corpus to a temp file for train_kenlm.py
    with tempfile.NamedTemporaryFile(mode="w", suffix=".txt", encoding="utf-8", delete=False) as tmp:
        tmp.write("\n".join(normalized_lines))
        tmp_path = tmp.name

    try:
        _run_train_kenlm(
            nemo_model_file=model_source,
            train_path=tmp_path,
            kenlm_model_file=str(out_path),
            ngram_length=order,
            kenlm_bin_path=kenlm_bin_path,
        )
    finally:
        os.unlink(tmp_path)

    # train_kenlm.py produces <out_path>.tmp.arpa then builds binary at <out_path>
    # and preserves arpa at <out_path>.arpa when preserve_arpa=True.
    # We use preserve_arpa=True so NGramGPULanguageModel can load it directly.
    print(f"[ngram_build] Artifact written: {arpa_path}")
    return arpa_path


def _load_and_normalize(corpus_paths: list[str], profile: str) -> list[str]:
    lines: list[str] = []
    for path in corpus_paths:
        with open(path, encoding="utf-8") as f:
            for line in f:
                line = line.strip()
                if line:
                    lines.append(normalize(line, profile))
    return lines


def _check_contamination(corpus_lines: list[str], ref_path: str, profile: str) -> None:
    """Abort if any reference sentence from the benchmark appears in the corpus."""
    ref_hashes: set[str] = set()
    with open(ref_path, encoding="utf-8") as f:
        for line in f:
            line = line.strip()
            if line:
                norm = normalize(line, profile)
                ref_hashes.add(hashlib.md5(norm.encode()).hexdigest())

    corpus_hashes = {hashlib.md5(l.encode()).hexdigest() for l in corpus_lines}
    overlap = ref_hashes & corpus_hashes
    if overlap:
        raise RuntimeError(
            f"CONTAMINATION DETECTED: {len(overlap)} benchmark sentences found in the training corpus. "
            "Remove them before building the n-gram model."
        )
    print(f"[ngram_build] Contamination check passed ({len(corpus_lines)} corpus lines vs "
          f"{len(ref_hashes)} reference sentences).")


def _run_train_kenlm(
    nemo_model_file: str,
    train_path: str,
    kenlm_model_file: str,
    ngram_length: int,
    kenlm_bin_path: str,
) -> None:
    script = str(_NEMO_TRAIN_KENLM)
    if not Path(script).exists():
        raise FileNotFoundError(
            f"train_kenlm.py not found at {script}. "
            "Set NEMO_TRAIN_KENLM env variable to override."
        )
    script = os.environ.get("NEMO_TRAIN_KENLM", script)

    cmd = [
        sys.executable, script,
        f"nemo_model_file={nemo_model_file}",
        f"train_paths=[{train_path}]",
        f"kenlm_model_file={kenlm_model_file}",
        f"ngram_length={ngram_length}",
        f"kenlm_bin_path={kenlm_bin_path}",
        "preserve_arpa=True",
        "save_nemo=False",
    ]
    print(f"[ngram_build] Running: {' '.join(cmd)}")
    result = subprocess.run(cmd, check=True)

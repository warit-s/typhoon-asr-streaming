"""Phrase boosting helpers.

The word list (one phrase per line, UTF-8) is model-portable.
The compiled GPUBoostingTreeModel is model-specific (BPE tokens differ per model).

NeMo 2.8.x:  GPUBoostingTreeModel.from_config(boosting_cfg, tokenizer=model.tokenizer)
is called automatically inside RNNTDecoding when decoding_cfg.greedy.boosting_tree is set.
These helpers handle the word-list file and live-recompile path for the demo.
"""

from __future__ import annotations

from pathlib import Path
from typing import Any, Optional


def load_word_list(path: str) -> list[str]:
    """Read phrase boost list, stripping comments and blank lines."""
    phrases: list[str] = []
    with open(path, encoding="utf-8") as f:
        for line in f:
            line = line.strip()
            if line and not line.startswith("#"):
                phrases.append(line)
    return phrases


def save_word_list(phrases: list[str], path: str) -> None:
    """Write phrases to a word list file (overwrites)."""
    Path(path).parent.mkdir(parents=True, exist_ok=True)
    with open(path, "w", encoding="utf-8") as f:
        for phrase in phrases:
            f.write(phrase + "\n")


def append_phrases(new_phrases: list[str], path: str) -> list[str]:
    """Append new phrases to an existing word list; return the full updated list."""
    existing = load_word_list(path) if Path(path).exists() else []
    combined = list(dict.fromkeys(existing + new_phrases))  # dedup, preserve order
    save_word_list(combined, path)
    return combined


def build_boosting_cfg(word_list_path: str, weight: float) -> dict:
    """Return a dict suitable for OmegaConf.create() as the boosting_tree config.

    The actual GPUBoostingTreeModel is compiled inside NeMo's RNNTDecoding when
    change_decoding_strategy() is called — we just supply the config here.
    """
    if not Path(word_list_path).exists():
        raise FileNotFoundError(f"Boost word list not found: {word_list_path}")
    return {
        "boosting_tree": {
            "key_phrases_file": str(word_list_path),
            "context_score": 1.0,
            "depth_scaling": 2.0,
            "unk_score": 0.0,
            "final_eos_score": 1.0,
            "score_per_phrase": 0.0,
            "use_triton": True,
            "uniform_weights": False,
        },
        "boosting_tree_alpha": float(weight),
    }

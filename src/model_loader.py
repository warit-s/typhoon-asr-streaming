"""Load a NeMo ASRModel from config; expose the model's own tokenizer."""

from __future__ import annotations

from pathlib import Path
from typing import Tuple, Any

import torch
from omegaconf import DictConfig

import nemo.collections.asr as nemo_asr


def load_model(cfg: DictConfig) -> Tuple[Any, Any]:
    """Load ASR model and return (asr_model, tokenizer).

    Supports:
      - HuggingFace model id (e.g. "typhoon-ai/typhoon-asr-realtime")
      - Local .nemo path

    The tokenizer is always the model's own tokenizer — never a separately
    instantiated one — so n-gram builds and boosting stay in sync.
    """
    source: str = cfg.model.source
    device = "cuda" if torch.cuda.is_available() else "cpu"

    if source.endswith(".nemo") or Path(source).exists():
        model = nemo_asr.models.ASRModel.restore_from(
            restore_path=source, map_location=torch.device(device)
        )
    else:
        model = nemo_asr.models.ASRModel.from_pretrained(
            model_name=source, map_location=torch.device(device)
        )

    model.eval()

    # Apply streaming context size if specified in config
    streaming_cfg = cfg.model.streaming
    if streaming_cfg.att_context_size is not None:
        _apply_streaming_context(model, streaming_cfg.att_context_size)

    tokenizer = getattr(model, "tokenizer", None)
    return model, tokenizer


def _apply_streaming_context(model: Any, att_context_size: Any) -> None:
    """Set attention context size on the encoder for streaming inference."""
    encoder = getattr(model, "encoder", None)
    if encoder is None:
        return
    set_fn = getattr(encoder, "set_default_att_context_size", None)
    if callable(set_fn):
        set_fn(att_context_size)
    elif hasattr(encoder, "att_context_size"):
        encoder.att_context_size = att_context_size

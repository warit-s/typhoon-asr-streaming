"""Lazy access to the reusable Typhoon ASR engine."""

from __future__ import annotations

from importlib import import_module
from typing import Any

_engine: Any | None = None


def load_engine() -> tuple[Any, Any, dict[str, Any]]:
    """Load ASR classes from the demo package without mutating import paths."""

    global _engine
    asr_engine = import_module("demo.asr_engine")

    if _engine is None:
        _engine = asr_engine.StreamingASR()

    return (
        _engine,
        asr_engine.StreamingSession,
        {
            "models": asr_engine.MODELS,
            "latencies": asr_engine.LATENCY_TO_CHUNK,
        },
    )

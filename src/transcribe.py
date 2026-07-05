"""Offline and streaming (chunked) inference with latency/RTF measurement."""

from __future__ import annotations

import time
from typing import Any

import numpy as np
import torch

_TARGET_SR = 16_000  # Hz — NeMo ASR models expect 16 kHz mono


def transcribe(
    audio: np.ndarray | str,
    asr_model: Any,
    sample_rate: int = _TARGET_SR,
    mode: str = "offline",
    chunk_ms: int = 1000,
) -> dict:
    """Transcribe audio and return text + timing metrics.

    Args:
        audio: numpy array (float32, mono, sample_rate) OR path to audio file.
        asr_model: Loaded NeMo ASRModel with decoding already configured.
        sample_rate: Sample rate of the audio array (ignored when audio is a path).
        mode: "offline" — transcribe the whole clip at once.
              "streaming" — process in chunk_ms chunks (simulates streaming).
        chunk_ms: Chunk length in ms for streaming mode.

    Returns:
        {
            "text": transcribed string,
            "latency_ms": wall-clock ms for the transcription call,
            "rtf": real-time factor (latency / audio_duration),
            "audio_duration_s": duration of the input audio,
        }
    """
    import librosa

    if isinstance(audio, str):
        audio, sample_rate = librosa.load(audio, sr=_TARGET_SR, mono=True)

    audio = _resample_if_needed(audio, sample_rate)
    audio_duration_s = len(audio) / _TARGET_SR

    if mode == "offline":
        text, latency_ms = _transcribe_offline(audio, asr_model)
    elif mode == "streaming":
        text, latency_ms = _transcribe_streaming(audio, asr_model, chunk_ms)
    else:
        raise ValueError(f"mode must be 'offline' or 'streaming', got '{mode}'")

    rtf = (latency_ms / 1000.0) / audio_duration_s if audio_duration_s > 0 else float("inf")

    return {
        "text": text,
        "latency_ms": latency_ms,
        "rtf": rtf,
        "audio_duration_s": audio_duration_s,
    }


def _resample_if_needed(audio: np.ndarray, sr: int) -> np.ndarray:
    if sr == _TARGET_SR:
        return audio
    import librosa
    return librosa.resample(audio, orig_sr=sr, target_sr=_TARGET_SR)


def _transcribe_offline(audio: np.ndarray, model: Any) -> tuple[str, float]:
    """Transcribe whole clip; return (text, latency_ms)."""
    # NeMo transcribe() accepts a list of numpy arrays (float32, 1-D, 16 kHz)
    t0 = time.perf_counter()
    results = model.transcribe([audio])
    latency_ms = (time.perf_counter() - t0) * 1000.0

    text = _extract_text(results[0])
    return text, latency_ms


def _transcribe_streaming(audio: np.ndarray, model: Any, chunk_ms: int) -> tuple[str, float]:
    """Simulate streaming by feeding fixed-size chunks.

    Returns the final full-sequence hypothesis and total wall-clock time.
    The model must already have streaming enabled (att_context_size set).
    """
    chunk_samples = int(_TARGET_SR * chunk_ms / 1000)
    chunks = [
        audio[i : i + chunk_samples]
        for i in range(0, len(audio), chunk_samples)
        if len(audio[i : i + chunk_samples]) > 0
    ]

    t0 = time.perf_counter()
    texts: list[str] = []
    for chunk in chunks:
        results = model.transcribe([chunk])
        texts.append(_extract_text(results[0]))
    latency_ms = (time.perf_counter() - t0) * 1000.0

    # For streaming, concatenate chunk transcripts as the running hypothesis
    return "".join(texts), latency_ms


def _extract_text(result: Any) -> str:
    """Unwrap NeMo transcription result to a plain string."""
    if isinstance(result, str):
        return result
    if hasattr(result, "text"):
        return result.text
    if hasattr(result, "hypotheses") and result.hypotheses:
        return result.hypotheses[0].text
    return str(result)

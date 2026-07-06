"""LiveKit Agents STT adapter for Typhoon streaming ASR.

LiveKit's standard transport is WebRTC media plus text streams. This adapter
lets a LiveKit AgentSession consume LiveKit microphone AudioFrame objects with
the normal STT plugin interface and publish transcripts through LiveKit's
standard `lk.transcription` text stream path.
"""

from __future__ import annotations

import asyncio
import time
import uuid
from typing import Any, Iterable

import numpy as np
from livekit import rtc
from livekit.agents import stt
from livekit.agents.types import (
    DEFAULT_API_CONNECT_OPTIONS,
    NOT_GIVEN,
    APIConnectOptions,
    NotGivenOr,
)
from livekit.agents.utils import AudioBuffer
from .asr_runtime import load_engine

DEFAULT_MODEL = "typhoon-asr-streaming-115m"
DEFAULT_LATENCY_MS = 1040
DEFAULT_LANGUAGE = "th"

_model_lock = asyncio.Lock()


def _split_terms(terms: str | Iterable[str] | None) -> list[str]:
    if terms is None:
        return []
    if isinstance(terms, str):
        raw = terms.replace(",", "\n").splitlines()
    else:
        raw = [str(term) for term in terms]
    return [term.strip() for term in raw if term.strip()]


def _frame_to_mono_float(frame: rtc.AudioFrame) -> tuple[int, np.ndarray]:
    data = np.frombuffer(frame.data, dtype=np.int16).astype(np.float32) / 32768.0
    channels = max(1, int(getattr(frame, "num_channels", 1)))
    if channels > 1:
        data = data.reshape(-1, channels).mean(axis=1)
    return int(frame.sample_rate), data


def _iter_frames(buffer: AudioBuffer) -> Iterable[rtc.AudioFrame]:
    if isinstance(buffer, rtc.AudioFrame):
        yield buffer
        return
    if isinstance(buffer, (list, tuple)):
        for frame in buffer:
            if isinstance(frame, rtc.AudioFrame):
                yield frame
        return
    if hasattr(buffer, "frames"):
        for frame in buffer.frames:
            if isinstance(frame, rtc.AudioFrame):
                yield frame


class TyphoonSTT(stt.STT):
    """Typhoon ASR as a LiveKit Agents streaming STT plugin."""

    def __init__(
        self,
        *,
        model: str = DEFAULT_MODEL,
        latency_ms: int = DEFAULT_LATENCY_MS,
        steering: bool = False,
        terms: str | Iterable[str] | None = None,
        alpha: float = 1.0,
        language: str = DEFAULT_LANGUAGE,
    ) -> None:
        super().__init__(
            capabilities=stt.STTCapabilities(
                streaming=True,
                interim_results=True,
                keyterms=True,
            )
        )
        self._model = model
        self._latency_ms = latency_ms
        self._steering = steering
        self._terms = _split_terms(terms)
        self._session_keyterms: list[str] = []
        self._alpha = float(alpha)
        self._language = language

    @property
    def model(self) -> str:
        return self._model

    @property
    def provider(self) -> str:
        return "typhoon"

    def update_options(
        self,
        *,
        model: str | None = None,
        latency_ms: int | None = None,
        steering: bool | None = None,
        terms: str | Iterable[str] | None = None,
        alpha: float | None = None,
        language: str | None = None,
    ) -> None:
        if model is not None:
            self._model = model
        if latency_ms is not None:
            self._latency_ms = latency_ms
        if steering is not None:
            self._steering = steering
        if terms is not None:
            self._terms = _split_terms(terms)
        if alpha is not None:
            self._alpha = float(alpha)
        if language is not None:
            self._language = language

    def _update_session_keyterms(self, keyterms: list[str]) -> None:
        self._session_keyterms = _split_terms(keyterms)

    def _terms_text(self) -> str:
        deduped = dict.fromkeys([*self._terms, *self._session_keyterms])
        return "\n".join(deduped)

    def _create_session(self) -> Any:
        engine, streaming_session_cls, meta = load_engine()
        if self._model not in meta["models"]:
            raise ValueError(
                f"Unknown Typhoon ASR model '{self._model}'. "
                f"Available models: {', '.join(meta['models'])}"
            )
        if self._latency_ms not in meta["latencies"]:
            raise ValueError(
                f"Unsupported latency {self._latency_ms}. "
                f"Available latencies: {', '.join(map(str, meta['latencies']))}"
            )

        return streaming_session_cls(
            engine=engine,
            model_key=self._model,
            latency_ms=self._latency_ms,
            steering=self._steering or bool(self._session_keyterms),
            terms_text=self._terms_text(),
            alpha=self._alpha,
        )

    async def _recognize_impl(
        self,
        buffer: AudioBuffer,
        *,
        language: NotGivenOr[str] = NOT_GIVEN,
        conn_options: APIConnectOptions = DEFAULT_API_CONNECT_OPTIONS,
    ) -> stt.SpeechEvent:
        request_id = f"typhoon_{uuid.uuid4().hex[:24]}"
        text = ""
        async with _model_lock:
            session = self._create_session()
            for frame in _iter_frames(buffer):
                sample_rate, samples = _frame_to_mono_float(frame)
                text = await asyncio.to_thread(session.add_audio, sample_rate, samples)
            text = await asyncio.to_thread(session.finalize)

        return stt.SpeechEvent(
            type=stt.SpeechEventType.FINAL_TRANSCRIPT,
            request_id=request_id,
            alternatives=[
                stt.SpeechData(
                    language=self._language if language is NOT_GIVEN else str(language),
                    text=text or "",
                    start_time=0.0,
                    end_time=session.audio_s,
                    confidence=0.0,
                )
            ],
        )

    def stream(
        self,
        *,
        language: NotGivenOr[str] = NOT_GIVEN,
        conn_options: APIConnectOptions = DEFAULT_API_CONNECT_OPTIONS,
    ) -> stt.RecognizeStream:
        return TyphoonRecognizeStream(self, language=language, conn_options=conn_options)

    async def aclose(self) -> None:
        return None

    def prewarm(self) -> None:
        engine, _, _ = load_engine()
        engine.get_model(self._model)


class TyphoonRecognizeStream(stt.RecognizeStream):
    def __init__(
        self,
        typhoon_stt: TyphoonSTT,
        *,
        language: NotGivenOr[str],
        conn_options: APIConnectOptions,
    ) -> None:
        super().__init__(stt=typhoon_stt, conn_options=conn_options)
        self._typhoon_stt = typhoon_stt
        self._language = language
        self._request_id = f"typhoon_{uuid.uuid4().hex[:24]}"

    async def _run(self) -> None:
        async with _model_lock:
            await self._run_locked()

    async def _run_locked(self) -> None:
        session = None
        last_text = ""
        speech_started = False
        last_usage_audio_s = 0.0
        last_usage_at = time.perf_counter()

        async for item in self._input_ch:
            if isinstance(item, self._FlushSentinel):
                if session is not None:
                    final_text = await asyncio.to_thread(session.finalize)
                    await self._emit_final(final_text or last_text, session.audio_s)
                    await self._emit_usage(max(0.0, session.audio_s - last_usage_audio_s))
                if speech_started:
                    self._event_ch.send_nowait(
                        stt.SpeechEvent(type=stt.SpeechEventType.END_OF_SPEECH)
                    )
                session = None
                last_text = ""
                speech_started = False
                last_usage_audio_s = 0.0
                continue

            if session is None:
                session = self._typhoon_stt._create_session()
                speech_started = True
                self._event_ch.send_nowait(
                    stt.SpeechEvent(type=stt.SpeechEventType.START_OF_SPEECH)
                )

            sample_rate, samples = _frame_to_mono_float(item)
            text = await asyncio.to_thread(session.add_audio, sample_rate, samples)
            if text and text != last_text:
                last_text = text
                self._event_ch.send_nowait(
                    stt.SpeechEvent(
                        type=stt.SpeechEventType.INTERIM_TRANSCRIPT,
                        request_id=self._request_id,
                        alternatives=[self._speech_data(text, session.audio_s)],
                    )
                )

            now = time.perf_counter()
            if now - last_usage_at >= 5.0:
                await self._emit_usage(max(0.0, session.audio_s - last_usage_audio_s))
                last_usage_audio_s = session.audio_s
                last_usage_at = now

        if session is not None:
            final_text = await asyncio.to_thread(session.finalize)
            await self._emit_final(final_text or last_text, session.audio_s)
            await self._emit_usage(max(0.0, session.audio_s - last_usage_audio_s))
            if speech_started:
                self._event_ch.send_nowait(stt.SpeechEvent(type=stt.SpeechEventType.END_OF_SPEECH))

    def _speech_data(self, text: str, audio_s: float) -> stt.SpeechData:
        language = self._typhoon_stt._language if self._language is NOT_GIVEN else str(self._language)
        return stt.SpeechData(
            language=language,
            text=text,
            start_time=0.0,
            end_time=audio_s,
            confidence=0.0,
        )

    async def _emit_final(self, text: str, audio_s: float) -> None:
        if not text:
            return
        self._event_ch.send_nowait(
            stt.SpeechEvent(
                type=stt.SpeechEventType.FINAL_TRANSCRIPT,
                request_id=self._request_id,
                alternatives=[self._speech_data(text, audio_s)],
            )
        )

    async def _emit_usage(self, audio_s: float) -> None:
        if audio_s <= 0:
            return
        self._event_ch.send_nowait(
            stt.SpeechEvent(
                type=stt.SpeechEventType.RECOGNITION_USAGE,
                request_id=self._request_id,
                recognition_usage=stt.RecognitionUsage(audio_duration=audio_s),
            )
        )

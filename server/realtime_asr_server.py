"""OpenAI Realtime-compatible WebSocket server for Typhoon streaming ASR.

The transport follows the Realtime API event style:

- client -> server: session.update
- client -> server: input_audio_buffer.append with base64 PCM16 audio
- client -> server: input_audio_buffer.commit
- server -> client: conversation.item.input_audio_transcription.delta/completed

Typhoon-specific decoding controls live under session.typhoon so the standard
audio/transcription envelope stays familiar to clients already built for the
OpenAI Realtime API.
"""

from __future__ import annotations

import asyncio
import base64
import json
import time
import uuid
from dataclasses import dataclass, field
from typing import Any

import numpy as np
from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.responses import JSONResponse
from .asr_runtime import load_engine

DEFAULT_MODEL = "typhoon-asr-streaming-115m"
DEFAULT_LATENCY_MS = 1040
DEFAULT_SAMPLE_RATE = 24_000

app = FastAPI(title="Typhoon ASR Realtime Server")

_model_lock = asyncio.Lock()


class RealtimeProtocolError(Exception):
    """Recoverable client/protocol error that should be sent as an error event."""

    def __init__(self, code: str, message: str, param: str | None = None) -> None:
        super().__init__(message)
        self.code = code
        self.message = message
        self.param = param


def _event_id(prefix: str) -> str:
    return f"{prefix}_{uuid.uuid4().hex[:24]}"


def _now_ms() -> int:
    return int(time.time() * 1000)


def _base_session(model: str = DEFAULT_MODEL) -> dict[str, Any]:
    return {
        "id": f"sess_{uuid.uuid4().hex[:24]}",
        "object": "realtime.session",
        "type": "transcription",
        "model": model,
        "audio": {
            "input": {
                "format": {"type": "audio/pcm", "rate": DEFAULT_SAMPLE_RATE},
                "transcription": {"model": model, "language": "th"},
                "turn_detection": None,
            }
        },
        "typhoon": {
            "latency_ms": DEFAULT_LATENCY_MS,
            "steering": False,
            "terms": [],
            "alpha": 1.0,
        },
    }


def _deep_merge(base: dict[str, Any], patch: dict[str, Any]) -> dict[str, Any]:
    merged = dict(base)
    for key, value in patch.items():
        if isinstance(value, dict) and isinstance(merged.get(key), dict):
            merged[key] = _deep_merge(merged[key], value)
        else:
            merged[key] = value
    return merged


def _get_nested(data: dict[str, Any], path: tuple[str, ...], default: Any = None) -> Any:
    cur: Any = data
    for key in path:
        if not isinstance(cur, dict) or key not in cur:
            return default
        cur = cur[key]
    return cur


def _parse_terms(value: Any) -> str:
    if value is None:
        return ""
    if isinstance(value, list):
        return "\n".join(str(v).strip() for v in value if str(v).strip())
    return str(value)


def _decode_pcm16_base64(audio_b64: Any) -> np.ndarray:
    if not isinstance(audio_b64, str) or not audio_b64:
        raise RealtimeProtocolError(
            "invalid_audio", "input_audio_buffer.append requires a non-empty audio field.", "audio"
        )
    try:
        raw = base64.b64decode(audio_b64, validate=True)
    except Exception as exc:
        raise RealtimeProtocolError("invalid_audio", "Audio must be valid base64 PCM16.", "audio") from exc
    if len(raw) % 2 != 0:
        raise RealtimeProtocolError("invalid_audio", "PCM16 audio byte length must be even.", "audio")
    return np.frombuffer(raw, dtype="<i2")


def _text_delta(previous: str, current: str) -> str:
    if not current or current == previous:
        return ""
    if current.startswith(previous):
        return current[len(previous) :]
    return current


@dataclass
class RealtimeConnection:
    websocket: WebSocket
    session: dict[str, Any]
    item_id: str = field(default_factory=lambda: f"item_{uuid.uuid4().hex[:24]}")
    content_index: int = 0
    asr_session: Any | None = None
    last_text: str = ""
    _owns_model_lock: bool = False

    async def send(self, event: dict[str, Any]) -> None:
        event.setdefault("event_id", _event_id("event"))
        await self.websocket.send_text(json.dumps(event, ensure_ascii=False))

    async def send_error(self, code: str, message: str, param: str | None = None) -> None:
        await self.send(
            {
                "type": "error",
                "error": {
                    "type": "invalid_request_error",
                    "code": code,
                    "message": message,
                    "param": param,
                },
            }
        )

    async def update_session(self, patch: dict[str, Any]) -> None:
        requested = patch.get("session", patch)
        if not isinstance(requested, dict):
            raise RealtimeProtocolError("invalid_event", "session.update requires a session object.", "session")
        self.session = _deep_merge(self.session, requested)

        session_type = self.session.get("type")
        if session_type != "transcription":
            raise RealtimeProtocolError(
                "unsupported_session",
                'Only transcription sessions are supported by this server.',
                "session.type",
            )

        input_format = _get_nested(self.session, ("audio", "input", "format", "type"), "audio/pcm")
        if input_format != "audio/pcm":
            raise RealtimeProtocolError(
                "unsupported_audio_format",
                'Only audio.input.format.type="audio/pcm" is supported.',
                "session.audio.input.format.type",
            )

        await self.send({"type": "session.updated", "session": self.session})

    async def append_audio(self, event: dict[str, Any]) -> None:
        await self._ensure_asr_session()
        samples = _decode_pcm16_base64(event.get("audio"))
        sample_rate = int(_get_nested(self.session, ("audio", "input", "format", "rate"), DEFAULT_SAMPLE_RATE))

        text = await asyncio.to_thread(self.asr_session.add_audio, sample_rate, samples)
        await self._send_transcript_update(text, done=False)

    async def commit_audio(self) -> None:
        await self._ensure_asr_session()
        await self.send(
            {
                "type": "input_audio_buffer.committed",
                "item_id": self.item_id,
                "previous_item_id": None,
            }
        )
        text = await asyncio.to_thread(self.asr_session.finalize)
        await self._send_transcript_update(text, done=True)

    async def clear_audio(self) -> None:
        await self.send({"type": "input_audio_buffer.cleared"})

    async def _ensure_asr_session(self) -> None:
        if self.asr_session is not None:
            return
        if _model_lock.locked():
            raise RealtimeProtocolError(
                "server_busy",
                "This preview server supports one active ASR stream per worker because NeMo decoding config is model-global.",
            )
        await _model_lock.acquire()
        self._owns_model_lock = True

        try:
            engine, streaming_session_cls, meta = load_engine()
            model = (
                _get_nested(self.session, ("audio", "input", "transcription", "model"))
                or self.session.get("model")
                or DEFAULT_MODEL
            )
            if model not in meta["models"]:
                raise RealtimeProtocolError(
                    "unsupported_model",
                    f"Unknown model '{model}'. Available models: {', '.join(meta['models'])}.",
                    "session.audio.input.transcription.model",
                )

            typhoon = self.session.get("typhoon") or {}
            latency_ms = int(typhoon.get("latency_ms") or DEFAULT_LATENCY_MS)
            if latency_ms not in meta["latencies"]:
                raise RealtimeProtocolError(
                    "unsupported_latency",
                    f"Unsupported latency {latency_ms}. Available latencies: {', '.join(map(str, meta['latencies']))}.",
                    "session.typhoon.latency_ms",
                )

            self.asr_session = streaming_session_cls(
                engine=engine,
                model_key=model,
                latency_ms=latency_ms,
                steering=bool(typhoon.get("steering")),
                terms_text=_parse_terms(typhoon.get("terms")),
                alpha=float(typhoon.get("alpha", 1.0)),
            )
        except Exception:
            self.release()
            raise
        await self.send(
            {
                "type": "conversation.item.created",
                "previous_item_id": None,
                "item": {
                    "id": self.item_id,
                    "object": "realtime.item",
                    "type": "message",
                    "status": "in_progress",
                    "role": "user",
                    "content": [{"type": "input_audio", "transcript": ""}],
                },
            }
        )

    async def _send_transcript_update(self, text: str, done: bool) -> None:
        text = text or ""
        delta = _text_delta(self.last_text, text)
        self.last_text = text

        if delta:
            await self.send(
                {
                    "type": "conversation.item.input_audio_transcription.delta",
                    "item_id": self.item_id,
                    "content_index": self.content_index,
                    "delta": delta,
                    "transcript": text,
                }
            )

        if self.asr_session is not None:
            await self.send(
                {
                    "type": "typhoon.metrics",
                    "item_id": self.item_id,
                    "audio_seconds": self.asr_session.audio_s,
                    "first_token_seconds": self.asr_session.first_token_s,
                    "rtf": self.asr_session.rtf,
                    "latency_ms": self.asr_session.latency_ms,
                    "created_at_ms": _now_ms(),
                }
            )

        if done:
            await self.send(
                {
                    "type": "conversation.item.input_audio_transcription.completed",
                    "item_id": self.item_id,
                    "content_index": self.content_index,
                    "transcript": text,
                    "usage": {"type": "seconds", "seconds": self.asr_session.audio_s if self.asr_session else 0},
                }
            )

    def release(self) -> None:
        if self._owns_model_lock and _model_lock.locked():
            _model_lock.release()
        self._owns_model_lock = False


@app.get("/health")
async def health() -> JSONResponse:
    return JSONResponse({"ok": True, "service": "typhoon-asr-realtime"})


@app.websocket("/realtime")
@app.websocket("/v1/realtime")
async def realtime(websocket: WebSocket) -> None:
    await websocket.accept(subprotocol="realtime")

    model = websocket.query_params.get("model") or DEFAULT_MODEL
    conn = RealtimeConnection(websocket=websocket, session=_base_session(model))
    await conn.send({"type": "session.created", "session": conn.session})

    try:
        while True:
            raw = await websocket.receive_text()
            try:
                event = json.loads(raw)
                if not isinstance(event, dict):
                    raise RealtimeProtocolError("invalid_event", "Realtime events must be JSON objects.")

                event_type = event.get("type")
                if event_type == "session.update":
                    await conn.update_session(event)
                elif event_type == "input_audio_buffer.append":
                    await conn.append_audio(event)
                elif event_type == "input_audio_buffer.commit":
                    await conn.commit_audio()
                elif event_type == "input_audio_buffer.clear":
                    await conn.clear_audio()
                else:
                    raise RealtimeProtocolError(
                        "unsupported_event", f"Unsupported event type '{event_type}'.", "type"
                    )
            except RealtimeProtocolError as exc:
                await conn.send_error(exc.code, exc.message, exc.param)
            except Exception as exc:  # keep the Realtime session recoverable when possible
                await conn.send_error("server_error", str(exc))
    except WebSocketDisconnect:
        pass
    finally:
        conn.release()

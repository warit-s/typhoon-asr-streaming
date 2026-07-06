"""Streaming Thai ASR engine for the demo.

Wraps NeMo's *true* cache-aware streaming path (encoder cache + decoder state carried
across chunks via `conformer_stream_step`) — the same path used in the paper's evaluation
harness, so what the demo shows matches the reported numbers. The latency knob is the
chunk size: algorithmic latency = chunk_size * 80 ms (8x subsampling, 10 ms window stride).

Vocabulary steering is NeMo phrase boosting applied *inside* the streaming decoder: a
boosting tree built on the fly from the user's word list. It only re-ranks candidates the
acoustic model already proposes, and it changes the real-time factor by <3%.
"""

from __future__ import annotations

import os
import time
from dataclasses import dataclass, field
from pathlib import Path
from typing import Iterator, Optional

# Repo root = parent of this demo/ dir. All artifacts live inside the repo so it is portable.
_REPO = Path(__file__).resolve().parents[1]
# GPU n-gram / boosting fusion JIT-compiles; keep the cache inside the repo unless overridden.
os.environ.setdefault("TRITON_CACHE_DIR", str(_REPO / ".cache" / "triton"))
os.makedirs(os.environ["TRITON_CACHE_DIR"], exist_ok=True)

import numpy as np  # noqa: E402
import soundfile as sf  # noqa: E402
import torch  # noqa: E402
from omegaconf import OmegaConf  # noqa: E402

import nemo.collections.asr as nemo_asr  # noqa: E402
from nemo.utils import logging as nemo_logging  # noqa: E402

nemo_logging.setLevel("WARNING")  # quiet the per-call decoding-config dump in the demo
from nemo.collections.asr.parts.utils.rnnt_utils import Hypothesis  # noqa: E402
from nemo.collections.asr.parts.utils.streaming_utils import CacheAwareStreamingAudioBuffer  # noqa: E402

_CKPT = os.environ.get("MODELS_DIR", str(_REPO / "models"))

# Released identifiers shown to the user -> local checkpoint + per-model streaming config.
MODELS = {
    "typhoon-asr-streaming-115m": {
        "path": f"{_CKPT}/typhoon-asr-streaming-115m.nemo",
        "hf_repo": "typhoon-ai/typhoon-asr-streaming-115m",
        "prompt": None,        # not a prompt-conditioned model
        "boost_lang": None,    # single (2048 BPE) vocabulary
        "left_chunks": 2,
    },
    "typhoon-ai/typhoon-asr-streaming-115m": {
        "path": f"{_CKPT}/typhoon-asr-streaming-115m.nemo",
        "hf_repo": "typhoon-ai/typhoon-asr-streaming-115m",
        "prompt": None,
        "boost_lang": None,
        "left_chunks": 2,
    },
    "typhoon-asr-streaming-nemotron-0.6b (best)": {
        "path": f"{_CKPT}/typhoon-asr-streaming-nemotron-0.6b.nemo",
        "hf_repo": "typhoon-ai/typhoon-asr-streaming-nemotron-0.6b",
        "prompt": "th-TH",     # EncDecRNNTBPEModelWithPrompt
        "boost_lang": "th-TH",  # aggregate tokenizer: route phrases via the Thai sub-tokenizer
        "left_chunks": 2,
    },
    "typhoon-ai/typhoon-asr-streaming-nemotron-0.6b": {
        "path": f"{_CKPT}/typhoon-asr-streaming-nemotron-0.6b.nemo",
        "hf_repo": "typhoon-ai/typhoon-asr-streaming-nemotron-0.6b",
        "prompt": "th-TH",
        "boost_lang": "th-TH",
        "left_chunks": 2,
    },
}

# Algorithmic latency (ms) -> streaming chunk size in encoder frames (1 frame = 80 ms).
LATENCY_TO_CHUNK = {1040: 13, 480: 6, 80: 1}
DEFAULT_LATENCY = 1040


def _resolve_checkpoint(spec: dict) -> str:
    local_path = Path(spec["path"])
    if local_path.exists():
        return str(local_path)

    repo_id = spec.get("hf_repo")
    if not repo_id:
        return str(local_path)

    from huggingface_hub import HfApi, hf_hub_download

    files = HfApi().list_repo_files(repo_id=repo_id)
    nemo_files = [file for file in files if file.endswith(".nemo")]
    if not nemo_files:
        raise FileNotFoundError(f"No .nemo checkpoint found in Hugging Face repo {repo_id}.")

    preferred = Path(spec["path"]).name
    filename = preferred if preferred in nemo_files else nemo_files[0]
    return hf_hub_download(repo_id=repo_id, filename=filename)


def _extract(hyps) -> str:
    if not hyps:
        return ""
    h = hyps[0]
    return h.text if isinstance(h, Hypothesis) else h


def _drop_extra(model, step_num: int) -> int:
    return 0 if step_num == 0 else model.encoder.streaming_cfg.drop_extra_pre_encoded


@dataclass
class StreamUpdate:
    text: str
    elapsed_s: float
    first_token_s: Optional[float]
    algo_latency_ms: int
    rtf: Optional[float]
    audio_s: float
    done: bool = False


@dataclass
class StreamingASR:
    device: str = "cuda" if torch.cuda.is_available() else "cpu"
    _cache: dict = field(default_factory=dict)

    def get_model(self, key: str):
        if key not in self._cache:
            spec = MODELS[key]
            path = _resolve_checkpoint(spec)
            model = nemo_asr.models.ASRModel.restore_from(
                path, map_location=torch.device(self.device)
            )
            model.eval()
            self._cache[key] = model
        return self._cache[key]

    def _configure_decoding(self, model, spec, steering: bool, terms: list[str], alpha: float):
        cfg = {"strategy": "greedy_batch", "greedy": {}}
        if steering and terms:
            bt = {"key_phrases_list": terms}
            if spec["boost_lang"]:
                bt["source_lang"] = spec["boost_lang"]
            cfg["greedy"]["boosting_tree"] = bt
            cfg["greedy"]["boosting_tree_alpha"] = float(alpha)
        model.change_decoding_strategy(OmegaConf.create(cfg))
        # change_decoding_strategy resets the decoding object; re-apply the language prompt.
        if spec["prompt"]:
            model.set_inference_prompt(spec["prompt"])
            model.decoding.set_strip_lang_tags(True)

    @torch.inference_mode()
    def stream(self, audio_path: str, model_key: str, latency_ms: int,
               steering: bool, terms_text: str, alpha: float) -> Iterator[StreamUpdate]:
        spec = MODELS[model_key]
        model = self.get_model(model_key)
        chunk = LATENCY_TO_CHUNK.get(latency_ms, LATENCY_TO_CHUNK[DEFAULT_LATENCY])
        terms = [t.strip() for t in terms_text.replace(",", "\n").splitlines() if t.strip()]

        self._configure_decoding(model, spec, steering, terms, alpha)
        model.encoder.setup_streaming_params(chunk_size=chunk, left_chunks=spec["left_chunks"],
                                             shift_size=chunk)

        info = sf.info(audio_path)
        audio_s = info.frames / info.samplerate

        buffer = CacheAwareStreamingAudioBuffer(model=model, online_normalization=False)
        buffer.reset_buffer()
        buffer.append_audio_file(audio_path, stream_id=-1)

        cache_lc, cache_lt, cache_len = model.encoder.get_initial_cache_state(batch_size=1)
        prev_hyp = None
        pred_out = None
        first_token_s: Optional[float] = None
        t0 = time.perf_counter()

        for step, (chunk_audio, chunk_len) in enumerate(buffer):
            (pred_out, texts, cache_lc, cache_lt, cache_len, prev_hyp) = model.conformer_stream_step(
                processed_signal=chunk_audio.to(self.device),
                processed_signal_length=chunk_len.to(self.device),
                cache_last_channel=cache_lc,
                cache_last_time=cache_lt,
                cache_last_channel_len=cache_len,
                keep_all_outputs=buffer.is_buffer_empty(),
                previous_hypotheses=prev_hyp,
                previous_pred_out=pred_out,
                drop_extra_pre_encoded=_drop_extra(model, step),
                return_transcription=True,
            )
            elapsed = time.perf_counter() - t0
            text = _extract(texts)
            if text and first_token_s is None:
                first_token_s = elapsed
            yield StreamUpdate(text=text, elapsed_s=elapsed, first_token_s=first_token_s,
                               algo_latency_ms=latency_ms, rtf=None, audio_s=audio_s)

        total = time.perf_counter() - t0
        yield StreamUpdate(text=_extract(texts), elapsed_s=total, first_token_s=first_token_s,
                           algo_latency_ms=latency_ms, rtf=(total / audio_s if audio_s else None),
                           audio_s=audio_s, done=True)


class StreamingSession:
    """Live, stateful streaming for a microphone. Audio chunks arrive incrementally (e.g. from
    Gradio's streaming mic). We accumulate raw audio, re-featurize it each tick (deterministic),
    and run the cache-aware encoder only on the newly-complete chunks while carrying the encoder
    cache + decoder state forward. Encoder work is therefore O(N), not O(N^2): we never re-decode
    audio already seen, unlike a buffered re-decode server. Latency = chunk_size * 80 ms."""

    def __init__(self, engine: "StreamingASR", model_key: str, latency_ms: int,
                 steering: bool, terms_text: str, alpha: float):
        import torchaudio  # local import; only the live path needs it
        self._resample = torchaudio.functional.resample
        self.engine = engine
        self.spec = MODELS[model_key]
        self.model = engine.get_model(model_key)
        self.device = engine.device
        self.chunk = LATENCY_TO_CHUNK.get(latency_ms, LATENCY_TO_CHUNK[DEFAULT_LATENCY])
        self.latency_ms = latency_ms
        self.sr = int(self.model.cfg.preprocessor.sample_rate)

        terms = [t.strip() for t in (terms_text or "").replace(",", "\n").splitlines() if t.strip()]
        engine._configure_decoding(self.model, self.spec, steering, terms, alpha)
        self.model.encoder.setup_streaming_params(chunk_size=self.chunk,
                                                  left_chunks=self.spec["left_chunks"],
                                                  shift_size=self.chunk)
        self.buffer = CacheAwareStreamingAudioBuffer(model=self.model, online_normalization=False)

        self.raw = np.zeros(0, dtype=np.float32)
        self.cache = None            # (last_channel, last_time, last_channel_len)
        self.prev_hyp = None
        self.pred_out = None
        self.n_done = 0              # global chunks already decoded (= step_num for drop logic)
        self.saved_idx = 0           # buffer.buffer_idx (mel frames) up to last committed chunk
        self.saved_step = 0
        self.text = ""
        self.t0 = None
        self.first_token_s = None

    def _to_16k_mono(self, sr: int, samples: np.ndarray) -> np.ndarray:
        x = np.asarray(samples)
        if x.ndim > 1:                       # stereo -> mono
            x = x.mean(axis=1)
        if np.issubdtype(x.dtype, np.integer):  # int16 -> [-1, 1]
            x = x.astype(np.float32) / np.iinfo(x.dtype).max
        else:
            x = x.astype(np.float32)
        if sr != self.sr:
            t = torch.from_numpy(x)
            x = self._resample(t, sr, self.sr).numpy()
        return x

    @torch.inference_mode()
    def add_audio(self, sr: int, samples: np.ndarray) -> str:
        if self.t0 is None:
            self.t0 = time.perf_counter()
        self.raw = np.concatenate([self.raw, self._to_16k_mono(sr, samples)])
        return self._decode(final=False)

    @torch.inference_mode()
    def finalize(self) -> str:
        return self._decode(final=True)

    def _decode(self, final: bool) -> str:
        if self.raw.size < self.sr // 10:   # <100 ms, nothing to do yet
            return self.text
        # Re-featurize the full accumulated audio (deterministic, dither=0), then resume at the
        # buffer index we stopped at last tick — the frames for already-decoded chunks are
        # identical, so the carried encoder cache stays valid and no audio is re-decoded.
        self.buffer.reset_buffer()
        self.buffer.append_audio(self.raw, stream_id=-1)
        total = self.buffer.buffer.size(-1)
        if self.cache is None:
            self.cache = self.model.encoder.get_initial_cache_state(batch_size=1)
        self.buffer.buffer_idx = self.saved_idx
        self.buffer.step = self.saved_step
        lc, lt, ln = self.cache

        for chunk_audio, chunk_len in self.buffer:
            # The generator advances buffer_idx before yielding; if it now runs past the end of
            # the audio, this is the trailing partial chunk — wait for more audio (unless final).
            if not final and self.buffer.buffer_idx > total:
                break
            (self.pred_out, texts, lc, lt, ln, self.prev_hyp) = self.model.conformer_stream_step(
                processed_signal=chunk_audio.to(self.device),
                processed_signal_length=chunk_len.to(self.device),
                cache_last_channel=lc, cache_last_time=lt, cache_last_channel_len=ln,
                keep_all_outputs=(self.buffer.is_buffer_empty() if final else False),
                previous_hypotheses=self.prev_hyp, previous_pred_out=self.pred_out,
                drop_extra_pre_encoded=_drop_extra(self.model, self.n_done),
                return_transcription=True,
            )
            self.saved_idx = self.buffer.buffer_idx
            self.saved_step = self.buffer.step
            self.n_done += 1
            self.text = _extract(texts)
            if self.text and self.first_token_s is None and self.t0 is not None:
                self.first_token_s = time.perf_counter() - self.t0
        self.cache = (lc, lt, ln)
        return self.text

    @property
    def audio_s(self) -> float:
        return self.raw.size / self.sr

    @property
    def rtf(self):
        if self.t0 is None or self.audio_s <= 0:
            return None
        return (time.perf_counter() - self.t0) / self.audio_s

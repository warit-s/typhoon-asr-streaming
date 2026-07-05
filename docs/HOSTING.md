# Hosting & Serving the Models

How to load the released `.nemo` models and run inference — both **offline** (whole file) and
**true cache-aware streaming** (live, chunk by chunk). The canonical reference implementation
is [`../asr_engine.py`](../asr_engine.py); this doc explains the moving parts.

## 1. Environment & dependencies

| Requirement | Detail |
|---|---|
| **NVIDIA NeMo** | The models restore with the project's NeMo at `/data/workspace/warit/NeMo` (base commit **`907edfd`** + the vendored patches in `../../patches/`). **Pin this** — it must support cache-aware streaming, `EncDecRNNTBPEModelWithPrompt`, and GPU n-gram / boosting fusion. |
| Python env | conda `exp-boom-nemo` (`source /data/share/miniconda3/etc/profile.d/conda.sh && conda activate exp-boom-nemo`). Key libs: `torch` (CUDA 12.x), `nemo_toolkit[asr]`, `soundfile`, `torchaudio` (resampling), `gradio` (demo only). |
| **GPU** | 1× NVIDIA GPU. Models are small (115M / 0.6B); a single H100 was used. **Cache-aware streaming requires `compute_dtype=float32`** (some layers force-cast to fp32; fp16/bf16 is not supported for the streaming path). |
| Caches | `HF_HOME=/data/share/cache/huggingface`; if `/home` is full, set `TRITON_CACHE_DIR=/data/.../.triton_cache` (GPU n-gram fusion JIT-compiles). |

A self-hosted serving box does **not** need the cluster — just the pinned NeMo, a GPU, and the
four downloaded artifacts ([`MODELS.md`](MODELS.md)).

## 2. Loading a model

```python
import torch, nemo.collections.asr as nemo_asr

model = nemo_asr.models.ASRModel.restore_from(
    "typhoon-asr-streaming-nemotron-0.6b.nemo", map_location=torch.device("cuda"))
model.eval()

# 0.6B ONLY (prompt-conditioned). Skip for the 115M model.
model.set_inference_prompt("th-TH")          # th-TH prompt id = 32
model.decoding.set_strip_lang_tags(True)     # strip the <xx-XX> tag from the output
```

The tokenizer (2048 BPE or the 15135 aggregate) is read from the `.nemo`; nothing to wire.

## 3. Offline inference (whole file)

Simplest path — good for the Upload mode and batch jobs:

```python
# 0.6B prompt model:
hyps = model.transcribe(audio=["clip.wav"], target_lang="th-TH", return_hypotheses=True)
# 115M model:
hyps = model.transcribe(audio=["clip.wav"], return_hypotheses=True)
text = hyps[0].text
```

## 4. Streaming inference (the important one)

Streaming uses **`conformer_stream_step`** with the encoder cache + decoder state carried
across chunks. **Latency = `chunk_size` × 80 ms**, set via `setup_streaming_params`:

| Target latency | `chunk_size` |
|---|---|
| 1040 ms (most accurate) | 13 |
| 480 ms | 6 |
| 80 ms (lowest) | 1 |

### 4a. Core streaming loop (file or buffer)

```python
from nemo.collections.asr.parts.utils.streaming_utils import CacheAwareStreamingAudioBuffer

model.encoder.setup_streaming_params(chunk_size=13, left_chunks=2, shift_size=13)
buf = CacheAwareStreamingAudioBuffer(model=model, online_normalization=False)
buf.append_audio_file("clip.wav", stream_id=-1)

cache_lc, cache_lt, cache_len = model.encoder.get_initial_cache_state(batch_size=1)
prev_hyp, pred_out = None, None
for step, (chunk, length) in enumerate(buf):
    (pred_out, texts, cache_lc, cache_lt, cache_len, prev_hyp) = model.conformer_stream_step(
        processed_signal=chunk.cuda(), processed_signal_length=length.cuda(),
        cache_last_channel=cache_lc, cache_last_time=cache_lt, cache_last_channel_len=cache_len,
        keep_all_outputs=buf.is_buffer_empty(),
        previous_hypotheses=prev_hyp, previous_pred_out=pred_out,
        drop_extra_pre_encoded=(0 if step == 0 else model.encoder.streaming_cfg.drop_extra_pre_encoded),
        return_transcription=True)
    partial = texts[0].text if hasattr(texts[0], "text") else texts[0]   # growing transcript
```

### 4b. Live microphone (incremental audio) — `StreamingSession`

For a live mic, audio arrives in small chunks over time. `StreamingSession` in
[`../asr_engine.py`](../asr_engine.py) wraps the loop above into a stateful session:

- `add_audio(sr, samples)` — append incremental audio (any sample rate; resampled to 16 kHz),
  returns the growing transcript.
- `finalize()` — flush the trailing partial chunk and return the final transcript.

It re-featurizes the accumulated audio each tick (deterministic, `dither=0`) and **fast-forwards
the carried cache**, so only newly-complete chunks are decoded — **O(n)** total encoder work,
not O(n²). Validated: a clip fed in mic-sized ticks yields a transcript **identical** to the
one-shot decode (similarity 1.0000) for both models. Use it directly:

```python
from asr_engine import StreamingASR, StreamingSession
engine = StreamingASR()
sess = StreamingSession(engine, "Nemotron-Thai 0.6B (best)", 1040,
                        steering=False, terms_text="", alpha=1.0)
for sr, chunk in mic_stream():          # your audio source
    print(sess.add_audio(sr, chunk))    # partial transcript
print(sess.finalize())                  # final transcript
```

> `online_normalization=False` matches the evaluation harness and the reported numbers. The
> 115M model uses `per_feature` normalization and the 0.6B uses `NA`; the re-featurize-each-tick
> approach is correct for both.

## 5. Performance (1× H100, 1040 ms look-ahead)

| Model | batch-1 RTF | batch-16 RTF | first-token @1040 ms | first-token @480 ms |
|---|--:|--:|--:|--:|
| 115M | 0.020 | 0.0023 | ~1.06 s | ~0.49 s |
| 0.6B | 0.024 | 0.0031 | ~1.07 s | ~0.49 s |

- Single stream runs **~42–50× faster than real time**; batch-16 throughput ⇒ **~300
  concurrent streams per GPU**.
- **First-token latency is dominated by the look-ahead**, not the model (compute adds only
  ~21–25 ms/chunk). The latency knob is `chunk_size`, not the model.
- Enabling shallow fusion changes RTF by **< 3%** (see [`SHALLOW_FUSION.md`](SHALLOW_FUSION.md)).
- A benign warning may appear: *"Full CUDA graph compilation failed … cudaErrorInsufficientDriver
  … falling back to native PyTorch CUDA graphs"* — harmless, just slightly slower decode.

## 6. Productionization notes

- **Concurrency / state.** A single loaded model is **stateful per request** for decoding config
  (`change_decoding_strategy`, `setup_streaming_params`) and the streaming caches live in the
  `StreamingSession` (fine, per-session). But toggling fusion mutates the **shared** model's
  decoding config. For multi-tenant serving, either (a) give each worker process its own model
  instance, or (b) serialize requests per worker, or (c) fix the decoding config per worker
  (one worker pool with fusion on, one without).
- **Serving shape.** For a web product like the Typhoon playground: browser captures mic →
  pushes PCM over a **WebSocket** → a server worker holds a `StreamingSession` per connection
  and streams partials back. Add a **VAD** to gate recording and finalize utterances on silence.
  The demo's Gradio Realtime tab is the same idea using Gradio's streaming-mic events.
- **Mic requires a secure context** (HTTPS or `localhost`). Behind a reverse proxy, terminate
  TLS; for quick external testing, `launch(share=True)` gives a temporary HTTPS tunnel.
- **Warm-up.** First request lazy-loads the model (115M: seconds; 0.6B: ~30 s) and JIT-compiles
  fusion kernels. Pre-load and run one dummy transcription at startup to avoid a cold first hit.
- **Memory.** Both models fit comfortably on one modern GPU; the n-gram `.nemo`/`.arpa` (2–3 GB)
  loads into GPU/host memory when fusion is enabled — account for it in capacity planning.

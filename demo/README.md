# Steerable Streaming Thai ASR — demo

Gradio demo for the SLT 2026 paper *Steerable Streaming Thai ASR: Cache-Aware Recognition
with Real-Time Shallow Fusion*. Speak or upload Thai audio and watch the transcript appear
chunk by chunk at a chosen latency; toggle phrase boosting and add your own terms to steer
the vocabulary while the latency and real-time factor stay flat.

## What it shows

- **True cache-aware streaming** — the encoder cache and decoder state are carried across
  chunks (NeMo `conformer_stream_step`), the same path used in the paper's evaluation.
  Latency is the chunk look-ahead: 1040 / 480 / 80 ms.
- **Decode-time vocabulary steering** — a phrase-boosting tree built on the fly from your
  word list, applied inside the streaming decoder. It only re-ranks candidates the model
  already proposes, and changes the real-time factor by <3%.
- **Live metrics** — algorithmic latency, time to first token, and real-time factor.

## Run

```bash
conda activate exp-boom-nemo            # env with NeMo + gradio
CUDA_VISIBLE_DEVICES=5 python app.py    # pick a free GPU; serves on :7860
```

Models load lazily on first use (115M ~ a few seconds, 0.6B ~ 30 s) and are cached.

## Files

- `app.py` — Gradio UI (Live demo + About tabs).
- `asr_engine.py` — model loading, the cache-aware streaming generator, and the
  boosting-tree steering toggle. Reusable outside Gradio.
- `assets/fig1_system.png` — system diagram for the About tab.

## Notes

- Models are read from `../models/{typhoon-asr-streaming-115m,typhoon-asr-streaming-nemotron-0.6b}.nemo`
  (override the directory with `MODELS_DIR=...`).
- The 0.6B model is prompt-conditioned (`target_lang=th-TH`) and uses an aggregate
  tokenizer, so its boosting routes phrases through the Thai sub-tokenizer
  (`source_lang=th-TH`) automatically.

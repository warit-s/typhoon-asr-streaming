# Typhoon Streaming Thai ASR — self-contained engineering repo

A single, portable repo with **everything needed to explore the streaming Thai ASR models and
decode-time shallow fusion**: the two released acoustic models, their paired n-gram LMs, a
reusable streaming engine, a working Gradio demo, and the streaming/fusion evaluation harness.

Built for the engineering team to (1) try every model capability end to end, (2) design the demo
UI, and (3) stand up model hosting with a streaming server. The reference streaming
implementation (`demo/asr_engine.py`) is the same cache-aware path the paper's numbers come from.

## What's here (and self-contained)

```
models/                         # the two acoustic models (.nemo)
  typhoon-asr-streaming-115m.nemo                 # 115M, single 2048 Thai-BPE vocab, fast
  typhoon-asr-streaming-nemotron-0.6b.nemo        # 0.6B, aggregate tokenizer, best accuracy
fusion/
  ngram/                        # honest, shippable 4-gram LMs (paired, tokenizer-locked)
    ngram_4gram_bpe2048.arpa                      # pairs with 115m
    ngram_4gram_agg.nemo                          # pairs with 0.6b (binary; see docs)
  boost_lists/                  # example phrase-boost word lists (customer-supplied vocab)
demo/                           # Gradio app + reusable streaming engine + system diagram
  app.py  asr_engine.py  assets/  README.md
inference/infer.py              # one-shot offline transcription CLI (spot checks)
eval/                           # streaming + shallow-fusion eval harness (CER, kw-recall, RTF)
  stream_eval.py  metrics.py  keyword_metrics.py
src/                            # supporting libs (Thai normalization, decoding, n-gram build…)
scripts/build_ngram_agg.sh      # rebuild a 0.6b n-gram from your own corpus
patches/                        # the two NeMo source patches (training; agg n-gram build)
docs/                           # MODELS / HOSTING / SHALLOW_FUSION deep-dives
setup.sh                        # environment sanity check + quickstart commands
```

## The one external dependency: a pinned NeMo

Everything above lives in this repo. The only thing **not** vendored is the NVIDIA **NeMo**
library, because inference, streaming, and GPU fusion all run on it. Pin it:

- **NeMo source checkout at commit `907edfd`** (an editable install). Default location
  `/data/workspace/warit/NeMo`; override with `export NEMO_ROOT=/path/to/NeMo`.
- Conda env `exp-boom-nemo` (or any env with `nemo_toolkit[asr]`, `torch` CUDA 12.x, `soundfile`,
  `torchaudio`, `omegaconf`, `gradio`). See `requirements.txt`.
- **Patches** (`patches/`): apply `nemo-thai.patch` only to *re-train*; `nemo-agg-fusion.patch`
  only to *rebuild* a 0.6b n-gram. **Plain inference, serving, and applying the bundled
  n-grams/boosting need neither patch.**

Run `./setup.sh` to verify the artifacts, NeMo, and Python deps are in place.

## Quickstart

```bash
conda activate exp-boom-nemo
export NEMO_ROOT=/data/workspace/warit/NeMo      # or your checkout

# Offline transcription
python inference/infer.py --model models/typhoon-asr-streaming-nemotron-0.6b.nemo \
    --audio clip.wav --target-lang th-TH

# Live demo (mic + upload + A/B + steering), serves :7860
CUDA_VISIBLE_DEVICES=0 python demo/app.py

# OpenAI Realtime-style WebSocket ASR server, serves :8000
CUDA_VISIBLE_DEVICES=0 uvicorn server.realtime_asr_server:app --host 0.0.0.0 --port 8000

# LiveKit Agents STT adapter
# from server.livekit_typhoon_stt import TyphoonSTT
# session = AgentSession(stt=TyphoonSTT(model="typhoon-asr-streaming-115m"), ...)

# Next.js frontend with the live ASR section
cd frontend
npm run dev

# Streaming + shallow-fusion eval on TVSpeech (honest conditions, 1040 ms look-ahead)
CUDA_VISIBLE_DEVICES=0 python eval/stream_eval.py \
    --model models/typhoon-asr-streaming-nemotron-0.6b.nemo --prompt th-TH \
    --chunk-sizes 13 --only baseline,ngram_agg,boost_agg --out results/demo.md
```

## Model capabilities at a glance

| | `typhoon-asr-streaming-115m` | `typhoon-asr-streaming-nemotron-0.6b` |
|---|---|---|
| Params | 115M | 0.6B (**best accuracy, default**) |
| Tokenizer | single 2048 Thai BPE | aggregate 15,135 (multilingual + Thai) |
| Prompt | none | **`target_lang=th-TH`** required |
| Streaming CER (TVSpeech @1040 ms) | 19.4% | **14.1%** |
| Paired n-gram | `ngram_4gram_bpe2048.arpa` | `ngram_4gram_agg.nemo` |

- **Streaming:** cache-aware, 8× subsampling → 1 frame = 80 ms, so **latency = chunk_size × 80 ms**
  (1040 / 480 / 80 ms knobs). Encoder cache + decoder state carry across chunks → O(n) compute.
- **Shallow fusion (steering):** n-gram LM + phrase boosting **inside** the streaming decoder.
  Honest fusion raises keyword recall at no CER cost and changes RTF by **<3%**. Phrase boosting
  needs no model file — it's built live from a word list (the customer-vocabulary path).
- **Performance (1×H100, 1040 ms):** batch-1 RTF ≈ 0.02–0.024 (~42–50× real time); batch-16 ⇒
  ~300 concurrent streams/GPU; first token ≈ look-ahead + ~25 ms.

See `docs/MODELS.md`, `docs/HOSTING.md`, `docs/SHALLOW_FUSION.md` for the full detail, and
`docs/HOSTING.md` §Productionization for the WebSocket streaming-server shape.

## Do not redistribute
- The **base** NVIDIA Nemotron checkpoint (link to `nvidia/nemotron-3.5-asr-streaming-0.6b`).
- Any **contaminated** n-gram (`lm_combined*`, trained on TVSpeech test refs) — a paper-only
  memorization bound. **Not included in this repo by design.** Only the honest n-grams ship here.
- Confirm the **115m base license** (Typhoon ASR Real-time) before any public release; the 0.6b
  base is OpenMDW-1.1 (ship the license + preserve notices; "Nemotron" used nominatively only).

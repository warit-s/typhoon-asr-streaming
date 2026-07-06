# Typhoon ASR Streaming

**Steerable Low-Latency Thai Speech Recognition with Real-Time Shallow Fusion**
*Warit Sirichotedumrong, Tanawin Samutsin, Shah Faisal Wani, Sittipong Sripaisarnmongkol,
Kunat Pipatanakul — SCB DataX · IEEE SLT 2026 (to appear)*

🌐 [**Interactive demo**](https://warit-s.github.io/typhoon-asr-streaming/) ·
🤗 [**Model checkpoints**](#models) ·
🎬 [Gradio live demo](demo/) · 📊 [Evaluation suite](eval/)

Open Thai ASR is dominated by offline, Whisper-based models that read the whole utterance
before transcribing. This repo is the system behind the paper: **cache-aware streaming**
Thai ASR models that stay accurate at low latency, plus a **decode-time shallow-fusion
layer** (GPU *n*-gram LM + phrase boosting) that lets you steer the vocabulary toward
names and domain terms at runtime — no retraining, and under a 3% change in the
real-time factor.

<p align="center"><img src="demo/assets/fig1_system.png" width="640" alt="System diagram"></p>

## Results at a glance

Streaming CER (%) at 1040 ms look-ahead, cache-aware evaluation with state carried
across chunks (lower is better):

| Model | TVSpeech | GigaSpeech2-Thai |
|---|--:|--:|
| Typhoon ASR Real-time (full-context, forced to stream) | 62.8 | 39.8 |
| `typhoon-asr-streaming-115m` | 19.4 | — |
| `typhoon-asr-streaming-nemotron-0.6b` | **14.1** | **9.3** |

Decode-time steering on the 0.6B model (TVSpeech held-out test, 1040 ms):

| Condition | CER (%) ↓ | Keyword recall (%) ↑ |
|---|--:|--:|
| baseline (no LM) | 14.4 | 16.6 |
| + *n*-gram | 14.6 | 20.4 |
| + phrase boost | **14.1** | **20.7** |

Efficiency on one H100: batch-1 RTF 0.020–0.024 (42–50× faster than real time), batch-16
throughput ≈ 300 concurrent streams per GPU, first token ≈ look-ahead + ~25 ms, and
enabling fusion changes RTF by <3%.

## Models

Two FastConformer-Transducer models with cache-aware streaming encoders, plus their
paired 4-gram fusion LMs (sub-word, tokenizer-locked), on Hugging Face:

| | [`typhoon-asr-streaming-115m`](https://huggingface.co/Warit/typhoon-asr-streaming-115m) | [`typhoon-asr-streaming-nemotron-0.6b`](https://huggingface.co/Warit/typhoon-asr-streaming-nemotron-0.6b) |
|---|---|---|
| Params | 115M | 0.6B (**best accuracy, default**) |
| Lineage | converted from [Typhoon ASR Real-time](https://huggingface.co/scb10x/typhoon-asr-realtime) (full-context → cache-aware) | adapted from NVIDIA Nemotron streaming ASR + extended Thai tokenizer |
| Tokenizer | single 2048 Thai BPE | aggregate 15,135 (multilingual + Thai) |
| Prompt | none | **`target_lang="th-TH"` required** |
| Paired n-gram | [`…-115m-ngram`](https://huggingface.co/Warit/typhoon-asr-streaming-115m-ngram) (`.arpa`) | [`…-0.6b-ngram`](https://huggingface.co/Warit/typhoon-asr-streaming-nemotron-0.6b-ngram) (`.nemo`) |

Place the downloaded checkpoints in `models/` and the n-grams in `fusion/ngram/`
(`./setup.sh` verifies the layout); the demo and server can also pull the acoustic
models from the Hub automatically. See [`docs/MODELS.md`](docs/MODELS.md).

## Setup

Runtime deps are in `requirements.txt`. The one external dependency is **NVIDIA NeMo,
pinned to source commit `907edfd`** (editable install) — cache-aware streaming,
`EncDecRNNTBPEModelWithPrompt`, and GPU n-gram/boosting fusion all run on it:

```bash
git clone https://github.com/NVIDIA/NeMo && cd NeMo && git checkout 907edfd && pip install -e .
export NEMO_ROOT=/path/to/NeMo
pip install -r requirements.txt
./setup.sh        # sanity-check artifacts, NeMo, and Python deps
```

The two patches in [`patches/`](patches/) are needed **only** to re-train a model or
rebuild a 0.6B n-gram — plain inference, serving, and applying the bundled
n-grams/boosting need neither.

## Quickstart

```bash
# Offline transcription
python inference/infer.py --model models/typhoon-asr-streaming-nemotron-0.6b.nemo \
    --audio clip.wav --target-lang th-TH

# Gradio live demo (mic + upload + A/B steering), serves :7860
CUDA_VISIBLE_DEVICES=0 python demo/app.py

# OpenAI Realtime-style WebSocket ASR server, serves :8000
CUDA_VISIBLE_DEVICES=0 uvicorn server.realtime_asr_server:app --host 0.0.0.0 --port 8000

# LiveKit Agents STT adapter
# from server.livekit_typhoon_stt import TyphoonSTT
# session = AgentSession(stt=TyphoonSTT(model="typhoon-asr-streaming-115m"), ...)

# Next.js demo site with the live ASR section (see frontend/README.md)
cd frontend && npm run dev

# Streaming + shallow-fusion eval on TVSpeech (1040 ms look-ahead)
CUDA_VISIBLE_DEVICES=0 python eval/stream_eval.py \
    --model models/typhoon-asr-streaming-nemotron-0.6b.nemo --prompt th-TH \
    --chunk-sizes 13 --only baseline,ngram_agg,boost_agg --out results/demo.md
```

**Steering in three lines** — phrase boosting is built live from a word list inside the
streaming decoder (no model file, no retraining):

```python
cfg = {"strategy": "greedy_batch", "greedy": {
    "boosting_tree": {"key_phrases_list": ["Betagro", "กชพร"], "source_lang": "th-TH"},
    "boosting_tree_alpha": 1.0}}
model.change_decoding_strategy(OmegaConf.create(cfg))
```

See [`docs/SHALLOW_FUSION.md`](docs/SHALLOW_FUSION.md) for the scoring equation, weights,
and aggregate-tokenizer specifics.

## Repository layout

```
demo/                Gradio app + reusable cache-aware streaming engine (the reference
                     implementation the paper's numbers come from)
server/              OpenAI Realtime-style WebSocket ASR server + LiveKit STT adapter
frontend/            Next.js demo site (real samples + live microphone section)
inference/infer.py   one-shot offline transcription CLI
eval/                streaming + shallow-fusion eval harness (Thai-correct CER,
                     keyword recall, RTF)
src/                 supporting libs (Thai normalization, decoding, n-gram build…)
fusion/boost_lists/  phrase-boost word lists used in the paper's evaluation
scripts/             rebuild a 0.6B n-gram from your own corpus
patches/             two NeMo source patches (training; aggregate n-gram build)
docs/                MODELS / HOSTING / SHALLOW_FUSION deep-dives
```

## License

Code is released under the [Apache License 2.0](LICENSE). Model weights carry their own
licenses on the Hugging Face model cards (the 0.6B derives from NVIDIA's Nemotron
streaming ASR base, OpenMDW-1.1; "Nemotron" is an NVIDIA trademark, used only to
identify the base model). The contaminated n-gram used as a memorization upper bound in
the paper is **not** distributed — only the honest fusion artifacts ship.

## Citation

```bibtex
@inproceedings{sirichotedumrong2026typhoon,
  title     = {Typhoon ASR Streaming: Steerable Low-Latency Thai Speech Recognition
               with Real-Time Shallow Fusion},
  author    = {Sirichotedumrong, Warit and Samutsin, Tanawin and Wani, Shah Faisal
               and Sripaisarnmongkol, Sittipong and Pipatanakul, Kunat},
  booktitle = {IEEE Spoken Language Technology Workshop (SLT)},
  year      = {2026}
}
```

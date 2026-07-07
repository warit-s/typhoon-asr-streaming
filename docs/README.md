# Docs

Deep-dives into the models, serving, and shallow fusion. Start with the top-level
[`../README.md`](../README.md).

| File | What it covers |
|---|---|
| [`MODELS.md`](MODELS.md) | The two ASR models + two n-gram LMs: lineage, tokenizers, sizes, the streaming `att_context_size`, licensing, and how the originals were published. **Note:** in this repo the artifacts are bundled under `../models/` and `../fusion/ngram/` (renamed to the release ids); the "Downloading" section describes the original Hugging Face distribution. |
| [`HOSTING.md`](HOSTING.md) | Environment + GPU, loading each model, **offline** and **true cache-aware streaming** inference, performance/RTF, and **productionization** (WebSocket streaming server, concurrency, VAD, warm-up). The reference implementation is `../demo/asr_engine.py`. |
| [`SHALLOW_FUSION.md`](SHALLOW_FUSION.md) | The scoring equation, enabling n-gram + phrase boosting in the streaming decoder, aggregate-tokenizer specifics (why the 0.6b n-gram is a `.nemo`, `source_lang=th-TH`), tuning weights, and building new fusion artifacts. The four NeMo adjustments it references are vendored in `../patches/nemo-agg-fusion.patch`. |

Path note: these docs were written from the demo folder, so a few in-text relative links (e.g.
`../asr_engine.py`, `../../patches/`) point at the original layout. In this repo the equivalents
are `../demo/asr_engine.py`, `../patches/`, `../scripts/build_ngram_agg.sh`.

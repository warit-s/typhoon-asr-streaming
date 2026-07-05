# NeMo patches

This repo's code runs against a **pinned NeMo checkout** (see top-level `README.md` and
`docs/HOSTING.md`). Two small patches are required on top of that checkout. Both are generated
against NeMo commit **`907edfd`** (`[Audio Codec] Lhotse data loading updates (#15742)`).

| Patch | Needed for | When it matters |
|---|---|---|
| `nemo-thai.patch` | **training / fine-tuning** the Thai models | only if you re-train (not for inference or fusion) |
| `nemo-agg-fusion.patch` | **building** an aggregate-tokenizer (0.6b) n-gram from a corpus | only if you build a *new* 0.6b n-gram; the shipped `fusion/ngram/ngram_4gram_agg.nemo` already has these baked in |

> **Inference + serving + applying the bundled n-grams/boosting need NEITHER patch.** The
> released `.nemo` n-gram is offset-independent, and boosting `source_lang=th-TH` is a runtime
> decoding-config field. You only need these patches to *re-train* a model or *rebuild* a 0.6b
> n-gram from text.

## Apply
```bash
cd "$NEMO_ROOT"          # your NeMo checkout (editable install), at commit 907edfd
git apply /path/to/this/repo/patches/<patch>.patch
# or, if not a git checkout:
patch -p1 < /path/to/this/repo/patches/<patch>.patch
```

## `nemo-thai.patch` — training
`init_from_nemo_model` makes `speech_to_text_finetune.py` rebuild the model from the
checkpoint's own config, so `++model.*` overrides are otherwise silently ignored. The patch
re-applies the few we need **after** restore, plus fixes the CER log key:

- **examples/asr/speech_to_text_finetune.py**
  - post-restore `model.use_cer` → WER metric reports **CER** (correct for spaceless Thai)
  - post-restore `model.fastemit_lambda` → rebuild `RNNTLoss` with FastEmit (breaks RNNT
    blank-dominance; `change_vocabulary` otherwise resets it to 0.0)
  - `model.tokenizer.type=agg` branch → build an `AggregateTokenizer` from scalar params
    (`agg_base_*` / `agg_thai_*`) to avoid hyphenated Hydra keys like `th-TH`
- **nemo/collections/asr/models/rnnt_bpe_models_prompt.py**
  - log the training-batch metric as `training_batch_cer` when `use_cer` is set

## `nemo-agg-fusion.patch` — building a 0.6b (aggregate-tokenizer) n-gram
The 0.6b uses an `AggregateTokenizer` (15,135 tokens). Building a KenLM n-gram over it needs two
source edits (see `docs/SHALLOW_FUSION.md` §5; `scripts/build_ngram_agg.sh` applies the same two
edits inline + trap-restores them):

- **nemo/collections/asr/parts/submodules/ngram_lm/kenlm_utils.py**
  - register `'EncDecRNNTBPEModelWithPrompt': 'subword'` in `SUPPORTED_MODELS` — otherwise the
    prompt model falls through to a char/word n-gram (a no-op for sub-word fusion).
- **nemo/collections/asr/parts/submodules/ngram_lm/constants.py**
  - `DEFAULT_TOKEN_OFFSET = 100 → 13000` — the 15k vocab + `chr(id+offset)` ARPA encoding
    otherwise lands on Unicode whitespace and corrupts the ARPA.

The other two adjustments from `docs/SHALLOW_FUSION.md` §5 are **not** source patches:
3. the build **corpus** must be JSONL with per-line `"lang": "th-TH"` (handled in
   `scripts/build_ngram_agg.sh`), and
4. boosting needs `boosting_tree.source_lang="th-TH"` (a runtime decoding-config field, already
   set by `demo/asr_engine.py` and `eval/stream_eval.py`).

> For a clean public release these two source edits should be upstreamed as a NeMo PR rather than
> carried as a patch.

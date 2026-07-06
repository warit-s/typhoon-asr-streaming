# Shallow Fusion — Decode-Time Vocabulary Steering

Shallow fusion biases the recognizer's vocabulary toward known terms (names, jargon, product
words) **at decode time, without retraining**, and runs **inside the cache-aware streaming
decoder** so it works live. It only **re-ranks** candidates the acoustic model already
proposes — it cannot recover sounds the model never produced.

## 1. What it does

At each step the next-token score combines the acoustic model with external knowledge:

```
score(y) = log p_AM(y | x)  +  Σ_i α_i · log p_LM,i(y)  +  β · boost(y)
```

- **`p_AM`** — the Transducer's own score.
- **`p_LM` (n-gram)** — one or more 4-gram sub-word language models, each with weight `α_i`. Add
  a domain LM at low weight to nudge toward in-domain phrasing without disturbing general text.
- **`boost`** — a phrase-boosting tree built from a user word list, weight `β`. Built on the fly
  (no training).

Both terms run in the **greedy streaming decoder** (`strategy=greedy_batch`).

## 2. Enabling fusion at inference

Configure the decoding strategy on a loaded model (see [`HOSTING.md`](HOSTING.md) for loading).
This is exactly what `StreamingASR._configure_decoding` in [`../asr_engine.py`](../asr_engine.py)
does.

```python
from omegaconf import OmegaConf

cfg = {"strategy": "greedy_batch", "greedy": {}}

# (a) n-gram fusion — point at the paired released n-gram for this model:
cfg["greedy"]["ngram_lm_model"] = "ngram_4gram_agg.nemo"   # 0.6B: .nemo ; 115M: the .arpa
cfg["greedy"]["ngram_lm_alpha"] = 0.5

# (b) phrase boosting — a live word list (one phrase per item), no file needed:
cfg["greedy"]["boosting_tree"] = {"key_phrases_list": ["เศรษฐกิจ", "ธนาคารแห่งประเทศไทย", "NVIDIA"]}
cfg["greedy"]["boosting_tree_alpha"] = 1.0

# 0.6B (aggregate tokenizer) ONLY — route phrases through the Thai sub-tokenizer:
cfg["greedy"]["boosting_tree"]["source_lang"] = "th-TH"

model.change_decoding_strategy(OmegaConf.create(cfg))

# 0.6B ONLY: change_decoding_strategy resets the decoder — re-apply the prompt afterwards:
model.set_inference_prompt("th-TH")
model.decoding.set_strip_lang_tags(True)
```

To turn fusion **off**, call `change_decoding_strategy` again with a plain
`{"strategy": "greedy_batch", "greedy": {}}` (and re-apply the prompt for the 0.6B).

You can use n-gram **and** boosting together, or either alone. `boosting_tree` also accepts
`key_phrases_file="words.txt"` (one phrase per line) instead of `key_phrases_list`.

### Weights (starting points)
| Term | Param | Typical range | Notes |
|---|---|---|---|
| n-gram | `ngram_lm_alpha` | 0.3 – 0.7 | a broad domain LM ~0.3; a tight in-domain LM ~0.7 |
| boosting | `boosting_tree_alpha` (β) | 0.5 – 1.5 | higher = stronger pull toward the phrase list |

## 3. Aggregate-tokenizer specifics (0.6B)

The 0.6B uses an **aggregate** tokenizer (15135 = Nemotron multilingual 13087 + Thai BPE 2048;
Thai routed to ids 13087–15134). Two things differ from the single-vocabulary 115M:

1. **n-gram is a `.nemo` binary, not `.arpa`.** The 15k vocab + the ARPA `chr(id+offset)` token
   encoding hits Unicode whitespace and corrupts the ARPA. The released
   `ngram_4gram_agg.nemo` is a `NGramGPULanguageModel` binary that avoids this. Point
   `ngram_lm_model` at the `.nemo`.
2. **Boosting needs `source_lang="th-TH"`.** Without it the boosting tree tries to tokenize
   phrases via the base (`en`/`mul`) sub-tokenizer and raises `KeyError: 'en'`. Setting
   `source_lang="th-TH"` routes phrases through the Thai sub-tokenizer so their token ids
   overlap the model's Thai outputs. (Harmless / unnecessary for the single-vocabulary 115M.)

With these two, n-gram fusion and boosting on the 0.6B match the single-vocabulary model.

## 4. Effect & cost

On the best model (0.6B, TVSpeech held-out test, 1040 ms): honest fusion raises keyword recall
from 16.6% to **20.4%** (n-gram) / **20.7%** (boosting) at **no CER cost** (14.4% → 14.6% /
14.1%). Crucially, fusion changes the **real-time factor by < 3%** — steering is essentially
free, so customers can supply their own phrase lists / n-grams without raising serving cost.

## 5. Building NEW fusion artifacts

### Phrase boost list — trivial
Just a list/file of phrases. Pass via `key_phrases_list` (live) or `key_phrases_file`
(one phrase per line). No build step. This is the primary "customer-supplied vocabulary" path.

### n-gram LM — build from a text corpus
Use NeMo's `scripts/asr_language_modeling/ngram_lm/train_kenlm.py` with `ngram_length=4` over the
model's tokenizer. For the **115M** (single 2048 BPE) this is the standard path → `.arpa`.

For the **0.6B aggregate tokenizer**, building requires **four NeMo adjustments** (all applied as
temporary, trap-restored edits in the build script — they do **not** affect inference, only
n-gram construction). Reference script in the repo: [`../scripts/build_ngram_agg.sh`](../scripts/build_ngram_agg.sh).

1. Register the prompt model as subword in `kenlm_utils.SUPPORTED_MODELS`:
   `'EncDecRNNTBPEModelWithPrompt': 'subword'` (else it builds a char/word n-gram = no-op).
2. `DEFAULT_TOKEN_OFFSET = 13000` in `constants.py` (avoid Unicode-whitespace corruption for the
   15k vocab) **and** export an offset-independent binary:
   `NGramGPULanguageModel.from_arpa(lm_path=arpa, vocab_size=15135, token_offset=13000).save_to("x.nemo")`.
3. Build the corpus as JSONL with per-line `"lang": "th-TH"` (else it tokenizes via the base
   `mul` sub-tokenizer and the ids don't overlap the model's Thai outputs = no-op).
4. (Boosting, inference-time) `boosting_tree.source_lang="th-TH"` — see §3.

> For a clean public release, these four should be upstreamed as a NeMo PR or vendored as a patch
> (cf. `../../patches/`). They are not currently in the NeMo source tree.

If your home partition is small, point `TRITON_CACHE_DIR` at a larger disk before building
(the GPU n-gram path JIT-compiles).

## 6. The contaminated n-gram is not distributed

The paper also reports a **contaminated** n-gram (trained on the TVSpeech test references) as
a memorization upper bound. It is **not deployable** and is deliberately not released —
publishing it would leak the benchmark. Only the **honest** n-grams are released (see
[`MODELS.md`](MODELS.md)).

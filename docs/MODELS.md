# Model Catalog — Hugging Face releases

All artifacts are released **private** under the Hugging Face namespace **`Warit/`**. There are
**four** repos: two ASR acoustic models and two paired n-gram fusion language models.

## 1. ASR acoustic models

### `Warit/typhoon-asr-streaming-115m`
| Field | Value |
|---|---|
| File | `typhoon-asr-streaming-115m.nemo` (~0.46 GB) |
| Architecture | FastConformer-Transducer (RNN-T), cache-aware streaming |
| NeMo class | `EncDecRNNTBPEModel` (non-prompt) |
| Tokenizer | single **2048-token Thai BPE** |
| Subsampling | 8× → 1 encoder frame = 80 ms |
| Multi-latency `att_context_size` | `[[70,13],[70,6],[70,1],[70,0]]` |
| Language prompt | none |
| Lineage | **converted** from Typhoon ASR Real-time (full-context → cache-aware) + 1-epoch Thai fine-tune |
| Best streaming CER (TVSpeech @1040 ms) | 19.4% |
| Use when | low latency / low cost; English code-switch is light |

### `Warit/typhoon-asr-streaming-nemotron-0.6b`  ← best accuracy (default)
| Field | Value |
|---|---|
| File | `typhoon-asr-streaming-nemotron-0.6b.nemo` (~2.56 GB) |
| Architecture | FastConformer-Transducer (RNN-T), cache-aware streaming, **prompt-conditioned** |
| NeMo class | `EncDecRNNTBPEModelWithPrompt` |
| Tokenizer | **aggregate, 15135** = Nemotron multilingual 13087 + Thai BPE 2048 (Thai routed to ids 13087–15134) |
| Subsampling | 8× → 1 encoder frame = 80 ms |
| Multi-latency `att_context_size` | `[[56,3],[56,0],[56,6],[56,13]]` |
| Language prompt | **required**: `target_lang="th-TH"` (prompt id **32**); strip lang tags from output |
| Lineage | **adapted** from NVIDIA Nemotron 3.5 ASR Streaming 0.6B (already cache-aware) + extended tokenizer + numeric fine-tune |
| Best streaming CER (TVSpeech @1040 ms) | **14.1%** (4.5× lower than streamed full-context baseline) |
| Use when | best quality, numerics/jargon, lowest latency |

## 2. n-gram fusion language models (paired, tokenizer-locked)

Each n-gram is a **4-gram over sub-word tokens** and works **only** with its matching ASR
model's tokenizer. Built from training-domain + synthetic-keyword text (no evaluation data).

### `Warit/typhoon-asr-streaming-115m-ngram`
| Field | Value |
|---|---|
| File | `ngram_4gram_bpe2048.arpa` (~2.70 GB, KenLM ARPA) |
| Vocabulary | 2048 Thai BPE |
| Pairs with | `typhoon-asr-streaming-115m` |
| Load at inference | point `greedy.ngram_lm_model` at the `.arpa` |

### `Warit/typhoon-asr-streaming-nemotron-0.6b-ngram`
| Field | Value |
|---|---|
| File | `ngram_4gram_agg.nemo` (~2.40 GB, NeMo `NGramGPULanguageModel` binary) |
| Vocabulary | aggregate 15135 (Thai sub-tokens) |
| Pairs with | `typhoon-asr-streaming-nemotron-0.6b` |
| Load at inference | point `greedy.ngram_lm_model` at the `.nemo` |
| Why `.nemo`, not `.arpa` | the 15k aggregate vocab corrupts the ARPA `chr()` token encoding; the binary is the supported artifact (see [`SHALLOW_FUSION.md`](SHALLOW_FUSION.md)) |

> Phrase boosting needs **no model file** — it is built at decode time from a user word list.
> See [`SHALLOW_FUSION.md`](SHALLOW_FUSION.md).

## 3. Downloading

```python
from huggingface_hub import snapshot_download
import os
os.environ["HF_TOKEN"] = "<read-token-with-access-to-Warit>"

for repo in [
    "Warit/typhoon-asr-streaming-115m",
    "Warit/typhoon-asr-streaming-nemotron-0.6b",
    "Warit/typhoon-asr-streaming-115m-ngram",
    "Warit/typhoon-asr-streaming-nemotron-0.6b-ngram",
]:
    path = snapshot_download(repo_id=repo, token=os.environ["HF_TOKEN"])
    print(repo, "->", path)
```

`huggingface-cli download Warit/<repo> --local-dir <dir>` works too. Repos are private, so the
token must have read access to the hosting account.

## 4. Licensing (read before going public)

| Artifact | License situation |
|---|---|
| `typhoon-asr-streaming-nemotron-0.6b` (+ its n-gram) | Base = **NVIDIA Nemotron 3.5 ASR Streaming 0.6B**, **OpenMDW-1.1** (permissive; ship the license copy + preserve notices; no trademark clause). The HF card carries the lineage line **and a non-affiliation disclaimer** ("Nemotron" is an NVIDIA trademark, used only to identify the base model). Keep both. |
| `typhoon-asr-streaming-115m` (+ its n-gram) | Derived from **Typhoon ASR Real-time** (SCB DataX's own model). The card license is a **placeholder** — **confirm the real base license before making public.** |

**Do not publish:**
- the base NVIDIA Nemotron checkpoint (link to `nvidia/nemotron-3.5-asr-streaming-0.6b` instead);
- the **contaminated** n-gram (`lm_combined*`) used only as a memorization upper bound in the
  paper — it is trained on test references and would leak the benchmark.

When flipping repos to public: fix the 115m license, add author/citation to the cards, then
publish all four together.

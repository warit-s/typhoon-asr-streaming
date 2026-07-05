#!/bin/bash
# Build a NEW 4-gram shallow-fusion LM for the 0.6b aggregate-tokenizer model
# (typhoon-asr-streaming-nemotron-0.6b) from your own text corpus.
#
# The shipped fusion/ngram/ngram_4gram_agg.nemo was built this way. You only need this if you
# want to retrain the n-gram on a different/larger corpus. For the 115m (single 2048-BPE vocab)
# the standard NeMo train_kenlm path produces an .arpa directly — see docs/SHALLOW_FUSION.md §5.
#
# This applies the two build-time NeMo source edits from patches/nemo-agg-fusion.patch inline and
# trap-restores them, so it does not permanently modify your NeMo checkout. See SHALLOW_FUSION.md §5.
#
# Env (override as needed):
#   NEMO_ROOT   path to the pinned NeMo checkout (commit 907edfd)        [required]
#   KENLM_BIN   path to the kenlm build bin dir (lmplz, build_binary)    [required]
#   GPU         CUDA device index                                        [default 0]
#   CORPUS_TXT  newline-delimited Thai text corpus to train on           [required]
#   TRITON_CACHE_DIR  writable triton cache (GPU n-gram JIT-compiles)
set -uo pipefail

REPO="$(cd "$(dirname "$0")/.." && pwd)"
NEMO_ROOT="${NEMO_ROOT:?set NEMO_ROOT to your patched NeMo checkout}"
KENLM_BIN="${KENLM_BIN:?set KENLM_BIN to your kenlm build/bin dir}"
GPU="${GPU:-0}"
CORPUS_TXT="${CORPUS_TXT:?set CORPUS_TXT to your training text (one sentence per line)}"
OFFSET=13000
VOCAB=15135                                  # aggregate tokenizer size
MODEL="$REPO/models/typhoon-asr-streaming-nemotron-0.6b.nemo"
OUT_NEMO="$REPO/fusion/ngram/ngram_4gram_agg.custom.nemo"

TKLM="$NEMO_ROOT/scripts/asr_language_modeling/ngram_lm/train_kenlm.py"
KU="$NEMO_ROOT/nemo/collections/asr/parts/submodules/ngram_lm/kenlm_utils.py"
CONST="$NEMO_ROOT/nemo/collections/asr/parts/submodules/ngram_lm/constants.py"
export TRITON_CACHE_DIR="${TRITON_CACHE_DIR:-$REPO/.cache/triton}"; mkdir -p "$TRITON_CACHE_DIR"

WORK="$REPO/data/corpora"; mkdir -p "$WORK" "$REPO/fusion/ngram"
JSONL="$WORK/corpus_thtag.jsonl"

echo "[0/3] build JSONL corpus (per-line lang=th-TH so the AggregateTokenizer routes via Thai) ..."
python3 - "$CORPUS_TXT" "$JSONL" <<'PY'
import json, sys
src, dst = sys.argv[1], sys.argv[2]
n = 0
with open(src, encoding="utf-8") as fi, open(dst, "w", encoding="utf-8") as fo:
    for line in fi:
        t = line.rstrip("\n")
        if not t:
            continue
        fo.write(json.dumps({"text": t, "lang": "th-TH"}, ensure_ascii=False) + "\n"); n += 1
print("wrote", dst, n, "lines")
PY
[[ -s "$JSONL" ]] || { echo "JSONL BUILD FAILED"; exit 1; }

# --- apply the two build-time NeMo source edits (patches/nemo-agg-fusion.patch), trap-restore ---
cp "$KU" /tmp/ku.bak; cp "$CONST" /tmp/const.bak
trap 'cp /tmp/ku.bak "$KU"; cp /tmp/const.bak "$CONST"; echo "[trap] restored NeMo source"' EXIT
sed -i "/'EncDecRNNTBPEModel': 'subword',/a\\    'EncDecRNNTBPEModelWithPrompt': 'subword'," "$KU"
sed -i "s/DEFAULT_TOKEN_OFFSET = 100/DEFAULT_TOKEN_OFFSET = $OFFSET/" "$CONST"
echo "[1/3] patched NeMo (prompt-model reg + token offset $OFFSET)"

echo "[2/3] build subword ARPA from JSONL(th-TH) ..."
ARPA="$REPO/fusion/ngram/ngram_4gram_agg.custom.arpa"
CUDA_VISIBLE_DEVICES=$GPU python "$TKLM" nemo_model_file="$MODEL" \
  "train_paths=[$JSONL]" kenlm_model_file="${ARPA%.arpa}" ngram_length=4 \
  kenlm_bin_path="$KENLM_BIN" preserve_arpa=True save_nemo=False
[[ -f "${ARPA%.arpa}.tmp.arpa" && ! -f "$ARPA" ]] && mv "${ARPA%.arpa}.tmp.arpa" "$ARPA"
[[ -s "$ARPA" ]] || { echo "ARPA BUILD FAILED"; exit 1; }

# restore source before the (offset-independent) binary conversion
cp /tmp/ku.bak "$KU"; cp /tmp/const.bak "$CONST"

echo "[3/3] ARPA -> offset-independent .nemo binary ..."
CUDA_VISIBLE_DEVICES=$GPU python - "$ARPA" "$OFFSET" "$VOCAB" "$OUT_NEMO" <<'PY'
import sys
arpa, off, vocab, out = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]), sys.argv[4]
from nemo.collections.asr.parts.submodules.ngram_lm.ngram_lm_batched import NGramGPULanguageModel
NGramGPULanguageModel.from_arpa(lm_path=arpa, vocab_size=vocab, token_offset=off).save_to(out)
print("saved", out)
PY
[[ -s "$OUT_NEMO" ]] || { echo "NEMO CONVERT FAILED"; exit 1; }
echo "=== DONE: $OUT_NEMO ==="
echo "Point eval/decoding at it with NGRAM_DIR or greedy.ngram_lm_model=$OUT_NEMO"

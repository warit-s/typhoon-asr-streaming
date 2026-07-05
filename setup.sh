#!/bin/bash
# Quick environment check for the Typhoon Streaming Thai ASR repo.
# Does NOT install anything destructive — it verifies the pieces are in place and prints next steps.
set -uo pipefail
REPO="$(cd "$(dirname "$0")" && pwd)"
echo "repo: $REPO"

ok() { printf "  [ok]   %s\n" "$1"; }
bad() { printf "  [MISS] %s\n" "$1"; }

echo "== artifacts =="
for f in models/typhoon-asr-streaming-115m.nemo \
         models/typhoon-asr-streaming-nemotron-0.6b.nemo \
         fusion/ngram/ngram_4gram_bpe2048.arpa \
         fusion/ngram/ngram_4gram_agg.nemo; do
  [[ -s "$REPO/$f" ]] && ok "$f ($(du -h "$REPO/$f" | cut -f1))" || bad "$f"
done

echo "== NeMo (pinned source checkout) =="
NEMO_ROOT="${NEMO_ROOT:-/data/workspace/warit/NeMo}"
if [[ -f "$NEMO_ROOT/examples/asr/asr_cache_aware_streaming/speech_to_text_cache_aware_streaming_infer.py" ]]; then
  ok "NEMO_ROOT=$NEMO_ROOT (cache-aware streaming script found)"
else
  bad "NEMO_ROOT=$NEMO_ROOT — set NEMO_ROOT to your patched NeMo checkout (commit 907edfd)"
fi

echo "== python deps =="
python - <<'PY' 2>/dev/null && echo "  [ok]   core imports" || echo "  [MISS] run: pip install -r requirements.txt (in the right env)"
import nemo.collections.asr, torch, soundfile, omegaconf  # noqa
PY

cat <<EOF

Next steps:
  conda activate exp-boom-nemo            # or your env with the pinned NeMo
  export NEMO_ROOT=$NEMO_ROOT

  # 1) quick offline transcription
  python inference/infer.py --model models/typhoon-asr-streaming-nemotron-0.6b.nemo \\
      --audio clip.wav --target-lang th-TH

  # 2) live demo (Gradio, :7860)
  CUDA_VISIBLE_DEVICES=0 python demo/app.py

  # 3) streaming eval + shallow fusion (TVSpeech, all honest conditions @1040 ms)
  CUDA_VISIBLE_DEVICES=0 python eval/stream_eval.py \\
      --model models/typhoon-asr-streaming-nemotron-0.6b.nemo --prompt th-TH \\
      --chunk-sizes 13 --only baseline,ngram_agg,boost_agg --out results/demo.md

See README.md and docs/ for details.
EOF

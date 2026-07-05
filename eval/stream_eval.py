"""Phase 1 — streaming shallow-fusion eval.

Drives NeMo's cache-aware streaming script (correct encoder-cache + decoder-state carryover
across chunks — NOT the old naive chunk-and-concat) once per condition, then scores the saved
hypotheses with our Thai-correct CER + keyword recall (the script's WER is meaningless on
space-free Thai). Reports RTF. Compare against the offline numbers in master_results.md.

Usage (GPU):
  CUDA_VISIBLE_DEVICES=5 conda run --no-capture-output -n exp-boom-nemo \
      python -u eval/stream_eval.py            # full 570
      python -u eval/stream_eval.py --max-samples 5 --only baseline   # smoke
"""

from __future__ import annotations

import argparse
import json
import os
import re
import subprocess
import sys
import time
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).parent.parent))
from src.normalize import normalize
from eval.metrics import mean_cer
from eval.keyword_metrics import score_pairs, aggregate

ROOT = Path(__file__).parent.parent
# The cache-aware streaming inference script lives in the (patched) NeMo checkout, not this repo.
# Pin it with the NEMO_ROOT env var; see README.md / docs/HOSTING.md for the required NeMo build.
NEMO_ROOT = os.environ.get("NEMO_ROOT", "/data/workspace/warit/NeMo")
NEMO_SCRIPT = f"{NEMO_ROOT}/examples/asr/asr_cache_aware_streaming/speech_to_text_cache_aware_streaming_infer.py"
MODEL = str(ROOT / "models/typhoon-asr-streaming-nemotron-0.6b.nemo")
NG = os.environ.get("NGRAM_DIR", str(ROOT / "fusion/ngram"))
BOOST = os.environ.get("BOOST_LIST", str(ROOT / "fusion/boost_lists/tvspeech_keywords.txt"))

# Honest, shippable fusion conditions only. The contaminated `lm_combined*` n-grams (trained on
# TVSpeech test references — the paper's memorization upper bound) are NOT bundled in this repo;
# see docs/SHALLOW_FUSION.md §6 and docs/MODELS.md §4.
CONDITIONS = [
    ("baseline", []),
    # 115m (single 2048-BPE vocab) n-gram fusion: the ARPA pairs with typhoon-asr-streaming-115m.
    ("ngram_115m", ["rnnt_decoding.strategy=greedy_batch",
                    f"rnnt_decoding.greedy.ngram_lm_model={NG}/ngram_4gram_bpe2048.arpa",
                    "rnnt_decoding.greedy.ngram_lm_alpha=0.3"]),
    # 0.6b (aggregate 15k vocab) n-gram fusion: shipped as a .nemo binary (the 15k vocab corrupts
    # the ARPA chr-encoding). Pairs with typhoon-asr-streaming-nemotron-0.6b.
    ("ngram_agg", ["rnnt_decoding.strategy=greedy_batch",
                   f"rnnt_decoding.greedy.ngram_lm_model={NG}/ngram_4gram_agg.nemo",
                   "rnnt_decoding.greedy.ngram_lm_alpha=0.3"]),
    # Phrase boosting, single-vocab models (115m): no model file, built from the word list.
    ("boost", ["rnnt_decoding.strategy=greedy_batch",
               f"rnnt_decoding.greedy.boosting_tree.key_phrases_file={BOOST}",
               "rnnt_decoding.greedy.boosting_tree_alpha=0.5"]),
    # Phrase boosting, aggregate-tokenizer models (0.6b): route phrases via the th-TH sub-tokenizer.
    ("boost_agg", ["rnnt_decoding.strategy=greedy_batch",
                   f"rnnt_decoding.greedy.boosting_tree.key_phrases_file={BOOST}",
                   "rnnt_decoding.greedy.boosting_tree.source_lang=th-TH",
                   "rnnt_decoding.greedy.boosting_tree_alpha=0.5"]),
]

_TOOK = re.compile(r"took:\s*([\d.]+)\s*s")


def dump_manifest(workdir: Path, n: int | None) -> tuple[Path, float]:
    from datasets import load_dataset
    import soundfile as sf
    mandir = workdir / "audio"
    mandir.mkdir(parents=True, exist_ok=True)
    manifest = workdir / "manifest.jsonl"
    if manifest.exists():
        total = sum(json.loads(l)["duration"] for l in manifest.read_text().splitlines())
        return manifest, total
    ds = load_dataset("typhoon-ai/TVSpeech", split="test", trust_remote_code=True)
    if n:
        ds = ds.select(range(min(n, len(ds))))
    total = 0.0
    with manifest.open("w") as f:
        for i, row in enumerate(ds):
            a = np.asarray(row["audio"]["array"], dtype=np.float32)
            sr = row["audio"]["sampling_rate"]
            p = mandir / f"utt{i:04d}.wav"
            sf.write(str(p), a, sr, subtype="PCM_16")
            dur = len(a) / sr
            total += dur
            f.write(json.dumps({"audio_filepath": str(p), "text": row["sentence"],
                                "duration": dur}, ensure_ascii=False) + "\n")
    return manifest, total


def run_condition(name, extra, manifest, workdir, chunk_size, left_chunks, batch_size,
                  total_audio, model_arg, frame_ms, prompt=None):
    outdir = workdir / f"out_{name}_cs{chunk_size}_lc{left_chunks}"
    outdir.mkdir(parents=True, exist_ok=True)
    cmd = [sys.executable, NEMO_SCRIPT,
           model_arg, f"dataset_manifest={manifest}",
           f"output_path={outdir}", f"chunk_size={chunk_size}",
           f"left_chunks={left_chunks}", f"batch_size={batch_size}"]
    # prompt-conditioned models (e.g. Nemotron EncDecRNNTBPEModelWithPrompt) need the lang prompt;
    # strip the emitted <xx-XX> tag so CER is scored on bare Thai. Ignored by non-prompt models.
    if prompt:
        cmd += [f"target_lang={prompt}", "strip_lang_tags=true"]
    cmd += extra
    print(f"[stream] running '{name}' ...", flush=True)
    t0 = time.perf_counter()
    proc = subprocess.run(cmd, capture_output=True, text=True)
    wall = time.perf_counter() - t0
    if proc.returncode != 0:
        print(proc.stdout[-1500:]); print(proc.stderr[-2500:])
        raise RuntimeError(f"streaming run '{name}' failed (exit {proc.returncode})")
    log = proc.stdout + proc.stderr
    stream_secs = sum(float(x) for x in _TOOK.findall(log)) or wall

    out_json = next(outdir.glob("streaming_out_*.json"))
    refs, hyps = [], []
    for line in out_json.read_text().splitlines():
        if not line.strip():
            continue
        r = json.loads(line)
        refs.append(normalize(r["text"], "typhoon"))
        hyps.append(normalize(r["pred_text"], "typhoon"))
    cer = mean_cer(hyps, refs) * 100
    ag = aggregate(score_pairs(list(zip(refs, hyps))))
    rtf = stream_secs / total_audio if total_audio else float("nan")
    return {"name": name, "chunk_size": chunk_size, "latency_ms": chunk_size * frame_ms,
            "left_chunks": left_chunks, "n": len(hyps), "cer": cer,
            "recall": ag["recall"] * 100, "f1": ag["f1"] * 100, "rtf": rtf}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--workdir", default="/tmp/gs_stream")
    ap.add_argument("--max-samples", type=int, default=None)
    ap.add_argument("--chunk-size", type=int, default=100)
    ap.add_argument("--chunk-sizes", default=None, help="comma list; overrides --chunk-size (frontier)")
    ap.add_argument("--left-chunks", type=int, default=2)
    ap.add_argument("--batch-size", type=int, default=16)
    ap.add_argument("--only", default=None, help="comma list of condition names")
    ap.add_argument("--model", default=MODEL,
                    help="HF pretrained_name OR a local .nemo path (model-agnostic eval)")
    ap.add_argument("--frame-ms", type=int, default=80,
                    help="ms of audio per encoder frame = subsampling_factor * window_stride_ms "
                         "(8x * 10ms = 80 for FastConformer). latency_ms = chunk_size * frame_ms.")
    ap.add_argument("--prompt", default=None,
                    help="lang key for prompt-conditioned models (e.g. th-TH for Nemotron). "
                         "Sets target_lang + strip_lang_tags; ignored by non-prompt models.")
    ap.add_argument("--out", default="results/stream_eval.md")
    ap.add_argument("--ngram-alpha", type=float, default=None,
                    help="override ngram_lm_alpha in the selected condition(s) (for dev sweeps)")
    ap.add_argument("--boost-beta", type=float, default=None,
                    help="override boosting_tree_alpha in the selected condition(s) (for dev sweeps)")
    args = ap.parse_args()

    # model-agnostic: a local .nemo -> model_path=, otherwise an HF/NGC pretrained_name=
    if args.model.endswith(".nemo") or Path(args.model).exists():
        model_arg = f"model_path={Path(args.model).resolve()}"
    else:
        model_arg = f"pretrained_name={args.model}"
    print(f"[stream] model_arg = {model_arg}", flush=True)

    workdir = Path(args.workdir)
    manifest, total_audio = dump_manifest(workdir, args.max_samples)
    n_utt = sum(1 for _ in manifest.open())
    chunk_sizes = ([int(x) for x in args.chunk_sizes.split(",")] if args.chunk_sizes
                   else [args.chunk_size])
    print(f"[stream] {n_utt} utts, {total_audio:.0f}s audio, chunk_sizes={chunk_sizes}, "
          f"left_chunks={args.left_chunks}", flush=True)

    conds = CONDITIONS
    if args.only:
        want = {x.strip() for x in args.only.split(",")}
        conds = [c for c in CONDITIONS if c[0] in want]

    # dev-sweep: override the fusion weight in the selected condition(s)
    def _override(extra, key, val):
        out = [e for e in extra if not e.split("=")[0].endswith(key)]
        out.append(f"rnnt_decoding.greedy.{key}={val}")
        return out
    if args.ngram_alpha is not None:
        conds = [(n, _override(e, "ngram_lm_alpha", args.ngram_alpha)) for n, e in conds]
    if args.boost_beta is not None:
        conds = [(n, _override(e, "boosting_tree_alpha", args.boost_beta)) for n, e in conds]
    print(f"[stream] conditions: {[(n, e) for n, e in conds]}", flush=True)

    rows = []
    for cs in chunk_sizes:
        for name, extra in conds:
            rows.append(run_condition(name, extra, manifest, workdir, cs,
                                      args.left_chunks, args.batch_size, total_audio,
                                      model_arg, args.frame_ms, args.prompt))
            r = rows[-1]
            print(f"[stream] cs={cs} lc={args.left_chunks} {name}: CER={r['cer']:.2f}% "
                  f"recall={r['recall']:.1f}% RTF={r['rtf']:.4f}", flush=True)

    L = [f"# Streaming shallow fusion — TVSpeech (N={n_utt}, left_chunks={args.left_chunks}, "
         f"batch={args.batch_size})\n",
         "Cache-aware streaming (state carried across chunks). CER/keyword scored Thai-correctly "
         "(WER ignored). RTF = streaming wall-time / audio. Algorithmic latency ≈ chunk (ms).\n",
         "| chunk (ms) | condition | Stream CER% | Stream Kw-rec% | RTF |",
         "|---|---|---|---|---|"]
    for r in rows:
        L.append(f"| {r['chunk_size']} ({r['latency_ms']}) | {r['name']} | "
                 f"{r['cer']:.2f} | {r['recall']:.1f} | {r['rtf']:.4f} |")
    report = "\n".join(L) + "\n"
    Path(args.out).write_text(report, encoding="utf-8")
    print("\n" + report, flush=True)
    print(f"[stream] wrote {args.out}", flush=True)


if __name__ == "__main__":
    main()

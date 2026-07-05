#!/usr/bin/env python3
"""Quick transcription with a fine-tuned Nemotron 3.5 Thai model.

This is a convenience wrapper for spot checks. For true low-latency streaming
evaluation/serving, use NeMo's
`examples/asr/asr_cache_aware_streaming/speech_to_text_cache_aware_streaming_infer.py`
(wired up in eval.sh).
"""
import argparse

import torch
import nemo.collections.asr as nemo_asr


# latency (ms) -> att_context_size [left, right]; 1 frame = 80 ms
ATT_CONTEXT = {
    80: [56, 0], 160: [56, 1], 320: [56, 3], 560: [56, 6], 1120: [56, 13],
}


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--model", required=True,
                    help="Path to fine-tuned .nemo (or HF name nvidia/nemotron-3.5-asr-streaming-0.6b)")
    ap.add_argument("--audio", required=True, nargs="+", help="One or more wav files")
    ap.add_argument("--target-lang", default="th-TH")
    ap.add_argument("--latency-ms", type=int, default=320, choices=sorted(ATT_CONTEXT))
    args = ap.parse_args()

    device = "cuda" if torch.cuda.is_available() else "cpu"
    print(f"Loading {args.model} on {device} ...")

    if args.model.endswith(".nemo"):
        model = nemo_asr.models.ASRModel.restore_from(args.model, map_location=torch.device(device))
    else:
        model = nemo_asr.models.ASRModel.from_pretrained(args.model, map_location=torch.device(device))
    model.eval()

    # Set the streaming receptive field to the requested latency.
    try:
        model.encoder.set_default_att_context_size(ATT_CONTEXT[args.latency_ms])
    except Exception as e:  # not all builds expose this helper
        print(f"[warn] could not set att_context_size programmatically: {e}")

    # The prompt model is conditioned on the target language.
    kwargs = {"return_hypotheses": True}
    try:
        out = model.transcribe(audio=args.audio, target_lang=args.target_lang, **kwargs)
    except TypeError:
        # Older/newer signatures may not accept target_lang directly.
        print("[warn] transcribe() did not accept target_lang; falling back without it.")
        out = model.transcribe(audio=args.audio, **kwargs)

    # transcribe may return a nested list for RNNT — flatten one level.
    if out and isinstance(out, list) and out and isinstance(out[0], list):
        out = out[0]

    print("\n--- Transcriptions ---")
    for path, hyp in zip(args.audio, out):
        text = hyp.text if hasattr(hyp, "text") else hyp
        print(f"{path}\n  -> {text}\n")


if __name__ == "__main__":
    main()

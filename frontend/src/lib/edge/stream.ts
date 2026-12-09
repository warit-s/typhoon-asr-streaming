/** Pieces of the 33M demo's live mode: microphone audio as a stream of 16 kHz PCM16. */

import { EDGE_API, EDGE_MODEL } from "@/lib/edge/api";
import { TARGET_RATE } from "@/lib/edge/audio";

/** Address of one live session; the keyword list is fixed for the session. */
export function streamUrl(keywords: string[]): string {
  const query = new URLSearchParams({ model: EDGE_MODEL });
  if (keywords.length > 0) query.set("keywords", keywords.join("\n"));
  return `${EDGE_API.replace(/^http/, "ws")}/v1/stream?${query.toString()}`;
}

/**
 * A resampler to 16 kHz that is fed chunk by chunk: a windowed-sinc low-pass
 * at the input rate (so nothing above the new Nyquist folds back into the
 * speech band), then linear interpolation. The filter's memory and the
 * position of the next output sample are carried from one chunk to the next,
 * so the output is the same however the input is cut up.
 */
export function makeResampler(fromRate: number, toRate = TARGET_RATE) {
  if (fromRate === toRate) return (chunk: Float32Array) => chunk;

  const TAPS = 63;
  const cutoff = (0.45 * Math.min(fromRate, toRate)) / fromRate; // cycles per input sample
  const taps = new Float32Array(TAPS);
  let gain = 0;
  for (let i = 0; i < TAPS; i += 1) {
    const m = i - (TAPS - 1) / 2;
    const sinc = m === 0 ? 2 * cutoff : Math.sin(2 * Math.PI * cutoff * m) / (Math.PI * m);
    taps[i] = sinc * (0.54 - 0.46 * Math.cos((2 * Math.PI * i) / (TAPS - 1)));
    gain += taps[i];
  }
  for (let i = 0; i < TAPS; i += 1) taps[i] /= gain;

  const step = fromRate / toRate;
  let memory: Float32Array = new Float32Array(TAPS - 1); // the input the filter still needs
  let last = 0; // last filtered sample of the chunk before
  let pos = 0; // where the next output sample falls, in samples of the coming chunk (-1 = `last`)

  return (chunk: Float32Array) => {
    const n = chunk.length;
    if (n === 0) return new Float32Array(0);
    const padded = new Float32Array(TAPS - 1 + n);
    padded.set(memory);
    padded.set(chunk, TAPS - 1);
    const filtered = new Float32Array(n);
    for (let i = 0; i < n; i += 1) {
      let sum = 0;
      for (let k = 0; k < TAPS; k += 1) sum += taps[k] * padded[i + k];
      filtered[i] = sum;
    }
    memory = padded.slice(n);

    const out = new Float32Array(Math.ceil(n / step) + 2);
    let made = 0;
    while (pos < n - 1) {
      const at = Math.floor(pos);
      const a = at < 0 ? last : filtered[at];
      out[made] = a + (filtered[at + 1] - a) * (pos - at);
      made += 1;
      pos += step;
    }
    last = filtered[n - 1];
    pos -= n;
    return out.subarray(0, made);
  };
}

/** Float samples in [-1, 1] as little-endian PCM16, ready to send. */
export function toPcm16(samples: Float32Array): ArrayBuffer {
  const buffer = new ArrayBuffer(samples.length * 2);
  const view = new DataView(buffer);
  for (let i = 0; i < samples.length; i += 1) {
    const s = Math.max(-1, Math.min(1, samples[i] ?? 0));
    view.setInt16(i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }
  return buffer;
}

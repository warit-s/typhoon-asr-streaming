import type { Sample } from "./types";

export const BARS = 96;

/**
 * Bar heights for a sample — the precomputed RMS envelope of the real clip,
 * bucket-averaged down when fewer bars are requested (e.g. the mini player).
 */
export function heights(sample: Sample, n: number = BARS): number[] {
  const src = sample.bars;
  if (n >= src.length) return src;
  return Array.from({ length: n }, (_, i) => {
    const lo = Math.floor((i * src.length) / n);
    const hi = Math.max(lo + 1, Math.floor(((i + 1) * src.length) / n));
    let sum = 0;
    for (let j = lo; j < hi; j++) sum += src[j];
    // Quantise so SSR (Node) and client (browser) agree exactly on the
    // rendered `height: …%` string (avoids a hydration mismatch).
    return Math.round((sum / (hi - lo)) * 10000) / 10000;
  });
}

/** real clip length in seconds */
export function durationOf(sample: Sample): number {
  return sample.durationS;
}

const STOPS = [
  [177, 140, 240], // violet-light
  [124, 176, 214], // cerulean
  [240, 191, 169], // peach
];

/** colour along the strip: violet → cerulean → peach */
export function barColor(t: number): string {
  const p = t * (STOPS.length - 1);
  const i = Math.min(STOPS.length - 2, Math.floor(p));
  const local = p - i;
  const c = STOPS[i].map((v, k) => Math.round(v + (STOPS[i + 1][k] - v) * local));
  return `rgb(${c[0]} ${c[1]} ${c[2]})`;
}

export function fmtTime(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

/** clip-path that reveals the "played" portion up to fraction p */
export function playedClip(p: number): string {
  return `inset(0 ${(1 - p) * 100}% 0 0)`;
}

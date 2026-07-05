import type { Sample } from "./types";

export const BARS = 96;

/** deterministic pseudo-random in [0,1) */
export function rnd(seed: number): number {
  const x = Math.sin(seed) * 10000;
  return x - Math.floor(x);
}

export function seedOf(sample: Sample): number {
  return sample.id.split("").reduce((a, c) => a + c.charCodeAt(0), 0);
}

/** speech-like bar heights for a sample, stable per id (n bars) */
export function heights(sample: Sample, n: number = BARS): number[] {
  const seed = seedOf(sample);
  return Array.from({ length: n }, (_, i) => {
    const t = i / (n - 1);
    const env = Math.pow(Math.sin(Math.PI * t), 0.55); // taper the ends
    const wobble = 0.5 + 0.5 * Math.sin(t * 21 + seed) * Math.sin(t * 6.3 + seed * 1.7);
    const noise = rnd(i * 3.1 + seed * 13);
    const h = env * (0.22 + 0.78 * (0.6 * wobble + 0.4 * noise));
    const clamped = Math.max(0.08, Math.min(1, h));
    // Quantise so SSR (Node) and client (browser) agree exactly — Math.sin/pow
    // can differ in their last bits across V8 builds, which otherwise trips a
    // hydration mismatch on the rendered `height: …%` string.
    return Math.round(clamped * 10000) / 10000;
  });
}

/** simulated clip length in seconds (stable per sample) */
export function durationOf(sample: Sample): number {
  return 9 + (seedOf(sample) % 7);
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

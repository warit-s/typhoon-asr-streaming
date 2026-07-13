import type { Model } from "./types";

export interface MetricValue {
  value: string;
  tone: "up" | "down" | "flat";
  delta?: string;
}

export interface ModelMetrics {
  cer: MetricValue;
  recall: MetricValue | null;
  rtf: MetricValue;
}

/** Result of one real POST /v1/transcribe call. */
export interface TranscribeResult {
  text: string;
  rtf: number | null;
  firstTokenS: number | null;
  audioDurationS: number | null;
}

/** Character-level Levenshtein distance (rows-only DP, fine for utterance-length strings). */
function editDistance(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;
  let prev = Array.from({ length: n + 1 }, (_, j) => j);
  let curr = new Array(n + 1).fill(0);
  for (let i = 1; i <= m; i += 1) {
    curr[0] = i;
    for (let j = 1; j <= n; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
    }
    [prev, curr] = [curr, prev];
  }
  return prev[n];
}

/** Thai script isn't word-spaced the way transcript punctuation is — compare with
 * whitespace stripped, matching the paper's CER convention. */
function stripSpace(s: string): string {
  return s.replace(/\s+/g, "");
}

/** Character error rate (%) of a live hypothesis against the sample's known reference text. */
export function characterErrorRate(hypothesis: string, reference: string): number | null {
  const ref = stripSpace(reference);
  if (!ref.length) return null;
  const hyp = stripSpace(hypothesis);
  return Math.min(100, (editDistance(hyp, ref) / ref.length) * 100);
}

/** Fraction (0..1) of the given boost terms that literally appear in the hypothesis. */
export function termRecall(hypothesis: string, terms: string[]): number | null {
  if (!terms.length) return null;
  const hyp = hypothesis.toLowerCase();
  const hits = terms.filter((t) => hyp.includes(t.toLowerCase())).length;
  return hits / terms.length;
}

export function fmtSeconds(value: number | null | undefined): string {
  if (value === null || value === undefined) return "…";
  return `${value.toFixed(2)} s`;
}

/**
 * Live metric strip for one model's completed transcription: CER against the sample's
 * known reference, RTF straight from the backend response, and — for fusion-capable
 * models with active boost terms — how many of those terms actually landed.
 */
export function computeMetrics(
  model: Model,
  result: TranscribeResult,
  referenceText: string,
  activeTerms: string[]
): ModelMetrics {
  const cerValue = characterErrorRate(result.text, referenceText);
  const cer: MetricValue = {
    value: cerValue === null ? "—" : cerValue.toFixed(1),
    tone: cerValue === null ? "flat" : cerValue < 20 ? "up" : "down",
  };

  let recall: MetricValue | null = null;
  if (!model.collapses) {
    const r = termRecall(result.text, activeTerms);
    recall = {
      value: r === null ? "—" : `${Math.round(r * 100)}`,
      tone: r === null ? "flat" : r >= 0.99 ? "up" : r > 0 ? "flat" : "down",
    };
  }

  const rtf: MetricValue = {
    value: result.rtf === null ? "—" : result.rtf.toFixed(3),
    tone: result.rtf === null ? "flat" : result.rtf < 0.3 ? "up" : "flat",
  };

  return { cer, recall, rtf };
}

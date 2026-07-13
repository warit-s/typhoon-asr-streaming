/** cache-aware chunk latencies the backend accepts (server/routes_rest.py _VALID_LATENCIES) */
export type Latency = 1040 | 480 | 80;

/** A single Model.id (see lib/data.ts MODELS), or "all" to run every model at once.
 * Shared by the file-transcription and live-mic panels so both use one selector. */
export type SelectedModel = "all" | string;

/** A plain, always-correct span of Thai text. */
export interface PlainToken {
  kind: "plain";
  t: string;
}

/**
 * A code-switched keyword (brand / org / English term).
 * Wrong per-model until shallow fusion is enabled.
 */
export interface KeywordToken {
  kind: "kw";
  correct: string;
  /**
   * wrong spelling keyed by model id. Garbles come from the real 0.6B baseline
   * run; models without an entry fall back to the first available garble.
   */
  wrong: Record<string, string>;
}

/**
 * A rare proper noun the model has never seen.
 * Only fixed when the user adds it as a custom boost term.
 */
export interface CustomToken {
  kind: "custom";
  term: string;
  correct: string;
  wrong: string;
}

export type RefToken = PlainToken | KeywordToken | CustomToken;

export interface Sample {
  id: string;
  /** English display name of the domain */
  name: string;
  /** English one-line description of the entities in the clip */
  desc: string;
  /** short Thai clip description shown as sub-label */
  domainTh: string;
  /** suggested custom term the user can try boosting */
  suggest: string;
  /** URL of the real clip (served from public/) */
  audio: string;
  /** real clip length in seconds */
  durationS: number;
  /** precomputed RMS bar heights of the real clip (see waveform-bars.ts) */
  bars: number[];
  ref: RefToken[];
}

export type Badge = "best" | "base";

export interface Model {
  id: string;
  name: string;
  /** accent color used on the card */
  accent: string;
  badge?: Badge;
  /** short English descriptor of the decoding regime */
  tag: string;
  /** true for the full-context baseline (legacy_vad engine): no latency/fusion steering, no recall metric */
  collapses?: boolean;
}

import { SEVERITY } from "./data";
import type { Latency, Model, RefToken } from "./types";

export type TokenVariant = "plain" | "kw" | "custom" | "wrong" | "garble";

export interface TokenView {
  text: string;
  variant: TokenVariant;
}

/**
 * Decide how a single reference token renders for a given model, given the
 * current fusion switch and the list of user-added custom terms.
 * Mirrors the branching logic from the original demo.html mockup.
 */
export function tokenView(
  tok: RefToken,
  model: Model,
  fusion: boolean,
  custom: string[]
): TokenView {
  if (tok.kind === "kw") {
    if (fusion) return { text: tok.correct, variant: "kw" };
    return { text: tok.wrong[model.id] ?? tok.correct, variant: "wrong" };
  }
  if (tok.kind === "custom") {
    if (custom.includes(tok.term)) return { text: tok.correct, variant: "custom" };
    return { text: tok.wrong, variant: "wrong" };
  }
  return { text: tok.t, variant: "plain" };
}

/** deterministic pseudo-random in [0,1) — same seed → same garble. */
function rnd(seed: number): number {
  const x = Math.sin(seed) * 10000;
  return x - Math.floor(x);
}

/**
 * Corrupt a token for the collapsing full-context baseline. Higher latency
 * severity → more dropouts and truncation.
 */
export function garbleToken(tok: RefToken, idx: number, lat: Latency): string {
  const base =
    tok.kind === "plain" ? tok.t : tok.kind === "custom" ? tok.term : tok.correct;
  const sev = SEVERITY[lat];
  const r = rnd(idx * 7.3 + lat);
  if (r < sev * 0.55) return "·";
  if (r < sev) return base.slice(0, Math.max(1, Math.ceil(base.length * 0.4)));
  return base;
}

import type { RefToken } from "./types";

export type TokenVariant = "plain" | "kw" | "custom";

export interface TextSpan {
  text: string;
  variant: TokenVariant;
}

/** Flattens a sample's ref tokens to its known-correct plain text, for CER against a
 * real hypothesis (see lib/metrics.ts characterErrorRate). */
export function referenceText(refTokens: RefToken[]): string {
  return refTokens
    .map((tok) => (tok.kind === "plain" ? tok.t : tok.correct))
    .join("");
}

/**
 * Split a real hypothesis string into spans, highlighting any exact (case-insensitive)
 * occurrence of the sample's known keyword/custom boost terms. This marks spans the
 * model actually got right — it never fabricates a "wrong" spelling the way the old
 * scripted demo did.
 */
export function highlightSpans(text: string, refTokens: RefToken[]): TextSpan[] {
  if (!text) return [];

  const terms: Array<{ term: string; variant: TokenVariant }> = [];
  for (const tok of refTokens) {
    if (tok.kind === "kw") terms.push({ term: tok.correct, variant: "kw" });
    else if (tok.kind === "custom") terms.push({ term: tok.correct, variant: "custom" });
  }
  if (terms.length === 0) return [{ text, variant: "plain" }];

  // Longest-first so a longer term is never shadowed by a shorter one it contains.
  const sorted = [...terms].sort((a, b) => b.term.length - a.term.length);
  const pattern = sorted.map((t) => t.term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|");
  const re = new RegExp(`(${pattern})`, "gi");

  const spans: TextSpan[] = [];
  let lastIndex = 0;
  for (const match of text.matchAll(re)) {
    const index = match.index ?? 0;
    if (index > lastIndex) spans.push({ text: text.slice(lastIndex, index), variant: "plain" });
    const hit = sorted.find((t) => t.term.toLowerCase() === match[0].toLowerCase());
    spans.push({ text: match[0], variant: hit?.variant ?? "plain" });
    lastIndex = index + match[0].length;
  }
  if (lastIndex < text.length) spans.push({ text: text.slice(lastIndex), variant: "plain" });
  return spans;
}

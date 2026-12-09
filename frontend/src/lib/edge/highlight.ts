/** Where to draw attention in the two transcripts of the 33M demo. */

export interface Span {
  start: number;
  end: number;
}

export interface Segment {
  text: string;
  marked: boolean;
  /** index of the keyword hit this stretch shows (boosted transcript only) */
  hit?: number;
}

function merge(spans: Span[]): Span[] {
  const sorted = spans.filter((s) => s.end > s.start).sort((a, b) => a.start - b.start);
  const out: Span[] = [];
  for (const span of sorted) {
    const last = out[out.length - 1];
    if (last && span.start <= last.end) last.end = Math.max(last.end, span.end);
    else out.push({ ...span });
  }
  return out;
}

/** Every place where one of the heard keywords is written in the transcript. */
export function keywordSpans(text: string, heard: string[]): Span[] {
  const haystack = text.toLowerCase();
  const spans: Span[] = [];
  for (const word of new Set(heard.map((w) => w.toLowerCase()).filter(Boolean))) {
    let from = 0;
    for (;;) {
      const at = haystack.indexOf(word, from);
      if (at < 0) break;
      spans.push({ start: at, end: at + word.length });
      from = at + word.length;
    }
  }
  return merge(spans);
}

/**
 * The stretches of the plain transcript that the list replaced: for each
 * keyword span in the boosted transcript, the text between the same neighbours
 * in the plain one. Neighbours are found by aligning the two transcripts
 * (longest common subsequence over characters; they differ only around the
 * keywords, so the alignment outside them is exact).
 */
export function correctedSpans(plain: string, boosted: string, boostedKeywords: Span[]): Span[] {
  const n = plain.length;
  const m = boosted.length;
  if (n === 0 || m === 0 || boostedKeywords.length === 0 || n * m > 1_500_000) return [];

  const width = m + 1;
  const table = new Uint16Array((n + 1) * width);
  for (let i = n - 1; i >= 0; i -= 1) {
    for (let j = m - 1; j >= 0; j -= 1) {
      table[i * width + j] =
        plain[i] === boosted[j]
          ? table[(i + 1) * width + j + 1] + 1
          : Math.max(table[(i + 1) * width + j], table[i * width + j + 1]);
    }
  }
  // plainAt[j] = index in `plain` aligned with boosted[j], or -1
  const plainAt = new Int32Array(m).fill(-1);
  for (let i = 0, j = 0; i < n && j < m; ) {
    if (plain[i] === boosted[j]) {
      plainAt[j] = i;
      i += 1;
      j += 1;
    } else if (table[(i + 1) * width + j] >= table[i * width + j + 1]) i += 1;
    else j += 1;
  }

  const spans: Span[] = [];
  for (const keyword of boostedKeywords) {
    let before = -1;
    for (let j = keyword.start - 1; j >= 0; j -= 1) {
      if (plainAt[j] >= 0) {
        before = plainAt[j];
        break;
      }
    }
    let after = n;
    for (let j = keyword.end; j < m; j += 1) {
      if (plainAt[j] >= 0) {
        after = plainAt[j];
        break;
      }
    }
    const span = { start: before + 1, end: after };
    const same = plain.slice(span.start, span.end) === boosted.slice(keyword.start, keyword.end);
    if (span.end > span.start && !same) spans.push(span);
  }
  return merge(spans);
}

/**
 * Tie each marked stretch of the boosted transcript to the keyword hit it
 * shows, so a tap can play that moment of the audio. Hits and stretches both
 * come in spoken order; a stretch takes the first unused hit with its text.
 */
export function attachHits(parts: Segment[], hitTexts: string[]): Segment[] {
  const used = new Set<number>();
  return parts.map((part) => {
    if (!part.marked) return part;
    const text = part.text.toLowerCase();
    const index = hitTexts.findIndex((hit, i) => !used.has(i) && text.includes(hit.toLowerCase()));
    if (index < 0) return part;
    used.add(index);
    return { ...part, hit: index };
  });
}

export function segments(text: string, spans: Span[]): Segment[] {
  const out: Segment[] = [];
  let at = 0;
  for (const span of merge(spans)) {
    if (span.start > at) out.push({ text: text.slice(at, span.start), marked: false });
    out.push({ text: text.slice(span.start, span.end), marked: true });
    at = span.end;
  }
  if (at < text.length) out.push({ text: text.slice(at), marked: false });
  return out;
}

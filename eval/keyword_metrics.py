"""Keyword / jargon accuracy metrics for code-switching Thai ASR.

A *keyword* is any Latin-script token (a maximal [A-Za-z0-9]+ run containing at
least one Latin letter) that appears in the references. In this TVSpeech domain
the jargon is almost entirely English code-switch terms and acronyms
(SME, ESG, GDP, OECD, sustainability, ThaiPublica, SDGs, R&D -> RD, ...), so the
Latin-token set captures it automatically.

Why a separate metric: aggregate CER averages over thousands of Thai characters
and hides whether the *terms* got fixed. Keyword recall measures steerability
directly — did the system reproduce the spoken jargon?

Matching is occurrence-level and per utterance (multiset min of ref/hyp counts);
no positional alignment, which suits the no-word-boundary Thai setting. The
keyword vocabulary is derived from the reference side, so it is identical across
conditions and only the hypotheses change.

Case handling: matching is case-insensitive by default (we care that "digital"
was produced, not its capitalization). Exact-case recall is reported separately
because the Typhoon tokenizer is character-level and case-sensitive.
"""

from __future__ import annotations

import re
from collections import Counter
from dataclasses import dataclass

_LATIN_TOKEN = re.compile(r"[A-Za-z0-9]*[A-Za-z][A-Za-z0-9]*")


def latin_tokens(text: str, lower: bool = True) -> list[str]:
    """All Latin-script tokens (>=1 Latin letter) in `text`, in order."""
    toks = _LATIN_TOKEN.findall(text or "")
    return [t.lower() for t in toks] if lower else toks


@dataclass
class KW:
    """Per-keyword tallies accumulated over a set of (ref, hyp) pairs."""
    key: str
    ref_occ: int = 0      # times the keyword is spoken (across refs)
    hyp_occ: int = 0      # times the system output it (across hyps, vocab-restricted)
    tp: int = 0           # matched occurrences, case-insensitive
    tp_exact: int = 0     # matched occurrences, exact surface case

    @property
    def recall(self) -> float:
        return self.tp / self.ref_occ if self.ref_occ else float("nan")

    @property
    def recall_exact(self) -> float:
        return self.tp_exact / self.ref_occ if self.ref_occ else float("nan")

    @property
    def precision(self) -> float:
        return self.tp / self.hyp_occ if self.hyp_occ else float("nan")

    @property
    def f1(self) -> float:
        r, p = self.recall, self.precision
        if self.ref_occ == 0:
            return float("nan")
        if self.hyp_occ == 0 or (p + r) == 0:
            return 0.0
        return 2 * p * r / (p + r)


def score_pairs(pairs: list[tuple[str, str]]) -> dict[str, KW]:
    """Score a list of (ref_normalized, hyp_normalized) pairs.

    Returns {lowercased_keyword: KW}. The vocabulary is exactly the set of
    Latin tokens appearing in the references.
    """
    stats: dict[str, KW] = {}

    # Pass A: build vocab from refs; accumulate ref_occ and true positives.
    for ref, hyp in pairs:
        ref_ci = Counter(latin_tokens(ref, lower=True))
        hyp_ci = Counter(latin_tokens(hyp, lower=True))
        for k, c in ref_ci.items():
            st = stats.setdefault(k, KW(k))
            st.ref_occ += c
            st.tp += min(c, hyp_ci.get(k, 0))

        # Exact-case TP: match by surface form, attribute to the lowercased key.
        ref_cs = Counter(latin_tokens(ref, lower=False))
        hyp_cs = Counter(latin_tokens(hyp, lower=False))
        for s, c in ref_cs.items():
            stats[s.lower()].tp_exact += min(c, hyp_cs.get(s, 0))

    vocab = set(stats)

    # Pass B: count keyword-vocab occurrences in hypotheses (for precision).
    for _ref, hyp in pairs:
        hyp_ci = Counter(latin_tokens(hyp, lower=True))
        for k, c in hyp_ci.items():
            if k in vocab:
                stats[k].hyp_occ += c

    return stats


def aggregate(stats: dict[str, KW], keys: list[str] | None = None) -> dict:
    """Micro-averaged recall/precision/F1 over `keys` (default: all)."""
    if keys is None:
        keys = list(stats)
    ref = sum(stats[k].ref_occ for k in keys)
    hyp = sum(stats[k].hyp_occ for k in keys)
    tp = sum(stats[k].tp for k in keys)
    tpe = sum(stats[k].tp_exact for k in keys)
    recall = tp / ref if ref else float("nan")
    recall_exact = tpe / ref if ref else float("nan")
    precision = tp / hyp if hyp else float("nan")
    if precision == precision and (precision + recall) > 0:  # not NaN
        f1 = 2 * precision * recall / (precision + recall)
    else:
        f1 = 0.0
    return {
        "n_types": len(keys),
        "ref_occ": ref,
        "hyp_occ": hyp,
        "tp": tp,
        "recall": recall,
        "recall_exact": recall_exact,
        "precision": precision,
        "f1": f1,
    }

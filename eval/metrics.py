"""CER and RTF metrics for Thai ASR evaluation.

Thai has no word boundaries, so we use character-level edit distance (CER).
"""

from __future__ import annotations

import unicodedata


def cer(hypothesis: str, reference: str) -> float:
    """Character Error Rate = edit_distance(hyp_chars, ref_chars) / len(ref_chars).

    Returns 0.0 when both strings are empty, infinity when reference is empty
    but hypothesis is not.
    """
    h_chars = list(_clean(hypothesis))
    r_chars = list(_clean(reference))

    if not r_chars:
        return 0.0 if not h_chars else float("inf")

    dist = _edit_distance(h_chars, r_chars)
    return dist / len(r_chars)


def _clean(text: str) -> str:
    """NFC + strip leading/trailing whitespace. Inner spaces are kept as one char."""
    return unicodedata.normalize("NFC", text).strip()


def _edit_distance(h: list, r: list) -> int:
    """Standard Levenshtein distance (ins/del/sub each cost 1)."""
    m, n = len(h), len(r)
    # Single-row DP
    prev = list(range(n + 1))
    for i in range(1, m + 1):
        curr = [i] + [0] * n
        for j in range(1, n + 1):
            if h[i - 1] == r[j - 1]:
                curr[j] = prev[j - 1]
            else:
                curr[j] = 1 + min(prev[j], curr[j - 1], prev[j - 1])
        prev = curr
    return prev[n]


def mean_cer(hypotheses: list[str], references: list[str]) -> float:
    """Macro-average CER over a list of utterances."""
    assert len(hypotheses) == len(references), "Length mismatch"
    if not hypotheses:
        return 0.0
    total_dist = 0
    total_ref = 0
    for h, r in zip(hypotheses, references):
        h_chars = list(_clean(h))
        r_chars = list(_clean(r))
        if r_chars:
            total_dist += _edit_distance(h_chars, r_chars)
            total_ref += len(r_chars)
    return total_dist / total_ref if total_ref else 0.0

"""Thai text normalization — profile-driven so corpus and model transcripts stay in sync."""

from __future__ import annotations

import re
import unicodedata
from functools import lru_cache
from typing import Callable

try:
    from pythainlp.util import normalize as _pythainlp_normalize
    from pythainlp.util import num_to_thaiword
    _PYTHAINLP = True
except ImportError:
    _PYTHAINLP = False

# --------------------------------------------------------------------------- #
# Profile registry                                                              #
# --------------------------------------------------------------------------- #

_PROFILES: dict[str, Callable[[str], str]] = {}


def register_profile(name: str):
    def decorator(fn: Callable[[str], str]):
        _PROFILES[name] = fn
        return fn
    return decorator


def normalize(text: str, profile: str) -> str:
    """Normalize text using the named profile.

    The same profile must be used for both the n-gram training corpus and the
    model's reference transcripts — mismatch causes fusion to fight the model.
    """
    fn = _PROFILES.get(profile)
    if fn is None:
        raise ValueError(
            f"Unknown normalization profile '{profile}'. "
            f"Available: {sorted(_PROFILES)}"
        )
    return fn(text)


# --------------------------------------------------------------------------- #
# Shared helpers                                                                #
# --------------------------------------------------------------------------- #

def _strip_extra_whitespace(text: str) -> str:
    return re.sub(r"\s+", " ", text).strip()


def _remove_punctuation(text: str) -> str:
    # Remove Thai/Latin punctuation but keep Thai script and Latin letters/digits
    return re.sub(r"[^฀-๿a-zA-Z0-9\s]", "", text)


def _normalize_unicode(text: str) -> str:
    # NFC normalization — deduplicate combining characters
    return unicodedata.normalize("NFC", text)


def _normalize_mai_yamok(text: str) -> str:
    # Expand ๆ (mai yamok) to the preceding word — pythainlp handles this
    if _PYTHAINLP:
        return _pythainlp_normalize(text)
    # Minimal fallback: leave in place (upstream model may handle it)
    return text


# --------------------------------------------------------------------------- #
# Typhoon profile                                                               #
# Based on Typhoon ASR Realtime transcript conventions:                         #
#   - No punctuation except space                                               #
#   - NFC Unicode                                                               #
#   - mai yamok expanded                                                        #
#   - Numbers left as digits (model outputs digits, not words)                  #
#   - Mixed Thai/English preserved as-is                                        #
# --------------------------------------------------------------------------- #

@register_profile("typhoon")
def _normalize_typhoon(text: str) -> str:
    text = _normalize_unicode(text)
    text = _normalize_mai_yamok(text)
    text = _remove_punctuation(text)
    text = _strip_extra_whitespace(text)
    return text


# --------------------------------------------------------------------------- #
# Nemotron profile (placeholder — fill in when model conventions are known)    #
# --------------------------------------------------------------------------- #

@register_profile("nemotron")
def _normalize_nemotron(text: str) -> str:
    # TODO: update to match Nemotron's actual transcript convention
    # (e.g. different number verbalization, punctuation handling, etc.)
    return _normalize_typhoon(text)

"use client";

import { useState } from "react";
import { Chip } from "@/components/atoms/Chip";
import { cn } from "@/lib/cn";
import { KEYWORD_SETS, MAX_KEYWORD_CHARS, MAX_KEYWORDS, type KeywordSet } from "@/lib/edge/data";

/** a longer list shows this many words until it is opened */
const FOLD_AT = 12;

interface Props {
  /** the preset the list came from, null once it has been edited */
  activeSet: KeywordSet | null;
  words: string[];
  onPickSet: (set: KeywordSet) => void;
  onChangeWords: (words: string[]) => void;
}

/** The keyword list: ready-made sets to tap, and the words themselves. */
export function EdgeKeywordPanel({ activeSet, words, onPickSet, onChangeWords }: Props) {
  const [draft, setDraft] = useState("");
  const [expanded, setExpanded] = useState(false);
  const full = words.length >= MAX_KEYWORDS;
  const shown = expanded ? words : words.slice(0, FOLD_AT);

  const add = () => {
    const fresh = draft
      .split(/[\n,]/)
      .map((w) => w.trim().slice(0, MAX_KEYWORD_CHARS))
      .filter((w) => w && !words.some((have) => have.toLowerCase() === w.toLowerCase()));
    if (fresh.length > 0) onChangeWords([...words, ...fresh].slice(0, MAX_KEYWORDS));
    setDraft("");
  };

  return (
    <div className="glass rounded-2xl p-4 sm:p-5">
      <div className="flex items-baseline justify-between gap-3">
        <p className="font-[family-name:var(--font-display)] text-base font-semibold text-ink">
          Keyword list
        </p>
        <span className="text-[11px] text-faint">
          {words.length} {words.length === 1 ? "word" : "words"}
        </span>
      </div>
      <p className="mt-1 text-[12.5px] leading-relaxed text-muted">
        Sent along with the audio. The model writes a listed word only when it hears it.
      </p>

      <div className="-mx-1 mt-3.5 flex flex-wrap gap-1.5 px-1">
        {KEYWORD_SETS.map((set) => (
          <button
            key={set.id}
            type="button"
            onClick={() => onPickSet(set)}
            aria-pressed={activeSet?.id === set.id}
            className={cn(
              "rounded-full border px-3.5 py-2 text-[12.5px] font-semibold transition-colors",
              activeSet?.id === set.id
                ? "border-transparent bg-gradient-to-br from-violet to-violet-light text-white"
                : "border-hairline bg-white/[0.03] text-muted hover:text-ink"
            )}
          >
            <span className="mr-1.5 text-[10px] uppercase tracking-[0.08em] opacity-70">{set.lang}</span>
            {set.label}
          </button>
        ))}
      </div>

      <div className="mt-3.5 flex min-h-[30px] flex-wrap gap-1.5">
        {words.length === 0 ? (
          <span className="text-xs italic text-faint">The list is empty: pick a set or add a word.</span>
        ) : (
          <>
            {shown.map((word) => (
              <Chip
                key={word}
                label={word}
                onRemove={() => onChangeWords(words.filter((w) => w !== word))}
              />
            ))}
            {words.length > FOLD_AT && (
              <button
                type="button"
                onClick={() => setExpanded((open) => !open)}
                className="rounded-full border border-hairline bg-white/[0.03] px-3 py-1 text-xs font-semibold text-violet-light transition-colors hover:bg-white/[0.07]"
              >
                {expanded ? "Show fewer" : `+ ${words.length - FOLD_AT} more`}
              </button>
            )}
          </>
        )}
      </div>

      <div className="mt-3 flex gap-2">
        <input
          value={draft}
          disabled={full}
          maxLength={MAX_KEYWORD_CHARS * 4}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => event.key === "Enter" && add()}
          placeholder={full ? "The list is full" : "Add your own name or term"}
          aria-label="Add a keyword"
          className="min-w-0 flex-1 rounded-xl border border-hairline bg-white/[0.03] px-3.5 py-2.5 font-[family-name:var(--font-thai)] text-sm text-ink outline-none transition-all placeholder:text-faint focus:border-violet-light focus:bg-white/[0.06] focus:ring-2 focus:ring-violet/25 disabled:opacity-50"
        />
        <button
          type="button"
          onClick={add}
          disabled={full || !draft.trim()}
          className="flex-none rounded-xl border border-hairline bg-white/[0.04] px-4 text-sm font-semibold text-ink transition-colors hover:bg-white/[0.08] disabled:opacity-45"
        >
          Add
        </button>
      </div>

      {activeSet?.say && (
        <p className="mt-3.5 rounded-xl border border-hairline bg-white/[0.03] px-3.5 py-2.5 text-[12.5px] leading-relaxed text-faint">
          <span className="font-semibold text-violet-light">Try saying</span>{" "}
          <span className="font-[family-name:var(--font-thai)] text-[13.5px] text-ink/90">
            “{activeSet.say}”
          </span>
        </p>
      )}
    </div>
  );
}

"use client";

import { useState } from "react";
import { Chip } from "@/components/atoms/Chip";

interface Props {
  terms: string[];
  suggestion: string;
  onAdd: (term: string) => void;
  onRemove: (term: string) => void;
}

/** Free-text input + chip list for custom boost terms. */
export function TermInput({ terms, suggestion, onAdd, onRemove }: Props) {
  const [value, setValue] = useState("");

  const submit = () => {
    onAdd(value);
    setValue("");
  };

  return (
    <div className="flex min-w-0 basis-full flex-col gap-2 sm:min-w-[220px] sm:flex-1 sm:basis-0">
      <span className="text-xs text-muted">Custom boost terms</span>
      <div className="flex gap-2">
        <input
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && submit()}
          placeholder={`e.g. ${suggestion}`}
          className="min-w-0 flex-1 rounded-xl border border-hairline bg-white/[0.03] px-3.5 py-2.5 font-[family-name:var(--font-thai)] text-sm text-ink outline-none transition-all placeholder:text-faint focus:border-violet-light focus:bg-white/[0.06] focus:ring-2 focus:ring-violet/25"
        />
        <button
          type="button"
          onClick={submit}
          className="flex-none rounded-xl bg-gradient-to-br from-violet to-violet-light px-4 text-sm font-semibold text-white transition-transform active:scale-95"
        >
          Boost
        </button>
      </div>
      <div className="flex min-h-[26px] flex-wrap items-center gap-1.5">
        {terms.length === 0 ? (
          // one tap instead of typing the clip's hard word
          <button
            type="button"
            onClick={() => onAdd(suggestion)}
            className="inline-flex items-center gap-1.5 rounded-full border border-violet-light/45 bg-violet/15 px-3 py-1 font-[family-name:var(--font-thai)] text-xs font-semibold text-ink transition-colors hover:bg-violet/30 active:scale-95"
          >
            <span aria-hidden>+</span>
            Boost “{suggestion}”
          </button>
        ) : (
          terms.map((t) => (
            <Chip key={t} label={t} onRemove={() => onRemove(t)} />
          ))
        )}
      </div>
    </div>
  );
}

"use client";

import { useState } from "react";
import { Chip } from "@/components/atoms/Chip";
import { cn } from "@/lib/cn";

interface Props {
  terms: string[];
  suggestion: string;
  onAdd: (term: string) => void;
  onRemove: (term: string) => void;
  disabled?: boolean;
}

/** Inline free-text input + Boost button that turns entries into removable chips below.
 * Shared by the section-02 and live panels so both manage boost terms the same way. */
export function TermInput({ terms, suggestion, onAdd, onRemove, disabled }: Props) {
  const [value, setValue] = useState("");

  const submit = () => {
    if (disabled) return;
    onAdd(value);
    setValue("");
  };

  return (
    <div className={cn("flex min-w-[260px] flex-1 flex-col gap-2", disabled && "opacity-40")}>
      <div className="flex items-center gap-2.5">
        <span className="flex-none text-xs text-muted">Boost terms</span>
        <input
          value={value}
          disabled={disabled}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && submit()}
          placeholder={`e.g. ${suggestion}`}
          className="min-w-0 flex-1 rounded-lg border border-hairline bg-white/[0.03] px-3 py-1.5 font-[family-name:var(--font-thai)] text-sm text-ink outline-none transition-all placeholder:text-faint focus:border-violet-light focus:ring-2 focus:ring-violet/25 disabled:cursor-not-allowed"
        />
        <button
          type="button"
          onClick={submit}
          disabled={disabled}
          className="flex-none rounded-lg bg-gradient-to-br from-violet to-violet-light px-3.5 py-1.5 text-sm font-semibold text-white transition-transform active:scale-95 disabled:cursor-not-allowed"
        >
          Boost
        </button>
      </div>
      <div className="flex min-h-[24px] flex-wrap items-center gap-1.5">
        {terms.length === 0 ? (
          <span className="font-[family-name:var(--font-thai)] text-xs italic text-faint">
            try “{suggestion}”
          </span>
        ) : (
          terms.map((t) => <Chip key={t} label={t} onRemove={() => onRemove(t)} />)
        )}
      </div>
    </div>
  );
}

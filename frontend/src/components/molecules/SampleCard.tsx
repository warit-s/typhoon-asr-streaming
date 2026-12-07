import { cn } from "@/lib/cn";
import type { Sample } from "@/lib/types";
import { Waveform } from "@/components/atoms/Waveform";

interface Props {
  sample: Sample;
  index: number;
  active: boolean;
  onSelect: () => void;
}

/** Selectable voice-sample tile. */
export function SampleCard({ sample, index, active, onSelect }: Props) {
  return (
    <button
      type="button"
      onClick={onSelect}
      className={cn(
        "glass glass-hover group flex h-full w-full items-center gap-3.5 rounded-2xl p-4 text-left sm:gap-4 sm:p-6",
        active && "!border-violet ring-2 ring-violet/30"
      )}
    >
      <span
        className={cn(
          "grid h-12 w-12 flex-none place-items-center rounded-xl font-[family-name:var(--font-display)] text-xl font-semibold transition-colors sm:h-14 sm:w-14",
          active
            ? "bg-gradient-to-br from-violet to-violet-light text-white"
            : "bg-white/5 text-violet-light ring-1 ring-hairline"
        )}
      >
        {index + 1}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-base font-semibold text-ink">
          {sample.name}
        </span>
        <span className="block truncate text-[13.5px] text-muted">{sample.desc}</span>
      </span>
      <Waveform active={active} />
    </button>
  );
}

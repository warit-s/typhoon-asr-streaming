import { cn } from "@/lib/cn";
import type { EdgeSample } from "@/lib/edge/data";

interface Props {
  sample: EdgeSample;
  active: boolean;
  onSelect: () => void;
}

/** One tap-to-run clip of the 33M demo: loads the audio and its keyword list. */
export function EdgeSampleCard({ sample, active, onSelect }: Props) {
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={active}
      className={cn(
        "glass glass-hover flex w-full min-w-0 items-center gap-3 rounded-2xl p-3.5 text-left sm:p-4",
        active && "!border-violet ring-2 ring-violet/30"
      )}
    >
      <span
        className={cn(
          "grid h-11 w-11 flex-none place-items-center rounded-xl font-[family-name:var(--font-display)] text-[13px] font-semibold uppercase tracking-[0.06em] transition-colors",
          active
            ? "bg-gradient-to-br from-violet to-violet-light text-white"
            : "bg-white/5 text-violet-light ring-1 ring-hairline"
        )}
      >
        {sample.lang}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] font-semibold leading-snug text-ink">{sample.title}</span>
        <span className="mt-0.5 block text-[12.5px] leading-snug text-muted">{sample.note}</span>
      </span>
      <span className="flex-none font-[family-name:var(--font-display)] text-[11px] tabular-nums text-faint">
        {sample.seconds.toFixed(0)} s
      </span>
    </button>
  );
}

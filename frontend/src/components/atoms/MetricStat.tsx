import { cn } from "@/lib/cn";
import type { MetricValue } from "@/lib/metrics";

interface Props {
  label: string;
  metric: MetricValue | null;
  placeholder?: boolean;
}

const TONE: Record<NonNullable<MetricValue>["tone"], string> = {
  up: "text-good",
  down: "text-bad",
  flat: "text-ink",
};

/** A single labelled metric cell (CER, recall, RTF, first token). */
export function MetricStat({ label, metric, placeholder }: Props) {
  return (
    <div className="px-2 py-4 text-center">
      <div className="flex items-baseline justify-center font-[family-name:var(--font-display)] text-[21px] font-semibold leading-none">
        {placeholder || !metric ? (
          <span className="text-faint">—</span>
        ) : (
          <>
            <span className={cn(TONE[metric.tone])}>{metric.value}</span>
            {metric.delta && (
              <span className="ml-0.5 text-[10px] font-semibold text-good">
                {metric.delta}
              </span>
            )}
          </>
        )}
      </div>
      <div className="mt-2 text-[10px] font-semibold uppercase tracking-[0.06em] text-muted">
        {label}
      </div>
    </div>
  );
}

import { MetricStat } from "@/components/atoms/MetricStat";
import type { ModelMetrics } from "@/lib/metrics";

interface Props {
  metrics: ModelMetrics | null;
  firstToken: string | null;
  hasRecall: boolean;
  show: boolean;
}

/** The four-cell metric strip at the bottom of a model card. */
export function MetricsRow({ metrics, firstToken, hasRecall, show }: Props) {
  const p = !show || !metrics;
  return (
    <div className="grid grid-cols-4 divide-x divide-hairline border-t border-hairline bg-white/[0.02]">
      <MetricStat label="CER ↓" metric={p ? null : metrics.cer} placeholder={p} />
      <MetricStat
        label="Recall ↑"
        metric={p || !hasRecall ? null : metrics.recall}
        placeholder={p || !hasRecall}
      />
      <MetricStat label="RTF ↓" metric={p ? null : metrics.rtf} placeholder={p} />
      <MetricStat
        label="1st tok"
        metric={show && firstToken ? { value: firstToken, tone: "flat" } : null}
        placeholder={!show || !firstToken}
      />
    </div>
  );
}

import { SegButton } from "@/components/atoms/SegButton";
import { LATENCIES } from "@/lib/data";
import type { Latency } from "@/lib/types";

interface Props {
  value: Latency;
  onChange: (lat: Latency) => void;
}

/** Segmented control for the streaming chunk size (ms). */
export function LatencySelector({ value, onChange }: Props) {
  return (
    <div className="leading-tight">
      <span className="mb-1.5 block text-xs text-muted">Chunk latency</span>
      <div className="inline-flex gap-1 rounded-full border border-hairline bg-white/[0.03] p-1">
        {LATENCIES.map((lat) => (
          <SegButton key={lat} active={value === lat} onClick={() => onChange(lat)}>
            {lat === 80 ? "80 ms" : lat}
          </SegButton>
        ))}
      </div>
    </div>
  );
}

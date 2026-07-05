import { FusionToggle } from "@/components/molecules/FusionToggle";
import { LatencySelector } from "@/components/molecules/LatencySelector";
import { TermInput } from "@/components/molecules/TermInput";
import type { Latency } from "@/lib/types";

interface Props {
  fusion: boolean;
  onToggleFusion: () => void;
  lat: Latency;
  onChangeLat: (lat: Latency) => void;
  terms: string[];
  suggestion: string;
  onAddTerm: (term: string) => void;
  onRemoveTerm: (term: string) => void;
}

function Divider() {
  return <span className="hidden h-10 w-px bg-hairline lg:block" />;
}

/** The steering console: fusion, latency, and custom terms. */
export function ControlBar(props: Props) {
  return (
    <div className="glass flex flex-wrap items-center gap-x-6 gap-y-4 rounded-2xl p-4 sm:p-5">
      <FusionToggle on={props.fusion} onToggle={props.onToggleFusion} />
      <Divider />
      <LatencySelector value={props.lat} onChange={props.onChangeLat} />
      <Divider />
      <TermInput
        terms={props.terms}
        suggestion={props.suggestion}
        onAdd={props.onAddTerm}
        onRemove={props.onRemoveTerm}
      />
    </div>
  );
}

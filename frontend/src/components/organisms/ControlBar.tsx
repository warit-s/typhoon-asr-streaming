import { FusionToggle } from "@/components/molecules/FusionToggle";
import { LatencySelector } from "@/components/molecules/LatencySelector";
import { ModelSelector } from "@/components/molecules/ModelSelector";
import { TermInput } from "@/components/molecules/TermInput";
import type { Latency, SelectedModel } from "@/lib/types";

interface Props {
  fusion: boolean;
  onToggleFusion: () => void;
  lat: Latency;
  onChangeLat: (lat: Latency) => void;
  terms: string[];
  suggestion: string;
  onAddTerm: (term: string) => void;
  onRemoveTerm: (term: string) => void;
  model: SelectedModel;
  onChangeModel: (id: SelectedModel) => void;
}

function Divider() {
  return <span className="hidden h-10 w-px bg-hairline lg:block" />;
}

/** The steering console: model, fusion, latency, and custom terms — all four drive the
 * comparison cards below in section 04, live. */
export function ControlBar(props: Props) {
  return (
    <div className="glass flex flex-wrap items-center gap-x-6 gap-y-4 rounded-2xl p-4 sm:p-5">
      <ModelSelector value={props.model} onChange={props.onChangeModel} />
      <Divider />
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

import { FusionToggle } from "@/components/molecules/FusionToggle";
import { LatencySelector } from "@/components/molecules/LatencySelector";
import { ModelSelector } from "@/components/molecules/ModelSelector";
import { StrengthSlider } from "@/components/molecules/StrengthSlider";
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
  alpha: number;
  onChangeAlpha: (alpha: number) => void;
  model: SelectedModel;
  onChangeModel: (id: SelectedModel) => void;
}

/**
 * The steering console: model, fusion, latency, and custom terms — all four drive the
 * comparison cards below in section 03. Laid out to match the live-mic panel: a
 * model/latency row on top, then a bordered group binding the fusion switch to its
 * boost terms so their relationship reads at a glance.
 */
export function ControlBar(props: Props) {
  return (
    <div className="glass rounded-2xl p-4 sm:p-5">
      <div className="flex flex-col gap-3.5">
        {/* ── Model · chunk latency ── */}
        <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
          <ModelSelector value={props.model} onChange={props.onChangeModel} />
          <span className="hidden h-8 w-px bg-hairline sm:block" />
          <LatencySelector value={props.lat} onChange={props.onChangeLat} />
        </div>

        {/* ── Shallow fusion: master switch + its boost terms & strength, bound as one group ── */}
        <div className="flex flex-wrap items-center gap-x-5 gap-y-3 rounded-xl border border-hairline bg-white/[0.02] px-4 py-3">
          <FusionToggle on={props.fusion} onToggle={props.onToggleFusion} />
          <span className="hidden h-9 w-px bg-hairline lg:block" />
          <TermInput
            terms={props.terms}
            suggestion={props.suggestion}
            onAdd={props.onAddTerm}
            onRemove={props.onRemoveTerm}
            disabled={!props.fusion}
          />
          <StrengthSlider
            value={props.alpha}
            onChange={props.onChangeAlpha}
            disabled={!props.fusion}
          />
        </div>
      </div>
    </div>
  );
}

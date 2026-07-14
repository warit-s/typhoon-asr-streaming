import { cn } from "@/lib/cn";
import { computeMetrics } from "@/lib/metrics";
import { referenceText } from "@/lib/tokens";
import type { Model, RefToken } from "@/lib/types";
import type { FileTranscribeState } from "@/lib/useFileTranscription";
import { ModelCardHeader } from "@/components/molecules/ModelCardHeader";
import { Transcript } from "@/components/molecules/Transcript";
import { MetricsRow } from "@/components/molecules/MetricsRow";

interface Props {
  model: Model;
  state: FileTranscribeState;
  refTokens: RefToken[];
  fusion: boolean;
  custom: string[];
}

/** A single model column: header, real transcript, and a live metric strip computed
 * from the actual backend response. */
export function ModelCard({ model, state, refTokens, fusion, custom }: Props) {
  const dotState =
    state.status === "error" ? "dead" : state.status === "done" ? "live" : "idle";

  const done = state.status === "done";
  const metrics = done
    ? computeMetrics(model, state, referenceText(refTokens), fusion ? custom : [])
    : null;
  const firstToken = done && state.firstTokenS != null ? `${state.firstTokenS.toFixed(2)} s` : null;
  const best = model.badge === "best";

  return (
    <div
      className={cn(
        "glass flex h-full flex-col overflow-hidden rounded-2xl",
        best && "gradient-border glow-warm"
      )}
    >
      <ModelCardHeader model={model} dotState={dotState} />
      <div className="h-[210px] overflow-y-auto overscroll-contain" data-lenis-prevent>
        <Transcript state={state} refTokens={refTokens} />
      </div>
      <MetricsRow
        metrics={metrics}
        firstToken={firstToken}
        hasRecall={!model.collapses}
        show={done}
      />
    </div>
  );
}

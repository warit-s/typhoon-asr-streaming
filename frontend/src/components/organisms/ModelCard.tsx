import { cn } from "@/lib/cn";
import { computeMetrics } from "@/lib/metrics";
import type { Latency, Model, RefToken } from "@/lib/types";
import type { ModelStream } from "@/lib/useStreamingDemo";
import { ModelCardHeader } from "@/components/molecules/ModelCardHeader";
import { Transcript } from "@/components/molecules/Transcript";
import { MetricsRow } from "@/components/molecules/MetricsRow";

interface Props {
  model: Model;
  stream: ModelStream;
  refTokens: RefToken[];
  lat: Latency;
  fusion: boolean;
  custom: string[];
}

/** A single model column: header, streaming transcript, and metric strip. */
export function ModelCard({ model, stream, refTokens, lat, fusion, custom }: Props) {
  const dotState =
    stream.phase === "idle" || stream.phase === "buffering"
      ? "idle"
      : model.collapses
        ? "dead"
        : "live";

  const done = stream.phase === "done";
  const metrics = done
    ? computeMetrics(model, lat, fusion, custom.length)
    : null;
  const best = model.badge === "best";

  return (
    <div
      className={cn(
        "glass flex h-full flex-col overflow-hidden rounded-2xl",
        best && "gradient-border glow-warm"
      )}
    >
      <ModelCardHeader model={model} dotState={dotState} />
      <div
        className="min-h-[132px] lg:h-[210px] lg:overflow-y-auto lg:overscroll-contain"
        data-lenis-prevent
      >
        <Transcript
          model={model}
          stream={stream}
          refTokens={refTokens}
          lat={lat}
          fusion={fusion}
          custom={custom}
        />
      </div>
      <MetricsRow
        metrics={metrics}
        firstToken={stream.firstToken}
        hasRecall={!model.collapses}
        show={done}
      />
    </div>
  );
}

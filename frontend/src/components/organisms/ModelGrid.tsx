import { Reveal } from "@/components/atoms/Reveal";
import { ModelCard } from "@/components/organisms/ModelCard";
import { MODELS } from "@/lib/data";
import type { Latency, RefToken } from "@/lib/types";
import type { ModelStream } from "@/lib/useStreamingDemo";

interface Props {
  streams: Record<string, ModelStream>;
  refTokens: RefToken[];
  lat: Latency;
  fusion: boolean;
  custom: string[];
}

/** Side-by-side comparison of all models, revealed with a stagger. */
export function ModelGrid({ streams, refTokens, lat, fusion, custom }: Props) {
  return (
    <div className="grid items-stretch gap-5 lg:grid-cols-3">
      {MODELS.map((m, i) => (
        <Reveal key={m.id} dir="up" delay={i * 0.1} amount={0.2} className="h-full">
          <ModelCard
            model={m}
            stream={streams[m.id]}
            refTokens={refTokens}
            lat={lat}
            fusion={fusion}
            custom={custom}
          />
        </Reveal>
      ))}
    </div>
  );
}

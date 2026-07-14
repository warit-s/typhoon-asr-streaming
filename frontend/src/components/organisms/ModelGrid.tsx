import { cn } from "@/lib/cn";
import { Reveal } from "@/components/atoms/Reveal";
import { ModelCard } from "@/components/organisms/ModelCard";
import { MODELS } from "@/lib/data";
import type { RefToken, SelectedModel } from "@/lib/types";
import type { FileTranscribeMap } from "@/lib/useFileTranscription";

interface Props {
  streams: FileTranscribeMap;
  refTokens: RefToken[];
  fusion: boolean;
  custom: string[];
  selectedModel: SelectedModel;
}

/** Side-by-side comparison of the selected model(s), revealed with a stagger. A single
 * selection renders one centered card instead of the usual three-column grid. */
export function ModelGrid({ streams, refTokens, fusion, custom, selectedModel }: Props) {
  const shown = selectedModel === "all" ? MODELS : MODELS.filter((m) => m.id === selectedModel);

  return (
    <div
      className={cn(
        "grid items-stretch gap-5",
        shown.length === 1 ? "mx-auto max-w-xl" : "lg:grid-cols-3"
      )}
    >
      {shown.map((m, i) => (
        <Reveal key={m.id} dir="up" delay={i * 0.1} amount={0.2} className="h-full">
          <ModelCard
            model={m}
            state={streams[m.id]}
            refTokens={refTokens}
            fusion={fusion}
            custom={custom}
          />
        </Reveal>
      ))}
    </div>
  );
}

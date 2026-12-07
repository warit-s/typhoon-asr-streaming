import { Token } from "@/components/atoms/Token";
import { Cursor } from "@/components/atoms/Cursor";
import { garbleToken, tokenView } from "@/lib/tokens";
import type { ModelStream } from "@/lib/useStreamingDemo";
import type { Latency, Model, RefToken } from "@/lib/types";

interface Props {
  model: Model;
  stream: ModelStream;
  refTokens: RefToken[];
  lat: Latency;
  fusion: boolean;
  custom: string[];
}

/** Live transcript area — reveals tokens as the model "streams". */
export function Transcript({ model, stream, refTokens, lat, fusion, custom }: Props) {
  const { phase, revealed, noOutput } = stream;

  if (phase === "idle") {
    return (
      <p className="p-6 text-base italic text-faint">
        Select a voice sample to begin.
      </p>
    );
  }

  if (phase === "buffering") {
    return (
      <p className="p-6 text-base italic">
        <span className="shimmer-text">◐ buffering look-ahead…</span>
      </p>
    );
  }

  if (noOutput) {
    return (
      <p className="p-6 font-[family-name:var(--font-thai)] text-base italic text-bad">
        — no valid output —
      </p>
    );
  }

  const shown = refTokens.slice(0, revealed);
  const streaming = phase === "streaming";
  const suppressed = model.collapses && lat === 80; // baseline emits nothing at 80 ms

  return (
    <p className="p-5 font-[family-name:var(--font-thai)] text-base leading-[1.85] sm:p-6">
      {!suppressed &&
        shown.map((tok, i) => {
          const view = model.collapses
            ? { text: garbleToken(tok, i, lat), variant: "garble" as const }
            : tokenView(tok, model, fusion, custom);
          return (
            <span key={i}>
              <Token text={view.text} variant={view.variant} />{" "}
            </span>
          );
        })}
      {streaming && <Cursor />}
    </p>
  );
}

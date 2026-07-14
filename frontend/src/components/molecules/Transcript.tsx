import { Token } from "@/components/atoms/Token";
import { highlightSpans } from "@/lib/tokens";
import type { RefToken } from "@/lib/types";
import type { FileTranscribeState } from "@/lib/useFileTranscription";

interface Props {
  state: FileTranscribeState;
  refTokens: RefToken[];
}

/** Transcript area for one model card: a real hypothesis from the live backend, with
 * known keywords/boost terms highlighted wherever the model actually got them right. */
export function Transcript({ state, refTokens }: Props) {
  if (state.status === "idle") {
    return (
      <p className="p-6 text-base italic text-faint">
        Select a voice sample to begin.
      </p>
    );
  }

  if (state.status === "loading") {
    return (
      <p className="p-6 text-base italic">
        <span className="shimmer-text">◐ transcribing…</span>
      </p>
    );
  }

  if (state.status === "error") {
    return (
      <p className="p-6 text-base italic text-bad">
        {state.error || "— request failed —"}
      </p>
    );
  }

  if (!state.text.trim()) {
    return (
      <p className="p-6 font-[family-name:var(--font-thai)] text-base italic text-bad">
        — no output —
      </p>
    );
  }

  return (
    <p className="p-6 font-[family-name:var(--font-thai)] text-base leading-[1.85]">
      {highlightSpans(state.text, refTokens).map((span, i) => (
        <Token key={i} text={span.text} variant={span.variant} />
      ))}
    </p>
  );
}

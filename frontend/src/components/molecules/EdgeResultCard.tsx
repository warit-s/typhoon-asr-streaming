import { cn } from "@/lib/cn";
import type { EdgeTranscript } from "@/lib/edge/api";
import type { Segment } from "@/lib/edge/highlight";

export type OutcomePhase = "idle" | "loading" | "done" | "error";

export interface Outcome {
  phase: OutcomePhase;
  result?: EdgeTranscript;
  error?: string;
}

interface Props {
  title: string;
  /** which highlight a marked stretch gets */
  tone: "plain" | "boosted";
  outcome: Outcome;
  segments: Segment[];
  /** shown while nothing has been run for this card */
  idleText: string;
  /** called with the hit index when a marked stretch that has one is tapped */
  onTapHit?: (hit: number) => void;
  /**
   * While the clip is being played and streamed: what has been written so far.
   * The card shows this instead of the outcome until the stream is over.
   */
  live?: { closed: Segment[]; open: Segment[] } | null;
  children?: React.ReactNode;
}

const MARK: Record<Props["tone"], string> = {
  plain: "text-bad underline decoration-bad/60 decoration-wavy underline-offset-4",
  boosted:
    "rounded bg-pink/20 px-1 font-semibold text-pink [box-decoration-break:clone] [-webkit-box-decoration-break:clone]",
};

function speed(result: EdgeTranscript) {
  if (!result.computeMs || !result.audioSeconds) return null;
  const times = (result.audioSeconds * 1000) / result.computeMs;
  return `${result.computeMs.toFixed(0)} ms · ${times.toFixed(0)}× real time`;
}

/** One transcript of the 33M demo, with the stretches worth looking at marked. */
export function EdgeResultCard({
  title,
  tone,
  outcome,
  segments,
  idleText,
  onTapHit,
  live = null,
  children,
}: Props) {
  const { phase, result, error } = outcome;
  if (live) {
    const empty = live.closed.length === 0 && live.open.length === 0;
    return (
      <div className="rounded-2xl border border-violet-light/35 bg-void/35 p-4">
        <div className="mb-2.5 flex items-center justify-between gap-3">
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-faint">{title}</p>
          <span className="flex-none text-[11px] font-semibold uppercase tracking-[0.12em] text-violet-light">
            live
          </span>
        </div>
        <p
          aria-live="polite"
          data-live="true"
          className="min-h-[3.4em] break-words font-[family-name:var(--font-thai)] text-[17px] leading-[1.75] text-ink sm:text-lg"
        >
          {empty && <span className="shimmer-text text-[15px] italic">listening…</span>}
          {live.closed.map((segment, i) => (
            <span key={`c${i}`} className={segment.marked ? MARK[tone] : undefined}>
              {segment.text}
            </span>
          ))}
          {live.closed.length > 0 && live.open.length > 0 && " "}
          {/* the sentence the model is still rewriting */}
          <span className="text-violet-light">
            {live.open.map((segment, i) => (
              <span key={`o${i}`} className={segment.marked ? MARK[tone] : undefined}>
                {segment.text}
              </span>
            ))}
          </span>
          <span
            aria-hidden
            className="ml-0.5 inline-block h-[1.1em] w-[2px] animate-[blink_1s_step-end_infinite] bg-violet-light align-[-0.18em]"
          />
        </p>
      </div>
    );
  }
  return (
    <div
      className={cn(
        "rounded-2xl border border-hairline bg-void/35 p-4",
        tone === "boosted" && phase === "done" && "border-pink/30"
      )}
    >
      <div className="mb-2.5 flex items-center justify-between gap-3">
        <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-faint">{title}</p>
        {phase === "done" && result && speed(result) && (
          <span className="flex-none font-[family-name:var(--font-display)] text-[11px] tabular-nums text-muted">
            {speed(result)}
          </span>
        )}
      </div>

      <p
        aria-live="polite"
        className="min-h-[3.4em] break-words font-[family-name:var(--font-thai)] text-[17px] leading-[1.75] text-ink sm:text-lg"
      >
        {phase === "idle" && <span className="text-[15px] italic text-faint">{idleText}</span>}
        {phase === "loading" && <span className="shimmer-text text-[15px] italic">transcribing…</span>}
        {phase === "error" && <span className="text-[15px] text-bad">{error}</span>}
        {phase === "done" &&
          (segments.length === 0 ? (
            <span className="text-[15px] italic text-faint">(no speech recognised)</span>
          ) : (
            segments.map((segment, i) =>
              segment.marked && segment.hit !== undefined && onTapHit ? (
                <button
                  key={i}
                  type="button"
                  onClick={() => onTapHit(segment.hit as number)}
                  title="Hear this word"
                  className={cn(
                    MARK[tone],
                    "cursor-pointer text-left transition-colors hover:bg-pink/35 active:bg-pink/45"
                  )}
                >
                  {segment.text}
                </button>
              ) : (
                <span key={i} className={segment.marked ? MARK[tone] : undefined}>
                  {segment.text}
                </span>
              )
            )
          ))}
      </p>
      {children}
    </div>
  );
}

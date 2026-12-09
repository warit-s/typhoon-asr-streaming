"use client";

import { useEffect, useMemo, useRef } from "react";
import { cn } from "@/lib/cn";
import { keywordSpans, segments } from "@/lib/edge/highlight";
import type { LiveLine, LiveStats, LiveStatus } from "@/lib/edge/useLiveTranscript";

interface Props {
  status: LiveStatus;
  lines: LiveLine[];
  stats: LiveStats;
  /** how many words the list holds (0 = no list is applied) */
  listed: number;
  notice: string | null;
}

const MARK =
  "rounded bg-pink/20 px-1 font-semibold text-pink [box-decoration-break:clone] [-webkit-box-decoration-break:clone]";

/**
 * The running transcript of the 33M demo's live mode. Closed sentences are
 * set in the normal ink; the one being spoken is tinted, because the model
 * rewrites it with every half second it hears.
 */
export function EdgeLiveCard({ status, lines, stats, listed, notice }: Props) {
  const boxRef = useRef<HTMLDivElement>(null);
  const pinnedRef = useRef(true);

  // follow the newest text unless the visitor has scrolled back to read
  useEffect(() => {
    const box = boxRef.current;
    if (box && pinnedRef.current) box.scrollTop = box.scrollHeight;
  }, [lines]);

  const heard = useMemo(() => {
    const counts = new Map<string, number>();
    for (const line of lines) {
      for (const hit of line.hits) counts.set(hit.text, (counts.get(hit.text) ?? 0) + 1);
    }
    return [...counts.entries()];
  }, [lines]);

  const active = status === "listening" || status === "starting";
  const empty = lines.length === 0;

  return (
    <div className={cn("rounded-2xl border border-hairline bg-void/35 p-4", active && "border-violet-light/35")}>
      <div className="mb-2.5 flex items-center justify-between gap-3">
        <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-faint">
          {listed > 0 ? `Live · with the list (${listed})` : "Live · no list"}
        </p>
        {stats.decodeMs !== null && (
          <span className="flex-none font-[family-name:var(--font-display)] text-[11px] tabular-nums text-muted">
            rewritten in {stats.decodeMs.toFixed(0)} ms
          </span>
        )}
      </div>

      <div
        ref={boxRef}
        data-lenis-prevent
        onScroll={(event) => {
          const box = event.currentTarget;
          pinnedRef.current = box.scrollHeight - box.scrollTop - box.clientHeight < 48;
        }}
        aria-live="polite"
        className="max-h-[46vh] min-h-[7.5em] overflow-y-auto overscroll-contain break-words font-[family-name:var(--font-thai)] text-[17px] leading-[1.75] text-ink sm:text-lg lg:max-h-[50vh]"
      >
        {empty && (
          <span className={cn("text-[15px] italic", active ? "shimmer-text" : "text-faint")}>
            {status === "starting"
              ? "Waiting for the microphone…"
              : status === "listening"
                ? "Listening. Say something in Thai or English."
                : status === "finishing"
                  ? "Finishing…"
                  : "Press Live and just talk. The transcript follows you."}
          </span>
        )}
        {lines.map((line) => (
          <span
            key={line.key}
            data-final={line.final}
            className={cn("transition-colors duration-300", !line.final && "text-violet-light")}
          >
            {segments(line.text, keywordSpans(line.text, line.hits.map((hit) => hit.text))).map((part, i) => (
              <span key={i} className={part.marked ? MARK : undefined}>
                {part.text}
              </span>
            ))}
            {!line.final && (
              <span
                aria-hidden
                className="ml-0.5 inline-block h-[1.1em] w-[2px] animate-[blink_1s_step-end_infinite] bg-violet-light align-[-0.18em]"
              />
            )}{" "}
          </span>
        ))}
      </div>

      {heard.length > 0 && (
        <p className="mt-3 border-t border-hairline pt-2.5 text-[12px] leading-relaxed text-muted">
          Heard from the list:{" "}
          {heard.map(([word, count], i) => (
            <span key={word}>
              {i > 0 && ", "}
              <span className="whitespace-nowrap font-[family-name:var(--font-thai)] text-pink">{word}</span>
              {count > 1 && (
                <span className="font-[family-name:var(--font-display)] text-[10.5px] tabular-nums text-muted">
                  {" "}
                  ×{count}
                </span>
              )}
            </span>
          ))}
        </p>
      )}

      {notice && (
        <p role="status" className="mt-3 rounded-xl border border-bad/30 bg-bad/10 px-3.5 py-2.5 text-[13px] leading-relaxed text-bad">
          {notice}
        </p>
      )}
    </div>
  );
}

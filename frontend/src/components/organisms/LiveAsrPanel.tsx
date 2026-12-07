"use client";

import { useMemo, useRef, useState } from "react";
import { useLenis } from "lenis/react";
import { SegButton } from "@/components/atoms/SegButton";
import { Toggle } from "@/components/atoms/Toggle";
import {
  type LiveAsrConfig,
  type LiveAsrLatency,
  type LiveAsrModel,
  useRealtimeAsr,
} from "@/lib/useRealtimeAsr";
import { cn } from "@/lib/cn";
import { useCompact } from "@/lib/useCompact";

// values = demo/asr_engine.py MODELS keys; labels = the release ids shown
// on the comparison cards (lib/data.ts), so the page uses one naming scheme.
const MODELS: Array<{ value: LiveAsrModel; label: string }> = [
  { value: "typhoon-asr-streaming-115m", label: "typhoon-asr-streaming-115m" },
  {
    value: "typhoon-asr-streaming-nemotron-0.6b (best)",
    label: "typhoon-asr-streaming-nemotron-0.6b (best)",
  },
];

const LATENCIES: LiveAsrLatency[] = [1040, 480, 80];

function fmtSeconds(value: number | null) {
  if (value === null) return "…";
  return `${value.toFixed(2)} s`;
}

function fmtRtf(value: number | null) {
  if (value === null) return "…";
  return value.toFixed(3);
}

export function LiveAsrPanel() {
  const [model, setModel] = useState<LiveAsrModel>("typhoon-asr-streaming-115m");
  const [latencyMs, setLatencyMs] = useState<LiveAsrLatency>(1040);
  const [steering, setSteering] = useState(false);
  const [terms, setTerms] = useState("");
  const [alpha, setAlpha] = useState(1);
  const live = useRealtimeAsr();
  const compact = useCompact();
  const lenis = useLenis();
  const actionsRef = useRef<HTMLDivElement>(null);

  const busy = live.status === "connecting" || live.status === "listening" || live.status === "stopping";
  const config: LiveAsrConfig = useMemo(
    () => ({ model, latencyMs, steering, terms, alpha }),
    [alpha, latencyMs, model, steering, terms]
  );

  // On a phone the panels stack: bring the Start/Stop row to the top of the
  // screen so the transcript right below it is visible while speaking.
  const startLive = () => {
    void live.start(config);
    const row = actionsRef.current;
    if (!compact || !row) return;
    const top = Math.max(0, row.getBoundingClientRect().top + window.scrollY - 14);
    if (lenis) lenis.scrollTo(top, { duration: 0.6 });
    else window.scrollTo({ top });
  };

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
      <div className="glass rounded-2xl p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-faint">
              Live endpoint
            </p>
            <p className="mt-1 font-[family-name:var(--font-display)] text-xl font-semibold text-ink">
              OpenAI Realtime events
            </p>
          </div>
          <span
            className={cn(
              "rounded-full px-3 py-1 text-xs font-semibold",
              live.status === "listening"
                ? "bg-good/15 text-good"
                : live.status === "error"
                  ? "bg-bad/15 text-bad"
                  : "bg-white/8 text-muted"
            )}
          >
            {live.status}
          </span>
        </div>

        <label className="mt-6 block">
          <span className="mb-1.5 block text-xs text-muted">Model</span>
          <select
            value={model}
            disabled={busy}
            onChange={(event) => setModel(event.target.value as LiveAsrModel)}
            className="w-full rounded-xl border border-hairline bg-white/[0.03] px-3.5 py-2.5 text-sm text-ink outline-none transition-all focus:border-violet-light focus:ring-2 focus:ring-violet/25 disabled:opacity-50"
          >
            {MODELS.map((option) => (
              <option key={option.value} value={option.value} className="bg-void text-ink">
                {option.label}
              </option>
            ))}
          </select>
        </label>

        <div className="mt-5">
          <span className="mb-1.5 block text-xs text-muted">Chunk latency</span>
          <div className="inline-flex gap-1 rounded-full border border-hairline bg-white/[0.03] p-1">
            {LATENCIES.map((latency) => (
              <SegButton
                key={latency}
                active={latencyMs === latency}
                onClick={() => !busy && setLatencyMs(latency)}
              >
                {latency} ms
              </SegButton>
            ))}
          </div>
        </div>

        <button
          type="button"
          disabled={busy}
          onClick={() => setSteering((value) => !value)}
          className="mt-5 flex w-full items-center justify-between gap-4 rounded-xl border border-hairline bg-white/[0.03] px-4 py-3 text-left transition-colors hover:bg-white/[0.06] disabled:opacity-50"
        >
          <span>
            <span className="block text-sm font-semibold text-ink">Vocabulary steering</span>
            <span className="mt-0.5 block text-xs text-muted">Phrase boosting</span>
          </span>
          <Toggle on={steering} />
        </button>

        {/* phones: the boost fields only take room once steering is on */}
        <label className={cn("mt-4 block", !steering && "max-lg:hidden")}>
          <span className="mb-1.5 block text-xs text-muted">Boost terms</span>
          <textarea
            value={terms}
            disabled={busy || !steering}
            onChange={(event) => setTerms(event.target.value)}
            rows={3}
            placeholder="Betagro, corporate, จิรฉัตร บัวสาย"
            className="w-full resize-none rounded-xl border border-hairline bg-white/[0.03] px-3.5 py-2.5 font-[family-name:var(--font-thai)] text-sm leading-relaxed text-ink outline-none transition-all placeholder:text-faint focus:border-violet-light focus:ring-2 focus:ring-violet/25 disabled:opacity-50"
          />
        </label>

        <label className={cn("mt-4 block", !steering && "max-lg:hidden")}>
          <span className="mb-1.5 flex items-center justify-between text-xs text-muted">
            <span>Boost strength</span>
            <span className="font-[family-name:var(--font-display)] text-violet-light">
              {alpha.toFixed(1)}
            </span>
          </span>
          <input
            type="range"
            min="0"
            max="2"
            step="0.1"
            value={alpha}
            disabled={busy || !steering}
            onChange={(event) => setAlpha(Number(event.target.value))}
            className="w-full accent-violet disabled:opacity-50"
          />
        </label>

        <div ref={actionsRef} className="mt-6 flex flex-wrap gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={startLive}
            className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-gradient-to-br from-violet to-violet-light px-4 py-2 text-sm font-semibold text-white transition-transform active:scale-95 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <span aria-hidden>●</span>
            Start
          </button>
          <button
            type="button"
            disabled={live.status !== "listening"}
            onClick={live.stop}
            className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-hairline bg-white/[0.04] px-4 py-2 text-sm font-semibold text-ink transition-colors hover:bg-white/[0.08] disabled:cursor-not-allowed disabled:opacity-45"
          >
            <span aria-hidden>■</span>
            Stop
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={live.reset}
            className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-hairline bg-white/[0.04] px-4 py-2 text-sm font-semibold text-muted transition-colors hover:bg-white/[0.08] hover:text-ink disabled:cursor-not-allowed disabled:opacity-45"
          >
            <span aria-hidden>↺</span>
            Reset
          </button>
        </div>

        {live.error && (
          <p className="mt-4 rounded-xl border border-bad/30 bg-bad/10 px-4 py-3 text-sm text-bad">
            {live.error}
          </p>
        )}
      </div>

      <div className="glass flex flex-col rounded-2xl p-4 sm:p-6 lg:min-h-[520px]">
        {/* phones: transcript first, the four figures as a 2x2 block under it */}
        <div className="order-2 mt-4 grid grid-cols-2 gap-2 sm:order-none sm:mt-0 sm:grid-cols-4 sm:gap-3">
          {[
            ["audio", fmtSeconds(live.metrics.audioSeconds)],
            ["first token", fmtSeconds(live.metrics.firstTokenSeconds)],
            ["rtf", fmtRtf(live.metrics.rtf)],
            ["latency", `${live.metrics.latencyMs} ms`],
          ].map(([label, value]) => (
            <div key={label} className="rounded-xl border border-hairline bg-white/[0.03] px-3 py-2">
              <p className="text-[11px] uppercase tracking-[0.14em] text-faint">{label}</p>
              <p className="mt-1 font-[family-name:var(--font-display)] text-lg font-semibold text-ink">
                {value}
              </p>
            </div>
          ))}
        </div>

        <div className="order-1 flex flex-1 flex-col rounded-2xl border border-hairline bg-void/35 p-4 sm:order-none sm:mt-5">
          <div className="mb-3 flex items-center justify-between gap-3">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-faint">
              Transcript
            </p>
            <div className="h-2 w-2 rounded-full bg-good shadow-[0_0_18px] shadow-good/70" />
          </div>
          <p className="min-h-[170px] flex-1 whitespace-pre-wrap break-words font-[family-name:var(--font-thai)] text-xl leading-relaxed text-ink sm:min-h-[260px] sm:text-2xl">
            {live.transcript || (
              <span className="text-base italic text-faint">รอเสียงภาษาไทย…</span>
            )}
          </p>
        </div>

        <div className="order-3 mt-4 flex min-h-[30px] flex-wrap gap-2 sm:order-none">
          {live.events.length === 0 ? (
            <span className="rounded-full border border-hairline bg-white/[0.03] px-3 py-1 text-xs text-faint">
              session.created
            </span>
          ) : (
            live.events.map((event, index) => (
              <span
                key={`${event}-${index}`}
                className="rounded-full border border-hairline bg-white/[0.03] px-3 py-1 text-xs text-muted"
              >
                {event}
              </span>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

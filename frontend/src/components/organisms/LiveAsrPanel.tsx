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
import { withBasePath } from "@/lib/asset";
import { cn } from "@/lib/cn";
import { SAMPLES } from "@/lib/data";
import type { Sample } from "@/lib/types";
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

// Sample clips are streamed with the larger model: checked on the live server
// (14 Dec 2026, 1040 ms), it is the one that writes a clip's hard word once
// that word is boosted. A rare Thai name needs a much stronger boost than the
// English terms (the paper uses 5-8 for names).
const SAMPLE_MODEL: LiveAsrModel = "typhoon-asr-streaming-nemotron-0.6b (best)";
// Samples are streamed at 480 ms: the transcript then grows about twice a
// second, a few characters at a time. At 1040 ms it came in one-second lumps
// (a three-second clip arrived as a single block), and at 80 ms the boosted
// words were no longer written reliably (checked on the live server).
const SAMPLE_LATENCY: LiveAsrLatency = 480;
const NAME_BOOST = 8;
const TERM_BOOST = 1;
const MAX_BOOST = 8;
const boostFor = (sample: Sample) => (sample.id.startsWith("gs") ? NAME_BOOST : TERM_BOOST);
// Left out: the clip with the name "จิรฉัตร บัวสาย". Sent the way a browser
// sends audio, its boost took in only a few of the trial runs at any strength,
// and a sample offered for one tap has to show what its button says.
const LIVE_SAMPLES = SAMPLES.filter((sample) => sample.id !== "gs00604");

// the look of a "custom term" in the comparison cards (atoms/Token)
const BOOSTED_MARK =
  "rounded bg-pink/20 px-1 font-semibold text-pink [box-decoration-break:clone] [-webkit-box-decoration-break:clone]";

const listTerms = (text: string) =>
  text
    .split(/[\n,]/)
    .map((term) => term.trim())
    .filter(Boolean);

/**
 * The transcript cut into stretches, the ones that spell a boosted term marked.
 * Letter case and the spacing inside a term are not held against a match
 * ("corporate" for "Corporate", "จิรฉัตรบัวสาย" for "จิรฉัตร บัวสาย").
 */
function markBoosted(text: string, terms: string[]): Array<{ text: string; boosted: boolean }> {
  const patterns = terms
    .map((term) => term.trim())
    .filter(Boolean)
    .sort((a, b) => b.length - a.length)
    .map((term) =>
      term
        .split(/\s+/)
        .map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
        .join("\\s*")
    );
  if (!text || patterns.length === 0) return [{ text, boosted: false }];
  const finder = new RegExp(patterns.join("|"), "giu");
  const parts: Array<{ text: string; boosted: boolean }> = [];
  let at = 0;
  for (const match of text.matchAll(finder)) {
    const start = match.index ?? 0;
    if (match[0].length === 0) continue;
    if (start > at) parts.push({ text: text.slice(at, start), boosted: false });
    parts.push({ text: match[0], boosted: true });
    at = start + match[0].length;
  }
  if (at < text.length) parts.push({ text: text.slice(at), boosted: false });
  return parts;
}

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
  const [sampleId, setSampleId] = useState(LIVE_SAMPLES[0].id);
  /** the terms the running (or last) session was given: marked in its transcript */
  const [boostedTerms, setBoostedTerms] = useState<string[]>([]);
  const live = useRealtimeAsr();
  const compact = useCompact();
  const lenis = useLenis();
  const actionsRef = useRef<HTMLDivElement>(null);
  const sampleRunRef = useRef<HTMLDivElement>(null);

  const busy = live.status === "connecting" || live.status === "listening" || live.status === "stopping";
  const config: LiveAsrConfig = useMemo(
    () => ({ model, latencyMs, steering, terms, alpha }),
    [alpha, latencyMs, model, steering, terms]
  );

  // On a phone the panels stack: bring the Start/Stop row to the top of the
  // screen so the transcript right below it is visible while speaking.
  const scrollToRow = (row: HTMLDivElement | null) => {
    if (!compact || !row) return;
    const top = Math.max(0, row.getBoundingClientRect().top + window.scrollY - 14);
    if (lenis) lenis.scrollTo(top, { duration: 0.6 });
    else window.scrollTo({ top });
  };
  const startLive = () => {
    setBoostedTerms(steering ? listTerms(terms) : []);
    void live.start(config);
    scrollToRow(actionsRef.current);
  };

  const sample = LIVE_SAMPLES.find((item) => item.id === sampleId) ?? LIVE_SAMPLES[0];

  // One tap instead of a microphone and typed terms: stream the chosen clip,
  // plain or with its hard word boosted. The controls above are set to what
  // is sent, so the visitor sees what the run used and can change it after.
  const streamSample = (boosted: boolean) => {
    const strength = boosted ? boostFor(sample) : alpha;
    const sampleTerms = boosted ? sample.suggest : terms;
    setModel(SAMPLE_MODEL);
    setLatencyMs(SAMPLE_LATENCY);
    setSteering(boosted);
    setBoostedTerms(boosted ? listTerms(sampleTerms) : []);
    if (boosted) {
      setTerms(sampleTerms);
      setAlpha(strength);
    }
    void live.startClip(
      {
        model: SAMPLE_MODEL,
        latencyMs: SAMPLE_LATENCY,
        steering: boosted,
        terms: sampleTerms,
        alpha: strength,
      },
      withBasePath(sample.audio)
    );
    // the two run buttons to the top of a phone's screen, the transcript right under them
    scrollToRow(sampleRunRef.current);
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
            max={MAX_BOOST}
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
        {/* No microphone, no Thai, nothing to type: a sample clip goes through the same
            stream. It sits on top of the transcript so that the buttons and what they
            produce are on screen together, on a phone and on a wide screen. */}
        <div className="mb-4 border-b border-hairline pb-4 sm:mb-5">
          <p className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
            <span className="text-xs font-semibold uppercase tracking-[0.18em] text-faint">
              Stream a sample clip
            </span>
            <span className="text-xs text-muted">
              no microphone needed: the clip is played and sent through the same live stream
            </span>
          </p>
          <div className="mt-3 flex flex-wrap gap-1.5">
            {LIVE_SAMPLES.map((item) => (
              <button
                key={item.id}
                type="button"
                disabled={busy}
                aria-pressed={item.id === sample.id}
                onClick={() => setSampleId(item.id)}
                className={cn(
                  "rounded-full border px-3 py-1.5 text-[12.5px] font-semibold transition-colors disabled:opacity-50",
                  item.id === sample.id
                    ? "border-transparent bg-gradient-to-br from-violet to-violet-light text-white"
                    : "border-hairline bg-white/[0.03] text-muted hover:text-ink"
                )}
              >
                {item.name}{" "}
                <span className="ml-0.5 font-normal tabular-nums opacity-70">
                  {Math.round(item.durationS)} s
                </span>
              </button>
            ))}
          </div>
          <div ref={sampleRunRef} className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => streamSample(false)}
              className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-hairline bg-white/[0.04] px-4 py-2 text-sm font-semibold text-ink transition-colors hover:bg-white/[0.08] active:scale-95 disabled:cursor-not-allowed disabled:opacity-45"
            >
              <span aria-hidden>▶</span>
              Stream it
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => streamSample(true)}
              className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-gradient-to-br from-violet to-violet-light px-4 py-2 text-left text-sm font-semibold text-white transition-transform active:scale-95 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <span aria-hidden>▶</span>
              <span>
                Stream it, boosting{" "}
                <span className="font-[family-name:var(--font-thai)]">“{sample.suggest}”</span>
              </span>
            </button>
          </div>
          {live.error && (
            <p className="mt-3 rounded-xl border border-bad/30 bg-bad/10 px-3.5 py-2.5 text-[13px] leading-relaxed text-bad lg:hidden">
              {live.error}
            </p>
          )}
          <p className="mt-2.5 text-[11.5px] leading-relaxed text-faint">
            Run both and compare how{" "}
            <span className="font-[family-name:var(--font-thai)] text-muted">“{sample.suggest}”</span>{" "}
            is written. Samples use the 0.6b model at 480 ms
            {boostFor(sample) > TERM_BOOST && `, and a rare Thai name needs boost strength ${NAME_BOOST}`}.
          </p>
        </div>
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
            {live.transcript ? (
              markBoosted(live.transcript, boostedTerms).map((part, index) =>
                part.boosted ? (
                  <span key={index} className={BOOSTED_MARK}>
                    {part.text}
                  </span>
                ) : (
                  part.text
                )
              )
            ) : (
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

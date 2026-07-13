"use client";

import { useMemo, useState } from "react";
import { SegButton } from "@/components/atoms/SegButton";
import { Toggle } from "@/components/atoms/Toggle";
import { LiveTranscriptCard } from "@/components/molecules/LiveTranscriptCard";
import { ModelSelector } from "@/components/molecules/ModelSelector";
import { StrengthSlider } from "@/components/molecules/StrengthSlider";
import { TermInput } from "@/components/molecules/TermInput";
import { cn } from "@/lib/cn";
import { MODELS } from "@/lib/data";
import type { SelectedModel } from "@/lib/types";
import {
  type LiveAsrConfig,
  type LiveAsrLatency,
  useRealtimeAsr,
} from "@/lib/useRealtimeAsr";

const LATENCIES: LiveAsrLatency[] = [1040, 480, 80];

export function LiveAsrPanel() {
  const [model, setModel] = useState<SelectedModel>("stream115");
  const [latencyMs, setLatencyMs] = useState<LiveAsrLatency>(1040);
  const [steering, setSteering] = useState(false);
  const [terms, setTerms] = useState<string[]>([]);
  const [alpha, setAlpha] = useState(1);
  const live = useRealtimeAsr();

  const addTerm = (term: string) => {
    const v = term.trim();
    if (!v) return;
    setTerms((prev) => (prev.includes(v) ? prev : [...prev, v]));
  };
  const removeTerm = (term: string) =>
    setTerms((prev) => prev.filter((t) => t !== term));

  const activeModelIds = useMemo(
    () => (model === "all" ? MODELS.map((m) => m.id) : [model]),
    [model],
  );
  const activeModels = useMemo(
    () => MODELS.filter((m) => activeModelIds.includes(m.id)),
    [activeModelIds],
  );
  const activeSessions = activeModelIds.map((id) => live.sessions[id]);

  const busy = activeSessions.some(
    (s) =>
      s.status === "connecting" ||
      s.status === "listening" ||
      s.status === "stopping",
  );
  const listening = activeSessions.some((s) => s.status === "listening");
  const hasError = activeSessions.some((s) => s.status === "error");
  const errorMessage = activeSessions.find((s) => s.error)?.error ?? null;
  const noSteering =
    activeModels.length > 0 && activeModels.every((m) => m.collapses);
  const steerOn = steering && !noSteering;
  const paramsDisabled = busy || !steerOn;

  const config: LiveAsrConfig = useMemo(
    () => ({ activeModelIds, latencyMs, steering, terms, alpha }),
    [activeModelIds, alpha, latencyMs, steering, terms],
  );

  return (
    <div className="flex flex-col gap-5">
      <div className="glass rounded-2xl p-4 sm:p-5">
        <div className="flex flex-col gap-3.5">
          {/* ── Session bar: endpoint · status · model · latency · transport ── */}
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
              <div className="flex items-center gap-2.5">
                <span
                  className={cn(
                    "h-2 w-2 flex-none rounded-full",
                    listening
                      ? "animate-pulse bg-good shadow-[0_0_8px] shadow-good"
                      : hasError
                        ? "bg-bad"
                        : busy
                          ? "animate-pulse bg-violet-light"
                          : "bg-muted/50",
                  )}
                />
                <span className="whitespace-nowrap font-[family-name:var(--font-display)] text-sm font-semibold text-ink">
                  typhoon-asr-server /ws
                </span>
                <span
                  className={cn(
                    "inline-flex min-w-[5.5rem] justify-center rounded-full px-2.5 py-0.5 text-center text-[11px] font-semibold",
                    listening
                      ? "bg-good/15 text-good"
                      : hasError
                        ? "bg-bad/15 text-bad"
                        : "bg-white/8 text-muted",
                  )}
                >
                  {listening
                    ? "listening"
                    : hasError
                      ? "error"
                      : busy
                        ? "connecting"
                        : "idle"}
                </span>
              </div>

              <span className="hidden h-8 w-px bg-hairline sm:block" />

              <ModelSelector
                value={model}
                onChange={(next) => !busy && setModel(next)}
              />

              <div className="leading-tight">
                <span className="mb-1.5 block text-xs text-muted">
                  Chunk latency
                </span>
                <div className="inline-flex gap-1 rounded-full border border-hairline bg-white/[0.03] p-1">
                  {LATENCIES.map((latency) => (
                    <SegButton
                      key={latency}
                      active={latencyMs === latency}
                      disabled={noSteering}
                      onClick={() => !busy && setLatencyMs(latency)}
                    >
                      {latency} ms
                    </SegButton>
                  ))}
                </div>
              </div>
            </div>

            {/* transport — pinned to the right (its own row on mobile) */}
            <div className="flex flex-none justify-end gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => live.start(config)}
                className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-gradient-to-br from-violet to-violet-light px-4 py-2 text-sm font-semibold text-white transition-transform active:scale-95 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <span aria-hidden>●</span>
                Start
              </button>
              <button
                type="button"
                disabled={!listening}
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
                className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-hairline bg-white/[0.04] px-3 py-2 text-sm font-semibold text-muted transition-colors hover:bg-white/[0.08] hover:text-ink disabled:cursor-not-allowed disabled:opacity-45"
                aria-label="Reset"
                title="Reset"
              >
                <span aria-hidden>↺</span>
              </button>
            </div>
          </div>

          {/* ── Vocabulary steering: master toggle + its two params, bound as one group ── */}
          <div
            className={cn(
              "flex flex-wrap items-center gap-x-5 gap-y-3 rounded-xl border border-hairline bg-white/[0.02] px-4 py-3 transition-opacity",
              noSteering && "opacity-50",
            )}
          >
            <button
              type="button"
              disabled={busy || noSteering}
              onClick={() => setSteering((value) => !value)}
              className="flex flex-none items-center gap-3 text-left disabled:cursor-not-allowed"
            >
              <Toggle on={steerOn} />
              <span className="leading-tight">
                <span className="block text-sm font-semibold text-ink">
                  Vocabulary steering
                </span>
                <span className="block text-xs text-muted">
                  {noSteering
                    ? "Not available for this model"
                    : "Phrase boosting + n-gram LM"}
                </span>
              </span>
            </button>

            <span className="hidden h-9 w-px bg-hairline lg:block" />

            <TermInput
              terms={terms}
              suggestion="Betagro"
              onAdd={addTerm}
              onRemove={removeTerm}
              disabled={paramsDisabled}
            />

            <StrengthSlider
              value={alpha}
              onChange={setAlpha}
              disabled={paramsDisabled}
            />
          </div>
        </div>

        {errorMessage && (
          <p className="mt-4 rounded-xl border border-bad/30 bg-bad/10 px-4 py-3 text-sm text-bad">
            {errorMessage}
          </p>
        )}
      </div>

      <div
        className={cn(
          "grid gap-4",
          activeModels.length >= 3
            ? "sm:grid-cols-2 xl:grid-cols-3"
            : activeModels.length === 2
              ? "sm:grid-cols-2"
              : "grid-cols-1",
        )}
      >
        {activeModels.map((m, i) => (
          <LiveTranscriptCard
            key={m.id}
            model={m}
            session={activeSessions[i]}
          />
        ))}
      </div>
    </div>
  );
}

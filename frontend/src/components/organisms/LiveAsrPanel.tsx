"use client";

import { useMemo, useState } from "react";
import { SegButton } from "@/components/atoms/SegButton";
import { Toggle } from "@/components/atoms/Toggle";
import { LiveTranscriptCard } from "@/components/molecules/LiveTranscriptCard";
import { ModelSelector } from "@/components/molecules/ModelSelector";
import { cn } from "@/lib/cn";
import { MODELS } from "@/lib/data";
import type { SelectedModel } from "@/lib/types";
import { type LiveAsrConfig, type LiveAsrLatency, useRealtimeAsr } from "@/lib/useRealtimeAsr";

const LATENCIES: LiveAsrLatency[] = [1040, 480, 80];

function Divider() {
  return <span className="hidden h-10 w-px bg-hairline lg:block" />;
}

export function LiveAsrPanel() {
  const [model, setModel] = useState<SelectedModel>("stream115");
  const [latencyMs, setLatencyMs] = useState<LiveAsrLatency>(1040);
  const [steering, setSteering] = useState(false);
  const [terms, setTerms] = useState("");
  const [alpha, setAlpha] = useState(1);
  const live = useRealtimeAsr();

  const activeModelIds = useMemo(
    () => (model === "all" ? MODELS.map((m) => m.id) : [model]),
    [model]
  );
  const activeModels = useMemo(
    () => MODELS.filter((m) => activeModelIds.includes(m.id)),
    [activeModelIds]
  );
  const activeSessions = activeModelIds.map((id) => live.sessions[id]);

  const busy = activeSessions.some(
    (s) => s.status === "connecting" || s.status === "listening" || s.status === "stopping"
  );
  const listening = activeSessions.some((s) => s.status === "listening");
  const hasError = activeSessions.some((s) => s.status === "error");
  const errorMessage = activeSessions.find((s) => s.error)?.error ?? null;
  const noSteering = activeModels.length > 0 && activeModels.every((m) => m.collapses);

  const config: LiveAsrConfig = useMemo(
    () => ({ activeModelIds, latencyMs, steering, terms, alpha }),
    [activeModelIds, alpha, latencyMs, steering, terms]
  );

  return (
    <div className="flex flex-col gap-5">
      <div className="glass rounded-2xl p-5 sm:p-6">
        <div className="flex flex-wrap items-center gap-x-8 gap-y-5">
          <div className="flex items-center gap-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-faint">
                Live endpoint
              </p>
              <p className="mt-1 font-[family-name:var(--font-display)] text-lg font-semibold text-ink">
                typhoon-asr-server /ws
              </p>
            </div>
            <span
              className={cn(
                "rounded-full px-3 py-1 text-xs font-semibold",
                listening
                  ? "bg-good/15 text-good"
                  : hasError
                    ? "bg-bad/15 text-bad"
                    : "bg-white/8 text-muted"
              )}
            >
              {listening ? "listening" : hasError ? "error" : busy ? "connecting" : "idle"}
            </span>
          </div>

          <Divider />

          <ModelSelector value={model} onChange={(next) => !busy && setModel(next)} />

          <Divider />

          <div className="leading-tight">
            <span className="mb-1.5 block text-xs text-muted">Chunk latency</span>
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

          <Divider />

          <button
            type="button"
            disabled={busy || noSteering}
            onClick={() => setSteering((value) => !value)}
            className="flex items-center gap-3 rounded-xl px-1 py-1 text-left disabled:opacity-50"
          >
            <Toggle on={steering && !noSteering} />
            <span className="leading-tight">
              <span className="block text-sm font-semibold text-ink">Vocabulary steering</span>
              <span className="block text-xs text-muted">Phrase boosting + n-gram LM</span>
            </span>
          </button>

          <Divider />

          <label className="flex min-w-[240px] flex-1 flex-col gap-1.5">
            <span className="text-xs text-muted">Boost terms</span>
            <textarea
              value={terms}
              disabled={busy || !steering || noSteering}
              onChange={(event) => setTerms(event.target.value)}
              rows={2}
              placeholder="Betagro, corporate, จิรฉัตร บัวสาย"
              className="w-full resize-none rounded-xl border border-hairline bg-white/[0.03] px-3.5 py-2.5 font-[family-name:var(--font-thai)] text-sm leading-relaxed text-ink outline-none transition-all placeholder:text-faint focus:border-violet-light focus:ring-2 focus:ring-violet/25 disabled:opacity-50"
            />
          </label>

          <label className="flex w-44 flex-none flex-col gap-1.5">
            <span className="flex items-center justify-between text-xs text-muted">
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
              disabled={busy || !steering || noSteering}
              onChange={(event) => setAlpha(Number(event.target.value))}
              className="mt-2.5 w-full accent-violet disabled:opacity-50"
            />
          </label>

          <Divider />

          <div className="flex flex-wrap gap-2">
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
              className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-hairline bg-white/[0.04] px-4 py-2 text-sm font-semibold text-muted transition-colors hover:bg-white/[0.08] hover:text-ink disabled:cursor-not-allowed disabled:opacity-45"
            >
              <span aria-hidden>↺</span>
              Reset
            </button>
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
              : "grid-cols-1"
        )}
      >
        {activeModels.map((m, i) => (
          <LiveTranscriptCard key={m.id} model={m} session={activeSessions[i]} />
        ))}
      </div>
    </div>
  );
}

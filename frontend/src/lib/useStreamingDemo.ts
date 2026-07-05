"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { FIRST_TOKEN, FT_ANIM, MODELS, SAMPLES } from "./data";
import type { Latency, Model } from "./types";

export type StreamPhase = "idle" | "buffering" | "streaming" | "done";

export interface ModelStream {
  phase: StreamPhase;
  /** status dot: dead = collapsed baseline, otherwise live */
  dead: boolean;
  /** number of reference tokens revealed so far */
  revealed: number;
  firstToken: string | null;
  /** true when the baseline produced nothing usable (80 ms case) */
  noOutput: boolean;
}

const idle = (): ModelStream => ({
  phase: "idle",
  dead: false,
  revealed: 0,
  firstToken: null,
  noOutput: false,
});

function rnd(seed: number): number {
  const x = Math.sin(seed) * 10000;
  return x - Math.floor(x);
}

type StreamMap = Record<string, ModelStream>;

const initialStreams = (): StreamMap =>
  Object.fromEntries(MODELS.map((m) => [m.id, idle()]));

export interface DemoApi {
  sampleId: string;
  lat: Latency;
  fusion: boolean;
  custom: string[];
  streams: StreamMap;
  playing: boolean;
  selectSample: (id: string) => void;
  setLat: (lat: Latency) => void;
  toggleFusion: () => void;
  addTerm: (term: string) => void;
  removeTerm: (term: string) => void;
  replay: () => void;
}

export function useStreamingDemo(): DemoApi {
  const [sampleId, setSampleId] = useState(SAMPLES[0].id);
  const [lat, setLatState] = useState<Latency>(1040);
  const [fusion, setFusion] = useState(false);
  const [custom, setCustom] = useState<string[]>([]);
  const [streams, setStreams] = useState<StreamMap>(initialStreams);
  const [nonce, setNonce] = useState(0);

  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const clearTimers = useCallback(() => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
  }, []);

  const sample = useMemo(
    () => SAMPLES.find((s) => s.id === sampleId) ?? SAMPLES[0],
    [sampleId]
  );

  const patch = useCallback((id: string, next: Partial<ModelStream>) => {
    setStreams((prev) => ({ ...prev, [id]: { ...prev[id], ...next } }));
  }, []);

  // (re)start the streaming animation whenever the sample or latency changes.
  useEffect(() => {
    clearTimers();
    const ref = sample.ref;
    const base = FT_ANIM[lat];

    setStreams(() =>
      Object.fromEntries(
        MODELS.map((m) => [m.id, { ...idle(), phase: "buffering" as StreamPhase }])
      )
    );

    MODELS.forEach((m: Model) => {
      timers.current.push(
        setTimeout(() => {
          patch(m.id, {
            phase: "streaming",
            dead: !!m.collapses,
            firstToken: FIRST_TOKEN[lat],
          });
        }, base)
      );

      ref.forEach((_, i) => {
        const at = base + 250 * i + 70 * rnd(i + m.id.length);
        timers.current.push(
          setTimeout(() => {
            const last = i === ref.length - 1;
            patch(m.id, {
              revealed: i + 1,
              phase: last ? "done" : "streaming",
              noOutput: last && !!m.collapses && lat === 80,
            });
          }, at)
        );
      });
    });

    return clearTimers;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sampleId, lat, nonce]);

  const replay = useCallback(() => setNonce((n) => n + 1), []);
  const selectSample = useCallback((id: string) => setSampleId(id), []);
  const setLat = useCallback((next: Latency) => setLatState(next), []);
  const toggleFusion = useCallback(() => setFusion((f) => !f), []);
  const addTerm = useCallback((term: string) => {
    const v = term.trim();
    if (!v) return;
    setCustom((prev) => (prev.includes(v) ? prev : [...prev, v]));
  }, []);
  const removeTerm = useCallback(
    (term: string) => setCustom((prev) => prev.filter((t) => t !== term)),
    []
  );

  const playing = useMemo(
    () =>
      Object.values(streams).some(
        (s) => s.phase === "buffering" || s.phase === "streaming"
      ),
    [streams]
  );

  return {
    sampleId,
    lat,
    fusion,
    custom,
    streams,
    playing,
    selectSample,
    setLat,
    toggleFusion,
    addTerm,
    removeTerm,
    replay,
  };
}

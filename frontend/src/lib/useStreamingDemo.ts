"use client";

import { useCallback, useMemo, useState } from "react";
import { MODELS, SAMPLES } from "./data";
import type { Latency, SelectedModel } from "./types";
import { useFileTranscription } from "./useFileTranscription";

export interface DemoApi {
  sampleId: string;
  lat: Latency;
  fusion: boolean;
  custom: string[];
  alpha: number;
  selectedModel: SelectedModel;
  streams: ReturnType<typeof useFileTranscription>;
  selectSample: (id: string) => void;
  setLat: (lat: Latency) => void;
  toggleFusion: () => void;
  addTerm: (term: string) => void;
  removeTerm: (term: string) => void;
  setAlpha: (alpha: number) => void;
  setSelectedModel: (id: SelectedModel) => void;
  /** force a re-run of the currently active model(s), bypassing the result cache */
  replay: () => void;
}

export function useStreamingDemo(): DemoApi {
  const [sampleId, setSampleId] = useState(SAMPLES[0].id);
  const [lat, setLatState] = useState<Latency>(1040);
  const [fusion, setFusion] = useState(false);
  const [custom, setCustom] = useState<string[]>([]);
  const [alpha, setAlphaState] = useState(1);
  const [selectedModel, setSelectedModel] = useState<SelectedModel>("all");
  const [nonce, setNonce] = useState(0);

  const sample = useMemo(
    () => SAMPLES.find((s) => s.id === sampleId) ?? SAMPLES[0],
    [sampleId]
  );
  const activeModelIds = useMemo(
    () => (selectedModel === "all" ? MODELS.map((m) => m.id) : [selectedModel]),
    [selectedModel]
  );

  const streams = useFileTranscription(sample, lat, fusion, custom, alpha, activeModelIds, nonce);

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
  const setAlpha = useCallback((next: number) => setAlphaState(next), []);

  return {
    sampleId,
    lat,
    fusion,
    custom,
    alpha,
    selectedModel,
    streams,
    selectSample,
    setLat,
    toggleFusion,
    addTerm,
    removeTerm,
    setAlpha,
    setSelectedModel,
    replay,
  };
}

"use client";

import { useEffect, useRef, useState } from "react";
import { withBasePath } from "./asset";
import { authHeaders, BACKEND_MODELS } from "./backend";
import { MODELS } from "./data";
import type { Latency, Sample } from "./types";

export type FileTranscribeStatus = "idle" | "loading" | "done" | "error";

export interface FileTranscribeState {
  status: FileTranscribeStatus;
  text: string;
  error: string | null;
  rtf: number | null;
  firstTokenS: number | null;
  audioDurationS: number | null;
}

const idleState = (): FileTranscribeState => ({
  status: "idle",
  text: "",
  error: null,
  rtf: null,
  firstTokenS: null,
  audioDurationS: null,
});

export type FileTranscribeMap = Record<string, FileTranscribeState>;

/**
 * Only the params a model's engine actually honors go into its cache key — the legacy_vad
 * engine ignores latency/fusion entirely (server/routes_rest.py drops those form fields for
 * it), so toggling them must not re-trigger a real backend call for that card.
 */
function requestKey(
  modelId: string,
  sampleId: string,
  lat: Latency,
  fusion: boolean,
  custom: string[],
  alpha: number
): string {
  const backend = BACKEND_MODELS[modelId];
  const latPart = backend.supportsLatency ? String(lat) : "-";
  // alpha only affects the result when fusion is on, so keep it out of the key otherwise.
  const fusionPart = backend.supportsFusion ? (fusion ? `${custom.join(",")}@${alpha}` : "off") : "-";
  return `${sampleId}:${latPart}:${fusionPart}`;
}

async function runTranscription(
  modelId: string,
  sample: Sample,
  lat: Latency,
  fusion: boolean,
  custom: string[],
  alpha: number,
  signal: AbortSignal
): Promise<FileTranscribeState> {
  const backend = BACKEND_MODELS[modelId];
  const audioRes = await fetch(withBasePath(sample.audio), { signal });
  if (!audioRes.ok) throw new Error(`could not load ${sample.name} audio (${audioRes.status})`);
  const blob = await audioRes.blob();

  const form = new FormData();
  form.append("file", blob, `${sample.id}.wav`);
  if (backend.supportsLatency) form.append("latency_ms", String(lat));
  if (backend.supportsFusion) {
    // "Shallow fusion" drives both real backend knobs at once: the keyword/phrase boost
    // list (the user's custom terms) with an adjustable boost strength, and the n-gram LM
    // (fixed alpha, matching the paper's default — see server CLAUDE.md / the ngram_lm_alpha
    // 0.3->0.5 fix).
    form.append("boost_phrases", fusion ? custom.join("\n") : "");
    form.append("boost_alpha", String(alpha));
    form.append("ngram_alpha", fusion ? "0.5" : "0.0");
  }

  const res = await fetch(backend.restUrl, {
    method: "POST",
    body: form,
    headers: authHeaders(),
    signal,
  });
  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    throw new Error(detail || `${res.status} ${res.statusText}`);
  }
  const data = await res.json();
  return {
    status: "done",
    text: data.text ?? "",
    error: null,
    rtf: data.rtf ?? null,
    firstTokenS: data.first_token_s ?? null,
    audioDurationS: data.audio_duration_s ?? null,
  };
}

/**
 * Runs real POST /v1/transcribe calls against typhoon-asr-server for whichever models are
 * currently "active" (the one selected model, or all three for "All"). A model's result
 * persists after it's deselected, so flipping the selector back to it — or to "All" — reuses
 * the cached result instead of re-running the call, as long as requestKey hasn't changed.
 */
export function useFileTranscription(
  sample: Sample,
  lat: Latency,
  fusion: boolean,
  custom: string[],
  alpha: number,
  activeModelIds: string[],
  nonce: number
): FileTranscribeMap {
  const [state, setState] = useState<FileTranscribeMap>(() =>
    Object.fromEntries(MODELS.map((m) => [m.id, idleState()]))
  );
  const lastKey = useRef<Record<string, string>>({});
  const controllers = useRef<Record<string, AbortController>>({});

  useEffect(() => {
    activeModelIds.forEach((modelId) => {
      const key = `${requestKey(modelId, sample.id, lat, fusion, custom, alpha)}:${nonce}`;
      if (lastKey.current[modelId] === key) return;
      lastKey.current[modelId] = key;

      controllers.current[modelId]?.abort();
      const controller = new AbortController();
      controllers.current[modelId] = controller;

      setState((prev) => ({ ...prev, [modelId]: { ...idleState(), status: "loading" } }));

      runTranscription(modelId, sample, lat, fusion, custom, alpha, controller.signal)
        .then((result) => {
          if (controller.signal.aborted) return;
          setState((prev) => ({ ...prev, [modelId]: result }));
        })
        .catch((err) => {
          if (controller.signal.aborted) return;
          setState((prev) => ({
            ...prev,
            [modelId]: {
              ...idleState(),
              status: "error",
              error: err instanceof Error ? err.message : String(err),
            },
          }));
        });
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sample.id, lat, fusion, custom.join("|"), alpha, activeModelIds.join("|"), nonce]);

  // Abort any in-flight calls on unmount only (not on every dependency change — other
  // still-active models' in-flight requests above must be left to finish).
  useEffect(() => {
    const inFlight = controllers.current;
    return () => {
      Object.values(inFlight).forEach((c) => c.abort());
    };
  }, []);

  return state;
}

"use client";

import { useCallback, useRef, useState } from "react";
import { BACKEND_MODELS, type BackendModel, wsUrlWithToken } from "./backend";
import { MODELS } from "./data";

declare global {
  interface Window {
    webkitAudioContext?: typeof AudioContext;
  }
}

export type LiveAsrStatus = "idle" | "connecting" | "listening" | "stopping" | "error";
export type LiveAsrLatency = 1040 | 480 | 80;

export interface LiveAsrConfig {
  /** one model id, or all three — see lib/types.ts SelectedModel */
  activeModelIds: string[];
  latencyMs: LiveAsrLatency;
  /** drives both real backend fusion knobs at once: boost_phrases (from terms) + a fixed ngram_alpha */
  steering: boolean;
  terms: string;
  alpha: number;
}

export interface LiveSessionState {
  status: LiveAsrStatus;
  transcript: string;
  error: string | null;
  /** last few received message types/statuses, most recent first */
  events: string[];
  /** mic seconds actually sent to this session */
  audioSeconds: number;
  firstTokenSeconds: number | null;
  latencyMs: number;
}

interface WSMessage {
  type?: string;
  text?: string;
  detail?: string;
  status?: string;
  session_id?: string;
}

const TARGET_SAMPLE_RATE = 16_000;

const idleSession = (): LiveSessionState => ({
  status: "idle",
  transcript: "",
  error: null,
  events: [],
  audioSeconds: 0,
  firstTokenSeconds: null,
  latencyMs: 1040,
});

function downsample(input: Float32Array, inputRate: number, outputRate: number): Float32Array {
  if (inputRate === outputRate) return input.slice();
  const ratio = inputRate / outputRate;
  const output = new Float32Array(Math.round(input.length / ratio));
  let inputOffset = 0;

  for (let outputOffset = 0; outputOffset < output.length; outputOffset += 1) {
    const nextInputOffset = Math.round((outputOffset + 1) * ratio);
    let sum = 0;
    let count = 0;
    for (let i = inputOffset; i < nextInputOffset && i < input.length; i += 1) {
      sum += input[i] ?? 0;
      count += 1;
    }
    output[outputOffset] = count > 0 ? sum / count : 0;
    inputOffset = nextInputOffset;
  }
  return output;
}

/** Raw PCM16 little-endian — the backend reads it straight via np.frombuffer(dtype=int16). */
function floatToInt16(samples: Float32Array): Int16Array {
  const out = new Int16Array(samples.length);
  for (let i = 0; i < samples.length; i += 1) {
    const s = Math.max(-1, Math.min(1, samples[i] ?? 0));
    out[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
  }
  return out;
}

function splitTerms(terms: string): string[] {
  return terms
    .split(/[\n,]/)
    .map((t) => t.trim())
    .filter(Boolean);
}

interface SessionHandle {
  ws: WebSocket;
  backend: BackendModel;
  /** cache_aware: true once the server's "ready" message arrives; legacy_vad: true on open */
  ready: boolean;
}

/**
 * Drives 1-3 concurrent real WebSocket sessions against typhoon-asr-server (one per active
 * model, each its own process/port — see lib/backend.ts) from a single shared microphone
 * capture. Protocol branches per engine (server/routes_ws.py):
 *  - cache_aware: JSON control frame -> "ready" -> binary PCM16 in / "partial" (cumulative,
 *    replaces) out -> client {"type":"stop"} -> "final".
 *  - legacy_vad: no control frame, binary PCM16 in immediately; {"status":...} acks and
 *    {"text":...} per VAD-completed utterance (appended, not replaced).
 */
export function useRealtimeAsr() {
  const [sessions, setSessions] = useState<Record<string, LiveSessionState>>(() =>
    Object.fromEntries(MODELS.map((m) => [m.id, idleSession()]))
  );

  const handles = useRef<Record<string, SessionHandle>>({});
  const startWallMs = useRef(0);
  const intentionalStop = useRef(false);
  const streamRef = useRef<MediaStream | null>(null);
  const contextRef = useRef<AudioContext | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const sourceRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const gainRef = useRef<GainNode | null>(null);

  const updateSession = useCallback(
    (modelId: string, updater: (prev: LiveSessionState) => LiveSessionState) => {
      setSessions((prev) => ({ ...prev, [modelId]: updater(prev[modelId]) }));
    },
    []
  );

  const patch = useCallback(
    (modelId: string, next: Partial<LiveSessionState>) =>
      updateSession(modelId, (prev) => ({ ...prev, ...next })),
    [updateSession]
  );

  const pushEvent = useCallback(
    (modelId: string, label: string) =>
      updateSession(modelId, (prev) => ({ ...prev, events: [label, ...prev.events].slice(0, 5) })),
    [updateSession]
  );

  const onText = useCallback(
    (modelId: string, text: string, replace: boolean) => {
      updateSession(modelId, (prev) => {
        const transcript = replace ? text : prev.transcript ? `${prev.transcript} ${text}` : text;
        const gotFirstToken = prev.firstTokenSeconds === null && text.trim().length > 0;
        return {
          ...prev,
          transcript,
          firstTokenSeconds: gotFirstToken
            ? (performance.now() - startWallMs.current) / 1000
            : prev.firstTokenSeconds,
        };
      });
    },
    [updateSession]
  );

  const cleanupAudio = useCallback(() => {
    processorRef.current?.disconnect();
    sourceRef.current?.disconnect();
    gainRef.current?.disconnect();
    streamRef.current?.getTracks().forEach((track) => track.stop());
    void contextRef.current?.close();
    processorRef.current = null;
    sourceRef.current = null;
    gainRef.current = null;
    streamRef.current = null;
    contextRef.current = null;
  }, []);

  const closeAll = useCallback(() => {
    Object.values(handles.current).forEach(({ ws }) => {
      if (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING) ws.close();
    });
    handles.current = {};
  }, []);

  const reset = useCallback(() => {
    setSessions(Object.fromEntries(MODELS.map((m) => [m.id, idleSession()])));
  }, []);

  const stop = useCallback(() => {
    intentionalStop.current = true;
    cleanupAudio();
    Object.entries(handles.current).forEach(([modelId, { ws, backend }]) => {
      patch(modelId, { status: "stopping" });
      if (ws.readyState !== WebSocket.OPEN) return;
      if (backend.engine === "cache_aware") {
        ws.send(JSON.stringify({ type: "stop" }));
        window.setTimeout(() => {
          if (ws.readyState === WebSocket.OPEN) ws.close();
        }, 2500);
      } else {
        ws.close();
      }
    });
  }, [cleanupAudio, patch]);

  const start = useCallback(
    async (config: LiveAsrConfig) => {
      reset();
      intentionalStop.current = false;
      startWallMs.current = performance.now();
      config.activeModelIds.forEach((id) =>
        patch(id, { status: "connecting", latencyMs: config.latencyMs })
      );

      try {
        const mediaStream = await navigator.mediaDevices.getUserMedia({
          audio: {
            channelCount: 1,
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
        });
        streamRef.current = mediaStream;

        config.activeModelIds.forEach((modelId) => {
          const backend = BACKEND_MODELS[modelId];
          const ws = new WebSocket(wsUrlWithToken(backend));
          ws.binaryType = "arraybuffer";
          handles.current[modelId] = { ws, backend, ready: false };

          ws.onopen = () => {
            if (backend.engine === "cache_aware") {
              pushEvent(modelId, "control");
              ws.send(
                JSON.stringify({
                  latency_ms: config.latencyMs,
                  boost_phrases: config.steering ? splitTerms(config.terms) : [],
                  boost_alpha: config.alpha,
                  ngram_alpha: config.steering ? 0.5 : 0.0,
                })
              );
            } else {
              handles.current[modelId].ready = true;
              patch(modelId, { status: "listening" });
            }
          };

          ws.onmessage = (event) => {
            let msg: WSMessage;
            try {
              msg = JSON.parse(event.data);
            } catch {
              return;
            }

            if (backend.engine === "cache_aware") {
              if (msg.type) pushEvent(modelId, msg.type);
              if (msg.type === "ready") {
                handles.current[modelId].ready = true;
                patch(modelId, { status: "listening" });
              } else if (msg.type === "partial") {
                onText(modelId, msg.text ?? "", true);
              } else if (msg.type === "final") {
                onText(modelId, msg.text ?? "", true);
                patch(modelId, { status: "idle" });
              } else if (msg.type === "error") {
                patch(modelId, { status: "error", error: msg.detail || "Server error." });
              }
            } else if (typeof msg.text === "string") {
              pushEvent(modelId, "text");
              onText(modelId, msg.text, false);
            } else if (msg.status) {
              pushEvent(modelId, msg.status);
            }
          };

          ws.onerror = () => {
            patch(modelId, { status: "error", error: "Could not connect to the ASR WebSocket server." });
          };

          ws.onclose = (event) => {
            delete handles.current[modelId];
            updateSession(modelId, (prev) => {
              if (intentionalStop.current || prev.status === "stopping") {
                return { ...prev, status: "idle" };
              }
              if (prev.status === "connecting" || prev.status === "listening") {
                return {
                  ...prev,
                  status: "error",
                  error: prev.error ?? event.reason ?? "Connection closed unexpectedly.",
                };
              }
              return prev;
            });
          };
        });

        const AudioContextImpl = window.AudioContext || window.webkitAudioContext;
        if (!AudioContextImpl) {
          throw new Error("This browser does not support microphone audio capture.");
        }
        const context = new AudioContextImpl();
        const source = context.createMediaStreamSource(mediaStream);
        const processor = context.createScriptProcessor(4096, 1, 1);
        const gain = context.createGain();
        gain.gain.value = 0;

        processor.onaudioprocess = (event) => {
          const input = event.inputBuffer.getChannelData(0);
          const down = downsample(input, context.sampleRate, TARGET_SAMPLE_RATE);
          const pcm16 = floatToInt16(down);
          const durationS = down.length / TARGET_SAMPLE_RATE;

          Object.entries(handles.current).forEach(([modelId, handle]) => {
            if (!handle.ready || handle.ws.readyState !== WebSocket.OPEN) return;
            handle.ws.send(pcm16.buffer);
            updateSession(modelId, (prev) => ({ ...prev, audioSeconds: prev.audioSeconds + durationS }));
          });
        };

        source.connect(processor);
        processor.connect(gain);
        gain.connect(context.destination);

        contextRef.current = context;
        sourceRef.current = source;
        processorRef.current = processor;
        gainRef.current = gain;
      } catch (err) {
        cleanupAudio();
        closeAll();
        const message = err instanceof Error ? err.message : "Could not start microphone capture.";
        config.activeModelIds.forEach((id) => patch(id, { status: "error", error: message }));
      }
    },
    [cleanupAudio, closeAll, onText, patch, pushEvent, reset, updateSession]
  );

  return { sessions, start, stop, reset };
}

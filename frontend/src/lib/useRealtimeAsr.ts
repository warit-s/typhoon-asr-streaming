"use client";

import { useCallback, useRef, useState } from "react";

declare global {
  interface Window {
    webkitAudioContext?: typeof AudioContext;
  }
}

export type LiveAsrStatus = "idle" | "connecting" | "listening" | "stopping" | "error";
export type LiveAsrModel =
  | "typhoon-asr-streaming-115m"
  | "typhoon-asr-streaming-nemotron-0.6b (best)";
export type LiveAsrLatency = 1040 | 480 | 80;

export interface LiveAsrConfig {
  model: LiveAsrModel;
  latencyMs: LiveAsrLatency;
  steering: boolean;
  terms: string;
  alpha: number;
}

export interface LiveAsrMetrics {
  audioSeconds: number;
  firstTokenSeconds: number | null;
  rtf: number | null;
  latencyMs: number;
}

interface RealtimeEvent {
  type?: string;
  delta?: string;
  transcript?: string;
  error?: { message?: string; code?: string };
  audio_seconds?: number;
  first_token_seconds?: number | null;
  rtf?: number | null;
  latency_ms?: number;
}

const TARGET_SAMPLE_RATE = 24_000;
const DEFAULT_WS_URL = "ws://localhost:8000/v1/realtime";

function downsample(input: Float32Array, inputRate: number, outputRate: number) {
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

function pcm16Base64(samples: Float32Array) {
  const buffer = new ArrayBuffer(samples.length * 2);
  const view = new DataView(buffer);

  for (let i = 0; i < samples.length; i += 1) {
    const sample = Math.max(-1, Math.min(1, samples[i] ?? 0));
    view.setInt16(i * 2, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
  }

  const bytes = new Uint8Array(buffer);
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function splitTerms(terms: string) {
  return terms
    .split(/[\n,]/)
    .map((term) => term.trim())
    .filter(Boolean);
}

/** Say what the visitor can do about it, not the browser's internal error name. */
function micErrorMessage(err: unknown) {
  const name = err instanceof DOMException ? err.name : "";
  if (name === "NotAllowedError" || name === "SecurityError") {
    return "Microphone access was blocked. Allow the microphone for this site, then press Start again. In an in-app browser (LINE, Facebook, a QR scanner), open the page in Safari or Chrome.";
  }
  if (name === "NotFoundError" || name === "OverconstrainedError") {
    return "No microphone was found on this device.";
  }
  if (name === "NotReadableError" || name === "AbortError") {
    return "The microphone is in use by another app. Close it and press Start again.";
  }
  return err instanceof Error ? err.message : "Could not start microphone capture.";
}

function resolveWsUrl() {
  return process.env.NEXT_PUBLIC_ASR_WS_URL || DEFAULT_WS_URL;
}

export function useRealtimeAsr() {
  const [status, setStatus] = useState<LiveAsrStatus>("idle");
  const [transcript, setTranscript] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [metrics, setMetrics] = useState<LiveAsrMetrics>({
    audioSeconds: 0,
    firstTokenSeconds: null,
    rtf: null,
    latencyMs: 1040,
  });
  const [events, setEvents] = useState<string[]>([]);

  const wsRef = useRef<WebSocket | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const contextRef = useRef<AudioContext | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const sourceRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const gainRef = useRef<GainNode | null>(null);
  const statusRef = useRef<LiveAsrStatus>("idle");

  const pushEvent = useCallback((eventType: string) => {
    setEvents((current) => [eventType, ...current].slice(0, 5));
  }, []);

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

  const cleanupSocket = useCallback(() => {
    const ws = wsRef.current;
    wsRef.current = null;
    if (ws && (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING)) {
      ws.close();
    }
  }, []);

  const setLiveStatus = useCallback((next: LiveAsrStatus) => {
    statusRef.current = next;
    setStatus(next);
  }, []);

  const reset = useCallback(() => {
    setTranscript("");
    setError(null);
    setEvents([]);
    setMetrics({
      audioSeconds: 0,
      firstTokenSeconds: null,
      rtf: null,
      latencyMs: 1040,
    });
  }, []);

  const stop = useCallback(() => {
    if (statusRef.current !== "listening") return;
    setLiveStatus("stopping");
    cleanupAudio();

    const ws = wsRef.current;
    if (ws?.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: "input_audio_buffer.commit" }));
      window.setTimeout(() => {
        if (statusRef.current === "stopping") {
          cleanupSocket();
          setLiveStatus("idle");
        }
      }, 2500);
      return;
    }

    cleanupSocket();
    setLiveStatus("idle");
  }, [cleanupAudio, cleanupSocket, setLiveStatus]);

  const start = useCallback(
    async (config: LiveAsrConfig) => {
      if (statusRef.current === "connecting" || statusRef.current === "listening") return;

      reset();

      // In-app browsers and plain-HTTP pages have no microphone API at all.
      if (!navigator.mediaDevices?.getUserMedia) {
        setError(
          "This browser cannot use the microphone here. Open the page in Safari or Chrome."
        );
        setLiveStatus("error");
        return;
      }
      setLiveStatus("connecting");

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

        const wsUrl = new URL(resolveWsUrl());
        wsUrl.searchParams.set("model", config.model);
        const ws = new WebSocket(wsUrl.toString(), "realtime");
        wsRef.current = ws;

        ws.onopen = () => {
          pushEvent("session.update");
          ws.send(
            JSON.stringify({
              type: "session.update",
              session: {
                type: "transcription",
                audio: {
                  input: {
                    format: { type: "audio/pcm", rate: TARGET_SAMPLE_RATE },
                    transcription: {
                      model: config.model,
                      language: "th",
                    },
                    turn_detection: null,
                  },
                },
                typhoon: {
                  latency_ms: config.latencyMs,
                  steering: config.steering,
                  terms: splitTerms(config.terms),
                  alpha: config.alpha,
                },
              },
            })
          );

          const AudioContextImpl = window.AudioContext || window.webkitAudioContext;
          if (!AudioContextImpl) {
            setError("This browser does not support microphone audio capture.");
            cleanupAudio();
            cleanupSocket();
            setLiveStatus("error");
            return;
          }
          const context = new AudioContextImpl();
          const source = context.createMediaStreamSource(mediaStream);
          const processor = context.createScriptProcessor(4096, 1, 1);
          const gain = context.createGain();
          gain.gain.value = 0;

          processor.onaudioprocess = (event) => {
            if (ws.readyState !== WebSocket.OPEN || statusRef.current !== "listening") return;
            const input = event.inputBuffer.getChannelData(0);
            const pcm = downsample(input, context.sampleRate, TARGET_SAMPLE_RATE);
            ws.send(
              JSON.stringify({
                type: "input_audio_buffer.append",
                audio: pcm16Base64(pcm),
              })
            );
          };

          source.connect(processor);
          processor.connect(gain);
          gain.connect(context.destination);
          // Mobile browsers may create the context suspended (it was not made
          // inside the tap itself); with the microphone live they let it start.
          if (context.state === "suspended") void context.resume().catch(() => {});

          contextRef.current = context;
          sourceRef.current = source;
          processorRef.current = processor;
          gainRef.current = gain;
          setMetrics((current) => ({ ...current, latencyMs: config.latencyMs }));
          setLiveStatus("listening");
        };

        ws.onmessage = (message) => {
          const event = JSON.parse(message.data) as RealtimeEvent;
          if (event.type) pushEvent(event.type);

          if (event.type === "conversation.item.input_audio_transcription.delta") {
            setTranscript((current) => event.transcript ?? `${current}${event.delta ?? ""}`);
          }

          if (event.type === "conversation.item.input_audio_transcription.completed") {
            setTranscript(event.transcript ?? "");
            cleanupAudio();
            cleanupSocket();
            setLiveStatus("idle");
          }

          if (event.type === "typhoon.metrics") {
            setMetrics({
              audioSeconds: event.audio_seconds ?? 0,
              firstTokenSeconds: event.first_token_seconds ?? null,
              rtf: event.rtf ?? null,
              latencyMs: event.latency_ms ?? config.latencyMs,
            });
          }

          if (event.type === "error") {
            setError(event.error?.message || "Realtime server error.");
            cleanupAudio();
            cleanupSocket();
            setLiveStatus("error");
          }
        };

        ws.onerror = () => {
          setError("Could not connect to the ASR WebSocket server.");
          cleanupAudio();
          cleanupSocket();
          setLiveStatus("error");
        };

        ws.onclose = () => {
          if (statusRef.current === "connecting" || statusRef.current === "listening") {
            cleanupAudio();
            setLiveStatus("idle");
          }
        };
      } catch (err) {
        setError(micErrorMessage(err));
        cleanupAudio();
        cleanupSocket();
        setLiveStatus("error");
      }
    },
    [cleanupAudio, cleanupSocket, pushEvent, reset, setLiveStatus]
  );

  /**
   * The same live session, fed by an audio clip instead of the microphone: the
   * clip is played to the visitor and streamed to the server at real time, so
   * the page can be tried without a microphone and without speaking Thai.
   * The session ends by itself when the clip is over.
   */
  const startClip = useCallback(
    async (config: LiveAsrConfig, clipUrl: string) => {
      if (statusRef.current === "connecting" || statusRef.current === "listening") return;

      reset();

      const AudioContextImpl = window.AudioContext || window.webkitAudioContext;
      if (!AudioContextImpl) {
        setError("This browser cannot play the sample clip here. Open the page in Safari or Chrome.");
        setLiveStatus("error");
        return;
      }
      setLiveStatus("connecting");

      // Made inside the tap itself, so a phone lets it play: there is no
      // microphone here to vouch for a context created later.
      const context = new AudioContextImpl();
      contextRef.current = context;
      void context.resume().catch(() => {});
      // stopped, or another session started, while the clip was still loading
      const gone = () => contextRef.current !== context || statusRef.current !== "connecting";

      try {
        const response = await fetch(clipUrl);
        if (!response.ok) throw new Error("The sample clip could not be loaded. Try again.");
        const bytes = await response.arrayBuffer();
        // callback form as well: older Safari does not return a promise here
        const clip = await new Promise<AudioBuffer>((resolve, reject) => {
          const maybe = context.decodeAudioData(bytes, resolve, reject);
          if (maybe && typeof maybe.then === "function") maybe.then(resolve, reject);
        });
        if (gone()) return;

        const wsUrl = new URL(resolveWsUrl());
        wsUrl.searchParams.set("model", config.model);
        const ws = new WebSocket(wsUrl.toString(), "realtime");
        wsRef.current = ws;

        ws.onopen = () => {
          if (gone()) {
            ws.close();
            return;
          }
          pushEvent("session.update");
          ws.send(
            JSON.stringify({
              type: "session.update",
              session: {
                type: "transcription",
                audio: {
                  input: {
                    format: { type: "audio/pcm", rate: TARGET_SAMPLE_RATE },
                    transcription: {
                      model: config.model,
                      language: "th",
                    },
                    turn_detection: null,
                  },
                },
                typhoon: {
                  latency_ms: config.latencyMs,
                  steering: config.steering,
                  terms: splitTerms(config.terms),
                  alpha: config.alpha,
                },
              },
            })
          );

          const source = context.createBufferSource();
          source.buffer = clip;
          const processor = context.createScriptProcessor(4096, 1, 1);
          const gain = context.createGain();
          gain.gain.value = 0;

          processor.onaudioprocess = (event) => {
            if (ws.readyState !== WebSocket.OPEN || statusRef.current !== "listening") return;
            const input = event.inputBuffer.getChannelData(0);
            const pcm = downsample(input, context.sampleRate, TARGET_SAMPLE_RATE);
            ws.send(
              JSON.stringify({
                type: "input_audio_buffer.append",
                audio: pcm16Base64(pcm),
              })
            );
          };

          source.connect(processor);
          processor.connect(gain);
          gain.connect(context.destination);
          source.connect(context.destination); // the visitor hears the clip
          // the clip is over: finish like a press on Stop, once its last block has gone out
          source.onended = () => {
            window.setTimeout(() => {
              if (contextRef.current === context) stop();
            }, 400);
          };

          processorRef.current = processor;
          gainRef.current = gain;
          setMetrics((current) => ({ ...current, latencyMs: config.latencyMs }));
          setLiveStatus("listening");
          source.start();
        };

        ws.onmessage = (message) => {
          const event = JSON.parse(message.data) as RealtimeEvent;
          if (event.type) pushEvent(event.type);

          if (event.type === "conversation.item.input_audio_transcription.delta") {
            setTranscript((current) => event.transcript ?? `${current}${event.delta ?? ""}`);
          }

          if (event.type === "conversation.item.input_audio_transcription.completed") {
            setTranscript(event.transcript ?? "");
            cleanupAudio();
            cleanupSocket();
            setLiveStatus("idle");
          }

          if (event.type === "typhoon.metrics") {
            setMetrics({
              audioSeconds: event.audio_seconds ?? 0,
              firstTokenSeconds: event.first_token_seconds ?? null,
              rtf: event.rtf ?? null,
              latencyMs: event.latency_ms ?? config.latencyMs,
            });
          }

          if (event.type === "error") {
            setError(event.error?.message || "Realtime server error.");
            cleanupAudio();
            cleanupSocket();
            setLiveStatus("error");
          }
        };

        ws.onerror = () => {
          setError("Could not connect to the ASR WebSocket server.");
          cleanupAudio();
          cleanupSocket();
          setLiveStatus("error");
        };

        ws.onclose = () => {
          if (statusRef.current === "connecting" || statusRef.current === "listening") {
            cleanupAudio();
            setLiveStatus("idle");
          }
        };
      } catch (err) {
        if (contextRef.current !== context) return;
        setError(err instanceof Error ? err.message : "The sample clip could not be streamed.");
        cleanupAudio();
        cleanupSocket();
        setLiveStatus("error");
      }
    },
    [cleanupAudio, cleanupSocket, pushEvent, reset, setLiveStatus, stop]
  );

  return {
    status,
    transcript,
    error,
    metrics,
    events,
    start,
    startClip,
    stop,
    reset,
  };
}

"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { micErrorMessage } from "@/lib/edge/audio";

export type RecorderStatus = "idle" | "starting" | "recording";

interface Options {
  /** recording stops by itself after this long */
  maxSeconds: number;
  /** called with the raw recording (webm / mp4, whatever the browser makes) */
  onRecorded: (recording: Blob) => void;
  onError: (message: string) => void;
}

/**
 * Tap-to-record with MediaRecorder. The recording is handed over as the
 * browser encoded it; the caller decodes it to WAV. No live audio graph, so
 * nothing depends on an AudioContext being allowed to start.
 */
export function useRecorder({ maxSeconds, onRecorded, onError }: Options) {
  const [status, setStatus] = useState<RecorderStatus>("idle");
  const [elapsed, setElapsed] = useState(0);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const tickRef = useRef<number | null>(null);
  const stopAtRef = useRef<number | null>(null);
  const discardRef = useRef(false);

  const release = useCallback(() => {
    if (tickRef.current !== null) window.clearInterval(tickRef.current);
    if (stopAtRef.current !== null) window.clearTimeout(stopAtRef.current);
    tickRef.current = null;
    stopAtRef.current = null;
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    recorderRef.current = null;
  }, []);

  const stop = useCallback(() => {
    const recorder = recorderRef.current;
    if (recorder && recorder.state !== "inactive") recorder.stop();
  }, []);

  const start = useCallback(async () => {
    if (recorderRef.current) return;
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      onError("This browser cannot record here. Open the page in Safari or Chrome, or upload a file.");
      return;
    }
    setStatus("starting");
    setElapsed(0);
    discardRef.current = false;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });
      streamRef.current = stream;
      const recorder = new MediaRecorder(stream);
      recorderRef.current = recorder;
      const chunks: Blob[] = [];
      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) chunks.push(event.data);
      };
      recorder.onstop = () => {
        const type = recorder.mimeType || chunks[0]?.type || "audio/webm";
        const discard = discardRef.current;
        release();
        setStatus("idle");
        if (discard) return;
        if (chunks.length === 0) onError("Nothing was recorded. Try again.");
        else onRecorded(new Blob(chunks, { type }));
      };
      recorder.onerror = () => {
        release();
        setStatus("idle");
        onError("Recording stopped unexpectedly. Try again.");
      };
      recorder.start();
      const startedAt = performance.now();
      setStatus("recording");
      tickRef.current = window.setInterval(
        () => setElapsed((performance.now() - startedAt) / 1000),
        100
      );
      stopAtRef.current = window.setTimeout(stop, maxSeconds * 1000);
    } catch (err) {
      release();
      setStatus("idle");
      onError(micErrorMessage(err));
    }
  }, [maxSeconds, onError, onRecorded, release, stop]);

  // leaving the page mid-recording: stop the microphone, keep nothing
  useEffect(
    () => () => {
      discardRef.current = true;
      const recorder = recorderRef.current;
      if (recorder && recorder.state !== "inactive") recorder.stop();
      else release();
    },
    [release]
  );

  return { status, elapsed, start, stop };
}

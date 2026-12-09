"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { tidyThai, type EdgeKeywordHit } from "@/lib/edge/api";
import { micErrorMessage } from "@/lib/edge/audio";
import { makeResampler, streamUrl, toPcm16 } from "@/lib/edge/stream";

export type LiveStatus = "idle" | "starting" | "listening" | "finishing";

/** One stretch of speech between two pauses. */
export interface LiveLine {
  key: string;
  text: string;
  hits: EdgeKeywordHit[];
  /** false while the model may still rewrite it */
  final: boolean;
}

export interface LiveStats {
  /** how many times the transcript was (re)written */
  updates: number;
  /** server compute of the latest rewrite, ms */
  decodeMs: number | null;
}

interface Options {
  /** the session stops by itself after this long */
  maxSeconds: number;
  /** something the visitor should read (why it stopped, what to do) */
  onNotice: (message: string | null) => void;
  /** peak level of each microphone chunk, 0..1 */
  onLevel?: (peak: number) => void;
}

interface StreamEvent {
  type?: string;
  segment?: number;
  text?: string;
  decode_ms?: number;
  keywords?: EdgeKeywordHit[];
  reason?: string;
  error?: string;
}

interface Connection {
  id: number;
  socket: WebSocket;
  /** audio that arrived while the socket was still opening */
  waiting: ArrayBuffer[];
  /** the server said `ready` at least once */
  ready: boolean;
  /** we asked for the end: its close is expected */
  ended: boolean;
}

/** about five seconds of microphone chunks */
const MAX_WAITING = 64;
const NO_STATS: LiveStats = { updates: 0, decodeMs: null };

/**
 * Live transcription with the 33M model: the microphone goes to the server as
 * it is heard, and the transcript of the sentence being spoken comes back
 * about twice a second, rewritten each time. A pause closes the sentence.
 *
 * The keyword list belongs to a connection, so a changed list opens a new
 * connection while the microphone keeps running; the old one is asked to end
 * and hands in its last sentence.
 */
export function useLiveTranscript({ maxSeconds, onNotice, onLevel }: Options) {
  const [status, setStatus] = useState<LiveStatus>("idle");
  const [lines, setLines] = useState<LiveLine[]>([]);
  const [elapsed, setElapsed] = useState(0);
  const [stats, setStats] = useState<LiveStats>(NO_STATS);

  const statusRef = useRef<LiveStatus>("idle");
  const connectionRef = useRef<Connection | null>(null);
  const connectionCount = useRef(0);
  const startCount = useRef(0);
  const keywordsRef = useRef<string[]>([]);
  const releaseMicRef = useRef<(() => void) | null>(null);
  const timersRef = useRef<number[]>([]);
  const switchTimerRef = useRef<number | null>(null);
  const wakeLockRef = useRef<WakeLockSentinel | null>(null);
  const aliveRef = useRef(true);
  const noticeRef = useRef(onNotice);
  const levelRef = useRef(onLevel);
  useEffect(() => {
    noticeRef.current = onNotice;
    levelRef.current = onLevel;
  }, [onNotice, onLevel]);

  const setLiveStatus = useCallback((next: LiveStatus) => {
    statusRef.current = next;
    if (aliveRef.current) setStatus(next);
  }, []);

  /** Microphone, timers and the screen lock: everything but the sockets. */
  const releaseCapture = useCallback(() => {
    releaseMicRef.current?.();
    releaseMicRef.current = null;
    timersRef.current.forEach((timer) => {
      window.clearTimeout(timer);
      window.clearInterval(timer);
    });
    timersRef.current = [];
    if (switchTimerRef.current !== null) window.clearTimeout(switchTimerRef.current);
    switchTimerRef.current = null;
    void wakeLockRef.current?.release().catch(() => {});
    wakeLockRef.current = null;
    levelRef.current?.(0);
  }, []);

  /** What a connection has not closed itself stays as it was last written. */
  const settle = useCallback((id: number) => {
    if (!aliveRef.current) return;
    setLines((current) =>
      current
        .filter((line) => line.final || !line.key.startsWith(`${id}:`) || line.text.trim() !== "")
        .map((line) => (!line.final && line.key.startsWith(`${id}:`) ? { ...line, final: true } : line))
    );
  }, []);

  /** Stop with a reason the visitor did not choose. */
  const fail = useCallback(
    (message: string) => {
      releaseCapture();
      const connection = connectionRef.current;
      connectionRef.current = null;
      if (connection) {
        connection.ended = true;
        connection.socket.close();
        settle(connection.id);
      }
      setLiveStatus("idle");
      noticeRef.current(message);
    },
    [releaseCapture, setLiveStatus, settle]
  );

  const connect = useCallback(
    (keywords: string[]) => {
      const id = (connectionCount.current += 1);
      const socket = new WebSocket(streamUrl(keywords));
      socket.binaryType = "arraybuffer";
      const connection: Connection = { id, socket, waiting: [], ready: false, ended: false };
      connectionRef.current = connection;

      socket.onopen = () => {
        connection.waiting.forEach((chunk) => socket.send(chunk));
        connection.waiting = [];
      };

      socket.onmessage = (message) => {
        if (typeof message.data !== "string" || !aliveRef.current) return;
        let event: StreamEvent;
        try {
          event = JSON.parse(message.data) as StreamEvent;
        } catch {
          return;
        }
        if (event.type === "ready") {
          connection.ready = true;
        } else if (event.type === "partial" || event.type === "final") {
          const line: LiveLine = {
            key: `${id}:${event.segment ?? 0}`,
            text: tidyThai(event.text ?? ""),
            hits: (event.keywords ?? []).map((hit) => ({ ...hit, text: tidyThai(hit.text) })),
            final: event.type === "final",
          };
          setLines((current) => {
            const at = current.findIndex((have) => have.key === line.key);
            if (at < 0) return line.text.trim() === "" ? current : [...current, line];
            // a sentence that ends up empty (a cough, a click) leaves nothing behind
            if (line.final && line.text.trim() === "") return current.filter((_, i) => i !== at);
            const next = current.slice();
            next[at] = line;
            return next;
          });
          setStats((current) => ({
            updates: current.updates + 1,
            decodeMs: event.decode_ms ?? current.decodeMs,
          }));
        } else if (event.type === "done") {
          settle(id);
          // the server ended a session we still wanted (nothing heard for a
          // minute, or it is being restarted)
          if (event.reason && connectionRef.current === connection && statusRef.current === "listening") {
            connection.ended = true;
            fail("The demo server ended the session. Press Live to go on.");
          }
        }
      };

      socket.onclose = () => {
        settle(id);
        if (connectionRef.current !== connection) return; // an older connection: nothing hangs on it
        connectionRef.current = null;
        if (statusRef.current === "finishing") {
          setLiveStatus("idle");
        } else if (statusRef.current === "listening" || statusRef.current === "starting") {
          fail(
            connection.ready
              ? "The connection to the demo server was lost. Press Live to go on."
              : "The demo server could not be reached. Check the connection and press Live again."
          );
        }
      };
      return connection;
    },
    [fail, setLiveStatus, settle]
  );

  /** Ask a connection for its last sentence; the server closes it afterwards. */
  const finish = useCallback((connection: Connection) => {
    connection.ended = true;
    if (connection.socket.readyState === WebSocket.OPEN) {
      connection.socket.send(JSON.stringify({ type: "end" }));
      // a server that does not answer must not keep the socket open
      window.setTimeout(() => connection.socket.close(), 5000);
    } else {
      connection.socket.close();
    }
  }, []);

  const stop = useCallback(() => {
    if (statusRef.current !== "listening" && statusRef.current !== "starting") return;
    releaseCapture();
    const connection = connectionRef.current;
    if (connection && connection.socket.readyState === WebSocket.OPEN) {
      setLiveStatus("finishing");
      finish(connection);
    } else {
      connectionRef.current = null;
      connection?.socket.close();
      setLiveStatus("idle");
    }
  }, [finish, releaseCapture, setLiveStatus]);

  const start = useCallback(
    async (keywords: string[]) => {
      if (statusRef.current !== "idle") return;
      noticeRef.current(null);
      const AudioContextImpl = window.AudioContext || window.webkitAudioContext;
      if (!navigator.mediaDevices?.getUserMedia || !AudioContextImpl) {
        noticeRef.current(
          "This browser cannot use the microphone here. Open the page in Safari or Chrome."
        );
        return;
      }
      const attempt = (startCount.current += 1);
      keywordsRef.current = keywords;
      setLines([]);
      setStats(NO_STATS);
      setElapsed(0);
      setLiveStatus("starting");

      // made inside the tap, so a phone lets it run
      const context = new AudioContextImpl();
      void context.resume().catch(() => {});
      let stream: MediaStream | null = null;
      const release = () => {
        stream?.getTracks().forEach((track) => track.stop());
        void context.close().catch(() => {});
      };
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true },
        });
        // (read through a cast: the compiler still believes the "idle" it saw above)
        if ((statusRef.current as LiveStatus) !== "starting" || attempt !== startCount.current) {
          release(); // stopped (or started again) while the permission prompt was open
          return;
        }
        const source = context.createMediaStreamSource(stream);
        const processor = context.createScriptProcessor(4096, 1, 1);
        const mute = context.createGain();
        mute.gain.value = 0;
        const to16k = makeResampler(context.sampleRate);

        processor.onaudioprocess = (event) => {
          if (statusRef.current !== "listening") return;
          const input = event.inputBuffer.getChannelData(0);
          let peak = 0;
          for (let i = 0; i < input.length; i += 8) peak = Math.max(peak, Math.abs(input[i] ?? 0));
          levelRef.current?.(peak);
          const chunk = toPcm16(to16k(input));
          const connection = connectionRef.current;
          if (!connection || chunk.byteLength === 0) return;
          if (connection.socket.readyState === WebSocket.OPEN) connection.socket.send(chunk);
          else if (connection.socket.readyState === WebSocket.CONNECTING && connection.waiting.length < MAX_WAITING) {
            connection.waiting.push(chunk);
          }
        };
        source.connect(processor);
        processor.connect(mute);
        mute.connect(context.destination);
        if (context.state === "suspended") void context.resume().catch(() => {});

        releaseMicRef.current = () => {
          processor.onaudioprocess = null;
          processor.disconnect();
          source.disconnect();
          mute.disconnect();
          release();
        };

        connect(keywordsRef.current);
        setLiveStatus("listening");

        const startedAt = performance.now();
        timersRef.current.push(
          window.setInterval(() => {
            if (aliveRef.current) setElapsed(Math.floor((performance.now() - startedAt) / 1000));
          }, 500),
          window.setTimeout(() => {
            stop();
            const minutes = Math.round(maxSeconds / 60);
            noticeRef.current(
              `Live stops by itself after ${minutes} ${minutes === 1 ? "minute" : "minutes"}. Press Live to go on.`
            );
          }, maxSeconds * 1000)
        );

        // keep a phone's screen on while someone is talking to it
        if ("wakeLock" in navigator) {
          navigator.wakeLock
            .request("screen")
            .then((lock) => {
              if (statusRef.current === "listening") wakeLockRef.current = lock;
              else void lock.release().catch(() => {});
            })
            .catch(() => {});
        }
      } catch (err) {
        release();
        if (attempt !== startCount.current) return;
        releaseCapture();
        setLiveStatus("idle");
        noticeRef.current(micErrorMessage(err));
      }
    },
    [connect, maxSeconds, releaseCapture, setLiveStatus, stop]
  );

  /**
   * A changed list takes effect from the next sentence, without a restart.
   * Several changes in a row (chips removed one after the other) make one
   * new connection, not one each.
   */
  const setKeywords = useCallback(
    (keywords: string[]) => {
      keywordsRef.current = keywords;
      if (statusRef.current !== "listening") return;
      if (switchTimerRef.current !== null) window.clearTimeout(switchTimerRef.current);
      switchTimerRef.current = window.setTimeout(() => {
        switchTimerRef.current = null;
        if (statusRef.current !== "listening") return;
        const previous = connectionRef.current;
        connect(keywordsRef.current);
        if (previous) finish(previous);
      }, 350);
    },
    [connect, finish]
  );

  // a page in the background loses the microphone anyway: stop cleanly
  useEffect(() => {
    const onHidden = () => {
      if (document.visibilityState === "hidden" && statusRef.current === "listening") {
        stop();
        noticeRef.current("Live was stopped because the page went to the background.");
      }
    };
    document.addEventListener("visibilitychange", onHidden);
    return () => document.removeEventListener("visibilitychange", onHidden);
  }, [stop]);

  // leaving the page: microphone off, sockets closed
  useEffect(() => {
    aliveRef.current = true;
    return () => {
      aliveRef.current = false;
      statusRef.current = "idle";
      releaseCapture();
      const connection = connectionRef.current;
      connectionRef.current = null;
      connection?.socket.close();
    };
  }, [releaseCapture]);

  return { status, lines, elapsed, stats, start, stop, setKeywords };
}

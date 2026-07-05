"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useMotionValue, type MotionValue } from "motion/react";
import type { Sample } from "./types";
import { durationOf } from "./waveform";

interface PlaybackApi {
  /** 0..1 play position, updated ~60fps without React re-renders */
  progress: MotionValue<number>;
  playing: boolean;
  duration: number;
  play: () => void;
  pause: () => void;
  stop: () => void;
  replay: () => void;
  toggle: () => void;
  seek: (fraction: number) => void;
}

const Ctx = createContext<PlaybackApi | null>(null);

export function usePlayback(): PlaybackApi {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("usePlayback must be used within PlaybackProvider");
  return ctx;
}

/**
 * Shared mock playback for the selected clip. A single rAF loop drives one
 * MotionValue so every consumer (the full waveform in section 01 and the mini
 * player in the side widget) stays perfectly in sync. No real audio.
 */
export function PlaybackProvider({
  sample,
  children,
}: {
  sample: Sample;
  children: React.ReactNode;
}) {
  const progress = useMotionValue(0);
  const [playing, setPlaying] = useState(false);
  const duration = useMemo(() => durationOf(sample), [sample.id]);

  const rafRef = useRef(0);
  const lastRef = useRef(0);
  const durRef = useRef(duration);
  durRef.current = duration;

  const stopLoop = useCallback(() => {
    cancelAnimationFrame(rafRef.current);
    rafRef.current = 0;
  }, []);

  const tick = useCallback(
    (now: number) => {
      const dt = (now - lastRef.current) / 1000;
      lastRef.current = now;
      const p = progress.get() + dt / durRef.current;
      if (p >= 1) {
        progress.set(1);
        stopLoop();
        setPlaying(false);
        return;
      }
      progress.set(p);
      rafRef.current = requestAnimationFrame(tick);
    },
    [progress, stopLoop]
  );

  const play = useCallback(() => {
    if (progress.get() >= 1) progress.set(0);
    lastRef.current = performance.now();
    setPlaying(true);
    rafRef.current = requestAnimationFrame(tick);
  }, [progress, tick]);

  const pause = useCallback(() => {
    stopLoop();
    setPlaying(false);
  }, [stopLoop]);

  const stop = useCallback(() => {
    stopLoop();
    setPlaying(false);
    progress.set(0);
  }, [stopLoop, progress]);

  const replay = useCallback(() => {
    progress.set(0);
    play();
  }, [progress, play]);

  const toggle = useCallback(() => {
    if (playing) pause();
    else play();
  }, [playing, pause, play]);

  const seek = useCallback(
    (fraction: number) => {
      lastRef.current = performance.now();
      progress.set(Math.min(1, Math.max(0, fraction)));
    },
    [progress]
  );

  // reset whenever the selected sample changes
  useEffect(() => {
    stopLoop();
    setPlaying(false);
    progress.set(0);
    return stopLoop;
  }, [sample.id, stopLoop, progress]);

  const value = useMemo<PlaybackApi>(
    () => ({ progress, playing, duration, play, pause, stop, replay, toggle, seek }),
    [progress, playing, duration, play, pause, stop, replay, toggle, seek]
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

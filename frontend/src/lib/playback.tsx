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
import { withBasePath } from "./asset";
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
 * Shared playback of the selected clip's real audio. One HTMLAudioElement per
 * sample drives a single MotionValue via a rAF loop, so every consumer (the
 * full waveform in section 01 and the mini player in the side widget) stays
 * perfectly in sync.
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

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const rafRef = useRef(0);
  const durRef = useRef(duration);
  durRef.current = duration;

  const stopLoop = useCallback(() => {
    cancelAnimationFrame(rafRef.current);
    rafRef.current = 0;
  }, []);

  const tick = useCallback(() => {
    const el = audioRef.current;
    if (!el) return;
    const dur = el.duration || durRef.current;
    progress.set(Math.min(1, dur ? el.currentTime / dur : 0));
    rafRef.current = requestAnimationFrame(tick);
  }, [progress]);

  const pause = useCallback(() => {
    audioRef.current?.pause();
    stopLoop();
    setPlaying(false);
  }, [stopLoop]);

  const play = useCallback(() => {
    const el = audioRef.current;
    if (!el) return;
    if (progress.get() >= 1) {
      el.currentTime = 0;
      progress.set(0);
    }
    void el.play().catch(() => setPlaying(false));
    setPlaying(true);
    stopLoop();
    rafRef.current = requestAnimationFrame(tick);
  }, [progress, stopLoop, tick]);

  const stop = useCallback(() => {
    const el = audioRef.current;
    if (el) el.currentTime = 0;
    pause();
    progress.set(0);
  }, [pause, progress]);

  const replay = useCallback(() => {
    const el = audioRef.current;
    if (el) el.currentTime = 0;
    progress.set(0);
    play();
  }, [progress, play]);

  const toggle = useCallback(() => {
    if (playing) pause();
    else play();
  }, [playing, pause, play]);

  const seek = useCallback(
    (fraction: number) => {
      const f = Math.min(1, Math.max(0, fraction));
      const el = audioRef.current;
      if (el) el.currentTime = f * (el.duration || durRef.current);
      progress.set(f);
    },
    [progress]
  );

  // (re)create the audio element whenever the selected sample changes
  useEffect(() => {
    const el = new Audio(withBasePath(sample.audio));
    el.preload = "auto";
    const onEnded = () => {
      progress.set(1);
      stopLoop();
      setPlaying(false);
    };
    el.addEventListener("ended", onEnded);
    audioRef.current = el;
    setPlaying(false);
    progress.set(0);
    return () => {
      stopLoop();
      el.pause();
      el.removeEventListener("ended", onEnded);
      audioRef.current = null;
    };
  }, [sample.audio, progress, stopLoop]);

  const value = useMemo<PlaybackApi>(
    () => ({ progress, playing, duration, play, pause, stop, replay, toggle, seek }),
    [progress, playing, duration, play, pause, stop, replay, toggle, seek]
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

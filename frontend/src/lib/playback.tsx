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

  // reset transport state when the selected clip changes — done during render
  // (the documented "store previous prop" pattern) so we never call setState
  // synchronously from the sample effect below
  const [prevAudio, setPrevAudio] = useState(sample.audio);
  if (prevAudio !== sample.audio) {
    setPrevAudio(sample.audio);
    setPlaying(false);
  }

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const durRef = useRef(duration);
  useEffect(() => {
    durRef.current = duration;
  }, [duration]);

  const pause = useCallback(() => {
    audioRef.current?.pause();
    setPlaying(false);
  }, []);

  const play = useCallback(() => {
    const el = audioRef.current;
    if (!el) return;
    if (progress.get() >= 1) {
      el.currentTime = 0;
      progress.set(0);
    }
    void el.play().catch(() => setPlaying(false));
    setPlaying(true);
  }, [progress]);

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

  // rAF loop runs only while playing, pushing the play position into `progress`
  // (~60fps) without triggering React re-renders
  useEffect(() => {
    if (!playing) return;
    let raf = 0;
    const loop = () => {
      const el = audioRef.current;
      if (el) {
        const dur = el.duration || durRef.current;
        progress.set(Math.min(1, dur ? el.currentTime / dur : 0));
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [playing, progress]);

  // (re)create the audio element whenever the selected sample changes
  useEffect(() => {
    const el = new Audio(withBasePath(sample.audio));
    el.preload = "auto";
    const onEnded = () => {
      progress.set(1);
      setPlaying(false);
    };
    el.addEventListener("ended", onEnded);
    audioRef.current = el;
    progress.set(0);
    return () => {
      el.pause();
      el.removeEventListener("ended", onEnded);
      audioRef.current = null;
    };
  }, [sample.audio, progress]);

  const value = useMemo<PlaybackApi>(
    () => ({ progress, playing, duration, play, pause, stop, replay, toggle, seek }),
    [progress, playing, duration, play, pause, stop, replay, toggle, seek]
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

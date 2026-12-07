"use client";

import { useCallback, useEffect, useMemo, useRef } from "react";
import { motion, useMotionValueEvent, useTransform } from "motion/react";
import type { Sample } from "@/lib/types";
import { usePlayback } from "@/lib/playback";
import { BARS, barColor, fmtTime, heights, playedClip } from "@/lib/waveform";
import {
  PauseIcon,
  PlayIcon,
  ReplayIcon,
  StopIcon,
} from "@/components/atoms/TransportIcons";

interface Props {
  sample: Sample;
}

/**
 * Full-width mock player for the selected clip. Reads the shared playback
 * MotionValue so it stays in sync with the side-widget mini player: play/pause,
 * stop, replay, progress fill, moving playhead, running clock, click-to-seek.
 */
export function WaveformStrip({ sample }: Props) {
  const hs = useMemo(() => heights(sample), [sample.id]);
  const { progress, playing, duration, toggle, stop, replay, seek } = usePlayback();

  const clipPath = useTransform(progress, playedClip);
  const headLeft = useTransform(progress, (p) => `${p * 100}%`);

  const wrapRef = useRef<HTMLDivElement>(null);
  const timeRef = useRef<HTMLSpanElement>(null);

  const setTime = useCallback(
    (p: number) => {
      if (timeRef.current) timeRef.current.textContent = fmtTime(p * duration);
    },
    [duration]
  );
  useMotionValueEvent(progress, "change", setTime);
  useEffect(() => setTime(progress.get()), [setTime, progress]);

  const onSeek = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      const el = wrapRef.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      seek((e.clientX - r.left) / r.width);
    },
    [seek]
  );

  const renderBars = (bright: boolean) =>
    hs.map((h, i) => (
      <span
        key={i}
        className="min-w-0 flex-1 rounded-full"
        style={{
          height: `${h * 100}%`,
          backgroundColor: barColor(i / (BARS - 1)),
          opacity: bright ? 1 : 0.28,
        }}
      />
    ));

  return (
    <div className="glass relative overflow-hidden rounded-2xl px-4 py-4 sm:px-6 sm:py-5">
      {/* controls + meta */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 text-sm">
          <span className="grid h-7 w-7 place-items-center rounded-lg bg-gradient-to-br from-violet to-violet-light text-white">
            ♪
          </span>
          <span className="font-[family-name:var(--font-display)] font-semibold text-ink">
            {sample.name}
          </span>
          <span className="hidden font-[family-name:var(--font-thai)] text-muted sm:inline">
            · {sample.domainTh}
          </span>
        </div>

        <div className="flex items-center gap-2.5">
          <span className="font-[family-name:var(--font-display)] text-xs tabular-nums text-muted">
            <span ref={timeRef}>0:00</span>
            <span className="text-faint"> / {fmtTime(duration)}</span>
          </span>
          <button
            type="button"
            onClick={toggle}
            aria-label={playing ? "Pause" : "Play"}
            className="grid h-9 w-9 place-items-center rounded-full bg-gradient-to-br from-violet to-violet-light text-white shadow-[0_4px_16px_-4px] shadow-violet transition-transform active:scale-90"
          >
            {playing ? <PauseIcon /> : <PlayIcon />}
          </button>
          <button
            type="button"
            onClick={stop}
            aria-label="Stop"
            className="grid h-8 w-8 place-items-center rounded-full border border-hairline bg-white/[0.04] text-muted transition-colors hover:border-violet-light/50 hover:text-ink"
          >
            <StopIcon />
          </button>
          <button
            type="button"
            onClick={replay}
            aria-label="Replay"
            className="grid h-8 w-8 place-items-center rounded-full border border-hairline bg-white/[0.04] text-muted transition-colors hover:border-violet-light/50 hover:text-ink"
          >
            <ReplayIcon />
          </button>
        </div>
      </div>

      {/* waveform (click to seek) */}
      <div
        ref={wrapRef}
        onPointerDown={onSeek}
        className="relative h-20 cursor-pointer touch-pan-y select-none sm:h-28"
        style={{
          maskImage:
            "linear-gradient(90deg, transparent, #000 4%, #000 96%, transparent)",
          WebkitMaskImage:
            "linear-gradient(90deg, transparent, #000 4%, #000 96%, transparent)",
        }}
      >
        <div className="flex h-full items-center gap-[3px]">{renderBars(false)}</div>
        <motion.div
          className="absolute inset-0 flex items-center gap-[3px]"
          style={{ clipPath }}
        >
          {renderBars(true)}
        </motion.div>

        <span className="pointer-events-none absolute inset-x-0 top-1/2 h-px -translate-y-1/2 bg-white/10" />
        <motion.span
          style={{ left: headLeft }}
          className="pointer-events-none absolute bottom-[6%] top-[6%] w-0.5 -translate-x-1/2 rounded-full bg-peach shadow-[0_0_14px_2px] shadow-peach"
        />
      </div>
    </div>
  );
}

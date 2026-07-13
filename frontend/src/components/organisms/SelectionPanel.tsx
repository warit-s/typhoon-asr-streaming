"use client";

import { useEffect, useState } from "react";
import { motion, useMotionValueEvent, useScroll, useTransform } from "motion/react";
import type { Latency, Sample, SelectedModel } from "@/lib/types";
import { usePlayback } from "@/lib/playback";
import { barColor, heights, playedClip } from "@/lib/waveform";
import { PauseIcon, PlayIcon } from "@/components/atoms/TransportIcons";
import { SHORT_LABEL } from "@/components/molecules/ModelSelector";

const MINI_BARS = 40;

interface Props {
  sample: Sample;
  sampleIndex: number;
  model: SelectedModel;
  lat: Latency;
  fusion: boolean;
  terms: string[];
  alpha: number;
  onToggleFusion: () => void;
  onRemoveTerm: (term: string) => void;
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-[11px] uppercase tracking-[0.1em] text-faint">{label}</span>
      <span className="text-right text-[13px] font-semibold text-ink">{children}</span>
    </div>
  );
}

function StepTag({ n, title }: { n: string; title: string }) {
  return (
    <div className="flex items-center gap-2">
      <span className="glow-badge grid h-5 w-5 place-items-center rounded-md font-[family-name:var(--font-display)] text-[10px] font-semibold text-white">
        {n}
      </span>
      <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-violet-light/80">
        {title}
      </span>
    </div>
  );
}

/** compact waveform + play button, in sync with the section-01 player */
function MiniPlayer({ sample }: { sample: Sample }) {
  const { progress, playing, toggle } = usePlayback();
  const hs = heights(sample, MINI_BARS);
  const clipPath = useTransform(progress, playedClip);
  const headLeft = useTransform(progress, (p) => `${p * 100}%`);

  const bars = (bright: boolean) =>
    hs.map((h, i) => (
      <span
        key={i}
        className="min-w-0 flex-1 rounded-full"
        style={{
          height: `${h * 100}%`,
          backgroundColor: barColor(i / (MINI_BARS - 1)),
          opacity: bright ? 1 : 0.28,
        }}
      />
    ));

  return (
    <div className="flex items-center gap-2.5">
      <button
        type="button"
        onClick={toggle}
        aria-label={playing ? "Pause" : "Play"}
        className="grid h-8 w-8 flex-none place-items-center rounded-full bg-gradient-to-br from-violet to-violet-light text-white shadow-[0_4px_14px_-4px] shadow-violet transition-transform active:scale-90"
      >
        {playing ? <PauseIcon size={12} /> : <PlayIcon size={12} />}
      </button>
      <div className="relative h-8 flex-1">
        <div className="flex h-full items-center gap-px">{bars(false)}</div>
        <motion.div
          className="absolute inset-0 flex items-center gap-px"
          style={{ clipPath }}
        >
          {bars(true)}
        </motion.div>
        <motion.span
          style={{ left: headLeft }}
          className="pointer-events-none absolute bottom-0 top-0 w-px -translate-x-1/2 rounded-full bg-peach shadow-[0_0_8px_1px] shadow-peach"
        />
      </div>
    </div>
  );
}

/**
 * Fixed HUD on the left edge that mirrors the current choices from sections
 * 01 (voice sample + playback) and 02 (decoder settings). Fades in past the
 * hero; shown only on wide screens where there's room beside the content.
 */
export function SelectionPanel({
  sample,
  sampleIndex,
  model,
  lat,
  fusion,
  terms,
  alpha,
  onToggleFusion,
  onRemoveTerm,
}: Props) {
  const { scrollY } = useScroll();
  // slide the whole widget in once you scroll past the hero, back out on top
  const [visible, setVisible] = useState(false);
  useMotionValueEvent(scrollY, "change", (v) => setVisible(v > 240));

  // hide entirely once the live-mic finale reaches centre: it's a separate
  // mode with its own controls, so this sample-flow HUD no longer applies.
  const [liveInView, setLiveInView] = useState(false);
  useEffect(() => {
    const el = document.getElementById("live");
    if (!el) return;
    const io = new IntersectionObserver(
      ([entry]) => setLiveInView(entry.isIntersecting),
      { rootMargin: "-50% 0px -50% 0px" }
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const shown = visible && !liveInView;

  return (
    <div className="pointer-events-none fixed left-4 top-1/2 z-40 hidden -translate-y-1/2 xl:block">
      <motion.aside
        initial={{ x: "-125%", opacity: 0 }}
        animate={shown ? { x: 0, opacity: 1 } : { x: "-125%", opacity: 0 }}
        transition={{ type: "spring", stiffness: 220, damping: 28, mass: 0.9 }}
        className="glass pointer-events-auto w-60 rounded-2xl p-5"
      >
        <div className="mb-4 text-[10px] font-semibold uppercase tracking-[0.18em] text-muted">
          Current setup
        </div>

        {/* 01 · sample */}
        <StepTag n="01" title="Voice sample" />
        <div className="mb-3.5 mt-2.5 rounded-xl border border-hairline bg-white/[0.03] px-3.5 py-2.5">
          <div className="flex items-baseline gap-2">
            <span className="font-[family-name:var(--font-display)] text-sm font-semibold text-gradient-warm">
              {String(sampleIndex + 1).padStart(2, "0")}
            </span>
            <span className="truncate text-[13px] font-semibold text-ink">
              {sample.name}
            </span>
          </div>
          <div className="mt-0.5 truncate font-[family-name:var(--font-thai)] text-xs text-muted">
            {sample.domainTh}
          </div>
        </div>

        {/* synced mini player */}
        <MiniPlayer sample={sample} />

        {/* 02 · decoder */}
        <div className="mt-4 border-t border-hairline pt-4">
          <StepTag n="02" title="Decoder" />
          <div className="mt-2.5 flex flex-col gap-2.5">
            <Row label="Model">
              <span className="text-violet-light">
                {model === "all" ? "All 3" : (SHORT_LABEL[model] ?? model)}
              </span>
            </Row>
            <button
              type="button"
              onClick={onToggleFusion}
              aria-pressed={fusion}
              className="flex w-full items-center justify-between gap-3 text-left"
            >
              <span className="text-[11px] uppercase tracking-[0.1em] text-faint">
                Fusion
              </span>
              <span
                className={
                  "flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[12px] font-semibold " +
                  (fusion ? "bg-good/15 text-good" : "bg-white/[0.06] text-muted")
                }
              >
                <span
                  className={
                    "h-1.5 w-1.5 rounded-full " + (fusion ? "bg-good" : "bg-faint")
                  }
                />
                {fusion ? "On" : "Off"}
              </span>
            </button>
            <Row label="Latency">
              <span className="text-violet-light">{lat} ms</span>
            </Row>
            <Row label="Boost">
              {terms.length === 0 ? (
                <span className="text-faint">none</span>
              ) : (
                <span className="text-pink">{terms.length}</span>
              )}
            </Row>
            {terms.length > 0 && (
              <div className="flex flex-wrap justify-end gap-1">
                {terms.map((t) => (
                  <span
                    key={t}
                    className="inline-flex max-w-full items-center gap-1 rounded-full border border-pink/30 bg-pink/10 py-0.5 pl-2 pr-1 font-[family-name:var(--font-thai)] text-[11px] text-pink"
                  >
                    <span className="truncate">{t}</span>
                    <button
                      type="button"
                      onClick={() => onRemoveTerm(t)}
                      aria-label={`Remove ${t}`}
                      className="grid h-3.5 w-3.5 flex-none place-items-center rounded-full text-pink/60 transition-colors hover:bg-pink/25 hover:text-pink"
                    >
                      ×
                    </button>
                  </span>
                ))}
              </div>
            )}
            {fusion && (
              <Row label="Strength">
                <span className="text-violet-light">{alpha.toFixed(1)}</span>
              </Row>
            )}
          </div>
        </div>
      </motion.aside>
    </div>
  );
}

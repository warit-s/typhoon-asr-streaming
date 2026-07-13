"use client";

import { useState } from "react";
import { AuroraBackground } from "@/components/atoms/AuroraBackground";
import { Reveal } from "@/components/atoms/Reveal";
import { ScrollSnap } from "@/components/atoms/ScrollSnap";
import { SectionKeys } from "@/components/atoms/SectionKeys";
import { Hero } from "@/components/organisms/Hero";
import { ScrollProgress } from "@/components/organisms/ScrollProgress";
import { SectionScene } from "@/components/organisms/SectionScene";
import { Legend } from "@/components/molecules/Legend";
import { SectionHeader } from "@/components/molecules/SectionHeader";
import { WaveformStrip } from "@/components/molecules/WaveformStrip";
import { SampleGrid } from "@/components/organisms/SampleGrid";
import { ControlBar } from "@/components/organisms/ControlBar";
import { ModelGrid } from "@/components/organisms/ModelGrid";
import { SelectionPanel } from "@/components/organisms/SelectionPanel";
import { SplashScreen } from "@/components/organisms/SplashScreen";
import { LiveAsrPanel } from "@/components/organisms/LiveAsrPanel";
import { Footer } from "@/components/organisms/Footer";
import { SAMPLES } from "@/lib/data";
import { useStreamingDemo } from "@/lib/useStreamingDemo";
import { PlaybackProvider } from "@/lib/playback";

const SNAP_IDS = ["intro", "input", "steer", "compare", "live"];

/**
 * Page-level layout. Owns the demo state and arranges the sections as a
 * scroll-driven story — layered, full-height "scenes" that animate their
 * content in and out as you glide through them.
 */
export function DemoTemplate() {
  const demo = useStreamingDemo();
  const sampleIndex = Math.max(
    0,
    SAMPLES.findIndex((s) => s.id === demo.sampleId)
  );
  const sample = SAMPLES[sampleIndex];

  // splash intro: reveal the hero as the lockup docks, then remove the overlay
  const [heroRevealed, setHeroRevealed] = useState(false);
  const [splashDone, setSplashDone] = useState(false);

  return (
    <PlaybackProvider sample={sample}>
      {!splashDone && (
        <SplashScreen
          onReveal={() => setHeroRevealed(true)}
          onDone={() => setSplashDone(true)}
        />
      )}
      <ScrollProgress />
      <ScrollSnap ids={SNAP_IDS} />
      <SectionKeys ids={SNAP_IDS} />
      <AuroraBackground />
      <SelectionPanel
        sample={sample}
        sampleIndex={sampleIndex}
        model={demo.selectedModel}
        lat={demo.lat}
        fusion={demo.fusion}
        terms={demo.custom}
        alpha={demo.alpha}
        onToggleFusion={demo.toggleFusion}
        onRemoveTerm={demo.removeTerm}
      />
      <main className="mx-auto w-full max-w-[1140px] px-5 sm:px-10 lg:px-14">
        <Hero revealed={heroRevealed} />

        {/* ── 01 · Voice sample ── */}
        <SectionScene id="input" num="01" align="right">
          <Reveal dir="up">
            <SectionHeader
              step="01"
              label="Input"
              title="Choose a voice sample"
              description="Each clip is a real utterance from the paper's evaluation data — three TVSpeech broadcast clips packed with code-switched English jargon, and two GigaSpeech2 clips where the hard case is a rare Thai person name. Selecting one feeds the same audio to every model at once."
              example={
                <>
                  The <span className="text-ink">Agri-industry</span> clip says
                  “ลพบุรีมันจะมีโรงงานของ CP มันจะมีโรงงานของ{" "}
                  <span className="text-ink">Betagro</span>” — without steering
                  the model hears the brand as{" "}
                  <span className="text-ink">“BBTโก”</span>.
                </>
              }
            />
          </Reveal>
          <div className="mt-12">
            <SampleGrid activeId={demo.sampleId} onSelect={demo.selectSample} />
          </div>
          <Reveal dir="up" delay={0.1} className="mt-4">
            <WaveformStrip sample={sample} />
          </Reveal>
        </SectionScene>

        {/* ── 02 · Steering controls ── */}
        <SectionScene id="steer" num="02" align="left">
          <Reveal dir="up">
            <SectionHeader
              step="02"
              label="Steer"
              title="Tune the decoder live"
              description="Four independent controls steer the real backend calls below: pick which model(s) to run, then steer accuracy vs. speed. Every change re-runs the actual transcription — no simulation."
              example={
                <>
                  <span className="text-ink">Model</span> picks one decoder or all
                  three at once.{" "}
                  <span className="text-ink">Chunk latency</span> sets how much
                  audio the model waits for (lower = snappier, harder).{" "}
                  <span className="text-ink">Fusion</span> sends your{" "}
                  <span className="text-ink">boost terms</span> to the model&apos;s
                  keyword list and n-gram LM — e.g. add “{sample.suggest}” to fix
                  the hard term in this clip.
                </>
              }
            />
          </Reveal>
          <Reveal dir="up" delay={0.1} className="mt-12">
            <ControlBar
              model={demo.selectedModel}
              onChangeModel={demo.setSelectedModel}
              fusion={demo.fusion}
              onToggleFusion={demo.toggleFusion}
              lat={demo.lat}
              onChangeLat={demo.setLat}
              terms={demo.custom}
              suggestion={sample.suggest}
              onAddTerm={demo.addTerm}
              onRemoveTerm={demo.removeTerm}
              alpha={demo.alpha}
              onChangeAlpha={demo.setAlpha}
            />
          </Reveal>
        </SectionScene>

        {/* ── 03 · Model comparison ── */}
        <SectionScene id="compare" num="03" align="right">
          <Reveal dir="up">
            <SectionHeader
              step="03"
              label="Compare"
              title="Watch the models transcribe"
              description="The clip is sent to every real typhoon-asr-server endpoint you selected above, and each card renders the actual hypothesis it returned. Highlights mark boost terms the model actually recovered; the strip below reports CER against the clip's known transcript, recall of your active boost terms, and measured RTF."
              example={
                <>
                  The full-context <span className="text-ink">baseline</span>{" "}
                  ignores latency/fusion entirely (its VAD pseudo-streaming
                  engine doesn&apos;t support either) — only the two cache-aware
                  models respond when you steer those controls.
                </>
              }
            />
          </Reveal>
          <div className="mt-8 flex justify-end">
            <button
              type="button"
              onClick={demo.replay}
              className="inline-flex items-center gap-1.5 rounded-full border border-hairline bg-white/[0.04] px-3 py-1.5 text-xs font-semibold text-muted transition-colors hover:bg-white/[0.08] hover:text-ink"
            >
              <span aria-hidden>↺</span> Re-run
            </button>
          </div>
          <div className="mt-3">
            <ModelGrid
              streams={demo.streams}
              refTokens={sample.ref}
              fusion={demo.fusion}
              custom={demo.custom}
              selectedModel={demo.selectedModel}
            />
          </div>
          <Reveal dir="up" delay={0.1} className="mt-4">
            <div className="glass rounded-2xl px-6 py-4">
              <Legend />
            </div>
          </Reveal>
        </SectionScene>

        {/* ── Finale · Live microphone — a separate mode, not a numbered step ── */}
        <SectionScene id="live" num="" align="left">
          <Reveal dir="up">
            <div className="mb-10 flex items-center gap-4">
              <span className="h-px flex-1 bg-hairline" />
              <span className="whitespace-nowrap text-[11px] font-semibold uppercase tracking-[0.22em] text-violet-light/80">
                Your turn
              </span>
              <span className="h-px flex-1 bg-hairline" />
            </div>
            <SectionHeader
              label="Live microphone"
              title="Now try your own voice"
              description="You've watched the models work on our curated clips against a known transcript. Now stream your own browser microphone straight into typhoon-asr-server's real WebSocket protocol — the same latency and steering controls apply live. Pick one model or run all three at once, each over its own session, to compare partial hypotheses as they arrive."
            />
          </Reveal>
          <Reveal dir="up" delay={0.1} className="mt-12">
            <LiveAsrPanel />
          </Reveal>
          <Reveal dir="up" delay={0.1} className="mt-6">
            <Footer />
          </Reveal>
        </SectionScene>
      </main>
    </PlaybackProvider>
  );
}

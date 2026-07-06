"use client";

import { useState } from "react";
import { AuroraBackground } from "@/components/atoms/AuroraBackground";
import { Reveal } from "@/components/atoms/Reveal";
import { ScrollSnap } from "@/components/atoms/ScrollSnap";
import { SectionKeys } from "@/components/atoms/SectionKeys";
import { Hero } from "@/components/organisms/Hero";
import { ScrollProgress } from "@/components/organisms/ScrollProgress";
import { SectionScene } from "@/components/organisms/SectionScene";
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

const SNAP_IDS = ["intro", "input", "steer", "live", "compare"];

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
        lat={demo.lat}
        fusion={demo.fusion}
        terms={demo.custom}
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
              description="Three independent controls let you steer accuracy vs. speed on the fly. Changing latency re-streams the clip; toggling fusion or adding a term updates the output in place — no re-run needed."
              example={
                <>
                  <span className="text-ink">Chunk latency</span> sets how much
                  audio the model waits for (lower = snappier, harder).{" "}
                  <span className="text-ink">Fusion</span> biases decoding toward
                  a keyword list, and{" "}
                  <span className="text-ink">boost terms</span> inject a specific
                  word — e.g. add “{sample.suggest}” to fix the hard term in this
                  clip.
                </>
              }
            />
          </Reveal>
          <Reveal dir="up" delay={0.1} className="mt-12">
            <ControlBar
              fusion={demo.fusion}
              onToggleFusion={demo.toggleFusion}
              lat={demo.lat}
              onChangeLat={demo.setLat}
              terms={demo.custom}
              suggestion={sample.suggest}
              onAddTerm={demo.addTerm}
              onRemoveTerm={demo.removeTerm}
            />
          </Reveal>
        </SectionScene>

        {/* ── 03 · Live ASR ── */}
        <SectionScene id="live" num="03" align="left">
          <Reveal dir="up">
            <SectionHeader
              step="03"
              label="Live"
              title="Transcribe your microphone"
              description="A browser microphone stream now feeds a Python WebSocket server that follows the OpenAI Realtime event pattern. The same Typhoon streaming decoder handles partial hypotheses while preserving the latency and steering controls."
            />
          </Reveal>
          <Reveal dir="up" delay={0.1} className="mt-12">
            <LiveAsrPanel />
          </Reveal>
        </SectionScene>

        {/* ── 04 · Model comparison ── */}
        <SectionScene id="compare" num="04" align="right" onEnter={demo.replay}>
          <Reveal dir="up">
            <SectionHeader
              step="04"
              label="Compare"
              title="Watch the models transcribe"
              description="All three decoders stream the clip side by side so you can see the trade-offs directly. Highlights mark how each token was recognised, and the strip below every card reports the live metrics that back the paper's claims."
              example={
                <>
                  Drop latency to <span className="text-ink">80 ms</span>: the
                  full-context <span className="text-ink">baseline</span>{" "}
                  collapses into garble, while the cache-aware models keep a low
                  CER. Metrics — <span className="text-ink">CER</span> (error),{" "}
                  <span className="text-ink">recall</span> (keywords),{" "}
                  <span className="text-ink">RTF</span> (speed) — update as you
                  steer.
                </>
              }
            />
          </Reveal>
          <div className="mt-12">
            <ModelGrid
              streams={demo.streams}
              refTokens={sample.ref}
              lat={demo.lat}
              fusion={demo.fusion}
              custom={demo.custom}
            />
          </div>
          <Reveal dir="up" delay={0.1} className="mt-6">
            <Footer />
          </Reveal>
        </SectionScene>
      </main>
    </PlaybackProvider>
  );
}

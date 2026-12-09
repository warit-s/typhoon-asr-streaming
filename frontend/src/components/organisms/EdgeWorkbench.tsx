"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLenis } from "lenis/react";
import { PauseIcon, PlayIcon, StopIcon } from "@/components/atoms/TransportIcons";
import { EdgeKeywordPanel } from "@/components/molecules/EdgeKeywordPanel";
import { EdgeResultCard, type Outcome } from "@/components/molecules/EdgeResultCard";
import { EdgeSampleCard } from "@/components/molecules/EdgeSampleCard";
import { withBasePath } from "@/lib/asset";
import { cn } from "@/lib/cn";
import { MAX_AUDIO_SECONDS, transcribe } from "@/lib/edge/api";
import { toWav16k } from "@/lib/edge/audio";
import {
  EDGE_SAMPLES,
  LANG_LABEL,
  keywordSet,
  type EdgeLang,
  type EdgeSample,
  type KeywordSet,
} from "@/lib/edge/data";
import { attachHits, correctedSpans, keywordSpans, segments } from "@/lib/edge/highlight";
import { useRecorder } from "@/lib/edge/useRecorder";
import { useCompact } from "@/lib/useCompact";

const MAX_RECORD_SECONDS = 15;
const IDLE: Outcome = { phase: "idle" };

interface Clip {
  wav: Blob;
  /** what the audio element plays */
  url: string;
  label: string;
  seconds: number;
  sampleId: string | null;
}

function failure(err: unknown): Outcome {
  return {
    phase: "error",
    error: err instanceof Error ? err.message : "Something went wrong. Try again.",
  };
}

/**
 * The interactive part of the 33M side demo. A clip (a tapped sample, a
 * recording or an upload) is transcribed twice, without and with the keyword
 * list, and the two transcripts are shown one above the other.
 */
export function EdgeWorkbench() {
  const compact = useCompact();
  const lenis = useLenis();

  const [lang, setLang] = useState<EdgeLang>(EDGE_SAMPLES[0].lang);
  const [clip, setClip] = useState<Clip | null>(null);
  const [setId, setSetId] = useState<string | null>(EDGE_SAMPLES[0].setId);
  const [words, setWords] = useState<string[]>(keywordSet(EDGE_SAMPLES[0].setId).words);
  const [plain, setPlain] = useState<Outcome>(IDLE);
  const [boosted, setBoosted] = useState<Outcome>(IDLE);
  const [notice, setNotice] = useState<string | null>(null);
  const [preparing, setPreparing] = useState(false);
  const [playing, setPlaying] = useState(false);

  const audioRef = useRef<HTMLAudioElement>(null);
  const stopAtRef = useRef<number | null>(null);
  const resultRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const ownUrlRef = useRef<string | null>(null);
  // a newer run makes the answers of an older one irrelevant
  const plainRun = useRef(0);
  const boostedRun = useRef(0);

  const runPlain = useCallback(async (wav: Blob) => {
    const run = ++plainRun.current;
    setPlain({ phase: "loading" });
    try {
      const result = await transcribe(wav, null);
      if (run === plainRun.current) setPlain({ phase: "done", result });
    } catch (err) {
      if (run === plainRun.current) setPlain(failure(err));
    }
  }, []);

  const runBoosted = useCallback(async (wav: Blob, list: string[]) => {
    const run = ++boostedRun.current;
    if (list.length === 0) {
      setBoosted(IDLE);
      return;
    }
    setBoosted({ phase: "loading" });
    try {
      const result = await transcribe(wav, list);
      if (run === boostedRun.current) setBoosted({ phase: "done", result });
    } catch (err) {
      if (run === boostedRun.current) setBoosted(failure(err));
    }
  }, []);

  const showResult = useCallback(() => {
    const panel = resultRef.current;
    if (!compact || !panel) return;
    const top = Math.max(0, panel.getBoundingClientRect().top + window.scrollY - 12);
    if (lenis) lenis.scrollTo(top, { duration: 0.6 });
    else window.scrollTo({ top });
  }, [compact, lenis]);

  const play = useCallback((url: string) => {
    const audio = audioRef.current;
    if (!audio) return;
    stopAtRef.current = null;
    audio.src = url;
    void audio.play().catch(() => {});
  }, []);

  // play one stretch of the clip: the moment a listed word was heard
  const playSpan = useCallback((startS: number, endS: number) => {
    const audio = audioRef.current;
    if (!audio) return;
    stopAtRef.current = endS + 0.3;
    audio.currentTime = Math.max(0, startS - 0.25);
    void audio.play().catch(() => {});
  }, []);

  const pickSample = useCallback(
    async (sample: EdgeSample) => {
      const set = keywordSet(sample.setId);
      const url = withBasePath(sample.audio);
      setNotice(null);
      setSetId(set.id);
      setWords(set.words);
      play(url); // inside the tap, so the browser lets it sound
      showResult();
      // invalidate whatever is still on its way for the previous clip
      plainRun.current += 1;
      boostedRun.current += 1;
      setPlain({ phase: "loading" });
      setBoosted({ phase: "loading" });
      try {
        const response = await fetch(url);
        if (!response.ok) throw new Error("The sample could not be loaded. Try again.");
        const wav = await response.blob();
        setClip({ wav, url, label: sample.title, seconds: sample.seconds, sampleId: sample.id });
        void runPlain(wav);
        void runBoosted(wav, set.words);
      } catch (err) {
        setPlain(failure(err));
        setBoosted(IDLE);
      }
    },
    [play, runBoosted, runPlain, showResult]
  );

  // a recording or an uploaded file: decode, bring to 16 kHz mono, run
  const runOwnAudio = useCallback(
    async (source: Blob, label: string) => {
      setNotice(null);
      setPreparing(true);
      try {
        const prepared = await toWav16k(source, MAX_AUDIO_SECONDS);
        if (prepared.seconds < 0.3) throw new Error("That clip is too short. Try again.");
        if (ownUrlRef.current) URL.revokeObjectURL(ownUrlRef.current);
        const url = URL.createObjectURL(prepared.wav);
        ownUrlRef.current = url;
        if (audioRef.current) {
          audioRef.current.pause();
          audioRef.current.src = url;
        }
        setClip({ wav: prepared.wav, url, label, seconds: prepared.seconds, sampleId: null });
        if (prepared.trimmed) setNotice(`Only the first ${MAX_AUDIO_SECONDS} seconds are used.`);
        void runPlain(prepared.wav);
        void runBoosted(prepared.wav, words);
        showResult();
      } catch (err) {
        setNotice(err instanceof Error ? err.message : "That audio could not be used.");
      } finally {
        setPreparing(false);
      }
    },
    [runBoosted, runPlain, showResult, words]
  );

  const recorder = useRecorder({
    maxSeconds: MAX_RECORD_SECONDS,
    onRecorded: useCallback((recording: Blob) => void runOwnAudio(recording, "Your recording"), [runOwnAudio]),
    onError: setNotice,
  });

  const startRecording = () => {
    setNotice(null);
    audioRef.current?.pause();
    void recorder.start();
  };

  const changeWords = useCallback(
    (next: string[], fromSet: KeywordSet | null) => {
      setWords(next);
      setSetId(fromSet ? fromSet.id : null);
      if (clip) void runBoosted(clip.wav, next);
    },
    [clip, runBoosted]
  );

  useEffect(
    () => () => {
      if (ownUrlRef.current) URL.revokeObjectURL(ownUrlRef.current);
    },
    []
  );

  // what to mark in the two transcripts
  const { plainSegments, boostedSegments, hits } = useMemo(() => {
    const plainText = plain.result?.text ?? "";
    const boostedText = boosted.result?.text ?? "";
    const heardHits = boosted.phase === "done" ? (boosted.result?.hits ?? []) : [];
    const heardWords = heardHits.map((h) => h.text);
    const inBoosted = keywordSpans(boostedText, heardWords);
    const inPlain =
      plain.phase === "done" && boosted.phase === "done"
        ? correctedSpans(plainText, boostedText, inBoosted)
        : [];
    return {
      plainSegments: segments(plainText, inPlain),
      boostedSegments: attachHits(segments(boostedText, inBoosted), heardWords),
      hits: heardHits,
    };
  }, [plain, boosted]);

  const activeSet = setId ? keywordSet(setId) : null;
  const recording = recorder.status === "recording";
  const busyMic = recorder.status !== "idle" || preparing;

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 lg:gap-5">
      {/* ── samples ── */}
      <section className="order-1 min-w-0 lg:col-start-1 lg:row-start-1">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2.5">
          <h2 className="flex items-center gap-2.5 font-[family-name:var(--font-display)] text-base font-semibold text-ink">
            <span className="glow-badge grid h-6 w-6 place-items-center rounded-md text-[11px] text-white">1</span>
            Tap a sample
          </h2>
          <div
            role="tablist"
            aria-label="Sample language"
            className="inline-flex gap-1 rounded-full border border-hairline bg-white/[0.03] p-1"
          >
            {(Object.keys(LANG_LABEL) as EdgeLang[]).map((code) => (
              <button
                key={code}
                type="button"
                role="tab"
                aria-selected={lang === code}
                onClick={() => setLang(code)}
                className={cn(
                  "rounded-full px-3.5 py-1.5 font-[family-name:var(--font-display)] text-xs font-semibold transition-all",
                  lang === code
                    ? "bg-gradient-to-br from-violet to-violet-light text-white shadow-[0_4px_16px_-4px] shadow-violet"
                    : "text-muted hover:text-ink"
                )}
              >
                {LANG_LABEL[code]}
                <span className="ml-1.5 opacity-70">
                  {EDGE_SAMPLES.filter((s) => s.lang === code).length}
                </span>
              </button>
            ))}
          </div>
        </div>
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          {EDGE_SAMPLES.filter((sample) => sample.lang === lang).map((sample) => (
            <EdgeSampleCard
              key={sample.id}
              sample={sample}
              active={clip?.sampleId === sample.id}
              onSelect={() => void pickSample(sample)}
            />
          ))}
        </div>
      </section>

      {/* ── result ── */}
      <section
        ref={resultRef}
        className="glass order-2 min-w-0 self-start rounded-2xl p-4 sm:p-5 lg:sticky lg:top-6 lg:col-start-2 lg:row-span-3 lg:row-start-1"
      >
        <div className="mb-3.5 flex items-center gap-3">
          <button
            type="button"
            disabled={!clip}
            onClick={() => {
              const audio = audioRef.current;
              if (!audio || !clip) return;
              stopAtRef.current = null;
              if (audio.paused) void audio.play().catch(() => {});
              else audio.pause();
            }}
            aria-label={playing ? "Pause" : "Play the clip"}
            className="grid h-10 w-10 flex-none place-items-center rounded-full bg-gradient-to-br from-violet to-violet-light text-white shadow-[0_4px_16px_-4px] shadow-violet transition-transform active:scale-90 disabled:opacity-40"
          >
            {playing ? <PauseIcon /> : <PlayIcon />}
          </button>
          <div className="min-w-0 flex-1">
            <p className="truncate font-[family-name:var(--font-display)] text-[15px] font-semibold text-ink">
              {clip ? clip.label : "No clip yet"}
            </p>
            <p className="text-[12px] text-muted">
              {clip ? `${clip.seconds.toFixed(1)} s of audio` : "Tap a sample, or record your own voice"}
            </p>
          </div>
        </div>
        <audio
          ref={audioRef}
          preload="none"
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
          onEnded={() => setPlaying(false)}
          onTimeUpdate={(event) => {
            const stopAt = stopAtRef.current;
            if (stopAt !== null && event.currentTarget.currentTime >= stopAt) {
              stopAtRef.current = null;
              event.currentTarget.pause();
            }
          }}
          className="hidden"
        />

        <div className="flex flex-col gap-3">
          <EdgeResultCard
            title="Without a list"
            tone="plain"
            outcome={plain}
            segments={plainSegments}
            idleText="The plain transcript appears here."
          />
          <EdgeResultCard
            title="With the list"
            tone="boosted"
            outcome={boosted}
            segments={boostedSegments}
            onTapHit={(index) => {
              const hit = hits[index];
              if (hit) playSpan(hit.start_s, hit.end_s);
            }}
            idleText={
              words.length === 0
                ? "The list is empty: pick a set or add a word."
                : "The transcript steered by the list appears here."
            }
          >
            {boosted.phase === "done" && (
              <p className="mt-3 border-t border-hairline pt-2.5 text-[12px] leading-relaxed text-muted">
                {hits.length > 0 ? (
                  <>
                    Heard {hits.length} of the {words.length} listed {words.length === 1 ? "word" : "words"}:{" "}
                    {hits.map((hit, i) => (
                      <button
                        key={`${hit.text}-${i}`}
                        type="button"
                        onClick={() => playSpan(hit.start_s, hit.end_s)}
                        className="mr-2 inline-flex items-baseline gap-1 font-[family-name:var(--font-thai)] text-pink underline decoration-pink/40 underline-offset-2 hover:decoration-pink"
                      >
                        {hit.text}
                        <span className="font-[family-name:var(--font-display)] text-[10.5px] tabular-nums text-muted no-underline">
                          {hit.start_s.toFixed(1)} s
                        </span>
                      </button>
                    ))}
                  </>
                ) : (
                  `None of the ${words.length} listed words was heard in this clip, so the transcript is left as it is.`
                )}
              </p>
            )}
          </EdgeResultCard>
        </div>

        <div className="mt-3.5 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11.5px] text-muted">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-3 w-3 rounded bg-pink/25 ring-1 ring-pink" />
            written as listed (tap to hear it)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="text-bad underline decoration-bad/60 decoration-wavy underline-offset-2">abc</span>
            what the list corrected
          </span>
        </div>
      </section>

      {/* ── keyword list ── */}
      <section className="order-3 min-w-0 lg:col-start-1 lg:row-start-2">
        <EdgeKeywordPanel
          activeSet={activeSet}
          words={words}
          onPickSet={(set) => changeWords(set.words, set)}
          onChangeWords={(next) => changeWords(next, null)}
        />
      </section>

      {/* ── own voice ── */}
      <section className="order-4 min-w-0 lg:col-start-1 lg:row-start-3">
        <div className="glass rounded-2xl p-4 sm:p-5">
          <h2 className="flex items-center gap-2.5 font-[family-name:var(--font-display)] text-base font-semibold text-ink">
            <span className="glow-badge grid h-6 w-6 place-items-center rounded-md text-[11px] text-white">2</span>
            Or use your own voice
          </h2>
          <p className="mt-1.5 text-[12.5px] leading-relaxed text-muted">
            Say something in Thai or English, up to {MAX_RECORD_SECONDS} seconds: for example the
            sentence under the keyword list. The audio is sent to the demo server to be transcribed.
          </p>

          <div className="mt-4 flex flex-wrap gap-2">
            {recording ? (
              <button
                type="button"
                onClick={recorder.stop}
                className="inline-flex min-h-12 items-center gap-2.5 rounded-xl bg-bad/90 px-5 py-2.5 text-sm font-semibold text-white transition-transform active:scale-95"
              >
                <StopIcon />
                Stop
                <span className="font-[family-name:var(--font-display)] tabular-nums opacity-90">
                  {recorder.elapsed.toFixed(0)} / {MAX_RECORD_SECONDS} s
                </span>
              </button>
            ) : (
              <button
                type="button"
                disabled={busyMic}
                onClick={startRecording}
                className="inline-flex min-h-12 items-center gap-2.5 rounded-xl bg-gradient-to-br from-violet to-violet-light px-5 py-2.5 text-sm font-semibold text-white transition-transform active:scale-95 disabled:opacity-50"
              >
                <span aria-hidden className="h-2.5 w-2.5 rounded-full bg-white" />
                {recorder.status === "starting" ? "Starting…" : preparing ? "Preparing…" : "Record"}
              </button>
            )}
            <button
              type="button"
              disabled={busyMic}
              onClick={() => fileRef.current?.click()}
              className="inline-flex min-h-12 items-center gap-2 rounded-xl border border-hairline bg-white/[0.04] px-5 py-2.5 text-sm font-semibold text-ink transition-colors hover:bg-white/[0.08] disabled:opacity-45"
            >
              <span aria-hidden>↑</span>
              Upload audio
            </button>
            <input
              ref={fileRef}
              type="file"
              accept="audio/*,video/mp4,.wav,.mp3,.m4a,.ogg,.webm,.flac"
              className="hidden"
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = "";
                if (file) void runOwnAudio(file, file.name);
              }}
            />
          </div>

          {recording && (
            <div className="mt-3 h-1 overflow-hidden rounded-full bg-white/10" aria-hidden>
              <div
                className="h-full rounded-full bg-gradient-to-r from-violet-light to-peach"
                style={{ width: `${Math.min(100, (recorder.elapsed / MAX_RECORD_SECONDS) * 100)}%` }}
              />
            </div>
          )}

          {notice && (
            <p
              role="status"
              className={cn(
                "mt-3.5 rounded-xl border px-3.5 py-2.5 text-[13px] leading-relaxed",
                "border-bad/30 bg-bad/10 text-bad"
              )}
            >
              {notice}
            </p>
          )}
        </div>
      </section>
    </div>
  );
}

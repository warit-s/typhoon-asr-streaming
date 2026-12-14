"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLenis } from "lenis/react";
import { MicIcon, PauseIcon, PlayIcon, StopIcon } from "@/components/atoms/TransportIcons";
import { EdgeKeywordPanel } from "@/components/molecules/EdgeKeywordPanel";
import { EdgeLiveCard } from "@/components/molecules/EdgeLiveCard";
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
import { streamClip, wavPcm16k, type ClipStreamText } from "@/lib/edge/stream";
import { useLiveTranscript } from "@/lib/edge/useLiveTranscript";
import { useRecorder } from "@/lib/edge/useRecorder";
import { useCompact } from "@/lib/useCompact";

const MAX_RECORD_SECONDS = 15;
/** a live session stops by itself after this long */
const MAX_LIVE_SECONDS = 300;
const IDLE: Outcome = { phase: "idle" };

interface Clip {
  wav: Blob;
  /** what the audio element plays */
  url: string;
  label: string;
  seconds: number;
  sampleId: string | null;
}

function clock(seconds: number) {
  return `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;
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
 * list, and the two transcripts are shown one above the other. In live mode
 * the result panel shows one running transcript of the microphone instead.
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
  /** what the result panel shows: the two transcripts of a clip, or the live one */
  const [mode, setMode] = useState<"clip" | "live">("clip");
  const [liveNotice, setLiveNotice] = useState<string | null>(null);
  // A tapped sample is also streamed while it plays, once without and once with
  // the list: what those two sessions have written so far (null = not streaming).
  const [plainStream, setPlainStream] = useState<ClipStreamText | null>(null);
  const [boostedStream, setBoostedStream] = useState<ClipStreamText | null>(null);

  const audioRef = useRef<HTMLAudioElement>(null);
  const stopAtRef = useRef<number | null>(null);
  const resultRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const ownUrlRef = useRef<string | null>(null);
  const meterRef = useRef<HTMLSpanElement>(null);
  const stopStreamsRef = useRef<Array<() => void>>([]);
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

  // End the two sample sessions; the cards then show the whole-clip transcripts.
  const stopSampleStreams = useCallback(() => {
    stopStreamsRef.current.forEach((stop) => stop());
    stopStreamsRef.current = [];
    setPlainStream(null);
    setBoostedStream(null);
  }, []);

  // Play-along view of a sample: the clip goes through the engine's live mode
  // at the pace of its playback, so the two transcripts grow while it is heard.
  // When a session is over its card shows the whole-clip transcript, as before.
  const streamSample = useCallback(async (wav: Blob, list: string[], url: string) => {
    const pcm = await wavPcm16k(wav).catch(() => null);
    if (!pcm || typeof WebSocket === "undefined") return;
    const startedAt = performance.now();
    const played = () => {
      const audio = audioRef.current;
      const sinceStart = (performance.now() - startedAt) / 1000;
      // follow the playback while it runs; a clip that is paused, over or not
      // playing at all (blocked sound) goes by the clock instead
      return audio && !audio.paused && !audio.ended && audio.src.endsWith(url)
        ? audio.currentTime
        : sinceStart;
    };
    const empty: ClipStreamText = { closed: "", open: "", hits: [] };
    const sessions: Array<() => void> = [];
    setPlainStream(empty);
    sessions.push(streamClip(pcm, [], played, setPlainStream, () => setPlainStream(null)));
    if (list.length > 0) {
      setBoostedStream(empty);
      sessions.push(streamClip(pcm, list, played, setBoostedStream, () => setBoostedStream(null)));
    }
    stopStreamsRef.current = sessions;
  }, []);

  // On a phone the result panel is brought to the top of the screen. On a wide
  // screen it sits beside the samples and is left where it is, unless the
  // caller wants all of it in view (`whole`: a live transcript grows downwards).
  const showResult = useCallback(
    (whole = false) => {
      const panel = resultRef.current;
      if (!panel) return;
      const fromTop = panel.getBoundingClientRect().top;
      if (!compact && !(whole && fromTop > 96)) return;
      const top = Math.max(0, fromTop + window.scrollY - (compact ? 12 : 24));
      if (lenis) lenis.scrollTo(top, { duration: 0.6 });
      else window.scrollTo({ top });
    },
    [compact, lenis]
  );

  const live = useLiveTranscript({
    maxSeconds: MAX_LIVE_SECONDS,
    onNotice: setLiveNotice,
    // drawn straight into the meter: no render per audio chunk
    onLevel: useCallback((peak: number) => {
      const meter = meterRef.current;
      if (meter) meter.style.transform = `scaleX(${Math.min(1, Math.sqrt(peak) * 1.15).toFixed(3)})`;
    }, []),
  });
  const { start: startLive, stop: stopLive, setKeywords: setLiveKeywords } = live;
  const liveOn = live.status !== "idle";

  const goLive = useCallback(() => {
    setNotice(null);
    stopSampleStreams();
    audioRef.current?.pause();
    setMode("live");
    showResult(true);
    void startLive(words); // inside the tap, so a phone lets the audio start
  }, [showResult, startLive, stopSampleStreams, words]);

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
      stopLive();
      stopSampleStreams();
      setMode("clip");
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
        void streamSample(wav, set.words, url);
      } catch (err) {
        setPlain(failure(err));
        setBoosted(IDLE);
      }
    },
    [play, runBoosted, runPlain, showResult, stopLive, stopSampleStreams, streamSample]
  );

  // a recording or an uploaded file: decode, bring to 16 kHz mono, run
  const runOwnAudio = useCallback(
    async (source: Blob, label: string) => {
      setNotice(null);
      stopSampleStreams();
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
        setMode("clip");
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
    [runBoosted, runPlain, showResult, stopSampleStreams, words]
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
      stopSampleStreams(); // they were given the list as it was
      if (clip) void runBoosted(clip.wav, next);
      setLiveKeywords(next); // a live session goes on with the new list
    },
    [clip, runBoosted, setLiveKeywords, stopSampleStreams]
  );

  useEffect(
    () => () => {
      if (ownUrlRef.current) URL.revokeObjectURL(ownUrlRef.current);
      stopStreamsRef.current.forEach((stop) => stop());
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

  // the two play-along transcripts, the listed words that were heard marked
  const liveParts = (stream: ClipStreamText | null) => {
    if (!stream) return null;
    const heard = stream.hits.map((hit) => hit.text);
    return {
      closed: segments(stream.closed, keywordSpans(stream.closed, heard)),
      open: segments(stream.open, keywordSpans(stream.open, heard)),
    };
  };
  const plainLive = liveParts(plainStream);
  const boostedLive = liveParts(boostedStream);

  const activeSet = setId ? keywordSet(setId) : null;
  const recording = recorder.status === "recording";
  const busyMic = recorder.status !== "idle" || preparing || liveOn;

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 lg:gap-5">
      {/* ── samples ── */}
      <section className="order-1 min-w-0 lg:col-start-1 lg:row-start-1">
        {/* on a phone the result panel is a scroll away: offer live right here
            (it stays while live, as the stop button, so nothing below it jumps) */}
        <button
          type="button"
          disabled={recorder.status !== "idle" || preparing || live.status === "finishing"}
          onClick={liveOn ? stopLive : goLive}
          className="glass glass-hover mb-4 flex w-full items-center gap-3 rounded-2xl px-4 py-3 text-left active:scale-[0.99] disabled:opacity-50 lg:hidden"
        >
          <span
            className={cn(
              "grid h-9 w-9 flex-none place-items-center rounded-full text-white",
              liveOn
                ? "bg-bad shadow-[0_0_0_4px] shadow-bad/20"
                : "bg-gradient-to-br from-violet to-violet-light shadow-[0_4px_16px_-4px] shadow-violet"
            )}
          >
            {liveOn ? <StopIcon /> : <MicIcon size={15} />}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block font-[family-name:var(--font-display)] text-[15px] font-semibold text-ink">
              {liveOn ? "Live is on" : "Go live"}
            </span>
            <span className="block text-[12px] text-muted">
              {liveOn ? "Tap to stop" : "Talk, and watch it write as you speak"}
            </span>
          </span>
          <span aria-hidden className="text-violet-light">
            {liveOn ? "" : "→"}
          </span>
        </button>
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
        {mode === "live" ? (
          <div className="mb-3.5 flex items-center gap-3">
            <button
              type="button"
              disabled={live.status === "finishing"}
              onClick={liveOn ? stopLive : goLive}
              aria-label={liveOn ? "Stop live transcription" : "Start live transcription"}
              className={cn(
                "grid h-10 w-10 flex-none place-items-center rounded-full text-white transition-transform active:scale-90 disabled:opacity-50",
                liveOn
                  ? "bg-bad shadow-[0_0_0_5px] shadow-bad/20"
                  : "bg-gradient-to-br from-violet to-violet-light shadow-[0_4px_16px_-4px] shadow-violet"
              )}
            >
              {liveOn ? <StopIcon /> : <MicIcon />}
            </button>
            <div className="min-w-0 flex-1">
              <p className="truncate font-[family-name:var(--font-display)] text-[15px] font-semibold text-ink">
                Live transcript
              </p>
              <p className="text-[12px] tabular-nums text-muted">
                {live.status === "starting" && "Allow the microphone…"}
                {live.status === "listening" &&
                  `Listening · ${clock(live.elapsed)} of ${clock(MAX_LIVE_SECONDS)}`}
                {live.status === "finishing" && "Finishing the last sentence…"}
                {live.status === "idle" && "Stopped · tap the mic to go on"}
              </p>
            </div>
            <span
              aria-hidden
              className={cn(
                "h-1.5 w-16 flex-none overflow-hidden rounded-full bg-white/10 transition-opacity sm:w-24",
                live.status === "listening" ? "opacity-100" : "opacity-0"
              )}
            >
              {/* (no scale utility here: it sets the `scale` property, which would multiply the
                  transform the level callback writes and keep the bar at zero) */}
              <span
                ref={meterRef}
                style={{ transform: "scaleX(0)" }}
                className="block h-full w-full origin-left rounded-full bg-gradient-to-r from-violet-light to-peach transition-transform duration-100"
              />
            </span>
          </div>
        ) : (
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
                {clip ? `${clip.seconds.toFixed(1)} s of audio` : "Tap a sample, or go live with your voice"}
              </p>
            </div>
            <button
              type="button"
              disabled={recorder.status !== "idle" || preparing}
              onClick={goLive}
              className="inline-flex min-h-10 flex-none items-center gap-2 rounded-full border border-violet-light/45 bg-violet/15 px-4 py-2 text-[13px] font-semibold text-ink transition-colors hover:bg-violet/30 active:scale-95 disabled:opacity-45"
            >
              <MicIcon size={14} />
              Live
            </button>
          </div>
        )}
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

        {mode === "live" ? (
          <>
            <EdgeLiveCard
              status={live.status}
              lines={live.lines}
              stats={live.stats}
              listed={words.length}
              notice={liveNotice}
            />
            <div className="mt-3.5 flex flex-col gap-1.5 text-[11.5px] leading-relaxed text-muted">
              <span className="inline-flex flex-wrap items-center gap-x-4 gap-y-1.5">
                <span className="inline-flex items-center gap-1.5">
                  <span className="font-semibold text-violet-light">abc</span>
                  still being rewritten
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-3 w-3 rounded bg-pink/25 ring-1 ring-pink" />
                  written as listed
                </span>
              </span>
              <span className="text-faint">
                About twice a second the model reads the whole sentence so far again, so earlier
                words can still change. A pause makes the sentence final. Tap another keyword set
                while you talk: it applies from the next sentence.
              </span>
            </div>
          </>
        ) : (
          <>
            <div className="flex flex-col gap-3">
              <EdgeResultCard
                title="Without a list"
                tone="plain"
                outcome={plain}
                segments={plainSegments}
                live={plainLive}
                idleText="The plain transcript appears here."
              />
              <EdgeResultCard
                title="With the list"
                tone="boosted"
                outcome={boosted}
                segments={boostedSegments}
                live={boostedLive}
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
                {boosted.phase === "done" && !boostedLive && (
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
          </>
        )}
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
            <span className="text-ink">Live</span> transcribes while you talk, in Thai or English,
            and keeps correcting itself as it hears more. <span className="text-ink">Record</span>{" "}
            (up to {MAX_RECORD_SECONDS} seconds) or upload a clip to compare it with and without
            the list. The audio is sent to the demo server to be transcribed.
          </p>

          <div className="mt-4 flex flex-wrap gap-2">
            {liveOn ? (
              <button
                type="button"
                disabled={live.status === "finishing"}
                onClick={stopLive}
                className="inline-flex min-h-12 items-center gap-2.5 rounded-xl bg-bad/90 px-5 py-2.5 text-sm font-semibold text-white transition-transform active:scale-95 disabled:opacity-60"
              >
                <StopIcon />
                Stop live
                <span className="font-[family-name:var(--font-display)] tabular-nums opacity-90">
                  {clock(live.elapsed)}
                </span>
              </button>
            ) : (
              <button
                type="button"
                disabled={recorder.status !== "idle" || preparing}
                onClick={goLive}
                className="inline-flex min-h-12 items-center gap-2.5 rounded-xl bg-gradient-to-br from-violet to-violet-light px-5 py-2.5 text-sm font-semibold text-white shadow-[0_6px_20px_-8px] shadow-violet transition-transform active:scale-95 disabled:opacity-50"
              >
                <MicIcon size={15} />
                Live
              </button>
            )}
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
                className="inline-flex min-h-12 items-center gap-2.5 rounded-xl border border-hairline bg-white/[0.04] px-5 py-2.5 text-sm font-semibold text-ink transition-colors hover:bg-white/[0.08] active:scale-95 disabled:opacity-45"
              >
                <span aria-hidden className="h-2.5 w-2.5 rounded-full bg-bad" />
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

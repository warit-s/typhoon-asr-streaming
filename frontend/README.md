# Typhoon ASR Streaming — Frontend

Interactive demo UI for the SLT 2026 paper *Typhoon ASR Streaming: Steerable Low-Latency
Thai Speech Recognition with Real-Time Shallow Fusion* (Typhoon / SCB DataX).
Built with **Next.js 16 (App Router) · React 19 · TypeScript · Tailwind CSS v4**.

> **Real samples, optional live backend.** The five voice samples are real: audio,
> waveforms, transcripts and every "wrong" spelling come from the paper's handoff set
> (actual `typhoon-asr-streaming-nemotron-0.6b` output at 1040 ms, baseline vs phrase
> boosting; see `src/lib/data.ts`). Decoding in the comparison sections is still
> simulated — tokens are revealed on a timer and the per-latency metric figures are
> the paper's numbers. The **Live** section is the exception: it streams a real
> microphone to the Python Realtime ASR server at `NEXT_PUBLIC_ASR_WS_URL`.

## Run

```bash
npm run dev     # dev server → http://localhost:3000
npm run build   # static export → out/ (preview with any static file server)
```

To enable the **Live** section, run the ASR WebSocket server from the repo root:

```bash
uvicorn server.realtime_asr_server:app --host 0.0.0.0 --port 8000
```

The browser client speaks OpenAI Realtime-style JSON events:
`session.update`, `input_audio_buffer.append`, `input_audio_buffer.commit`, and
`conversation.item.input_audio_transcription.*`.

For LiveKit, use `server.livekit_typhoon_stt.TyphoonSTT` as the STT model in a
LiveKit `AgentSession`. LiveKit frontends should send microphone audio as WebRTC
media tracks and receive captions from the standard `lk.transcription` text
stream topic.

## Side demo: `/edge`

A page of its own for the 33M Thai + English model (`src/app/edge`, `src/lib/edge`, the `Edge*`
components), reached from a link in the footer so it stays out of the main story. Tap a sample,
record or upload: the clip is transcribed twice, without and with the keyword list, by one
`POST /v1/transcribe` each (16 kHz mono WAV made in the browser) to the engine at
`NEXT_PUBLIC_EDGE_API_URL`. Sample clips and their licences: `public/audio/edge/README.md`.

## Deploy — GitHub Pages

Pushes to `main` that touch `frontend/` trigger `.github/workflows/deploy.yml`
(adapted from [nextjs/deploy-github-pages](https://github.com/nextjs/deploy-github-pages)):
it builds the static export with `PAGES_BASE_PATH=/<repo-name>` and publishes `out/`
(requires repo **Settings → Pages → Source: GitHub Actions**). Next.js does *not*
apply `basePath` to `next/image` src or runtime URLs, so every `public/` asset
reference must go through `withBasePath()` from `src/lib/asset.ts`. Note that the
public site has no ASR server, so the Live section stays idle there unless
`NEXT_PUBLIC_ASR_WS_URL` points at a reachable `wss://` endpoint at build time
(a locally run server on `ws://localhost:8000` also works, since browsers exempt
localhost from mixed-content blocking).

## Design language

Dark theme inspired by [opentyphoon.ai](https://opentyphoon.ai): deep violet/void base,
glassmorphism (`.glass`), gradient accents, an animated aurora background, and motion
throughout (token reveal, equalizer, pulsing status, drifting blobs). Tokens are defined
as CSS variables in `src/app/globals.css` (`@theme` block).

## Structure — Atomic Design

```
src/
├─ app/                      # Next.js routes + global theme
│  ├─ layout.tsx             # fonts (Space Grotesk / Inter / IBM Plex Sans Thai)
│  ├─ page.tsx               # renders <DemoTemplate/>
│  └─ globals.css            # palette, surfaces, keyframes
├─ lib/                      # data + logic (the future "API" seam)
│  ├─ types.ts               # Sample / Model / RefToken types
│  ├─ data.ts                # real handoff samples, models, latency constants
│  ├─ waveform-bars.ts       # generated RMS envelopes of the real clips
│  ├─ tokens.ts              # per-model token rendering + garble logic
│  ├─ metrics.ts             # CER / recall / RTF computation
│  ├─ useStreamingDemo.ts    # state machine + timed token-reveal hook
│  ├─ useRealtimeAsr.ts      # microphone PCM capture + Realtime WebSocket client
│  └─ cn.ts
└─ components/
   ├─ atoms/                 # SectionLabel, Badge, StatusDot, Waveform, Toggle,
   │                         # Chip, Token, Cursor, MetricStat, SegButton, AuroraBackground
   ├─ molecules/             # SectionHeader, SampleCard, FusionToggle, LatencySelector,
   │                         # TermInput, MetricsRow, ModelCardHeader, Transcript, Legend
   ├─ organisms/             # Hero, SampleGrid, ControlBar, LiveAsrPanel, ModelGrid, Footer
   └─ templates/             # DemoTemplate (owns state, lays out the 4 explained sections)
```

## Features

1. **Voice sample** — pick one of five real Thai clips (TVSpeech / GigaSpeech2-th);
   the same audio feeds every model.
2. **Steering controls** — chunk latency (3200/1040/480/80 ms), shallow-fusion toggle,
   and custom boost terms. Latency re-streams; fusion/terms update in place.
3. **Live ASR** — microphone audio streams as 24 kHz PCM over a WebSocket to the Python
   server. The server emits OpenAI Realtime-style transcript delta/completed events.
4. **Model comparison** — three decoders stream side by side. The full-context baseline
   collapses at low latency; cache-aware models hold. Token highlights show fusion
   keywords, custom terms, and mis-transcriptions; metric strips report CER / recall /
   RTF / first-token latency.

Each section carries an on-page explainer (purpose · how it works · example).

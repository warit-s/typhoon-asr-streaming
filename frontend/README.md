# Typhoon ASR Streaming — Frontend

Interactive demo UI for the SLT 2026 paper *Typhoon ASR Streaming: Steerable Low-Latency
Thai Speech Recognition with Real-Time Shallow Fusion* (Typhoon / SCB DataX).
Built with **Next.js 16 (App Router) · React 19 · TypeScript · Tailwind CSS v4**.

> ⚠️ **No live ASR backend.** The five voice samples are real: audio, waveforms,
> transcripts and every "wrong" spelling come from the paper's handoff set
> (`ieee-slt-2026/handoff_demo_samples` — actual `typhoon-asr-streaming-nemotron-0.6b`
> output at 1040 ms, baseline vs phrase boosting; see `src/lib/data.ts`). Decoding is
> still simulated: tokens are revealed on a timer and the per-latency metric figures are
> the paper's numbers. All API-shaped logic lives in `src/lib` so it can later be swapped
> for a live backend.

## Run

```bash
npm run dev     # dev server → http://localhost:3000
npm run build   # static export → out/ (preview with any static file server)
```

## Deploy — GitHub Pages

Pushes to `main` that touch `frontend/` trigger `.github/workflows/deploy.yml`
(adapted from [nextjs/deploy-github-pages](https://github.com/nextjs/deploy-github-pages)):
it builds the static export with `PAGES_BASE_PATH=/<repo-name>` and publishes `out/`
(requires repo **Settings → Pages → Source: GitHub Actions**). Next.js does *not*
apply `basePath` to `next/image` src or runtime URLs, so every `public/` asset
reference must go through `withBasePath()` from `src/lib/asset.ts`.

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
│  └─ cn.ts
└─ components/
   ├─ atoms/                 # SectionLabel, Badge, StatusDot, Waveform, Toggle,
   │                         # Chip, Token, Cursor, MetricStat, SegButton, AuroraBackground
   ├─ molecules/             # SectionHeader, SampleCard, FusionToggle, LatencySelector,
   │                         # TermInput, MetricsRow, ModelCardHeader, Transcript, Legend
   ├─ organisms/             # Hero, SampleGrid, ControlBar, ModelCard, ModelGrid, Footer
   └─ templates/             # DemoTemplate (owns state, lays out the 3 explained sections)
```

## Features (ported from `demo/demo.html`)

1. **Voice sample** — pick one of three Thai clips; the same audio feeds every model.
2. **Steering controls** — chunk latency (3200/1040/480/80 ms), shallow-fusion toggle,
   and custom boost terms. Latency re-streams; fusion/terms update in place.
3. **Model comparison** — three decoders stream side by side. The full-context baseline
   collapses at low latency; cache-aware models hold. Token highlights show fusion
   keywords, custom terms, and mis-transcriptions; metric strips report CER / recall /
   RTF / first-token latency.

Each section carries an on-page explainer (purpose · how it works · example).

# Steerable Streaming Thai ASR — Frontend

Interactive demo UI for the *Steerable Streaming Thai ASR* system (IEEE SLT 2026 · Typhoon / SCB DataX).
Built with **Next.js 16 (App Router) · React 19 · TypeScript · Tailwind CSS v4**.

> ⚠️ **Everything is mocked.** There is no real audio or ASR backend. Transcripts and
> metrics are illustrative values from the paper, "streamed" on a timer. All API-shaped
> logic lives in `src/lib` so it can later be swapped for a live backend.

## Run

```bash
npm run dev     # dev server → http://localhost:3000
npm run build   # production build
```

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
│  ├─ data.ts                # mock samples, models, latency constants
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

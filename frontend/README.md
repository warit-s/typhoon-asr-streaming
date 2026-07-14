# Typhoon ASR Streaming — Frontend

Interactive demo UI for the SLT 2026 paper *Typhoon ASR Streaming: Steerable Low-Latency
Thai Speech Recognition with Real-Time Shallow Fusion* (Typhoon / SCB DataX).
Built with **Next.js 16 (App Router) · React 19 · TypeScript · Tailwind CSS v4**.

> **Live backend, real samples.** The five voice samples are real (audio, waveforms,
> known-correct transcripts; see `src/lib/data.ts`), and both the **Compare** and
> **Live** sections send them to a real `typhoon-asr-server` backend — no simulation.
> Compare POSTs each sample to `/v1/transcribe`; Live streams the microphone over `/ws`.
> Pick one model or run all three at once from the same selector in both sections.

## Run

```bash
npm run dev     # dev server → http://localhost:3000
npm run build   # static export → out/ (preview with any static file server)
```

This is a static export (`output: "export"` in `next.config.ts`) — there is no Next.js
server at runtime, so every backend call happens directly from the browser.

### Backend

Both the Compare and Live sections need a running
[`typhoon-asr-server`](../../typhoon-asr-server) — 3 processes, one model per port (see
its README §2/§3 for local or Docker Compose setup):

| Model | Default port |
|---|---|
| `typhoon-asr-streaming-115m` | 8001 |
| `typhoon-asr-streaming-nemotron-0.6b` | 8002 |
| Typhoon ASR Real-time (legacy, full-context) | 8003 |

Copy `.env.example` to `.env.local` and point the three `NEXT_PUBLIC_ASR_*_URL` vars at
wherever those processes run (defaults assume all 3 on `localhost`), and set
`NEXT_PUBLIC_ASR_API_KEY` to match the backend's `WS_API_KEY`. Env vars are inlined into
the client bundle at build time (static export, no server-side env resolution) — the API
key is visible in the shipped JS, same as the backend's own shared-secret gate.

The backend needs `CORS_ALLOW_ORIGINS` set to (or including) this app's origin so the
browser is allowed to call it cross-origin; see its README/`.env.example`. WebSocket auth
travels as a `?token=` query param (browsers can't set custom headers on a WS handshake),
REST auth as a normal `Authorization: Bearer` header — see `src/lib/backend.ts`.

Note the full-context legacy model has no latency/fusion steering at all (its VAD
pseudo-streaming engine doesn't support either) — the Model/Steer controls only change
its output by changing which sample or mic audio you send it.

## Deploy — GitHub Pages

Pushes to `main` that touch `frontend/` trigger `.github/workflows/deploy.yml`
(adapted from [nextjs/deploy-github-pages](https://github.com/nextjs/deploy-github-pages)):
it builds the static export with `PAGES_BASE_PATH=/<repo-name>` and publishes `out/`
(requires repo **Settings → Pages → Source: GitHub Actions**). Next.js does *not*
apply `basePath` to `next/image` src or runtime URLs, so every `public/` asset
reference must go through `withBasePath()` from `src/lib/asset.ts`. The public site has
no backend reachable by default, so both Compare and Live stay idle there unless the
`NEXT_PUBLIC_ASR_*_URL` vars point at a reachable `https`/`wss` backend at build time
(a locally run backend on `http(s)://localhost:*` also works, since browsers exempt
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
├─ lib/                      # data + logic (the "API" seam)
│  ├─ types.ts               # Sample / Model / RefToken / SelectedModel types
│  ├─ data.ts                # real handoff samples, models, latency constants
│  ├─ backend.ts             # per-model REST/WS endpoints, auth (typhoon-asr-server)
│  ├─ waveform-bars.ts       # generated RMS envelopes of the real clips
│  ├─ tokens.ts              # keyword/boost-term highlighting on a real hypothesis
│  ├─ metrics.ts             # live CER / recall / RTF computation
│  ├─ useFileTranscription.ts # POST /v1/transcribe per active model (Compare)
│  ├─ useStreamingDemo.ts    # Compare section's control state, composes the above
│  ├─ useRealtimeAsr.ts      # mic capture + multi-session /ws client (Live)
│  └─ cn.ts
└─ components/
   ├─ atoms/                 # SectionLabel, Badge, StatusDot, Waveform, Toggle,
   │                         # Chip, Token, Cursor, MetricStat, SegButton, AuroraBackground
   ├─ molecules/             # SectionHeader, SampleCard, FusionToggle, LatencySelector,
   │                         # ModelSelector, TermInput, MetricsRow, ModelCardHeader,
   │                         # Transcript, LiveTranscriptCard, Legend
   ├─ organisms/             # Hero, SampleGrid, ControlBar, LiveAsrPanel, ModelGrid, Footer
   └─ templates/             # DemoTemplate (owns state, lays out the 4 explained sections)
```

## Features

1. **Voice sample** — pick one of five real Thai clips (TVSpeech / GigaSpeech2-th);
   the same audio feeds every selected model.
2. **Steering controls** — model (one, or all three), chunk latency (1040/480/80 ms),
   shallow-fusion toggle, and custom boost terms. Every change re-runs the real backend
   call for whichever model(s) it actually affects.
3. **Live ASR** — microphone audio streams as 16 kHz PCM16 over one real WebSocket
   session per selected model (`typhoon-asr-server`'s own protocol, not OpenAI's
   Realtime API). Partial hypotheses update live as they arrive.
4. **Model comparison** — the selected model(s) transcribe the sample side by side.
   Highlights mark boost terms the model actually recovered; metric strips report CER
   against the clip's known transcript, boost-term recall, and measured RTF/first-token
   latency — all computed from the real response, not paper figures.

Each section carries an on-page explainer (purpose · how it works · example).

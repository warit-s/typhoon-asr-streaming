# Steerable Streaming Thai ASR — Frontend

Interactive demo UI for the *Steerable Streaming Thai ASR* system (IEEE SLT 2026 · Typhoon / SCB DataX).
Built with **Next.js 16 (App Router) · React 19 · TypeScript · Tailwind CSS v4**.

The narrative comparison sections still use paper-backed mock streams, while the **Live**
section can connect to the Python Realtime ASR server at `NEXT_PUBLIC_ASR_WS_URL`.

## Run

```bash
npm run dev     # dev server → http://localhost:3000
npm run build   # production build
```

Run the ASR WebSocket server from the repo root:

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
│  ├─ useRealtimeAsr.ts      # microphone PCM capture + Realtime WebSocket client
│  └─ cn.ts
└─ components/
   ├─ atoms/                 # SectionLabel, Badge, StatusDot, Waveform, Toggle,
   │                         # Chip, Token, Cursor, MetricStat, SegButton, AuroraBackground
   ├─ molecules/             # SectionHeader, SampleCard, FusionToggle, LatencySelector,
   │                         # TermInput, MetricsRow, ModelCardHeader, Transcript, Legend
   ├─ organisms/             # Hero, SampleGrid, ControlBar, LiveAsrPanel, ModelGrid, Footer
   └─ templates/             # DemoTemplate (owns state, lays out the 3 explained sections)
```

## Features (ported from `demo/demo.html`)

1. **Voice sample** — pick one of three Thai clips; the same audio feeds every model.
2. **Steering controls** — chunk latency (3200/1040/480/80 ms), shallow-fusion toggle,
   and custom boost terms. Latency re-streams; fusion/terms update in place.
3. **Live ASR** — microphone audio streams as 24 kHz PCM over a WebSocket to the Python
   server. The server emits OpenAI Realtime-style transcript delta/completed events.
4. **Model comparison** — three decoders stream side by side. The full-context baseline
   collapses at low latency; cache-aware models hold. Token highlights show fusion
   keywords, custom terms, and mis-transcriptions; metric strips report CER / recall /
   RTF / first-token latency.

Each section carries an on-page explainer (purpose · how it works · example).

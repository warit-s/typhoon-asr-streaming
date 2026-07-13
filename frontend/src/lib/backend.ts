/**
 * Wiring to the real typhoon-asr-server backend (a sibling repo, not vendored here):
 * one process per model on its own port, REST /v1/transcribe + WS /ws, shared-secret
 * Bearer auth. See that repo's README.md SS5 for the exact request/response shapes.
 *
 * Base URLs must be literal `process.env.NEXT_PUBLIC_*` reads (not a dynamic key lookup)
 * so Next.js can inline them at build time — this is a static export (next.config.ts
 * `output: "export"`), there is no server to resolve env vars at request time.
 */
export type EngineKind = "cache_aware" | "legacy_vad";

export interface BackendModel {
  /** matches Model.id in lib/data.ts */
  id: string;
  engine: EngineKind;
  /** SERVED_MODEL_KEY on that port; undefined for the legacy engine (no model_key concept) */
  modelKey?: string;
  restUrl: string;
  wsUrl: string;
  /** cache_aware only: boost_phrases/boost_alpha + ngram_alpha */
  supportsFusion: boolean;
  /** cache_aware only: latency_ms is honored; legacy always runs its own fixed VAD pacing */
  supportsLatency: boolean;
}

const STREAM115_BASE = process.env.NEXT_PUBLIC_ASR_115M_URL || "http://localhost:8001";
const NEMOTRON_BASE = process.env.NEXT_PUBLIC_ASR_06B_URL || "http://localhost:8002";
const LEGACY_BASE = process.env.NEXT_PUBLIC_ASR_LEGACY_URL || "http://localhost:8003";

/** Shared secret sent as `Authorization: Bearer <key>` (REST) or `?token=<key>` (WS —
 * browsers cannot set custom headers on a WebSocket handshake). This ends up in the
 * client JS bundle: fine for a demo box gated by a soft shared secret, not a real secret. */
export const ASR_API_KEY = process.env.NEXT_PUBLIC_ASR_API_KEY || "";

function toWsUrl(httpBase: string): string {
  return httpBase.replace(/^http/, "ws").replace(/\/$/, "");
}

function endpoints(httpBase: string) {
  const base = httpBase.replace(/\/$/, "");
  return { restUrl: `${base}/v1/transcribe`, wsUrl: `${toWsUrl(base)}/ws` };
}

export const BACKEND_MODELS: Record<string, BackendModel> = {
  fullctx: {
    id: "fullctx",
    engine: "legacy_vad",
    ...endpoints(LEGACY_BASE),
    supportsFusion: false,
    supportsLatency: false,
  },
  stream115: {
    id: "stream115",
    engine: "cache_aware",
    modelKey: "typhoon-asr-streaming-115m",
    ...endpoints(STREAM115_BASE),
    supportsFusion: true,
    supportsLatency: true,
  },
  nemotron: {
    id: "nemotron",
    engine: "cache_aware",
    modelKey: "typhoon-asr-streaming-nemotron-0.6b (best)",
    ...endpoints(NEMOTRON_BASE),
    supportsFusion: true,
    supportsLatency: true,
  },
};

/** Authenticated WS URL — token travels as a query param, see ASR_API_KEY above. */
export function wsUrlWithToken(model: BackendModel): string {
  if (!ASR_API_KEY) return model.wsUrl;
  const url = new URL(model.wsUrl);
  url.searchParams.set("token", ASR_API_KEY);
  return url.toString();
}

export function authHeaders(): HeadersInit {
  return ASR_API_KEY ? { Authorization: `Bearer ${ASR_API_KEY}` } : {};
}

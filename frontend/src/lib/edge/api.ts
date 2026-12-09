/** Client for the 33M engine: one POST per transcript, audio as 16 kHz mono WAV. */

export const EDGE_API = (
  process.env.NEXT_PUBLIC_EDGE_API_URL || "https://asr-edge-34-124-238-170.sslip.io"
).replace(/\/+$/, "");
export const EDGE_MODEL = "edge-33m-th-en";
/** the server refuses longer audio */
export const MAX_AUDIO_SECONDS = 60;

/**
 * The model writes SARA AM as two code points (its tokenizer splits it); show
 * and copy the usual single one.
 */
export function tidyThai(text: string): string {
  return text.replace(/\u0E4D([\u0E48-\u0E4B]?)\u0E32/g, "$1\u0E33");
}

export interface EdgeKeywordHit {
  text: string;
  start_s: number;
  end_s: number;
  score: number;
}

export interface EdgeTranscript {
  text: string;
  audioSeconds: number;
  /** server-side compute for this clip, ms */
  computeMs: number;
  hits: EdgeKeywordHit[];
}

interface RawAnswer {
  text?: string;
  audio_seconds?: number;
  timing_ms?: { total?: number };
  keywords?: EdgeKeywordHit[];
  error?: string | { message?: string };
  detail?: string;
}

export async function transcribe(
  wav: Blob,
  keywords: string[] | null,
  signal?: AbortSignal
): Promise<EdgeTranscript> {
  const form = new FormData();
  form.append("file", wav, "audio.wav");
  form.append("model", EDGE_MODEL);
  if (keywords && keywords.length > 0) form.append("keywords", keywords.join("\n"));

  let response: Response;
  try {
    response = await fetch(`${EDGE_API}/v1/transcribe`, { method: "POST", body: form, signal });
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") throw err;
    throw new Error("The demo server did not answer. Check the connection and try again.");
  }

  let raw: RawAnswer = {};
  try {
    raw = (await response.json()) as RawAnswer;
  } catch {
    /* not JSON: handled by the status check below */
  }
  if (!response.ok || typeof raw.text !== "string") {
    const reason =
      typeof raw.error === "string" ? raw.error : raw.error?.message || raw.detail || "";
    throw new Error(
      reason ? `The server refused this clip: ${reason}` : `The server answered with ${response.status}.`
    );
  }
  return {
    text: tidyThai(raw.text),
    audioSeconds: raw.audio_seconds ?? 0,
    computeMs: raw.timing_ms?.total ?? 0,
    hits: (raw.keywords ?? []).map((hit) => ({ ...hit, text: tidyThai(hit.text) })),
  };
}

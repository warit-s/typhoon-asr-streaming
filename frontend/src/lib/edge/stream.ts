/** Pieces of the 33M demo's live mode: microphone audio as a stream of 16 kHz PCM16. */

import { EDGE_API, EDGE_MODEL, tidyThai, type EdgeKeywordHit } from "@/lib/edge/api";
import { TARGET_RATE } from "@/lib/edge/audio";

/** Address of one live session; the keyword list is fixed for the session. */
export function streamUrl(keywords: string[]): string {
  const query = new URLSearchParams({ model: EDGE_MODEL });
  if (keywords.length > 0) query.set("keywords", keywords.join("\n"));
  return `${EDGE_API.replace(/^http/, "ws")}/v1/stream?${query.toString()}`;
}

/**
 * A resampler to 16 kHz that is fed chunk by chunk: a windowed-sinc low-pass
 * at the input rate (so nothing above the new Nyquist folds back into the
 * speech band), then linear interpolation. The filter's memory and the
 * position of the next output sample are carried from one chunk to the next,
 * so the output is the same however the input is cut up.
 */
export function makeResampler(fromRate: number, toRate = TARGET_RATE) {
  if (fromRate === toRate) return (chunk: Float32Array) => chunk;

  const TAPS = 63;
  const cutoff = (0.45 * Math.min(fromRate, toRate)) / fromRate; // cycles per input sample
  const taps = new Float32Array(TAPS);
  let gain = 0;
  for (let i = 0; i < TAPS; i += 1) {
    const m = i - (TAPS - 1) / 2;
    const sinc = m === 0 ? 2 * cutoff : Math.sin(2 * Math.PI * cutoff * m) / (Math.PI * m);
    taps[i] = sinc * (0.54 - 0.46 * Math.cos((2 * Math.PI * i) / (TAPS - 1)));
    gain += taps[i];
  }
  for (let i = 0; i < TAPS; i += 1) taps[i] /= gain;

  const step = fromRate / toRate;
  let memory: Float32Array = new Float32Array(TAPS - 1); // the input the filter still needs
  let last = 0; // last filtered sample of the chunk before
  let pos = 0; // where the next output sample falls, in samples of the coming chunk (-1 = `last`)

  return (chunk: Float32Array) => {
    const n = chunk.length;
    if (n === 0) return new Float32Array(0);
    const padded = new Float32Array(TAPS - 1 + n);
    padded.set(memory);
    padded.set(chunk, TAPS - 1);
    const filtered = new Float32Array(n);
    for (let i = 0; i < n; i += 1) {
      let sum = 0;
      for (let k = 0; k < TAPS; k += 1) sum += taps[k] * padded[i + k];
      filtered[i] = sum;
    }
    memory = padded.slice(n);

    const out = new Float32Array(Math.ceil(n / step) + 2);
    let made = 0;
    while (pos < n - 1) {
      const at = Math.floor(pos);
      const a = at < 0 ? last : filtered[at];
      out[made] = a + (filtered[at + 1] - a) * (pos - at);
      made += 1;
      pos += step;
    }
    last = filtered[n - 1];
    pos -= n;
    return out.subarray(0, made);
  };
}

/** Float samples in [-1, 1] as little-endian PCM16, ready to send. */
export function toPcm16(samples: Float32Array): ArrayBuffer {
  const buffer = new ArrayBuffer(samples.length * 2);
  const view = new DataView(buffer);
  for (let i = 0; i < samples.length; i += 1) {
    const s = Math.max(-1, Math.min(1, samples[i] ?? 0));
    view.setInt16(i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }
  return buffer;
}

/**
 * The samples of a 16 kHz mono PCM16 WAV file as bytes ready to stream, or
 * null when the file is another kind of WAV (it is then not streamed).
 */
export async function wavPcm16k(wav: Blob): Promise<Uint8Array | null> {
  const bytes = new Uint8Array(await wav.arrayBuffer());
  const view = new DataView(bytes.buffer);
  const tag = (at: number) => String.fromCharCode(bytes[at], bytes[at + 1], bytes[at + 2], bytes[at + 3]);
  if (bytes.length < 44 || tag(0) !== "RIFF" || tag(8) !== "WAVE") return null;
  let rightFormat = false;
  for (let at = 12; at + 8 <= bytes.length; ) {
    const id = tag(at);
    const size = view.getUint32(at + 4, true);
    if (id === "fmt " && at + 24 <= bytes.length) {
      rightFormat =
        view.getUint16(at + 8, true) === 1 && // PCM
        view.getUint16(at + 10, true) === 1 && // mono
        view.getUint32(at + 12, true) === TARGET_RATE &&
        view.getUint16(at + 22, true) === 16;
    }
    if (id === "data") {
      return rightFormat ? bytes.subarray(at + 8, Math.min(bytes.length, at + 8 + size)) : null;
    }
    at += 8 + size + (size % 2);
  }
  return null;
}

/** What a clip's live session has written so far. */
export interface ClipStreamText {
  /** the sentences a pause has closed */
  closed: string;
  /** the sentence still being rewritten */
  open: string;
  /** the listed words heard so far */
  hits: EdgeKeywordHit[];
}

const BYTES_PER_SECOND = TARGET_RATE * 2;

/**
 * Send a clip through the engine's live mode at the pace it is being played,
 * so its transcript grows while the visitor listens. `playedSeconds` says how
 * far the playback is; audio is sent a little ahead of it and never faster.
 * `onEnd(true)` follows the server's last word, `onEnd(false)` a connection
 * that failed. The returned function ends the session early.
 */
export function streamClip(
  pcm: Uint8Array,
  keywords: string[],
  playedSeconds: () => number,
  onText: (text: ClipStreamText) => void,
  onEnd: (complete: boolean) => void
): () => void {
  let socket: WebSocket;
  try {
    socket = new WebSocket(streamUrl(keywords));
  } catch {
    // a browser or a network that allows no WebSocket here: the caller falls
    // back to the whole-clip transcript
    window.setTimeout(() => onEnd(false), 0);
    return () => {};
  }
  socket.binaryType = "arraybuffer";
  const segments = new Map<number, { text: string; final: boolean; hits: EdgeKeywordHit[] }>();
  let sent = 0;
  let timer: number | null = null;
  let over = false;

  const finish = (complete: boolean) => {
    if (over) return;
    over = true;
    if (timer !== null) window.clearInterval(timer);
    window.clearTimeout(patience);
    if (socket.readyState === WebSocket.OPEN || socket.readyState === WebSocket.CONNECTING) socket.close();
    onEnd(complete);
  };
  // A connection that does not open, or a server that does not answer the end
  // of the clip, must not leave the card waiting: give up and say so.
  let patience = window.setTimeout(() => finish(false), 6000);

  socket.onopen = () => {
    window.clearTimeout(patience);
    timer = window.setInterval(() => {
      if (socket.readyState !== WebSocket.OPEN) return;
      const due = Math.min(pcm.length, Math.floor(((playedSeconds() + 0.25) * BYTES_PER_SECOND) / 2) * 2);
      if (due > sent) {
        socket.send(pcm.slice(sent, due));
        sent = due;
      }
      if (sent >= pcm.length && timer !== null) {
        window.clearInterval(timer);
        timer = null;
        socket.send(JSON.stringify({ type: "end" }));
        patience = window.setTimeout(() => finish(false), 8000);
      }
    }, 100);
  };

  socket.onmessage = (message) => {
    if (typeof message.data !== "string" || over) return;
    let event: { type?: string; segment?: number; text?: string; keywords?: EdgeKeywordHit[] };
    try {
      event = JSON.parse(message.data);
    } catch {
      return;
    }
    if (event.type === "partial" || event.type === "final") {
      segments.set(event.segment ?? 0, {
        text: tidyThai(event.text ?? ""),
        final: event.type === "final",
        hits: (event.keywords ?? []).map((hit) => ({ ...hit, text: tidyThai(hit.text) })),
      });
      const ordered = [...segments.entries()].sort((a, b) => a[0] - b[0]).map((entry) => entry[1]);
      onText({
        closed: ordered
          .filter((segment) => segment.final && segment.text.trim())
          .map((segment) => segment.text.trim())
          .join(" "),
        open: ordered
          .filter((segment) => !segment.final)
          .map((segment) => segment.text.trim())
          .join(" "),
        hits: ordered.flatMap((segment) => segment.hits),
      });
    } else if (event.type === "done") {
      finish(true);
    }
  };
  socket.onerror = () => finish(false);
  socket.onclose = () => finish(false);

  return () => {
    if (over) return;
    over = true;
    if (timer !== null) window.clearInterval(timer);
    window.clearTimeout(patience);
    socket.close();
  };
}

/** Browser audio for the 33M demo: anything the browser can decode in, 16 kHz mono WAV out. */

declare global {
  interface Window {
    webkitAudioContext?: typeof AudioContext;
  }
}

export const TARGET_RATE = 16_000;

/** PCM16 mono WAV container around float samples in [-1, 1]. */
export function encodeWav(samples: Float32Array, sampleRate = TARGET_RATE): Blob {
  const buffer = new ArrayBuffer(44 + samples.length * 2);
  const view = new DataView(buffer);
  const ascii = (offset: number, text: string) => {
    for (let i = 0; i < text.length; i += 1) view.setUint8(offset + i, text.charCodeAt(i));
  };
  ascii(0, "RIFF");
  view.setUint32(4, 36 + samples.length * 2, true);
  ascii(8, "WAVE");
  ascii(12, "fmt ");
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true); // byte rate
  view.setUint16(32, 2, true); // block align
  view.setUint16(34, 16, true); // bits per sample
  ascii(36, "data");
  view.setUint32(40, samples.length * 2, true);
  for (let i = 0; i < samples.length; i += 1) {
    const s = Math.max(-1, Math.min(1, samples[i] ?? 0));
    view.setInt16(44 + i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }
  return new Blob([buffer], { type: "audio/wav" });
}

/**
 * Resample by averaging the input samples that fall into each output sample
 * (a box filter, enough to keep speech clean when going down to 16 kHz) or by
 * linear interpolation when going up.
 */
export function resample(input: Float32Array, fromRate: number, toRate = TARGET_RATE): Float32Array {
  if (fromRate === toRate) return input;
  const ratio = fromRate / toRate;
  const output = new Float32Array(Math.max(1, Math.floor(input.length / ratio)));
  if (ratio > 1) {
    for (let o = 0; o < output.length; o += 1) {
      const start = Math.floor(o * ratio);
      const end = Math.min(input.length, Math.max(start + 1, Math.floor((o + 1) * ratio)));
      let sum = 0;
      for (let i = start; i < end; i += 1) sum += input[i] ?? 0;
      output[o] = sum / (end - start);
    }
  } else {
    for (let o = 0; o < output.length; o += 1) {
      const pos = o * ratio;
      const i = Math.floor(pos);
      const a = input[i] ?? 0;
      const b = input[Math.min(input.length - 1, i + 1)] ?? a;
      output[o] = a + (b - a) * (pos - i);
    }
  }
  return output;
}

export interface PreparedAudio {
  wav: Blob;
  seconds: number;
  /** true when the clip was longer than the limit and was cut */
  trimmed: boolean;
}

/** Decode a recording or an uploaded file and return it as 16 kHz mono WAV. */
export async function toWav16k(source: Blob, maxSeconds: number): Promise<PreparedAudio> {
  const AudioContextImpl = window.AudioContext || window.webkitAudioContext;
  if (!AudioContextImpl) throw new Error("This browser cannot decode audio.");
  const context = new AudioContextImpl();
  try {
    const bytes = await source.arrayBuffer();
    // callback form as well: older Safari does not return a promise here
    const decoded = await new Promise<AudioBuffer>((resolve, reject) => {
      const maybe = context.decodeAudioData(bytes, resolve, reject);
      if (maybe && typeof maybe.then === "function") maybe.then(resolve, reject);
    });
    const mono = new Float32Array(decoded.length);
    for (let c = 0; c < decoded.numberOfChannels; c += 1) {
      const channel = decoded.getChannelData(c);
      for (let i = 0; i < mono.length; i += 1) mono[i] += (channel[i] ?? 0) / decoded.numberOfChannels;
    }
    let samples = resample(mono, decoded.sampleRate);
    const limit = Math.floor(maxSeconds * TARGET_RATE);
    const trimmed = samples.length > limit;
    if (trimmed) samples = samples.subarray(0, limit);
    return { wav: encodeWav(samples), seconds: samples.length / TARGET_RATE, trimmed };
  } catch (err) {
    if (err instanceof Error && err.message.startsWith("This browser")) throw err;
    throw new Error("This file could not be read as audio. Try a WAV, MP3 or M4A recording.");
  } finally {
    void context.close().catch(() => {});
  }
}

/** Say what the visitor can do about a microphone failure. */
export function micErrorMessage(err: unknown): string {
  const name = err instanceof DOMException ? err.name : "";
  if (name === "NotAllowedError" || name === "SecurityError") {
    return "Microphone access was blocked. Allow the microphone for this site and try again. In an in-app browser (LINE, Facebook, a QR scanner), open the page in Safari or Chrome.";
  }
  if (name === "NotFoundError" || name === "OverconstrainedError") {
    return "No microphone was found on this device.";
  }
  if (name === "NotReadableError" || name === "AbortError") {
    return "The microphone is in use by another app. Close it and try again.";
  }
  const detail = err instanceof Error && err.message ? ` (${err.message})` : "";
  return `The microphone could not be started${detail}. Try again, or open the page in Safari or Chrome.`;
}

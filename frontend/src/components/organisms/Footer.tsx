import Link from "next/link";
import { Legend } from "@/components/molecules/Legend";

/** Colour key for the transcript token highlights + paper citation. */
export function Footer() {
  return (
    <footer className="flex flex-col gap-3">
      <div className="glass rounded-2xl px-4 py-4 sm:px-6">
        <Legend />
      </div>
      <p className="break-words px-2 text-[11.5px] leading-relaxed text-faint">
        <span className="text-muted">
          Typhoon ASR Streaming: Steerable Low-Latency Thai Speech Recognition
          with Real-Time Shallow Fusion
        </span>{" "}
        · W. Sirichotedumrong, T. Samutsin, S. F. Wani, S. Sripaisarnmongkol,
        K. Pipatanakul — SCB DataX, Bangkok · IEEE SLT 2026 ·{" "}
        <a
          href="https://github.com/warit-s/typhoon-asr-streaming"
          target="_blank"
          rel="noreferrer"
          className="text-violet-light hover:underline"
        >
          github.com/warit-s/typhoon-asr-streaming
        </a>
      </p>
      <p className="px-2 text-[11.5px] leading-relaxed text-faint">
        Side demo ·{" "}
        <Link href="/edge" className="text-violet-light hover:underline">
          a 33M Thai + English model with keyword boosting →
        </Link>
      </p>
    </footer>
  );
}

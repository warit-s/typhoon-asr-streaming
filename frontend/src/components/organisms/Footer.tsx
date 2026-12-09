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
      <Link
        href="/edge"
        className="glass glass-hover group flex items-center gap-4 rounded-2xl px-4 py-3.5 sm:px-6"
      >
        <span className="min-w-0 flex-1">
          <span className="block text-[11px] font-semibold uppercase tracking-[0.16em] text-faint">
            Side demo
          </span>
          <span className="mt-0.5 block font-[family-name:var(--font-display)] text-[15px] font-semibold leading-snug text-ink sm:text-base">
            Thai + English in a 33M model, with keyword boosting
          </span>
        </span>
        <span className="inline-flex min-h-10 flex-none items-center gap-2 rounded-full bg-gradient-to-br from-violet to-violet-light px-4 py-2 text-[13px] font-semibold text-white shadow-[0_6px_20px_-8px] shadow-violet transition-transform group-hover:translate-x-0.5 group-active:scale-95">
          Try it
          <span aria-hidden>→</span>
        </span>
      </Link>
    </footer>
  );
}

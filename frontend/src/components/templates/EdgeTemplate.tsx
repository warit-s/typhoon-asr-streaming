import Link from "next/link";
import { AuroraBackground } from "@/components/atoms/AuroraBackground";
import { BrandLockup } from "@/components/atoms/BrandLockup";
import { SectionLabel } from "@/components/atoms/SectionLabel";
import { EdgeWorkbench } from "@/components/organisms/EdgeWorkbench";

// Measured on this page's own server on 11 December 2026, with the model it
// serves since that day: the held-out halves of two keyword benchmarks (598
// English utterances from LibriSpeech, 1,031 Thai ones from the Thai
// Contextual-Biasing ASR Benchmark), each utterance once without a list and
// once with its frozen list of the right words among 50 others. Speed is
// server compute per clip, one clip per core.
const FIGURES = [
  { k: "33M", v: "parameters, English and Thai in one model" },
  { k: "24 → 88%", v: "English rare words written right, with a 50-word list" },
  { k: "39 → 91%", v: "Thai names written right, with a 50-word list" },
  { k: "~250×", v: "real time on one CPU core (90–150× with a 50-word list)" },
];

/** The 33M Thai + English side demo: a page of its own, off the main story. */
export function EdgeTemplate() {
  return (
    <>
      <AuroraBackground />
      <main className="mx-auto w-full max-w-[1140px] px-5 pb-16 pt-6 sm:px-10 sm:pt-8 lg:px-14">
        <nav className="flex flex-wrap items-center justify-between gap-3">
          <Link
            href="/"
            className="glass glass-hover inline-flex min-h-10 items-center gap-2 rounded-full px-4 py-2 text-[13px] font-medium text-muted transition-colors hover:text-ink"
          >
            <span aria-hidden>←</span>
            Streaming demo
          </Link>
          <BrandLockup className="max-sm:hidden" />
        </nav>

        <header className="mt-9 max-w-3xl sm:mt-12">
          <SectionLabel>Side demo · Research preview</SectionLabel>
          <h1 className="mt-4 font-[family-name:var(--font-display)] text-[2.3rem] font-bold leading-[1.06] tracking-tight sm:text-6xl">
            <span className="gradient-text">Thai + English</span>
            <br />
            in a 33M model
          </h1>
          <p className="mt-4 text-lg leading-relaxed text-muted sm:text-xl">
            One small model transcribes both languages on a CPU. Give it a list of names or rare
            words and it writes them the way you listed them, eight words or fifty, and leaves
            the transcript alone when none of them is spoken. Nothing is retrained: the list is
            applied while decoding. It is fast enough to follow a microphone live, rewriting the
            sentence as you speak.
          </p>
        </header>

        <dl className="mt-7 grid grid-cols-2 gap-2.5 lg:grid-cols-4">
          {FIGURES.map((figure) => (
            <div key={figure.k} className="glass rounded-xl px-4 py-3">
              <dt className="text-gradient-warm font-[family-name:var(--font-display)] text-xl font-semibold sm:text-2xl">
                {figure.k}
              </dt>
              <dd className="mt-0.5 text-[12.5px] leading-snug text-muted">{figure.v}</dd>
            </div>
          ))}
        </dl>

        <div className="mt-9 sm:mt-11">
          <EdgeWorkbench />
        </div>

        <footer className="mt-10 flex flex-col gap-2.5 px-1 text-[11.5px] leading-relaxed text-faint">
          <p>
            <span className="text-muted">The figures above</span> were measured on this demo&apos;s
            server: 598 English and 1,031 Thai held-out utterances, each with the right words
            among 50 others in its list. Fewer than 0.2% of the other listed words were written
            by mistake.
          </p>
          <p>
            <span className="text-muted">Research preview.</span> Clear, read speech works best.
            Fast conversational speech and strong accents still produce errors, in English more
            than in Thai. Clips are limited to 60 seconds, a live session to five minutes.
          </p>
          <p>
            <span className="text-muted">Live mode</span> is not the streaming of the main demo.
            This model reads whole sentences: while you speak, the sentence so far is transcribed
            again about twice a second, so its words can change until a pause closes it. The
            cache-aware models of the main demo are streaming models: they read the audio once,
            chunk by chunk, with a look-ahead as short as 80 ms.
          </p>
          <p>
            Samples: Thai clips are synthetic voices from the Thai Contextual-Biasing ASR
            Benchmark (CC BY-NC 4.0); English clips are from LibriSpeech (CC BY 4.0).
          </p>
          <p>
            <Link href="/" className="text-violet-light hover:underline">
              ← Back to Typhoon ASR Streaming
            </Link>
          </p>
        </footer>
      </main>
    </>
  );
}

"use client";

import { useRef } from "react";
import Link from "next/link";
import { motion, useScroll, useTransform, useReducedMotion } from "motion/react";
import { SectionLabel } from "@/components/atoms/SectionLabel";
import { BrandLockup } from "@/components/atoms/BrandLockup";
import { useCompact } from "@/lib/useCompact";

// Headline claims from the paper (abstract + Table II).
const HIGHLIGHTS = [
  { k: "4.5×", v: "lower CER than streamed full-context" },
  { k: "42–50×", v: "faster than real time" },
  { k: "~300", v: "concurrent streams / GPU" },
  { k: "80 ms", v: "minimum look-ahead" },
];

const LINKS = [
  {
    icon: "🤗",
    label: "typhoon-asr-streaming-115m",
    href: "https://huggingface.co/typhoon-ai/typhoon-asr-streaming-115m",
  },
  {
    icon: "🤗",
    label: "typhoon-asr-streaming-nemotron-0.6b",
    href: "https://huggingface.co/typhoon-ai/typhoon-asr-streaming-nemotron-0.6b",
  },
  {
    icon: "⌨",
    label: "Code",
    href: "https://github.com/warit-s/typhoon-asr-streaming",
  },
];

const easeOut = [0.22, 1, 0.36, 1] as const;

interface Props {
  /** once the splash has docked, animate the hero content in */
  revealed?: boolean;
}

/** Page hero: title, one-liner, brand lockup, and headline stats. */
export function Hero({ revealed = true }: Props) {
  const ref = useRef<HTMLElement>(null);
  const reduce = useReducedMotion();
  // On a phone the hero is taller than the screen, so it must not fade or
  // shrink while it is still being read: the scroll-linked style is left off.
  // (Not done by changing the ranges below: the library binds opacity to a
  // native scroll animation once and would keep the first ranges.)
  const compact = useCompact();
  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ["start start", "end start"],
  });
  // drift + fade the hero away as the next section scrolls up
  const y = useTransform(scrollYProgress, [0, 1], [0, reduce ? 0 : -80]);
  const scale = useTransform(scrollYProgress, [0, 1], [1, reduce ? 1 : 0.94]);
  const opacity = useTransform(scrollYProgress, [0, 0.8], [1, 0]);

  const shown = { opacity: 1, y: 0 };
  const hidden = { opacity: 0, y: 24 };

  return (
    <motion.header
      ref={ref}
      id="intro"
      style={compact ? { opacity: 1 } : { y, scale, opacity }}
      className="flex min-h-[90vh] flex-col justify-center pb-6 pt-14 lg:py-0"
    >
      <div className="flex flex-col gap-6 lg:flex-row lg:items-start lg:justify-between">
        <motion.div
          initial={hidden}
          animate={revealed ? shown : hidden}
          transition={{ duration: 0.8, ease: easeOut }}
          className="max-w-3xl"
        >
          <SectionLabel>IEEE SLT 2026 · System Demo</SectionLabel>
          <h1 className="mt-5 font-[family-name:var(--font-display)] text-[2.6rem] font-bold leading-[1.05] tracking-tight sm:text-7xl sm:leading-[1.03]">
            <span className="gradient-text">Typhoon ASR Streaming</span>
            <br />
            Steerable Low-Latency Thai ASR
          </h1>
          <p className="mt-5 text-lg leading-relaxed text-muted sm:text-xl">
            Watch cache-aware models transcribe the same Thai voice clip in real
            time. Steer them live — trade latency for accuracy, switch on
            real-time shallow fusion, and inject your own vocabulary while the
            audio streams.
          </p>
          <div className="mt-7 flex flex-wrap items-center gap-2.5">
            {LINKS.map((l) => (
              <a
                key={l.href}
                href={l.href}
                target="_blank"
                rel="noreferrer"
                className="glass glass-hover inline-flex items-center gap-2 rounded-full px-4 py-2 text-[13px] font-medium text-muted transition-colors hover:text-ink"
              >
                <span aria-hidden>{l.icon}</span>
                {l.label}
              </a>
            ))}
            {/* the side demo: one button among the links, not a headline */}
            <Link
              href="/edge"
              className="inline-flex items-center gap-2 rounded-full border border-violet-light/50 bg-violet/20 px-4 py-2 text-[13px] font-semibold text-ink transition-all hover:bg-violet/35 active:scale-95"
            >
              33M side demo
              <span aria-hidden>→</span>
            </Link>
          </div>
        </motion.div>

        {/* handoff target for the splash screen — always visible */}
        <BrandLockup id="brand-lockup" className="self-start" />
      </div>

      <motion.dl
        initial={hidden}
        animate={revealed ? shown : hidden}
        transition={{ duration: 0.8, delay: 0.12, ease: easeOut }}
        className="mt-8 flex flex-wrap gap-3"
      >
        {HIGHLIGHTS.map((h) => (
          <div
            key={h.v}
            className="glass flex items-baseline gap-2.5 rounded-xl px-5 py-3"
          >
            <dt className="text-gradient-warm font-[family-name:var(--font-display)] text-2xl font-semibold">
              {h.k}
            </dt>
            <dd className="text-sm text-muted">{h.v}</dd>
          </div>
        ))}
      </motion.dl>

      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: revealed ? 1 : 0 }}
        transition={{ delay: revealed ? 0.4 : 0, duration: 0.8 }}
        className="mt-14 flex items-center gap-3 text-xs font-medium uppercase tracking-[0.18em] text-faint"
      >
        <span>Scroll to explore</span>
        <motion.span
          aria-hidden
          animate={reduce ? undefined : { y: [0, 6, 0] }}
          transition={{ duration: 1.6, repeat: Infinity, ease: "easeInOut" }}
          className="text-violet-light"
        >
          ↓
        </motion.span>
      </motion.div>
    </motion.header>
  );
}

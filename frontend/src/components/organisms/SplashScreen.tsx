"use client";

import { useEffect, useRef, useState } from "react";
import { useAnimate } from "motion/react";
import { useLenis } from "lenis/react";
import { BrandLockup } from "@/components/atoms/BrandLockup";

interface Props {
  /** fire when the lockup begins docking, to start revealing the hero */
  onReveal: () => void;
  /** fire when the splash has fully finished and can unmount */
  onDone: () => void;
}

const SPLASH_SCALE = 2.1;

/**
 * Intro splash: the brand lockup appears large and centred over a field of
 * drifting coloured light, then shrinks and flies to its resting spot in the
 * hero (measured from #brand-lockup) before the overlay fades to reveal the
 * page — a seamless shared-element handoff.
 */
export function SplashScreen({ onReveal, onDone }: Props) {
  const [scope, animate] = useAnimate();
  const lockRef = useRef<HTMLDivElement>(null);
  const lenis = useLenis();
  const [gone, setGone] = useState(false);

  useEffect(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    lenis?.stop();

    let cancelled = false;
    const finish = () => {
      if (cancelled) return;
      lenis?.start();
      setGone(true);
      onDone();
    };

    const run = async () => {
      const lock = lockRef.current;
      if (reduce || !lock) {
        onReveal();
        finish();
        return;
      }

      // 1) blow the lockup up, then fade it in
      await animate(lock, { scale: SPLASH_SCALE }, { duration: 0 });
      await animate(lock, { opacity: 1 }, { duration: 0.5, ease: "easeOut" });
      await new Promise((r) => setTimeout(r, 550));
      if (cancelled) return;

      // 2) measure the hero lockup and compute the centre-to-centre delta
      const target = document.getElementById("brand-lockup");
      let dx = 0;
      let dy = 0;
      if (target) {
        const t = target.getBoundingClientRect();
        const l = lock.getBoundingClientRect();
        dx = t.left + t.width / 2 - (l.left + l.width / 2);
        dy = t.top + t.height / 2 - (l.top + l.height / 2);
      }

      // 3) dock: shrink to natural size and glide to the hero position
      const docking = animate(
        lock,
        { scale: 1, x: dx, y: dy },
        { duration: 0.95, ease: [0.22, 1, 0.36, 1] }
      );
      onReveal();
      await docking;
      if (cancelled) return;

      // 4) crossfade the whole overlay out (the hero lockup sits underneath)
      await animate(scope.current, { opacity: 0 }, { duration: 0.55, ease: "easeInOut" });
      finish();
    };

    run();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (gone) return null;

  return (
    <div
      ref={scope}
      className="fixed inset-0 z-[100] flex items-center justify-center overflow-hidden"
      style={{
        background:
          "radial-gradient(ellipse 90% 60% at 50% 40%, #1d1747 0%, transparent 60%), linear-gradient(180deg, #100d24 0%, #0b0a1c 100%)",
      }}
    >
      {/* drifting coloured light */}
      <span
        className="blob splash-blob"
        style={{
          width: 480,
          height: 480,
          top: "12%",
          left: "18%",
          background: "radial-gradient(circle, #7d76e6, transparent 70%)",
          animationDuration: "2.6s",
        }}
      />
      <span
        className="blob splash-blob"
        style={{
          width: 420,
          height: 420,
          bottom: "8%",
          right: "16%",
          background: "radial-gradient(circle, #6ca1c7, transparent 70%)",
          animationDuration: "2.1s",
          animationDelay: "-1s",
        }}
      />
      <span
        className="blob splash-blob"
        style={{
          width: 360,
          height: 360,
          top: "40%",
          left: "50%",
          background: "radial-gradient(circle, #f0bfa9, transparent 70%)",
          animationDuration: "3s",
          animationDelay: "-1.7s",
        }}
      />

      <div ref={lockRef} style={{ opacity: 0 }} className="relative z-10 will-change-transform">
        <BrandLockup />
      </div>
    </div>
  );
}

"use client";

import { motion, useScroll, useSpring } from "motion/react";

/** Thin gradient bar at the top that tracks overall scroll progress. */
export function ScrollProgress() {
  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, {
    stiffness: 120,
    damping: 30,
    restDelta: 0.001,
  });

  return (
    <motion.div
      style={{ scaleX }}
      className="fixed inset-x-0 top-0 z-50 h-[3px] origin-left bg-gradient-to-r from-violet-light via-cerulean to-peach"
    />
  );
}

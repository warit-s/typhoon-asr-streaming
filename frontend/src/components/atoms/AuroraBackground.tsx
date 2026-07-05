"use client";

import { motion, useScroll, useTransform, useReducedMotion } from "motion/react";

/**
 * Fixed ambient layer with scroll-reactive parallax. Three gradient blobs and
 * the dotted grid drift at different speeds as you scroll, creating depth.
 */
export function AuroraBackground() {
  const reduce = useReducedMotion();
  const { scrollYProgress } = useScroll();

  // each layer moves a different amount → parallax depth
  const y1 = useTransform(scrollYProgress, [0, 1], [0, reduce ? 0 : -260]);
  const y2 = useTransform(scrollYProgress, [0, 1], [0, reduce ? 0 : 220]);
  const y3 = useTransform(scrollYProgress, [0, 1], [0, reduce ? 0 : -140]);
  const gridY = useTransform(scrollYProgress, [0, 1], [0, reduce ? 0 : 120]);

  return (
    <div className="aurora" aria-hidden>
      <motion.span
        className="blob"
        style={{
          y: y1,
          width: 560,
          height: 560,
          top: -180,
          left: -90,
          background: "radial-gradient(circle, #7d76e6, transparent 70%)",
        }}
      />
      <motion.span
        className="blob"
        style={{
          y: y2,
          width: 480,
          height: 480,
          top: "30%",
          right: -140,
          background: "radial-gradient(circle, #7cb0d6, transparent 70%)",
          animationDelay: "-6s",
        }}
      />
      <motion.span
        className="blob"
        style={{
          y: y3,
          width: 440,
          height: 440,
          top: "62%",
          left: "38%",
          background: "radial-gradient(circle, #f0bfa9, transparent 70%)",
          animationDelay: "-11s",
          opacity: 0.3,
        }}
      />
      <motion.span className="aurora-grid" style={{ y: gridY }} />
    </div>
  );
}

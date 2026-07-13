"use client";

import { useEffect, useRef } from "react";
import {
  motion,
  useInView,
  useScroll,
  useTransform,
  useReducedMotion,
} from "motion/react";

interface Props {
  id: string;
  /** big background numeral, e.g. "01" */
  num: string;
  align?: "left" | "right";
  /** fill the viewport (default). Set false to hug the content height. */
  fullHeight?: boolean;
  /** fired each time the section scrolls into view */
  onEnter?: () => void;
  children: React.ReactNode;
}

/**
 * A full-height "scene": a giant parallax numeral sits behind the content as a
 * depth layer, while the content itself drifts at a different rate. Combined
 * with smooth scroll this gives the layered, continuous, dimensional feel.
 */
export function SectionScene({
  id,
  num,
  align = "right",
  fullHeight = true,
  onEnter,
  children,
}: Props) {
  const ref = useRef<HTMLElement>(null);
  const reduce = useReducedMotion();
  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ["start end", "end start"],
  });

  const numY = useTransform(scrollYProgress, [0, 1], [reduce ? 0 : 140, reduce ? 0 : -140]);
  const numOpacity = useTransform(scrollYProgress, [0, 0.25, 0.75, 1], [0, 0.9, 0.9, 0]);

  // ---- "rotating drum" 3D transition ----
  // Panel comes up from below tilted, faces the viewer flat at centre, then
  // tilts away over the top — a vertical wheel. Depth via scale + fade.
  const rotateX = useTransform(
    scrollYProgress,
    [0, 0.5, 1],
    [reduce ? 0 : -32, 0, reduce ? 0 : 32]
  );
  const scale = useTransform(
    scrollYProgress,
    [0, 0.5, 1],
    [reduce ? 1 : 0.9, 1, reduce ? 1 : 0.9]
  );
  const opacity = useTransform(
    scrollYProgress,
    [0, 0.5, 1],
    [reduce ? 1 : 0.35, 1, reduce ? 1 : 0.35]
  );
  const contentY = useTransform(scrollYProgress, [0, 1], [reduce ? 0 : 40, reduce ? 0 : -40]);

  const inView = useInView(ref, { amount: 0.3 });
  useEffect(() => {
    if (inView) onEnter?.();
  }, [inView, onEnter]);

  return (
    <section
      ref={ref}
      id={id}
      className={`relative flex flex-col justify-center ${
        fullHeight ? "min-h-screen py-14" : "pt-16 pb-56"
      }`}
    >
      {/* Clip ONLY the oversized parallax numeral to the section. The section
          itself must not clip, or it slices the glow (box-shadow) off the
          outer cards' glowing borders. */}
      <div className="pointer-events-none absolute inset-0 z-0 overflow-hidden">
        <motion.span
          aria-hidden
          style={{ y: numY, opacity: numOpacity }}
          className={`ghost-num absolute top-[6%] text-[30vw] sm:text-[22vw] ${
            align === "right" ? "right-[-2%]" : "left-[-2%]"
          }`}
        >
          {num}
        </motion.span>
      </div>
      <motion.div
        style={{
          y: contentY,
          rotateX,
          scale,
          opacity,
          transformPerspective: 1300,
          transformOrigin: "center center",
          willChange: "transform",
        }}
        className="relative z-10"
      >
        {children}
      </motion.div>
    </section>
  );
}

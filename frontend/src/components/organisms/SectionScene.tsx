"use client";

import { useEffect, useRef } from "react";
import {
  motion,
  useInView,
  useScroll,
  useTransform,
  useReducedMotion,
} from "motion/react";
import { useCompact } from "@/lib/useCompact";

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
  // On phones a section is taller than the screen: tilting it in perspective
  // would push its top and bottom past the screen edges and dim the text while
  // it is being read. The scene stays flat there: the scroll-linked style is
  // left off (changing the ranges below after mount is not enough, the library
  // binds opacity to a native scroll animation once).
  const compact = useCompact();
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
      className={`relative flex flex-col justify-center overflow-hidden ${
        fullHeight ? "py-12 sm:py-14 lg:min-h-screen" : "pt-16 pb-56"
      }`}
    >
      <motion.span
        aria-hidden
        style={{ y: numY, opacity: numOpacity }}
        className={`ghost-num pointer-events-none absolute top-[6%] z-0 text-[30vw] sm:text-[22vw] ${
          align === "right" ? "right-[-2%]" : "left-[-2%]"
        }`}
      >
        {num}
      </motion.span>
      <motion.div
        style={
          compact
            ? { opacity: 1 } // also clears the value the first render left inline
            : {
                y: contentY,
                rotateX,
                scale,
                opacity,
                transformPerspective: 1300,
                transformOrigin: "center center",
                willChange: "transform",
              }
        }
        className="relative z-10"
      >
        {children}
      </motion.div>
    </section>
  );
}

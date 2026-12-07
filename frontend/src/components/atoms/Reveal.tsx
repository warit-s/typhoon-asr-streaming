"use client";

import { motion, useReducedMotion } from "motion/react";
import { useCompact } from "@/lib/useCompact";

type Direction = "up" | "down" | "left" | "right" | "scale" | "fade";

interface Props {
  children: React.ReactNode;
  /** entrance direction */
  dir?: Direction;
  delay?: number;
  /** animate only the first time it enters (no exit animation) */
  once?: boolean;
  /** fraction of the element that must be visible to trigger */
  amount?: number;
  className?: string;
}

const OFFSET: Record<Direction, { x?: number; y?: number; scale?: number }> = {
  up: { y: 48 },
  down: { y: -48 },
  left: { x: 48 },
  right: { x: -48 },
  scale: { scale: 0.94 },
  fade: {},
};

/**
 * Scroll-triggered reveal. Content animates in as it enters the viewport and,
 * unless `once`, animates back out as it leaves — the Apple-style in/out feel.
 */
export function Reveal({
  children,
  dir = "up",
  delay = 0,
  once = false,
  amount = 0.25,
  className,
}: Props) {
  const reduce = useReducedMotion();
  // A block taller than a phone screen may never have `amount` of itself in
  // view, and fading it out again while it is being read is distracting.
  const compact = useCompact();
  const from = reduce ? { opacity: 0 } : { opacity: 0, ...OFFSET[dir] };
  const to = { opacity: 1, x: 0, y: 0, scale: 1 };

  return (
    <motion.div
      className={className}
      initial={from}
      whileInView={to}
      viewport={compact ? { once: true, amount: 0.05 } : { once, amount }}
      transition={{ duration: 0.7, delay, ease: [0.22, 1, 0.36, 1] }}
    >
      {children}
    </motion.div>
  );
}

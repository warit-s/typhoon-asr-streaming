"use client";

import { useEffect } from "react";
import { useLenis } from "lenis/react";
import Snap from "lenis/snap";
import { useCompact } from "@/lib/useCompact";

/**
 * Scroll-snap assist. When scrolling stops, Lenis eases the nearest registered
 * section to the centre of the viewport — a gentle magnetic snap, not a hard
 * lock. Disabled for reduced-motion users, and on compact screens, where a
 * section is taller than the viewport and centring it would pull the reader
 * away from what they are looking at.
 */
export function ScrollSnap({ ids }: { ids: string[] }) {
  const lenis = useLenis();
  const compact = useCompact();

  useEffect(() => {
    if (!lenis || compact) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const snap = new Snap(lenis, {
      // proximity: only assist when you stop *near* a section centre, so it
      // never yanks you back from the top of a tall section.
      type: "proximity",
      distanceThreshold: "35%",
      duration: 1.1,
      easing: (t: number) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
    });

    const removers = ids
      .map((id) => document.getElementById(id))
      .filter((el): el is HTMLElement => el != null)
      .map((el) => snap.addElement(el, { align: "center" }));

    return () => {
      removers.forEach((remove) => remove());
      snap.destroy();
    };
  }, [lenis, ids, compact]);

  return null;
}

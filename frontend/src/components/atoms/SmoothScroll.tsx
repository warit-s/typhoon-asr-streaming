"use client";

import { ReactLenis } from "lenis/react";

/**
 * App-wide smooth/inertia scrolling (Lenis). This is what gives the page its
 * continuous, gliding feel between sections instead of hard native scrolling.
 */
export function SmoothScroll({ children }: { children: React.ReactNode }) {
  return (
    <ReactLenis
      root
      options={{
        duration: 1.15,
        // easeOutExpo — long, smooth glide
        easing: (t: number) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
        smoothWheel: true,
        touchMultiplier: 1.4,
      }}
    >
      {children}
    </ReactLenis>
  );
}

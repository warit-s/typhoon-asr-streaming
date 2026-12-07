"use client";

import { useSyncExternalStore } from "react";

/** Below Tailwind's `lg` breakpoint: phones and small tablets. */
const QUERY = "(max-width: 1023px)";

function subscribe(onChange: () => void) {
  const mq = window.matchMedia(QUERY);
  mq.addEventListener("change", onChange);
  return () => mq.removeEventListener("change", onChange);
}

/**
 * True on compact screens, where a section is taller than the viewport and the
 * one-screen "scene" effects (3D tilt, scroll snap, in/out reveals) get in the
 * way of reading. False during server render and hydration.
 */
export function useCompact(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(QUERY).matches,
    () => false
  );
}

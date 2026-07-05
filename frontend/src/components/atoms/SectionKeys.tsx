"use client";

import { useEffect, useRef } from "react";
import { useLenis } from "lenis/react";

const easeOutExpo = (t: number) => Math.min(1, 1.001 - Math.pow(2, -10 * t));

/**
 * Keyboard section navigation. ArrowUp/ArrowDown (and PageUp/PageDown) glide
 * to the previous / next registered section, centred in the viewport — the
 * same resting spot the scroll-snap uses. Ignored while typing or scrolling a
 * nested area, and made instant for reduced-motion users.
 */
export function SectionKeys({ ids }: { ids: string[] }) {
  const lenis = useLenis();
  const busy = useRef(false);

  useEffect(() => {
    if (!lenis) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const sections = () =>
      ids
        .map((id) => document.getElementById(id))
        .filter((el): el is HTMLElement => el != null);

    // signed distance of a section's centre from the viewport centre (0 = centred)
    const offsetFromCentre = (el: HTMLElement) => {
      const r = el.getBoundingClientRect();
      return r.top + r.height / 2 - window.innerHeight / 2;
    };

    const scrollToSection = (el: HTMLElement) => {
      const absTop = el.getBoundingClientRect().top + window.scrollY;
      const dest = absTop + el.offsetHeight / 2 - window.innerHeight / 2;
      busy.current = true;
      lenis.scrollTo(Math.max(0, dest), {
        duration: reduce ? 0 : 1,
        easing: easeOutExpo,
        onComplete: () => {
          busy.current = false;
        },
      });
      // safety release in case onComplete is skipped
      window.setTimeout(() => {
        busy.current = false;
      }, reduce ? 60 : 1300);
    };

    const onKey = (e: KeyboardEvent) => {
      const down = e.key === "ArrowDown" || e.key === "PageDown";
      const up = e.key === "ArrowUp" || e.key === "PageUp";
      if (!down && !up) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;

      // don't hijack keys while typing or scrolling a nested container
      const target = e.target as HTMLElement | null;
      if (
        target?.closest(
          "input, textarea, select, [contenteditable], [data-lenis-prevent]"
        )
      ) {
        return;
      }

      e.preventDefault();
      if (busy.current) return;

      const list = sections();
      if (!list.length) return;

      // the section nearest the centre is "current"
      let index = 0;
      let best = Infinity;
      list.forEach((el, i) => {
        const d = Math.abs(offsetFromCentre(el));
        if (d < best) {
          best = d;
          index = i;
        }
      });

      const next = down
        ? Math.min(index + 1, list.length - 1)
        : Math.max(index - 1, 0);
      scrollToSection(list[next]);
    };

    window.addEventListener("keydown", onKey, { passive: false });
    return () => window.removeEventListener("keydown", onKey);
  }, [lenis, ids]);

  return null;
}

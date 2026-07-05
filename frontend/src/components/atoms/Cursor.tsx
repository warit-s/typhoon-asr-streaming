/** Blinking caret shown at the streaming tip of a transcript. */
export function Cursor() {
  return (
    <span className="ml-0.5 inline-block h-[0.95em] w-[2px] -translate-y-[1px] rounded-full bg-violet-light align-middle animate-blink" />
  );
}

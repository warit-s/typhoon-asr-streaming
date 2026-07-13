const ITEMS = [
  {
    label: "fusion keyword",
    className: "bg-violet/25 ring-1 ring-violet",
  },
  {
    label: "custom term",
    className: "bg-pink/25 ring-1 ring-pink",
  },
];

/** Colour key explaining the transcript token highlights: the two boost-term
 * classes highlightSpans() can mark in a real hypothesis (see lib/tokens.ts). */
export function Legend() {
  return (
    <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
      {ITEMS.map((it) => (
        <span
          key={it.label}
          className="inline-flex items-center gap-2 text-[13px] font-medium text-muted"
        >
          <span className={`h-3.5 w-3.5 rounded ${it.className}`} />
          <span>{it.label}</span>
        </span>
      ))}
    </div>
  );
}

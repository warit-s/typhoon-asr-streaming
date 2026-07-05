const ITEMS = [
  {
    label: "fusion keyword",
    className: "bg-violet/25 ring-1 ring-violet",
  },
  {
    label: "custom term",
    className: "bg-pink/25 ring-1 ring-pink",
  },
  {
    label: "mis-transcribed",
    className: "bg-transparent ring-1 ring-bad",
    underline: true,
  },
];

/** Colour key explaining the transcript token highlights. */
export function Legend() {
  return (
    <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
      {ITEMS.map((it) => (
        <span
          key={it.label}
          className="inline-flex items-center gap-2 text-[13px] font-medium text-muted"
        >
          <span className={`h-3.5 w-3.5 rounded ${it.className}`} />
          <span className={it.underline ? "text-bad" : undefined}>
            {it.label}
          </span>
        </span>
      ))}
    </div>
  );
}

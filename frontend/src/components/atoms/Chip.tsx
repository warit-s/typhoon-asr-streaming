interface Props {
  label: string;
  onRemove: () => void;
}

/** Removable pill representing an active custom boost term. */
export function Chip({ label, onRemove }: Props) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-pink/30 bg-pink/10 py-1 pl-3 pr-2 font-[family-name:var(--font-thai)] text-xs font-medium text-pink">
      {label}
      <button
        type="button"
        onClick={onRemove}
        aria-label={`Remove ${label}`}
        className="grid h-4 w-4 place-items-center rounded-full text-pink/60 transition-colors hover:bg-pink/20 hover:text-pink"
      >
        ×
      </button>
    </span>
  );
}

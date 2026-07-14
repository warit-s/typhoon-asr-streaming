import { Toggle } from "@/components/atoms/Toggle";

interface Props {
  on: boolean;
  onToggle: () => void;
}

/** Master switch for shallow fusion — mirrors the live panel's steering toggle. */
export function FusionToggle({ on, onToggle }: Props) {
  return (
    <button
      type="button"
      onClick={onToggle}
      className="flex flex-none items-center gap-3 text-left"
    >
      <Toggle on={on} />
      <span className="leading-tight">
        <span className="block text-sm font-semibold text-ink">Shallow fusion</span>
        <span className="block text-xs text-muted">n-gram LM + keyword boost</span>
      </span>
    </button>
  );
}

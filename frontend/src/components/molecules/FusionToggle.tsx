import { Toggle } from "@/components/atoms/Toggle";

interface Props {
  on: boolean;
  onToggle: () => void;
}

/** Labelled switch that turns shallow fusion on/off. */
export function FusionToggle({ on, onToggle }: Props) {
  return (
    <button
      type="button"
      onClick={onToggle}
      className="flex items-center gap-3 rounded-xl px-1 py-1 text-left"
    >
      <Toggle on={on} />
      <span className="leading-tight">
        <span className="block text-sm font-semibold text-ink">
          Shallow fusion: {on ? "On" : "Off"}
        </span>
        <span className="block text-xs text-muted">n-gram LM + keyword boost</span>
      </span>
    </button>
  );
}

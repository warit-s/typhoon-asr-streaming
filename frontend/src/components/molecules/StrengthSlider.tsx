import { cn } from "@/lib/cn";

interface Props {
  value: number;
  onChange: (value: number) => void;
  disabled?: boolean;
}

/** Boost-strength slider (drives boost_alpha). Shared by the section-02 and live panels. */
export function StrengthSlider({ value, onChange, disabled }: Props) {
  return (
    <label
      className={cn(
        "flex flex-none items-center gap-2.5 transition-opacity",
        disabled && "opacity-40"
      )}
    >
      <span className="text-xs text-muted">Strength</span>
      <input
        type="range"
        min="0"
        max="2"
        step="0.1"
        value={value}
        disabled={disabled}
        onChange={(event) => onChange(Number(event.target.value))}
        className="w-24 accent-violet"
      />
      <span className="w-7 text-right font-[family-name:var(--font-display)] text-sm font-semibold text-violet-light">
        {value.toFixed(1)}
      </span>
    </label>
  );
}

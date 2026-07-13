import { cn } from "@/lib/cn";

interface Props {
  active: boolean;
  disabled?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}

/** A segmented-control button (used by the latency selector). */
export function SegButton({ active, disabled, onClick, children }: Props) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className={cn(
        "rounded-full px-3 py-1.5 font-[family-name:var(--font-display)] text-xs font-semibold transition-all duration-200 disabled:cursor-not-allowed disabled:opacity-40",
        active
          ? "bg-gradient-to-br from-violet to-violet-light text-white shadow-[0_4px_16px_-4px] shadow-violet"
          : "text-muted hover:text-ink"
      )}
    >
      {children}
    </button>
  );
}

import { cn } from "@/lib/cn";

type State = "idle" | "live" | "dead";

interface Props {
  state: State;
}

/** Pulsing status indicator for each model card. */
export function StatusDot({ state }: Props) {
  return (
    <span
      aria-label={state}
      className={cn(
        "inline-block h-2 w-2 flex-none rounded-full transition-colors",
        state === "live" && "bg-good animate-pulseDot",
        state === "dead" && "bg-bad",
        state === "idle" && "bg-faint"
      )}
    />
  );
}

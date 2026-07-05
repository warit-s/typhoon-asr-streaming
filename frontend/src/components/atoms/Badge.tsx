import { cn } from "@/lib/cn";
import type { Badge as BadgeKind } from "@/lib/types";

interface Props {
  kind: BadgeKind;
  children: React.ReactNode;
}

/** "BEST" / "BASE" pill shown on a model card. */
export function Badge({ kind, children }: Props) {
  return (
    <span
      className={cn(
        "rounded-full px-2.5 py-1 text-[9.5px] font-bold uppercase tracking-[0.08em]",
        kind === "best"
          ? "glow-badge text-white"
          : "bg-pink/15 text-pink"
      )}
    >
      {children}
    </span>
  );
}

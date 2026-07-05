import { cn } from "@/lib/cn";
import type { TokenVariant } from "@/lib/tokens";

interface Props {
  text: string;
  variant: TokenVariant;
}

const VARIANT: Record<TokenVariant, string> = {
  plain: "text-ink/90",
  kw: "rounded bg-violet/20 px-1 font-semibold text-violet-light [box-decoration-break:clone] [-webkit-box-decoration-break:clone]",
  custom:
    "rounded bg-pink/20 px-1 font-semibold text-pink [box-decoration-break:clone] [-webkit-box-decoration-break:clone]",
  wrong:
    "text-bad underline decoration-bad/60 decoration-wavy underline-offset-2",
  garble: "text-faint",
};

/** One transcript token, styled by how it was (mis)recognized. */
export function Token({ text, variant }: Props) {
  return (
    <span className={cn("animate-tokenIn transition-colors", VARIANT[variant])}>
      {text}
    </span>
  );
}

import { cn } from "@/lib/cn";

interface Props {
  children: React.ReactNode;
  className?: string;
}

/** Small uppercase eyebrow label used above sections. */
export function SectionLabel({ children, className }: Props) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.18em] text-violet-light/80",
        className
      )}
    >
      <span className="h-1 w-1 rounded-full bg-violet-light" />
      {children}
    </span>
  );
}

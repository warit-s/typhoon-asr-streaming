import { cn } from "@/lib/cn";

interface Props {
  on: boolean;
}

/** Presentational gradient switch. Parent handles the click. */
export function Toggle({ on }: Props) {
  return (
    <span
      className={cn(
        "relative h-[26px] w-[46px] flex-none rounded-full transition-colors duration-200",
        on ? "bg-gradient-to-br from-violet to-violet-light" : "bg-white/12"
      )}
    >
      <span
        className={cn(
          "absolute left-[3px] top-[3px] h-5 w-5 rounded-full bg-white shadow-md transition-transform duration-200",
          on && "translate-x-5"
        )}
        style={{ transitionTimingFunction: "cubic-bezier(.4,1.3,.5,1)" }}
      />
    </span>
  );
}

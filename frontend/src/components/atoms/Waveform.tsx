import { cn } from "@/lib/cn";

interface Props {
  active?: boolean;
  bars?: number;
}

const HEIGHTS = [40, 70, 55, 85, 45, 65, 50];
const DELAYS = ["0s", ".15s", ".3s", ".45s", ".1s", ".25s", ".4s"];

/** Tiny equalizer that animates while a sample is selected. */
export function Waveform({ active = false, bars = 5 }: Props) {
  return (
    <span className="flex h-4 items-center gap-[2px]">
      {Array.from({ length: bars }).map((_, i) => (
        <span
          key={i}
          className={cn(
            "w-[3px] rounded-full transition-colors",
            active ? "bg-violet-light animate-eq" : "bg-white/20"
          )}
          style={{
            height: `${HEIGHTS[i % HEIGHTS.length]}%`,
            animationDelay: active ? DELAYS[i % DELAYS.length] : undefined,
          }}
        />
      ))}
    </span>
  );
}

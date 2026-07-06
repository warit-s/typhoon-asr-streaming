import Image from "next/image";
import { withBasePath } from "@/lib/asset";
import { cn } from "@/lib/cn";

interface Props {
  id?: string;
  className?: string;
}

/** The Typhoon | DataX brand pill — shared by the hero and the splash screen. */
export function BrandLockup({ id, className }: Props) {
  return (
    <div
      id={id}
      className={cn(
        "glass flex items-center gap-2.5 rounded-full px-4 py-2.5 font-[family-name:var(--font-display)] text-sm font-semibold",
        className
      )}
    >
      <Image
        src={withBasePath("/typhoon-logo.svg")}
        alt="Typhoon logo"
        width={24}
        height={24}
        className="h-6 w-6"
        priority
      />
      <span className="font-[family-name:var(--font-logo)] text-[15px] font-medium tracking-[0.02em] text-ink">
        TYPHOON
      </span>
      <span className="text-faint">|</span>
      <Image
        src={withBasePath("/datax-logo.svg")}
        alt="DataX"
        width={49}
        height={19}
        className="h-[19px] w-auto"
      />
    </div>
  );
}

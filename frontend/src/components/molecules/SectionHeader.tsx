import { SectionLabel } from "@/components/atoms/SectionLabel";

interface Props {
  step?: string;
  label: string;
  title: string;
  description: React.ReactNode;
  /** short concrete "for example…" line rendered as a subtle callout */
  example?: React.ReactNode;
}

/**
 * Standard heading for each demo section: what it is, how it works, and a
 * quick example — so the page is self-explanatory.
 */
export function SectionHeader({ step, label, title, description, example }: Props) {
  return (
    <div className="max-w-4xl">
      <div className="flex items-center gap-4">
        {step && (
          <span className="glow-badge grid h-11 w-11 flex-none place-items-center rounded-xl font-[family-name:var(--font-display)] text-base font-semibold text-white">
            {step}
          </span>
        )}
        <SectionLabel>{label}</SectionLabel>
      </div>
      <h2 className="mt-5 font-[family-name:var(--font-display)] text-4xl font-semibold tracking-tight text-ink sm:text-[52px] sm:leading-[1.05]">
        {title}
      </h2>
      <p className="mt-4 text-lg leading-relaxed text-muted sm:text-xl">
        {description}
      </p>
      {example && (
        <p className="mt-5 flex gap-3 rounded-2xl border border-hairline bg-white/[0.03] px-4 py-3.5 text-[15px] leading-relaxed text-faint sm:px-5">
          <span className="select-none font-semibold text-violet-light">e.g.</span>
          <span className="min-w-0">{example}</span>
        </p>
      )}
    </div>
  );
}

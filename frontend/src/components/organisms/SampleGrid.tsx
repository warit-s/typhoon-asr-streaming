import { Reveal } from "@/components/atoms/Reveal";
import { SampleCard } from "@/components/molecules/SampleCard";
import { SAMPLES } from "@/lib/data";

interface Props {
  activeId: string;
  onSelect: (id: string) => void;
}

/** Row of selectable voice samples, revealed with a stagger. */
export function SampleGrid({ activeId, onSelect }: Props) {
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3">
      {SAMPLES.map((s, i) => (
        <Reveal key={s.id} dir="up" delay={i * 0.08} amount={0.4} className="h-full min-w-0">
          <SampleCard
            sample={s}
            index={i}
            active={s.id === activeId}
            onSelect={() => onSelect(s.id)}
          />
        </Reveal>
      ))}
    </div>
  );
}

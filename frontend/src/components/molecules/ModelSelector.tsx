import { SegButton } from "@/components/atoms/SegButton";
import { MODELS } from "@/lib/data";
import type { SelectedModel } from "@/lib/types";

interface Props {
  value: SelectedModel;
  onChange: (id: SelectedModel) => void;
}

export const SHORT_LABEL: Record<string, string> = {
  fullctx: "Real-time",
  stream115: "115M",
  nemotron: "0.6B",
};

/** Segmented control: focus on one model, or run all three at once. */
export function ModelSelector({ value, onChange }: Props) {
  return (
    <div className="leading-tight">
      <span className="mb-1.5 block text-xs text-muted">Model</span>
      <div className="inline-flex flex-wrap gap-1 rounded-full border border-hairline bg-white/[0.03] p-1">
        <SegButton active={value === "all"} onClick={() => onChange("all")}>
          All 3
        </SegButton>
        {MODELS.map((m) => (
          <SegButton key={m.id} active={value === m.id} onClick={() => onChange(m.id)}>
            {SHORT_LABEL[m.id] ?? m.name}
          </SegButton>
        ))}
      </div>
    </div>
  );
}

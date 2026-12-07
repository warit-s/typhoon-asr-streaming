import { Badge } from "@/components/atoms/Badge";
import { StatusDot } from "@/components/atoms/StatusDot";
import type { Model } from "@/lib/types";

interface Props {
  model: Model;
  dotState: "idle" | "live" | "dead";
}

/** Top block of a model card: accent bar, name, descriptor, badge, status. */
export function ModelCardHeader({ model, dotState }: Props) {
  return (
    <div className="relative border-b border-hairline p-5 pt-6">
      <span
        className="absolute inset-x-0 top-0 h-[3px]"
        style={{
          background: `linear-gradient(90deg, ${model.accent}, transparent)`,
        }}
      />
      {model.badge && (
        <span className="absolute right-3.5 top-4">
          <Badge kind={model.badge}>{model.badge}</Badge>
        </span>
      )}
      <div
        className={
          "flex items-center gap-2 font-[family-name:var(--font-display)] text-base font-semibold text-ink" +
          (model.badge ? " max-lg:pr-16" : "")
        }
      >
        <StatusDot state={dotState} />
        <span className="min-w-0 break-words">{model.name}</span>
      </div>
      <div className="mt-1 text-[11px] font-medium text-muted">{model.tag}</div>
    </div>
  );
}

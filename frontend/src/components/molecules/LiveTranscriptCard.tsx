import { Badge } from "@/components/atoms/Badge";
import { StatusDot } from "@/components/atoms/StatusDot";
import { cn } from "@/lib/cn";
import { fmtSeconds } from "@/lib/metrics";
import type { Model } from "@/lib/types";
import type { LiveSessionState } from "@/lib/useRealtimeAsr";

interface Props {
  model: Model;
  session: LiveSessionState;
}

const DOT_STATE: Record<LiveSessionState["status"], "idle" | "live" | "dead"> = {
  idle: "idle",
  connecting: "idle",
  listening: "live",
  stopping: "idle",
  error: "dead",
};

const PLACEHOLDER: Record<LiveSessionState["status"], string> = {
  idle: "รอเสียงภาษาไทย…",
  connecting: "เชื่อมต่อ…",
  listening: "กำลังฟัง…",
  stopping: "กำลังหยุด…",
  error: "",
};

/** One live model's status + streaming transcript + a small metric row. Used for both the
 * single-model view and, tiled, the "All 3" grid — mirrors ModelCard's visual language. */
export function LiveTranscriptCard({ model, session }: Props) {
  const best = model.badge === "best";

  return (
    <div
      className={cn(
        "glass flex h-full flex-col overflow-hidden rounded-2xl",
        best && "gradient-border glow-warm"
      )}
    >
      <div className="relative border-b border-hairline p-4 pt-5">
        <span
          className="absolute inset-x-0 top-0 h-[3px]"
          style={{ background: `linear-gradient(90deg, ${model.accent}, transparent)` }}
        />
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 font-[family-name:var(--font-display)] text-sm font-semibold text-ink">
            <StatusDot state={DOT_STATE[session.status]} />
            {model.name}
          </div>
          {model.badge && <Badge kind={model.badge}>{model.badge}</Badge>}
        </div>
        <div className="mt-1 text-[11px] font-medium text-muted">{model.tag}</div>
      </div>

      <div className="h-[170px] overflow-y-auto overscroll-contain" data-lenis-prevent>
        <p className="whitespace-pre-wrap p-4 font-[family-name:var(--font-thai)] text-base leading-relaxed text-ink">
          {session.transcript ||
            (session.status === "error" ? (
              <span className="text-sm not-italic text-bad">{session.error}</span>
            ) : (
              <span className="text-sm italic text-faint">{PLACEHOLDER[session.status]}</span>
            ))}
        </p>
      </div>

      <div className="grid grid-cols-3 divide-x divide-hairline border-t border-hairline bg-white/[0.02] text-center">
        <div className="px-2 py-2.5">
          <p className="font-[family-name:var(--font-display)] text-sm font-semibold text-ink">
            {fmtSeconds(session.audioSeconds)}
          </p>
          <p className="mt-0.5 text-[10px] uppercase tracking-[0.1em] text-faint">audio</p>
        </div>
        <div className="px-2 py-2.5">
          <p className="font-[family-name:var(--font-display)] text-sm font-semibold text-ink">
            {fmtSeconds(session.firstTokenSeconds)}
          </p>
          <p className="mt-0.5 text-[10px] uppercase tracking-[0.1em] text-faint">1st tok</p>
        </div>
        <div className="px-2 py-2.5">
          <p className="font-[family-name:var(--font-display)] text-sm font-semibold text-ink">
            {session.latencyMs} ms
          </p>
          <p className="mt-0.5 text-[10px] uppercase tracking-[0.1em] text-faint">latency</p>
        </div>
      </div>
    </div>
  );
}

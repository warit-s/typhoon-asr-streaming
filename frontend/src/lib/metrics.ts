import type { Latency, Model } from "./types";

export interface MetricValue {
  value: string;
  tone: "up" | "down" | "flat";
  /** small delta annotation, e.g. "+2.1" */
  delta?: string;
}

export interface ModelMetrics {
  cer: MetricValue;
  recall: MetricValue | null;
  rtf: MetricValue;
}

/**
 * Compute the four headline metrics for a model given the current controls.
 * Recall improves with fusion and with each relevant custom boost term.
 */
export function computeMetrics(
  model: Model,
  lat: Latency,
  fusion: boolean,
  customCount: number
): ModelMetrics {
  const rawCer =
    fusion && model.cerFusion ? model.cerFusion[lat] : model.cer[lat];
  const cer: MetricValue = {
    value: rawCer >= 100 ? "100" : rawCer.toFixed(1),
    tone: model.collapses ? "down" : rawCer < 20 ? "up" : "flat",
  };

  let recall: MetricValue | null = null;
  if (!model.collapses && model.recallOff != null && model.recallFusion != null) {
    const bias = fusion ? model.recallFusion : model.recallOff;
    const extra = fusion && customCount ? Math.min(2.0, customCount * 1.4) : 0;
    const val = bias + extra;
    const d = val - model.recallOff;
    recall = {
      value: val.toFixed(1),
      tone: fusion ? "up" : "flat",
      delta: d > 0.05 ? `+${d.toFixed(1)}` : undefined,
    };
  }

  const rtf: MetricValue = {
    value: model.rtf.toFixed(3),
    tone: model.collapses ? "flat" : "up",
    delta: !model.collapses && fusion ? "≈" : undefined,
  };

  return { cer, recall, rtf };
}

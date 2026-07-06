import type { Latency, Model, Sample } from "./types";
import { WAVE_BARS } from "./waveform-bars";

/**
 * Real demo corpus — five utterances from the paper's handoff set
 * (ieee-slt-2026/handoff_demo_samples): three TVSpeech clips with code-switched
 * English/domain jargon (fixed by the fusion keyword list, α=0.5) and two
 * GigaSpeech2-th clips whose rare Thai person names only a focused custom boost
 * term recovers (α=5–8). Audio, durations and waveforms are the real clips;
 * transcript spans and every "wrong" spelling are the actual
 * typhoon-asr-streaming-nemotron-0.6b output at 1040 ms look-ahead, baseline vs
 * boosted (samples.jsonl). Only the reveal timing and the per-latency metric
 * figures remain simulated (paper numbers) — there is still no live backend.
 */
export const SAMPLES: Sample[] = [
  {
    // utt0414 · TVSpeech · CER baseline 9.7% → boost 6.2%
    id: "utt0414",
    name: "Agri-industry",
    desc: "TVSpeech · Lopburi factory talk with the Betagro brand name",
    domainTh: "ธุรกิจเกษตร / โรงงาน",
    suggest: "Betagro",
    audio: "/audio/utt0414.wav",
    durationS: 17.7,
    bars: WAVE_BARS.utt0414,
    ref: [
      { kind: "plain", t: "มีโรงงานเหย่ แล้วมันก็จะมีการสร้างงาน" },
      { kind: "plain", t: "จากไอ้การที่มันมีโรงงานแล้วมีคนมีความรู้ไปอยู่" },
      { kind: "plain", t: "ประเทศไทยเริ่มมีบางจังหวัดเช่นลพบุรีเนี่ย" },
      { kind: "plain", t: "ลพบุรีมันจะมีอะไรบ้าง" },
      { kind: "plain", t: "ลพบุรีมันจะมีโรงงานของซีพี" },
      { kind: "plain", t: "มันจะมีโรงงานของ" },
      { kind: "kw", correct: "Betagro", wrong: { nemotron: "BBTโก" } },
    ],
  },
  {
    // utt0561 · TVSpeech · CER baseline 13.2% → boost 9.6%
    id: "utt0561",
    name: "Capital markets / ESG",
    desc: "TVSpeech · SET's ESG expert network, English program terms",
    domainTh: "การเงิน / ตลาดทุน",
    suggest: "Development",
    audio: "/audio/utt0561.wav",
    durationS: 29.2,
    bars: WAVE_BARS.utt0561,
    ref: [
      { kind: "plain", t: "ใหญ่และลงมือผนวก ESG" },
      { kind: "plain", t: "เข้ามาเป็นกลยุทธ์หลักขององค์กร" },
      { kind: "plain", t: "ในด้านที่สอง ตลาดหลักทรัพย์" },
      { kind: "plain", t: "ยังได้ตั้งเครือข่าย ESG เบอร์ Power" },
      { kind: "plain", t: "โดยรวบรวมคนที่มีความรู้มีประสบการณ์" },
      { kind: "plain", t: "จากหลากหลายบริษัทจดทะเบียน" },
      { kind: "plain", t: "มหาวิทยาลัยบริษัทที่ปรึกษา" },
      { kind: "plain", t: "มาเป็นพี่เลี้ยงและช่วยกันขับเคลื่อน" },
      { kind: "plain", t: "ESG" },
      { kind: "kw", correct: "Development", wrong: { nemotron: "Develt" } },
      { kind: "plain", t: "ในตลาดทุนไทย" },
      { kind: "plain", t: "รวมถึงอยู่ระหว่างการพัฒนาหลักสุดใหม่" },
      { kind: "plain", t: "sertific in ESG Management" },
    ],
  },
  {
    // utt0072 · TVSpeech · CER baseline 20.6% → boost 15.3%
    id: "utt0072",
    name: "SME / Corporate",
    desc: "TVSpeech · SME growth talk dense with English business terms",
    domainTh: "ธุรกิจ / SME",
    suggest: "corporate",
    audio: "/audio/utt0072.wav",
    durationS: 29.2,
    bars: WAVE_BARS.utt0072,
    ref: [
      { kind: "plain", t: "ชนิดแรกก็คือ SME" },
      { kind: "plain", t: "ที่มีโอกาสเติบโตไปเป็นคอร์เรต" },
      { kind: "plain", t: "ทุกคนเคยเป็น SME มาก่อน" },
      { kind: "plain", t: "แต่บอกได้เลยว่าน้องน้อยมากล้านหนึ่งมีหนึ่ง" },
      { kind: "plain", t: "เอส Ex สองคือ SME" },
      { kind: "plain", t: "ที่มีศักยภาพที่จะเติบโต" },
      { kind: "plain", t: "ไปหรือไปควบคุม copple allente" },
      { kind: "plain", t: "หรือควบคุมกันเองให้เป็น" },
      { kind: "kw", correct: "corporate", wrong: { nemotron: "copporperent Mi" } },
      { kind: "plain", t: "ที่สามคือ SME ที่มีเหตุผลบางอย่าง" },
      { kind: "plain", t: "ที่คุณอยู่เป็น SME ได้ตลอดการ" },
    ],
  },
  {
    // gs00604 · GigaSpeech2-th · boost "จิรฉัตร บัวสาย" @ α=5 · CER 19.5% → 14.6%
    id: "gs00604",
    name: "Thai name · จิรฉัตร",
    desc: "GigaSpeech2 · news bite; the rare name needs a boost term",
    domainTh: "ข่าว / ชื่อบุคคล",
    suggest: "จิรฉัตร บัวสาย",
    audio: "/audio/gs00604.wav",
    durationS: 2.8,
    bars: WAVE_BARS.gs00604,
    ref: [
      { kind: "plain", t: "นาย" },
      {
        kind: "custom",
        term: "จิรฉัตร บัวสาย",
        correct: "จิรฉัตร บัวสาย",
        wrong: "จิรชัดโบสาย",
      },
      { kind: "plain", t: "เจ้าของหอพักเล่าบอกว่า" },
    ],
  },
  {
    // gs00358 · GigaSpeech2-th · boost "กชพร" @ α=8 · CER 15.0% → 10.0%
    id: "gs00358",
    name: "Thai name · กชพร",
    desc: "GigaSpeech2 · homophone name recovered only by boosting",
    domainTh: "ข่าว / ชื่อบุคคล",
    suggest: "กชพร",
    audio: "/audio/gs00358.wav",
    durationS: 3.0,
    bars: WAVE_BARS.gs00358,
    ref: [
      { kind: "plain", t: "ที่นางสาว" },
      { kind: "custom", term: "กชพร", correct: "กชพร", wrong: "กฎ" },
      { kind: "plain", t: "เขาไปหา" },
    ],
  },
];

/**
 * Model names follow the paper ("Typhoon ASR Streaming", SLT 2026): the
 * full-context baseline is the released Typhoon ASR Real-time forced to
 * stream (11.0% CER offline → 62.8% at 1040 ms → no valid output at 80 ms);
 * recall figures are the paper's 0.6B steering table (TVSpeech held-out test,
 * 1040 ms: baseline 14.4 CER / 16.6 recall → phrase boost 14.1 / 20.7).
 * The 115M card shows no recall — the paper reports steering on the 0.6B only.
 */
export const MODELS: Model[] = [
  {
    id: "fullctx",
    name: "Typhoon ASR Real-time",
    accent: "#e19ec8",
    badge: "base",
    tag: "full-context · forced to stream",
    collapses: true,
    rtf: 0.02,
    cer: { 3200: 29.0, 1040: 62.8, 480: 91.7, 80: 100.0 },
  },
  {
    id: "stream115",
    name: "typhoon-asr-streaming-115m",
    accent: "#6ca1c7",
    tag: "115M · cache-aware · converted",
    rtf: 0.02,
    cer: { 3200: 16.4, 1040: 19.4, 480: 26.6, 80: 81.2 },
  },
  {
    id: "nemotron",
    name: "typhoon-asr-streaming-nemotron-0.6b",
    accent: "#726bdf",
    badge: "best",
    tag: "0.6B · cache-aware · adapted",
    rtf: 0.024,
    cer: { 3200: 13.0, 1040: 14.4, 480: 15.0, 80: 28.5 },
    cerFusion: { 3200: 12.8, 1040: 14.1, 480: 14.8, 80: 28.3 },
    recallOff: 16.6,
    recallFusion: 20.7,
  },
];

export const LATENCIES: Latency[] = [3200, 1040, 480, 80];

/** Simulated wall-clock latency to first emitted token. */
export const FIRST_TOKEN: Record<Latency, string> = {
  3200: "3.23 s",
  1040: "1.07 s",
  480: "0.49 s",
  80: "0.11 s",
};

/** How long the "buffering look-ahead" phase lasts, in ms. */
export const FT_ANIM: Record<Latency, number> = {
  3200: 1400,
  1040: 850,
  480: 460,
  80: 150,
};

/** How badly the full-context baseline garbles output at each latency. */
export const SEVERITY: Record<Latency, number> = {
  3200: 0.45,
  1040: 0.72,
  480: 0.9,
  80: 1.0,
};

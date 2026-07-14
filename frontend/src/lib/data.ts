import type { Latency, Model, Sample } from "./types";
import { WAVE_BARS } from "./waveform-bars";

/**
 * Real demo corpus — five utterances from the paper's handoff set
 * (ieee-slt-2026/handoff_demo_samples): three TVSpeech clips with code-switched
 * English/domain jargon and two GigaSpeech2-th clips whose rare Thai person names
 * only a focused custom boost term recovers. Audio, durations and waveforms are
 * the real clips; `ref` gives each clip's known-correct transcript (used to
 * compute live CER and to highlight recovered keywords/names in a real backend
 * hypothesis — see lib/metrics.ts and lib/tokens.ts). Every `wrong` spelling is
 * the actual typhoon-asr-streaming-nemotron-0.6b baseline output recorded in the
 * paper's handoff set (samples.jsonl) — kept here as documented reference data;
 * nothing in the UI renders it anymore now that transcription is live.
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
 * Model names follow the paper ("Typhoon ASR Streaming", SLT 2026) and map 1:1 to the
 * three typhoon-asr-server ports (see lib/backend.ts). The full-context baseline is the
 * released Typhoon ASR Real-time forced to stream — its legacy_vad engine doesn't support
 * latency or fusion steering, and has no recall metric. All metrics shown on these cards
 * now come from live backend calls, not the numbers that used to live here.
 */
export const MODELS: Model[] = [
  {
    id: "fullctx",
    name: "Typhoon ASR Real-time",
    accent: "#e19ec8",
    badge: "base",
    tag: "full-context · forced to stream",
    collapses: true,
  },
  {
    id: "stream115",
    name: "typhoon-asr-streaming-115m",
    accent: "#6ca1c7",
    tag: "115M · cache-aware · converted",
  },
  {
    id: "nemotron",
    name: "typhoon-asr-streaming-nemotron-0.6b",
    accent: "#726bdf",
    badge: "best",
    tag: "0.6B · cache-aware · adapted",
  },
];

/** Chunk latencies the cache-aware backend accepts (server/routes_rest.py _VALID_LATENCIES). */
export const LATENCIES: Latency[] = [1040, 480, 80];

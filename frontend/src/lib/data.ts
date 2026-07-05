import type { Latency, Model, Sample } from "./types";

/**
 * Mock corpus — three Thai utterances, each seeded with code-switched
 * keywords (kw) and rare proper nouns (custom). Transcript/metric values
 * are illustrative figures from the paper, NOT live model output.
 */
export const SAMPLES: Sample[] = [
  {
    id: "s1",
    name: "Economy / Finance",
    desc: "Central-bank & market report with English org names",
    domainTh: "เศรษฐกิจ / การเงิน",
    suggest: "เศรษฐพุฒิ",
    ref: [
      { kind: "plain", t: "ธนาคารแห่งประเทศไทยโดยผู้ว่าการ" },
      { kind: "custom", term: "เศรษฐพุฒิ", correct: "เศรษฐพุฒิ", wrong: "เศรษฐพุท" },
      { kind: "plain", t: "ประกาศคงอัตราดอกเบี้ยนโยบายไว้ที่" },
      { kind: "plain", t: "2.5" },
      { kind: "plain", t: "เปอร์เซ็นต์ ขณะที่ดัชนี" },
      { kind: "kw", correct: "SET", wrong: { nemotron: "เซต", stream115: "เซ็ท" } },
      { kind: "plain", t: "ปิดตลาดปรับขึ้น" },
      { kind: "plain", t: "1.2" },
      { kind: "plain", t: "เปอร์เซ็นต์ นักวิเคราะห์จาก" },
      {
        kind: "kw",
        correct: "Goldman Sachs",
        wrong: { nemotron: "โกลแมน แซค", stream115: "โกลด์แมน แซก" },
      },
      { kind: "plain", t: "มองว่าเศรษฐกิจไทยจะฟื้นตัวในไตรมาสสาม" },
    ],
  },
  {
    id: "s2",
    name: "Technology / AI",
    desc: "Model-launch story dense with lab & hardware names",
    domainTh: "เทคโนโลยี / AI",
    suggest: "กุณฑล",
    ref: [
      { kind: "plain", t: "บริษัทเอสซีบีเท็นเอกซ์เปิดตัวโมเดลภาษาไทย" },
      { kind: "kw", correct: "Typhoon", wrong: { nemotron: "ไต้ฝุ่น", stream115: "ไทฟูน" } },
      { kind: "plain", t: "รุ่นใหม่ ซึ่งฝึกบนการ์ดจอ" },
      { kind: "kw", correct: "NVIDIA", wrong: { nemotron: "เอ็นวิเดีย", stream115: "อินวิเดีย" } },
      { kind: "plain", t: "H100 จำนวน" },
      { kind: "plain", t: "128" },
      { kind: "plain", t: "ตัว โดยหัวหน้าทีมวิจัย" },
      { kind: "custom", term: "กุณฑล", correct: "กุณฑล", wrong: "กุนตน" },
      { kind: "plain", t: "จะนำเสนอผลงานที่งาน" },
      { kind: "kw", correct: "NeurIPS", wrong: { nemotron: "นิวริปส์", stream115: "เนอริป" } },
      { kind: "plain", t: "ในเดือนธันวาคม" },
    ],
  },
  {
    id: "s3",
    name: "Sports News",
    desc: "Football transfer with club, league & player names",
    domainTh: "ข่าวกีฬา",
    suggest: "ศุภณัฏฐ์",
    ref: [
      { kind: "plain", t: "สโมสร" },
      {
        kind: "kw",
        correct: "Leicester City",
        wrong: { nemotron: "เลสเตอร์ ซิตี้", stream115: "เลสเตอร์ ซิตี" },
      },
      { kind: "plain", t: "ในศึก" },
      {
        kind: "kw",
        correct: "Premier League",
        wrong: { nemotron: "พรีเมียร์ลีก", stream115: "พรีเมียลีก" },
      },
      { kind: "plain", t: "ประกาศคว้าตัวกองหน้าชาวไทย" },
      { kind: "custom", term: "ศุภณัฏฐ์", correct: "ศุภณัฏฐ์", wrong: "สุภณัฐ" },
      { kind: "plain", t: "ด้วยค่าตัว" },
      { kind: "plain", t: "5" },
      { kind: "plain", t: "ล้านปอนด์ ท่ามกลางแฟนบอลกว่า" },
      { kind: "plain", t: "30000" },
      { kind: "plain", t: "คน" },
    ],
  },
];

export const MODELS: Model[] = [
  {
    id: "fullctx",
    name: "Typhoon 115M",
    accent: "#e19ec8",
    badge: "base",
    tag: "full-context · streamed",
    collapses: true,
    rtf: 0.02,
    cer: { 3200: 29.0, 1040: 62.8, 480: 91.7, 80: 100.0 },
  },
  {
    id: "stream115",
    name: "Typhoon-Streaming 115M",
    accent: "#6ca1c7",
    tag: "cache-aware · converted",
    rtf: 0.02,
    cer: { 3200: 16.4, 1040: 19.4, 480: 26.6, 80: 81.2 },
    recallOff: 14.0,
    recallFusion: 18.0,
  },
  {
    id: "nemotron",
    name: "Nemotron-Thai 0.6B",
    accent: "#726bdf",
    badge: "best",
    tag: "cache-aware · adapted",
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

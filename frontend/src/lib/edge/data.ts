/**
 * Content of the 33M side demo: tap-to-run samples and ready-made keyword lists.
 * Every sample was checked against the live endpoint with its list (and with an
 * unrelated list, which leaves the transcript unchanged).
 */

export type EdgeLang = "th" | "en";

export interface KeywordSet {
  id: string;
  label: string;
  lang: EdgeLang;
  words: string[];
  /** a sentence a visitor can read aloud that contains words from the list */
  say: string;
}

export interface EdgeSample {
  id: string;
  lang: EdgeLang;
  title: string;
  /** what makes the clip hard without a list */
  note: string;
  /** path under public/ */
  audio: string;
  seconds: number;
  setId: string;
}

export const KEYWORD_SETS: KeywordSet[] = [
  {
    id: "founders",
    label: "Tech founders",
    lang: "th",
    words: [
      "เหริน เจิ้งเฟย",
      "เจนเซ่น หวง",
      "แจ็ค หม่า",
      "อีลอน มัสก์",
      "แซม อัลท์แมน",
      "ลิซ่า ซู",
      "ทิม คุก",
      "สัตยา นาเดลลา",
    ],
    say: "วันนี้มีข่าวของอีลอน มัสก์ กับแซม อัลท์แมนอีกแล้ว",
  },
  {
    id: "medicine",
    label: "Medicine names",
    lang: "th",
    words: [
      "เฟรเดอริก แบนทิง",
      "ฮิวมูลิน",
      "โนโวมิกซ์",
      "พาราเซตามอล",
      "อะม็อกซีซิลลิน",
      "เมทฟอร์มิน",
      "ไอบูโพรเฟน",
      "ลอราทาดีน",
    ],
    say: "หมอสั่งพาราเซตามอลกับอะม็อกซีซิลลินให้กินหลังอาหาร",
  },
  {
    id: "places",
    label: "Bangkok places",
    lang: "th",
    words: [
      "สโมสรราชพฤกษ์",
      "Artisan Ratchada",
      "สยามพารากอน",
      "ไอคอนสยาม",
      "เซ็นทรัลเวิลด์",
      "เอ็มควอเทียร์",
      "The Commons Thonglor",
      "จตุจักร",
    ],
    say: "เย็นนี้เจอกันที่สยามพารากอน แล้วค่อยไปไอคอนสยาม",
  },
  {
    id: "finance",
    label: "Investing",
    lang: "th",
    words: [
      "Warren Buffett",
      "แบล็คร็อค",
      "แวนการ์ด",
      "เรย์ ดาลิโอ",
      "ชาร์ลี มังเกอร์",
      "โกลด์แมน แซคส์",
      "เจพีมอร์แกน",
      "Berkshire Hathaway",
    ],
    say: "กองทุนของแวนการ์ดกับแบล็คร็อคต่างกันยังไง",
  },
  {
    id: "thai-names",
    label: "Thai names",
    lang: "th",
    words: [
      "กชพร",
      "จิรฉัตร บัวสาย",
      "ณัฏฐณิชา",
      "ภูมิพัฒน์",
      "ธนกฤต",
      "ปุณยวีร์",
      "ศุภิสรา",
      "กิตติพัทธ์",
    ],
    say: "ขอเชิญคุณกชพรและคุณธนกฤตที่ห้องประชุมค่ะ",
  },
  {
    id: "books",
    label: "Names from novels",
    lang: "en",
    words: [
      "neverbend",
      "ferdinando",
      "battleax",
      "crasweller",
      "rodolfo",
      "leocadia",
      "brynhild",
      "hindfell",
    ],
    say: "Captain Battleax met Rodolfo and Leocadia at noon.",
  },
  {
    id: "speech-terms",
    label: "Speech tech terms",
    lang: "en",
    words: [
      "FastConformer",
      "transducer",
      "shallow fusion",
      "Whisper",
      "wav2vec",
      "NeMo",
      "Typhoon",
      "SLT",
    ],
    say: "We compared a FastConformer transducer with Whisper.",
  },
];

export const EDGE_SAMPLES: EdgeSample[] = [
  {
    id: "th-founders",
    lang: "th",
    title: "Tech founders",
    note: "Two transliterated Chinese names",
    audio: "/audio/edge/th-founders.wav",
    seconds: 6.2,
    setId: "founders",
  },
  {
    id: "th-medicine",
    lang: "th",
    title: "Medicine names",
    note: "A scientist and two insulin brands",
    audio: "/audio/edge/th-medicine.wav",
    seconds: 8.0,
    setId: "medicine",
  },
  {
    id: "th-places",
    lang: "th",
    title: "Places in Bangkok",
    note: "One place is listed in Latin letters",
    audio: "/audio/edge/th-places.wav",
    seconds: 7.1,
    setId: "places",
  },
  {
    id: "th-investing",
    lang: "th",
    title: "Investing",
    note: "A person and a fund house, two scripts",
    audio: "/audio/edge/th-investing.wav",
    seconds: 6.4,
    setId: "finance",
  },
  {
    id: "en-neverbend",
    lang: "en",
    title: "Mister Neverbend",
    note: "Invented surnames from a novel",
    audio: "/audio/edge/en-neverbend.wav",
    seconds: 5.0,
    setId: "books",
  },
  {
    id: "en-rodolfo",
    lang: "en",
    title: "Rodolfo and Leocadia",
    note: "Spanish names in an English reading",
    audio: "/audio/edge/en-rodolfo.wav",
    seconds: 5.8,
    setId: "books",
  },
];

export const MAX_KEYWORDS = 40;
export const MAX_KEYWORD_CHARS = 60;

export function keywordSet(id: string): KeywordSet {
  return KEYWORD_SETS.find((s) => s.id === id) ?? KEYWORD_SETS[0];
}

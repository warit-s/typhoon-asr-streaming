/**
 * Content of the 33M side demo: tap-to-run samples and ready-made keyword lists.
 * Every sample was run on the live endpoint with its list, and with the other
 * lists (which leave its transcript unchanged unless they contain the word).
 */

export type EdgeLang = "en" | "th";

export interface KeywordSet {
  id: string;
  label: string;
  lang: EdgeLang;
  words: string[];
  /** a sentence a visitor can read aloud that contains words from the list */
  say?: string;
}

export interface EdgeSample {
  id: string;
  lang: EdgeLang;
  /** the feature the clip shows */
  title: string;
  /** what the clip is */
  note: string;
  /** path under public/ */
  audio: string;
  seconds: number;
  setId: string;
}

/** A frozen 50-distractor list of the English benchmark, with the one word the clip needs. */
const FIFTY_WORDS = [
  "graeme", "murdoch", "rogerss", "voltaires", "vanderpools", "seduceth", "corkle", "overlooker",
  "crampness", "tuppeny", "caprivis", "victimize", "wittily", "intolerancy", "quantrell",
  "minionette", "kickapoo", "semons", "firesides", "midriff", "nicotine", "macdonalds", "donovans",
  "envelopment", "cursorily", "bractons", "fourteenthats", "shallum", "lecompton", "gestation",
  "hickey", "furthered", "eithers", "variability", "hawtrey", "electrolytic", "sharpst", "overfull",
  "marlboroughs", "teachery", "girthed", "westport", "compatriot", "cinderlad", "treddleston",
  "topsails", "crosstrees", "charente", "raystoke", "capitulum", "constantius",
];

export const KEYWORD_SETS: KeywordSet[] = [
  {
    id: "novel",
    label: "Names in a novel",
    lang: "en",
    words: [
      "Neverbend",
      "Ferdinando",
      "Battleax",
      "Crosstrees",
      "Crasweller",
      "Britannula",
      "Gladstonopolis",
      "Tallowax",
    ],
    say: "Captain Battleax and Lieutenant Crosstrees came aboard.",
  },
  {
    id: "rare",
    label: "Rare words",
    lang: "en",
    words: [
      "gestation",
      "tenability",
      "unvarnished",
      "doughy",
      "confectionary",
      "mississippian",
      "soliloquy",
      "perspicacity",
    ],
    say: "The idea had a long gestation.",
  },
  {
    id: "holmes",
    label: "Detective story",
    lang: "en",
    words: ["Soames", "Bannister", "Gilchrist", "Holmes", "Watson", "Daulat Ras", "McLaren", "Hopkins"],
    say: "Holmes asked Soames about Gilchrist.",
  },
  {
    id: "fifty",
    label: "A 50-word list",
    lang: "en",
    words: FIFTY_WORDS,
  },
  {
    id: "speech-terms",
    label: "Speech tech terms",
    lang: "en",
    words: [
      "FastConformer",
      "Conformer",
      "transducer",
      "shallow fusion",
      "Whisper",
      "spectrogram",
      "phoneme",
      "Typhoon",
    ],
    say: "We compared a FastConformer transducer with Whisper.",
  },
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
];

export const EDGE_SAMPLES: EdgeSample[] = [
  {
    id: "en-two-names",
    lang: "en",
    title: "Two names at once",
    note: "A line from a Victorian novel",
    audio: "/audio/edge/en-neverbend.wav",
    seconds: 5.0,
    setId: "novel",
  },
  {
    id: "en-rare-word",
    lang: "en",
    title: "A rare word, not a name",
    note: "One word the model misspells",
    audio: "/audio/edge/en-gestation.wav",
    seconds: 3.7,
    setId: "rare",
  },
  {
    id: "en-fifty",
    lang: "en",
    title: "One word out of fifty",
    note: "A long list, one entry is spoken",
    audio: "/audio/edge/en-long-list.wav",
    seconds: 5.8,
    setId: "fifty",
  },
  {
    id: "en-nothing",
    lang: "en",
    title: "Nothing to correct",
    note: "The same fifty words, none is spoken",
    audio: "/audio/edge/en-nothing.wav",
    seconds: 4.6,
    setId: "fifty",
  },
  {
    id: "en-soames",
    lang: "en",
    title: "A name spelled your way",
    note: "A line from a Sherlock Holmes story",
    audio: "/audio/edge/en-soames.wav",
    seconds: 4.8,
    setId: "holmes",
  },
  {
    id: "th-founders",
    lang: "th",
    title: "Transliterated names",
    note: "Two founders' names in Thai script",
    audio: "/audio/edge/th-founders.wav",
    seconds: 6.2,
    setId: "founders",
  },
  {
    id: "th-places",
    lang: "th",
    title: "Thai and Latin script",
    note: "One place is listed in Latin letters",
    audio: "/audio/edge/th-places.wav",
    seconds: 7.1,
    setId: "places",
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
];

export const LANG_LABEL: Record<EdgeLang, string> = { en: "English", th: "Thai" };

export const MAX_KEYWORDS = 60;
export const MAX_KEYWORD_CHARS = 60;

export function keywordSet(id: string): KeywordSet {
  return KEYWORD_SETS.find((s) => s.id === id) ?? KEYWORD_SETS[0];
}

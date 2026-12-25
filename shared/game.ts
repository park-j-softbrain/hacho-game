// Game rules and state. The Worker owns the state and applies these functions;
// the pages only render the View built for them, so the target never reaches a
// phone or the projector before the reveal.

import { colorEnds, colorPosition, makeBand, parseColor } from "./color";

export type Question = {
  id: string;
  prompt: string; // お題
  left: string; // 左端のラベル。数字で始まれば範囲の下限 ("0m")
  right: string; // 右端のラベル。数字で始まれば範囲の上限 ("5,000m")
  target: number; // 正解、問題の単位で (0〜5000m の問題なら 3776)
  comment?: string; // 正解発表で表示する解説
  seconds: number; // 回答時間
  worth: number; // 配点: 範囲の端から端までずれたときの点数
  step?: number; // 針の刻み、問題の単位で。なければ範囲の約1%
  color?: string; // 色の問題（左右が色コード）の正解の色 "#BC002D"。target はその帯の上の位置 0〜100
  // 自由回答の問題の正解。回答がこの言葉を含めば正解で、配点のぶん合計が減る。
  // 「/」で区切ると、どれか1つを含めば正解。この問題では left・right は空、target は 0
  answer?: string;
  // 自由回答の問題で、ひく点数を決まった点数（worth）ではなく、正解発表のときの全テーブルの合計の平均にする。
  // 配点を空欄で読み込んだ自由回答の問題はこれになる
  avg?: boolean;
  practice?: boolean; // 練習問題: played like any other, but never added to the totals and not numbered
  // 特別賞の問題: counts like any other, and its closest table also wins the 特別賞, announced after 1位.
  // At most one question has it; the admin can move it to another question at any time.
  special?: boolean;
  // 島耕作特別賞の問題: the same, for the 島耕作特別賞, announced after 1位 and before the 特別賞. Never the
  // same question as the 特別賞.
  shima?: boolean;
};

export function isFree(q: { answer?: string }): boolean {
  return typeof q.answer === "string";
}

const MAX_TEXT = 40;

// For matching typed answers: width, case and katakana/hiragana don't matter, nor do spaces and punctuation.
export function normalizeAnswer(t: string): string {
  return t
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[\u30a1-\u30f6]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60))
    .replace(/[\s・、。,.!?！？「」『』()（）"'“”‘’]/g, "");
}

export function answerKeywords(answer: string): string[] {
  return answer
    .split(/[/／]/)
    .map(normalizeAnswer)
    .filter((k) => k !== "");
}

// The keywords as shown at the reveal: "ホットケーキ/ほっとけーき" -> "ホットケーキ（ほっとけーき も正解）"
export function answerShown(answer: string): string {
  const [first, ...rest] = answer.split(/[/／]/).map((x) => x.trim()).filter(Boolean);
  return rest.length ? `${first}（${rest.join("・")} も正解）` : (first ?? "");
}

const NUMERAL = /[\d〇零一二三四五六七八九十百千万億兆]/;
// The same in hiragana: a number read after じゅう or ひゃく is the end of a longer one ("じゅうさんぼん").
const KANA_NUMBER = /^(いち|いっ|に|さん|し|よん|よ|ご|ろく|ろっ|なな|しち|はち|はっ|きゅう|く)/;
const KANA_TENS = /(じゅ[うー]|[ひびぴ]ゃく)$/;

// Whether t contains k, but not with more digits right next to a digit at k's ends: "3" is in "3本" and
// "10本のうち3本", not in "13本" or "30", nor "三" in "十三", nor "さんぼん" in "じゅうさんぼん".
function containsKeyword(t: string, k: string): boolean {
  const cut = (a: string | undefined, b: string | undefined) => !!a && !!b && NUMERAL.test(a) && NUMERAL.test(b);
  for (let i = t.indexOf(k); i >= 0; i = t.indexOf(k, i + 1)) {
    if (KANA_NUMBER.test(k) && KANA_TENS.test(t.slice(0, i))) continue;
    if (!cut(t[i - 1], k[0]) && !cut(k[k.length - 1], t[i + k.length])) return true;
  }
  return false;
}

// A typed answer is correct when it contains any of the keywords: "ホットケーキです" contains "ホットケーキ".
export function isCorrectText(answer: string, text: string): boolean {
  const t = normalizeAnswer(text);
  return t !== "" && answerKeywords(answer).some((k) => containsKeyword(t, k));
}

// Whether a table got a free question right, from the result a page is sent. Not from its points: with avg
// they are 0 for everyone while no table has a total yet.
// judged: the tables whose right or wrong the admin set by hand, which wins over the keywords.
export function gotRight(result: { answer?: string; texts?: Record<number, string>; judged?: Record<number, boolean> } | undefined, n: number): boolean {
  const text = result?.texts?.[n];
  return text !== undefined && (result!.judged?.[n] ?? isCorrectText(result!.answer ?? "", text));
}

// seconds and worth may be left out: they fall back to DEFAULT_SECONDS and DEFAULT_WORTH.
export type QuestionInput = Omit<Question, "id" | "seconds" | "worth"> & { seconds?: number; worth?: number };

export const DEFAULT_WORTH = 100;
export const MAX_WORTH = 100000;
// The finest step: 1/1,000,000 of the range. Only a guard against a typo like 0.01 on a huge range;
// the phone types an exact number or fine-tunes on its ruler, so a fine dial is still usable.
export const MAX_STEPS = 1_000_000;
// A date dial goes day by day by default when it spans at most this many days (about a century).
export const DATE_DAY_STEPS = 40000;

// ---- the dial's range ----
// When both end labels start with a number ("0m" and "5,000m"), the dial runs
// between them in that unit. Otherwise it is the plain 0–100 scale.

// band: a colour question's dial, one colour per position 0–100 (see color.ts).
export type Scale = { min: number; max: number; unit: string; step: number; band?: string[] };

export function halfWidth(raw: string): string {
  return raw
    .replace(/[０-９．，＋]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0))
    .replace(/[−－]/g, "-");
}

// "5,000m" -> { n: 5000, unit: "m" }; "−30℃" -> { n: -30, unit: "℃" }; "ナシ" -> null
export function parseLabel(label: string): { n: number; unit: string } | null {
  const m = /^([-+]?\d[\d,]*(?:\.\d+)?)\s*(.*)$/.exec(halfWidth(label).trim());
  if (!m) return null;
  const n = Number(m[1].replace(/,/g, ""));
  return Number.isFinite(n) ? { n, unit: m[2].trim() } : null;
}

export function rangeOf(left: string, right: string): { min: number; max: number; unit: string } {
  if (colorEnds(left, right)) return { min: 0, max: 100, unit: "" };
  const da = parseDate(left);
  const db = parseDate(right);
  if (da && db) {
    const unit = da.d !== undefined || db.d !== undefined ? DAY : MONTH;
    const min = dateNumber(da, unit);
    const max = dateNumber(db, unit);
    if (min !== max) return { min, max, unit };
  }
  const a = parseLabel(left);
  const b = parseLabel(right);
  if (!a || !b || a.n === b.n) return { min: 0, max: 100, unit: "" };
  return { min: a.n, max: b.n, unit: b.unit || a.unit };
}

// ---- dates ----
// When both ends are dates the dial runs on whole days ("1950年1月1日"〜"2000年12月31日")
// or, when neither end names a day, whole months ("1990年1月"〜"2030年12月"). A day is
// counted from 1970-01-01 and a month is year × 12 + month − 1, so the range, the step
// and the scoring stay plain arithmetic. The unit carries the kind: DAY or MONTH.
export const DAY = "@day";
export const MONTH = "@month";

export function isDateUnit(unit: string): boolean {
  return unit === DAY || unit === MONTH;
}

type DateParts = { y: number; m: number; d?: number };

// "1983年4月15日", "2019年10月", "1983/4/15", "2019-10" (full-width digits too); anything else is null.
export function parseDate(raw: string): DateParts | null {
  const t = halfWidth(raw).replace(/\s/g, "");
  const m = /^(\d{4})年(\d{1,2})月(?:(\d{1,2})日)?$/.exec(t) ?? /^(\d{4})[/.-](\d{1,2})(?:[/.-](\d{1,2}))?$/.exec(t);
  if (!m) return null;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  if (mo < 1 || mo > 12) return null;
  if (m[3] === undefined) return { y, m: mo };
  const d = Number(m[3]);
  const back = new Date(Date.UTC(y, mo - 1, d));
  if (back.getUTCMonth() !== mo - 1 || back.getUTCDate() !== d) return null;
  return { y, m: mo, d };
}

function dateNumber(p: DateParts, unit: string): number {
  return unit === DAY ? Date.UTC(p.y, p.m - 1, p.d ?? 1) / 86400000 : p.y * 12 + p.m - 1;
}

// A date typed as an answer, on a dial of this unit: a day dial needs the day, a month dial ignores it.
export function dateValue(raw: string, unit: string): number | null {
  const p = parseDate(raw);
  if (!p || (unit === DAY && p.d === undefined)) return null;
  return dateNumber(p, unit);
}

// "1983年4月15日" / "2019年10月"
function formatDate(v: number, unit: string): string {
  if (unit === MONTH) {
    const i = Math.round(v);
    return `${Math.floor(i / 12)}年${(((i % 12) + 12) % 12) + 1}月`;
  }
  const d = new Date(Math.round(v) * 86400000);
  return `${d.getUTCFullYear()}年${d.getUTCMonth() + 1}月${d.getUTCDate()}日`;
}

// "2019-10-01" / "2019-10": the value an <input type="date"> or type="month" takes.
export function isoDate(v: number, unit: string): string {
  if (unit === MONTH) {
    const i = Math.round(v);
    return `${String(Math.floor(i / 12)).padStart(4, "0")}-${String((((i % 12) + 12) % 12) + 1).padStart(2, "0")}`;
  }
  return new Date(Math.round(v) * 86400000).toISOString().slice(0, 10);
}

// A step or a width as text: "1日", "3か月" on a date dial, else in the question's unit.
export function formatStep(v: number, unit: string): string {
  if (unit === DAY) return `${formatValue(v)}日`;
  if (unit === MONTH) return `${formatValue(v)}か月`;
  return formatValue(v, unit);
}

// About 1% of the range, rounded down to 1, 2 or 5 × a power of ten (5000 -> 50, 125 -> 1).
// A date dial goes day by day (or month by month) unless that would be too fine.
export function defaultStep(width: number, unit = ""): number {
  if (isDateUnit(unit) && Math.abs(width) <= DATE_DAY_STEPS) return 1;
  const x = Math.abs(width) / 100;
  const p = 10 ** Math.floor(Math.log10(x));
  const f = x / p;
  return round6((f >= 5 ? 5 : f >= 2 ? 2 : 1) * p);
}

function stepOk(step: unknown, width: number, unit = ""): step is number {
  if (typeof step !== "number" || !Number.isFinite(step) || step <= 0 || step > Math.abs(width)) return false;
  if (isDateUnit(unit) && !Number.isInteger(step)) return false;
  return Math.abs(width) / step <= MAX_STEPS;
}

export function scaleOf(q: { left: string; right: string; step?: number; color?: string }): Scale {
  const r = rangeOf(q.left, q.right);
  const width = r.max - r.min;
  const sc: Scale = { ...r, step: stepOk(q.step, width, r.unit) ? q.step : defaultStep(width, r.unit) };
  const ends = colorEnds(q.left, q.right);
  if (ends) {
    const at = colorTarget(q);
    const hex = q.color ? parseColor(q.color)?.hex : undefined;
    sc.band = makeBand(ends.left, ends.right, hex && at !== null ? { hex, at } : undefined);
  }
  return sc;
}

// A colour question's answer position: its colour placed by brightness between
// the ends, then put on the needle's step grid so a perfect answer is possible.
// null when the question has no answer colour or the colour is out of range.
export function colorTarget(q: { left: string; right: string; step?: number; color?: string }): number | null {
  const ends = colorEnds(q.left, q.right);
  const c = q.color ? parseColor(q.color) : null;
  if (!ends || !c) return null;
  const at = colorPosition(ends.left, ends.right, c.hex);
  if (at === null) return null;
  const width = 100;
  const step = stepOk(q.step, width) ? q.step : defaultStep(width);
  // inside the ends, so the band still runs 左 → 正解 → 右
  return round6(Math.min(100 - step, Math.max(step, Math.round(at / step) * step)));
}

// The nearest needle position: on the step grid counted from the left end, inside the range.
export function snap(sc: Scale, v: number): number {
  const lo = Math.min(sc.min, sc.max);
  const hi = Math.max(sc.min, sc.max);
  const dir = sc.max >= sc.min ? 1 : -1;
  const x = sc.min + dir * Math.round(((v - sc.min) * dir) / sc.step) * sc.step;
  return round6(Math.min(hi, Math.max(lo, x)));
}

// Where v sits along the dial: 0 at the left end, 1 at the right end.
export function fractionOf(sc: Scale, v: number): number {
  return Math.min(1, Math.max(0, (v - sc.min) / (sc.max - sc.min)));
}

function round6(x: number): number {
  return Math.round(x * 1e6) / 1e6;
}

// "3,776m", "-12.5℃": the number the way the projector and phones show it.
export function formatValue(v: number, unit = ""): string {
  if (isDateUnit(unit)) return formatDate(v, unit);
  // A year is not a quantity: "2019年", not "2,019年".
  return v.toLocaleString("ja-JP", { maximumFractionDigits: 2, useGrouping: !unit.startsWith("年") }) + unit;
}

export const DEFAULT_SECONDS = 60;
export const MIN_SECONDS = 5;
export const MAX_SECONDS = 600;

// howto: the あそびかた slides before the game; kickoff: the 「ここから本番！」 card after the practice question
export type Phase = "lobby" | "howto" | "kickoff" | "open" | "closed" | "reveal" | "scores" | "finale";

// The あそびかた slides walk through one fixed example, so there is nothing to prepare.
export const HOWTO_STEPS = 4;
export const HOWTO_EXAMPLE = { prompt: "富士山の高さは？", left: "0m", right: "5,000m", target: 3776, guess: 3500, worth: 100, step: 1 } as const;

// text: a free-input question's answer. at: when 回答 was last pressed (ms), kept only while submitted;
// "修正する" drops it, so a table that sends again lines up behind the others.
export type Answer = { v: number; submitted: boolean; text?: string; at?: number };

export type RoundResult = {
  answers: Record<number, number>; // a free-input question keeps 0 here for each table that answered
  points: Record<number, number>;
  texts?: Record<number, string>; // a free-input question's answers
  minus?: number; // an avg free question: the average it took off, fixed at its reveal so a later re-score keeps it
  // When the question opened and when each table last pressed 回答 (ms). Kept so the admin can look back at
  // who sent first. Results saved before this was recorded have neither.
  startedAt?: number;
  at?: Record<number, number>;
};

// Table numbers in the order they sent their answers (the earliest first).
export function arrivalOrder(at: Record<number, number> | undefined): number[] {
  return Object.entries(at ?? {})
    .sort(([n1, t1], [n2, t2]) => t1 - t2 || Number(n1) - Number(n2))
    .map(([n]) => Number(n));
}

// A table that presses 回答 again while already sent keeps its first time.
function sentAt(prev: Answer | undefined, now: number): number {
  return prev?.submitted && prev.at !== undefined ? prev.at : now;
}

export type GameState = {
  title: string;
  tableCount: number;
  seconds: number; // unused since answer times moved onto each question; kept so saved state still loads
  questions: Question[];
  nextId: number;
  names: Record<number, string>;
  adjust: Record<number, number>; // manual bonus / penalty per table
  results: Record<string, RoundResult>; // by question id, written at reveal
  played: string[]; // question ids in the order they were revealed (last = latest)
  // free questions: right or wrong set by hand for a table, by question id. Asking the question again clears its own.
  judged?: Record<string, Record<number, boolean>>;
  phase: Phase;
  qid: string | null; // current question
  startedAt: number;
  deadline: number;
  answers: Record<number, Answer>; // current round, by table
  shown: number; // finale: how many podium places are out (0 = the "全問終了" screen)
  howto?: number; // the あそびかた slide on show, 1〜HOWTO_STEPS
  // Keep the totals and the ranking off the projector and the phones until the
  // finale has named 1位. Missing (older saved state) counts as on.
  hideTotals?: boolean;
  version?: number; // 2: targets and answers are in each question's own units (before: 0–100). 3: free questions may take the average
  // 特別賞, after the podium: 1 the title, 2 the question and its 正解, 3 the winner. Missing or 0: not started.
  specialStep?: number;
  // Added to a table's miss on the 特別賞 question (in its own units) for the 特別賞 only: the admin's way
  // to break a tie that the time of 回答 can't (nobody tied pressed it), since the 特別賞 must go to one table.
  specialAdjust?: Record<number, number>;
  shimaStep?: number; // the 島耕作特別賞's specialStep
  shimaAdjust?: Record<number, number>; // the 島耕作特別賞's specialAdjust
  prize?: string; // 特別賞の賞品, shown on the projector
  shimaPrize?: string; // 島耕作特別賞の賞品, the same; missing or empty: none is shown
  placePrizes?: Partial<Record<1 | 2 | 3, string>>; // the podium's 賞品, by place; missing or empty: none is shown
  givers?: Partial<Record<Award, string>>; // who gave the 特別賞's and the 島耕作特別賞's 賞品, as it is to be read
  // The 賞品 is on the projector: of the podium place just named, or, before its question, of the award just begun.
  // Any next step of the finale puts it away.
  gift?: boolean;
  // When the drumroll for the podium place now out (or the 特別賞 winner, at specialStep 3) began; missing
  // when no drumroll is going. The roll runs until the admin stops it, and only then is the place named.
  drum?: number;
  credits?: number; // when the ending (what every table did best) began; missing when it isn't on
};

export const DEFAULT_PRIZE = "東京ディズニーランド ペアチケット";
export const SPECIAL_STEPS = 3;
// A drumroll can't be stopped sooner than this after it was started, so a double click on the admin's
// button doesn't start and stop it at once. The projector's lights take 1〜1.5 s to go down first.
export const DRUM_MIN_MS = 4000;

// Podium places whose tables are named: the one being drummed in doesn't count yet.
export function placesNamed(s: GameState): number {
  return (s.shown ?? 0) - (s.drum != null && !(s.specialStep ?? 0) && !shimaOn(s) ? 1 : 0);
}

// The 島耕作特別賞 is announced just before the last podium place (1位), and is on the projector from its
// title until that place's drumroll starts.
const beforeLast = (s: GameState) => (s.shown ?? 0) === podium(s).length - 1;
const shimaOn = (s: GameState) => (s.shimaStep ?? 0) > 0 && (s.shown ?? 0) < podium(s).length;

// The 賞品 that can be shown now (whether or not it already is): the podium's come after the place is named, the two awards'
// after their title and before their question. null: there is none for this step, or it isn't filled in.
export type Gift = { kind: Award | "place"; rank: number; text: string; giver: string };
export const prizeOf = (s: GameState, k: Award) => (k === "special" ? (s.prize ?? DEFAULT_PRIZE) : (s.shimaPrize ?? ""));
export function giftNow(s: GameState): Gift | null {
  if (s.phase !== "finale" || s.drum != null || s.credits != null) return null;
  const k: Award | null = (s.specialStep ?? 0) > 0 ? "special" : shimaOn(s) ? "shima" : null;
  if (k) return awardStep(s, k) === 1 && prizeOf(s, k) ? { kind: k, rank: 0, text: prizeOf(s, k), giver: s.givers?.[k] ?? "" } : null;
  const rank = podium(s)[(s.shown ?? 0) - 1]?.rank as 1 | 2 | 3 | undefined, text = rank && s.placePrizes?.[rank];
  return text ? { kind: "place", rank, text, giver: "" } : null;
}

export const STATE_VERSION = 3;

// Accept answers that were in flight when the clock ran out.
export const GRACE_MS = 1000;
export const MAX_TABLES = 100;
export const MAX_QUESTIONS = 200;

// Scoring is the miss as a share of the range, times the question's worth:
// |正解 − 回答| × 配点 ÷ 範囲の幅. A perfect answer scores 0 and missing by the
// whole range scores the worth. The lowest total wins. A table that gave no
// answer scores the miss to the farther end, so skipping can never beat guessing.
type Scored = { left: string; right: string; target: number; worth: number };

export function pointsFor(q: Scored, guess: number): number {
  const r = rangeOf(q.left, q.right);
  return round1((Math.abs(guess - q.target) * q.worth) / Math.abs(r.max - r.min));
}

export function missPenalty(q: Scored): number {
  const r = rangeOf(q.left, q.right);
  return Math.max(pointsFor(q, r.min), pointsFor(q, r.max));
}

function round1(x: number): number {
  return Math.round(x * 10) / 10;
}

// Every table's miss for one question, from the answers that were in when it closed.
// A free-input question takes minus off each table that got it right and leaves the rest at 0: its worth,
// or with avg the average of every table's total before it (see averageTotal).
function scoreRound(s: GameState, q: Question, answers: Record<number, number>, texts?: Record<number, string>, minus = 0): Record<number, number> {
  const points: Record<number, number> = {};
  for (const n of tableNumbers(s)) {
    if (isFree(q)) points[n] = minus > 0 && gotRight({ answer: q.answer, texts, judged: s.judged?.[q.id] }, n) ? -minus : 0;
    else points[n] = n in answers ? pointsFor(q, answers[n]) : missPenalty(q);
  }
  return points;
}

// Competition ranks among the tables that answered: the closest is 1st, equal misses share a rank.
export function roundRanks(r: RoundResult): Record<number, number> {
  const rows = Object.keys(r.answers).map((k) => ({ n: Number(k), p: r.points[Number(k)] ?? 0 }));
  rows.sort((a, b) => a.p - b.p || a.n - b.n);
  const ranks: Record<number, number> = {};
  rows.forEach((row, i) => (ranks[row.n] = i > 0 && row.p === rows[i - 1].p ? ranks[rows[i - 1].n] : i + 1));
  return ranks;
}

export function initialState(questions: QuestionInput[]): GameState {
  const s: GameState = {
    title: "波長あわせゲーム",
    tableCount: 23,
    seconds: DEFAULT_SECONDS,
    questions: [],
    nextId: 1,
    names: {},
    adjust: {},
    results: {},
    played: [],
    phase: "lobby",
    qid: null,
    startedAt: 0,
    deadline: 0,
    answers: {},
    shown: 0,
    version: STATE_VERSION,
  };
  setQuestions(s, questions);
  return s;
}

export function defaultName(n: number): string {
  return `テーブル${n}`;
}

export function nameOf(s: GameState, n: number): string {
  return s.names[n] ?? defaultName(n);
}

export function tableNumbers(s: GameState): number[] {
  return Array.from({ length: s.tableCount }, (_, i) => i + 1);
}

export function scoreOf(s: GameState, n: number): number {
  let total = s.adjust[n] ?? 0;
  for (const id of scoredOrder(s)) total += s.results[id].points[n] ?? 0;
  return round1(total);
}

// The average of every table's total, leaving out one question's result (the one about to be scored
// again): what an avg free question takes off. Never below 0, so it can only take points off.
export function averageTotal(s: GameState, skip?: string): number {
  const ns = tableNumbers(s);
  if (ns.length === 0) return 0;
  const ids = scoredOrder(s).filter((id) => id !== skip);
  let sum = 0;
  for (const n of ns) {
    sum += s.adjust[n] ?? 0;
    for (const id of ids) sum += s.results[id].points[n] ?? 0;
  }
  return Math.max(0, round1(sum / ns.length));
}

// The questions that count: every question but the practice ones.
export function mainQuestions(s: GameState): Question[] {
  return s.questions.filter((q) => !q.practice);
}

// Every counted question has been revealed.
function allPlayed(s: GameState): boolean {
  const main = mainQuestions(s);
  return main.length > 0 && main.every((x) => s.results[x.id]);
}

// A question's number as the room sees it (Q1 is the first counted question); 0 for practice.
export function questionNo(s: GameState, q: Question): number {
  return q.practice ? 0 : mainQuestions(s).indexOf(q) + 1;
}

export type Standing = { n: number; name: string; score: number; rank: number };

// Competition ranking, lowest score first: equal scores share a rank (1, 1, 3).
export function standings(s: GameState): Standing[] {
  const rows = tableNumbers(s).map((n) => ({ n, name: nameOf(s, n), score: scoreOf(s, n), rank: 0 }));
  rows.sort((a, b) => a.score - b.score || a.n - b.n);
  rows.forEach((r, i) => {
    r.rank = i > 0 && r.score === rows[i - 1].score ? rows[i - 1].rank : i + 1;
  });
  return rows;
}

// The finale's podium, revealed 3位 → 2位 → 1位. A place nobody holds (two
// tables tied for 2位 leave no 3位) is skipped.
export type Place = { rank: number; tables: { n: number; name: string; score: number }[] };

export function podium(s: GameState): Place[] {
  const rows = standings(s);
  return [3, 2, 1]
    .map((rank) => ({ rank, tables: rows.filter((r) => r.rank === rank).map(({ n, name, score }) => ({ n, name, score })) }))
    .filter((p) => p.tables.length > 0);
}

// While the totals are hidden, 途中経過 shows how far each table is behind the top (the lowest total), without
// saying which table is where: dots on a line, and ranges ("bands") of that gap. The projector names the top
// band, each phone its own. A band never holds fewer than MIN_BAND tables, so a phone can't tell its rank.
export const MIN_BAND = 3;
const BAND_WIDTHS = [1, 2, 5, 10, 20, 50, 100];

export type Band = { lo: number; hi: number; n: number };
export type Spread = { gaps: number[]; span: number; width: number; bands: Band[] };

// A band is about a fifth of the top-to-last gap, rounded to a tidy width (the user chose this on
// 2026-12-16: a fixed width left a close game with 19 of 23 tables in the top band).
export function bandWidth(span: number): number {
  if (!(span > 0)) return 1;
  const want = span / 5;
  return BAND_WIDTHS.reduce((a, b) => (Math.abs(Math.log(b / want)) < Math.abs(Math.log(a / want)) ? b : a));
}

// The gaps sorted, the bands from the top, and each table's band. Bands are cut every `width` points from
// the top; empty ones are dropped, and a band with fewer than MIN_BAND tables joins the one above it (the
// last joins the one before). A gap on a boundary goes to the upper band; the last band includes its end.
export function spreadOf(rows: { n: number; score: number }[]): Spread & { bandOf: Record<number, number> } {
  const bandOf: Record<number, number> = {};
  if (rows.length === 0) return { gaps: [], span: 0, width: 1, bands: [], bandOf };
  const min = Math.min(...rows.map((r) => r.score));
  const gapOf = (r: { score: number }) => round6(r.score - min);
  const gaps = rows.map(gapOf).sort((a, b) => a - b);
  const span = gaps[gaps.length - 1];
  const width = bandWidth(span);
  const raw: Band[] = [];
  for (let lo = 0; lo <= span; lo += width) {
    const hi = lo + width;
    const n = gaps.filter((g) => g >= lo && g < hi).length;
    if (n > 0 || lo === 0) raw.push({ lo, hi, n });
  }
  const need = Math.min(MIN_BAND, rows.length);
  const bands: Band[] = [];
  let cur: Band | null = null;
  for (const b of raw) {
    cur = cur ? { lo: cur.lo, hi: b.hi, n: cur.n + b.n } : { ...b };
    if (cur.n >= need) {
      bands.push(cur);
      cur = null;
    }
  }
  if (cur) {
    const last = bands.pop();
    bands.push(last ? { lo: last.lo, hi: cur.hi, n: last.n + cur.n } : cur);
  }
  const end = bands[bands.length - 1];
  end.hi = Math.max(end.hi, span);
  for (const r of rows) {
    const g = gapOf(r);
    const i = bands.findIndex((b, k) => g >= b.lo && (g < b.hi || k === bands.length - 1));
    bandOf[r.n] = Math.max(0, i);
  }
  return { gaps, span, width, bands, bandOf };
}

// The totals stay hidden until every question is revealed and the finale has shown every place.
export function totalsHidden(s: GameState): boolean {
  if (s.hideTotals === false) return false;
  const final = allPlayed(s);
  const places = podium(s).length;
  return !(final && places > 0 && placesNamed(s) >= places);
}

// This question's closest and farthest tables among those that answered (ties share).
export type Extreme = { miss: number; ns: number[] };

export function extremes(r: RoundResult): { best: Extreme; worst: Extreme } | null {
  const rows = Object.keys(r.answers).map((k) => ({ n: Number(k), p: r.points[Number(k)] ?? 0 }));
  if (rows.length === 0) return null;
  const lo = Math.min(...rows.map((x) => x.p));
  const hi = Math.max(...rows.map((x) => x.p));
  const pick = (p: number) => ({ miss: p, ns: rows.filter((x) => x.p === p).map((x) => x.n).sort((a, b) => a - b) });
  return { best: pick(lo), worst: pick(hi) };
}

// ---- 特別賞 ----
// The tables that answered the 特別賞 question, closest first, by their needle's miss in the question's
// units (finer than points, which are rounded) plus the admin's tie-break adjustment. Equally close: the one
// that pressed 回答 first (sent: ms after the question opened; missing: it ran out of time without pressing).
export type SpecialRow = { n: number; name: string; miss: number; adjust: number; sent?: number };
// The two awards after the podium, in the order they are announced: the 島耕作特別賞, then the 特別賞.
// Each has its own question mark, steps and tie-break adjustments.
export type Award = "shima" | "special";
export const AWARD_NAME: Record<Award, string> = { shima: "島耕作特別賞", special: "特別賞" };
const STEP_KEY = { shima: "shimaStep", special: "specialStep" } as const;
const ADJUST_KEY = { shima: "shimaAdjust", special: "specialAdjust" } as const;
export const awardStep = (s: GameState, k: Award) => s[STEP_KEY[k]] ?? 0;

export function specialQuestion(s: GameState, k: Award = "special"): Question | null {
  return s.questions.find((q) => q[k]) ?? null;
}

export function specialRows(s: GameState, k: Award = "special"): SpecialRow[] {
  const q = specialQuestion(s, k);
  const r = q && s.results[q.id];
  if (!q || !r || isFree(q)) return [];
  return Object.entries(r.answers)
    .map(([k2, v]) => {
      const n = Number(k2);
      const adjust = s[ADJUST_KEY[k]]?.[n] ?? 0;
      const at = r.at?.[n];
      const sent = at === undefined || r.startedAt === undefined ? {} : { sent: Math.max(0, at - r.startedAt) };
      return { n, name: nameOf(s, n), miss: round6(Math.abs(v - q.target) + adjust), adjust, ...sent };
    })
    .sort((a, b) => a.miss - b.miss || (a.sent ?? Infinity) - (b.sent ?? Infinity) || a.n - b.n);
}

// Why an award has nobody to give it to: its question wasn't played, or it was and no table touched its needle.
export const noWinner = (k: Award, played: boolean) =>
  played
    ? `${AWARD_NAME[k]}の問題にどのテーブルも回答しなかったので、発表できません`
    : `${AWARD_NAME[k]}の問題がまだ出題されていないので、発表できません`;

// The tables equally close, when more than one is closest: they fight it out on the projector, and the first to
// have pressed 回答 wins. The fastest first.
export function specialDuel(rows: SpecialRow[]): SpecialRow[] | null {
  const top = rows.filter((r) => r.miss === rows[0].miss);
  return top.length > 1 ? top : null;
}

// The tables tied for the 特別賞 even so (none of them pressed 回答), or null when it is decided.
export function specialTie(rows: SpecialRow[]): number[] | null {
  const top = (specialDuel(rows) ?? []).filter((r) => r.sent === rows[0].sent);
  return top.length > 1 ? top.map((r) => r.n) : null;
}

// How long each of them took, as text, with as many decimals as it takes to tell the first two apart.
export function sentTexts(rows: SpecialRow[]): string[] {
  const [a, b] = rows.map((r) => r.sent);
  const digits = [1, 2, 3].find((d) => a === undefined || b === undefined || (a / 1000).toFixed(d) !== (b / 1000).toFixed(d)) ?? 3;
  return rows.map((r) => (r.sent === undefined ? "時間切れ" : `${(r.sent / 1000).toFixed(digits)}秒`));
}

// A dial question where the closest table came within this many points gets a celebration.
export const PITTARI = 1;

// Which celebration a revealed dial question gets: 1, ぴったり, when a table's needle is on the 正解; 0,
// EXCELLENT, when the closest came within PITTARI points without being on it. Undefined when nobody came
// that close. "On the 正解" is judged on the needle, not the points (those are rounded to 0.1, so a near
// miss can show ズレ0点): within half a 針の刻み of it, so when the 正解 falls between two steps the
// nearest step on either side is as close as the dial can get and counts too.
export function pittariTurn(s: GameState, id: string): 0 | 1 | undefined {
  const q = s.questions.find((x) => x.id === id);
  const r = s.results[id];
  if (!q || !r || isFree(q)) return undefined;
  const ex = extremes(r);
  if (!ex || ex.best.miss > PITTARI) return undefined;
  const half = scaleOf(q).step / 2;
  const exact = Object.values(r.answers).some((v) => Math.abs(v - q.target) <= half * (1 + 1e-9));
  return exact ? 1 : 0;
}

// ---- the ending ----
// What each table did best over the whole game, so that nobody goes home without one. Every table is ranked on
// each of the things below among all of them, and gets the one it ranks highest in; the ranks shown are true.
export type FeatKind = "exact" | "closest" | "rally" | "steady" | "streak" | "flash" | "fast" | "slow" | "good" | "none";
export type Feat = { n: number; name: string; kind: FeatKind; rank: number; tied: boolean; v: number; prompt?: string; won: string[] };
export type Totals = { tables: number; questions: number; exact: number };
const FEAT_TOP = 5; // below this place a table gets its best single question instead, when that one is better

type Row = { n: number; v: number; prompt?: string };

export function feats(s: GameState): { list: Feat[]; totals: Totals } {
  const ns = tableNumbers(s);
  const played = scoredOrder(s).flatMap((id) => {
    const q = s.questions.find((x) => x.id === id), r = s.results[id];
    return q && r ? [{ q, r }] : [];
  });
  const dials = played.filter(({ q }) => !isFree(q));
  const count = () => new Map<number, number>(ns.map((n) => [n, 0]));
  const add = (m: Map<number, number>, n: number) => void (m.has(n) && m.set(n, m.get(n)! + 1));
  const rowsOf = (m: Map<number, number>, least: number): Row[] => [...m].filter(([, v]) => v >= least).map(([n, v]) => ({ n, v }));

  const exact = count(), closest = count(), run = count(), streak = count();
  const good = new Map<number, Row & { rank: number }>(); // each table's best single question
  for (const { q, r } of played) {
    if (isFree(q)) {
      for (const n of ns) run.set(n, 0);
      continue;
    }
    const half = (scaleOf(q).step / 2) * (1 + 1e-9), ranks = roundRanks(r);
    const mean = ns.reduce((sum, n) => sum + (r.points[n] ?? 0), 0) / Math.max(1, ns.length);
    for (const n of ns) {
      const there = n in r.answers, miss = r.points[n] ?? 0;
      if (there && Math.abs(r.answers[n] - q.target) <= half) add(exact, n);
      if (there && ranks[n] === 1) add(closest, n);
      run.set(n, there && miss < mean ? run.get(n)! + 1 : 0);
      streak.set(n, Math.max(streak.get(n)!, run.get(n)!));
      const was = good.get(n);
      if (there && (!was || ranks[n] < was.rank)) good.set(n, { n, v: ranks[n], rank: ranks[n], prompt: q.prompt });
    }
  }

  // how long they took, for the tables that pressed 回答 on at least half of the questions
  const timed = played.filter(({ r }) => r.startedAt !== undefined);
  const secs: Row[] = ns.flatMap((n) => {
    const took = timed.filter(({ r }) => r.at?.[n] !== undefined).map(({ r }) => Math.max(0, r.at![n] - r.startedAt!) / 1000);
    return took.length > 0 && took.length * 2 >= played.length ? [{ n, v: round1(took.reduce((x, y) => x + y, 0) / took.length) }] : [];
  });

  // the worst miss of the tables that answered every dial question
  const steady: Row[] = dials.length < 3 ? [] : ns.filter((n) => dials.every(({ r }) => n in r.answers)).map((n) => ({ n, v: Math.max(...dials.map(({ r }) => r.points[n] ?? 0)) }));

  // how many places a table went up from the middle of the game to the end
  const placeAfter = (k: number) => {
    const sum = (n: number) => round1(played.slice(0, k).reduce((x, { r }) => x + (r.points[n] ?? 0), s.adjust[n] ?? 0));
    const all = ns.map(sum);
    return ns.map((_, i) => 1 + all.filter((x) => x < all[i]).length);
  };
  const early = placeAfter(Math.floor(played.length / 2)), late = placeAfter(played.length);
  const rally: Row[] = played.length < 4 ? [] : ns.map((n, i) => ({ n, v: early[i] - late[i] })).filter((x) => x.v >= 2);

  // each table's quickest right answer to a free question
  const flash = new Map<number, Row>();
  for (const { q, r } of played) {
    if (!isFree(q) || r.startedAt === undefined) continue;
    for (const n of ns) {
      if (r.at?.[n] === undefined || !gotRight({ answer: q.answer, texts: r.texts, judged: s.judged?.[q.id] }, n)) continue;
      const v = round1(Math.max(0, r.at[n] - r.startedAt) / 1000), was = flash.get(n);
      if (!was || v < was.v) flash.set(n, { n, v, prompt: q.prompt });
    }
  }

  const found = new Map<number, Feat[]>(ns.map((n) => [n, []]));
  const rank = (kind: FeatKind, rows: Row[], up: boolean) => {
    for (const x of rows) {
      const place = 1 + rows.filter((y) => (up ? y.v > x.v : y.v < x.v)).length;
      found.get(x.n)!.push({ ...x, name: nameOf(s, x.n), kind, rank: place, tied: rows.filter((y) => y.v === x.v).length > 1, won: [] });
    }
  };
  // in the order they win when a table is equally high in several
  rank("exact", rowsOf(exact, 1), true);
  rank("closest", rowsOf(closest, 1), true);
  rank("rally", rally, true);
  rank("steady", steady, false);
  rank("streak", rowsOf(streak, 3), true);
  rank("flash", [...flash.values()], false);
  rank("fast", secs, false);
  rank("slow", secs, true);

  const won = new Map<number, string[]>(ns.map((n) => [n, []]));
  for (const p of podium(s)) for (const t of p.tables) won.get(t.n)!.push(p.rank === 1 ? "優勝" : `${p.rank}位`);
  for (const k of ["shima", "special"] as const) {
    const rows = specialRows(s, k);
    if (awardStep(s, k) >= SPECIAL_STEPS && rows.length > 0 && !specialTie(rows)) won.get(rows[0].n)!.push(AWARD_NAME[k]);
  }

  // the tables with the highest place choose first; equally high in several, the one fewer tables have so far
  const used = new Map<FeatKind, number>(), chosen = new Map<number, Feat>();
  const top = (n: number) => Math.min(Infinity, ...found.get(n)!.map((f) => f.rank));
  for (const n of [...ns].sort((a, b) => top(a) - top(b) || a - b)) {
    const g = good.get(n);
    let best = found.get(n)!.filter((f) => f.rank === top(n)).sort((a, b) => (used.get(a.kind) ?? 0) - (used.get(b.kind) ?? 0))[0];
    if (g && (!best || (best.rank > FEAT_TOP && g.rank < best.rank)))
      best = { n, name: nameOf(s, n), kind: "good", rank: g.rank, tied: false, v: g.v, prompt: g.prompt, won: [] };
    best ??= { n, name: nameOf(s, n), kind: "none", rank: 0, tied: false, v: 0, won: [] };
    used.set(best.kind, (used.get(best.kind) ?? 0) + 1);
    chosen.set(n, { ...best, won: won.get(n)! });
  }
  return {
    list: ns.map((n) => chosen.get(n)!),
    totals: {
      tables: ns.filter((n) => played.some(({ r }) => n in r.answers)).length,
      questions: played.length,
      exact: [...exact.values()].reduce((x, y) => x + y, 0),
    },
  };
}

export function currentQuestion(s: GameState): Question | null {
  return s.questions.find((q) => q.id === s.qid) ?? null;
}

export function average(values: number[]): number | null {
  if (values.length === 0) return null;
  return Math.round((values.reduce((a, b) => a + b, 0) / values.length) * 10) / 10;
}

// ---- messages ----

export type TableMsg =
  | { t: "name"; name: string }
  | { t: "move"; v: number }
  | { t: "submit"; v: number }
  | { t: "unsubmit" }
  | { t: "type"; text: string } // a free-input answer being typed; the last one counts at time-up
  | { t: "submitText"; text: string };

export type AdminMsg =
  | { t: "start"; qid: string }
  | { t: "close" }
  | { t: "judge"; qid: string; n: number; right: boolean } // a free question, once closed: this table's answer is right (or wrong) whatever the keywords say
  | { t: "reveal" }
  | { t: "scores" }
  | { t: "lobby" }
  | { t: "howto"; step: number } // show あそびかた slide 1〜HOWTO_STEPS
  | { t: "kickoff" } // 「ここから本番！」
  | { t: "finale" } // the "全問終了" screen; phones wait for the results
  | { t: "finaleNext" } // the next podium place
  | { t: "special"; id: string | null; kind?: Award } // make this question the 特別賞 (or 島耕作特別賞) question (null: none)
  | { t: "specialNext"; kind?: Award } // 特別賞 (or 島耕作特別賞): the next step, after the podium
  | { t: "specialAdjust"; n: number; delta: number; kind?: Award } // tie-break: change a table's 特別賞 miss
  | { t: "credits"; on: boolean } // the ending, after every place is named: what each table did best
  | { t: "demo"; tables: number[] } // デモモード: these tables are there without a phone (all of them, again every few seconds; [] ends it)
  | { t: "demoAnswer"; n: number; m: TableMsg } // what one of them sends; dropped if the table has a phone after all
  | { t: "gift" } // show the 賞品 of what was just announced (giftNow)
  | { t: "drumStop" } // stop the drumroll and name the place (or the 特別賞 winner)
  | { t: "addTime"; seconds: number }
  | { t: "settings"; title?: string; tableCount?: number; hideTotals?: boolean; prize?: string; shimaPrize?: string; placePrizes?: Partial<Record<1 | 2 | 3, string>>; givers?: Partial<Record<Award, string>> }
  | { t: "rename"; n: number; name: string }
  | { t: "adjust"; n: number; delta: number }
  | { t: "setScore"; n: number; score: number }
  | { t: "questions"; questions: QuestionInput[] }
  | { t: "addQuestion"; question: QuestionInput }
  | { t: "updateQuestion"; id: string; question: QuestionInput }
  | { t: "bulk"; seconds?: number; worth?: number } // set one of them on every question bulkHits picks
  | { t: "deleteQuestion"; id: string }
  | { t: "moveQuestion"; id: string; by: number } // by -1: one place up, 1: one place down
  | { t: "reset" };

const CLOSED = "回答の受付は終了しました";

// Whether まとめて変更 touches a question: only ones still to be played, so scores already out stay right.
// 配点 is for counted dial questions (a free question's worth is what a right answer takes off).
export const bulkHits = (q: Question, what: "seconds" | "worth", used: boolean) =>
  !used && (what === "seconds" || (!isFree(q) && !q.practice));

// Each apply* mutates the state and returns an error message to show the sender, or nothing.
export function applyTable(s: GameState, n: number, m: TableMsg, now: number): string | undefined {
  switch (m?.t) {
    case "name":
      setName(s, n, m.name);
      return;
    case "type":
    case "submitText": {
      const q = currentQuestion(s);
      if (s.phase !== "open" || !q || now > s.deadline + GRACE_MS) return CLOSED;
      if (!isFree(q)) return "この問題はダイヤルで答えます";
      if (typeof m.text !== "string") return "回答が読み取れませんでした";
      if (m.t === "type" && s.answers[n]?.submitted) return; // locked until "修正する"
      const text = clean(m.text, MAX_TEXT);
      if (!text) {
        if (m.t === "submitText") return "回答を入力してください";
        delete s.answers[n];
        return;
      }
      s.answers[n] = m.t === "submitText" ? { v: 0, submitted: true, text, at: sentAt(s.answers[n], now) } : { v: 0, submitted: false, text };
      return;
    }
    case "move":
    case "submit": {
      const q = currentQuestion(s);
      if (s.phase !== "open" || !q || now > s.deadline + GRACE_MS) return CLOSED;
      if (isFree(q)) return "この問題は文字で答えます";
      if (typeof m.v !== "number" || !Number.isFinite(m.v)) return "回答が読み取れませんでした";
      const v = snap(scaleOf(q), m.v);
      if (m.t === "move" && s.answers[n]?.submitted) return; // locked until "修正する"
      s.answers[n] = m.t === "submit" ? { v, submitted: true, at: sentAt(s.answers[n], now) } : { v, submitted: false };
      return;
    }
    case "unsubmit": {
      if (s.phase !== "open" || now > s.deadline) return CLOSED;
      const a = s.answers[n];
      if (a) {
        a.submitted = false;
        delete a.at;
      }
      return;
    }
  }
  return "不明な操作です";
}

export function applyAdmin(s: GameState, m: AdminMsg, now: number): string | undefined {
  switch (m?.t) {
    case "start": {
      const q = s.questions.find((q) => q.id === m.qid);
      if (!q) return "問題が見つかりません";
      s.phase = "open";
      s.qid = q.id;
      s.startedAt = now;
      s.deadline = now + clampInt(q.seconds, MIN_SECONDS, MAX_SECONDS) * 1000;
      s.answers = {};
      delete s.judged?.[q.id];
      return;
    }
    case "judge": {
      const q = currentQuestion(s);
      // a late click must not land on the next question
      if (!q || q.id !== m.qid || !isFree(q) || (s.phase !== "closed" && s.phase !== "reveal")) return "判定は、自由回答の問題を締め切ったあとに変えられます";
      const r = s.phase === "reveal" ? s.results[q.id] : undefined;
      const text = r ? r.texts?.[m.n] : s.answers[m.n]?.text;
      if (text === undefined) return "このテーブルは回答していません";
      const judged = { ...s.judged?.[q.id] };
      if (!!m.right === isCorrectText(q.answer!, text)) delete judged[m.n];
      else judged[m.n] = !!m.right;
      s.judged = { ...s.judged, [q.id]: judged };
      if (r) r.points = scoreRound(s, q, r.answers, r.texts, q.avg ? (r.minus ?? 0) : q.worth);
      return;
    }
    case "close":
      if (s.phase !== "open") return "回答受付中ではありません";
      s.phase = "closed";
      return;
    case "reveal": {
      if (s.phase === "open") s.phase = "closed";
      const q = currentQuestion(s);
      if (s.phase !== "closed" || !q) return "締め切ったあとに発表できます";
      const answers: Record<number, number> = {};
      const texts: Record<number, string> = {};
      const at: Record<number, number> = {};
      for (const [key, a] of Object.entries(s.answers)) {
        answers[Number(key)] = a.v;
        if (a.text !== undefined) texts[Number(key)] = a.text;
        if (a.submitted && a.at !== undefined) at[Number(key)] = a.at;
      }
      // re-running a question replaces its earlier result
      const sent = { startedAt: s.startedAt, at };
      const minus = isFree(q) && q.avg ? averageTotal(s, q.id) : q.worth;
      s.results[q.id] = isFree(q)
        ? { answers, points: scoreRound(s, q, answers, texts, minus), texts, ...(q.avg ? { minus } : {}), ...sent }
        : { answers, points: scoreRound(s, q, answers), ...sent };
      s.played = [...playedOrder(s).filter((id) => id !== q.id), q.id];
      s.phase = "reveal";
      return;
    }
    case "scores":
      s.phase = "scores";
      return;
    case "lobby":
      s.phase = "lobby";
      return;
    case "howto":
      if (s.phase === "open" || s.phase === "closed") return "出題中です。締め切ってから進めてください";
      s.phase = "howto";
      s.howto = clampInt(m.step, 1, HOWTO_STEPS);
      return;
    case "kickoff":
      if (s.phase === "open" || s.phase === "closed") return "出題中です。締め切ってから進めてください";
      s.phase = "kickoff";
      return;
    case "finale":
      s.phase = "finale";
      s.shown = 0;
      s.specialStep = 0;
      s.shimaStep = 0;
      delete s.gift;
      delete s.drum;
      delete s.credits;
      return;
    case "special": {
      const k = m.kind ?? "special";
      const name = AWARD_NAME[k];
      if (m.id === null) {
        for (const q of s.questions) delete q[k];
        s[STEP_KEY[k]] = 0;
        return;
      }
      const q = s.questions.find((x) => x.id === m.id);
      if (!q) return "問題が見つかりません";
      if (isFree(q)) return `${name}はダイヤルで答える問題にしてください`;
      if (q.practice) return `練習問題は${name}にできません`;
      const other: Award = k === "special" ? "shima" : "special";
      if (q[other]) return `この問題はもう${AWARD_NAME[other]}の問題です`;
      for (const x of s.questions) delete x[k];
      q[k] = true;
      return;
    }
    case "specialNext": {
      const k = m.kind ?? "special";
      const name = AWARD_NAME[k];
      if (s.drum != null) return "ドラムロール中です。先に「ドラムロールを止める」を押してください";
      if (k === "shima" && (s.phase !== "finale" || !beforeLast(s))) return "島耕作特別賞は、1位を発表する直前に発表できます";
      if (k === "special" && (s.phase !== "finale" || placesNamed(s) < podium(s).length)) return "1位を発表したあとに発表できます";
      const rows = specialRows(s, k);
      if (rows.length === 0) return noWinner(k, !!s.results[specialQuestion(s, k)?.id ?? ""]);
      const step = awardStep(s, k);
      if (step >= SPECIAL_STEPS) return `${name}は発表しました`;
      if (step === SPECIAL_STEPS - 1 && specialTie(rows)) return `${name}が同点です。調整してから発表してください`;
      s[STEP_KEY[k]] = step + 1;
      delete s.credits;
      delete s.gift;
      if (step + 1 === SPECIAL_STEPS) s.drum = now;
      return;
    }
    case "credits": {
      if (!m.on) {
        delete s.credits;
        return;
      }
      if (s.phase !== "finale" || placesNamed(s) < podium(s).length) return "エンディングは、1位を発表したあとに流せます";
      if (s.drum != null) return "ドラムロール中です。先に「ドラムロールを止める」を押してください";
      s.credits = now;
      delete s.gift;
      return;
    }
    case "gift":
      if (!giftNow(s)) return "いま発表できる賞品はありません";
      s.gift = true;
      return;
    case "drumStop": {
      if (s.phase !== "finale" || s.drum == null) return "ドラムロールは鳴っていません";
      if (now - s.drum < DRUM_MIN_MS) return "ドラムロールが始まったばかりです。もう少し待ってから止めてください";
      delete s.drum;
      return;
    }
    case "specialAdjust": {
      if (!tableNumbers(s).includes(m.n)) return "そのテーブルはありません";
      if (typeof m.delta !== "number" || !Number.isFinite(m.delta)) return "数字が読み取れませんでした";
      const key = ADJUST_KEY[m.kind ?? "special"];
      const adjust = { ...(s[key] ?? {}) };
      const v = round6((adjust[m.n] ?? 0) + m.delta);
      if (v === 0) delete adjust[m.n];
      else adjust[m.n] = v;
      s[key] = adjust;
      return;
    }
    case "finaleNext": {
      if (s.phase !== "finale") return "最終結果発表の画面ではありません";
      const total = podium(s).length;
      if (s.drum != null) return "ドラムロール中です。先に「ドラムロールを止める」を押してください";
      if ((s.shown ?? 0) >= total) return "すべての順位を発表しました";
      if (beforeLast(s) && specialRows(s, "shima").length > 0 && awardStep(s, "shima") < SPECIAL_STEPS)
        return "先に島耕作特別賞を発表してください";
      s.shown = (s.shown ?? 0) + 1;
      s.drum = now;
      delete s.gift;
      return;
    }
    case "addTime":
      if (s.phase !== "open") return "回答受付中ではありません";
      s.deadline = Math.max(s.deadline, now) + clampInt(m.seconds, 1, 600) * 1000;
      return;
    case "settings":
      if (m.tableCount !== undefined && tableCountLocked(s))
        return "ゲームが始まったあとはテーブル数を変えられません（ゲームをリセットすると変えられます）";
      if (m.title !== undefined) s.title = clean(m.title, 40) || s.title;
      if (m.tableCount !== undefined) s.tableCount = clampInt(m.tableCount, 1, MAX_TABLES);
      if (m.hideTotals !== undefined) s.hideTotals = !!m.hideTotals;
      if (m.prize !== undefined) s.prize = clean(m.prize, 40);
      if (m.shimaPrize !== undefined) s.shimaPrize = clean(m.shimaPrize, 40);
      if (m.placePrizes) s.placePrizes = { 1: clean(m.placePrizes[1], 40), 2: clean(m.placePrizes[2], 40), 3: clean(m.placePrizes[3], 40) };
      if (m.givers) s.givers = { special: clean(m.givers.special, 40), shima: clean(m.givers.shima, 40) };
      return;
    case "rename":
      setName(s, m.n, m.name);
      return;
    case "adjust":
      s.adjust[m.n] = (s.adjust[m.n] ?? 0) + clampInt(m.delta, -100, 100);
      return;
    case "setScore": {
      // Sets the table's total by changing its manual adjustment, against the latest results.
      if (typeof m.score !== "number" || !Number.isFinite(m.score)) return "点数が読み取れませんでした";
      if (!tableNumbers(s).includes(m.n)) return "そのテーブルはありません";
      const target = round1(Math.min(Math.max(m.score, -100000), 100000));
      s.adjust[m.n] = round1((s.adjust[m.n] ?? 0) + target - scoreOf(s, m.n));
      return;
    }
    case "questions": {
      if (s.phase === "open" || s.phase === "closed") return "出題中は問題を差し替えられません";
      if (!Array.isArray(m.questions)) return "問題が1つもありません";
      const questions = m.questions.filter((q) => q && typeof q === "object").slice(0, MAX_QUESTIONS);
      if (questions.length === 0) return "問題が1つもありません";
      setQuestions(s, questions);
      return;
    }
    case "addQuestion": {
      if (s.questions.length >= MAX_QUESTIONS) return `問題は${MAX_QUESTIONS}問までです`;
      const q = checkQuestion(m.question);
      if (typeof q === "string") return q;
      s.questions.push(makeQuestion(s, q));
      return;
    }
    case "updateQuestion": {
      const old = s.questions.find((q) => q.id === m.id);
      if (!old) return "問題が見つかりません";
      if (isLive(s, old.id)) return "出題中の問題は変更できません";
      const q = checkQuestion(m.question);
      if (typeof q === "string") return q;
      const fresh = makeQuestion(s, q, old.id);
      Object.assign(old, fresh);
      if (!fresh.comment) delete old.comment;
      if (fresh.step === undefined) delete old.step;
      if (fresh.color === undefined) delete old.color;
      if (fresh.answer === undefined) delete old.answer;
      if (!fresh.practice) delete old.practice;
      if (!fresh.avg) delete old.avg;
      if (old.special && (isFree(old) || old.practice)) delete old.special;
      if (old.shima && (isFree(old) || old.practice)) delete old.shima;
      // A question that was already revealed is scored again against its new answer.
      const r = s.results[old.id];
      if (r) {
        const minus = isFree(old) && old.avg ? (r.minus ?? averageTotal(s, old.id)) : old.worth;
        r.points = scoreRound(s, old, r.answers, r.texts, minus);
        if (isFree(old) && old.avg) r.minus = minus;
        else delete r.minus;
      }
      return;
    }
    case "bulk": {
      const what = m.seconds !== undefined ? "seconds" : "worth";
      const v = m[what];
      if (what === "seconds" ? !(Number.isInteger(v) && v! >= MIN_SECONDS && v! <= MAX_SECONDS) : !worthOk(v))
        return what === "seconds" ? `所要時間は${MIN_SECONDS}〜${MAX_SECONDS}秒の整数にしてください` : `配点は1〜${MAX_WORTH}の整数にしてください`;
      const hits = s.questions.filter((q) => bulkHits(q, what, !!s.results[q.id] || isLive(s, q.id)));
      if (hits.length === 0) return "変更できる未出題の問題がありません";
      for (const q of hits) q[what] = v!;
      return;
    }
    case "moveQuestion": {
      const i = s.questions.findIndex((q) => q.id === m.id);
      if (i < 0) return "問題が見つかりません";
      // The phones show the open question's number, so the order holds still during a round.
      if (s.phase === "open" || s.phase === "closed") return "出題中は並べ替えられません";
      const j = i + Math.sign(Number(m.by) || 0);
      if (j < 0 || j >= s.questions.length || j === i) return;
      const [q] = s.questions.splice(i, 1);
      s.questions.splice(j, 0, q);
      return;
    }
    case "deleteQuestion": {
      const i = s.questions.findIndex((q) => q.id === m.id);
      if (i < 0) return "問題が見つかりません";
      if (isLive(s, m.id)) return "出題中の問題は削除できません";
      s.questions.splice(i, 1);
      delete s.results[m.id];
      delete s.judged?.[m.id];
      s.played = (s.played ?? []).filter((id) => id !== m.id);
      if (s.qid === m.id) {
        s.qid = null;
        s.answers = {};
        if (s.phase === "reveal") s.phase = "lobby";
      }
      return;
    }
    case "reset":
      Object.assign(s, {
        names: {},
        adjust: {},
        results: {},
        judged: {},
        played: [],
        phase: "lobby",
        qid: null,
        startedAt: 0,
        deadline: 0,
        answers: {},
        shown: 0,
        specialStep: 0,
        specialAdjust: {},
        shimaStep: 0,
        shimaAdjust: {},
        gift: false,
      } satisfies Partial<GameState>);
      return;
  }
  return "不明な操作です";
}

// The table count can only change before the game starts: no question has a result (the practice one included)
// and no round or later screen is showing.
export function tableCountLocked(s: GameState): boolean {
  return Object.keys(s.results).length > 0 || !(s.phase === "lobby" || s.phase === "howto" || s.phase === "kickoff");
}

// Revealed question ids, oldest first. State saved before `played` existed falls back to the results' order.
function playedOrder(s: GameState): string[] {
  const known = (s.played ?? []).filter((id) => s.results[id]);
  return [...known, ...Object.keys(s.results).filter((id) => !known.includes(id))];
}

// The same, without practice questions: the ones that count. Results of questions replaced by a
// new import stay counted, so loading a new list mid-game keeps the scores.
function scoredOrder(s: GameState): string[] {
  const practice = new Set(s.questions.filter((q) => q.practice).map((q) => q.id));
  return playedOrder(s).filter((id) => !practice.has(id));
}

// Called by the Worker's alarm when the clock runs out.
export function closeIfExpired(s: GameState, now: number): boolean {
  if (s.phase !== "open" || now < s.deadline) return false;
  s.phase = "closed";
  return true;
}

function setQuestions(s: GameState, questions: QuestionInput[]) {
  s.questions = questions.map((q) => makeQuestion(s, q));
  if (!currentQuestion(s)) s.qid = null;
}

function makeQuestion(s: GameState, q: QuestionInput, id = `q${s.nextId++}`): Question {
  if (isFree(q)) {
    return {
      id,
      prompt: clean(q.prompt, 80),
      left: "",
      right: "",
      target: 0,
      answer: clean(q.answer, MAX_TEXT),
      ...(q.comment ? { comment: clean(q.comment, 160) } : {}),
      seconds: clampInt(q.seconds ?? DEFAULT_SECONDS, MIN_SECONDS, MAX_SECONDS),
      worth: worthOk(q.worth) ? q.worth : DEFAULT_WORTH,
      ...(q.avg === true || q.worth === undefined ? { avg: true } : {}),
      ...(q.practice ? { practice: true } : {}),
    };
  }
  const left = clean(q.left, 24);
  const right = clean(q.right, 24);
  const r = rangeOf(left, right);
  const lo = Math.min(r.min, r.max);
  const hi = Math.max(r.min, r.max);
  const color = q.color ? parseColor(q.color)?.hex : undefined;
  const at = color ? colorTarget({ left, right, step: q.step, color }) : null;
  const target = at ?? (typeof q.target === "number" && Number.isFinite(q.target) ? q.target : (lo + hi) / 2);
  return {
    id,
    prompt: clean(q.prompt, 80),
    left,
    right,
    target: round6(Math.min(hi, Math.max(lo, target))),
    ...(q.comment ? { comment: clean(q.comment, 160) } : {}),
    seconds: clampInt(q.seconds ?? DEFAULT_SECONDS, MIN_SECONDS, MAX_SECONDS),
    worth: worthOk(q.worth) ? q.worth : DEFAULT_WORTH,
    ...(stepOk(q.step, r.max - r.min, r.unit) ? { step: round6(q.step) } : {}),
    ...(color && at !== null ? { color } : {}),
    ...(q.practice ? { practice: true } : {}),
  };
}

function worthOk(w: unknown): w is number {
  return typeof w === "number" && Number.isInteger(w) && w >= 1 && w <= MAX_WORTH;
}

// What is wrong with a question's answer, worth, step or time, or null. Shared
// by the admin form and the spreadsheet import, which add where the problem is.
export function questionProblem(q: QuestionInput): string | null {
  if (isFree(q)) {
    if (answerKeywords(q.answer ?? "").length === 0) return "正解とみなす言葉を入れてください";
    if (!q.avg && q.worth !== undefined && !worthOk(q.worth)) return "配点は1以上の整数にしてください";
    if (q.seconds !== undefined && !(Number.isInteger(q.seconds) && q.seconds >= MIN_SECONDS && q.seconds <= MAX_SECONDS)) {
      return `回答時間は${MIN_SECONDS}〜${MAX_SECONDS}秒の整数にしてください`;
    }
    return null;
  }
  const r = rangeOf(q.left ?? "", q.right ?? "");
  const lo = Math.min(r.min, r.max);
  const hi = Math.max(r.min, r.max);
  const width = hi - lo;
  if (colorEnds(q.left ?? "", q.right ?? "")) {
    if (q.color !== undefined) {
      if (!parseColor(q.color)) return "正解の色が読めません。#BC002D や rgb(188,0,45) の形で書いてください";
      if (colorTarget({ left: q.left, right: q.right, color: q.color }) === null) {
        return "正解の色は左と右の間の明るさにしてください";
      }
    } else if (typeof q.target !== "number" || !Number.isFinite(q.target) || q.target < 0 || q.target > 100) {
      return "正解は色コード（#BC002D など）か0〜100の数字にしてください";
    }
  } else if (!!parseDate(q.left ?? "") !== !!parseDate(q.right ?? "")) {
    return "日付の問題は、左と右の両方を「1990年1月1日」のような日付にしてください";
  } else if (typeof q.target !== "number" || !Number.isFinite(q.target) || q.target < lo || q.target > hi) {
    return isDateUnit(r.unit)
      ? `正解は${formatValue(lo, r.unit)}〜${formatValue(hi, r.unit)}の日付にしてください`
      : `正解は${formatValue(lo, r.unit)}〜${formatValue(hi, r.unit)}の数字にしてください`;
  }
  if (q.worth !== undefined && !worthOk(q.worth)) return "配点は1以上の整数にしてください";
  if (q.step !== undefined && !stepOk(q.step, width, r.unit)) {
    const finest = isDateUnit(r.unit) ? Math.max(1, Math.ceil(width / MAX_STEPS)) : round6(width / MAX_STEPS);
    return `針の刻みは${formatStep(finest, r.unit)}〜${formatStep(width, r.unit)}の${isDateUnit(r.unit) ? "整数" : "数字"}にしてください（空欄なら${formatStep(defaultStep(width, r.unit), r.unit)}）`;
  }
  if (q.seconds !== undefined && !(Number.isInteger(q.seconds) && q.seconds >= MIN_SECONDS && q.seconds <= MAX_SECONDS)) {
    return `回答時間は${MIN_SECONDS}〜${MAX_SECONDS}秒の整数にしてください`;
  }
  return null;
}

// A question typed on the admin page: say what is wrong instead of guessing.
function checkQuestion(q: QuestionInput): QuestionInput | string {
  if (!q || typeof q !== "object") return "問題が読み取れませんでした";
  if (!clean(q.prompt, 80)) return "お題を入力してください";
  return questionProblem(q) ?? q;
}

// State saved before version 2 kept every target and answer on 0–100. A question
// whose labels now give it its own range has those moved onto that range.
export function migrate(s: GameState) {
  for (const q of s.questions) q.worth ??= DEFAULT_WORTH;
  if ((s.version ?? 1) < 2) {
    for (const q of s.questions) {
      const r = rangeOf(q.left, q.right);
      if (r.min === 0 && r.max === 100) continue;
      const conv = (v: number) => round6(r.min + (v / 100) * (r.max - r.min));
      q.target = conv(q.target);
      const res = s.results[q.id];
      if (res) for (const k of Object.keys(res.answers)) res.answers[Number(k)] = conv(res.answers[Number(k)]);
      if (s.qid === q.id) for (const a of Object.values(s.answers)) a.v = conv(a.v);
    }
  }
  // version 3 made the average the default for free questions: one still on the old default 100 takes it
  if ((s.version ?? 1) < 3) {
    for (const q of s.questions) if (isFree(q) && q.avg === undefined && q.worth === DEFAULT_WORTH) q.avg = true;
  }
  s.version = STATE_VERSION;
}

// The question being played right now can't change under the tables' hands.
function isLive(s: GameState, id: string): boolean {
  return s.qid === id && (s.phase === "open" || s.phase === "closed");
}

function setName(s: GameState, n: number, name: unknown) {
  const v = clean(name, 20);
  if (v) s.names[n] = v;
  else delete s.names[n];
}

function clean(v: unknown, max: number): string {
  return typeof v === "string" ? v.trim().slice(0, max) : "";
}

function clampInt(v: unknown, min: number, max: number): number {
  const x = typeof v === "number" && Number.isFinite(v) ? Math.round(v) : min;
  return Math.min(max, Math.max(min, x));
}

// ---- views sent to each kind of client ----

export type TableRow = {
  n: number;
  name: string;
  named: boolean; // it has sent a team name; one left empty counts, and is then 「テーブルn」
  online: boolean;
  answered: boolean; // pressed 回答 this round
  order?: number; // with answered: 1 for the first table to send this round
  score: number; // 0 while the totals are hidden (admin excepted)
  rank: number; // 0 while the totals are hidden (admin excepted)
};

export type View = {
  t: "state";
  now: number;
  title: string;
  phase: Phase;
  final: boolean; // every question has been revealed
  played: number; // counted questions revealed so far; scores mean nothing before the first
  secret: boolean; // the totals are hidden from the projector and the phones
  qid: string | null;
  qNo: number; // 0 for a practice question
  qCount: number; // counted questions only
  question: { prompt: string; left: string; right: string; scale: Scale; free: boolean; practice: boolean } | null;
  howto?: number; // the あそびかた slide, while phase is howto
  practiceNext?: boolean; // with howto: a practice question is still to be played
  maxScore: number; // every dial question's worth added up: the most a table can lose
  startedAt: number;
  deadline: number;
  tables: TableRow[]; // by table number
  // all tables' needles: admin always, projector once the round is closed
  answers?: { n: number; v: number; submitted: boolean; text?: string; at?: number }[];
  average?: number | null;
  // points = each table's score for this question (lower is better); ranks only cover tables that answered.
  // While the totals are hidden, a phone gets only its own points and rank.
  result?: {
    target: number;
    answer?: string; // a free-input question's keywords
    texts?: Record<number, string>; // a free-input question's answers (a phone gets only its own while the totals are hidden)
    judged?: Record<number, boolean>; // set by hand, over the keywords (a phone gets only its own while the totals are hidden)
    comment?: string;
    points: Record<number, number>;
    ranks: Record<number, number>;
    best: Extreme | null; // closest
    worst: Extreme | null; // farthest (もう一息)
    pittari?: 0 | 1; // the closest table was within PITTARI points: 1 ぴったり (exact), 0 EXCELLENT
  };
  me?: {
    n: number;
    name: string;
    hasName: boolean;
    answer: Answer | null;
    score: number;
    rank: number;
    band?: number; // 途中経過 while the totals are hidden: index into spread.bands
  };
  // the score graph, sent while the ranking is shown
  board?: Board;
  // 途中経過 while the totals are hidden: how far the tables are behind the top, without who is where;
  // left: main questions still to play, per: the most points one of them can make up
  spread?: Spread & { left: number; per: number };
  // the projector: the closest tables of every question played, in order (they were all announced at the time)
  wins?: { q: string; ns: number[] }[];
  // the finale: places revealed so far (3位 first); the admin gets every place
  // drumming: a drumroll is going (for the last place out, or for the 特別賞 winner); until it stops, the
  // last place's tables are left out for everyone but the admin
  // ranks: the places there are (3位 is missing when two tables share 2位), for the empty steps
  finale?: { total: number; shown: number; places: Place[]; drumming: boolean; ranks: number[]; gift?: { rank: number; text: string } };
  // 特別賞 on the projector, once the admin has started it after the podium
  // the ending: when it began (server time), what each table did best, and the whole room's numbers
  credits?: { at: number; feats: Feat[]; totals?: Totals };
  special?: AwardView;
  shima?: AwardView; // the 島耕作特別賞, just before 1位; gone once 1位's drumroll starts
  admin?: {
    questions: (Question & { done: boolean })[];
    tableCount: number;
    tableCountLocked: boolean;
    hideTotals: boolean;
    tokens: Record<number, string>;
    judged: Record<number, boolean>; // the current question's right or wrong set by hand
    results: Record<string, RoundResult>; // every revealed question, for looking back at who sent first
    prize: string;
    shimaPrize: string;
    placePrizes: Partial<Record<1 | 2 | 3, string>>;
    givers: Partial<Record<Award, string>>;
    gift: (Gift & { shown: boolean }) | null; // the 賞品 this step has
    // the 特別賞 question's closest tables (all of them, closest first), whether the first ones are tied,
    // and how far the announcement has gone
    special: AdminAward | null;
    shima: AdminAward | null; // the 島耕作特別賞's, the same way
    average: number; // every table's total averaged, leaving out the current question: what an avg free question would take off now
  };
};

// 特別賞 (or 島耕作特別賞) on the projector, once the admin has started it after the podium
export type AwardView = {
  step: number; // 1 title, 2 question, 3 winner
  prompt: string;
  target: string; // the 正解 as text: "15,960日"
  prize: string;
  giver: string; // who gave it; empty: not said
  intro: boolean; // step 1, and the 賞品 is being shown with its giver
  winner?: { n: number; name: string; miss: string }; // step 3, once its drumroll has stopped
  // step 3, when several tables are equally close: they fight during the drumroll. In the order of their numbers
  // until it stops, then the fastest (the winner) first, with the time each took to press 回答
  duel?: { n: number; name: string; sent?: string }[];
  drumming: boolean; // step 3, while the drumroll runs
};
export type AdminAward = { qid: string; played: boolean; step: number; step1: number; rows: (SpecialRow & { missText: string; sentText?: string })[]; tie: number[] | null };

export type Board = {
  lastQNo: number | null; // question number of the latest revealed question
  qNos: number[]; // question number of each entry in pts
  rows: {
    n: number;
    pts: number[]; // points per revealed question, oldest first
    adjust: number;
    prevRank: number | null; // rank before the latest question; null after only one
  }[];
};

export function buildBoard(s: GameState): Board {
  const order = scoredOrder(s);
  const last = order.at(-1);
  const rows = tableNumbers(s).map((n) => ({
    n,
    pts: order.map((id) => s.results[id].points[n] ?? 0),
    adjust: s.adjust[n] ?? 0,
    prevRank: null as number | null,
  }));
  if (order.length > 1) {
    const before = rows.map((r) => round1(scoreOf(s, r.n) - r.pts[r.pts.length - 1]));
    rows.forEach((r, i) => (r.prevRank = 1 + before.filter((b) => b < before[i]).length));
  }
  const qNo = (id: string) => mainQuestions(s).findIndex((q) => q.id === id) + 1;
  const lastIndex = last ? qNo(last) : 0;
  return { lastQNo: lastIndex > 0 ? lastIndex : null, qNos: order.map(qNo), rows };
}

// The phases with a question on screen. The others (lobby, howto, kickoff) send none.
const ROUND_PHASES: Phase[] = ["open", "closed", "reveal", "scores", "finale"];

export type Viewer =
  | { role: "screen" }
  | { role: "table"; n: number }
  | { role: "admin"; tokens: Record<number, string> };

export function buildView(s: GameState, viewer: Viewer, online: Set<number>, now: number): View {
  const q = currentQuestion(s);
  const ranks = new Map(standings(s).map((r) => [r.n, r]));
  const roundOver = s.phase === "closed" || s.phase === "reveal";
  const secret = totalsHidden(s);
  const hide = secret && viewer.role !== "admin";
  const played = scoredOrder(s);
  const spread = secret && played.length > 0 ? spreadOf([...ranks.values()]) : null;
  const sentAts: Record<number, number> = {};
  for (const [key, a] of Object.entries(s.answers)) if (a.submitted && a.at !== undefined) sentAts[Number(key)] = a.at;
  const arrival = new Map(arrivalOrder(sentAts).map((n, i) => [n, i + 1]));
  const view: View = {
    t: "state",
    now,
    title: s.title,
    phase: s.phase,
    final: allPlayed(s),
    played: played.length,
    secret,
    qid: q?.id ?? null,
    qNo: q ? questionNo(s, q) : 0,
    qCount: mainQuestions(s).length,
    question:
      q && ROUND_PHASES.includes(s.phase)
        ? { prompt: q.prompt, left: q.left, right: q.right, scale: scaleOf(q), free: isFree(q), practice: !!q.practice }
        : null,
    // a free-input question can only take points off, so it adds nothing to what a table can lose
    maxScore: mainQuestions(s).reduce((a, x) => a + (isFree(x) ? 0 : (x.worth ?? DEFAULT_WORTH)), 0),
    startedAt: s.startedAt,
    deadline: s.deadline,
    tables: tableNumbers(s).map((n) => ({
      n,
      name: nameOf(s, n),
      named: n in s.names,
      online: online.has(n),
      answered: !!s.answers[n]?.submitted,
      ...(arrival.has(n) ? { order: arrival.get(n) } : {}),
      score: hide ? 0 : (ranks.get(n)?.score ?? 0),
      rank: hide ? 0 : (ranks.get(n)?.rank ?? 0),
    })),
  };
  if (viewer.role === "admin" || (viewer.role === "screen" && roundOver)) {
    view.answers = Object.entries(s.answers).map(([n, a]) => ({
      n: Number(n),
      v: a.v,
      submitted: a.submitted,
      ...(a.text !== undefined ? { text: a.text } : {}),
      ...(a.at !== undefined ? { at: a.at } : {}),
    }));
    view.average = q && isFree(q) ? null : average(view.answers.map((a) => a.v));
  }
  if (viewer.role === "screen") {
    view.wins = played.map((id) => {
      const r = s.results[id], best = extremes(r)?.best;
      return { q: id, ns: !best || (r.texts && best.miss >= 0) ? [] : best.ns }; // a free question nobody got right has no winner
    });
  }
  if (s.phase === "reveal" && q) {
    const r = s.results[q.id];
    const ex = r ? extremes(r) : null;
    let points = r?.points ?? {};
    let roundRank = r ? roundRanks(r) : {};
    let texts = r?.texts;
    let judged = s.judged?.[q.id] ?? {};
    if (hide && viewer.role === "table") {
      const n = viewer.n;
      points = n in points ? { [n]: points[n] } : {};
      roundRank = n in roundRank ? { [n]: roundRank[n] } : {};
      texts = texts && n in texts ? { [n]: texts[n] } : texts && {};
      judged = n in judged ? { [n]: judged[n] } : {};
    }
    view.result = {
      target: q.target,
      ...(isFree(q) ? { answer: q.answer, texts: texts ?? {}, judged } : {}),
      comment: q.comment,
      points,
      ranks: roundRank,
      best: ex?.best ?? null,
      worst: ex?.worst ?? null,
    };
    const turn = pittariTurn(s, q.id);
    if (turn !== undefined) view.result.pittari = turn;
  }
  if (s.phase === "howto") {
    view.howto = clampInt(s.howto ?? 1, 1, HOWTO_STEPS);
    view.practiceNext = s.questions.some((x) => x.practice && !s.results[x.id]);
  }
  if (s.phase === "scores" && !hide) view.board = buildBoard(s);
  if (spread) {
    const rest = mainQuestions(s).filter((x) => !s.results[x.id]);
    const dials = rest.filter((x) => !isFree(x));
    view.spread = {
      gaps: spread.gaps,
      span: spread.span,
      width: spread.width,
      bands: spread.bands,
      left: rest.length,
      per: dials.length ? Math.max(...dials.map((x) => x.worth ?? DEFAULT_WORTH)) : 0,
    };
  }
  if (s.phase === "finale") {
    const places = podium(s);
    const shown = Math.min(s.shown ?? 0, places.length);
    const named = Math.min(placesNamed(s), places.length);
    const out = places.slice(0, shown).map((p, i) => (i < named ? p : { rank: p.rank, tables: p.tables.map(() => ({ n: 0, name: "", score: 0 })) }));
    view.finale = { total: places.length, shown, places: viewer.role === "admin" ? places : out, drumming: s.drum != null, ranks: places.map((p) => p.rank) };
    const gift = s.gift ? giftNow(s) : null;
    if (gift?.kind === "place") view.finale.gift = { rank: gift.rank, text: gift.text };
    // the 特別賞 leaves the projector for it
    const ending = s.credits != null;
    if (ending) {
      const f = viewer.role === "table" ? null : feats(s);
      view.credits = { at: s.credits!, feats: f?.list ?? [], ...(f ? { totals: f.totals } : {}) };
    }
    for (const k of ending ? [] : (["shima", "special"] as const)) {
      const sq = specialQuestion(s, k);
      const step = Math.min(awardStep(s, k), SPECIAL_STEPS);
      const rows = specialRows(s, k);
      if (!sq || step === 0 || rows.length === 0 || (k === "shima" && !shimaOn(s))) continue;
      const sc = scaleOf(sq);
      const v: AwardView = {
        step,
        prompt: sq.prompt,
        target: formatValue(sq.target, sc.unit),
        prize: prizeOf(s, k),
        giver: s.givers?.[k] ?? "",
        intro: gift?.kind === k,
        drumming: step >= 3 && s.drum != null,
      };
      const duel = step >= 3 ? specialDuel(rows) : null;
      if (duel) {
        const times = sentTexts(duel);
        v.duel = s.drum != null ? duel.map(({ n, name }) => ({ n, name })).sort((a, b) => a.n - b.n) : duel.map(({ n, name }, i) => ({ n, name, sent: times[i] }));
      }
      if (step >= 3 && s.drum == null) v.winner = { n: rows[0].n, name: rows[0].name, miss: formatStep(rows[0].miss, sc.unit) };
      view[k] = v;
    }
  }
  if (viewer.role === "table") {
    const n = viewer.n;
    view.me = {
      n,
      name: nameOf(s, n),
      hasName: n in s.names,
      answer: s.answers[n] ?? null,
      score: hide ? 0 : scoreOf(s, n),
      rank: hide ? 0 : (ranks.get(n)?.rank ?? 0),
    };
    if (spread) view.me.band = spread.bandOf[n];
  }
  if (viewer.role === "admin") {
    const gift = giftNow(s);
    view.admin = {
      questions: s.questions.map((x) => ({ ...x, done: !!s.results[x.id] })),
      tableCount: s.tableCount,
      tableCountLocked: tableCountLocked(s),
      hideTotals: s.hideTotals !== false,
      tokens: viewer.tokens,
      judged: (s.qid && s.judged?.[s.qid]) || {},
      results: s.results,
      prize: s.prize ?? DEFAULT_PRIZE,
      shimaPrize: s.shimaPrize ?? "",
      placePrizes: s.placePrizes ?? {},
      givers: s.givers ?? {},
      gift: gift && { ...gift, shown: !!s.gift },
      special: adminSpecial(s, "special"),
      shima: adminSpecial(s, "shima"),
      average: averageTotal(s, s.qid ?? undefined),
    };
  }
  return view;
}

function adminSpecial(s: GameState, k: Award): AdminAward | null {
  const q = specialQuestion(s, k);
  if (!q) return null;
  const unit = scaleOf(q).unit;
  const all = specialRows(s, k), times = sentTexts(specialDuel(all) ?? []);
  const rows = all.map((r, i) => ({ ...r, missText: formatStep(r.miss, unit), ...(times[i] ? { sentText: times[i] } : {}) }));
  return { qid: q.id, played: !!s.results[q.id], step: Math.min(awardStep(s, k), SPECIAL_STEPS), step1: scaleOf(q).step, rows, tie: specialTie(rows) };
}

// A band of 途中経過 as text: 「トップ〜+20点」 or 「+20〜+40点」.
export function bandLabel(b: Band): string {
  const f = (x: number) => String(Math.round(x * 10) / 10);
  return b.lo === 0 ? `トップ〜+${f(b.hi)}点` : `+${f(b.lo)}〜+${f(b.hi)}点`;
}

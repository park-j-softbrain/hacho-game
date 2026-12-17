import { colorEnds, parseColor } from "./color";
import {
  DAY,
  MAX_SECONDS,
  MIN_SECONDS,
  MONTH,
  type Question,
  type QuestionInput,
  dateValue,
  formatValue,
  halfWidth,
  isDateUnit,
  parseDate,
  questionProblem,
  rangeOf,
} from "./game";

// Loaded on first start. Replace them from the admin page (問題の読み込み).
export const SAMPLE_QUESTIONS: QuestionInput[] = [
  {
    prompt: "日本の国土のうち、森林の割合は？",
    left: "0%",
    right: "100%",
    target: 67,
    comment: "国土の約3分の2（約67%）が森林です",
  },
  {
    prompt: "地球の表面のうち、海の割合は？",
    left: "0%",
    right: "100%",
    target: 71,
    comment: "地球の表面の約71%が海です",
  },
  {
    prompt: "富士山の高さは？",
    left: "0m",
    right: "5,000m",
    target: 3776,
    comment: "剣ヶ峰の標高は3,776mです",
  },
  {
    prompt: "日本の国旗の赤い丸は、正確にはどんな赤？",
    left: "明るい赤 #FF9A9A",
    right: "暗い赤 #4A0012",
    target: 0,
    color: "#BC002D",
    comment: "法律では「紅色」とだけ決まっています。#BC002D はよく使われる値です",
  },
  {
    prompt: "（サンプル）社員アンケート：みんなは朝型？夜型？",
    left: "朝型",
    right: "夜型",
    target: 40,
    comment: "事前アンケートの平均を正解にしてください",
  },
  {
    prompt: "（サンプル）社長が好きなカレーの辛さは？",
    left: "甘口",
    right: "激辛",
    target: 70,
    comment: "社長に事前に聞いた答えを正解にしてください",
  },
];

export const TSV_HEADER = ["お題", "左", "右", "正解", "解説", "所要時間(秒)", "配点", "針の刻み"];

// Rows pasted from a spreadsheet (tab-separated) or CSV without quotes.
// With a header row (a cell reads お題), columns are found by name, in any order, and unknown columns
// (カテゴリ, ＃, メモ…) are ignored. Without one the fixed order is
// お題, 左, 右, 正解, 解説(任意), 所要時間(秒, 空なら60秒), 配点(空なら100), 針の刻み(空なら範囲の約1%).
// A free-input question's 配点 is what a right answer takes off; empty or 平均 takes the average of every table's total.
// 正解 and 針の刻み are in the question's own unit ("0m"〜"5,000m" なら 3776, 10).
// When 左 and 右 both hold a colour code ("明るい赤 #FF9A9A"), 正解 is a colour too.
// A JSON array also works.
// A カテゴリ column is read for one thing: a row whose カテゴリ contains 練習 is the practice question.
const HEADER_ALIASES: Record<string, string> = { 所要時間: "所要時間(秒)", 秒: "所要時間(秒)" };
const CATEGORY = "カテゴリ";

function headerName(cell: string): string {
  const n = cell.trim().replace(/（/g, "(").replace(/）/g, ")").replace(/\s+/g, "");
  return HEADER_ALIASES[n] ?? n;
}

export function parseQuestions(text: string): { questions: QuestionInput[] } | { error: string } {
  const body = text.trim();
  if (!body) return { error: "問題が空です" };
  if (body.startsWith("[")) return parseJson(body);

  const sep = body.includes("\t") ? "\t" : ",";
  const lines = body.split(/\r?\n/).map((line, i) => ({ i, cells: line.split(sep).map((c) => c.trim()), blank: !line.trim() }));
  const rows = lines.filter((l) => !l.blank);
  if (rows.length === 0) return { error: "問題が1つもありません" };

  // Column index (0-based) of each field, by header name or by the fixed order.
  const col = new Map<string, number>();
  const hasHeader = rows[0].cells.some((c) => headerName(c) === "お題");
  if (hasHeader) {
    for (const [idx, c] of rows[0].cells.entries()) {
      const name = headerName(c);
      if ((TSV_HEADER.includes(name) || name === CATEGORY) && !col.has(name)) col.set(name, idx);
    }
    const missing = ["お題", "左", "右", "正解"].filter((n) => !col.has(n));
    if (missing.length) return { error: `見出し行に ${missing.join("・")} の列がありません` };
  } else {
    for (const [idx, n] of TSV_HEADER.entries()) col.set(n, idx);
  }
  const num = (name: string) => `${name === "所要時間(秒)" ? "所要時間" : name}（${(col.get(name) ?? 0) + 1}列目）`;

  const questions: QuestionInput[] = [];
  let firstRow = true;
  for (const { i, cells } of rows) {
    const first = firstRow;
    firstRow = false;
    if (first && hasHeader) continue;
    const get = (name: string) => (col.has(name) ? (cells[col.get(name)!] ?? "") : "");
    const prompt = get("お題");
    const rawTarget = get("正解");
    const comment = get("解説");
    const rawSeconds = get("所要時間(秒)");
    const rawWorth = get("配点");
    const rawStep = get("針の刻み");
    const practice = /練習/.test(get(CATEGORY));
    const free = isFreeEnds(get("左"), get("右"));
    // 針の刻み「1月単位」「1年単位」 turns a day-by-day date dial into a month or year dial.
    const { left, right } = free ? { left: "", right: "" } : dateEndsFor(get("左"), get("右"), rawStep);
    const colorRow = !!colorEnds(left, right);
    const color = colorRow ? parseColor(rawTarget)?.hex : undefined;
    const target = free ? (rawTarget ? 0 : null) : color ? 0 : readTarget(rawTarget, left, right);
    // Without a header row, a first row whose 正解 is not a number is taken as a header and skipped.
    if (first && !hasHeader && target === null && !colorRow) continue;
    const at = `${i + 1}行目: `;
    if (!prompt) return { error: `${at}お題を入れてください` };
    if (!free && (!left || !right)) {
      return { error: `${at}左と右を入れてください（自由回答の問題は、左と右を空欄か x にします）` };
    }
    if (target === null) {
      const unit = rangeOf(left, right).unit;
      return {
        error: free
          ? `${at}${num("正解")}に、正解とみなす言葉を入れてください`
          : colorRow
            ? `${at}${num("正解")}を色コード（#BC002D など）か0〜100の数字で入れてください`
            : unit === DAY
              ? `${at}${num("正解")}を「1983年4月15日」のような日付で入れてください`
              : unit === MONTH
                ? `${at}${num("正解")}を「2019年10月」のような年月で入れてください`
                : `${at}${num("正解")}を数字で入れてください`,
      };
    }
    const seconds = toSeconds(rawSeconds);
    if (seconds === null) return { error: at + secondsError(num("所要時間(秒)")) };
    const avg = free && (!rawWorth || rawWorth.trim().startsWith("平均"));
    const worth = rawWorth && !avg ? toNumber(rawWorth) : undefined;
    if (worth === null) {
      return { error: `${at}${num("配点")}は1以上の整数にしてください（${free ? "空欄か「平均」なら全テーブルの合計の平均" : "空欄なら100"}）` };
    }
    const step = rawStep && !free ? toNumber(rawStep) : undefined;
    if (step === null) return { error: `${at}${num("針の刻み")}は数字にしてください（空欄なら範囲の約1%）` };
    if (free) {
      const q: QuestionInput = {
        prompt,
        left,
        right,
        target: 0,
        answer: rawTarget,
        ...(comment ? { comment } : {}),
        ...(seconds ? { seconds } : {}),
        ...(avg ? { avg } : worth !== undefined ? { worth } : {}),
        ...(practice ? { practice } : {}),
      };
      const problem = questionProblem(q);
      if (problem) return { error: at + problem };
      questions.push(q);
      continue;
    }
    const q: QuestionInput = {
      prompt,
      left,
      right,
      target,
      ...(color ? { color } : {}),
      ...(comment ? { comment } : {}),
      ...(seconds ? { seconds } : {}),
      ...(worth !== undefined ? { worth } : {}),
      ...(step !== undefined ? { step } : {}),
      ...(practice ? { practice } : {}),
    };
    const problem = questionProblem(q);
    if (problem) return { error: at + problem };
    questions.push(q);
  }
  if (questions.length === 0) return { error: "問題が1つもありません" };
  return { questions };
}

function parseJson(body: string): { questions: QuestionInput[] } | { error: string } {
  let rows: unknown;
  try {
    rows = JSON.parse(body);
  } catch {
    return { error: "JSONとして読み込めませんでした" };
  }
  if (!Array.isArray(rows) || rows.length === 0) return { error: "問題が1つもありません" };
  const questions: QuestionInput[] = [];
  for (const [i, r] of rows.entries()) {
    const color = colorEnds(String(r?.left ?? ""), String(r?.right ?? "")) ? parseColor(String(r?.target ?? ""))?.hex : undefined;
    const target = color ? 0 : toNumber(String(r?.target ?? ""));
    if (!r?.prompt || !r?.left || !r?.right || target === null) {
      return { error: `${i + 1}問目: prompt・left・right・target が必要です` };
    }
    const seconds = toSeconds(String(r.seconds ?? ""));
    if (seconds === null) return { error: `${i + 1}問目: seconds は${MIN_SECONDS}〜${MAX_SECONDS}の整数にしてください` };
    const q: QuestionInput = {
      prompt: r.prompt,
      left: r.left,
      right: r.right,
      target,
      ...(color ? { color } : {}),
      ...(r.comment ? { comment: r.comment } : {}),
      ...(seconds ? { seconds } : {}),
      ...(r.worth != null ? { worth: Number(r.worth) } : {}),
      ...(r.step != null ? { step: Number(r.step) } : {}),
      ...(r.practice ? { practice: true } : {}),
    };
    const problem = questionProblem(q);
    if (problem) return { error: `${i + 1}問目: ${problem}` };
    questions.push(q);
  }
  return { questions };
}

const secondsError = (label: string) => `${label}は${MIN_SECONDS}〜${MAX_SECONDS}秒の整数にしてください（空欄なら60秒）`;

// A free-input question leaves both ends blank, or writes x (or ×, -) in them.
function isFreeEnds(left: string, right: string): boolean {
  const blank = (v: string) => /^[xX×✕\-ー―]?$/.test(v.trim());
  return blank(left) && blank(right);
}

// Date ends with a 針の刻み in months or years ("1月単位", "1か月", "1年") drop the finer part,
// so "1990年1月1日" becomes "1990年1月" or "1990年". Other ends come back as they are.
function dateEndsFor(left: string, right: string, rawStep: string): { left: string; right: string } {
  const a = parseDate(left);
  const b = parseDate(right);
  if (!a || !b) return { left, right };
  const step = halfWidth(rawStep);
  if (/年/.test(step)) return { left: `${a.y}年`, right: `${b.y}年` };
  if (/月/.test(step)) return { left: `${a.y}年${a.m}月`, right: `${b.y}年${b.m}月` };
  return { left, right };
}

// The 正解 as written, on this question's dial: a date on a date dial ("1983年4月15日"),
// a year on a year dial made from dates ("2019年10月" -> 2019), else a number ("3,776m", "75%").
export function readTarget(raw: string, left: string, right: string): number | null {
  const unit = rangeOf(left, right).unit;
  if (isDateUnit(unit)) return dateValue(raw, unit);
  return parseDate(raw)?.y ?? toNumber(raw);
}

// Accepts "45", "45秒", "45s" and full-width digits. Blank gives 0 (use the default); bad input gives null.
function toSeconds(raw: string): number | null {
  const s = halfWidth(raw).replace(/(秒|sec|s|\s)/gi, "");
  if (!s) return 0;
  if (!/^\d+$/.test(s)) return null;
  const v = Number(s);
  return v >= MIN_SECONDS && v <= MAX_SECONDS ? v : null;
}

// Accepts "3776", "3,776", "3776m", "75%", "-12.5℃" and full-width digits; the unit is ignored.
function toNumber(raw: string): number | null {
  const m = /^([-+]?\d[\d,]*(?:\.\d+)?)/.exec(halfWidth(raw).replace(/\s/g, ""));
  if (!m) return null;
  const v = Number(m[1].replace(/,/g, ""));
  return Number.isFinite(v) ? v : null;
}

export function toTsv(questions: Question[]): string {
  const rows = questions.map((q) => [
    q.prompt,
    q.left,
    q.right,
    q.answer ?? q.color ?? (isDateUnit(rangeOf(q.left, q.right).unit) ? formatValue(q.target, rangeOf(q.left, q.right).unit) : String(q.target)),
    q.comment ?? "",
    String(q.seconds),
    q.avg ? "平均" : String(q.worth),
    q.step !== undefined ? String(q.step) : "",
    q.practice ? "練習問題" : "",
  ]);
  return [[...TSV_HEADER, CATEGORY], ...rows].map((r) => r.join("\t")).join("\n");
}

import { describe, expect, it } from "vitest";
import {
  DEFAULT_PRIZE,
  answerShown,
  scoreOf,
  DAY,
  formatStep,
  gotRight,
  isCorrectText,
  isoDate,
  MONTH,
  parseDate,
  questionProblem,
  rangeOf,
  applyAdmin,
  DRUM_MIN_MS,
  applyTable,
  buildView,
  closeIfExpired,
  formatValue,
  GRACE_MS,
  bandLabel,
  bandWidth,
  spreadOf,
  initialState,
  migrate,
  missPenalty,
  placesNamed,
  podium,
  pointsFor,
  scaleOf,
  snap,
  tableCountLocked,
  arrivalOrder,
  feats,
  roundRanks,
  standings,
  type GameState,
  sentTexts,
  specialTie,
} from "../shared/game";
import { parseQuestions, toTsv } from "../shared/questions";
import { endLabel, parseColor } from "../shared/color";

const Q = [
  { prompt: "森林の割合", left: "0%", right: "100%", target: 75.5, comment: "約3分の2" },
  { prompt: "朝型？夜型？", left: "朝型", right: "夜型", target: 40 },
];

function started(now = 0): GameState {
  const s = initialState(Q);
  s.tableCount = 3;
  expect(applyAdmin(s, { t: "start", qid: s.questions[0].id }, now)).toBeUndefined();
  return s;
}

describe("scoring", () => {
  it("scores the distance from the target, and the worst possible miss for no answer", () => {
    const q = { left: "ナシ", right: "アリ", target: 75.5, worth: 100 };
    expect(pointsFor(q, 75.5)).toBe(0);
    expect(pointsFor(q, 75)).toBe(0.5);
    expect(pointsFor(q, 64)).toBe(11.5);
    expect(pointsFor({ ...q, target: 0.3 }, 0.1)).toBe(0.2); // no floating-point tails
    expect(missPenalty(q)).toBe(75.5);
    expect(missPenalty({ ...q, target: 40 })).toBe(60);
  });

  it("scores the miss as a share of the question's range, times its worth", () => {
    const fuji = { left: "0m", right: "5,000m", target: 2700, worth: 100 };
    expect(pointsFor(fuji, 2750)).toBe(1); // |2700 − 2750| × 100 ÷ 5000
    expect(pointsFor({ ...fuji, worth: 200 }, 2750)).toBe(2);
    expect(missPenalty(fuji)).toBe(54); // the farther end, 0m
    expect(pointsFor({ left: "-30℃", right: "40℃", target: 12, worth: 70 }, 2)).toBe(10);
  });

  it("reads the dial's range, unit and step from the end labels", () => {
    expect(scaleOf({ left: "0m", right: "5,000m" })).toEqual({ min: 0, max: 5000, unit: "m", step: 50 });
    expect(scaleOf({ left: "0m", right: "5000m", step: 10 })).toEqual({ min: 0, max: 5000, unit: "m", step: 10 });
    expect(scaleOf({ left: "0%", right: "100%", step: 0.2 })).toEqual({ min: 0, max: 100, unit: "%", step: 0.2 });
    expect(scaleOf({ left: "1900年", right: "2025年" })).toEqual({ min: 1900, max: 2025, unit: "年", step: 1 });
    expect(scaleOf({ left: "−30℃", right: "４０℃" })).toEqual({ min: -30, max: 40, unit: "℃", step: 0.5 });
    expect(scaleOf({ left: "ナシ", right: "アリ" })).toEqual({ min: 0, max: 100, unit: "", step: 1 });
    expect(scaleOf({ left: "0m", right: "5000m", step: 0.001 }).step).toBe(50); // finer than 1/1,000,000 of the range: the default
    expect(scaleOf({ left: "0日", right: "20,000日", step: 1 }).step).toBe(1); // one by one across 20,000
    expect(scaleOf({ left: "0日", right: "1,000,000日", step: 1 }).step).toBe(1); // and across a million
    const fuji = scaleOf({ left: "0m", right: "5000m", step: 10 });
    expect(snap(fuji, 2746)).toBe(2750);
    expect(snap(fuji, 6000)).toBe(5000);
    expect(snap(scaleOf({ left: "0%", right: "100%", step: 0.2 }), 33.33)).toBe(33.4);
  });

  it("snaps a phone's needle onto the question's steps", () => {
    const s = initialState([{ prompt: "富士山", left: "0m", right: "5000m", target: 3776, step: 10, worth: 200 }]);
    s.tableCount = 2;
    applyAdmin(s, { t: "start", qid: s.questions[0].id }, 0);
    applyTable(s, 1, { t: "submit", v: 3784 }, 1000);
    expect(s.answers[1].v).toBe(3780);
    applyAdmin(s, { t: "reveal" }, 2000);
    expect(s.results[s.questions[0].id].points).toEqual({ 1: 0.2, 2: 151 }); // 4m × 200 ÷ 5000; no answer: 3776m × 200 ÷ 5000
    expect(buildView(s, { role: "screen" }, new Set(), 0).maxScore).toBe(200);
  });

  it("moves targets and answers saved on the old 0–100 scale onto each question's range", () => {
    const s = initialState([]);
    s.questions = [
      { id: "q1", prompt: "富士山", left: "0m", right: "5,000m", target: 75.5, seconds: 60 } as never,
      { id: "q2", prompt: "朝型？", left: "朝型", right: "夜型", target: 40, seconds: 60 } as never,
    ];
    s.results = { q1: { answers: { 1: 80 }, points: { 1: 4.5 } } };
    s.version = undefined;
    migrate(s);
    expect(s.questions.map((q) => [q.target, q.worth])).toEqual([[3775, 100], [40, 100]]);
    expect(s.results.q1).toEqual({ answers: { 1: 4000 }, points: { 1: 4.5 } });
    migrate(s); // only once
    expect(s.questions[0].target).toBe(3775);
  });

  it("ranks the closest answer first, with ties sharing a rank", () => {
    expect(roundRanks({ answers: { 1: 50, 2: 52, 3: 48, 5: 90 }, points: { 1: 2, 2: 4, 3: 2, 4: 60, 5: 40 } })).toEqual({
      1: 1,
      3: 1,
      2: 3,
      5: 4,
    });
  });

  it("puts the lowest total first and ranks equal totals together", () => {
    const s = initialState(Q);
    s.tableCount = 3;
    s.adjust = { 1: 5, 2: 5, 3: 1 };
    expect(standings(s).map((r) => [r.n, r.rank])).toEqual([
      [3, 1],
      [1, 2],
      [2, 2],
    ]);
  });
});

describe("a round", () => {
  it("scores submitted answers and last needle positions, and the worst miss for untouched tables", () => {
    const s = started();
    applyTable(s, 1, { t: "submit", v: 75 }, 1000);
    applyTable(s, 2, { t: "move", v: 66 }, 2000);
    applyAdmin(s, { t: "close" }, 3000);
    applyAdmin(s, { t: "reveal" }, 4000);
    expect(s.results[s.questions[0].id].points).toEqual({ 1: 0.5, 2: 9.5, 3: 75.5 });
    expect(s.results[s.questions[0].id].answers).toEqual({ 1: 75, 2: 66 });
    expect(standings(s).map((r) => [r.n, r.score])).toEqual([
      [1, 0.5],
      [2, 9.5],
      [3, 75.5],
    ]);
  });

  it("locks the needle after 回答 until 修正する", () => {
    const s = started();
    applyTable(s, 1, { t: "submit", v: 30 }, 1000);
    applyTable(s, 1, { t: "move", v: 90 }, 1100);
    expect(s.answers[1]).toEqual({ v: 30, submitted: true, at: 1000 });
    applyTable(s, 1, { t: "unsubmit" }, 1200);
    applyTable(s, 1, { t: "move", v: 90 }, 1300);
    expect(s.answers[1]).toEqual({ v: 90, submitted: false });
  });

  it("accepts answers in flight at the deadline, then refuses them", () => {
    const s = started(0);
    expect(applyTable(s, 1, { t: "submit", v: 50 }, 60_000 + GRACE_MS)).toBeUndefined();
    expect(applyTable(s, 2, { t: "submit", v: 50 }, 60_000 + GRACE_MS + 1)).toBeTruthy();
    expect(closeIfExpired(s, 59_999)).toBe(false);
    expect(closeIfExpired(s, 60_000)).toBe(true);
    expect(s.phase).toBe("closed");
    expect(applyTable(s, 3, { t: "submit", v: 50 }, 1)).toBeTruthy();
  });

  it("replaces a question's result when it is played again", () => {
    const s = started();
    applyTable(s, 1, { t: "submit", v: 75 }, 1000);
    applyAdmin(s, { t: "reveal" }, 2000);
    applyAdmin(s, { t: "start", qid: s.questions[0].id }, 3000);
    applyTable(s, 1, { t: "submit", v: 0 }, 4000);
    applyAdmin(s, { t: "reveal" }, 5000);
    expect(standings(s).find((r) => r.n === 1)!.score).toBe(75.5); // 0 vs 75.5: the new answer, not the old
    expect(standings(s).find((r) => r.n === 2)!.score).toBe(75.5); // not summed twice
  });

  it("sets a table's total from the admin page, keeping it right as later rounds are scored", () => {
    const s = started();
    applyTable(s, 1, { t: "submit", v: 75 }, 1000);
    applyAdmin(s, { t: "reveal" }, 2000);
    expect(applyAdmin(s, { t: "setScore", n: 1, score: 10 }, 3000)).toBeUndefined();
    expect(standings(s).find((r) => r.n === 1)!.score).toBe(10);
    expect(s.adjust[1]).toBe(9.5);
    applyAdmin(s, { t: "adjust", n: 1, delta: 1 }, 3100);
    expect(standings(s).find((r) => r.n === 1)!.score).toBe(11);
    expect(applyAdmin(s, { t: "setScore", n: 1, score: Number.NaN }, 3200)).toBeTruthy();
    expect(applyAdmin(s, { t: "setScore", n: 9, score: 5 }, 3200)).toBeTruthy();
    expect(standings(s).find((r) => r.n === 1)!.score).toBe(11);
  });

  it("rejects junk from a phone", () => {
    const s = started();
    expect(applyTable(s, 1, { t: "submit", v: "abc" as unknown as number }, 1000)).toBeTruthy();
    expect(applyTable(s, 1, { t: "submit", v: 250 }, 1000)).toBeUndefined();
    expect(s.answers[1].v).toBe(100);
    expect(applyTable(s, 1, { t: "hack" } as never, 1000)).toBeTruthy();
  });
});

describe("views", () => {
  it("keeps the target and other tables' needles off phones and the projector until the reveal", () => {
    const s = started();
    applyTable(s, 1, { t: "submit", v: 75 }, 1000);
    applyTable(s, 2, { t: "move", v: 20 }, 1000);
    for (const phase of ["open", "closed"] as const) {
      s.phase = phase;
      const screen = JSON.stringify(buildView(s, { role: "screen" }, new Set(), 0));
      const phone = buildView(s, { role: "table", n: 2 }, new Set(), 0);
      expect(screen).not.toContain("75.5");
      expect(JSON.stringify(phone)).not.toContain("75.5");
      expect(phone.answers).toBeUndefined();
      expect(phone.me!.answer).toEqual({ v: 20, submitted: false });
    }
    // The projector shows everyone's needles once the round is closed, still without the target.
    expect(buildView(s, { role: "screen" }, new Set(), 0).answers).toHaveLength(2);
    applyAdmin(s, { t: "reveal" }, 2000);
    expect(buildView(s, { role: "table", n: 2 }, new Set(), 0).result!.target).toBe(75.5);
  });

  it("gives the admin the answers live", () => {
    const s = started();
    applyTable(s, 3, { t: "move", v: 10 }, 1000);
    const v = buildView(s, { role: "admin", tokens: {} }, new Set([3]), 0);
    expect(v.answers).toEqual([{ n: 3, v: 10, submitted: false }]);
    expect(v.average).toBe(10);
    expect(v.tables.find((t) => t.n === 3)!.online).toBe(true);
  });
});

const parsed = (text: string) => {
  const r = parseQuestions(text);
  if ("error" in r) throw new Error(r.error);
  return r.questions;
};

describe("formatValue", () => {
  it("writes years without the thousands comma", () => {
    expect(formatValue(2019, "年")).toBe("2019年");
    expect(formatValue(1999, "年頃")).toBe("1999年頃");
    expect(formatValue(3776, "m")).toBe("3,776m");
    expect(formatValue(60, "年")).toBe("60年");
    expect(formatValue(1234.5)).toBe("1,234.5");
  });
});

describe("question import", () => {
  it("reads rows pasted from a spreadsheet, skipping the header", () => {
    const text = "お題\t左\t右\t正解\t解説\n森林の割合\t0%\t100%\t７５.５%\t約3分の2\n\n朝型？\t朝型\t夜型\t40\n";
    expect(parseQuestions(text)).toEqual({
      questions: [
        { prompt: "森林の割合", left: "0%", right: "100%", target: 75.5, comment: "約3分の2" },
        { prompt: "朝型？", left: "朝型", right: "夜型", target: 40 },
      ],
    });
  });

  it("reads each question's answer time from the 6th column, 60 s when blank", () => {
    const text = "お題\t左\t右\t正解\t解説\t所要時間\na\tb\tc\t50\t\t45\nd\te\tf\t60\tメモ\t９０秒\ng\th\ti\t70";
    expect(parseQuestions(text)).toEqual({
      questions: [
        { prompt: "a", left: "b", right: "c", target: 50, seconds: 45 },
        { prompt: "d", left: "e", right: "f", target: 60, comment: "メモ", seconds: 90 },
        { prompt: "g", left: "h", right: "i", target: 70 },
      ],
    });
    expect(parseQuestions("a\tb\tc\t50\t\t3")).toEqual({
      error: "1行目: 所要時間（6列目）は5〜600秒の整数にしてください（空欄なら60秒）",
    });
    const s = initialState(parsed(text));
    expect(s.questions.map((q) => q.seconds)).toEqual([45, 90, 60]);
    applyAdmin(s, { t: "start", qid: s.questions[0].id }, 1000);
    expect(s.deadline).toBe(46000);
  });

  it("reads 正解 in the question's unit, 配点 from the 7th column and 針の刻み from the 8th", () => {
    const text = "お題\t左\t右\t正解\t解説\t所要時間\t配点\t針の刻み\n富士山\t0m\t5,000m\t3,776m\t剣ヶ峰\t45\t200\t10\n朝型？\t朝型\t夜型\t40";
    expect(parseQuestions(text)).toEqual({
      questions: [
        { prompt: "富士山", left: "0m", right: "5,000m", target: 3776, comment: "剣ヶ峰", seconds: 45, worth: 200, step: 10 },
        { prompt: "朝型？", left: "朝型", right: "夜型", target: 40 },
      ],
    });
    expect(initialState(parsed(text)).questions.map((q) => [q.worth, q.step])).toEqual([[200, 10], [100, undefined]]);
    expect(parseQuestions("a\t0m\t5000m\t100\t\t\t1.5")).toEqual({ error: "1行目: 配点は1以上の整数にしてください" });
    expect(parseQuestions("a\t0m\t5000m\t100\t\t\t0")).toEqual({ error: "1行目: 配点は1以上の整数にしてください" });
    expect(parseQuestions("a\t0m\t5000m\t100\t\t\t\t0.001")).toEqual({
      error: "1行目: 針の刻みは0.01m〜5,000mの数字にしてください（空欄なら50m）",
    });
  });

  describe("header row", () => {
    const H = "カテゴリ\tお題\t左\t右\t正解\t解説\t所要時間(秒)\t配点\t針の刻み";
    const yamanote = { prompt: "山手線の駅はいくつ？", left: "0駅", right: "50駅", target: 30, comment: "2020年に高輪ゲートウェイ駅ができました", seconds: 60, worth: 100, step: 1 };

    it("skips a leading カテゴリ column", () => {
      const row = "数値当て\t山手線の駅はいくつ？\t0駅\t50駅\t３０\t2020年に高輪ゲートウェイ駅ができました\t60\t100\t1";
      expect(parseQuestions(`${H}\n${row}`)).toEqual({ questions: [yamanote] });
    });

    it("reads columns in any order, with full-width parentheses and the short names", () => {
      const text = "針の刻み\t正解\t右\t左\tお題\t配点\t所要時間（秒）\t＃\n1\t30\t50駅\t0駅\t山手線\t200\t45\t1\n\t 40 \t100\t0\t朝型？\t\t\t2";
      expect(parseQuestions(text)).toEqual({
        questions: [
          { prompt: "山手線", left: "0駅", right: "50駅", target: 30, seconds: 45, worth: 200, step: 1 },
          { prompt: "朝型？", left: "0", right: "100", target: 40 },
        ],
      });
      expect(parseQuestions("お題,左,右,正解,秒\na,0,100,50,30")).toEqual({
        questions: [{ prompt: "a", left: "0", right: "100", target: 50, seconds: 30 }],
      });
    });

    it("names the missing required columns", () => {
      expect(parseQuestions("カテゴリ\tお題\t左\t右\t解説\nx\ta\t0\t100\tメモ")).toEqual({
        error: "見出し行に 正解 の列がありません",
      });
      expect(parseQuestions("お題\t正解\na\t5")).toEqual({ error: "見出し行に 左・右 の列がありません" });
    });

    it("names the column and its real position in errors", () => {
      expect(parseQuestions(`${H}\nx\ta\t0\t100\t50\t\t60\t0`)).toEqual({
        error: "2行目: 配点は1以上の整数にしてください",
      });
      expect(parseQuestions(`${H}\nx\ta\t0\t100\t50\t\t60\tabc`)).toEqual({
        error: "2行目: 配点（8列目）は1以上の整数にしてください（空欄なら100）",
      });
      expect(parseQuestions(`${H}\nx\ta\t0\t100\t半分`)).toEqual({ error: "2行目: 正解（5列目）を数字で入れてください" });
      expect(parseQuestions(`${H}\nx\ta\t0\t100\t50\t\t3`)).toEqual({
        error: "2行目: 所要時間（7列目）は5〜600秒の整数にしてください（空欄なら60秒）",
      });
    });

    it("keeps 配点 rules: blank is 100, 0 and decimals are rejected", () => {
      expect(parsed(`${H}\nx\ta\t0\t100\t50`)[0].worth).toBeUndefined();
      expect(parseQuestions(`${H}\nx\ta\t0\t100\t50\t\t\t0`)).toHaveProperty("error");
      expect(parseQuestions(`${H}\nx\ta\t0\t100\t50\t\t\t1.5`)).toHaveProperty("error");
    });

    it("still reads the fixed 8-column order without a header", () => {
      const row = "山手線の駅はいくつ？\t0駅\t50駅\t３０\t2020年に高輪ゲートウェイ駅ができました\t60\t100\t1";
      expect(parseQuestions(row)).toEqual({ questions: [yamanote] });
    });
  });

  it("points at the bad row", () => {
    expect(parseQuestions("a\tb\tc\t50\nx\ty\tz\t120")).toEqual({ error: "2行目: 正解は0〜100の数字にしてください" });
    expect(parseQuestions("a\t0m\t5000m\t6000")).toEqual({ error: "1行目: 正解は0m〜5,000mの数字にしてください" });
    expect(parseQuestions("a\t\tc\t50")).toEqual({ error: "1行目: 左と右を入れてください（自由回答の問題は、左と右を空欄か x にします）" });
  });

  it("round-trips through the export", () => {
    const s = initialState(Q);
    const parsed = parseQuestions(toTsv(s.questions));
    expect(parsed).toEqual({ questions: Q.map((q) => ({ ...q, seconds: 60, worth: 100 })) });
  });

  it("is refused mid-round but keeps scores otherwise", () => {
    const s = started();
    expect(applyAdmin(s, { t: "questions", questions: Q }, 0)).toBeTruthy();
    applyTable(s, 1, { t: "submit", v: 75 }, 1000);
    applyAdmin(s, { t: "reveal" }, 2000);
    expect(applyAdmin(s, { t: "questions", questions: Q }, 3000)).toBeUndefined();
    expect(s.questions.every((q) => !s.results[q.id])).toBe(true);
    expect(standings(s)[0].score).toBe(0.5);
  });
});

describe("score graph", () => {
  it("lists each table's points per question in reveal order, with the rank before the latest one", () => {
    const s = started();
    applyTable(s, 1, { t: "submit", v: 75 }, 1000); // Q1: table 1 misses by 0.5
    applyTable(s, 2, { t: "submit", v: 70 }, 1000); // table 2 by 5.5, table 3 didn't answer
    applyAdmin(s, { t: "reveal" }, 2000);
    applyAdmin(s, { t: "start", qid: s.questions[1].id }, 3000);
    applyTable(s, 2, { t: "submit", v: 40 }, 4000); // Q2: table 2 is spot on
    applyAdmin(s, { t: "reveal" }, 5000);
    s.adjust[3] = 1;
    s.hideTotals = false;
    applyAdmin(s, { t: "scores" }, 6000);

    const view = buildView(s, { role: "screen" }, new Set(), 6000);
    expect(view.board).toEqual({
      lastQNo: 2,
      qNos: [1, 2],
      rows: [
        { n: 1, pts: [0.5, 60], adjust: 0, prevRank: 1 },
        { n: 2, pts: [5.5, 0], adjust: 0, prevRank: 2 },
        { n: 3, pts: [75.5, 60], adjust: 1, prevRank: 3 },
      ],
    });
  });

  it("moves a replayed question to the end and leaves the graph out of other phases", () => {
    const s = started();
    applyAdmin(s, { t: "reveal" }, 1000);
    applyAdmin(s, { t: "start", qid: s.questions[1].id }, 2000);
    applyAdmin(s, { t: "reveal" }, 3000);
    applyAdmin(s, { t: "start", qid: s.questions[0].id }, 4000);
    expect(buildView(s, { role: "screen" }, new Set(), 4000).board).toBeUndefined();
    applyAdmin(s, { t: "reveal" }, 5000);
    expect(s.played).toEqual([s.questions[1].id, s.questions[0].id]);
  });
});

describe("editing questions", () => {
  const NEW = { prompt: "新しい問題", left: "低い", right: "高い", target: 30.25, comment: "解説" };

  it("adds, edits and deletes one question at a time", () => {
    const s = initialState(Q);
    expect(applyAdmin(s, { t: "addQuestion", question: NEW }, 0)).toBeUndefined();
    expect(s.questions).toHaveLength(3);
    const added = s.questions[2];
    expect(added).toMatchObject({ prompt: "新しい問題", target: 30.25, worth: 100 });
    expect(added.id).not.toBe(s.questions[1].id);

    const edit = { prompt: "直した問題", left: "A", right: "B", target: 10 };
    expect(applyAdmin(s, { t: "updateQuestion", id: added.id, question: edit }, 0)).toBeUndefined();
    expect(s.questions[2]).toEqual({ id: added.id, ...edit, seconds: 60, worth: 100 }); // comment cleared, id kept, defaults

    expect(applyAdmin(s, { t: "deleteQuestion", id: s.questions[0].id }, 0)).toBeUndefined();
    expect(s.questions.map((q) => q.prompt)).toEqual(["朝型？夜型？", "直した問題"]);
  });

  it("says what is wrong with a question", () => {
    const s = initialState(Q);
    expect(applyAdmin(s, { t: "addQuestion", question: { ...NEW, prompt: "  " } }, 0)).toBe("お題を入力してください");
    expect(applyAdmin(s, { t: "addQuestion", question: { ...NEW, target: 101 } }, 0)).toMatch(/正解/);
    expect(applyAdmin(s, { t: "addQuestion", question: { ...NEW, target: NaN } }, 0)).toMatch(/正解/);
    expect(applyAdmin(s, { t: "addQuestion", question: { ...NEW, seconds: 2 } }, 0)).toMatch(/回答時間/);
    expect(applyAdmin(s, { t: "addQuestion", question: { ...NEW, worth: 0 } }, 0)).toMatch(/配点/);
    expect(applyAdmin(s, { t: "addQuestion", question: { ...NEW, step: 0.00001 } }, 0)).toMatch(/針の刻み/);
    expect(applyAdmin(s, { t: "updateQuestion", id: "nope", question: NEW }, 0)).toBeTruthy();
    expect(applyAdmin(s, { t: "deleteQuestion", id: "nope" }, 0)).toBeTruthy();
    expect(s.questions).toHaveLength(2);
  });

  it("leaves the round on screen alone but lets the others change", () => {
    const s = started();
    const [live, other] = s.questions;
    expect(applyAdmin(s, { t: "updateQuestion", id: live.id, question: NEW }, 1)).toBeTruthy();
    expect(applyAdmin(s, { t: "deleteQuestion", id: live.id }, 1)).toBeTruthy();
    expect(applyAdmin(s, { t: "updateQuestion", id: other.id, question: NEW }, 1)).toBeUndefined();
    expect(applyAdmin(s, { t: "addQuestion", question: NEW }, 1)).toBeUndefined();
    expect(s.questions[0]).toEqual(live);
  });

  it("moves a question up or down one place, but not during a round", () => {
    const s = initialState([...Q, NEW]);
    const ids = s.questions.map((q) => q.id);
    expect(applyAdmin(s, { t: "moveQuestion", id: ids[2], by: -1 }, 0)).toBeUndefined();
    expect(s.questions.map((q) => q.id)).toEqual([ids[0], ids[2], ids[1]]);
    applyAdmin(s, { t: "moveQuestion", id: ids[0], by: -1 }, 0); // already first
    applyAdmin(s, { t: "moveQuestion", id: ids[1], by: 1 }, 0); // already last
    expect(s.questions.map((q) => q.id)).toEqual([ids[0], ids[2], ids[1]]);
    expect(applyAdmin(s, { t: "moveQuestion", id: "nope", by: 1 }, 0)).toBeTruthy();

    applyAdmin(s, { t: "start", qid: ids[0] }, 0);
    expect(applyAdmin(s, { t: "moveQuestion", id: ids[2], by: 1 }, 1)).toMatch(/出題中/);
    expect(s.questions.map((q) => q.id)).toEqual([ids[0], ids[2], ids[1]]);
  });

  it("scores a revealed question again when its answer changes", () => {
    const s = started();
    applyTable(s, 1, { t: "submit", v: 75 }, 1000);
    applyAdmin(s, { t: "reveal" }, 2000);
    const q = s.questions[0];
    applyAdmin(s, { t: "updateQuestion", id: q.id, question: { ...Q[0], target: 70 } }, 3000);
    expect(s.results[q.id].points).toEqual({ 1: 5, 2: 70, 3: 70 });
  });

  it("drops a deleted question's points, and leaves the reveal screen if it was showing", () => {
    const s = started();
    applyTable(s, 1, { t: "submit", v: 75 }, 1000);
    applyAdmin(s, { t: "reveal" }, 2000);
    const id = s.questions[0].id;
    expect(applyAdmin(s, { t: "deleteQuestion", id }, 3000)).toBeUndefined();
    expect(s.results[id]).toBeUndefined();
    expect(s.played).toEqual([]);
    expect(s.phase).toBe("lobby");
    expect(standings(s).every((r) => r.score === 0)).toBe(true);
    expect(buildView(s, { role: "screen" }, new Set(), 0).question).toBeNull();
  });
});

// the next podium place: start its drumroll at `t`, stop it as soon as allowed
const place = (s: GameState, t: number) => {
  applyAdmin(s, { t: "finaleNext" }, t);
  return applyAdmin(s, { t: "drumStop" }, t + DRUM_MIN_MS);
};

describe("finale", () => {
  const scored = (pts: Record<number, number>) => {
    const s = initialState(Q);
    s.tableCount = 5;
    for (const [n, p] of Object.entries(pts)) s.adjust[Number(n)] = p;
    return s;
  };

  it("reveals 3位, 2位, then 1位, and tells the projector only what is out", () => {
    const s = scored({ 1: 30, 2: 10, 3: 20, 4: 40, 5: 50 });
    expect(applyAdmin(s, { t: "finaleNext" }, 0)).toBeTruthy(); // not in the finale yet
    applyAdmin(s, { t: "finale" }, 0);
    expect(buildView(s, { role: "screen" }, new Set(), 0).finale).toEqual({ total: 3, shown: 0, places: [], drumming: false, ranks: [3, 2, 1] });
    applyAdmin(s, { t: "finaleNext" }, 0);
    // the drumroll: 3位 is out, but not who
    const drum = buildView(s, { role: "screen" }, new Set(), 0).finale!;
    expect(drum).toMatchObject({ shown: 1, drumming: true });
    expect(drum.places).toEqual([{ rank: 3, tables: [{ n: 0, name: "", score: 0 }] }]);
    expect(applyAdmin(s, { t: "finaleNext" }, 1000)).toBeTruthy(); // stop it first
    expect(applyAdmin(s, { t: "drumStop" }, 1000)).toBeTruthy(); // too soon: a double click
    expect(applyAdmin(s, { t: "drumStop" }, DRUM_MIN_MS)).toBeUndefined();
    const v = buildView(s, { role: "screen" }, new Set(), 0).finale!;
    expect(v.places).toEqual([{ rank: 3, tables: [{ n: 1, name: "テーブル1", score: 30 }] }]);
    expect(v.drumming).toBe(false);
    expect(applyAdmin(s, { t: "drumStop" }, 9000)).toBeTruthy(); // nothing to stop
    place(s, 10000);
    place(s, 20000);
    expect(buildView(s, { role: "screen" }, new Set(), 0).finale!.places.map((p) => p.tables[0].n)).toEqual([1, 3, 2]);
    expect(applyAdmin(s, { t: "finaleNext" }, 30000)).toBeTruthy(); // nothing left
  });

  it("puts tied tables on one step, and skips 3位 when two tables share 2位", () => {
    const s = scored({ 1: 10, 2: 20, 3: 20, 4: 40, 5: 50 });
    expect(podium(s).map((p) => [p.rank, p.tables.map((t) => t.n)])).toEqual([
      [2, [2, 3]],
      [1, [1]],
    ]);
  });
});

describe("colour questions", () => {
  const row = "日の丸の赤は？\t明るい赤 #FF9A9A\t暗い赤 #4A0012\t#BC002D\t紅色\t60\t100\t";

  it("reads colour codes in the ends and the answer, and places the answer by brightness", () => {
    expect(parseColor("明るい赤 #ff9a9a")).toEqual({ hex: "#FF9A9A", label: "明るい赤" });
    expect(parseColor("rgb(188, 0, 45)")).toEqual({ hex: "#BC002D", label: "" });
    expect(parseColor("#B02")?.hex).toBe("#BB0022");
    expect(endLabel("暗い赤 #4A0012")).toBe("暗い赤");
    expect(endLabel("#4A0012")).toBe("#4A0012");
    const r = parseQuestions(row);
    if (!("questions" in r)) throw new Error(r.error);
    const s = initialState(r.questions);
    const q = s.questions[0];
    expect(q.color).toBe("#BC002D");
    expect(q.target).toBe(54);
    const sc = scaleOf(q);
    expect(sc.band).toHaveLength(101);
    expect(sc.band![54]).toBe("#BC002D"); // the answer is exactly on the band
    expect(pointsFor(q, 44)).toBe(10);
    expect(toTsv(s.questions)).toContain("\t#BC002D\t");
  });

  it("refuses an answer colour outside the ends' brightness", () => {
    const r = parseQuestions(row.replace("\t#BC002D\t", "\t#FFFFFF\t"));
    expect(r).toEqual({ error: "1行目: 正解の色は左と右の間の明るさにしてください" });
    expect(parseQuestions(row.replace("\t#BC002D\t", "\tあか\t"))).toEqual({
      error: "1行目: 正解（4列目）を色コード（#BC002D など）か0〜100の数字で入れてください",
    });
  });

  it("keeps the answer's position out of what the phones get before the reveal", () => {
    const r = parseQuestions(row);
    if (!("questions" in r)) throw new Error(r.error);
    const s = initialState(r.questions);
    s.tableCount = 2;
    applyAdmin(s, { t: "start", qid: s.questions[0].id }, 0);
    const v = buildView(s, { role: "table", n: 1 }, new Set([1]), 0);
    expect(JSON.stringify(v)).not.toContain('"target"');
    expect(JSON.stringify(v)).not.toContain('"color"');
  });
});

describe("hidden totals", () => {
  const rows = (scores: number[]) => scores.map((score, i) => ({ n: i + 1, score }));

  it("makes a band about a fifth of the top-to-last gap, rounded to a tidy width", () => {
    expect(bandWidth(0)).toBe(1);
    expect(bandWidth(29.4)).toBe(5);
    expect(bandWidth(75)).toBe(20);
    expect(bandWidth(150.5)).toBe(20);
    expect(bandWidth(127.5)).toBe(20);
    expect(bandWidth(300)).toBe(50);
    expect(bandWidth(5000)).toBe(100);
  });

  it("never leaves fewer than three tables in a band", () => {
    for (const scores of [
      [12.5, 30.2, 34, 61.7, 88, 140],
      [44.2, 45.1, 46.8, 47.5, 48.9, 49.3, 50.6, 51.2, 52, 53.4, 54.1, 55.8, 56.3, 57.9, 58.5, 59.2, 61, 62.7, 64.1, 65.5, 67.8, 70.2, 73.6],
      [31.5, 38.2, 40.1, 52.7, 55, 58.3, 61.2, 63.8, 66, 70.4, 72.9, 75.1, 80.6, 84.2, 88, 93.5, 101.2, 110.4, 118, 126.9, 140.3, 158.7, 182],
      [0.6, ...Array(22).fill(132.7)],
    ]) {
      const sp = spreadOf(rows(scores));
      expect(sp.bands.every((b) => b.n >= 3)).toBe(true);
      expect(sp.bands.reduce((a, b) => a + b.n, 0)).toBe(scores.length);
      // every table is in the band its gap falls in, and the counts agree
      const counts = sp.bands.map((_, i) => Object.values(sp.bandOf).filter((x) => x === i).length);
      expect(counts).toEqual(sp.bands.map((b) => b.n));
    }
  });

  it("cuts the bands from the top and puts a gap on a boundary in the upper band", () => {
    // gaps 0..9, width 2: [0,2) [2,4) [4,6) [6,8) [8,10) with 2 each; merged to 4, 4, then the last 2 join
    const sp = spreadOf(rows([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]));
    expect(sp.width).toBe(2);
    expect(sp.bands).toEqual([
      { lo: 0, hi: 4, n: 4 },
      { lo: 4, hi: 10, n: 6 },
    ]);
    expect(sp.bandOf[5]).toBe(1); // gap 4
    expect(sp.bandOf[4]).toBe(0); // gap 3
    expect(bandLabel(sp.bands[0])).toBe("トップ〜+4点");
    expect(bandLabel(sp.bands[1])).toBe("+4〜+10点");
  });

  it("keeps a close game's top band small", () => {
    const close = [44.2, 45.1, 46.8, 47.5, 48.9, 49.3, 50.6, 51.2, 52, 53.4, 54.1, 55.8, 56.3, 57.9, 58.5, 59.2, 61, 62.7, 64.1, 65.5, 67.8, 70.2, 73.6];
    const sp = spreadOf(rows(close));
    expect(sp.width).toBe(5);
    expect(sp.bands[0]).toEqual({ lo: 0, hi: 5, n: 5 });
  });

  it("puts everyone in one band with fewer than three tables or when all are tied", () => {
    expect(spreadOf(rows([1, 9])).bands).toEqual([{ lo: 0, hi: 10, n: 2 }]);
    expect(spreadOf(rows([5, 5, 5])).bands).toEqual([{ lo: 0, hi: 1, n: 3 }]);
  });

  it("shows players the closest and farthest tables and the spread, but no totals, ranks or who is where", () => {
    const s = started();
    s.tableCount = 4;
    applyTable(s, 1, { t: "submit", v: 75 }, 1000); // misses by 0.5
    applyTable(s, 2, { t: "submit", v: 70 }, 1000); // by 5.5
    applyTable(s, 3, { t: "submit", v: 50 }, 1000); // by 25.5; table 4 didn't answer
    applyAdmin(s, { t: "reveal" }, 2000);

    const screen = buildView(s, { role: "screen" }, new Set(), 2000);
    expect(screen.secret).toBe(true);
    expect(screen.tables.map((t) => [t.score, t.rank])).toEqual([[0, 0], [0, 0], [0, 0], [0, 0]]);
    // gaps 0, 5, 25, 75 behind table 1: one band, since no band may hold fewer than three
    expect(screen.spread).toMatchObject({ gaps: [0, 5, 25, 75], span: 75, width: 20, bands: [{ lo: 0, hi: 80, n: 4 }], left: 1, per: 100 });
    expect(screen.result!.best).toEqual({ miss: 0.5, ns: [1] });
    expect(screen.result!.worst).toEqual({ miss: 25.5, ns: [3] }); // only tables that answered

    const phone = buildView(s, { role: "table", n: 2 }, new Set(), 2000);
    expect(phone.result!.points).toEqual({ 2: 5.5 });
    expect(phone.result!.ranks).toEqual({ 2: 2 });
    expect(phone.me).toMatchObject({ score: 0, rank: 0, band: 0 });

    const admin = buildView(s, { role: "admin", tokens: {} }, new Set(), 2000);
    expect(admin.tables.map((t) => t.score)).toEqual([0.5, 5.5, 25.5, 75.5]);

    applyAdmin(s, { t: "scores" }, 3000);
    expect(buildView(s, { role: "screen" }, new Set(), 3000).board).toBeUndefined();
    expect(buildView(s, { role: "admin", tokens: {} }, new Set(), 3000).board).toBeDefined();
  });

  it("shows the totals once the finale has named every place, or when the setting is off", () => {
    const s = started();
    applyTable(s, 1, { t: "submit", v: 75 }, 1000);
    applyAdmin(s, { t: "reveal" }, 2000);
    applyAdmin(s, { t: "start", qid: s.questions[1].id }, 3000);
    applyAdmin(s, { t: "reveal" }, 4000);
    applyAdmin(s, { t: "finale" }, 5000);
    for (let i = 0; i < podium(s).length - 1; i++) place(s, 5000 + i * 10000);
    expect(buildView(s, { role: "screen" }, new Set(), 5000).secret).toBe(true); // 1位 not out yet
    applyAdmin(s, { t: "finaleNext" }, 50000);
    expect(buildView(s, { role: "table", n: 1 }, new Set(), 50000).secret).toBe(true); // its drumroll is going
    applyAdmin(s, { t: "drumStop" }, 50000 + DRUM_MIN_MS);
    const after = buildView(s, { role: "table", n: 1 }, new Set(), 5000);
    expect(after.secret).toBe(false);
    expect(after.me).toMatchObject({ rank: 1 });

    const t = started();
    applyAdmin(t, { t: "settings", hideTotals: false }, 0);
    applyTable(t, 1, { t: "submit", v: 75 }, 1000);
    applyAdmin(t, { t: "reveal" }, 2000);
    expect(buildView(t, { role: "screen" }, new Set(), 2000).tables[0]).toMatchObject({ score: 0.5, rank: 1 });
  });
});

const HEADER = "カテゴリ\tお題\t左\t右\t正解\t解説\t所要時間(秒)\t配点\t針の刻み";
const days = (y: number, m: number, d: number) => Date.UTC(y, m - 1, d) / 86400000;

describe("date dials", () => {
  it("reads dates in several spellings and rejects impossible ones", () => {
    expect(parseDate("1983年4月15日")).toEqual({ y: 1983, m: 4, d: 15 });
    expect(parseDate("2019年10月")).toEqual({ y: 2019, m: 10 });
    expect(parseDate("1983/4/15")).toEqual({ y: 1983, m: 4, d: 15 });
    expect(parseDate("2019-10")).toEqual({ y: 2019, m: 10 });
    expect(parseDate("１９８３年４月１５日")).toEqual({ y: 1983, m: 4, d: 15 });
    expect(parseDate("2019年13月")).toBeNull();
    expect(parseDate("2019年2月30日")).toBeNull();
    expect(parseDate("2019年")).toBeNull();
  });

  it("counts days since 1970-01-01, or months as year × 12 + month − 1", () => {
    expect(rangeOf("1950年1月1日", "2000年12月31日")).toEqual({ min: days(1950, 1, 1), max: days(2000, 12, 31), unit: DAY });
    expect(rangeOf("1990年1月", "2030年12月")).toEqual({ min: 1990 * 12, max: 2030 * 12 + 11, unit: MONTH });
  });

  it("writes dates, steps and ISO values", () => {
    expect(formatValue(days(1983, 4, 15), DAY)).toBe("1983年4月15日");
    expect(formatValue(2019 * 12 + 9, MONTH)).toBe("2019年10月");
    expect(formatStep(1, DAY)).toBe("1日");
    expect(formatStep(3, MONTH)).toBe("3か月");
    expect(isoDate(days(1983, 4, 15), DAY)).toBe("1983-04-15");
    expect(isoDate(2019 * 12 + 9, MONTH)).toBe("2019-10");
  });

  it("steps a long day dial one day at a time, and checks the question", () => {
    const base = { prompt: "x", left: "1950年1月1日", right: "2000年12月31日", target: days(1983, 4, 15) };
    expect(scaleOf(base).step).toBe(1);
    expect(questionProblem({ ...base, step: 1 })).toBeNull();
    expect(questionProblem({ ...base, step: 1.5 })).toMatch(/針の刻み/);
    expect(questionProblem({ ...base, right: "2000" })).toBeTruthy();
    expect(questionProblem({ ...base, left: "1950", right: "2000年12月31日" })).toBeTruthy();
  });

  it("scores a miss in days as a share of the dial's width", () => {
    const q = { left: "1950年1月1日", right: "2000年12月31日", target: days(1983, 4, 15), worth: 100 };
    const width = days(2000, 12, 31) - days(1950, 1, 1);
    expect(pointsFor(q, q.target + 30)).toBe(Math.round((100 * 30) / width * 10) / 10); // points are rounded to 0.1
  });

  it("imports a day question", () => {
    const qs = parsed(`${HEADER}\n数値当て\t東京ディズニーランドの開園日は？\t1950年1月1日\t2000年12月31日\t1983年4月15日\t1983年4月15日開園\t60\t100\t1日単位`);
    expect(qs).toHaveLength(1);
    expect(qs[0].target).toBe(days(1983, 4, 15));
    expect(qs[0].step).toBe(1);
    expect(scaleOf(qs[0]).unit).toBe(DAY);
  });

  it("imports a month question", () => {
    const qs = parsed(`${HEADER}\n年代当て\t消費税が10％になったのは？\t1990年1月1日\t2030年12月1日\t2019年10月\t解説\t60\t100\t1月単位`);
    expect(qs[0]).toMatchObject({ left: "1990年1月", right: "2030年12月", target: 2019 * 12 + 9 });
    expect(scaleOf(qs[0]).unit).toBe(MONTH);
  });

  it("turns a 1年単位 step into a year dial", () => {
    const qs = parsed(`${HEADER}\n年代当て\t問\t1990年1月1日\t2030年12月1日\t2020年7月1日\t解説\t60\t100\t1年単位`);
    expect(qs[0]).toMatchObject({ left: "1990年", right: "2030年", target: 2020 });
  });

  it("refuses a day dial whose answer has no day", () => {
    const r = parseQuestions(`${HEADER}\n数値当て\t問\t1950年1月1日\t2000年12月31日\t2019年10月\t解説\t60\t100\t1日単位`);
    expect(r).toHaveProperty("error");
    expect((r as { error: string }).error).toMatch(/日付/);
  });

  it("round-trips a date question through TSV", () => {
    const s = initialState(parsed(`${HEADER}\n数値当て\t問\t1950年1月1日\t2000年12月31日\t1983年4月15日\t解説\t60\t100\t1日単位`));
    const back = parsed(toTsv(s.questions));
    expect(back[0].target).toBe(s.questions[0].target);
  });
});

describe("free-input questions", () => {
  const FREE = { prompt: "食べると「安心」するケーキは？", left: "", right: "", target: 0, answer: "ホットケーキ", worth: 100 };

  function freeStarted(): GameState {
    const s = initialState([FREE, ...Q]);
    s.tableCount = 3;
    expect(applyAdmin(s, { t: "start", qid: s.questions[0].id }, 0)).toBeUndefined();
    return s;
  }

  it("imports a row with blank or x ends as a free question", () => {
    const row = "ナンセンスクイズ\t食べると「安心」するケーキはなに？\tx\tx\tホットケーキ\tホットするから\t60\t100\t";
    const qs = parsed(`${HEADER}\n${row}`);
    expect(qs[0]).toMatchObject({ left: "", right: "", answer: "ホットケーキ" });
    const blank = parsed(`${HEADER}\nナンセンスクイズ\t問\t\t\tホットケーキ\t解説\t60\t100\t`);
    expect(blank[0]).toMatchObject({ left: "", right: "", answer: "ホットケーキ" });
  });

  it("refuses a free row without 正解", () => {
    expect(parseQuestions(`${HEADER}\nナンセンスクイズ\t問\tx\tx\t\t解説\t60\t100\t`)).toHaveProperty("error");
  });

  it("matches typed answers loosely", () => {
    for (const t of ["ホットケーキ", "ほっとけーき", "ﾎｯﾄｹｰｷ", "ホットケーキです！", " ホット ケーキ "]) {
      expect(isCorrectText("ホットケーキ", t), t).toBe(true);
    }
    expect(isCorrectText("ホットケーキ", "パンケーキ")).toBe(false);
    expect(isCorrectText("ホットケーキ", "")).toBe(false);
    expect(isCorrectText("ホットケーキ/パンケーキ", "パンケーキ")).toBe(true);
  });

  it("does not take a number inside a longer number", () => {
    const a = "3本/3/三/さんぼん";
    for (const t of ["3", "３", "3本", "３本です", "三本", "さんぼん", "サンボン", "答えは3", "10本のうち3本", "のこりさんぼん", "じゅうさんぼんじゃなくてさんぼん", "残り三本！"])
      expect(isCorrectText(a, t), t).toBe(true);
    for (const t of ["13", "13本", "１３本", "30", "30本", "3.5本", "103", "十三", "十三本", "三十本", "じゅうさんぼん", "ジュウサンボン", "にじゅうさんぼんです", "ひゃくさんぼん", "1三", "7本", "0本", "10本", "なし"])
      expect(isCorrectText(a, t), t).toBe(false);
    // a longer number earlier in the text doesn't hide the right one after it
    expect(isCorrectText("3", "13じゃなくて3")).toBe(true);
    // words that only begin with a number still match as words
    expect(isCorrectText("三越", "日本橋三越")).toBe(true);
  });

  it("shows the keywords", () => {
    expect(answerShown("ホットケーキ/ほっとけーき")).toBe("ホットケーキ（ほっとけーき も正解）");
  });

  it("takes the worth off each table that typed it right", () => {
    const s = freeStarted();
    const id = s.questions[0].id;
    expect(applyTable(s, 1, { t: "type", text: "ほっとけーき" }, 1000)).toBeUndefined();
    expect(applyTable(s, 2, { t: "submitText", text: "パンケーキ" }, 1000)).toBeUndefined();
    applyAdmin(s, { t: "close" }, 2000);
    applyAdmin(s, { t: "reveal" }, 3000);
    expect(s.results[id].points).toEqual({ 1: -100, 2: 0, 3: 0 });
    expect(s.results[id].texts).toEqual({ 1: "ほっとけーき", 2: "パンケーキ" });
    expect(scoreOf(s, 1)).toBe(-100);
    expect(scoreOf(s, 2)).toBe(0);
    expect(scoreOf(s, 3)).toBe(0);
  });

  it("keeps dial and text messages apart", () => {
    const s = freeStarted();
    expect(typeof applyTable(s, 1, { t: "move", v: 5 }, 1000)).toBe("string");
    expect(typeof applyTable(s, 1, { t: "submit", v: 5 }, 1000)).toBe("string");
    const d = started();
    expect(typeof applyTable(d, 1, { t: "type", text: "あ" }, 1000)).toBe("string");
  });

  it("locks typing after 回答 until 修正する, and handles empty text", () => {
    const s = freeStarted();
    applyTable(s, 1, { t: "submitText", text: "パンケーキ" }, 1000);
    applyTable(s, 1, { t: "type", text: "ホットケーキ" }, 1100);
    expect(s.answers[1].text).toBe("パンケーキ");
    applyTable(s, 1, { t: "unsubmit" }, 1200);
    applyTable(s, 1, { t: "type", text: "ホットケーキ" }, 1300);
    expect(s.answers[1].text).toBe("ホットケーキ");
    applyTable(s, 1, { t: "type", text: "" }, 1400);
    expect(s.answers[1]).toBeUndefined();
    expect(typeof applyTable(s, 1, { t: "submitText", text: "" }, 1500)).toBe("string");
  });

  it("builds views for a free question", () => {
    const s = freeStarted();
    applyTable(s, 1, { t: "submitText", text: "ほっとけーき" }, 1000);
    applyTable(s, 2, { t: "submitText", text: "パンケーキ" }, 1000);
    applyAdmin(s, { t: "reveal" }, 2000);
    const screen = buildView(s, { role: "screen" }, new Set(), 2000);
    expect(screen.question!.free).toBe(true);
    expect(screen.maxScore).toBe(200); // the two dial questions only
    expect(screen.result!.answer).toBe("ホットケーキ");
    expect(screen.result!.texts).toEqual({ 1: "ほっとけーき", 2: "パンケーキ" });
    const phone = buildView(s, { role: "table", n: 2 }, new Set(), 2000);
    expect(phone.result!.texts).toEqual({ 2: "パンケーキ" });
  });

  it("takes off the average of the totals when the question says avg", () => {
    const s = initialState([...Q, { ...FREE, worth: undefined }]);
    s.tableCount = 3;
    const free = s.questions[Q.length];
    expect(free.avg).toBe(true);
    s.adjust = { 1: 30, 2: 60, 3: 0 }; // totals 30, 60, 0: average 30
    applyAdmin(s, { t: "start", qid: free.id }, 0);
    applyTable(s, 1, { t: "submitText", text: "ホットケーキ" }, 1000);
    applyAdmin(s, { t: "reveal" }, 2000);
    expect(s.results[free.id].points).toEqual({ 1: -30, 2: 0, 3: 0 });
    expect(s.results[free.id].minus).toBe(30);
    expect(buildView(s, { role: "admin", tokens: {} }, new Set(), 2000).admin!.average).toBe(30);
    // a later change to the totals doesn't move what it already took off when it is scored again
    s.adjust[2] = 600;
    applyAdmin(s, { t: "updateQuestion", id: free.id, question: { ...FREE, worth: undefined, answer: "ホットケーキ/パンケーキ" } }, 3000);
    expect(s.results[free.id].points[1]).toBe(-30);
    // switching it to a fixed number scores it with that
    applyAdmin(s, { t: "updateQuestion", id: free.id, question: { ...FREE, worth: 50 } }, 4000);
    expect(free.avg).toBeUndefined();
    expect(s.results[free.id].points[1]).toBe(-50);
  });

  it("imports a free row with a blank or 平均 配点 as avg, and a number as fixed", () => {
    const row = (w: string) => parsed(`${HEADER}\nナンセンスクイズ\t問\tx\tx\tホットケーキ\t解説\t60\t${w}\t`)[0];
    expect(row("")).toMatchObject({ avg: true });
    expect(row("平均")).toMatchObject({ avg: true });
    expect(row("100")).toMatchObject({ worth: 100 });
    expect(row("100").avg).toBeUndefined();
  });

  it("moves an old free question on the old default 100 to the average", () => {
    const s = initialState([FREE, { ...FREE, worth: 40 }]);
    s.version = 2;
    for (const q of s.questions) delete q.avg;
    migrate(s);
    expect(s.questions[0].avg).toBe(true);
    expect(s.questions[1].avg).toBeUndefined();
  });

  it("re-scores a revealed free question when its answer is edited", () => {
    const s = freeStarted();
    const q = s.questions[0];
    applyTable(s, 1, { t: "submitText", text: "ほっとけーき" }, 1000);
    applyTable(s, 2, { t: "submitText", text: "パンケーキ" }, 1000);
    applyAdmin(s, { t: "reveal" }, 2000);
    expect(applyAdmin(s, { t: "updateQuestion", id: q.id, question: { ...FREE, answer: "パンケーキ" } }, 3000)).toBeUndefined();
    expect(s.results[q.id].points).toEqual({ 1: 0, 2: -100, 3: 0 });
  });

  it("lets the admin set a table right or wrong by hand, before and after the reveal", () => {
    const s = freeStarted();
    const q = s.questions[0];
    const judge = (n: number, right: boolean) => applyAdmin(s, { t: "judge", qid: q.id, n, right }, 3000);
    applyTable(s, 1, { t: "submitText", text: "ホットケーキ" }, 1000);
    applyTable(s, 2, { t: "submitText", text: "パンケーキ" }, 1000);
    expect(judge(2, true)).toBeDefined(); // still open
    applyAdmin(s, { t: "close" }, 2000);
    expect(judge(2, true)).toBeUndefined();
    expect(judge(3, true)).toBeDefined(); // it answered nothing
    expect(applyAdmin(s, { t: "judge", qid: "other", n: 2, right: true }, 3000)).toBeDefined();
    applyAdmin(s, { t: "reveal" }, 4000);
    expect(s.results[q.id].points).toEqual({ 1: -100, 2: -100, 3: 0 });
    const screen = buildView(s, { role: "screen" }, new Set(), 4000).result!;
    expect([1, 2, 3].map((n) => gotRight(screen, n))).toEqual([true, true, false]);
    const phone = buildView(s, { role: "table", n: 2 }, new Set(), 4000).result!;
    expect(gotRight(phone, 2)).toBe(true);
    expect(phone.judged).toEqual({ 2: true });
    expect(buildView(s, { role: "table", n: 1 }, new Set(), 4000).result!.judged).toEqual({});
    // after the reveal the points follow, and going back to what the keywords say leaves nothing set
    judge(1, false);
    judge(2, false);
    expect(s.results[q.id].points).toEqual({ 1: 0, 2: 0, 3: 0 });
    expect(s.judged![q.id]).toEqual({ 1: false });
    // editing the question keeps it; asking it again starts clean
    applyAdmin(s, { t: "updateQuestion", id: q.id, question: { ...FREE, answer: "ケーキ" } }, 5000);
    expect(s.results[q.id].points).toEqual({ 1: 0, 2: -100, 3: 0 });
    applyAdmin(s, { t: "start", qid: q.id }, 6000);
    expect(s.judged![q.id]).toBeUndefined();
  });

  it("keeps the average an avg question took off when a table is judged after the reveal", () => {
    const s = initialState([{ ...FREE, worth: undefined }]);
    s.tableCount = 2;
    s.adjust = { 1: 30, 2: 60 };
    const q = s.questions[0];
    applyAdmin(s, { t: "start", qid: q.id }, 0);
    applyTable(s, 1, { t: "submitText", text: "ホットケーキ" }, 1000);
    applyTable(s, 2, { t: "submitText", text: "パンケーキ" }, 1000);
    applyAdmin(s, { t: "reveal" }, 2000);
    applyAdmin(s, { t: "judge", qid: q.id, n: 2, right: true }, 3000);
    expect(s.results[q.id].points).toEqual({ 1: -45, 2: -45 });
  });
});

describe("あそびかた and the practice question", () => {
  const P = [
    { prompt: "祝日は何日？", left: "0日", right: "50日", target: 16, practice: true },
    { prompt: "森林の割合", left: "0%", right: "100%", target: 75.5 },
    { prompt: "海の割合", left: "0%", right: "100%", target: 71 },
  ];
  function practiced(): GameState {
    const s = initialState(P);
    s.tableCount = 2;
    s.hideTotals = false;
    applyAdmin(s, { t: "start", qid: s.questions[0].id }, 0);
    applyTable(s, 1, { t: "submit", v: 17 }, 100);
    applyTable(s, 2, { t: "submit", v: 30 }, 100);
    applyAdmin(s, { t: "reveal" }, 200);
    return s;
  }

  it("steps through the slides and sends them to every page", () => {
    const s = initialState(P);
    expect(applyAdmin(s, { t: "howto", step: 2 }, 0)).toBeUndefined();
    const v = buildView(s, { role: "table", n: 1 }, new Set(), 0);
    expect(v.phase).toBe("howto");
    expect(v.howto).toBe(2);
    expect(v.practiceNext).toBe(true);
    expect(v.question).toBeNull();
    applyAdmin(s, { t: "howto", step: 99 }, 0);
    expect(s.howto).toBe(4);
  });

  it("can't interrupt a running round", () => {
    const s = initialState(P);
    applyAdmin(s, { t: "start", qid: s.questions[1].id }, 0);
    expect(applyAdmin(s, { t: "howto", step: 1 }, 0)).toBeTruthy();
    expect(applyAdmin(s, { t: "kickoff" }, 0)).toBeTruthy();
    expect(s.phase).toBe("open");
  });

  it("scores the practice question for each table but adds nothing to the totals", () => {
    const s = practiced();
    expect(s.results[s.questions[0].id].points).toEqual({ 1: 2, 2: 28 });
    expect(scoreOf(s, 1)).toBe(0);
    expect(scoreOf(s, 2)).toBe(0);
    const v = buildView(s, { role: "table", n: 1 }, new Set(), 0);
    expect(v.result?.points[1]).toBe(2);
    expect(v.question?.practice).toBe(true);
    expect(v.qNo).toBe(0);
    expect(v.played).toBe(0);
  });

  it("numbers and totals only the questions that count", () => {
    const s = practiced();
    applyAdmin(s, { t: "kickoff" }, 300);
    expect(buildView(s, { role: "screen" }, new Set(), 300).qCount).toBe(2);
    applyAdmin(s, { t: "start", qid: s.questions[1].id }, 400);
    applyTable(s, 1, { t: "submit", v: 75 }, 500);
    applyAdmin(s, { t: "reveal" }, 600);
    const v = buildView(s, { role: "screen" }, new Set(), 600);
    expect(v.qNo).toBe(1);
    expect(v.played).toBe(1);
    expect(v.maxScore).toBe(200);
    expect(scoreOf(s, 1)).toBe(0.5);
    applyAdmin(s, { t: "scores" }, 700);
    expect(buildView(s, { role: "screen" }, new Set(), 700).board?.qNos).toEqual([1]);
  });

  it("is final, and shows the totals, once every counted question is out", () => {
    const s = initialState(P);
    s.tableCount = 2;
    for (const q of s.questions.slice(1)) {
      applyAdmin(s, { t: "start", qid: q.id }, 0);
      applyAdmin(s, { t: "reveal" }, 0);
    }
    expect(buildView(s, { role: "screen" }, new Set(), 0).final).toBe(true);
  });

  it("reads a カテゴリ of 練習問題 as the practice question, and exports it back", () => {
    const sheet = "カテゴリ\tお題\t左\t右\t正解\n練習問題\t祝日は何日？\t0日\t50日\t16\n数値当て\t山手線の駅は？\t0駅\t50駅\t30";
    const parsed = parseQuestions(sheet);
    expect(parsed).toEqual({
      questions: [
        { prompt: "祝日は何日？", left: "0日", right: "50日", target: 16, practice: true },
        { prompt: "山手線の駅は？", left: "0駅", right: "50駅", target: 30 },
      ],
    });
    const s = initialState("questions" in parsed ? parsed.questions : []);
    expect(parseQuestions(toTsv(s.questions))).toEqual({
      questions: [
        { prompt: "祝日は何日？", left: "0日", right: "50日", target: 16, seconds: 60, worth: 100, practice: true },
        { prompt: "山手線の駅は？", left: "0駅", right: "50駅", target: 30, seconds: 60, worth: 100 },
      ],
    });
  });

  it("drops the practice mark when an edit unticks it", () => {
    const s = initialState(P);
    const q = s.questions[0];
    expect(applyAdmin(s, { t: "updateQuestion", id: q.id, question: { ...P[0], practice: false } }, 0)).toBeUndefined();
    expect(q.practice).toBeUndefined();
  });
});

describe("table count", () => {
  const REFUSED = "ゲームが始まったあとはテーブル数を変えられません（ゲームをリセットすると変えられます）";

  it("defaults to 23 tables", () => {
    expect(initialState(Q).tableCount).toBe(23);
  });

  it("can be changed in the lobby, within 1 to MAX_TABLES", () => {
    const s = initialState(Q);
    expect(tableCountLocked(s)).toBe(false);
    expect(applyAdmin(s, { t: "settings", tableCount: 24 }, 0)).toBeUndefined();
    expect(s.tableCount).toBe(24);
    applyAdmin(s, { t: "settings", tableCount: 0 }, 0);
    expect(s.tableCount).toBe(1);
    expect(buildView(s, { role: "admin", tokens: {} }, new Set(), 0).admin?.tableCountLocked).toBe(false);
  });

  it("stays changeable during あそびかた and the kickoff screen", () => {
    const s = initialState(Q);
    applyAdmin(s, { t: "howto", step: 1 }, 0);
    expect(applyAdmin(s, { t: "settings", tableCount: 5 }, 0)).toBeUndefined();
    applyAdmin(s, { t: "kickoff" }, 0);
    expect(applyAdmin(s, { t: "settings", tableCount: 6 }, 0)).toBeUndefined();
    expect(s.tableCount).toBe(6);
  });

  it("is refused once a question has started, and nothing else in the message is applied", () => {
    const s = started();
    expect(tableCountLocked(s)).toBe(true);
    expect(applyAdmin(s, { t: "settings", title: "新しい名前", tableCount: 9 }, 10)).toBe(REFUSED);
    expect(s.tableCount).toBe(3);
    expect(s.title).not.toBe("新しい名前");
    expect(buildView(s, { role: "admin", tokens: {} }, new Set(), 10).admin?.tableCountLocked).toBe(true);
    // the title alone still works
    expect(applyAdmin(s, { t: "settings", title: "新しい名前" }, 10)).toBeUndefined();
    expect(s.title).toBe("新しい名前");
  });

  it("is refused after a reveal, including a practice question", () => {
    const s = started();
    applyAdmin(s, { t: "reveal" }, 2000);
    expect(applyAdmin(s, { t: "settings", tableCount: 9 }, 3000)).toBe(REFUSED);
    const p = initialState([{ ...Q[0], practice: true }, Q[1]]);
    applyAdmin(p, { t: "start", qid: p.questions[0].id }, 0);
    applyAdmin(p, { t: "reveal" }, 2000);
    applyAdmin(p, { t: "lobby" }, 3000);
    expect(Object.keys(p.results).length).toBe(1);
    expect(applyAdmin(p, { t: "settings", tableCount: 9 }, 3000)).toBe(REFUSED);
  });

  it("can be changed again after a reset", () => {
    const s = started();
    expect(applyAdmin(s, { t: "settings", tableCount: 9 }, 10)).toBe(REFUSED);
    expect(applyAdmin(s, { t: "reset" }, 20)).toBeUndefined();
    expect(tableCountLocked(s)).toBe(false);
    expect(applyAdmin(s, { t: "settings", tableCount: 9 }, 30)).toBeUndefined();
    expect(s.tableCount).toBe(9);
  });
});

describe("send order", () => {
  const admin = (s: GameState, now = 5000) => buildView(s, { role: "admin", tokens: {} }, new Set(), now);

  it("numbers the tables in the order they pressed 回答, on every view", () => {
    const s = started(100);
    applyTable(s, 3, { t: "submit", v: 10 }, 1500);
    applyTable(s, 1, { t: "move", v: 40 }, 1600);
    applyTable(s, 1, { t: "submit", v: 40 }, 2500);
    const screen = buildView(s, { role: "screen" }, new Set(), 3000);
    expect(screen.tables.map((t) => t.order)).toEqual([2, undefined, 1]);
    expect(admin(s).answers?.find((a) => a.n === 3)?.at).toBe(1500);
  });

  it("puts a table that sends again after 修正する behind the others", () => {
    const s = started();
    applyTable(s, 1, { t: "submit", v: 10 }, 1000);
    applyTable(s, 2, { t: "submit", v: 20 }, 2000);
    applyTable(s, 1, { t: "unsubmit" }, 3000);
    expect(s.answers[1].at).toBeUndefined();
    expect(admin(s).tables.map((t) => t.order)).toEqual([undefined, 1, undefined]);
    applyTable(s, 1, { t: "submit", v: 15 }, 4000);
    expect(admin(s).tables.map((t) => t.order)).toEqual([2, 1, undefined]);
  });

  it("keeps the first time when 回答 arrives twice", () => {
    const s = started();
    applyTable(s, 1, { t: "submit", v: 10 }, 1000);
    applyTable(s, 1, { t: "submit", v: 10 }, 1800);
    expect(s.answers[1].at).toBe(1000);
  });

  it("keeps each question's send times after the reveal, for the admin only", () => {
    const s = started(100);
    applyTable(s, 2, { t: "submit", v: 10 }, 900);
    applyTable(s, 1, { t: "submit", v: 70 }, 1200);
    applyTable(s, 3, { t: "move", v: 50 }, 1300); // never sent: no time
    applyAdmin(s, { t: "reveal" }, 2000);
    const r = s.results[s.questions[0].id];
    expect(r.startedAt).toBe(100);
    expect(r.at).toEqual({ 1: 1200, 2: 900 });
    expect(arrivalOrder(r.at)).toEqual([2, 1]);
    // the next question starts afresh; the first one's record stays
    applyAdmin(s, { t: "start", qid: s.questions[1].id }, 3000);
    expect(admin(s).tables.every((t) => t.order === undefined)).toBe(true);
    expect(admin(s).admin?.results[s.questions[0].id].at).toEqual({ 1: 1200, 2: 900 });
    expect(buildView(s, { role: "screen" }, new Set(), 3000).admin).toBeUndefined();
  });

  it("records free-input answers too, and keeps them through a re-score", () => {
    const s = initialState([{ ...Q[0], answer: "森" }]);
    s.tableCount = 2;
    applyAdmin(s, { t: "start", qid: s.questions[0].id }, 0);
    applyTable(s, 2, { t: "submitText", text: "森" }, 700);
    applyAdmin(s, { t: "reveal" }, 2000);
    expect(s.results[s.questions[0].id].at).toEqual({ 2: 700 });
  });

  it("orders equal times by table number", () => {
    expect(arrivalOrder({ 5: 10, 2: 10, 9: 3 })).toEqual([9, 2, 5]);
    expect(arrivalOrder(undefined)).toEqual([]);
  });
});

describe("ぴったり", () => {
  // 0〜100%, target 75.5 in steps of 0.5; a miss of 1 point is 1% of the width
  const reveal = (s: GameState, i: number, v: number) => {
    applyAdmin(s, { t: "start", qid: s.questions[i].id }, 0);
    applyTable(s, 1, { t: "submit", v }, 100);
    applyAdmin(s, { t: "reveal" }, 200);
    return buildView(s, { role: "screen" }, new Set(), 300).result?.pittari;
  };
  const game = (step = 0.5) => {
    const q = { ...Q[0], step };
    const s = initialState([q, { ...q, prompt: "二問目" }, { ...q, prompt: "三問目" }, { ...q, prompt: "四問目" }]);
    s.tableCount = 2;
    return s;
  };

  it("is ぴったり (1) on the 正解, EXCELLENT (0) within 1 point, nothing past it", () => {
    const s = game();
    expect(reveal(s, 0, 75.5)).toBe(1);
    expect(reveal(s, 1, 40)).toBeUndefined();
    expect(reveal(s, 2, 75)).toBe(0);
    expect(reveal(s, 3, 74.5)).toBe(0);
    expect(reveal(game(), 0, 74)).toBeUndefined();
  });

  it("is EXCELLENT, not ぴったり, for a near miss that rounds to ズレ0点", () => {
    expect(reveal(game(0.01), 0, 75.52)).toBe(0);
  });

  it("counts the steps either side as ぴったり when the 正解 falls between two", () => {
    expect(reveal(game(1), 0, 75)).toBe(1);
    expect(reveal(game(1), 0, 76)).toBe(1);
    expect(reveal(game(1), 0, 74)).toBeUndefined();
  });

  it("stays the same when the projector reconnects", () => {
    const s = game();
    reveal(s, 0, 75.5);
    expect(buildView(s, { role: "screen" }, new Set(), 900).result?.pittari).toBe(1);
  });

  it("is never given to a free-input question", () => {
    const s = initialState([{ ...Q[0], answer: "森" }]);
    s.tableCount = 1;
    applyAdmin(s, { t: "start", qid: s.questions[0].id }, 0);
    applyTable(s, 1, { t: "submitText", text: "森" }, 100);
    applyAdmin(s, { t: "reveal" }, 200);
    expect(buildView(s, { role: "screen" }, new Set(), 300).result?.pittari).toBeUndefined();
  });
});

describe("特別賞", () => {
  // Q[0] (0〜100%, 正解 75.5) is the 特別賞 question; three tables answer it, then the podium is shown.
  function special(answers: Record<number, number>): GameState {
    const s = initialState(Q);
    s.tableCount = 3;
    applyAdmin(s, { t: "special", id: s.questions[0].id }, 0);
    applyAdmin(s, { t: "start", qid: s.questions[0].id }, 0);
    for (const [n, v] of Object.entries(answers)) applyTable(s, Number(n), { t: "submit", v }, 100);
    applyAdmin(s, { t: "reveal" }, 200);
    applyAdmin(s, { t: "start", qid: s.questions[1].id }, 300);
    applyAdmin(s, { t: "reveal" }, 400);
    applyAdmin(s, { t: "finale" }, 500);
    return s;
  }
  const step = (s: GameState) => applyAdmin(s, { t: "specialNext" }, 600);

  it("moves to one question at a time, and not onto a practice or free-input question", () => {
    const s = initialState([...Q, { prompt: "練習", left: "0", right: "10", target: 5, practice: true }]);
    applyAdmin(s, { t: "special", id: s.questions[0].id }, 0);
    applyAdmin(s, { t: "special", id: s.questions[1].id }, 0);
    expect(s.questions.map((q) => !!q.special)).toEqual([false, true, false]);
    expect(applyAdmin(s, { t: "special", id: s.questions[2].id }, 0)).toBeTruthy();
    applyAdmin(s, { t: "special", id: null }, 0);
    expect(s.questions.some((q) => q.special)).toBe(false);
  });

  it("comes after 1位, in three steps, and names the closest table", () => {
    const s = special({ 1: 70, 2: 76, 3: 90 });
    expect(step(s)).toBeTruthy(); // the podium isn't out yet
    for (let i = 0; i < podium(s).length; i++) place(s, 500);
    expect(step(s)).toBeUndefined();
    expect(buildView(s, { role: "screen" }, new Set(), 600).special).toMatchObject({ step: 1, target: "75.5%" });
    expect(buildView(s, { role: "screen" }, new Set(), 600).special!.winner).toBeUndefined();
    step(s);
    step(s); // step 3: a drumroll, the winner not named yet
    expect(buildView(s, { role: "screen" }, new Set(), 600).special).toMatchObject({ step: 3, drumming: true });
    expect(buildView(s, { role: "screen" }, new Set(), 600).special!.winner).toBeUndefined();
    applyAdmin(s, { t: "drumStop" }, 600 + DRUM_MIN_MS);
    expect(buildView(s, { role: "screen" }, new Set(), 600).special!.winner).toEqual({ n: 2, name: "テーブル2", miss: "0.5%" });
    expect(step(s)).toBeTruthy(); // done
  });

  it("gives a tie to the table that pressed 回答 first, and lets the screen show the fight", () => {
    const s = special({ 1: 75, 2: 76, 3: 90 }); // 1 and 2 are both 0.5 off
    const id = s.questions.find((q) => q.special)!.id;
    s.results[id].startedAt = 1000;
    s.results[id].at = { 1: 21_400, 2: 19_440, 3: 5000 };
    for (let i = 0; i < podium(s).length; i++) place(s, 500);
    step(s);
    step(s);
    expect(buildView(s, { role: "admin", tokens: {} }, new Set(), 600).admin!.special).toMatchObject({ tie: null, rows: [{ n: 2, sentText: "18.4秒" }, { n: 1, sentText: "20.4秒" }, { n: 3 }] });
    expect(step(s)).toBeUndefined();
    const drum = buildView(s, { role: "screen" }, new Set(), 600).special!;
    expect(drum.duel).toEqual([{ n: 1, name: "テーブル1" }, { n: 2, name: "テーブル2" }]); // nothing tells who wins
    expect(drum.winner).toBeUndefined();
    applyAdmin(s, { t: "drumStop" }, 600 + DRUM_MIN_MS);
    const won = buildView(s, { role: "screen" }, new Set(), 600).special!;
    expect(won.winner!.n).toBe(2);
    expect(won.duel!.map((d) => d.sent)).toEqual(["18.4秒", "20.4秒"]);
  });

  it("tells close times apart, and puts a table that ran out of time last", () => {
    const row = (n: number, sent?: number) => ({ n, name: "", miss: 0, adjust: 0, ...(sent === undefined ? {} : { sent }) });
    expect(sentTexts([row(1, 12_340), row(2, 12_349), row(3)])).toEqual(["12.34秒", "12.35秒", "時間切れ"]);
    expect(sentTexts([row(1, 12_300), row(2)])).toEqual(["12.3秒", "時間切れ"]);
    expect(specialTie([row(1, 12_300), row(2)])).toBeNull();
    expect(specialTie([row(1, 5), row(2), row(3)])).toBeNull();
    expect(specialTie([row(1), row(2)])).toEqual([1, 2]);
  });

  it("won't name a winner while two tables that ran out of time are tied, until the admin adjusts one", () => {
    const s = special({ 1: 75, 2: 76, 3: 90 }); // both 0.5 off
    s.results[s.questions.find((q) => q.special)!.id].at = { 3: 100 }; // neither pressed 回答
    for (let i = 0; i < podium(s).length; i++) place(s, 500);
    step(s);
    step(s);
    expect(buildView(s, { role: "admin", tokens: {} }, new Set(), 600).admin!.special!.tie).toEqual([1, 2]);
    expect(step(s)).toBeTruthy();
    applyAdmin(s, { t: "specialAdjust", n: 1, delta: 1 }, 600);
    expect(buildView(s, { role: "admin", tokens: {} }, new Set(), 600).admin!.special!.tie).toBeNull();
    expect(step(s)).toBeUndefined();
    applyAdmin(s, { t: "drumStop" }, 600 + DRUM_MIN_MS);
    expect(buildView(s, { role: "screen" }, new Set(), 600).special!.winner!.n).toBe(2);
    expect(scoreOf(s, 1)).toBe(scoreOf(special({ 1: 75, 2: 76, 3: 90 }), 1)); // the totals don't move
  });
});

describe("島耕作特別賞", () => {
  // Q[0] is the 島耕作特別賞 question and Q[1] the 特別賞 one; three tables answer both.
  function both(): GameState {
    const s = initialState(Q);
    s.tableCount = 3;
    applyAdmin(s, { t: "special", id: s.questions[0].id, kind: "shima" }, 0);
    applyAdmin(s, { t: "special", id: s.questions[1].id }, 0);
    for (const [i, answers] of [[0, { 1: 70, 2: 76, 3: 90 }], [1, { 1: 1, 2: 9, 3: 9 }]] as const) {
      applyAdmin(s, { t: "start", qid: s.questions[i].id }, 0);
      for (const [n, v] of Object.entries(answers)) applyTable(s, Number(n), { t: "submit", v }, 100);
      applyAdmin(s, { t: "reveal" }, 200);
    }
    applyAdmin(s, { t: "finale" }, 500);
    for (let i = 0; i < podium(s).length - 1; i++) place(s, 500);
    return s; // every place but 1位 is out
  }
  const next = (s: GameState, kind?: "shima") => applyAdmin(s, { t: "specialNext", kind }, 600);

  it("can't be on the 特別賞's question", () => {
    const s = initialState(Q);
    applyAdmin(s, { t: "special", id: s.questions[0].id }, 0);
    expect(applyAdmin(s, { t: "special", id: s.questions[0].id, kind: "shima" }, 0)).toBeTruthy();
    expect(s.questions[0].shima).toBeUndefined();
  });

  it("is skipped, saying why, when nobody answered its question", () => {
    const s = initialState(Q);
    s.tableCount = 3;
    applyAdmin(s, { t: "special", id: s.questions[0].id, kind: "shima" }, 0);
    applyAdmin(s, { t: "special", id: s.questions[1].id }, 0);
    applyAdmin(s, { t: "start", qid: s.questions[0].id }, 0);
    applyAdmin(s, { t: "reveal" }, 200);
    applyAdmin(s, { t: "finale" }, 500);
    while ((s.shown ?? 0) < podium(s).length - 1) place(s, 500);
    expect(next(s, "shima")).toContain("回答しなかった");
    while ((s.shown ?? 0) < podium(s).length) place(s, 500); // 1位 doesn't wait for it
    expect(next(s)).toContain("出題されていない");
    const a = buildView(s, { role: "admin", tokens: {} }, new Set(), 600).admin!;
    expect([a.shima!.played, a.special!.played, a.shima!.rows.length]).toEqual([true, false, 0]);
  });

  it("comes just before 1位, which waits for it", () => {
    const s = both();
    const total = podium(s).length;
    expect(next(s)).toBeTruthy(); // the 特別賞 can't start before 1位
    expect(applyAdmin(s, { t: "finaleNext" }, 600)).toBeTruthy(); // nor 1位 before this
    next(s, "shima");
    next(s, "shima");
    next(s, "shima");
    expect(buildView(s, { role: "screen" }, new Set(), 600).shima).toMatchObject({ step: 3, drumming: true, prize: "" });
    applyAdmin(s, { t: "settings", shimaPrize: " ワイン " }, 600); // its own, apart from the 特別賞's
    expect(buildView(s, { role: "screen" }, new Set(), 600).shima!.prize).toBe("ワイン");
    expect(buildView(s, { role: "admin", tokens: {} }, new Set(), 600).admin).toMatchObject({ prize: DEFAULT_PRIZE, shimaPrize: "ワイン" });
    applyAdmin(s, { t: "drumStop" }, 600 + DRUM_MIN_MS);
    expect(buildView(s, { role: "screen" }, new Set(), 600).shima!.winner!.n).toBe(2);
    expect(next(s, "shima")).toBeTruthy(); // done
    expect(next(s)).toBeTruthy(); // 1位 is still to come
    // 1位's drumroll: the award leaves the screen, and 1位 isn't given away
    expect(applyAdmin(s, { t: "finaleNext" }, 600)).toBeUndefined();
    const v = buildView(s, { role: "screen" }, new Set(), 600);
    expect(v.shima).toBeUndefined();
    expect(v.finale).toMatchObject({ shown: total, drumming: true });
    expect(v.finale!.places[total - 1].tables[0].name).toBe("");
    expect(placesNamed(s)).toBe(total - 1);
    applyAdmin(s, { t: "drumStop" }, 600 + DRUM_MIN_MS);
    expect(placesNamed(s)).toBe(total);
    expect(next(s)).toBeUndefined();
    expect(buildView(s, { role: "screen" }, new Set(), 600).special).toMatchObject({ step: 1 });
  });
});

describe("まとめて変更", () => {
  const free = { prompt: "x", left: "", right: "", target: 0, answer: "a", worth: 7 };
  it("changes only the questions still to be played, and 配点 only on counted dial ones", () => {
    const s = initialState([Q[0], Q[1], Q[1], free, { ...Q[1], practice: true }]);
    s.tableCount = 3;
    const [done, live, dial, f, pr] = s.questions;
    applyAdmin(s, { t: "special", id: dial.id }, 0);
    applyAdmin(s, { t: "start", qid: done.id }, 0);
    applyAdmin(s, { t: "reveal" }, 100);
    applyAdmin(s, { t: "start", qid: live.id }, 200);
    const before = { ...pr };
    expect(applyAdmin(s, { t: "bulk", seconds: 30 }, 300)).toBeUndefined();
    expect(applyAdmin(s, { t: "bulk", worth: 50 }, 300)).toBeUndefined();
    expect([dial, f, pr].map((q) => q.seconds)).toEqual([30, 30, 30]);
    expect([done, live].map((q) => q.seconds)).toEqual([60, 60]);
    expect([done, live, dial, f, pr].map((q) => q.worth)).toEqual([100, 100, 50, 7, before.worth]);
    expect(dial.special).toBe(true);
  });
  it("refuses values out of range", () => {
    const s = initialState(Q);
    expect(applyAdmin(s, { t: "bulk", seconds: 3 }, 0)).toContain("所要時間");
    expect(applyAdmin(s, { t: "bulk", worth: 1.5 }, 0)).toContain("配点");
    expect(applyAdmin(s, { t: "bulk" }, 0)).toBeTruthy();
    expect(s.questions.every((q) => q.seconds === 60 && q.worth === 100)).toBe(true);
  });
});

describe("wins (the 3D tree's ornaments)", () => {
  it("tells the projector each played question's closest tables, and nobody for a free question all got wrong", () => {
    const s = initialState([Q[0], { prompt: "ケーキは？", left: "", right: "", target: 0, answer: "ホットケーキ", worth: 100 }]);
    s.tableCount = 3;
    const play = (i: number, answer: (n: number) => void) => {
      applyAdmin(s, { t: "start", qid: s.questions[i].id }, 0);
      for (const n of [1, 2, 3]) answer(n);
      applyAdmin(s, { t: "close" }, 1000);
      expect(applyAdmin(s, { t: "reveal" }, 1000)).toBeUndefined();
    };
    play(0, (n) => applyTable(s, n, { t: "submit", v: n === 3 ? 10 : 70 }, 500));
    play(1, (n) => applyTable(s, n, { t: "submitText", text: "チーズケーキ" }, 500));
    const view = (role: "screen" | "table") => buildView(s, role === "screen" ? { role } : { role, n: 1 }, new Set(), 1000);
    expect(view("screen").wins).toEqual([{ q: s.questions[0].id, ns: [1, 2] }, { q: s.questions[1].id, ns: [] }]);
    expect(view("table").wins).toBeUndefined();
  });
});

describe("the ending", () => {
  const play = (s: GameState, i: number, v: Record<number, number>, t = 0) => {
    applyAdmin(s, { t: "start", qid: s.questions[i].id }, t);
    for (const [n, x] of Object.entries(v)) applyTable(s, Number(n), { t: "submit", v: x }, t);
    applyAdmin(s, { t: "close" }, t);
    applyAdmin(s, { t: "reveal" }, t);
  };
  const game = () => {
    const s = initialState([
      { prompt: "A", left: "0%", right: "100%", target: 50 },
      { prompt: "B", left: "0%", right: "100%", target: 20 },
      { prompt: "C", left: "", right: "", target: 0, answer: "雪" },
      { prompt: "練習", left: "0%", right: "100%", target: 10, practice: true },
    ]);
    s.tableCount = 5;
    return s;
  };

  it("finds what each table did best, and never on the practice question", () => {
    const s = game();
    play(s, 3, { 1: 10, 2: 10, 3: 10, 4: 10, 5: 10 });
    play(s, 0, { 1: 50, 2: 60, 3: 90, 4: 70 });
    play(s, 1, { 1: 25, 2: 24, 3: 60, 4: 40 });
    applyAdmin(s, { t: "start", qid: s.questions[2].id }, 0);
    applyTable(s, 3, { t: "submitText", text: "雪" }, 0);
    applyTable(s, 4, { t: "submitText", text: "雨" }, 0);
    applyAdmin(s, { t: "reveal" }, 0);
    const { list, totals } = feats(s);
    expect(list.map((f) => [f.n, f.kind, f.rank, f.v])).toEqual([
      [1, "exact", 1, 1], [2, "closest", 1, 1], [3, "flash", 1, 0], [4, "fast", 1, 0], [5, "none", 0, 0],
    ]);
    expect(totals).toEqual({ tables: 4, questions: 3, exact: 1 });
  });

  it("ranks the tables truly on the whole game", () => {
    const s = initialState(Array.from({ length: 6 }, (_, i) => ({ prompt: `Q${i}`, left: "0%", right: "100%", target: 50, worth: 100 })));
    s.tableCount = 6;
    // how far off each table is on each question, and how many seconds it takes
    const off: Record<number, number[]> = { 1: [0, 0, 30, 1, 40, 30], 2: [40, 40, 40, 2, 2, 2], 3: [12, 12, 12, 12, 12, 12], 4: [20, 20, 20, 30, 35, 20], 5: [25, 25, 25, 31, 30, 25], 6: [30, 30, 30, 35, 36, 45] };
    const secs: Record<number, number> = { 1: 20, 2: 21, 3: 22, 4: 5, 5: 40, 6: 23 };
    s.questions.forEach((q, i) => {
      const t = i * 100_000;
      applyAdmin(s, { t: "start", qid: q.id }, t);
      for (const n of [1, 2, 3, 4, 5, 6]) applyTable(s, n, { t: "submit", v: 50 + off[n][i] }, t + secs[n] * 1000);
      applyAdmin(s, { t: "close" }, t + 50_000);
      applyAdmin(s, { t: "reveal" }, t + 50_000);
    });
    const { list } = feats(s);
    expect(list.map((f) => [f.n, f.kind, f.rank, f.v])).toEqual([
      [1, "exact", 1, 2], [2, "rally", 1, 3], [3, "steady", 1, 12], [4, "fast", 1, 5], [5, "slow", 1, 40], [6, "slow", 2, 23],
    ]);
  });

  it("says who won what", () => {
    const s = game();
    play(s, 0, { 1: 50, 2: 60, 3: 90, 4: 70, 5: 30 });
    expect(feats(s).list.map((f) => f.won.join())).toEqual(["優勝", "2位", "", "3位", "3位"]);
  });

  it("starts only once 1位 is named, and goes with the next 全問終了", () => {
    const s = game();
    play(s, 0, { 1: 50, 2: 60, 3: 90, 4: 70, 5: 30 });
    applyAdmin(s, { t: "finale" }, 0);
    expect(applyAdmin(s, { t: "credits", on: true }, 0)).toBeTruthy();
    let t = 0;
    for (const _ of podium(s)) {
      applyAdmin(s, { t: "finaleNext" }, t);
      expect(applyAdmin(s, { t: "credits", on: true }, t)).toBeTruthy(); // the drumroll is on
      applyAdmin(s, { t: "drumStop" }, (t += DRUM_MIN_MS));
    }
    expect(applyAdmin(s, { t: "credits", on: true }, t)).toBeUndefined();
    const view = (role: "screen" | "table") => buildView(s, role === "table" ? { role, n: 1 } : { role }, new Set(), t);
    expect(view("screen").credits).toMatchObject({ at: t, feats: { length: 5 }, totals: { questions: 1 } });
    expect(view("table").credits!.feats).toEqual([]); // the phones don't get the others' results
    applyAdmin(s, { t: "credits", on: false }, t);
    expect(view("screen").credits).toBeUndefined();
    applyAdmin(s, { t: "credits", on: true }, t);
    applyAdmin(s, { t: "finale" }, t);
    expect(view("screen").credits).toBeUndefined();
  });
});

describe("the 賞品 at the finale", () => {
  const D = (prompt: string) => ({ prompt, left: "0", right: "100", target: 50 });
  function finale() {
    const s = initialState([D("A"), D("B")]);
    s.tableCount = 4;
    const [a, b] = s.questions;
    applyAdmin(s, { t: "special", id: a.id }, 0);
    applyAdmin(s, { t: "special", id: b.id, kind: "shima" }, 0);
    for (const q of [a, b]) {
      applyAdmin(s, { t: "start", qid: q.id }, 0);
      for (let n = 1; n <= 4; n++) applyTable(s, n, { t: "submit", v: 50 + n }, 1000 + n);
      applyAdmin(s, { t: "reveal" }, 2000);
    }
    applyAdmin(s, { t: "finale" }, 3000);
    return s;
  }
  const screen = (s: ReturnType<typeof initialState>) => buildView(s, { role: "screen" }, new Set(), 0);
  const admin = (s: ReturnType<typeof initialState>) => buildView(s, { role: "admin", tokens: {} }, new Set(), 0).admin!;
  let now = 10_000;
  const go = (s: ReturnType<typeof initialState>, m: Parameters<typeof applyAdmin>[1]) => applyAdmin(s, m, (now += 5000));

  it("comes after a podium place is named, and before the question of the two awards", () => {
    const s = finale();
    go(s, { t: "settings", prize: "券", shimaPrize: "珈琲", placePrizes: { 3: "三", 1: "一" }, givers: { special: "山田様", shima: "" } });
    expect(go(s, { t: "gift" })).toBeDefined(); // nothing announced yet
    go(s, { t: "finaleNext" });
    expect(go(s, { t: "gift" })).toBeDefined(); // the drumroll is on
    go(s, { t: "drumStop" });
    expect(screen(s).finale!.gift).toBeUndefined();
    expect(admin(s).gift).toMatchObject({ kind: "place", rank: 3, text: "三", shown: false });
    expect(go(s, { t: "gift" })).toBeUndefined();
    expect(screen(s).finale!.gift).toEqual({ rank: 3, text: "三" });
    go(s, { t: "finaleNext" });
    expect(screen(s).finale!.gift).toBeUndefined();
    go(s, { t: "drumStop" });
    expect(admin(s).gift).toBeNull(); // 2位's isn't filled in
    go(s, { t: "specialNext", kind: "shima" });
    expect(screen(s).shima!.intro).toBe(false);
    go(s, { t: "gift" });
    expect(screen(s).shima).toMatchObject({ step: 1, intro: true, prize: "珈琲", giver: "" });
    go(s, { t: "specialNext", kind: "shima" });
    expect(screen(s).shima).toMatchObject({ step: 2, intro: false });
    expect(admin(s).gift).toBeNull();
    go(s, { t: "specialNext", kind: "shima" });
    go(s, { t: "drumStop" });
    go(s, { t: "finaleNext" });
    go(s, { t: "drumStop" });
    go(s, { t: "gift" });
    expect(screen(s).finale!.gift).toEqual({ rank: 1, text: "一" });
    go(s, { t: "specialNext" });
    expect(screen(s).finale!.gift).toBeUndefined();
    go(s, { t: "gift" });
    expect(screen(s).special).toMatchObject({ step: 1, intro: true, prize: "券", giver: "山田様" });
    go(s, { t: "reset" });
    expect(s.gift).toBe(false);
    expect(s.placePrizes).toMatchObject({ 1: "一", 3: "三" }); // a reset keeps what was prepared
  });
});

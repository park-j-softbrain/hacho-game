import { expect, it } from "vitest";
import { type GameState, DRUM_MIN_MS, applyAdmin, applyTable, buildView, initialState } from "../shared/game";
import { nextStep } from "../shared/next";

const Q = [
  { prompt: "練習", left: "0", right: "100", target: 5, practice: true },
  { prompt: "A", left: "0", right: "100", target: 40 },
  { prompt: "B", left: "", right: "", target: 0, answer: "ケーキ" },
  { prompt: "C", left: "0", right: "100", target: 70 },
  { prompt: "D", left: "0", right: "100", target: 20 },
];

// 「次へ」 alone takes the show from the lobby to the ending, with every scene in it, whatever is marked and tied
it.each([true, false])("次へ reaches the ending (special awards: %s)", (awards) => {
  const s: GameState = initialState([]);
  let now = 1_000_000;
  const admin = () => buildView(s, { role: "admin", tokens: {} }, new Set(), now);
  const must = (m: Parameters<typeof applyAdmin>[1]) => expect(applyAdmin(s, m, now), JSON.stringify(m)).toBeUndefined();
  must({ t: "questions", questions: Q as never });
  must({ t: "settings", tableCount: 6 });
  for (const q of s.questions) { delete q.special; delete q.shima; }
  if (awards) { must({ t: "special", id: s.questions[1].id }); must({ t: "special", id: s.questions[3].id, kind: "shima" }); }
  const seen: string[] = [];
  for (let i = 0; i < 80; i++) {
    const step = nextStep(admin());
    if (!step) break;
    seen.push(step.label);
    step.msgs.forEach(must);
    now += DRUM_MIN_MS + 1000;
    // tables 1 to 3 always equally close: the awards come out tied
    if (s.phase === "open")
      for (let n = 1; n <= 6; n++) applyTable(s, n, admin().question!.free ? { t: "submitText", text: "ケーキ" } : { t: "submit", v: n <= 3 ? 30 : n * 10 }, now);
  }
  expect(nextStep(admin())).toBeNull();
  expect(s.credits).toBeDefined();
  expect(s.questions.every((q) => s.results[q.id])).toBe(true);
  expect(seen.filter((x) => x.includes("途中経過")).length).toBe(1);
  expect(seen.filter((x) => x.includes("特別賞")).length).toBe(awards ? 6 : 0);
});

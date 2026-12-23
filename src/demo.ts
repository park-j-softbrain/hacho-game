import { useEffect, useState } from "preact/hooks";
import { type AdminMsg, type TableMsg, type View, answerKeywords, isFree, normalizeAnswer } from "../shared/game";
import { storage } from "./net";

// デモモード: this admin page plays every table, so one person can press through a whole game. It speaks for them over its
// own connection, which also works where WebSockets are blocked (net.ts). A table with a phone answers for itself: the
// server drops the demo's answer. It ends with the page (a reload too): nothing is left that could answer in the real game.

const JOIN_EVERY = 500; // ms between two tables joining
const AGAIN = 5000; // ms: how often the server hears which tables are there (worker/game.ts DEMO_ONLINE_MS)
const FIRST = 1200, LAST = 9000; // ms after a question comes out: the answers arrive in between
const WRONG = ["サンタさん", "わかりません", "クリスマスケーキ", "みかん", "雪だるま", "富士山", "ひみつ"];

type Send = (m: AdminMsg) => unknown;
let send: Send = () => {};
let seated: number[] = [], joining: number[] = [], timers: number[] = [], joinTimer = 0, againTimer = 0, on = false, asked = "", latest: View | null = null;
const watchers = new Set<() => void>();
const tell = () => watchers.forEach((f) => f());
const say = (n: number, m: TableMsg) => seated.includes(n) && send({ t: "demoAnswer", n, m });

// Some tables are better than others, one now and then is spot on, and one now and then is far off.
function answer(n: number, view: View) {
  const q = view.admin!.questions.find((x) => x.id === view.qid);
  if (!q || !view.question) return;
  if (isFree(q)) {
    const keys = answerKeywords(q.answer!), wrong = WRONG.filter((w) => !keys.some((k) => normalizeAnswer(w).includes(k)));
    const right = q.answer!.split(/[/／]/)[0].trim();
    return say(n, { t: "submitText", text: Math.random() < 0.45 ? right : wrong[Math.floor(Math.random() * wrong.length)] });
  }
  const { min, max } = view.question.scale, skill = 0.05 + 0.16 * ((n * 0.618) % 1), r = Math.random();
  const off = r < 0.06 ? 0 : (Math.random() + Math.random() - 1) * (r > 0.94 ? 0.9 : skill * 2);
  say(n, { t: "submit", v: Math.min(max, Math.max(min, q.target + off * (max - min))) });
}

function follow(view: View) {
  latest = view;
  if (!on) return;
  // a question came out (or came out again): each table answers once, at its own moment
  const now = view.phase === "open" ? `${view.qid} ${view.startedAt}` : "";
  if (now === asked) return;
  asked = now;
  timers.forEach(clearTimeout);
  timers = [];
  if (!now) return;
  const last = Math.min(LAST, Math.max(FIRST, view.deadline - view.startedAt - 3000));
  for (const n of [...seated, ...joining])
    timers.push(window.setTimeout(() => latest?.phase === "open" && `${latest.qid} ${latest.startedAt}` === now && answer(n, latest), FIRST + Math.random() * (last - FIRST)));
}

export function startDemo(view: View) {
  if (on) return;
  on = true;
  asked = "";
  joining = Array.from({ length: view.admin!.tableCount }, (_, i) => i + 1);
  const next = () => {
    seated = [...seated, joining.shift()!];
    send({ t: "demo", tables: seated });
    if (joining.length) joinTimer = window.setTimeout(next, JOIN_EVERY);
    tell();
  };
  againTimer = window.setInterval(() => send({ t: "demo", tables: seated }), AGAIN);
  follow(view);
  next();
}

export function stopDemo() {
  on = false;
  clearTimeout(joinTimer);
  clearInterval(againTimer);
  timers.forEach(clearTimeout);
  seated = [];
  joining = [];
  timers = [];
  send({ t: "demo", tables: [] });
  tell();
}

// Scores the demo left behind stay marked in this browser until the game is reset.
const LEFT = "demo-left";
export function useDemo(view: View, via: Send) {
  send = via;
  const [, redraw] = useState(0);
  useEffect(() => { const f = () => redraw((x) => x + 1); watchers.add(f); return () => void watchers.delete(f); }, []);
  useEffect(() => follow(view), [view]);
  const played = view.phase !== "lobby" || view.admin!.questions.some((q) => q.done);
  useEffect(() => {
    if (on && played) storage.set(LEFT, "1");
    if (!on && !played) storage.set(LEFT, "");
  }, [on, played]);
  return { on, tables: seated.length, joining: joining.length, played, left: !on && played && storage.get(LEFT) === "1" };
}

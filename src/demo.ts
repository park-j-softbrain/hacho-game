import { useEffect, useState } from "preact/hooks";
import { type View, answerKeywords, isFree, normalizeAnswer } from "../shared/game";
import { storage } from "./net";

// デモモード: this admin page plays every table that has no phone of its own, so one person can press through a whole game.
// Each table joins and answers over its own connection, just as a phone does; the server knows nothing of it. It ends with
// the page (a reload too): nothing is left running that could answer in the real game.

const JOIN_EVERY = 350; // ms between two tables joining
const FIRST = 1200, LAST = 9000; // ms after a question comes out: the answers arrive in between
const WRONG = ["サンタさん", "わかりません", "クリスマスケーキ", "みかん", "雪だるま", "富士山", "ひみつ"];

type Seat = { n: number; ws: WebSocket | null; ping?: number };
let seats = new Map<number, Seat>();
let joining: number[] = [], timers: number[] = [], joinTimer = 0, on = false, asked = "", latest: View | null = null;
const watchers = new Set<() => void>();
const tell = () => watchers.forEach((f) => f());

function join(n: number, token: string) {
  const seat: Seat = { n, ws: null };
  seats.set(n, seat);
  const open = () => {
    if (!on || seats.get(n) !== seat) return;
    const ws = (seat.ws = new WebSocket(`${location.protocol === "https:" ? "wss" : "ws"}://${location.host}/ws?role=table&n=${n}&k=${token}`));
    let refused = false;
    ws.onopen = () => (seat.ping = window.setInterval(() => ws.readyState === WebSocket.OPEN && ws.send("ping"), 20_000));
    ws.onmessage = (e) => { if (typeof e.data === "string" && e.data.includes('"t":"fatal"')) refused = true; };
    ws.onclose = () => { clearInterval(seat.ping); if (!refused) setTimeout(open, 2000); };
  };
  open();
}

const say = (n: number, m: unknown) => { const ws = seats.get(n)?.ws; if (ws?.readyState === WebSocket.OPEN) ws.send(JSON.stringify(m)); };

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
  for (const n of [...seats.keys(), ...joining])
    timers.push(window.setTimeout(() => latest?.phase === "open" && `${latest.qid} ${latest.startedAt}` === now && answer(n, latest), FIRST + Math.random() * (last - FIRST)));
}

export function startDemo(view: View) {
  if (on) return;
  on = true;
  asked = "";
  latest = view;
  const { tokens, tableCount } = view.admin!;
  // a table with a phone in someone's hands is left to them
  joining = Array.from({ length: tableCount }, (_, i) => i + 1).filter((n) => !view.tables.find((t) => t.n === n)?.online);
  const next = () => {
    const n = joining.shift();
    if (n !== undefined) join(n, tokens[n]);
    if (joining.length) joinTimer = window.setTimeout(next, JOIN_EVERY);
    tell();
  };
  follow(view);
  next();
}

export function stopDemo() {
  on = false;
  clearTimeout(joinTimer);
  timers.forEach(clearTimeout);
  joining = [];
  timers = [];
  const old = seats;
  seats = new Map();
  for (const s of old.values()) { clearInterval(s.ping); s.ws?.close(); }
  tell();
}

// Scores the demo left behind stay marked in this browser until the game is reset.
const LEFT = "demo-left";
export function useDemo(view: View) {
  const [, redraw] = useState(0);
  useEffect(() => { const f = () => redraw((x) => x + 1); watchers.add(f); return () => void watchers.delete(f); }, []);
  useEffect(() => follow(view), [view]);
  const played = view.phase !== "lobby" || view.admin!.questions.some((q) => q.done);
  useEffect(() => {
    if (on && played) storage.set(LEFT, "1");
    if (!on && !played) storage.set(LEFT, "");
  }, [on, played]);
  return { on, tables: seats.size, joining: joining.length, played, left: !on && played && storage.get(LEFT) === "1" };
}

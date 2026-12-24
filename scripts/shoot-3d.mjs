// Pictures of /screen3d through a whole game: npm run dev -- --port 5184, then node scripts/shoot-3d.mjs outdir
// It RESETS the local game. ONLY=round,color,… runs just those parts. W=1920 H=1080 for another size.
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
const OUT = process.argv[2], HOST = `localhost:${process.env.PORT ?? 5184}`, ONLY = process.env.ONLY?.split(","), W = +(process.env.W ?? 1280), H = +(process.env.H ?? 720);
const cdpPort = +(process.env.CDP ?? 9335);
mkdirSync(OUT, { recursive: true });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const open = (q) => new Promise((res, rej) => {
  const ws = new WebSocket(`ws://${HOST}/ws?${q}`);
  ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.t === "state") ws.last = m; if (m.t === "error") console.log("error:", m.msg); };
  ws.onopen = async () => { for (let i = 0; i < 50 && !ws.last; i++) await wait(40); res(ws); }; ws.onerror = rej;
});
const admin = await open("role=admin&k=dev");
const send = async (m, ms = 150) => { admin.send(JSON.stringify(m)); await wait(ms); };
const Q = [
  { prompt: "富士山の高さは？", left: "2,000m", right: "5,000m", target: 3776, comment: "剣ヶ峰の標高は3,776mです" },
  { prompt: "日本で一番人口が多い市町村（東京23区を除く）、横浜市の人口はおよそ何人でしょうか？ちょっと長めのお題でも収まるか確かめます", left: "0人", right: "5,000,000人", target: 3770000, comment: "2024年の推計で約377万人。これは解説がとても長い場合の確認用の文章で、三行以上になっても枠からはみ出さないかを見ます。さらにもう一文足しておきます。" },
  { prompt: "日本の国旗の赤い丸は、正確にはどんな赤？", left: "明るい赤 #FF9A9A", right: "暗い赤 #4A0012", target: 0, color: "#BC002D", comment: "法律では「紅色」とだけ決まっています" },
  { prompt: "東京タワーが開業したのはいつ？", left: "1950年1月1日", right: "2000年12月31日", target: 3278, step: 1 },
  { prompt: "食べると「安心」するケーキはなに？", left: "", right: "", target: 0, answer: "ホットケーキ", comment: "ホッとするから" },
  { prompt: "社長が好きなカレーの辛さは？", left: "甘口", right: "激辛", target: 10 },
];
const F = [0.4, 0.5, 0.48, 0.7, 0.33, 0.55, 0.8, 0.43, 0.23, 0.63, 0.52, 0.583, 0.67, 0.13, 0.37, 0.62, 0.88, 0.47, 0.53, 0.3, 0.75, 0.65, 0.56];
const N = +(process.env.N ?? 23);
await send({ t: "reset" }); await send({ t: "questions", questions: Q }); await send({ t: "settings", tableCount: N, hideTotals: true });

const chrome = spawn(process.env.CHROME ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", ["--headless=new", "--enable-gpu", "--use-angle=metal", "--ignore-gpu-blocklist", `--remote-debugging-port=${cdpPort}`, `--user-data-dir=${mkdtempSync(join(tmpdir(), "hacho3d-"))}`, "--no-first-run", "--hide-scrollbars", "--mute-audio", "--autoplay-policy=no-user-gesture-required", ...(process.env.FLAGS?.split(" ") ?? []), "about:blank"], { stdio: "ignore" });
process.on("exit", () => chrome.kill());
let list; for (let i = 0; i < 50 && !list; i++) { try { list = await (await fetch(`http://127.0.0.1:${cdpPort}/json/list`)).json(); } catch { await wait(200); } }
const cdp = new WebSocket(list.find((t) => t.type === "page").webSocketDebuggerUrl); await new Promise((r) => (cdp.onopen = r));
let id = 0; const pending = new Map(); const logs = new Set();
cdp.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id) pending.get(m.id)?.(m);
  if (m.method === "Runtime.exceptionThrown") logs.add("EXC " + (m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text).slice(0, 500));
  if (m.method === "Runtime.consoleAPICalled" && /error|warning/.test(m.params.type)) logs.add(m.params.args.map((a) => a.value ?? a.description).join(" ").slice(0, 400)); };
const call = (method, params = {}) => new Promise((r) => { pending.set(++id, r); cdp.send(JSON.stringify({ id, method, params })); });
await call("Runtime.enable"); await call("Emulation.setDeviceMetricsOverride", { width: W, height: H, deviceScaleFactor: 1, mobile: false });
const shots = [];
const snap = async (name) => { const s = await call("Page.captureScreenshot", { format: "jpeg", quality: 90 }); writeFileSync(`${OUT}/${name}.jpg`, Buffer.from(s.result.data, "base64")); shots.push(name);
  const f = (await call("Runtime.evaluate", { expression: "document.querySelector('.world3d')?.dataset.fps", returnByValue: true })).result.result.value; console.log(name, "fps", f); };
// pictures at these seconds from now
const film = async (name, times) => { const t0 = Date.now(); for (const t of times) { await wait(Math.max(0, t0 + t * 1000 - Date.now())); await snap(`${name}-${t}`); } };
// the same for a moving camera: a still picture would hold the page up for seconds, so these come from a screencast
const cast = async (name, times, begin) => {
  const got = []; let t0 = 0;
  const hear = (e) => { const m = JSON.parse(e.data); if (m.method !== "Page.screencastFrame") return; cdp.send(JSON.stringify({ id: ++id, method: "Page.screencastFrameAck", params: { sessionId: m.params.sessionId } })); if (t0) got.push([(Date.now() - t0) / 1000, m.params.data]); };
  cdp.addEventListener("message", hear); await call("Page.startScreencast", { format: "jpeg", quality: 85, maxWidth: W, maxHeight: H });
  t0 = Date.now(); await begin(); await wait(Math.max(...times) * 1000 + 200); await call("Page.stopScreencast"); cdp.removeEventListener("message", hear);
  for (const t of times) { const f = got.reduce((a, b) => (Math.abs(b[0] - t) < Math.abs(a[0] - t) ? b : a)); writeFileSync(`${OUT}/${name}-${t}.jpg`, Buffer.from(f[1], "base64")); shots.push(`${name}-${t}`); }
  if (process.env.FILM) { // every frame, to make a film of
    const dir = `${OUT}/${name}-film`; mkdirSync(dir, { recursive: true }); const lines = got.map(([t, d], i) => { writeFileSync(`${dir}/${i}.jpg`, Buffer.from(d, "base64")); return `file ${i}.jpg\nduration ${((got[i + 1]?.[0] ?? t + 0.03) - t).toFixed(4)}`; }); writeFileSync(`${dir}/list.txt`, lines.join("\n"));
  }
  console.log(name, got.length, "frames");
};
const phones = [];
const phone = async (n) => (phones[n] ??= await open(`role=table&n=${n}&k=${admin.last.admin.tokens[n]}`));
const part = async (name, f) => { if (!ONLY || ONLY.includes(name)) await f(); };
const answers = async (count = N) => { const sc = admin.last.question.scale; for (let i = 0; i < count; i++) { (await phone(i + 1)).send(JSON.stringify({ t: "submit", v: sc.min + F[i % 23] * (sc.max - sc.min) })); await wait(15); } await wait(200); };
const start = (i) => send({ t: "start", qid: admin.last.admin.questions[i].id });

if (process.env.KIND === "shima") { await call("Page.navigate", { url: `http://${HOST}/robots.txt` }); await wait(500); await call("Runtime.evaluate", { expression: `localStorage.setItem("adminKey", "dev")` }); } // his pictures, which only the admin's browser gets
await call("Page.navigate", { url: `http://${HOST}/screen3d${process.env.QS ?? ""}` }); await wait(3500);
const key = async (k) => { for (const type of ["keyDown", "keyUp"]) await call("Input.dispatchKeyEvent", { type, key: k, code: k }); };
for (let i = 0; i < +(process.env.BRIGHT ?? 0); i++) await key("ArrowUp"); // as the host does for a dim projector
if (process.env.TOKEN) await key(process.env.TOKEN); // 5: the small AI concierges instead of the friends
await part("lobby", async () => { for (let i = 1; i <= Math.min(N, 14); i++) await phone(i); await snap("lobby"); });
// a team name comes in; then three at once, and a long one
await part("name", async () => {
  for (let i = 1; i <= Math.min(N, 16); i++) await phone(i); await wait(2500); const name = async (n, s) => (await phone(n)).send(JSON.stringify({ t: "name", name: s }));
  await cast("name", [0.2, 0.4, 0.55, 0.7, 0.9, 1.4, 2.2, 2.85, 3.1, 3.6], () => name(3, "チーム雪だるま")); await wait(800);
  await cast("names", [1.2, 3.2, 5.2, 8], async () => { await name(16, "営業部のゆかいな仲間たち　代表は佐藤です"); await name(9, "テーブル9"); await name(12, "カレー"); });
});
// every table's name at once
await part("names", async () => { const count = +(process.env.NAMES ?? N);
  const names = ["チーム雪だるま", "Snow☆Bears", "カレー", "営業一課", "トナカイ急行", "ほろ酔いサンタ", "開発の星", "おでん同盟", "TEAM 7", "経理のエース", "もみの木", "熱燗クラブ", "ジングルベルズ", "総務オールスターズ", "忘年会の主役たち", "シュトーレン", "Table Kings", "いちごショート", "北極探検隊", "波長ぴったり", "赤鼻ズ", "ケーキは別腹", "メリークリスマス会"];
  for (let i = 1; i <= N; i++) await phone(i); await wait(2500);
  await cast("names", [0.35, 1.2, 2.4, 3.2, 4.45, 5.3, 6.5, 7.35, 8.55, 9.4, 3.3 + (count - 1) * 2.07 + 1.5], async () => { for (let i = 1; i <= count; i++) phones[i].send(JSON.stringify({ t: "name", name: names[(i - 1) % 23] })); });
});
// some tables have sent a name, some have only joined, some are not here
await part("named", async () => {
  const names = ["チーム雪だるま", "Snow☆Bears", "", "カレー", "営業部のゆかいな仲間たち代表佐藤です", "テーブル6", "開発の星", "おでん同盟", "", "TEAM 7", "もみの木", "熱燗クラブ", "", "総務オールスターズ", "波長ぴったり", "", "赤鼻ズ"];
  for (let i = 1; i <= 19; i++) await phone(i); for (const [i, n] of names.entries()) if (n) phones[i + 1].send(JSON.stringify({ t: "name", name: n })); await call("Page.reload"); await wait(4500); await cast("named", [1, 3, 5], () => {});
});
await part("howto", async () => { if (!process.env.NOFLIGHT) await cast("flight", [0.9, 1.9, 2.7, 3.3, 3.7, 4.3, 5, 5.8, 6.6, 7.4, 8.2, 9, 10, 11, 12.1], () => send({ t: "howto", step: 1 }, 0)); else { await send({ t: "kickoff" }); await send({ t: "howto", step: 1 }); } await wait(1500); await film("howto", [1]); for (const [n, ts] of [[2, [3, 6.5]], [3, [1.6, 5]], [4, [2.5, 7]]]) { await send({ t: "howto", step: n }, 0); await film(`howto${n}`, ts); } await send({ t: "kickoff" }); await film("kickoff", [2.5]); });
await part("round", async () => { await start(0); await film("open", [1.5, 3.5]); await answers(15); await snap("open-15"); await answers(); await send({ t: "close" }, 0); await film("closed", [0.4, 2.6, 8, 9.3]); await send({ t: "reveal" }, 0); await film("reveal", [2, 4.2, 4.95, 6, 8.3, 11.5]); });
await part("short", async () => { await start(1); await wait(1500); await answers(); await send({ t: "close" }, 0); await wait(1500); await send({ t: "reveal" }, 0); await film("long", [1.5, 5.6, 9]); });
await part("color", async () => { await start(2); await wait(2500); await answers(); await snap("color-open"); await send({ t: "close" }); await wait(6500); await send({ t: "reveal" }); await film("color", [4.2, 9]); });
await part("date", async () => { await start(3); await wait(500); await answers(); await send({ t: "close" }); await wait(300); await send({ t: "reveal" }); await film("date", [process.env.QUICK ? 1 : 9]); });
await part("free", async () => { await start(4); await wait(2500); await snap("free-open"); for (let i = 1; i <= 9; i++) (await phone(i)).send(JSON.stringify({ t: "submitText", text: ["ホットケーキ", "パンケーキ", "チーズケーキ"][i % 3] })); await wait(300); await send({ t: "close" }); await send({ t: "reveal" }); await film("free", [3.5]); });
await part("empty", async () => { await start(5); await wait(500); await send({ t: "close" }); await wait(300); await send({ t: "reveal" }); await film("empty", [7, 9]); });
await part("scores", async () => { await send({ t: "scores" }); await film("scores", [4]); });
await part("finale", async () => { await send({ t: "finale" }); await film("finale", [2]);
  for (const r of [3, 2, 1]) { await send({ t: "finaleNext" }, 0); await film(`roll${r}`, [2.5]); await wait(2200); if (r > 1) { await send({ t: "drumStop" }, 0); await film(`hit${r}`, [2.5]); await wait(1200); } else await cast("hit1", [1, 2.5, 3.2, 4.5, 6, 8, 10, 12], () => send({ t: "drumStop" }, 0)); } });
// both 特別賞 between and after the places
await part("awards", async () => {
  for (const [i, kind] of [[1, "shima"], [3, "special"]]) await send({ t: "special", id: admin.last.admin.questions[i].id, kind });
  for (const i of [1, 3, 2]) { await start(i); await answers(); await send({ t: "close" }); await send({ t: "reveal" }, 400); }
  await send({ t: "finale" }, 3000);
  const place = async () => { await send({ t: "finaleNext" }, 4300); await send({ t: "drumStop" }, 0); };
  await place(); await wait(1500); await place(); await wait(1500);
  for (const k of ["shima", "special"]) {
    for (const n of [1, 2, 3]) { await send({ t: "specialNext", kind: k }, 0); await film(`${k}${n}`, [n === 1 ? 3.5 : 1.5]); }
    await wait(3000); await send({ t: "drumStop" }, 0); await film(`${k}-win`, [3]);
    if (k === "shima") { await place(); await film("first", [5]); }
  }
});
// the 特別賞 with TIE tables equally close: the fight, its end, and why the winner won
await part("duel", async () => { const tie = +(process.env.TIE ?? 3), who = [4, 11, 20, 7, 15, 2, 9, 23, 13, 18, 1, 6].slice(0, tie), kind = process.env.KIND ?? "special";
  await phone(4); phones[4].send(JSON.stringify({ t: "name", name: "チーム雪だるま" })); (await phone(11)).send(JSON.stringify({ t: "name", name: "営業部のゆかいな仲間たち代表佐藤です" }));
  await send({ t: "special", id: admin.last.admin.questions[0].id, kind }); await start(0); await answers(); for (const n of who) { (await phone(n)).send(JSON.stringify({ t: "unsubmit" })); await wait(60); }
  for (const n of [...who].reverse()) { phones[n].send(JSON.stringify({ t: "submit", v: 3770 })); await wait(330); } await send({ t: "close" }); await send({ t: "reveal" }, 400); await send({ t: "finale" }, 1500);
  for (;;) { const f = admin.last.finale; if (f.shown === f.total || (kind === "shima" && f.shown === f.total - 1)) break; await send({ t: "finaleNext" }, 4150); await send({ t: "drumStop" }, 200); }
  await send({ t: "specialNext", kind }, 12500); await send({ t: "specialNext", kind }, 3000);
  if (process.env.WHOLE) { // in one go, the roll stopped after 9 s
    await cast("duel", [2.3, 3, 3.6, 4.4, 5.2, 6, 7, 8, 9.4, 10.3, 10.8, 11.6, 19], async () => { await send({ t: "specialNext", kind }, 0); setTimeout(() => send({ t: "drumStop" }, 0), 9000); }); return;
  }
  await cast("duel", [0.6, 1, 1.4, 2.3, 3, 3.6, 4.4, 5.6, 5.9, 6.6], () => send({ t: "specialNext", kind }, 0)); await wait(1500);
  await cast("duel-end", [0.3, 1, 1.45, 1.6, 1.9, 2.3, 2.9, 3.4, 4, 5.5, 9], () => send({ t: "drumStop" }, 0));
});
// the designs for the tables' tokens (keys 2 and 5), each in the same moments
await part("compare", async () => {
  const each = async (name) => { for (const k of [2, 5]) { await key(String(k)); await wait(2600); await snap(`${name}-${k}`); } };
  for (let i = 1; i <= 14; i++) await phone(i); await each("lobby");
  await send({ t: "special", id: admin.last.admin.questions[3].id, kind: "special" });
  await start(0); await answers(15); await wait(2500); await each("open"); await answers(); await send({ t: "close" }); await send({ t: "reveal" }); await wait(11000); await each("reveal");
  if (process.env.QUICK) return;
  for (const i of [3, 2]) { await start(i); await answers(); await send({ t: "close" }); await send({ t: "reveal" }, 300); }
  await send({ t: "finale" }, 2500); while (admin.last.finale.shown < admin.last.finale.total) { await send({ t: "finaleNext" }, 4200); await send({ t: "drumStop" }, 300); }
  await wait(9000); await each("first");
  for (let n = 0; n < 3; n++) await send({ t: "specialNext", kind: "special" }, 1500); await wait(3000); await send({ t: "drumStop" }, 8500); await each("castle");
});
// what the figures (TOKEN=2 or 5) feel at each moment
await part("moods", async () => {
  for (let i = 1; i <= 8; i++) await phone(i); await wait(1500); for (let i = 9; i <= 20; i++) await phone(i); await film("m-lobby", [0.5, 1.4, 6]);
  await send({ t: "kickoff" }); await film("m-kickoff", [3]);
  await start(0); await film("m-think", [2.5]); await answers(9); await film("m-done", [0.3, 3]); await answers(17);
  await cast("m-closed", [1.8, 3, 4.6, 5.4, 8], () => send({ t: "close" }, 0)); await cast("m-reveal", [1.5, 2.5, 5.5, 7.6, 8.4, 9.8, 11.5], () => send({ t: "reveal" }, 0));
  await start(1); await answers(); await send({ t: "close" }); await send({ t: "reveal" }, 300); await send({ t: "finale" }, 2500);
  while (admin.last.finale.shown < admin.last.finale.total) { await send({ t: "finaleNext" }, 2500); await snap(`m-pray${admin.last.finale.shown}`); await wait(1700); await send({ t: "drumStop" }, 3500); await snap(`m-hit${admin.last.finale.shown}`); }
});
// what each question hangs on the big tree
await part("tree", async () => {
  for (const i of [0, 1, 2, 3, 5]) { await start(i); await answers(i === 5 ? 3 : N); if (i === 3) await film("tree-open", [2.2]); await send({ t: "close" }); await send({ t: "reveal" }, i ? 300 : 0); if (!i) await film("tree-reveal", [10.3, 11, 13.5]); }
  await start(4); await film("tree-all", [4]); await send({ t: "close" }); await send({ t: "finale" }, 0); await film("tree-finale", [1.2, 4]);
});
// the dial, the cabin and the reveal's lights: QS='?dial=b' (three/dials.ts)
if (ONLY?.includes("looks")) {
  await start(0); await wait(5000); await snap("open"); await answers(); await wait(700); await snap("answered");
  for (const [name, v] of [["cabin", [-17.5, 4.2, 1.5, -25.6, 4.2, -14]], ["cabin-far", [-8, 5, 14, -24, 4.5, -13]], ["dial", [7, 5.5, 20, 3.5, 6, 0]]]) {
    const d = (await call("Runtime.evaluate", { expression: `(()=>{const w=world3d,c=w.camera,v=${JSON.stringify(v)};c.position.set(v[0],v[1],v[2]);c.lookAt(v[3],v[4],v[5]);c.updateMatrixWorld();w.composer.render();return w.renderer.domElement.toDataURL("image/jpeg",.9).slice(23)})()`, returnByValue: true })).result.result.value;
    writeFileSync(`${OUT}/${name}.jpg`, Buffer.from(d, "base64"));
  }
  if (process.env.WAVE) { for (const x of process.env.WAVE.split(";")) {
    const d = (await call("Runtime.evaluate", { expression: `(()=>{const w=world3d;w.scenery.wave.set(${x});w.composer.render();return w.renderer.domElement.toDataURL("image/jpeg",.9).slice(23)})()`, returnByValue: true })).result.result.value;
    writeFileSync(`${OUT}/wave-${x}.jpg`, Buffer.from(d, "base64")); } if (logs.size) console.log([...logs].join("\n")); process.exit(0); }
  await send({ t: "close" }); await wait(7000); await cast("rev", [1.2, 2.6, 4.2, 4.95, 5.3, 5.9, 6.8, 9, 13.8], () => send({ t: "reveal" }, 0));
}
// the evening of the first question, the night of a middle one, the last one with its gold and its aurora, and the last ten seconds
if (ONLY?.some((x) => x.startsWith("sky"))) {
  await send({ t: "questions", questions: Q.map((q) => ({ ...q, seconds: 20 })) }, 1200);
  const over = async () => { await send({ t: "close" }, 60); await send({ t: "reveal" }, 200); };
  if (ONLY.includes("sky")) {
    await start(0); await film("sky-first", [4]); await over(); await start(4); await film("sky-free", [3]); await over();
    await start(3); await film("sky-mid", [6]); await answers(); await over();
  } else for (const i of [0, 4, 3]) { await start(i); await over(); }
  if (ONLY.includes("skycost")) { // milliseconds a picture takes on this graphics card, with each new thing on and off
    await start(1); await wait(5000); await snap("sky-long");
    const cost = `(()=>{const w=world3d,g=w.renderer.getContext(),px=new Uint8Array(4),sky=w.scene.children.find((o)=>o.material?.uniforms?.au),run=(du,au)=>{sky.material.uniforms.dusk.value=du;sky.material.uniforms.au.value=au;const t=performance.now();for(let i=0;i<60;i++){w.composer.render();g.readPixels(0,0,1,1,g.RGBA,g.UNSIGNED_BYTE,px)}return +((performance.now()-t)/60).toFixed(2)};run(0,0);return JSON.stringify([[0,0],[1,0],[0,1],[0,0],[0,1]].map(([a,b])=>[a,b,run(a,b)]))})()`;
    console.log("dusk, aurora, ms:", (await call("Runtime.evaluate", { expression: cost, returnByValue: true })).result.result.value);
  }
  if (ONLY.includes("skylast")) {
    for (const i of [1, 2]) { await start(i); await answers(3); await over(); }
    await wait(1500); await cast("sky-last", [0.5, 1, 1.5, 2.2, 3, 4.5, 8, 10.1, 11.03, 11.4, 13.03, 15.03], () => start(5)); await answers(); await send({ t: "close" }); await wait(6000);
    await cast("sky-reveal", [3, 5.3, 7, 12, 16], () => send({ t: "reveal" }, 0)); await send({ t: "finale" }, 0); await film("sky-finale", [2, 6]);
  }
}
// many tables on nearly the same answer, in the middle and at both ends of the dial
if (ONLY?.includes("crowd")) for (const [name, f] of [["mid", (i) => 0.5 + 0.018 * Math.sin(i * 2.4)], ["ends", (i) => (i % 2 ? 1 - (i % 5) * 0.006 : (i % 6) * 0.006)], ["two", (i) => (i < 15 ? 0.3 + (i % 4) * 0.008 : 0.7)]]) {
  await start(1); const sc = admin.last.question.scale; for (let i = 0; i < N; i++) { (await phone(i + 1)).send(JSON.stringify({ t: "submit", v: sc.min + f(i) * (sc.max - sc.min) })); await wait(15); } await wait(200);
  await send({ t: "close" }); await wait(7000); await snap(`crowd-${name}`);
}
// the 島耕作 award's question and answer, a date and a number
if (ONLY?.includes("shima")) {
  await send({ t: "questions", questions: [{ prompt: "島耕作が社長に就任したのは何年？", left: "1990年", right: "2020年", target: 2008 }, { prompt: "日付の問題", left: "1990年1月1日", right: "2020年12月31日", target: 6900 }, { prompt: "大きな数の問題", left: "0人", right: "5,000,000人", target: 3770000 }] }, 1200);
  for (const i of [0, 1, 2]) { await send({ t: "special", id: admin.last.admin.questions[i].id, kind: "shima" }); if (!i) for (const k of [0, 1, 2]) { await start(k); await answers(); await send({ t: "close" }, 60); await send({ t: "reveal" }, 200); }
    await send({ t: "finale" }, 300); for (let k = 0; k < 2; k++) { await send({ t: "finaleNext" }, 4300); await send({ t: "drumStop" }, 600); }
    await send({ t: "specialNext", kind: "shima" }, 400); await send({ t: "specialNext", kind: "shima" }, 3000); await snap(`shima-${i}`); }
}
// the same with many questions
await part("many", async () => {
  await send({ t: "questions", questions: Array.from({ length: 16 }, (_, i) => ({ ...Q[0], prompt: `${i + 1}問目`, target: 2100 + ((i * 1130) % 2800) })) });
  for (let i = 0; i < 15; i++) { await start(i); await answers(); await send({ t: "close" }, 60); await send({ t: "reveal" }, 60); }
  await start(15); await film("many", [5]); await send({ t: "close" }); await send({ t: "finale" }, 0); await film("many-finale", [5]); await send({ t: "questions", questions: Q });
});
// the 特別賞 alone: the castle
await part("castle", async () => {
  await send({ t: "special", id: admin.last.admin.questions[3].id, kind: "special" });
  for (const i of [0, 3, 2]) { await start(i); await answers(); await send({ t: "close" }); await send({ t: "reveal" }, 300); }
  await send({ t: "finale" }, 500); while (admin.last.finale.shown < admin.last.finale.total) { await send({ t: "finaleNext" }, 4200); await send({ t: "drumStop" }, 300); }
  await wait(1500);
  const next = () => send({ t: "specialNext", kind: "special" }, 0);
  await cast("c1", process.env.C1?.split(",").map(Number) ?? [0.7, 1.5, 2, 2.5, 2.9, 3.4, 3.9, 4.3, 4.8, 5.4, 6, 6.4, 6.7, 7.1, 7.6, 8.1, 8.5, 8.9, 9.6, 12], next); if (process.env.C1) return; await cast("c2", [1, 2, 3.5], next); await cast("c3", [1.5, 4, 6], next); await cast("c4", [0.2, 0.6, 1, 1.6, 2.6, 4, 7, 10], () => send({ t: "drumStop" }, 0));
  await snap("c4-end"); await send({ t: "scores" }, 0); await film("after", [3]); await start(0); await film("after-open", [4]);
});
if (logs.size) console.log([...logs].join("\n"));
writeFileSync(`${OUT}/list.txt`, shots.join("\n"));
process.exit(0);

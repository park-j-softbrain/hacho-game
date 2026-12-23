// The tables' friends as pictures for the phones: npm run dev -- --port 5184, then
//   node scripts/make-friends.mjs [public/friends] [how many: 40]      SIZE=1000 node scripts/make-friends.mjs public/cards: for the printed QR cards
//      FEEL=join FELT=1.2: another pose (three/tokens.ts), so many seconds in
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
const OUT = process.argv[2] ?? "public/friends", COUNT = +(process.argv[3] ?? 40), dir = mkdtempSync(join(tmpdir(), "friends-")), wait = (ms) => new Promise((r) => setTimeout(r, ms));
mkdirSync(OUT, { recursive: true });
const chrome = spawn("/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", ["--headless=new", "--enable-gpu", "--use-angle=metal", "--ignore-gpu-blocklist", "--remote-debugging-port=0", `--user-data-dir=${dir}`, "--no-first-run", "about:blank"], { stdio: "ignore" });
process.on("exit", () => chrome.kill());
let port, tabs; for (let i = 0; i < 60 && !tabs; i++) { try { port ??= readFileSync(join(dir, "DevToolsActivePort"), "utf8").split("\n")[0]; tabs = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json(); } catch { await wait(200); } }
const cdp = new WebSocket(tabs.find((t) => t.type === "page").webSocketDebuggerUrl); await new Promise((r) => (cdp.onopen = r));
let id = 0; const pending = new Map();
cdp.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id) pending.get(m.id)?.(m.result); };
const call = (method, params = {}) => new Promise((r) => { pending.set(++id, r); cdp.send(JSON.stringify({ id, method, params })); });
const run = async (expression) => { const r = await call("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true }); if (r.exceptionDetails) console.log(JSON.stringify(r.exceptionDetails).slice(0, 500)); return r.result?.value; };
await call("Page.navigate", { url: `http://localhost:${process.env.PORT ?? 5184}/lab3d?part=portraits` });
for (let i = 0; i < 80 && !(await run("typeof labShot === 'function' && typeof portrait === 'function'")); i++) await wait(200);
await run("labShot(0).length"); // stops the lab's own loop
let bytes = 0;
for (let n = 1; n <= COUNT; n++) { const b = Buffer.from((await run(`portrait(${n}, ${process.env.FELT ?? 1.2}, '${process.env.FEEL ?? "join"}', ${process.env.SIZE ?? 360})`)).split(",")[1], "base64"); bytes += b.length; writeFileSync(join(OUT, `${n}.webp`), b); }
console.log(COUNT, "pictures,", Math.round(bytes / COUNT / 1024), "KB each");
process.exit(0);

// Pictures of one piece of the 3D world at chosen seconds, and a sheet of them all:
//   node scripts/shoot-lab.mjs room outdir 0,1.5,3      (the dev server must run on 5184; several can run at once)
// VIDEO=30 with a number of seconds instead of the list: outdir/video.mp4
// Q="kind=marble&n=60" adds to the page's address
import { execFileSync, spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
const [, , part, OUT, list] = process.argv, VIDEO = +(process.env.VIDEO ?? 0), times = VIDEO ? Array.from({ length: Math.round(+list * VIDEO) }, (_, i) => i / VIDEO) : list.split(",").map(Number), W = +(process.env.W ?? 1280), H = +(process.env.H ?? 720);
mkdirSync(OUT, { recursive: true });
const wait = (ms) => new Promise((r) => setTimeout(r, ms)), dir = mkdtempSync(join(tmpdir(), "lab3d-"));
const chrome = spawn("/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", ["--headless=new", "--enable-gpu", "--use-angle=metal", "--ignore-gpu-blocklist", "--remote-debugging-port=0", `--user-data-dir=${dir}`, "--no-first-run", "--hide-scrollbars", "--mute-audio", `--window-size=${W},${H}`, "about:blank"], { stdio: "ignore" });
process.on("exit", () => chrome.kill());
let port, tabs; for (let i = 0; i < 60 && !tabs; i++) { try { port ??= readFileSync(join(dir, "DevToolsActivePort"), "utf8").split("\n")[0]; tabs = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json(); } catch { await wait(200); } }
const cdp = new WebSocket(tabs.find((t) => t.type === "page").webSocketDebuggerUrl); await new Promise((r) => (cdp.onopen = r));
let id = 0; const pending = new Map(), logs = new Set();
cdp.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id) pending.get(m.id)?.(m.result);
  if (m.method === "Runtime.exceptionThrown") logs.add("EXC " + (m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text).slice(0, 600));
  if (m.method === "Runtime.consoleAPICalled" && /error|warning/.test(m.params.type)) logs.add(m.params.args.map((a) => a.value ?? a.description).join(" ").slice(0, 600)); };
const call = (method, params = {}) => new Promise((r) => { pending.set(++id, r); cdp.send(JSON.stringify({ id, method, params })); });
const run = async (expression) => (await call("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true })).result?.value;
await call("Runtime.enable"); await call("Emulation.setDeviceMetricsOverride", { width: W, height: H, deviceScaleFactor: 1, mobile: false });
await call("Page.navigate", { url: `http://localhost:${process.env.PORT ?? 5184}/lab3d?part=${part}${process.env.Q ? "&" + process.env.Q : ""}` });
for (let i = 0; i < 60 && !(await run("typeof labShot === 'function'")); i++) await wait(200);
await wait(2000); // the trees' pictures and meshes
const files = [];
for (const t of times) { const d = await run(`labShot(${t})`); if (!d) { console.log("no picture at", t); break; } files.push(join(OUT, `${part}-${t}.jpg`)); writeFileSync(files.at(-1), Buffer.from(d.split(",")[1], "base64")); }
if (logs.size) console.log([...logs].join("\n"));
if (VIDEO) execFileSync("ffmpeg", ["-loglevel", "error", "-y", "-r", String(VIDEO), "-f", "concat", "-safe", "0", "-i", (writeFileSync(join(dir, "list"), files.map((f) => `file '${resolve(f)}'\n`).join("")), join(dir, "list")), "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "20", "-movflags", "+faststart", join(OUT, "video.mp4")]);
else if (files.length > 1) {
  const cols = Math.min(3, files.length), lay = files.map((_, i) => `${(i % cols) * 640}_${Math.floor(i / cols) * 360}`).join("|");
  execFileSync("ffmpeg", ["-loglevel", "error", "-y", ...files.flatMap((f) => ["-i", f]), "-filter_complex", files.map((_, i) => `[${i}]scale=640:360[a${i}];`).join("") + files.map((_, i) => `[a${i}]`).join("") + `xstack=inputs=${files.length}:layout=${lay}:fill=black`, "-frames:v", "1", join(OUT, "sheet.jpg")]);
}
if (!VIDEO) console.log(files.join("\n"), files.length > 1 ? "\n" + join(OUT, "sheet.jpg") : "");
process.exit(0);

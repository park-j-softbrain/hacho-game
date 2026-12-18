// node shoot.mjs <width> <outdir> <t...> | node shoot.mjs <width> <outdir> --video <fps>
import { spawn } from "node:child_process";
import { mkdtempSync, writeFileSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const port = 9360;
const httpPort = 8766;
const [w, out, ...rest] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const H = Math.round((w * 9) / 16);

const server = spawn("python3", ["-m", "http.server", String(httpPort), "--bind", "127.0.0.1"], {
  cwd: import.meta.dirname,
  stdio: "ignore",
});
const chrome = spawn(
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  [
    "--headless=new",
    "--enable-gpu",
    "--use-angle=metal",
    "--ignore-gpu-blocklist",
    `--remote-debugging-port=${port}`,
    `--user-data-dir=${mkdtempSync(join(tmpdir(), "probe-chrome-"))}`,
    "--no-first-run",
    "--hide-scrollbars",
    `--window-size=${w},${H}`,
    "about:blank",
  ],
  { stdio: "ignore" }
);
const cleanup = () => {
  try { chrome.kill(); } catch {}
  try { server.kill(); } catch {}
};
process.on("exit", cleanup);
process.on("SIGINT", () => { cleanup(); process.exit(1); });

let list;
for (let i = 0; i < 60; i++) {
  try {
    list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
    if (list?.length) break;
  } catch {}
  await wait(200);
}
const cdp = new WebSocket(list.find((t) => t.type === "page").webSocketDebuggerUrl);
await new Promise((r) => (cdp.onopen = r));
let id = 0;
const pending = new Map();
const logs = [];
cdp.onmessage = (e) => {
  const m = JSON.parse(e.data);
  if (m.id && pending.has(m.id)) {
    pending.get(m.id)(m);
    pending.delete(m.id);
  }
  if (m.method === "Runtime.exceptionThrown") logs.push(JSON.stringify(m.params.exceptionDetails).slice(0, 600));
  if (m.method === "Runtime.consoleAPICalled")
    logs.push(m.params.args.map((a) => a.value ?? a.description).join(" ").slice(0, 300));
};
const call = (method, params = {}) => new Promise((r) => { const i = ++id; pending.set(i, r); cdp.send(JSON.stringify({ id: i, method, params })); });
const ev = async (x) => {
  const r = await call("Runtime.evaluate", { expression: x, returnByValue: true, awaitPromise: true });
  return r.result?.result?.value ?? JSON.stringify(r.result?.exceptionDetails ?? r).slice(0, 400);
};
await call("Runtime.enable");
await call("Emulation.setDeviceMetricsOverride", { width: +w, height: H, deviceScaleFactor: 1, mobile: false });
const t0 = Date.now();
await call("Page.navigate", { url: `http://127.0.0.1:${httpPort}/scene.html?w=${w}` });
for (let i = 0; i < 600 && (await ev("!!window.ready")) !== true; i++) await wait(200);
console.log(
  "ready in",
  Date.now() - t0,
  "ms",
  await ev("JSON.stringify(window.counts)"),
  await ev("(()=>{const g=document.createElement('canvas').getContext('webgl2');const d=g.getExtension('WEBGL_debug_renderer_info');return g.getParameter(d.UNMASKED_RENDERER_WEBGL)})()")
);
const grab = async (t, f) => {
  await ev(`renderAt(${t})`);
  const s = await call("Page.captureScreenshot", { format: f.endsWith("jpg") ? "jpeg" : "png", quality: 94 });
  writeFileSync(f, Buffer.from(s.result.data, "base64"));
};
if (rest[0] === "--video") {
  const fps = +rest[1];
  const dur = +(await ev("window.DUR"));
  const n = Math.round(dur * fps);
  const t1 = Date.now();
  for (let i = 0; i < n; i++) await grab(i / fps, `${out}/f${String(i).padStart(4, "0")}.jpg`);
  console.log(n, "frames in", Date.now() - t1, "ms");
} else {
  for (const t of rest) await grab(+t, `${out}/t${t}.png`);
}
if (logs.length) console.log(logs.join("\n"));
cleanup();
process.exit(0);

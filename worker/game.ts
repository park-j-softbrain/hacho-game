import { DurableObject } from "cloudflare:workers";
import {
  applyAdmin,
  applyTable,
  buildView,
  closeIfExpired,
  DEFAULT_SECONDS,
  GRACE_MS,
  initialState,
  migrate,
  type AdminMsg,
  type GameState,
  type TableMsg,
  type Viewer,
} from "../shared/game";
import { SAMPLE_QUESTIONS } from "../shared/questions";
import { Bucket, Limiter } from "./limits";

type Attachment = { role: "screen" } | { role: "admin" } | { role: "table"; n: number };

// A page that asks over plain HTTPS (see poll) counts as online for this long
// after its last request.
const POLL_ONLINE_MS = 6000;
// The same for the tables the admin page's demo plays, which it names again every 5 seconds.
const DEMO_ONLINE_MS = 16000;
// Room for a full question import; anything bigger isn't from the app.
const MAX_BODY = 256 * 1024;

// Rate limits. Real use is far below these: a page on the HTTPS fallback asks
// 60 times a minute, and a phone sends at most ~4 needle moves a second.
const FAILS_PER_MIN = 20; // wrong passwords or QR codes from one IP address, then it waits a minute
const REQUESTS_PER_MIN = 360; // connections and fallback requests per IP address and page (several screens can share one office address)
const MAX_SOCKETS = 300; // open connections in total
const MSG_BURST = 30; // messages one connection can send at once…
const MSG_PER_SEC = 10; // …and per second after that
// Needle moves are saved and shown to the admin together, this often: one by one, a room full of phones all turning
// their needles would send the admin page the whole game hundreds of times a second.
const MOVES_EVERY_MS = 400;
const SLOW_DOWN = "アクセスが多すぎます。1分ほど待ってから、もう一度お試しください。";

// One instance holds the whole event: state, connections and the answer timer.
// It uses the WebSocket Hibernation API, so it can sleep between messages and
// reloads its state from storage when it wakes.
export class Game extends DurableObject<Env> {
  private s!: GameState;
  private secret!: string; // signs the per-table QR tokens; survives resets
  private tokens = new Map<number, string>();
  // Pages that can't keep a WebSocket open (a web filter that breaks the
  // handshake) ask over HTTPS instead: when each table last asked, and a
  // revision so an unchanged state isn't sent again.
  private polledAt = new Map<number, number>();
  private demo = { tables: [] as number[], at: 0 };
  private rev = `${Date.now().toString(36)}-0`;
  private revCount = 0;
  private lastOnline = "";
  private fails = new Limiter(FAILS_PER_MIN);
  private requests = new Limiter(REQUESTS_PER_MIN);
  private buckets = new WeakMap<WebSocket, Bucket>();
  private moved = new Set<number>(); // tables whose needle moved since the last save
  private movesTimer: ReturnType<typeof setTimeout> | undefined;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair("ping", "pong"));
    ctx.blockConcurrencyWhile(async () => {
      const stored = await ctx.storage.get<GameState>("state");
      this.s = { ...initialState(SAMPLE_QUESTIONS), ...stored };
      // Questions saved before each had its own answer time take the old game-wide one.
      for (const q of this.s.questions) q.seconds ??= this.s.seconds ?? DEFAULT_SECONDS;
      // State saved before targets moved onto each question's own units.
      if (stored) this.s.version = stored.version ?? 1;
      migrate(this.s);
      let secret = await ctx.storage.get<string>("tableSecret");
      if (!secret) {
        secret = randomSecret();
        await ctx.storage.put("tableSecret", secret);
      }
      this.secret = secret;
    });
  }

  async fetch(req: Request): Promise<Response> {
    const ws = req.headers.get("Upgrade") === "websocket";
    const ip = req.headers.get("CF-Connecting-IP") ?? "local";
    // An address that keeps guessing passwords or QR codes is turned away for a minute.
    const att = this.fails.over(ip) ? SLOW_DOWN : await this.authorize(new URL(req.url));
    if (typeof att === "string" && att !== SLOW_DOWN) this.fails.hit(ip);
    const who = typeof att === "string" ? "refused" : att.role === "table" ? `table:${att.n}` : att.role;
    const busy = (att === SLOW_DOWN && new URL(req.url).searchParams.get("role") === "table") || !this.requests.hit(`${ip}|${who}`) || (ws && this.ctx.getWebSockets().length >= MAX_SOCKETS);
    // The admin's files (worker/index.ts sends them): this only says whether the key is right.
    if (!ws && !busy && req.method === "GET") return new Response(null, { status: typeof att !== "string" && att.role === "admin" ? 204 : 403 });
    if (!ws) return busy ? new Response(SLOW_DOWN, { status: 429, headers: { "Retry-After": "10" } }) : this.poll(req, att);

    const [client, server] = Object.values(new WebSocketPair());
    if (busy) return closeBusy(client, server);
    if (typeof att === "string") return refuse(client, server, att);
    this.ctx.acceptWebSocket(server, [att.role]);
    server.serializeAttachment(att);
    await this.presence(server);
    return new Response(null, { status: 101, webSocket: client });
  }

  // Who is asking, from the page's query string; a string is the reason to refuse.
  private async authorize(url: URL): Promise<Attachment | string> {
    const role = url.searchParams.get("role");
    const k = url.searchParams.get("k") ?? "";
    if (role === "screen") return { role: "screen" };
    if (role === "admin") {
      if (!this.env.ADMIN_KEY) return "ADMIN_KEY が設定されていません（README参照）";
      if (!sameString(k, this.env.ADMIN_KEY)) return "パスワードが違います";
      return { role: "admin" };
    }
    if (role === "table") {
      const n = Number(url.searchParams.get("n"));
      const valid = Number.isInteger(n) && n >= 1 && n <= this.s.tableCount && sameString(k, await this.token(n));
      if (!valid) return "このQRコードは使えません。スタッフに声をかけてください。";
      return { role: "table", n };
    }
    return "不正な接続です";
  }

  async webSocketMessage(ws: WebSocket, data: string | ArrayBuffer) {
    if (typeof data !== "string") return;
    let m;
    try {
      m = JSON.parse(data);
    } catch {
      return;
    }
    const att = ws.deserializeAttachment() as Attachment;
    // The projector only listens; anything it sends is not from the app.
    if (att.role === "screen") return ws.close(1008, "read-only");
    let bucket = this.buckets.get(ws);
    if (!bucket) this.buckets.set(ws, (bucket = new Bucket(MSG_BURST, MSG_PER_SEC)));
    if (!bucket.take()) return; // dropped: far faster than the app ever sends
    const error = await this.apply(att, [m]);
    if (error) ws.send(JSON.stringify({ t: "error", msg: error }));
  }

  // The HTTPS fallback: the body carries the page's queued messages and the
  // revision it last saw; the reply carries any errors and the state if it changed.
  private async poll(req: Request, att: Attachment | string): Promise<Response> {
    if (req.method !== "POST") return new Response("Method not allowed", { status: 405 });
    if (typeof att === "string") return Response.json({ rev: "", msgs: [{ t: "fatal", msg: att }] });
    if (Number(req.headers.get("Content-Length") ?? 0) > MAX_BODY) return new Response("Too large", { status: 413 });
    let body: { rev?: unknown; msgs?: unknown };
    try {
      body = await req.json();
    } catch {
      return new Response("Bad request", { status: 400 });
    }
    if (att.role === "table") this.polledAt.set(att.n, Date.now());
    const msgs = Array.isArray(body.msgs) ? body.msgs.slice(0, 20) : [];
    const out: unknown[] = [];
    if (msgs.length) {
      const error = await this.apply(att, msgs);
      if (error) out.push({ t: "error", msg: error });
    }
    // a table that just started (or stopped) asking shows as online (or offline)
    if (this.onlineKey(this.online()) !== this.lastOnline) await this.broadcast();
    if (body.rev !== this.rev) out.push(await this.viewFor(att, this.online()));
    return Response.json({ rev: this.rev, msgs: out }, { headers: { "Cache-Control": "no-store" } });
  }

  // Applies a page's messages in order and tells everyone; returns the first error.
  private async apply(att: Attachment, msgs: unknown[]): Promise<string | undefined> {
    const now = Date.now();
    let changed = false;
    let movesOnly = true;
    let error: string | undefined;
    for (const raw of msgs) {
      const m = raw as { t?: unknown };
      if (att.role === "admin" && m?.t === "demo") {
        const { tables } = m as { tables?: unknown };
        this.demo = { tables: Array.isArray(tables) ? tables.filter((n) => Number.isInteger(n) && n >= 1 && n <= this.s.tableCount) : [], at: now };
        continue;
      }
      if (att.role === "admin" && m?.t === "demoAnswer") {
        const { n, m: sent } = m as { n: number; m: TableMsg };
        // an answer that comes too late is no error to show the admin
        if (this.demo.tables.includes(n) && !this.phones().has(n) && !applyTable(this.s, n, sent, now)) (changed = true), (movesOnly = false);
        continue;
      }
      const e =
        att.role === "table"
          ? applyTable(this.s, att.n, m as TableMsg, now)
          : att.role === "admin"
            ? applyAdmin(this.s, m as AdminMsg, now)
            : "閲覧専用です";
      if (e) error ??= e;
      else {
        changed = true;
        if (m.t !== "move") movesOnly = false;
      }
    }
    if (!changed) {
      if (this.onlineKey(this.online()) !== this.lastOnline) await this.broadcast();
      return error;
    }
    // Until then the new position is only in memory, which is what 締め切る and 正解を発表 read; the timer keeps
    // the object awake, and any other message saves everything.
    if (movesOnly && att.role === "table") {
      this.moved.add(att.n);
      this.movesTimer ??= setTimeout(() => void this.flushMoves(), MOVES_EVERY_MS);
      return error;
    }
    await this.save();
    await this.broadcast();
    return error;
  }

  // A needle move only matters to the admin and to that table's own phones.
  private async flushMoves() {
    this.movesTimer = undefined;
    const moved = new Set(this.moved);
    this.moved.clear();
    await this.save();
    await this.broadcast((a) => a.role === "admin" || (a.role === "table" && moved.has(a.n)));
  }

  async webSocketClose(ws: WebSocket) {
    try {
      ws.close(1000, "bye");
    } catch {
      // already closed by the runtime
    }
    await this.presence(undefined, ws);
  }

  async webSocketError(ws: WebSocket) {
    await this.presence(undefined, ws);
  }

  async alarm() {
    if (closeIfExpired(this.s, Date.now() - GRACE_MS)) {
      await this.save();
      await this.broadcast();
    } else {
      await this.save(); // re-arms the alarm if time was added
    }
  }

  private async save() {
    await this.ctx.storage.put("state", this.s);
    const want = this.s.phase === "open" ? this.s.deadline + GRACE_MS : null;
    if ((await this.ctx.storage.getAlarm()) === want) return;
    if (want === null) await this.ctx.storage.deleteAlarm();
    else await this.ctx.storage.setAlarm(want);
  }

  private async broadcast(only?: (a: Attachment) => boolean, gone?: WebSocket) {
    const sockets = this.ctx
      .getWebSockets()
      .filter((ws) => ws !== gone && ws.readyState === WebSocket.READY_STATE_OPEN);
    const atts = sockets.map((ws) => ws.deserializeAttachment() as Attachment);
    const online = this.online(atts);
    this.lastOnline = this.onlineKey(online);
    this.rev = `${this.rev.split("-")[0]}-${++this.revCount}`; // pages on the fallback fetch it next time
    const views = new Map<string, string>(); // one JSON per role (per table for phones)
    for (const [i, ws] of sockets.entries()) {
      const a = atts[i];
      if (only && !only(a)) continue;
      const key = a.role === "table" ? `table:${a.n}` : a.role;
      let msg = views.get(key);
      if (!msg) {
        msg = JSON.stringify(await this.viewFor(a, online));
        views.set(key, msg);
      }
      try {
        ws.send(msg);
      } catch {
        // socket went away mid-broadcast; its close handler will update the others
      }
    }
  }

  // A page connected (fresh) or went away (gone). Everyone hears about it only
  // when it changes which tables are online. Otherwise only the new page gets
  // the state, and the revision stays the same: a projector behind a proxy that
  // drops each WebSocket would otherwise look like a game that keeps changing,
  // and its HTTPS fallback would never slow down.
  private async presence(fresh?: WebSocket, gone?: WebSocket) {
    const atts = this.ctx
      .getWebSockets()
      .filter((ws) => ws !== gone && ws.readyState === WebSocket.READY_STATE_OPEN)
      .map((ws) => ws.deserializeAttachment() as Attachment);
    const online = this.online(atts);
    if (this.onlineKey(online) !== this.lastOnline) return this.broadcast(undefined, gone);
    if (!fresh) return;
    try {
      fresh.send(JSON.stringify(await this.viewFor(fresh.deserializeAttachment() as Attachment, online)));
    } catch {
      // gone already; its close handler runs next
    }
  }

  // Tables that are there: with a phone, or played by the admin page's demo.
  private online(atts?: Attachment[]): Set<number> {
    const online = this.phones(atts);
    if (Date.now() - this.demo.at < DEMO_ONLINE_MS) for (const n of this.demo.tables) online.add(n);
    return online;
  }

  // Tables with a phone connected: an open WebSocket, or a recent HTTPS request.
  private phones(atts?: Attachment[]): Set<number> {
    atts ??= this.ctx
      .getWebSockets()
      .filter((ws) => ws.readyState === WebSocket.READY_STATE_OPEN)
      .map((ws) => ws.deserializeAttachment() as Attachment);
    const online = new Set(atts.flatMap((a) => (a.role === "table" ? [a.n] : [])));
    const since = Date.now() - POLL_ONLINE_MS;
    for (const [n, at] of this.polledAt) {
      if (at >= since) online.add(n);
      else this.polledAt.delete(n);
    }
    return online;
  }

  private onlineKey(online: Set<number>): string {
    return [...online].sort((a, b) => a - b).join(",");
  }

  private async viewFor(a: Attachment, online: Set<number>) {
    const viewer: Viewer = a.role === "admin" ? { role: "admin", tokens: await this.allTokens() } : a;
    return buildView(this.s, viewer, online, Date.now());
  }

  private async allTokens(): Promise<Record<number, string>> {
    const tokens: Record<number, string> = {};
    for (let n = 1; n <= this.s.tableCount; n++) tokens[n] = await this.token(n);
    return tokens;
  }

  // The QR code for table n carries this token, so a printed card keeps working
  // across resets and can't be edited into another table's card.
  private async token(n: number): Promise<string> {
    let t = this.tokens.get(n);
    if (!t) {
      const enc = new TextEncoder();
      const key = await crypto.subtle.importKey("raw", enc.encode(this.secret), { name: "HMAC", hash: "SHA-256" }, false, [
        "sign",
      ]);
      const sig = await crypto.subtle.sign("HMAC", key, enc.encode(`table:${n}`));
      t = base64url(new Uint8Array(sig)).slice(0, 10);
      this.tokens.set(n, t);
    }
    return t;
  }
}

// Accept and close at once with a "slow down" code; the page waits before trying again.
function closeBusy(client: WebSocket, server: WebSocket): Response {
  server.accept();
  server.close(4029, "busy");
  return new Response(null, { status: 101, webSocket: client });
}

// Accept just long enough to tell the page why, so it stops reconnecting.
function refuse(client: WebSocket, server: WebSocket, msg: string): Response {
  server.accept();
  server.send(JSON.stringify({ t: "fatal", msg }));
  server.close(4000, "refused");
  return new Response(null, { status: 101, webSocket: client });
}

function sameString(a: string, b: string): boolean {
  const enc = new TextEncoder();
  const x = enc.encode(a);
  const y = enc.encode(b);
  return x.byteLength === y.byteLength && crypto.subtle.timingSafeEqual(x, y);
}

function randomSecret(): string {
  return base64url(crypto.getRandomValues(new Uint8Array(32)));
}

function base64url(bytes: Uint8Array): string {
  return btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

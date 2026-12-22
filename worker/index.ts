export { Game } from "./game";

// Static pages are served from assets; only the game's endpoints reach the
// Worker: the WebSocket, and /api, the HTTPS fallback for networks that break it,
// and the files only the admin's key opens: the 島耕作特別賞's pictures (/shima) and the BGM (/bgm).
export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (
      (url.pathname === "/ws" && req.headers.get("Upgrade") === "websocket") ||
      (url.pathname === "/api" && req.method === "POST")
    ) {
      return env.GAME.getByName("main").fetch(req);
    }
    if (/^\/(shima|bgm)\//.test(url.pathname) && req.method === "GET") {
      const ok = await env.GAME.getByName("main").fetch(req); // the game checks the key
      return ok.status === 204 ? adminFile(url, env) : ok;
    }
    return new Response("Not found", { status: 404 });
  },
} satisfies ExportedHandler<Env>;

// A file from public/shima or public/bgm (neither is in git), for this browser only.
async function adminFile(url: URL, env: Env): Promise<Response> {
  const file = await env.ASSETS.fetch(new URL(url.pathname, url));
  const type = file.headers.get("Content-Type") ?? "";
  // a missing file comes back as the app's page
  if (!file.ok || type.startsWith("text/html")) return new Response("Not found", { status: 404 });
  const song = url.pathname.startsWith("/bgm/") && !url.pathname.endsWith(".json");
  return new Response(file.body, { headers: { "Content-Type": type, "Cache-Control": song ? "private, max-age=604800" : "no-store" } });
}

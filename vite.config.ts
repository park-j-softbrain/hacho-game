import { cloudflare } from "@cloudflare/vite-plugin";
import preact from "@preact/preset-vite";
import { defineConfig } from "vite";

declare const process: { env: Record<string, string | undefined> };
export default defineConfig({
  cacheDir: process.env.GAME_STATE ? "node_modules/.vite2" : undefined,
  // GAME_STATE=dir: a second dev server with a game of its own
  plugins: [preact(), cloudflare(process.env.GAME_STATE ? { persistState: { path: process.env.GAME_STATE } } : {})],
  // Reachable from phones on the same Wi-Fi during development.
  server: { host: true },
});

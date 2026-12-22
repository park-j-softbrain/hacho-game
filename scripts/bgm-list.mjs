// Lists the music in public/bgm for the admin page (public/bgm/list.json), in the order of the file names.
// Runs before `npm run dev` and `npm run build`; the folder is kept out of git.
import { mkdirSync, readdirSync, statSync, writeFileSync } from "node:fs";

const dir = new URL("../public/bgm/", import.meta.url);
const MAX = 25 * 1024 * 1024; // Cloudflare refuses a bigger file, and the whole deploy with it
mkdirSync(dir, { recursive: true });
const files = readdirSync(dir)
  .filter((f) => !f.startsWith(".") && /\.(mp3|m4a|aac|wav|ogg|flac)$/i.test(f))
  .sort((a, b) => a.localeCompare(b, "ja", { numeric: true }));
const big = files.filter((f) => statSync(new URL(encodeURIComponent(f), dir)).size > MAX);
if (big.length) {
  console.error(`public/bgm: over 25 MB, too big to deploy: ${big.join(", ")}`);
  process.exit(1);
}
writeFileSync(new URL("list.json", dir), JSON.stringify(files));
console.log(`public/bgm: ${files.length} songs`);

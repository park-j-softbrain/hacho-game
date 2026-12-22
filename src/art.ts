import { useEffect, useState } from "preact/hooks";
import { adminFile } from "./net";

// The 島耕作特別賞's pictures (Shima.tsx), kept in this browser's IndexedDB like the BGM. The ones in
// public/shima are fetched with the admin's key the first time the admin page opens; the admin can pick
// other files from the PC instead. The server gives them to nobody else, so only a projector page opened in
// the same browser as the admin page can show them. The admin's page tells the projector when a picture
// changes (BroadcastChannel "hacho-art").

// shima-title: 16:9, him on the right; shima-call: 3:4, him at the lower left
export type ArtKey = "shima-title" | "shima-call";
const channel = () => (typeof BroadcastChannel === "undefined" ? null : new BroadcastChannel("hacho-art"));

function db(): Promise<IDBDatabase> {
  return new Promise((ok, no) => {
    const r = indexedDB.open("hacho-art", 1);
    r.onupgradeneeded = () => r.result.createObjectStore("art");
    r.onsuccess = () => ok(r.result);
    r.onerror = () => no(r.error);
  });
}
async function store<T>(mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const d = await db();
  return new Promise<T>((ok, no) => {
    const r = f(d.transaction("art", mode).objectStore("art"));
    r.onsuccess = () => ok(r.result);
    r.onerror = () => no(r.error);
  }).finally(() => d.close());
}

const FILE: Record<ArtKey, string> = { "shima-title": "/shima/title.jpeg", "shima-call": "/shima/call.jpeg" };

// The picture that comes with the app, for a browser logged in as the admin.
async function prepared(key: ArtKey): Promise<Blob | null> {
  const url = adminFile(FILE[key]);
  if (!url) return null;
  const r = await fetch(url);
  return r.ok && r.headers.get("Content-Type")?.startsWith("image/") ? r.blob() : null;
}

// null: no picture, and the prepared one stays away too
export async function saveArt(key: ArtKey, file: Blob | null) {
  await store<unknown>("readwrite", (s) => s.put(file ?? false, key) as IDBRequest<unknown>);
  const ch = channel();
  ch?.postMessage("changed");
  ch?.close();
}

// The picture as an object URL, or null when none was picked (or IndexedDB is out of reach).
export function useArt(key: ArtKey): string | null {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    let current: string | null = null;
    const load = () =>
      store<Blob | false | undefined>("readonly", (s) => s.get(key))
        .then(async (b) => {
          if (b !== undefined) return b;
          const file = await prepared(key);
          if (file) await saveArt(key, file);
          return file;
        })
        .catch(() => undefined)
        .then((b) => {
          if (!live) return;
          if (current) URL.revokeObjectURL(current);
          current = b ? URL.createObjectURL(b) : null;
          setUrl(current);
        });
    load();
    const ch = channel();
    if (ch) ch.onmessage = load;
    return () => {
      live = false;
      ch?.close();
      if (current) URL.revokeObjectURL(current);
    };
  }, [key]);
  return url;
}

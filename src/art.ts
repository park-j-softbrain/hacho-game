import { useEffect, useState } from "preact/hooks";

// Pictures the admin picks from the PC's own files for the 島耕作特別賞 (Finale.tsx Shima), kept in this
// browser's IndexedDB like the BGM. They are never part of the app or on its URL: only a projector page
// opened in the same browser as the admin page can show them. The admin's page tells the projector when
// the picture changes (BroadcastChannel "hacho-art").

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

export async function saveArt(key: ArtKey, file: Blob | null) {
  await store<unknown>("readwrite", (s) => (file ? s.put(file, key) : s.delete(key)) as IDBRequest<unknown>);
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
      store<Blob | undefined>("readonly", (s) => s.get(key))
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

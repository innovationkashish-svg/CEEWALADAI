/**
 * Offline PDF library, stored in IndexedDB on the device (works in the browser and the Android app).
 * Each saved PDF keeps its bytes plus enough details to list and open it with no internet.
 */
import { useEffect, useState } from "react";

export interface OfflinePdf {
  id: string;            // note id (or any content id)
  title: string;
  category?: string;
  thumbnailUrl?: string;
  sourceUrl: string;
  size: number;
  savedAt: string;
}
interface StoredPdf extends OfflinePdf { blob: Blob }

const DB_NAME = "ceewala-offline";
const STORE = "pdfs";
const CHANGE_EVENT = "ceewala-offline-pdfs-changed";

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") { reject(new Error("Offline storage isn't available on this device")); return; }
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: "id" });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("Could not open offline storage"));
  });
}

async function run<T>(mode: IDBTransactionMode, fn: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await openDb();
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      const request = fn(tx.objectStore(STORE));
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
      tx.onerror = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

const notify = () => { try { window.dispatchEvent(new Event(CHANGE_EVENT)); } catch {} };

export async function saveOfflinePdf(meta: Omit<OfflinePdf, "size" | "savedAt">, blob: Blob): Promise<OfflinePdf> {
  // Ask the browser/WebView not to evict our files when space runs low.
  try { await navigator.storage?.persist?.(); } catch {}
  const record: StoredPdf = { ...meta, blob, size: blob.size, savedAt: new Date().toISOString() };
  try {
    await run("readwrite", (s) => s.put(record));
  } catch (error) {
    if ((error as DOMException)?.name === "QuotaExceededError") throw new Error("Not enough storage on this device to save this PDF.");
    throw error;
  }
  notify();
  const { blob: _blob, ...info } = record;
  return info;
}

export async function getOfflinePdf(id: string): Promise<(OfflinePdf & { blob: Blob }) | null> {
  try { return (await run<StoredPdf | undefined>("readonly", (s) => s.get(id))) ?? null; } catch { return null; }
}

export async function listOfflinePdfs(): Promise<OfflinePdf[]> {
  try {
    const all = await run<StoredPdf[]>("readonly", (s) => s.getAll());
    return all.map(({ blob: _blob, ...info }) => info).sort((a, b) => b.savedAt.localeCompare(a.savedAt));
  } catch {
    return [];
  }
}

export async function deleteOfflinePdf(id: string) {
  await run("readwrite", (s) => s.delete(id));
  notify();
}

/** Live list of saved PDFs (updates when something is saved or deleted). */
export function useOfflinePdfs() {
  const [items, setItems] = useState<OfflinePdf[]>([]);
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    let active = true;
    const load = () => void listOfflinePdfs().then((list) => { if (active) { setItems(list); setLoaded(true); } });
    load();
    window.addEventListener(CHANGE_EVENT, load);
    return () => { active = false; window.removeEventListener(CHANGE_EVENT, load); };
  }, []);
  return { items, loaded, has: (id: string) => items.some((i) => i.id === id) };
}

/** Tracks online/offline status. */
export function useOnline() {
  const [online, setOnline] = useState(() => (typeof navigator === "undefined" ? true : navigator.onLine));
  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener("online", on);
    window.addEventListener("offline", off);
    return () => { window.removeEventListener("online", on); window.removeEventListener("offline", off); };
  }, []);
  return online;
}

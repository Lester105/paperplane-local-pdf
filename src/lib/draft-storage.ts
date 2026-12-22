import type { AnnotationMap, PageItem } from "../types";

export interface CachedDraft {
  sourceBytes: Uint8Array;
  fileName: string;
  pages: PageItem[];
  annotations: AnnotationMap;
  selectedPageId: string | null;
  selectedAnnotationId: string | null;
  savedAt: number;
}

const DB_NAME = "paperplane_pdf_db";
const DB_VERSION = 1;
const STORE_NAME = "unsaved_draft";
const DRAFT_KEY = "current_draft";

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const idb = typeof window !== "undefined" && window.indexedDB ? window.indexedDB : typeof globalThis !== "undefined" ? (globalThis as unknown as { indexedDB?: IDBFactory }).indexedDB : undefined;
    if (!idb) {
      reject(new Error("IndexedDB is not supported in this environment"));
      return;
    }
    const request = idb.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function saveDraft(draft: CachedDraft): Promise<void> {
  try {
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      const store = tx.objectStore(STORE_NAME);
      const req = store.put(draft, DRAFT_KEY);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  } catch {
    // Graceful fallback if storage quota exceeded or disabled
  }
}

export async function loadDraft(): Promise<CachedDraft | null> {
  try {
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readonly");
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(DRAFT_KEY);
      req.onsuccess = () => resolve(req.result ?? null);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

export async function clearDraft(): Promise<void> {
  try {
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      const store = tx.objectStore(STORE_NAME);
      const req = store.delete(DRAFT_KEY);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  } catch {
    // Ignore error
  }
}

import type { AnnotationMap, PageItem } from "../types";

export interface DocumentTab {
  id: string;
  sourceBytes: Uint8Array;
  fileName: string;
  pages: PageItem[];
  annotations: AnnotationMap;
  selectedPageId: string | null;
  selectedAnnotationId: string | null;
  zoom?: number;
  lastModified?: number;
}

export interface CachedMultiDraft {
  documents: DocumentTab[];
  activeDocumentId: string | null;
  savedAt: number;
}

// Single draft backwards compatibility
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
const DB_VERSION = 2;
const STORE_NAME = "unsaved_drafts";
const MULTI_DRAFT_KEY = "current_multi_draft";
const LEGACY_DRAFT_KEY = "current_draft";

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
      if (!db.objectStoreNames.contains("unsaved_draft")) {
        db.createObjectStore("unsaved_draft");
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function saveMultiDraft(draft: CachedMultiDraft): Promise<void> {
  try {
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      const store = tx.objectStore(STORE_NAME);
      const req = store.put(draft, MULTI_DRAFT_KEY);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  } catch {
    // Ignore error
  }
}

export async function loadMultiDraft(): Promise<CachedMultiDraft | null> {
  try {
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readonly");
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(MULTI_DRAFT_KEY);
      req.onsuccess = () => {
        if (req.result) {
          resolve(req.result);
          return;
        }
        // Fallback check legacy store
        if (db.objectStoreNames.contains("unsaved_draft")) {
          const legacyTx = db.transaction("unsaved_draft", "readonly");
          const legacyStore = legacyTx.objectStore("unsaved_draft");
          const legacyReq = legacyStore.get(LEGACY_DRAFT_KEY);
          legacyReq.onsuccess = () => {
            if (legacyReq.result) {
              const legacy: CachedDraft = legacyReq.result;
              const converted: CachedMultiDraft = {
                documents: [
                  {
                    id: "doc-1",
                    sourceBytes: legacy.sourceBytes,
                    fileName: legacy.fileName,
                    pages: legacy.pages,
                    annotations: legacy.annotations,
                    selectedPageId: legacy.selectedPageId,
                    selectedAnnotationId: legacy.selectedAnnotationId,
                  },
                ],
                activeDocumentId: "doc-1",
                savedAt: legacy.savedAt,
              };
              resolve(converted);
            } else {
              resolve(null);
            }
          };
          legacyReq.onerror = () => resolve(null);
        } else {
          resolve(null);
        }
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

export async function clearMultiDraft(): Promise<void> {
  try {
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      const store = tx.objectStore(STORE_NAME);
      const req = store.delete(MULTI_DRAFT_KEY);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  } catch {
    // Ignore error
  }
}

// Legacy wrappers for existing tests
export async function saveDraft(draft: CachedDraft): Promise<void> {
  return saveMultiDraft({
    documents: [
      {
        id: "doc-1",
        sourceBytes: draft.sourceBytes,
        fileName: draft.fileName,
        pages: draft.pages,
        annotations: draft.annotations,
        selectedPageId: draft.selectedPageId,
        selectedAnnotationId: draft.selectedAnnotationId,
      },
    ],
    activeDocumentId: "doc-1",
    savedAt: draft.savedAt,
  });
}

export async function loadDraft(): Promise<CachedDraft | null> {
  const multi = await loadMultiDraft();
  if (!multi || multi.documents.length === 0) return null;
  const active = multi.documents.find((d) => d.id === multi.activeDocumentId) ?? multi.documents[0];
  return {
    sourceBytes: active.sourceBytes,
    fileName: active.fileName,
    pages: active.pages,
    annotations: active.annotations,
    selectedPageId: active.selectedPageId,
    selectedAnnotationId: active.selectedAnnotationId,
    savedAt: multi.savedAt,
  };
}

export async function clearDraft(): Promise<void> {
  return clearMultiDraft();
}

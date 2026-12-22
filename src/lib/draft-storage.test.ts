import { describe, expect, it, beforeEach } from "vitest";
import { clearDraft, loadDraft, saveDraft, type CachedDraft } from "./draft-storage";

// Minimal in-memory mock for IndexedDB in node test environment
class MockIDBStore {
  data = new Map<string, unknown>();

  put(val: unknown, key: string) {
    this.data.set(key, val);
    const req = { onsuccess: null as (() => void) | null, onerror: null as (() => void) | null };
    setTimeout(() => req.onsuccess?.(), 0);
    return req;
  }

  get(key: string) {
    const res = this.data.get(key);
    const req = { result: res, onsuccess: null as (() => void) | null, onerror: null as (() => void) | null };
    setTimeout(() => req.onsuccess?.(), 0);
    return req;
  }

  delete(key: string) {
    this.data.delete(key);
    const req = { onsuccess: null as (() => void) | null, onerror: null as (() => void) | null };
    setTimeout(() => req.onsuccess?.(), 0);
    return req;
  }
}

const mockStore = new MockIDBStore();

const mockDb = {
  objectStoreNames: {
    contains: () => true,
  },
  createObjectStore: () => mockStore,
  transaction: () => ({
    objectStore: () => mockStore,
  }),
};

const mockIndexedDB = {
  open: () => {
    const req = {
      result: mockDb,
      onsuccess: null as (() => void) | null,
      onerror: null as (() => void) | null,
      onupgradeneeded: null as (() => void) | null,
    };
    setTimeout(() => {
      req.onupgradeneeded?.();
      req.onsuccess?.();
    }, 0);
    return req;
  },
};

describe("draft-storage", () => {
  beforeEach(async () => {
    (globalThis as unknown as { indexedDB: typeof mockIndexedDB }).indexedDB = mockIndexedDB;
    if (typeof window !== "undefined") {
      (window as unknown as { indexedDB: typeof mockIndexedDB }).indexedDB = mockIndexedDB;
    }
    await clearDraft();
  });

  it("saves and loads a draft successfully", async () => {
    const sampleDraft: CachedDraft = {
      sourceBytes: new Uint8Array([1, 2, 3, 4, 5]),
      fileName: "test_doc.pdf",
      pages: [{ id: "p1", sourceIndex: 0, rotation: 0 }],
      annotations: {
        p1: [
          {
            id: "t1",
            type: "text",
            x: 0.1,
            y: 0.2,
            text: "Hello",
            font: "Helvetica",
            fontSize: 16,
            color: "#000",
          },
        ],
      },
      selectedPageId: "p1",
      selectedAnnotationId: "t1",
      savedAt: Date.now(),
    };

    await saveDraft(sampleDraft);
    const loaded = await loadDraft();

    expect(loaded).toBeDefined();
    expect(loaded?.fileName).toBe("test_doc.pdf");
    expect(loaded?.sourceBytes).toEqual(new Uint8Array([1, 2, 3, 4, 5]));
    expect(loaded?.pages).toHaveLength(1);
    expect(loaded?.annotations.p1).toHaveLength(1);
    expect(loaded?.selectedAnnotationId).toBe("t1");
  });

  it("clears the draft accurately", async () => {
    const sampleDraft: CachedDraft = {
      sourceBytes: new Uint8Array([10, 20]),
      fileName: "temp.pdf",
      pages: [],
      annotations: {},
      selectedPageId: null,
      selectedAnnotationId: null,
      savedAt: Date.now(),
    };

    await saveDraft(sampleDraft);
    expect(await loadDraft()).not.toBeNull();

    await clearDraft();
    expect(await loadDraft()).toBeNull();
  });
});

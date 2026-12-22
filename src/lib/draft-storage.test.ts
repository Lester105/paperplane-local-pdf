import { describe, expect, it, beforeEach } from "vitest";
import {
  clearDraft,
  clearMultiDraft,
  loadDraft,
  loadMultiDraft,
  saveDraft,
  saveMultiDraft,
  type CachedDraft,
  type CachedMultiDraft,
} from "./draft-storage";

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
    await clearMultiDraft();
  });

  it("saves and loads a single draft successfully", async () => {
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

  it("saves and loads multi-document drafts up to 5 tabs", async () => {
    const multiDraft: CachedMultiDraft = {
      documents: [
        {
          id: "doc-1",
          sourceBytes: new Uint8Array([1, 2, 3]),
          fileName: "file1.pdf",
          pages: [{ id: "p1", sourceIndex: 0, rotation: 0 }],
          annotations: {},
          selectedPageId: "p1",
          selectedAnnotationId: null,
          zoom: 0.9,
        },
        {
          id: "doc-2",
          sourceBytes: new Uint8Array([4, 5, 6]),
          fileName: "file2.pdf",
          pages: [{ id: "p2", sourceIndex: 0, rotation: 90 }],
          annotations: {},
          selectedPageId: "p2",
          selectedAnnotationId: null,
          zoom: 1.1,
        },
      ],
      activeDocumentId: "doc-2",
      savedAt: Date.now(),
    };

    await saveMultiDraft(multiDraft);
    const loaded = await loadMultiDraft();

    expect(loaded).not.toBeNull();
    expect(loaded?.documents).toHaveLength(2);
    expect(loaded?.activeDocumentId).toBe("doc-2");
    expect(loaded?.documents[1].fileName).toBe("file2.pdf");
    expect(loaded?.documents[1].pages[0].rotation).toBe(90);
  });

  it("clears multi-document drafts accurately", async () => {
    const multiDraft: CachedMultiDraft = {
      documents: [
        {
          id: "doc-1",
          sourceBytes: new Uint8Array([1]),
          fileName: "f.pdf",
          pages: [],
          annotations: {},
          selectedPageId: null,
          selectedAnnotationId: null,
        },
      ],
      activeDocumentId: "doc-1",
      savedAt: Date.now(),
    };

    await saveMultiDraft(multiDraft);
    expect(await loadMultiDraft()).not.toBeNull();

    await clearMultiDraft();
    expect(await loadMultiDraft()).toBeNull();
  });
});

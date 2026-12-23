import { useCallback, useEffect, useRef, useState } from "react";
import * as pdfjs from "pdfjs-dist";
import {
  clearMultiDraft,
  loadMultiDraft,
  saveMultiDraft,
  type DocumentTab,
} from "../lib/draft-storage";
import { createPageItems, exportPdf, fileStem, validatePdfFile } from "../lib/pdf";
import { savePdfFile } from "../lib/viewer-utils";
import type { AnnotationMap, PageItem } from "../types";

export const MAX_DOCUMENTS = 5;

export interface UseMultiDocumentTabsProps {
  onDocumentLoaded?: (tab: DocumentTab) => void;
  setError: (msg: string) => void;
  setNotice: (msg: string) => void;
  resetHistory: () => void;
  setViewMode: (mode: "home" | "editor") => void;
}

export function useMultiDocumentTabs({
  setError,
  setNotice,
  resetHistory,
  setViewMode,
}: UseMultiDocumentTabsProps) {
  const [documents, setDocuments] = useState<DocumentTab[]>([]);
  const [activeDocId, setActiveDocId] = useState<string | null>(null);
  const [thumbnailDocument, setThumbnailDocument] = useState<pdfjs.PDFDocumentProxy | null>(null);

  // Active document states
  const [sourceBytes, setSourceBytes] = useState<Uint8Array | null>(null);
  const [fileName, setFileName] = useState("document.pdf");
  const [pages, setPages] = useState<PageItem[]>([]);
  const [annotations, setAnnotations] = useState<AnnotationMap>({});
  const [selectedPageId, setSelectedPageId] = useState<string | null>(null);
  const [selectedAnnotationId, setSelectedAnnotationId] = useState<string | null>(null);
  const [zoom, setZoom] = useState(0.9);

  // Modals state
  const [tabToClose, setTabToClose] = useState<DocumentTab | null>(null);
  const [tabToRemove, setTabToRemove] = useState<DocumentTab | null>(null);
  const [showLimitModal, setShowLimitModal] = useState(false);
  const [pendingFile, setPendingFile] = useState<File | null>(null);

  const isInitialLoadDoneRef = useRef(false);
  const resetHistoryRef = useRef(resetHistory);
  resetHistoryRef.current = resetHistory;
  const setViewModeRef = useRef(setViewMode);
  setViewModeRef.current = setViewMode;

  // Initial load from IndexedDB
  useEffect(() => {
    let active = true;
    void loadMultiDraft().then(async (multi) => {
      if (!active) return;
      if (!multi || multi.documents.length === 0) {
        isInitialLoadDoneRef.current = true;
        return;
      }
      try {
        const activeDoc = multi.documents.find((d) => d.id === multi.activeDocumentId) ?? multi.documents[0];
        const doc = await pdfjs.getDocument({ data: activeDoc.sourceBytes.slice() }).promise;
        if (!active) {
          void doc.destroy();
          return;
        }
        setDocuments(multi.documents);
        setActiveDocId(activeDoc.id);
        setThumbnailDocument(doc);
        setSourceBytes(activeDoc.sourceBytes);
        setFileName(activeDoc.fileName);
        setPages(activeDoc.pages);
        setAnnotations(activeDoc.annotations);
        setSelectedPageId(activeDoc.selectedPageId ?? activeDoc.pages[0]?.id ?? null);
        setSelectedAnnotationId(activeDoc.selectedAnnotationId ?? null);
        setZoom(activeDoc.zoom ?? 0.9);
        setViewModeRef.current("editor");
        resetHistoryRef.current();
      } catch {
        // Fallback gracefully on corrupted cache
      } finally {
        if (active) isInitialLoadDoneRef.current = true;
      }
    });
    return () => {
      active = false;
    };
  }, []);

  // Keep active document synced into documents list
  useEffect(() => {
    if (!isInitialLoadDoneRef.current || !activeDocId || !sourceBytes) return;
    setDocuments((prevDocs) =>
      prevDocs.map((doc) => {
        if (doc.id !== activeDocId) return doc;
        return {
          ...doc,
          sourceBytes,
          fileName,
          pages,
          annotations,
          selectedPageId,
          selectedAnnotationId,
          zoom,
          lastModified: Date.now(),
        };
      }),
    );
  }, [activeDocId, sourceBytes, fileName, pages, annotations, selectedPageId, selectedAnnotationId, zoom]);

  // Auto-cache all active unsaved documents to IndexedDB
  useEffect(() => {
    if (!isInitialLoadDoneRef.current) return;
    if (documents.length === 0) {
      void clearMultiDraft();
      return;
    }
    const timer = window.setTimeout(() => {
      void saveMultiDraft({
        documents,
        activeDocumentId: activeDocId ?? documents[0]?.id ?? "",
        savedAt: Date.now(),
      });
    }, 400);
    return () => window.clearTimeout(timer);
  }, [documents, activeDocId]);

  const openFile = useCallback(
    async (file?: File) => {
      if (!file) return;
      setError("");
      setNotice("");

      if (documents.length >= MAX_DOCUMENTS) {
        setPendingFile(file);
        setShowLimitModal(true);
        return;
      }

      try {
        await validatePdfFile(file);
        const bytes = new Uint8Array(await file.arrayBuffer());
        const doc = await pdfjs.getDocument({ data: bytes.slice() }).promise;
        const pageItems = createPageItems(doc.numPages);
        const newDocId = crypto.randomUUID();

        const newTab: DocumentTab = {
          id: newDocId,
          fileName: file.name,
          sourceBytes: bytes,
          pages: pageItems,
          annotations: {},
          selectedPageId: pageItems[0]?.id ?? null,
          selectedAnnotationId: null,
          zoom: 0.9,
          lastModified: Date.now(),
        };

        setDocuments((prev) => [...prev, newTab]);
        setActiveDocId(newDocId);
        setThumbnailDocument((prev) => {
          if (prev) void prev.destroy();
          return doc;
        });
        setSourceBytes(bytes);
        setFileName(file.name);
        setPages(pageItems);
        setAnnotations({});
        setSelectedPageId(pageItems[0]?.id ?? null);
        setSelectedAnnotationId(null);
        setZoom(0.9);
        setViewMode("editor");
        resetHistory();
        setNotice(`Loaded ${file.name}`);
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : "Could not open this PDF.");
      }
    },
    [documents.length, resetHistory, setError, setNotice, setViewMode],
  );

  const switchToTab = useCallback(
    async (targetTab: DocumentTab) => {
      if (targetTab.id === activeDocId) return;
      setError("");
      setNotice("");
      try {
        const doc = await pdfjs.getDocument({ data: targetTab.sourceBytes.slice() }).promise;
        setThumbnailDocument((prev) => {
          if (prev) void prev.destroy();
          return doc;
        });
        setActiveDocId(targetTab.id);
        setSourceBytes(targetTab.sourceBytes);
        setFileName(targetTab.fileName);
        setPages(targetTab.pages);
        setAnnotations(targetTab.annotations);
        setSelectedPageId(targetTab.selectedPageId ?? targetTab.pages[0]?.id ?? null);
        setSelectedAnnotationId(null);
        setZoom(targetTab.zoom ?? 0.9);
        resetHistory();
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : "Could not switch to document.");
      }
    },
    [activeDocId, resetHistory, setError, setNotice],
  );

  const closeAndRemoveTab = useCallback(
    async (idToRemove: string) => {
      const remaining = documents.filter((d) => d.id !== idToRemove);
      setDocuments(remaining);

      if (remaining.length === 0) {
        setActiveDocId(null);
        setSourceBytes(null);
        setPages([]);
        setAnnotations({});
        setSelectedPageId(null);
        setSelectedAnnotationId(null);
        setThumbnailDocument((prev) => {
          if (prev) void prev.destroy();
          return null;
        });
        resetHistory();
        setViewMode("home");
        void clearMultiDraft();
        setTabToClose(null);
        setTabToRemove(null);
        return;
      }

      if (activeDocId === idToRemove) {
        const nextTab = remaining[0];
        await switchToTab(nextTab);
      }
      setTabToClose(null);
      setTabToRemove(null);
    },
    [documents, activeDocId, resetHistory, setViewMode, switchToTab],
  );

  const saveDocumentTab = useCallback(
    async (docTab: DocumentTab, removeAfter = false): Promise<boolean> => {
      try {
        const bytes = await exportPdf(docTab.sourceBytes, docTab.pages, docTab.annotations);
        const defaultName = `${fileStem(docTab.fileName)}-edited.pdf`;
        const saved = await savePdfFile(bytes, defaultName);
        if (saved) {
          setNotice(`Saved ${docTab.fileName}`);
          if (removeAfter) {
            await closeAndRemoveTab(docTab.id);
          }
          return true;
        }
        return false;
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : "Could not save this PDF.");
        return false;
      }
    },
    [closeAndRemoveTab, setError, setNotice],
  );

  const saveAndReplaceWithPending = async (docToSave: DocumentTab) => {
    const file = pendingFile;
    const saved = await saveDocumentTab(docToSave, true);
    if (saved) {
      setShowLimitModal(false);
      setPendingFile(null);
      if (file) {
        setTimeout(() => void openFile(file), 60);
      }
    }
  };

  const removeAndReplaceWithPending = async (docToRemove: DocumentTab) => {
    const file = pendingFile;
    setShowLimitModal(false);
    setPendingFile(null);
    await closeAndRemoveTab(docToRemove.id);
    if (file) {
      setTimeout(() => void openFile(file), 60);
    }
  };

  return {
    documents,
    setDocuments,
    activeDocId,
    setActiveDocId,
    thumbnailDocument,
    setThumbnailDocument,
    sourceBytes,
    setSourceBytes,
    fileName,
    setFileName,
    pages,
    setPages,
    annotations,
    setAnnotations,
    selectedPageId,
    setSelectedPageId,
    selectedAnnotationId,
    setSelectedAnnotationId,
    zoom,
    setZoom,
    tabToClose,
    setTabToClose,
    tabToRemove,
    setTabToRemove,
    showLimitModal,
    setShowLimitModal,
    pendingFile,
    setPendingFile,
    openFile,
    switchToTab,
    closeAndRemoveTab,
    saveDocumentTab,
    saveAndReplaceWithPending,
    removeAndReplaceWithPending,
  };
}

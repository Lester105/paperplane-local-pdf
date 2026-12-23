import { useCallback, useEffect, useRef, useState } from "react";
import * as pdfjs from "pdfjs-dist";
import { moveAnnotation } from "../lib/annotations";
import type { Annotation, AnnotationMap, PageItem } from "../types";

export interface EditSnapshot {
  sourceBytes?: Uint8Array | null;
  pages: PageItem[];
  annotations: AnnotationMap;
  selectedPageId: string | null;
  selectedAnnotationId: string | null;
}

export function cloneSnapshot(snapshot: EditSnapshot): EditSnapshot {
  return {
    sourceBytes: snapshot.sourceBytes,
    pages: [...snapshot.pages],
    annotations: { ...snapshot.annotations },
    selectedPageId: snapshot.selectedPageId,
    selectedAnnotationId: snapshot.selectedAnnotationId,
  };
}

export interface UseDocumentHistoryProps {
  sourceBytes?: Uint8Array | null;
  pages: PageItem[];
  annotations: AnnotationMap;
  selectedPageId: string | null;
  selectedAnnotationId: string | null;
  currentPage: PageItem | null;
  setSourceBytes?: React.Dispatch<React.SetStateAction<Uint8Array | null>>;
  setThumbnailDocument?: React.Dispatch<React.SetStateAction<pdfjs.PDFDocumentProxy | null>>;
  setPages: React.Dispatch<React.SetStateAction<PageItem[]>>;
  setAnnotations: React.Dispatch<React.SetStateAction<AnnotationMap>>;
  setSelectedPageId: (id: string | null) => void;
  setSelectedAnnotationId: (id: string | null) => void;
  setEditingTextId: (id: string | null) => void;
}

export function useDocumentHistory({
  sourceBytes,
  pages,
  annotations,
  selectedPageId,
  selectedAnnotationId,
  currentPage,
  setSourceBytes,
  setThumbnailDocument,
  setPages,
  setAnnotations,
  setSelectedPageId,
  setSelectedAnnotationId,
  setEditingTextId,
}: UseDocumentHistoryProps) {
  const [historyLength, setHistoryLength] = useState(0);
  const [redoHistoryLength, setRedoHistoryLength] = useState(0);

  const historyRef = useRef<EditSnapshot[]>([]);
  const redoHistoryRef = useRef<EditSnapshot[]>([]);
  const clipboardRef = useRef<Annotation | null>(null);
  const lastArrowMoveRef = useRef(0);

  const sourceBytesRef = useRef(sourceBytes);
  sourceBytesRef.current = sourceBytes;
  const pagesRef = useRef(pages);
  pagesRef.current = pages;
  const annotationsRef = useRef(annotations);
  annotationsRef.current = annotations;
  const selectedPageIdRef = useRef(selectedPageId);
  selectedPageIdRef.current = selectedPageId;
  const selectedAnnotationIdRef = useRef(selectedAnnotationId);
  selectedAnnotationIdRef.current = selectedAnnotationId;

  const currentAnnotations = (currentPage ? annotations[currentPage.id] : undefined) ?? [];
  const selectedAnnotation = currentAnnotations.find((item) => item.id === selectedAnnotationId) ?? null;

  const recordUndo = useCallback(() => {
    historyRef.current = [
      ...historyRef.current.slice(-30),
      cloneSnapshot({
        sourceBytes: sourceBytesRef.current,
        pages: pagesRef.current,
        annotations: annotationsRef.current,
        selectedPageId: selectedPageIdRef.current,
        selectedAnnotationId: selectedAnnotationIdRef.current,
      }),
    ];
    redoHistoryRef.current = [];
    setHistoryLength(historyRef.current.length);
    setRedoHistoryLength(0);
  }, []);

  const resetHistory = useCallback(() => {
    historyRef.current = [];
    redoHistoryRef.current = [];
    setHistoryLength(0);
    setRedoHistoryLength(0);
  }, []);

  const applySnapshot = useCallback(
    (snapshot: EditSnapshot) => {
      const prevSourceBytes = sourceBytesRef.current;
      if (
        snapshot.sourceBytes &&
        setSourceBytes &&
        setThumbnailDocument &&
        snapshot.sourceBytes !== prevSourceBytes
      ) {
        setSourceBytes(snapshot.sourceBytes);
        void pdfjs.getDocument({ data: snapshot.sourceBytes.slice() }).promise.then((doc) => {
          setThumbnailDocument((prev) => {
            if (prev) void prev.destroy();
            return doc;
          });
        });
      }
      setPages(snapshot.pages);
      setAnnotations(snapshot.annotations);
      setSelectedPageId(snapshot.selectedPageId);
      setSelectedAnnotationId(snapshot.selectedAnnotationId);
      setEditingTextId(null);
    },
    [setAnnotations, setEditingTextId, setPages, setSelectedAnnotationId, setSelectedPageId, setSourceBytes, setThumbnailDocument],
  );

  const undoEdit = useCallback(() => {
    const previous = historyRef.current.pop();
    if (!previous) return;
    redoHistoryRef.current = [
      ...redoHistoryRef.current.slice(-30),
      cloneSnapshot({
        sourceBytes: sourceBytesRef.current,
        pages: pagesRef.current,
        annotations: annotationsRef.current,
        selectedPageId: selectedPageIdRef.current,
        selectedAnnotationId: selectedAnnotationIdRef.current,
      }),
    ];
    setHistoryLength(historyRef.current.length);
    setRedoHistoryLength(redoHistoryRef.current.length);
    applySnapshot(previous);
  }, [applySnapshot]);

  const redoEdit = useCallback(() => {
    const next = redoHistoryRef.current.pop();
    if (!next) return;
    historyRef.current = [
      ...historyRef.current.slice(-30),
      cloneSnapshot({
        sourceBytes: sourceBytesRef.current,
        pages: pagesRef.current,
        annotations: annotationsRef.current,
        selectedPageId: selectedPageIdRef.current,
        selectedAnnotationId: selectedAnnotationIdRef.current,
      }),
    ];
    setHistoryLength(historyRef.current.length);
    setRedoHistoryLength(redoHistoryRef.current.length);
    applySnapshot(next);
  }, [applySnapshot]);

  useEffect(() => {
    const handleUndoShortcut = (event: KeyboardEvent) => {
      if (
        event.isComposing ||
        event.target instanceof HTMLInputElement ||
        event.target instanceof HTMLTextAreaElement ||
        event.target instanceof HTMLSelectElement ||
        Boolean((event.target as HTMLElement | null)?.closest?.(".inspector"))
      ) {
        return;
      }
      const key = event.key.toLowerCase();
      if ((event.ctrlKey || event.metaKey) && key === "z") {
        event.preventDefault();
        if (event.shiftKey) {
          if (redoHistoryRef.current.length > 0) redoEdit();
        } else if (historyRef.current.length > 0) {
          undoEdit();
        }
      } else if ((event.ctrlKey || event.metaKey) && key === "y" && redoHistoryRef.current.length > 0) {
        event.preventDefault();
        redoEdit();
      } else if (
        (event.ctrlKey || event.metaKey) &&
        key === "c" &&
        selectedAnnotation &&
        selectedAnnotation.type !== "pen" &&
        !window.getSelection()?.toString()
      ) {
        event.preventDefault();
        clipboardRef.current = { ...selectedAnnotation };
      } else if ((event.ctrlKey || event.metaKey) && key === "v" && clipboardRef.current && currentPage) {
        event.preventDefault();
        const pasted = moveAnnotation({ ...clipboardRef.current, id: crypto.randomUUID() }, 0.015, 0.015);
        clipboardRef.current = pasted;
        recordUndo();
        setAnnotations((existing) => ({
          ...existing,
          [currentPage.id]: [...(existing[currentPage.id] ?? []), pasted],
        }));
        setSelectedAnnotationId(pasted.id);
        setEditingTextId(null);
      } else if (
        key.startsWith("arrow") &&
        !event.ctrlKey &&
        !event.metaKey &&
        !event.altKey &&
        selectedAnnotation &&
        currentPage
      ) {
        event.preventDefault();
        if (selectedAnnotation.locked) return;
        const step = event.shiftKey ? 0.02 : 0.004;
        const dx = key === "arrowleft" ? -step : key === "arrowright" ? step : 0;
        const dy = key === "arrowup" ? -step : key === "arrowdown" ? step : 0;
        const now = Date.now();
        if (now - lastArrowMoveRef.current > 600) recordUndo();
        lastArrowMoveRef.current = now;
        const moved = moveAnnotation(selectedAnnotation, dx, dy);
        setAnnotations((existing) => ({
          ...existing,
          [currentPage.id]: (existing[currentPage.id] ?? []).map((item) => (item.id === moved.id ? moved : item)),
        }));
      } else if (key === "delete" && selectedAnnotation && currentPage) {
        event.preventDefault();
        recordUndo();
        setAnnotations((existing) => ({
          ...existing,
          [currentPage.id]: (existing[currentPage.id] ?? []).filter((item) => item.id !== selectedAnnotation.id),
        }));
        setSelectedAnnotationId(null);
      }
    };

    window.addEventListener("keydown", handleUndoShortcut);
    return () => window.removeEventListener("keydown", handleUndoShortcut);
  }, [
    currentPage,
    recordUndo,
    redoEdit,
    selectedAnnotation,
    setAnnotations,
    setEditingTextId,
    setSelectedAnnotationId,
    undoEdit,
  ]);

  return {
    historyLength,
    redoHistoryLength,
    recordUndo,
    resetHistory,
    undoEdit,
    redoEdit,
  };
}

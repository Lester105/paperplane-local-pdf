import {
  type ChangeEvent,
  type DragEvent,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import * as pdfjs from "pdfjs-dist";
import { Header } from "./components/layout/Header";
import { WelcomeScreen } from "./components/layout/WelcomeScreen";
import { SidebarThumbnails } from "./components/viewer/SidebarThumbnails";
import { MainToolbar } from "./components/toolbar/MainToolbar";
import { PageViewer } from "./components/viewer/PageViewer";
import { InspectorPanel } from "./components/inspector/InspectorPanel";
import { CloseTabModal } from "./components/modals/CloseTabModal";
import { RemoveTabConfirmModal } from "./components/modals/RemoveTabConfirmModal";
import { DocumentLimitModal } from "./components/modals/DocumentLimitModal";
import { WatermarkModal } from "./components/modals/tools/WatermarkModal";
import { PageNumbersModal } from "./components/modals/tools/PageNumbersModal";
import { SplitPdfModal } from "./components/modals/tools/SplitPdfModal";
import { PdfToImagesModal } from "./components/modals/tools/PdfToImagesModal";
import { ImagesToPdfModal } from "./components/modals/tools/ImagesToPdfModal";
import { SignPdfModal } from "./components/modals/tools/SignPdfModal";
import { CropPdfModal } from "./components/modals/tools/CropPdfModal";
import { ComparePdfModal } from "./components/modals/tools/ComparePdfModal";
import { CompressPdfModal } from "./components/modals/tools/CompressPdfModal";
import { PdfToMarkdownModal } from "./components/modals/tools/PdfToMarkdownModal";
import { DocumentIntelligenceModal } from "./components/modals/tools/DocumentIntelligenceModal";
import { ScanToPdfModal } from "./components/modals/tools/ScanToPdfModal";
import { useDocumentHistory } from "./hooks/useDocumentHistory";
import { useMultiDocumentTabs } from "./hooks/useMultiDocumentTabs";
import { useAnnotationInteraction } from "./hooks/useAnnotationInteraction";
import { usePageVisibilityObserver } from "./hooks/usePageVisibilityObserver";
import { createPageItems, exportPdf, fileStem, mergePdfs, validatePdfFile } from "./lib/pdf";
import { addWatermarkToPdf, type WatermarkOptions } from "./lib/pdf-tools";
import { getPageLabel, savePdfFile } from "./lib/viewer-utils";
import type {
  Annotation,
  FontName,
  ImageAnnotation,
  PageItem,
  ToolMode,
} from "./types";
import { Check, FileText, Info, X } from "lucide-react";

const EMPTY_ARRAY: Annotation[] = [];

export default function App() {
  const [tool, setTool] = useState<ToolMode>("select");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [viewMode, setViewMode] = useState<"home" | "editor">("home");
  const [focusPage, setFocusPage] = useState(false);
  const [rightPanel, setRightPanel] = useState<"properties" | "tools">("properties");
  const [inspectorOpen, setInspectorOpen] = useState(false);
  const [sidebarOpen] = useState(false);
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [watermarkSettings, setWatermarkSettings] = useState<WatermarkOptions>({
    text: "CONFIDENTIAL",
    color: "#e11d48",
    opacity: 0.25,
    fontSize: 48,
    rotationDegrees: 45,
    pageRange: "all",
  });
  const [isApplyingWatermark, setIsApplyingWatermark] = useState(false);
  const [activeToolModal, setActiveToolModal] = useState<
    | "watermark"
    | "pageNumbers"
    | "split"
    | "pdfToImages"
    | "imagesToPdf"
    | "sign"
    | "crop"
    | "compare"
    | "compress"
    | "pdfToMarkdown"
    | "docIntelligence"
    | "scanToPdf"
    | null
  >(null);
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    if (typeof window === "undefined") return false;
    const cached = localStorage.getItem("paperplane-theme");
    return cached ? cached === "dark" : window.matchMedia("(prefers-color-scheme: dark)").matches;
  });

  const openInputRef = useRef<HTMLInputElement>(null);
  const mergeInputRef = useRef<HTMLInputElement>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const stageScrollRef = useRef<HTMLDivElement>(null);

  const toggleDarkMode = () => setDarkMode((prev) => !prev);

  useEffect(() => {
    document.documentElement.classList.toggle("dark", darkMode);
    localStorage.setItem("paperplane-theme", darkMode ? "dark" : "light");
  }, [darkMode]);

  const {
    documents,
    activeDocId,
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
  } = useMultiDocumentTabs({
    setError,
    setNotice,
    resetHistory: () => resetHistory(),
    setViewMode,
  });

  useEffect(() => {
    if (!tabToClose && !tabToRemove && !showLimitModal) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setTabToClose(null);
        setTabToRemove(null);
        setShowLimitModal(false);
        setPendingFile(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [tabToClose, tabToRemove, showLimitModal, setPendingFile, setShowLimitModal, setTabToClose, setTabToRemove]);

  const currentPage = pages.find((page) => page.id === selectedPageId) ?? pages[0] ?? null;
  const currentAnnotations = (currentPage ? annotations[currentPage.id] : undefined) ?? EMPTY_ARRAY;
  const selectedAnnotation = currentAnnotations.find((item) => item.id === selectedAnnotationId) ?? null;

  const updateCurrentAnnotations = useCallback(
    (updater: (existing: Annotation[]) => Annotation[], targetPageId?: string) => {
      const targetId = targetPageId ?? selectedPageId ?? pages[0]?.id;
      if (!targetId) return;
      setAnnotations((existing) => ({
        ...existing,
        [targetId]: updater(existing[targetId] ?? []),
      }));
    },
    [pages, selectedPageId, setAnnotations],
  );

  const {
    historyLength,
    redoHistoryLength,
    recordUndo,
    resetHistory,
    undoEdit,
    redoEdit,
  } = useDocumentHistory({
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
    setEditingTextId: (id) => setEditingTextId(id),
  });

  const {
    movingTextId,
    setMovingTextId,
    editingTextId,
    setEditingTextId,
    textSettings,
    setTextSettings,
    highlightSettings,
    setHighlightSettings,
    penSettings,
    setPenSettings,
    addAnnotation,
    startTextEditing,
    updateTextAnnotation,
    finishTextEditing,
    startHighlight,
    dragHighlight,
    startAnnotationDrag,
    dragAnnotation,
    finishAnnotationDrag,
    startHighlightResize,
    resizeHighlight,
    finishHighlightResize,
    startTextResize,
    resizeTextBox,
    finishTextResize,
    addPenAnnotation,
    resetImageCrop,
  } = useAnnotationInteraction({
    selectedPageId,
    selectedAnnotationId,
    setSelectedPageId,
    setSelectedAnnotationId,
    updateCurrentAnnotations,
    recordUndo,
    setTool,
  });

  const {
    currentPageIndex,
    setCurrentPageIndex,
    scrollToPage,
  } = usePageVisibilityObserver({
    pages,
    stageScrollRef,
    selectedPageId,
    setSelectedPageId,
  });

  const navigateToPage = useCallback(
    (pageId: string | null) => {
      if (!pageId) return;
      setSelectedPageId(pageId);
      const index = pages.findIndex((p) => p.id === pageId);
      if (index >= 0) setCurrentPageIndex(index);
      scrollToPage(pageId);
    },
    [pages, scrollToPage, setCurrentPageIndex, setSelectedPageId],
  );

  useEffect(() => {
    const scroller = stageScrollRef.current;
    if (!scroller) return;

    let accumulatedDelta = 0;
    let lastPageSwitchTime = 0;
    let resetTimer: number | null = null;

    const handleWheel = (e: WheelEvent) => {
      // 1. Ctrl / Meta key: zoom
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        const step = Math.abs(e.deltaY) < 10 ? -e.deltaY * 0.01 : e.deltaY < 0 ? 0.08 : -0.08;
        setZoom((prevZoom) => {
          const nextZoom = Math.min(2.0, Math.max(0.4, Math.round((prevZoom + step) * 100) / 100));
          if (nextZoom === prevZoom) return prevZoom;

          const rect = scroller.getBoundingClientRect();
          const offsetX = e.clientX - rect.left;
          const offsetY = e.clientY - rect.top;
          const scrollX = scroller.scrollLeft;
          const scrollY = scroller.scrollTop;
          const ratio = nextZoom / prevZoom;

          requestAnimationFrame(() => {
            scroller.scrollLeft = (scrollX + offsetX) * ratio - offsetX;
            scroller.scrollTop = (scrollY + offsetY) * ratio - offsetY;
          });

          return nextZoom;
        });
        return;
      }

      // 2. Focus page mode: scroll to navigate pages with resistance ("a little harder")
      if (focusPage && pages.length > 1) {
        const atTop = scroller.scrollTop <= 1;
        const atBottom = scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 1;

        const scrollingUpPastTop = e.deltaY < 0 && atTop;
        const scrollingDownPastBottom = e.deltaY > 0 && atBottom;

        if (scrollingUpPastTop || scrollingDownPastBottom) {
          e.preventDefault();

          const now = Date.now();
          if (now - lastPageSwitchTime < 450) {
            accumulatedDelta = 0;
            return;
          }

          if (resetTimer) window.clearTimeout(resetTimer);
          resetTimer = window.setTimeout(() => {
            accumulatedDelta = 0;
          }, 250);

          if ((accumulatedDelta > 0 && e.deltaY < 0) || (accumulatedDelta < 0 && e.deltaY > 0)) {
            accumulatedDelta = 0;
          }

          accumulatedDelta += e.deltaY;
          const THRESHOLD = 160;

          if (accumulatedDelta >= THRESHOLD) {
            accumulatedDelta = 0;
            lastPageSwitchTime = now;
            const currentIndex = pages.findIndex((p) => p.id === selectedPageId);
            const nextIndex = currentIndex >= 0 ? currentIndex + 1 : 0;
            if (nextIndex < pages.length) {
              const nextPage = pages[nextIndex];
              setSelectedPageId(nextPage.id);
              setCurrentPageIndex(nextIndex);
              scroller.scrollTop = 0;
            }
          } else if (accumulatedDelta <= -THRESHOLD) {
            accumulatedDelta = 0;
            lastPageSwitchTime = now;
            const currentIndex = pages.findIndex((p) => p.id === selectedPageId);
            const prevIndex = currentIndex > 0 ? currentIndex - 1 : 0;
            if (currentIndex > 0) {
              const prevPage = pages[prevIndex];
              setSelectedPageId(prevPage.id);
              setCurrentPageIndex(prevIndex);
              scroller.scrollTop = 0;
            }
          }
        }
      }
    };

    scroller.addEventListener("wheel", handleWheel, { passive: false });
    return () => {
      scroller.removeEventListener("wheel", handleWheel);
      if (resetTimer) window.clearTimeout(resetTimer);
    };
  }, [viewMode, activeDocId, pages, focusPage, selectedPageId, setZoom, setCurrentPageIndex, setSelectedPageId]);

  const handleSelectTool = useCallback(
    (nextTool: ToolMode) => {
      setTool(nextTool);
      if (nextTool !== "select") {
        setSelectedAnnotationId(null);
        setEditingTextId(null);
      }
      setRightPanel("properties");
    },
    [setEditingTextId, setSelectedAnnotationId],
  );

  const handleSelectAnnotation = useCallback(
    (pageId: string, id: string) => {
      setSelectedPageId(pageId);
      setSelectedAnnotationId(id);
      setEditingTextId(null);
      setMovingTextId((current) => (current === id ? current : null));
      setTool("select");
      setRightPanel("properties");
    },
    [setEditingTextId, setMovingTextId, setSelectedAnnotationId, setSelectedPageId],
  );

  const handleHighlightEnd = useCallback(() => {
    setTool("select");
  }, [setTool]);

  const handleRenderError = useCallback(
    (msg: string) => {
      setError(msg);
    },
    [setError],
  );

  const handleApplyUpdatedPdf = useCallback(
    async (updatedBytes: Uint8Array, actionName: string) => {
      try {
        recordUndo();
        const doc = await pdfjs.getDocument({ data: updatedBytes.slice() }).promise;
        setThumbnailDocument((prev) => {
          if (prev) void prev.destroy();
          return doc;
        });
        setSourceBytes(updatedBytes);
        setNotice(`${actionName} applied.`);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to apply changes to current document.");
      }
    },
    [recordUndo, setError, setNotice, setSourceBytes, setThumbnailDocument],
  );

  const handleApplyWatermarkFromInspector = useCallback(async () => {
    if (!sourceBytes || !watermarkSettings.text.trim()) return;
    setIsApplyingWatermark(true);
    try {
      const updated = await addWatermarkToPdf(sourceBytes, watermarkSettings);
      await handleApplyUpdatedPdf(updated, "Watermark");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to apply watermark.");
    } finally {
      setIsApplyingWatermark(false);
    }
  }, [handleApplyUpdatedPdf, setError, sourceBytes, watermarkSettings]);

  const handleDownloadWatermarkedPdfFromInspector = useCallback(async () => {
    if (!sourceBytes || !watermarkSettings.text.trim()) return;
    setIsApplyingWatermark(true);
    try {
      const updated = await addWatermarkToPdf(sourceBytes, watermarkSettings);
      const cleanName = fileName.replace(/\.pdf$/i, "");
      await savePdfFile(updated, `${cleanName}_watermarked.pdf`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to download watermarked PDF.");
    } finally {
      setIsApplyingWatermark(false);
    }
  }, [fileName, setError, sourceBytes, watermarkSettings]);

  const handlePlaceSignature = useCallback(
    (annotation: ImageAnnotation) => {
      if (!currentPage) return;
      recordUndo();
      updateCurrentAnnotations((existing) => [...existing, annotation], currentPage.id);
      setSelectedAnnotationId(annotation.id);
      setSelectedPageId(currentPage.id);
      setTool("select");
      setRightPanel("properties");
      setNotice("Signature added to page.");
    },
    [currentPage, recordUndo, setSelectedAnnotationId, setSelectedPageId, updateCurrentAnnotations],
  );

  const updateAnnotation = useCallback(
    (id: string, patch: Partial<Annotation>) => {
      updateCurrentAnnotations((existing) =>
        existing.map((item) => (item.id === id ? ({ ...item, ...patch } as Annotation) : item)),
      );
    },
    [updateCurrentAnnotations],
  );

  const deleteSelectedAnnotation = useCallback(() => {
    if (!selectedAnnotationId) return;
    recordUndo();
    updateCurrentAnnotations((existing) => existing.filter((item) => item.id !== selectedAnnotationId));
    setSelectedAnnotationId(null);
  }, [recordUndo, selectedAnnotationId, setSelectedAnnotationId, updateCurrentAnnotations]);

  const rotatePage = useCallback(() => {
    if (!currentPage) return;
    recordUndo();
    const nextRotation = ((currentPage.rotation + 90) % 360 + 360) % 360;
    setPages((prev) =>
      prev.map((item) => (item.id === currentPage.id ? { ...item, rotation: nextRotation } : item)),
    );
  }, [currentPage, recordUndo, setPages]);

  const duplicatePage = useCallback(() => {
    if (!currentPage) return;
    recordUndo();
    const index = pages.findIndex((p) => p.id === currentPage.id);
    if (index === -1) return;
    const newPage: PageItem = {
      id: crypto.randomUUID(),
      sourceIndex: currentPage.sourceIndex,
      rotation: currentPage.rotation,
    };
    const nextPages = [...pages.slice(0, index + 1), newPage, ...pages.slice(index + 1)];
    setPages(nextPages);
    setSelectedPageId(newPage.id);
  }, [currentPage, pages, recordUndo, setPages, setSelectedPageId]);

  const deletePage = useCallback(() => {
    if (!currentPage || pages.length <= 1) return;
    recordUndo();
    const index = pages.findIndex((p) => p.id === currentPage.id);
    const nextPages = pages.filter((p) => p.id !== currentPage.id);
    setPages(nextPages);
    const nextSelected = nextPages[Math.min(index, nextPages.length - 1)];
    setSelectedPageId(nextSelected ? nextSelected.id : null);
  }, [currentPage, pages, recordUndo, setPages, setSelectedPageId]);

  const movePage = useCallback(
    (index: number, direction: -1 | 1) => {
      const targetIndex = index + direction;
      if (targetIndex < 0 || targetIndex >= pages.length) return;
      recordUndo();
      const updated = [...pages];
      const [moved] = updated.splice(index, 1);
      updated.splice(targetIndex, 0, moved);
      setPages(updated);
      setSelectedPageId(moved.id);
    },
    [pages, recordUndo, setPages, setSelectedPageId],
  );

  const downloadPdf = useCallback(
    async (currentPageOnly = false) => {
      if (!sourceBytes || !currentPage) return;
      try {
        const selected = currentPageOnly ? new Set([currentPage.id]) : undefined;
        const bytes = await exportPdf(sourceBytes, pages, annotations, selected);
        const defaultName = currentPageOnly
          ? `${fileStem(fileName)}-page-${currentPageIndex + 1}.pdf`
          : `${fileStem(fileName)}-edited.pdf`;
        const saved = await savePdfFile(bytes, defaultName);
        if (saved) {
          setNotice(
            currentPageOnly ? "Current page downloaded as a PDF." : "Edited PDF saved to your device.",
          );
        }
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : "Could not save this PDF.");
      }
    },
    [annotations, currentPage, currentPageIndex, fileName, pages, sourceBytes],
  );

  const mergeFile = useCallback(
    async (file?: File) => {
      if (!file || !sourceBytes) return;
      setError("");
      setNotice("");
      try {
        await validatePdfFile(file);
        const extraBytes = new Uint8Array(await file.arrayBuffer());
        const editedCurrent = await exportPdf(sourceBytes, pages, annotations);
        const mergedBytes = await mergePdfs(editedCurrent, extraBytes);
        const doc = await pdfjs.getDocument({ data: mergedBytes.slice() }).promise;
        const count = doc.numPages;
        const nextPages = createPageItems(count);
        setThumbnailDocument((prev) => {
          if (prev) void prev.destroy();
          return doc;
        });
        setSourceBytes(mergedBytes);
        setPages(nextPages);
        setAnnotations({});
        setViewMode("editor");
        resetHistory();
        setFileName(`${fileStem(fileName)}-merged.pdf`);
        setSelectedPageId(nextPages[0]?.id ?? null);
        setSelectedAnnotationId(null);
        setNotice(`${file.name} was added to the end of this document.`);
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : "Could not merge this PDF.");
      }
    },
    [annotations, fileName, pages, resetHistory, setAnnotations, setFileName, setPages, setSourceBytes, setThumbnailDocument, setViewMode, sourceBytes],
  );

  const addImage = useCallback(
    async (file?: File) => {
      if (!file || !currentPage) return;
      setError("");
      try {
        const format = file.type === "image/png" ? "png" : file.type === "image/jpeg" ? "jpeg" : null;
        if (!format) throw new Error("Choose a PNG or JPEG image.");
        const dataUrl = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result));
          reader.onerror = () => reject(new Error("Could not read this image."));
          reader.readAsDataURL(file);
        });
        const natural = await new Promise<{ width: number; height: number }>((resolve, reject) => {
          const image = new Image();
          image.onload = () => resolve({ width: image.naturalWidth, height: image.naturalHeight });
          image.onerror = () => reject(new Error("Could not read this image."));
          image.src = dataUrl;
        });

        let finalDataUrl = dataUrl;
        let imageWidth = natural.width;
        let imageHeight = natural.height;
        if (natural.width > 2000 || natural.height > 2000) {
          const scale = Math.min(2000 / natural.width, 2000 / natural.height);
          const targetW = Math.round(natural.width * scale);
          const targetH = Math.round(natural.height * scale);
          const offscreen = window.document.createElement("canvas");
          offscreen.width = targetW;
          offscreen.height = targetH;
          const ctx = offscreen.getContext("2d");
          if (ctx) {
            const imgObj = new Image();
            await new Promise<void>((res, rej) => {
              imgObj.onload = () => res();
              imgObj.onerror = rej;
              imgObj.src = dataUrl;
            });
            ctx.drawImage(imgObj, 0, 0, targetW, targetH);
            finalDataUrl = offscreen.toDataURL(format === "png" ? "image/png" : "image/jpeg", 0.92);
            imageWidth = targetW;
            imageHeight = targetH;
          }
        }

        const pageCanvas = window.document.querySelector<HTMLElement>(`#page-${currentPage.id} .paper-shadow`);
        const pageRatio =
          pageCanvas && pageCanvas.clientHeight > 0 ? pageCanvas.clientWidth / pageCanvas.clientHeight : 0.77;
        const imageRatio = imageWidth / imageHeight;
        let width = 0.4;
        let height = (0.4 * pageRatio) / imageRatio;
        if (height > 0.4) {
          height = 0.4;
          width = (0.4 * imageRatio) / pageRatio;
        }
        const annotation: ImageAnnotation = {
          id: crypto.randomUUID(),
          type: "image",
          x: (1 - width) / 2,
          y: (1 - height) / 2,
          width,
          height,
          dataUrl: finalDataUrl,
          format,
          layer: "front",
        };
        recordUndo();
        updateCurrentAnnotations((existing) => [...existing, annotation], currentPage.id);
        setSelectedAnnotationId(annotation.id);
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : "Could not add this image.");
      }
    },
    [currentPage, recordUndo, setSelectedAnnotationId, updateCurrentAnnotations],
  );

  const handleDragOver = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDraggingFile(true);
  };
  const handleDragLeave = () => setIsDraggingFile(false);
  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDraggingFile(false);
    const file = e.dataTransfer.files[0];
    if (file) void openFile(file);
  };

  const annotationFont: FontName = selectedAnnotation?.type === "text" ? selectedAnnotation.font : "Helvetica";

  return (
    <div
      className={`app-shell${isDraggingFile ? " drag-over" : ""}`}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      <input
        ref={openInputRef}
        type="file"
        accept=".pdf,application/pdf"
        className="visually-hidden"
        onChange={(e: ChangeEvent<HTMLInputElement>) => {
          const file = e.target.files?.[0];
          if (file) void openFile(file);
          e.target.value = "";
        }}
      />
      <input
        ref={mergeInputRef}
        type="file"
        accept=".pdf,application/pdf"
        className="visually-hidden"
        onChange={(e: ChangeEvent<HTMLInputElement>) => {
          const file = e.target.files?.[0];
          if (file) void mergeFile(file);
          e.target.value = "";
        }}
      />
      <input
        ref={imageInputRef}
        type="file"
        accept="image/png,image/jpeg"
        className="visually-hidden"
        onChange={(e: ChangeEvent<HTMLInputElement>) => {
          const file = e.target.files?.[0];
          if (file) void addImage(file);
          e.target.value = "";
        }}
      />

      <Header
        darkMode={darkMode}
        toggleDarkMode={toggleDarkMode}
        sourceBytes={sourceBytes}
        viewMode={viewMode}
        fileName={fileName}
        documents={documents}
        activeDocId={activeDocId}
        onGoHome={() => setViewMode("home")}
        onOpenPdf={() => openInputRef.current?.click()}
        onSavePdf={() => void downloadPdf()}
        onRemoveDocument={() => {
          const currentDoc = documents.find((d) => d.id === activeDocId) ?? null;
          setTabToRemove(currentDoc);
        }}
        onSwitchTab={(doc) => void switchToTab(doc)}
        onCloseTab={(doc) => setTabToClose(doc)}
        onNewTab={() => openInputRef.current?.click()}
      />

      <main className="workspace">
        {viewMode === "home" || !sourceBytes ? (
          <WelcomeScreen
            sourceBytes={sourceBytes}
            onOpenPdf={() => openInputRef.current?.click()}
            onResumeEdit={() => setViewMode("editor")}
          />
        ) : (
          <div className="editor-layout">
            <SidebarThumbnails
              sidebarOpen={sidebarOpen}
              pages={pages}
              selectedPageId={selectedPageId}
              thumbnailDocument={thumbnailDocument}
              onSelectPage={navigateToPage}
              focusPage={focusPage}
              onToggleFocusPage={() => setFocusPage((prev) => !prev)}
            />

            <section className="document-area">
              <MainToolbar
                fileName={fileName}
                tool={tool}
                setTool={handleSelectTool}
                undoCount={historyLength}
                redoCount={redoHistoryLength}
                undoEdit={undoEdit}
                redoEdit={redoEdit}
                onAddPicture={() => {
                  setMovingTextId(null);
                  imageInputRef.current?.click();
                }}
                currentPageIndex={currentPageIndex}
                totalPages={pages.length}
                onPrevPage={() => navigateToPage(pages[currentPageIndex - 1]?.id ?? null)}
                onNextPage={() => navigateToPage(pages[currentPageIndex + 1]?.id ?? null)}
                zoom={zoom}
                setZoom={setZoom}
                setInspectorOpen={setInspectorOpen}
              />

              {(error || notice) && (
                <div className="alert-toast-container">
                  {error && (
                    <div className="alert alert-error">
                      <Info size={15} />
                      <span>{error}</span>
                      <button aria-label="Dismiss error" onClick={() => setError("")}>
                        <X size={15} />
                      </button>
                    </div>
                  )}
                  {notice && !error && (
                    <div className="alert alert-success">
                      <Check size={15} />
                      <span>{notice}</span>
                      <button aria-label="Dismiss message" onClick={() => setNotice("")}>
                        <X size={15} />
                      </button>
                    </div>
                  )}
                </div>
              )}

              {pages.length > 0 ? (
                <div className="page-stage">
                  <div ref={stageScrollRef} className="stage-scroll">
                    <div className="stage-content">
                      {(focusPage && currentPage ? [currentPage] : pages).map((page) => {
                        const pageIndex = pages.findIndex((p) => p.id === page.id);
                        return (
                          <section
                            key={page.id}
                            id={`page-${page.id}`}
                            className="continuous-page"
                            data-stage-page-id={page.id}
                          >
                            <div className="stage-page-caption">
                              <span>{getPageLabel(pageIndex >= 0 ? pageIndex : 0, pages.length)}</span>
                            </div>
                            <PageViewer
                              key={`${page.id}-${page.rotation}`}
                              document={thumbnailDocument}
                              page={page}
                              annotations={annotations[page.id] ?? EMPTY_ARRAY}
                              zoom={zoom}
                              tool={tool}
                              onPlaceAnnotation={addAnnotation}
                              onHighlightStart={startHighlight}
                              onHighlightDrag={dragHighlight}
                              onHighlightEnd={handleHighlightEnd}
                              onSelectAnnotation={handleSelectAnnotation}
                              movingTextId={page.id === selectedPageId ? movingTextId : null}
                              editingTextId={page.id === selectedPageId ? editingTextId : null}
                              onStartTextEditing={startTextEditing}
                              onTextChange={updateTextAnnotation}
                              onFinishTextEditing={finishTextEditing}
                              onAnnotationDragStart={startAnnotationDrag}
                              onAnnotationDrag={dragAnnotation}
                              onAnnotationDragEnd={finishAnnotationDrag}
                              onTextResizeStart={startTextResize}
                              onTextResize={resizeTextBox}
                              onTextResizeEnd={finishTextResize}
                              onHighlightResizeStart={startHighlightResize}
                              onHighlightResize={resizeHighlight}
                              onHighlightResizeEnd={finishHighlightResize}
                              onPenCommit={addPenAnnotation}
                              selectedAnnotationId={page.id === selectedPageId ? selectedAnnotationId : null}
                              onRenderError={handleRenderError}
                              penThickness={penSettings.thickness}
                              penColor={penSettings.color}
                            />
                          </section>
                        );
                      })}
                    </div>
                  </div>
                  <div className="stage-bottom">
                    <span>{fileName}</span>
                  </div>
                </div>
              ) : (
                <div className="empty-pages">
                  <FileText size={28} />
                  <p>No page selected</p>
                </div>
              )}
            </section>

            <InspectorPanel
              inspectorOpen={inspectorOpen}
              setInspectorOpen={setInspectorOpen}
              rightPanel={rightPanel}
              setRightPanel={setRightPanel}
              tool={tool}
              textSettings={textSettings}
              setTextSettings={setTextSettings}
              highlightSettings={highlightSettings}
              setHighlightSettings={setHighlightSettings}
              penSettings={penSettings}
              setPenSettings={setPenSettings}
              watermarkSettings={watermarkSettings}
              setWatermarkSettings={setWatermarkSettings}
              onApplyWatermark={handleApplyWatermarkFromInspector}
              onDownloadWatermarkedPdf={handleDownloadWatermarkedPdfFromInspector}
              isApplyingWatermark={isApplyingWatermark}
              selectedAnnotation={selectedAnnotation}
              annotationFont={annotationFont}
              currentPage={currentPage}
              currentPageIndex={currentPageIndex}
              pages={pages}
              updateAnnotation={updateAnnotation}
              deleteSelectedAnnotation={deleteSelectedAnnotation}
              resetImageCrop={resetImageCrop}
              movePage={movePage}
              rotatePage={rotatePage}
              duplicatePage={duplicatePage}
              deletePage={deletePage}
              onDownloadPage={() => void downloadPdf(true)}
              onMergePdfs={() => mergeInputRef.current?.click()}
              onWatermark={() => setActiveToolModal("watermark")}
              onPageNumbers={() => setActiveToolModal("pageNumbers")}
              onSplitPdf={() => setActiveToolModal("split")}
              onPdfToImages={() => setActiveToolModal("pdfToImages")}
              onImagesToPdf={() => setActiveToolModal("imagesToPdf")}
              onSignPdf={() => setActiveToolModal("sign")}
              onCropPdf={() => setActiveToolModal("crop")}
              onComparePdf={() => setActiveToolModal("compare")}
              onCompressPdf={() => setActiveToolModal("compress")}
              onPdfToMarkdown={() => setActiveToolModal("pdfToMarkdown")}
              onDocumentIntelligence={() => setActiveToolModal("docIntelligence")}
              onScanToPdf={() => setActiveToolModal("scanToPdf")}
            />
          </div>
        )}
      </main>

      {tabToClose && (
        <CloseTabModal
          tab={tabToClose}
          onCancel={() => setTabToClose(null)}
          onSave={async () => {
            const saved = await saveDocumentTab(tabToClose, true);
            if (saved) setTabToClose(null);
          }}
          onRemove={() => {
            const doc = tabToClose;
            setTabToClose(null);
            setTabToRemove(doc);
          }}
        />
      )}

      {tabToRemove && (
        <RemoveTabConfirmModal
          tab={tabToRemove}
          onCancel={() => setTabToRemove(null)}
          onConfirmRemove={async () => {
            const id = tabToRemove.id;
            setTabToRemove(null);
            await closeAndRemoveTab(id);
            setNotice("Document removed.");
          }}
        />
      )}

      {showLimitModal && (
        <DocumentLimitModal
          documents={documents}
          pendingFile={pendingFile}
          onClose={() => {
            setShowLimitModal(false);
            setPendingFile(null);
          }}
          onSaveAndReplace={saveAndReplaceWithPending}
          onRemoveAndReplace={removeAndReplaceWithPending}
        />
      )}

      {activeToolModal === "watermark" && sourceBytes && (
        <WatermarkModal
          sourceBytes={sourceBytes}
          fileName={fileName}
          totalPages={pages.length}
          onClose={() => setActiveToolModal(null)}
          onApplyToDocument={(bytes) => void handleApplyUpdatedPdf(bytes, "Watermark")}
        />
      )}

      {activeToolModal === "pageNumbers" && sourceBytes && (
        <PageNumbersModal
          sourceBytes={sourceBytes}
          fileName={fileName}
          totalPages={pages.length}
          onClose={() => setActiveToolModal(null)}
          onApplyToDocument={(bytes) => void handleApplyUpdatedPdf(bytes, "Page numbers")}
        />
      )}

      {activeToolModal === "split" && sourceBytes && (
        <SplitPdfModal
          sourceBytes={sourceBytes}
          fileName={fileName}
          totalPages={pages.length}
          onClose={() => setActiveToolModal(null)}
        />
      )}

      {activeToolModal === "pdfToImages" && sourceBytes && (
        <PdfToImagesModal
          sourceBytes={sourceBytes}
          fileName={fileName}
          totalPages={pages.length}
          onClose={() => setActiveToolModal(null)}
        />
      )}

      {activeToolModal === "imagesToPdf" && (
        <ImagesToPdfModal
          onClose={() => setActiveToolModal(null)}
          onOpenGeneratedPdf={openFile}
        />
      )}

      {activeToolModal === "sign" && currentPage && (
        <SignPdfModal
          onClose={() => setActiveToolModal(null)}
          onPlaceSignature={handlePlaceSignature}
        />
      )}

      {activeToolModal === "crop" && sourceBytes && (
        <CropPdfModal
          sourceBytes={sourceBytes}
          fileName={fileName}
          totalPages={pages.length}
          onClose={() => setActiveToolModal(null)}
          onApplyToDocument={(bytes) => void handleApplyUpdatedPdf(bytes, "Crop")}
        />
      )}

      {activeToolModal === "compress" && sourceBytes && (
        <CompressPdfModal
          sourceBytes={sourceBytes}
          fileName={fileName}
          onClose={() => setActiveToolModal(null)}
          onApplyToDocument={(bytes) => void handleApplyUpdatedPdf(bytes, "Compress")}
        />
      )}

      {activeToolModal === "pdfToMarkdown" && sourceBytes && (
        <PdfToMarkdownModal
          sourceBytes={sourceBytes}
          fileName={fileName}
          onClose={() => setActiveToolModal(null)}
        />
      )}

      {activeToolModal === "docIntelligence" && sourceBytes && (
        <DocumentIntelligenceModal
          sourceBytes={sourceBytes}
          fileName={fileName}
          onClose={() => setActiveToolModal(null)}
        />
      )}

      {activeToolModal === "scanToPdf" && (
        <ScanToPdfModal
          onClose={() => setActiveToolModal(null)}
          onOpenGeneratedPdf={openFile}
        />
      )}

      {activeToolModal === "compare" && sourceBytes && (
        <ComparePdfModal
          docABytes={sourceBytes}
          docAName={fileName}
          onClose={() => setActiveToolModal(null)}
        />
      )}
    </div>
  );
}

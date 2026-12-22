import {
  AlertCircle,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Bold,
  BringToFront,
  Check,
  ChevronDown,
  Crop,
  ChevronLeft,
  ChevronRight,
  CircleHelp,
  CloudOff,
  Copy,
  Download,
  FileEdit,
  FilePlus2,
  Files,
  FileText,
  Highlighter,
  ImagePlus,
  Info,
  Italic,
  Lock,
  LockOpen,
  LoaderCircle,
  Moon,
  MousePointer2,
  MoveUpRight,
  PanelRight,
  PenLine,
  Plus,
  Redo2,
  RotateCw,
  SendToBack,
  ShieldCheck,
  Sun,
  Trash2,
  Type,
  Undo2,
  Upload,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import {
  memo,
  type ChangeEvent,
  type DragEvent,
  type PointerEvent,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import * as pdfjs from "pdfjs-dist";
import {
  clearMultiDraft,
  loadMultiDraft,
  saveMultiDraft,
  type DocumentTab,
} from "./lib/draft-storage";
import { createPageItems, exportPdf, fileStem, mergePdfs, validatePdfFile } from "./lib/pdf";
import {
  moveAnnotation,
  isAnnotationDrag,
  constrainTextDragDelta,
  NO_CROP,
  resizeHighlightAnnotation,
  resizeImageAnnotation,
  resizeTextAnnotation,
  simplifyPoints,
  type HighlightResizeHandle,
} from "./lib/annotations";
import { findMostVisiblePage } from "./lib/page-visibility";
import type {
  Annotation,
  AnnotationMap,
  FontName,
  HighlightAnnotation,
  ImageAnnotation,
  ImageCrop,
  PageItem,
  PenAnnotation,
  TextAnnotation,
  ToolMode,
} from "./types";

type RenderedSize = { width: number; height: number };
type ResizeBounds = { width: number; height: number };
type Point = { x: number; y: number };
type HighlightHandle = HighlightResizeHandle;

// Position the uncropped picture inside its visible frame so only the un-cropped part shows.
function cropImageStyle(crop: ImageCrop = NO_CROP) {
  const visibleWidth = 1 - crop.left - crop.right;
  const visibleHeight = 1 - crop.top - crop.bottom;
  return {
    left: `${-(crop.left / visibleWidth) * 100}%`,
    top: `${-(crop.top / visibleHeight) * 100}%`,
    width: `${100 / visibleWidth}%`,
    height: `${100 / visibleHeight}%`,
  };
}

// Direct DOM update used while dragging so the app does not re-render on every pointer move.
function applyFrameGeometry(element: HTMLElement, annotation: HighlightAnnotation | ImageAnnotation) {
  element.style.left = `${annotation.x * 100}%`;
  element.style.top = `${annotation.y * 100}%`;
  element.style.width = `${annotation.width * 100}%`;
  element.style.height = `${annotation.height * 100}%`;
  if (annotation.type !== "image") return;
  const picture = element.querySelector("img");
  if (!picture) return;
  const style = cropImageStyle(annotation.crop);
  picture.style.left = style.left;
  picture.style.top = style.top;
  picture.style.width = style.width;
  picture.style.height = style.height;
}
type EditSnapshot = {
  pages: PageItem[];
  annotations: AnnotationMap;
  selectedPageId: string | null;
  selectedAnnotationId: string | null;
};

const EMPTY_ANNOTATIONS: AnnotationMap = {};
const EMPTY_ARRAY: Annotation[] = [];
const FONT_SIZE_MIN = 8;
const FONT_SIZE_MAX = 48;
const STANDARD_COLORS = ["#c00000", "#ff0000", "#ffc000", "#ffff00", "#92d050", "#00b050", "#00b0f0", "#0070c0", "#002060", "#7030a0"];
const QUICK_COLORS = ["#000000", ...STANDARD_COLORS];
const THEME_BASE_COLORS = ["#ffffff", "#000000", "#e7e6e6", "#44546a", "#4472c4", "#ed7d31", "#a5a5a5", "#ffc000", "#5b9bd5", "#70ad47"];

function mixHex(hex: string, target: number, amount: number): string {
  const channels = [1, 3, 5].map((index) => parseInt(hex.slice(index, index + 2), 16));
  return `#${channels.map((channel) => Math.round(channel + (target - channel) * amount).toString(16).padStart(2, "0")).join("")}`;
}

// Row 0 is the base color; rows 1-5 are lighter-to-darker shades of each column.
const THEME_PALETTE: string[][] = [
  THEME_BASE_COLORS,
  ...[0, 1, 2, 3, 4].map((row) => THEME_BASE_COLORS.map((color) => {
    if (color === "#ffffff") return mixHex(color, 0, [0.05, 0.15, 0.25, 0.35, 0.5][row]);
    if (color === "#000000") return mixHex(color, 255, [0.5, 0.35, 0.25, 0.15, 0.05][row]);
    return row < 3 ? mixHex(color, 255, [0.8, 0.6, 0.4][row]) : mixHex(color, 0, [0.25, 0.5][row - 3]);
  })),
];

function hexToRgba(hex: string, alpha: number): string {
  const value = hex.replace("#", "");
  const full = value.length === 3 ? value.split("").map((c) => c + c).join("") : value;
  const r = parseInt(full.slice(0, 2), 16);
  const g = parseInt(full.slice(2, 4), 16);
  const b = parseInt(full.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function nextRotation(rotation: number): number {
  return (rotation + 90) % 360;
}

function getPageLabel(index: number, total: number): string {
  return `Page ${index + 1} of ${total}`;
}

function cloneSnapshot(snapshot: EditSnapshot): EditSnapshot {
  return {
    pages: [...snapshot.pages],
    annotations: { ...snapshot.annotations },
    selectedPageId: snapshot.selectedPageId,
    selectedAnnotationId: snapshot.selectedAnnotationId,
  };
}

async function savePdfFile(bytes: Uint8Array, defaultName: string): Promise<boolean> {
  if (typeof window !== "undefined" && "showSaveFilePicker" in window) {
    try {
      const handle = await (window as unknown as {
        showSaveFilePicker: (options: {
          suggestedName: string;
          types: Array<{ description: string; accept: Record<string, string[]> }>;
        }) => Promise<FileSystemFileHandle>;
      }).showSaveFilePicker({
        suggestedName: defaultName,
        types: [
          {
            description: "PDF Document",
            accept: { "application/pdf": [".pdf"] },
          },
        ],
      });
      const writable = await handle.createWritable();
      await writable.write(bytes as BlobPart);
      await writable.close();
      return true;
    } catch (err) {
      if (err instanceof Error && err.name === "AbortError") {
        return false;
      }
    }
  }

  const blob = new Blob([bytes as BlobPart], { type: "application/pdf" });
  const url = URL.createObjectURL(blob);
  const link = window.document.createElement("a");
  link.href = url;
  link.download = defaultName;
  link.click();
  URL.revokeObjectURL(url);
  return true;
}

const Viewer = memo(function Viewer({
  document,
  page,
  annotations,
  zoom,
  tool,
  onPlaceAnnotation,
  onHighlightStart,
  onHighlightDrag,
  onHighlightEnd,
  onSelectAnnotation,
  editingTextId,
  onStartTextEditing,
  onTextChange,
  onFinishTextEditing,
  onAnnotationDragStart,
  onAnnotationDrag,
  onAnnotationDragEnd,
  movingTextId,
  onHighlightResizeStart,
  onHighlightResize,
  onHighlightResizeEnd,
  onTextResizeStart,
  onTextResize,
  onTextResizeEnd,
  onPenCommit,
  selectedAnnotationId,
  onRenderError,
}: {
  document: pdfjs.PDFDocumentProxy | null;
  page: PageItem;
  annotations: Annotation[];
  zoom: number;
  tool: ToolMode;
  onPlaceAnnotation: (pageId: string, point: Point) => void;
  onHighlightStart: (pageId: string, point: Point) => string;
  onHighlightDrag: (pageId: string, id: string, start: Point, end: Point) => void;
  onHighlightEnd: () => void;
  onSelectAnnotation: (pageId: string, id: string) => void;
  editingTextId: string | null;
  onStartTextEditing: (pageId: string, id: string) => void;
  onTextChange: (pageId: string, id: string, text: string) => void;
  onFinishTextEditing: (id: string) => void;
  onAnnotationDragStart: (pageId: string, id: string, point: Point) => void;
  onAnnotationDrag: (pageId: string, id: string, point: Point, shiftKey: boolean) => void;
  onAnnotationDragEnd: (id: string) => void;
  movingTextId: string | null;
  onHighlightResizeStart: (pageId: string, id: string, point: Point, handle: HighlightHandle) => void;
  onHighlightResize: (id: string, point: Point) => void;
  onHighlightResizeEnd: (id: string) => void;
  onTextResizeStart: (pageId: string, id: string, point: Point, handle: HighlightHandle, bounds: ResizeBounds) => void;
  onTextResize: (id: string, point: Point) => void;
  onTextResizeEnd: (id: string) => void;
  onPenCommit: (pageId: string, points: Point[]) => void;
  selectedAnnotationId: string | null;
  onRenderError: (message: string) => void;
}) {
  const shellRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const textLayerRef = useRef<HTMLDivElement>(null);
  const textEditorRef = useRef<HTMLTextAreaElement>(null);
  const [size, setSize] = useState<RenderedSize | null>(null);
  const [rendering, setRendering] = useState(false);
  const [inRange, setInRange] = useState(false);
  const [penPreview, setPenPreview] = useState<Point[] | null>(null);
  const [renderedZoom, setRenderedZoom] = useState(zoom);
  const highlightDrag = useRef<{ id: string; start: Point } | null>(null);
  const annotationDrag = useRef<{
    id: string;
    start: Point;
    moved: boolean;
    rect: DOMRect;
    frame: number | null;
    pending: { point: Point; shiftKey: boolean } | null;
  } | null>(null);
  const suppressTextClickRef = useRef<{ id: string; timer: number } | null>(null);

  // Debounce canvas re-rendering during rapid zoom gestures (e.g. Ctrl+scroll)
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setRenderedZoom(zoom);
    }, 150);
    return () => window.clearTimeout(timer);
  }, [zoom]);

  useEffect(() => {
    const shell = shellRef.current;
    if (!shell) return;
    if (typeof IntersectionObserver === "undefined") {
      setInRange(true);
      return;
    }

    const observer = new IntersectionObserver(([entry]) => {
      setInRange(entry.isIntersecting);
    }, { root: shell.closest(".stage-scroll"), rootMargin: "600px 0px" });
    observer.observe(shell);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!editingTextId || !textEditorRef.current) return;
    textEditorRef.current.focus();
    const length = textEditorRef.current.value.length;
    textEditorRef.current.setSelectionRange(length, length);
  }, [editingTextId]);

  // Keep displayed canvas style and layout size instantly updated on zoom
  useEffect(() => {
    if (!document) return;
    let active = true;
    document.getPage(page.sourceIndex + 1).then((pdfPage) => {
      if (!active) return;
      const rotation = ((pdfPage.rotate + page.rotation) % 360 + 360) % 360;
      const displayViewport = pdfPage.getViewport({ scale: zoom, rotation });
      setSize({ width: displayViewport.width, height: displayViewport.height });
      if (canvasRef.current) {
        canvasRef.current.style.width = `${displayViewport.width}px`;
        canvasRef.current.style.height = `${displayViewport.height}px`;
      }
      if (textLayerRef.current) {
        textLayerRef.current.style.width = `${displayViewport.width}px`;
        textLayerRef.current.style.height = `${displayViewport.height}px`;
        textLayerRef.current.style.setProperty("--scale-factor", `${displayViewport.scale}`);
      }
    });
    return () => {
      active = false;
    };
  }, [document, page.sourceIndex, page.rotation, zoom]);

  // Rasterize canvas and text layer only when page is in range and zoom gesture settles
  useEffect(() => {
    const canvas = canvasRef.current;
    const textLayerDiv = textLayerRef.current;
    if (!document || !canvas) return;
    let active = true;
    let renderTask: pdfjs.RenderTask | null = null;
    let textLayerInstance: pdfjs.TextLayer | null = null;

    if (inRange) {
      setRendering(true);
    } else {
      canvas.width = 0;
      canvas.height = 0;
      if (textLayerDiv) textLayerDiv.replaceChildren();
      setRendering(false);
      return;
    }

    document
      .getPage(page.sourceIndex + 1)
      .then(async (pdfPage) => {
        if (!active) return;
        const rotation = ((pdfPage.rotate + page.rotation) % 360 + 360) % 360;
        const viewport = pdfPage.getViewport({ scale: renderedZoom, rotation });
        const context = canvas.getContext("2d");
        if (!context) throw new Error("This browser could not create a PDF canvas.");
        const outputScale = Math.min(window.devicePixelRatio || 1, 2);
        canvas.width = Math.ceil(viewport.width * outputScale);
        canvas.height = Math.ceil(viewport.height * outputScale);

        renderTask = pdfPage.render({
          canvasContext: context,
          viewport,
          background: "rgba(0, 0, 0, 0)",
          transform: outputScale === 1 ? undefined : [outputScale, 0, 0, outputScale, 0, 0],
        });

        if (textLayerDiv) {
          textLayerDiv.replaceChildren();
          textLayerDiv.style.setProperty("--scale-factor", `${renderedZoom}`);
          try {
            const textContent = await pdfPage.getTextContent();
            if (!active) return;
            textLayerInstance = new pdfjs.TextLayer({
              textContentSource: textContent,
              container: textLayerDiv,
              viewport,
            });
            await textLayerInstance.render();
            if (!active) return;
            const endOfContent = window.document.createElement("div");
            endOfContent.className = "endOfContent";
            textLayerDiv.append(endOfContent);
          } catch (textErr) {
            if (!(textErr instanceof Error && (textErr.name === "AbortException" || textErr.name === "RenderingCancelledException"))) {
              console.warn("Text layer rendering skipped for page:", textErr);
            }
          }
        }

        await renderTask.promise;
      })
      .then(() => {
        if (active) setRendering(false);
      })
      .catch((cause: unknown) => {
        if (active && !(cause instanceof Error && (cause.name === "RenderingCancelledException" || cause.name === "AbortException"))) {
          onRenderError(cause instanceof Error ? cause.message : "The PDF page could not be rendered.");
        }
      });

    return () => {
      active = false;
      renderTask?.cancel();
      try {
        textLayerInstance?.cancel();
      } catch {
        // ignore cancellation
      }
    };
  }, [document, page.sourceIndex, page.rotation, renderedZoom, inRange, onRenderError]);

  const getPoint = (event: PointerEvent<HTMLDivElement>): Point => {
    const rect = event.currentTarget.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width)),
      y: Math.max(0, Math.min(1, (event.clientY - rect.top) / rect.height)),
    };
  };

  const handlePointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (tool === "highlight") {
      event.currentTarget.setPointerCapture(event.pointerId);
      const point = getPoint(event);
      const start = { x: Math.min(point.x, 0.98), y: Math.min(point.y, 0.965) };
      highlightDrag.current = { id: onHighlightStart(page.id, start), start };
      return;
    }
    if (tool !== "draw") return;
    event.currentTarget.setPointerCapture(event.pointerId);
    setPenPreview([getPoint(event)]);
  };

  const handlePointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (highlightDrag.current) {
      onHighlightDrag(page.id, highlightDrag.current.id, highlightDrag.current.start, getPoint(event));
      return;
    }
    if (annotationDrag.current) {
      const drag = annotationDrag.current;
      // Use the rect cached when the drag began; reading it on every move forces a layout.
      const { rect } = drag;
      const current = {
        x: Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width)),
        y: Math.max(0, Math.min(1, (event.clientY - rect.top) / rect.height)),
      };
      const dx = (current.x - drag.start.x) * rect.width;
      const dy = (current.y - drag.start.y) * rect.height;
      if (!drag.moved && isAnnotationDrag(dx, dy)) drag.moved = true;
      // Pointer events can fire faster than the screen refreshes; apply at most one move per frame.
      drag.pending = { point: current, shiftKey: event.shiftKey };
      if (drag.frame === null) {
        drag.frame = requestAnimationFrame(() => {
          drag.frame = null;
          const pending = drag.pending;
          drag.pending = null;
          if (pending && annotationDrag.current === drag) onAnnotationDrag(page.id, drag.id, pending.point, pending.shiftKey);
        });
      }
      return;
    }
    if (!penPreview) return;
    const point = getPoint(event);
    setPenPreview((current) => (current ? [...current, point] : null));
  };

  const handlePointerUp = () => {
    if (highlightDrag.current) {
      highlightDrag.current = null;
      onHighlightEnd();
      return;
    }
    if (annotationDrag.current) {
      const drag = annotationDrag.current;
      if (drag.frame !== null) {
        cancelAnimationFrame(drag.frame);
        drag.frame = null;
      }
      if (drag.pending) {
        onAnnotationDrag(page.id, drag.id, drag.pending.point, drag.pending.shiftKey);
        drag.pending = null;
      }
      onAnnotationDragEnd(drag.id);
    }
    if (annotationDrag.current?.moved) {
      const id = annotationDrag.current.id;
      if (suppressTextClickRef.current) window.clearTimeout(suppressTextClickRef.current.timer);
      const timer = window.setTimeout(() => {
        if (suppressTextClickRef.current?.id === id) suppressTextClickRef.current = null;
      }, 200);
      suppressTextClickRef.current = { id, timer };
    }
    annotationDrag.current = null;
    if (penPreview && penPreview.length > 1) onPenCommit(page.id, penPreview);
    setPenPreview(null);
  };

  const penAnnotations = annotations.filter((annotation) => annotation.type === "pen");
  const isBackImage = (annotation: Annotation) => annotation.type === "image" && annotation.layer === "back";
  const backImages = annotations.filter(isBackImage) as ImageAnnotation[];
  // Back-layer image frames go first so they never block other annotations from being picked.
  const orderedAnnotations = [...backImages, ...annotations.filter((annotation) => !isBackImage(annotation))];
  const overlayStyle = size ? { width: size.width, height: size.height } : undefined;
  const beginAnnotationDrag = (id: string, event: {
    pointerId: number;
    clientX: number;
    clientY: number;
    currentTarget: Element;
  }) => {
    if (suppressTextClickRef.current) {
      window.clearTimeout(suppressTextClickRef.current.timer);
      suppressTextClickRef.current = null;
    }
    if (tool !== "select") return;
    const layer = event.currentTarget.closest(".annotation-layer") as HTMLDivElement | null;
    if (!layer) return;
    // A fixed frame can still be selected, but never moved.
    if (annotations.find((item) => item.id === id)?.locked) {
      onSelectAnnotation(page.id, id);
      return;
    }
    layer.setPointerCapture(event.pointerId);
    const rect = layer.getBoundingClientRect();
    const point = {
      x: Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width)),
      y: Math.max(0, Math.min(1, (event.clientY - rect.top) / rect.height)),
    };
    annotationDrag.current = { id, start: point, moved: false, rect, frame: null, pending: null };
    onSelectAnnotation(page.id, id);
    onAnnotationDragStart(page.id, id, point);
  };

  const shouldStartTextEditing = (id: string) => {
    if (suppressTextClickRef.current?.id !== id) return true;
    window.clearTimeout(suppressTextClickRef.current.timer);
    suppressTextClickRef.current = null;
    return false;
  };

  return (
    <div ref={shellRef} className="viewer-shell">
      {rendering && (
        <div className="rendering-indicator">
          <LoaderCircle size={16} className="spin" /> Rendering page…
        </div>
      )}
      <div className={`paper-shadow${backImages.length > 0 ? " has-back-image" : ""}`} style={overlayStyle}>
        {backImages.map((annotation) => (
          <div
            key={annotation.id}
            className="image-underlay"
            data-image-underlay-id={annotation.id}
            style={{
              left: `${annotation.x * 100}%`,
              top: `${annotation.y * 100}%`,
              width: `${annotation.width * 100}%`,
              height: `${annotation.height * 100}%`,
            }}
          >
            <img src={annotation.dataUrl} alt="" draggable={false} style={cropImageStyle(annotation.crop)} />
          </div>
        ))}
        <canvas ref={canvasRef} className="pdf-canvas" />
        <div
          ref={textLayerRef}
          className="textLayer"
          style={overlayStyle}
          onMouseDown={(e) => {
            e.currentTarget.classList.add("selecting");
          }}
        />
        {size && (
          <div
            className={`annotation-layer tool-${tool}${movingTextId ? " move-text" : ""}`}
            style={overlayStyle}
            onClick={(event) => {
              const textAnnotationElement = event.target instanceof Element
                ? event.target.closest<HTMLElement>("[data-text-annotation-id]")
                : null;
              if (textAnnotationElement) {
                const annotationId = textAnnotationElement.dataset.textAnnotationId;
                if (annotationId) {
                  onSelectAnnotation(page.id, annotationId);
                  const target = event.target instanceof Element ? event.target : null;
                  if (target?.closest(".annotation-resize-handle")) return;
                  if (tool === "text"
                    && target?.closest(".text-annotation-content")
                    && shouldStartTextEditing(annotationId)) {
                    onStartTextEditing(page.id, annotationId);
                  }
                }
                return;
              }
              if (tool !== "text") {
                if (editingTextId) onFinishTextEditing(editingTextId);
                return;
              }
              const rect = event.currentTarget.getBoundingClientRect();
              onPlaceAnnotation(page.id, {
                x: Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width)),
                y: Math.max(0, Math.min(1, (event.clientY - rect.top) / rect.height)),
              });
            }}
            onDoubleClick={(event) => {
              let target = event.target instanceof Element ? event.target : null;
              // In select mode the layer holds pointer capture, so the event target is the layer itself.
              // Hit-test by coordinates to find the text annotation under the cursor.
              if (target && !target.closest("[data-text-annotation-id]")) {
                target = window.document
                  .elementsFromPoint(event.clientX, event.clientY)
                  .find((element) => element.closest("[data-text-annotation-id]")) ?? target;
              }
              const textAnnotationElement = target?.closest<HTMLElement>("[data-text-annotation-id]");
              const textContent = target?.closest(".text-annotation-content") ?? textAnnotationElement?.querySelector(".text-annotation-content");
              const annotationId = textAnnotationElement?.dataset.textAnnotationId;
              if (!annotationId || !textContent
                || target?.closest(".annotation-resize-handle")
                || target?.closest(".inline-text-editor")) return;
              onSelectAnnotation(page.id, annotationId);
              if (tool === "select" && shouldStartTextEditing(annotationId)) {
                onStartTextEditing(page.id, annotationId);
              }
            }}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
          >
            {orderedAnnotations.map((annotation) => {
              if (annotation.type === "pen") return null;
              const isSelected = selectedAnnotationId === annotation.id;
              if (annotation.type === "text") {
                const fontFamily = {
                  Helvetica: "Arial, Helvetica, sans-serif",
                  TimesRoman: '"Times New Roman", Times, serif',
                  Courier: '"Courier New", Courier, monospace',
                }[annotation.font];
                return (
                  <div
                    key={annotation.id}
                    className={`text-annotation${isSelected ? " selected" : ""}${annotation.locked ? " locked" : ""}${movingTextId === annotation.id ? " move-active" : ""}`}
                    data-text-annotation-id={annotation.id}
                    style={{
                      left: `${annotation.x * 100}%`,
                      top: `${annotation.y * 100}%`,
                      fontSize: `${annotation.fontSize * zoom}px`,
                      color: annotation.color,
                      fontFamily,
                      fontWeight: annotation.bold ? 700 : 400,
                      fontStyle: annotation.italic ? "italic" : "normal",
                      maxWidth: annotation.boxWidth !== undefined ? "100%" : undefined,
                      ...(annotation.boxWidth !== undefined ? { width: `${annotation.boxWidth * 100}%` } : {}),
                      ...(annotation.boxHeight !== undefined ? { height: `${annotation.boxHeight * 100}%` } : {}),
                    }}
                    onClick={(event) => {
                      event.stopPropagation();
                      onSelectAnnotation(page.id, annotation.id);
                      const target = event.target instanceof Element ? event.target : null;
                      if (tool === "text"
                        && target?.closest(".text-annotation-content")
                        && !target.closest(".annotation-resize-handle")
                        && shouldStartTextEditing(annotation.id)) {
                        onStartTextEditing(page.id, annotation.id);
                      }
                    }}
                    onDoubleClick={(event) => {
                      event.stopPropagation();
                      const target = event.target instanceof Element ? event.target : null;
                      if (target?.closest(".annotation-resize-handle") || target?.closest(".inline-text-editor")) return;
                      onSelectAnnotation(page.id, annotation.id);
                      if (tool === "select"
                        && target?.closest(".text-annotation-content")
                        && !target.closest(".annotation-resize-handle")
                        && !target.closest(".inline-text-editor")
                        && shouldStartTextEditing(annotation.id)) {
                        onStartTextEditing(page.id, annotation.id);
                      }
                    }}
                    onPointerDown={(event) => {
                      event.stopPropagation();
                      beginAnnotationDrag(annotation.id, event);
                    }}
                  >
                    {editingTextId === annotation.id ? (
                      <textarea
                        ref={textEditorRef}
                        className="inline-text-editor"
                        aria-label="Edit text annotation"
                        value={annotation.text}
                        rows={Math.min(20, Math.max(1, annotation.text.split("\n").length))}
                        cols={Math.min(48, Math.max(4, ...annotation.text.split("\n").map((line) => line.length)))}
                        style={{
                          width: annotation.boxWidth !== undefined ? "100%" : undefined,
                          height: annotation.boxHeight !== undefined ? "100%" : undefined,
                        }}
                        onChange={(event) => onTextChange(page.id, annotation.id, event.target.value)}
                        onClick={(event) => event.stopPropagation()}
                        onBlur={() => onFinishTextEditing(annotation.id)}
                        onKeyDown={(event) => {
                          if (event.key === "Escape") {
                            event.preventDefault();
                            onFinishTextEditing(annotation.id);
                            event.currentTarget.blur();
                          }
                        }}
                        onPointerDown={(event) => event.stopPropagation()}
                      />
                    ) : (
                      <span
                        className="text-annotation-content"
                      >
                        {annotation.text || "Text"}
                      </span>
                    )}
                    {isSelected && tool === "select" && !annotation.locked && (
                      <>
                        {(["left", "right", "top", "bottom", "top-left", "top-right", "bottom-left", "bottom-right"] as const).map((position) => (
                          <ResizeHandle
                            key={position}
                            shape="text"
                            position={position}
                            width={annotation.boxWidth}
                            height={annotation.boxHeight}
                            onResizeStart={(point, bounds) => onTextResizeStart(page.id, annotation.id, point, position, bounds)}
                            onResize={(point) => onTextResize(annotation.id, point)}
                            onResizeEnd={() => onTextResizeEnd(annotation.id)}
                          />
                        ))}
                      </>
                    )}
                  </div>
                );
              }
              if (annotation.type === "image") {
                return (
                  <div
                    key={annotation.id}
                    className={`image-annotation${isSelected ? " selected" : ""}${annotation.locked ? " locked" : ""}`}
                    data-highlight-annotation-id={annotation.id}
                    style={{
                      left: `${annotation.x * 100}%`,
                      top: `${annotation.y * 100}%`,
                      width: `${annotation.width * 100}%`,
                      height: `${annotation.height * 100}%`,
                      pointerEvents: tool === "select" ? undefined : "none",
                    }}
                    onClick={(event) => {
                      event.stopPropagation();
                      onSelectAnnotation(page.id, annotation.id);
                    }}
                    onPointerDown={(event) => {
                      event.stopPropagation();
                      beginAnnotationDrag(annotation.id, event);
                    }}
                  >
                    {annotation.layer === "front" && (
                      <span className="image-clip">
                        <img src={annotation.dataUrl} alt="" draggable={false} style={cropImageStyle(annotation.crop)} />
                      </span>
                    )}
                    {isSelected && !annotation.locked && (
                      <>
                        {(["left", "right", "top", "bottom", "top-left", "top-right", "bottom-left", "bottom-right"] as const).map((position) => (
                          <ResizeHandle
                            key={position}
                            shape="image"
                            position={position}
                            width={annotation.width}
                            height={annotation.height}
                            onResizeStart={(point) => onHighlightResizeStart(page.id, annotation.id, point, position)}
                            onResize={(point) => onHighlightResize(annotation.id, point)}
                            onResizeEnd={() => onHighlightResizeEnd(annotation.id)}
                          />
                        ))}
                      </>
                    )}
                  </div>
                );
              }
              return (
                <div
                  key={annotation.id}
                  className={`highlight-annotation${isSelected ? " selected" : ""}${annotation.locked ? " locked" : ""}`}
                  data-highlight-annotation-id={annotation.id}
                  style={{
                    left: `${annotation.x * 100}%`,
                    top: `${annotation.y * 100}%`,
                    width: `${annotation.width * 100}%`,
                    height: `${annotation.height * 100}%`,
                    backgroundColor: hexToRgba(annotation.color, annotation.opacity ?? 0.35),
                  }}
                  onClick={(event) => {
                    event.stopPropagation();
                    onSelectAnnotation(page.id, annotation.id);
                  }}
                  onPointerDown={(event) => {
                    event.stopPropagation();
                    beginAnnotationDrag(annotation.id, event);
                  }}
                >
                  {isSelected && !annotation.locked && (
                    <>
                      {(["left", "right", "top", "bottom", "top-left", "top-right", "bottom-left", "bottom-right"] as const).map((position) => (
                        <ResizeHandle
                          key={position}
                          shape="highlight"
                          position={position}
                          width={annotation.width}
                          height={annotation.height}
                          onResizeStart={(point) => onHighlightResizeStart(page.id, annotation.id, point, position)}
                          onResize={(point) => onHighlightResize(annotation.id, point)}
                          onResizeEnd={() => onHighlightResizeEnd(annotation.id)}
                        />
                      ))}
                    </>
                  )}
                </div>
              );
            })}
            <svg className="pen-layer" viewBox="0 0 1000 1000" preserveAspectRatio="none">
              {penAnnotations.map((annotation) => {
                const points = annotation.points.map((point) => `${point.x * 1000},${point.y * 1000}`).join(" ");
                const strokeWidth = size ? (annotation.thickness / size.width) * 1000 : 3;
                return (
                  <g key={annotation.id}>
                    <polyline
                      points={points}
                      fill="none"
                      stroke={annotation.color}
                      strokeWidth={strokeWidth}
                      strokeOpacity={annotation.opacity ?? 0.88}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      pointerEvents="none"
                    />
                    <polyline
                      points={points}
                      fill="none"
                      stroke="transparent"
                      strokeWidth={size ? (Math.max(12, annotation.thickness) / size.width) * 1000 : 12}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      pointerEvents={tool === "select" ? "stroke" : "none"}
                      onPointerDown={(event) => {
                        event.stopPropagation();
                        beginAnnotationDrag(annotation.id, event);
                      }}
                    />
                  </g>
                );
              })}
              {penPreview && (
                <polyline
                  points={penPreview.map((point) => `${point.x * 1000},${point.y * 1000}`).join(" ")}
                  fill="none"
                  stroke="#315ee8"
                  strokeWidth={size ? (2.4 / size.width) * 1000 : 3}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              )}
            </svg>
          </div>
        )}
      </div>
    </div>
  );
});

function FixFrameButton({
  annotation,
  onToggle,
}: {
  annotation: { locked?: boolean };
  onToggle: (locked: boolean) => void;
}) {
  const locked = Boolean(annotation.locked);
  return (
    <button
      type="button"
      className={`fix-frame-button${locked ? " active" : ""}`}
      aria-pressed={locked}
      title={locked ? "Unlock the frame so it can be moved and resized" : "Lock the frame so it cannot be moved or resized"}
      onClick={() => onToggle(!locked)}
    >
      {locked ? <Lock size={15} /> : <LockOpen size={15} />} {locked ? "Frame fixed - click to unlock" : "Fix frame"}
    </button>
  );
}

function ResizeHandle({
  shape,
  position,
  width,
  height,
  onResizeStart,
  onResize,
  onResizeEnd,
}: {
  shape: "highlight" | "text" | "image";
  position: HighlightHandle;
  width?: number;
  height?: number;
  onResizeStart: (point: Point, bounds: ResizeBounds) => void;
  onResize: (point: Point) => void;
  onResizeEnd?: () => void;
}) {
  const activePointerId = useRef<number | null>(null);
  const layerRectRef = useRef<DOMRect | null>(null);
  const pendingPointRef = useRef<Point | null>(null);
  const frameRef = useRef<number | null>(null);
  const onResizeRef = useRef(onResize);
  onResizeRef.current = onResize;
  const onResizeEndRef = useRef(onResizeEnd);
  onResizeEndRef.current = onResizeEnd;

  const flushResize = () => {
    if (frameRef.current !== null) {
      cancelAnimationFrame(frameRef.current);
      frameRef.current = null;
    }
    const point = pendingPointRef.current;
    pendingPointRef.current = null;
    if (point) onResizeRef.current(point);
  };

  useEffect(() => () => {
    if (frameRef.current !== null) cancelAnimationFrame(frameRef.current);
  }, []);

  const finishResize = (event: PointerEvent<HTMLSpanElement>) => {
    if (activePointerId.current !== event.pointerId) return;
    flushResize();
    activePointerId.current = null;
    onResizeEndRef.current?.();
    layerRectRef.current = null;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  };

  return (
    <span
      className={`annotation-resize-handle ${shape}-resize-handle handle-${position}`}
      role="slider"
      tabIndex={0}
      aria-label={`${shape === "image" && !position.includes("-") ? "Crop" : "Resize"} ${shape} ${position}`}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round((position.includes("left") || position.includes("right") ? width ?? 0 : height ?? 0) * 100)}
      onClick={(event) => {
        event.preventDefault();
        event.stopPropagation();
      }}
      onPointerDown={(event) => {
        event.stopPropagation();
        event.preventDefault();
        const layer = event.currentTarget.closest(".annotation-layer");
        const shapeRect = event.currentTarget.parentElement?.getBoundingClientRect();
        if (!layer || !shapeRect) return;
        const rect = layer.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0) return;
        layerRectRef.current = rect;
        activePointerId.current = event.pointerId;
        event.currentTarget.setPointerCapture(event.pointerId);
        onResizeStart({
          x: Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width)),
          y: Math.max(0, Math.min(1, (event.clientY - rect.top) / rect.height)),
        }, { width: shapeRect.width / rect.width, height: shapeRect.height / rect.height });
      }}
      onPointerMove={(event) => {
        if (activePointerId.current !== event.pointerId) return;
        const rect = layerRectRef.current;
        if (!rect) return;
        pendingPointRef.current = {
          x: Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width)),
          y: Math.max(0, Math.min(1, (event.clientY - rect.top) / rect.height)),
        };
        if (frameRef.current !== null) return;
        frameRef.current = requestAnimationFrame(() => {
          frameRef.current = null;
          const point = pendingPointRef.current;
          pendingPointRef.current = null;
          if (point) onResizeRef.current(point);
        });
      }}
      onPointerUp={finishResize}
      onPointerCancel={finishResize}
      onLostPointerCapture={finishResize}
    />
  );
}

function PageThumbnail({
  page,
  document,
  isActive,
  index,
  total,
  onClick,
}: {
  page: PageItem;
  document: pdfjs.PDFDocumentProxy | null;
  isActive: boolean;
  index: number;
  total: number;
  onClick: () => void;
}) {
  const thumbnailCanvas = useRef<HTMLCanvasElement>(null);
  const [thumbnailError, setThumbnailError] = useState(false);

  useEffect(() => {
    const canvas = thumbnailCanvas.current;
    if (!document || !canvas) return;
    let active = true;
    let renderTask: pdfjs.RenderTask | null = null;
    const render = async () => {
      try {
        const pdfPage = await document.getPage(page.sourceIndex + 1);
        if (!active) return;
        const rotation = ((pdfPage.rotate + page.rotation) % 360 + 360) % 360;
        const viewport = pdfPage.getViewport({ scale: 0.2, rotation });
        const context = canvas.getContext("2d", { alpha: false });
        if (!context) throw new Error("This browser could not create a thumbnail canvas.");
        canvas.width = Math.ceil(viewport.width);
        canvas.height = Math.ceil(viewport.height);
        renderTask = pdfPage.render({ canvasContext: context, viewport });
        await renderTask.promise;
      } catch (cause) {
        if (active && !(cause instanceof Error && cause.name === "RenderingCancelledException")) {
          setThumbnailError(true);
        }
      }
    };

    if (typeof IntersectionObserver === "undefined") {
      void render();
    } else {
      const observer = new IntersectionObserver((entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          observer.disconnect();
          void render();
        }
      }, { root: canvas.closest(".page-list"), rootMargin: "100px" });
      observer.observe(canvas);
    }
    return () => {
      active = false;
      renderTask?.cancel();
    };
  }, [document, page.rotation, page.sourceIndex]);

  return (
    <button className={`page-card${isActive ? " active" : ""}`} onClick={onClick} aria-current={isActive ? "page" : undefined}>
      <span className="thumbnail-frame">
        <canvas ref={thumbnailCanvas} />
        {thumbnailError && <FileText size={28} className="thumbnail-fallback" />}
      </span>
      <span className="page-card-label">
        <span>Page {index + 1}</span>
        <span className="page-card-count">{total} pages</span>
      </span>
    </button>
  );
}

export default function App() {
  const MAX_DOCUMENTS = 5;
  const [documents, setDocuments] = useState<DocumentTab[]>([]);
  const [activeDocId, setActiveDocId] = useState<string | null>(null);
  const [sourceBytes, setSourceBytes] = useState<Uint8Array | null>(null);
  const [viewMode, setViewMode] = useState<"editor" | "home">("home");
  const [fileName, setFileName] = useState("");
  const [pages, setPages] = useState<PageItem[]>([]);
  const [annotations, setAnnotations] = useState<AnnotationMap>(EMPTY_ANNOTATIONS);
  const [selectedPageId, setSelectedPageId] = useState<string | null>(null);
  const [selectedAnnotationId, setSelectedAnnotationId] = useState<string | null>(null);
  const [editingTextId, setEditingTextId] = useState<string | null>(null);
  const [movingTextId, setMovingTextId] = useState<string | null>(null);
  const [tool, setTool] = useState<ToolMode>("select");
  const [zoom, setZoom] = useState(0.9);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [rightPanel, setRightPanel] = useState<"properties" | "tools">("properties");
  const [inspectorOpen, setInspectorOpen] = useState(false);
  const [showRemoveModal, setShowRemoveModal] = useState(false);
  const [tabToClose, setTabToClose] = useState<DocumentTab | null>(null);
  const [tabToRemove, setTabToRemove] = useState<DocumentTab | null>(null);
  const [showLimitModal, setShowLimitModal] = useState(false);
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [darkMode, setDarkMode] = useState(() => {
    if (typeof window === "undefined") return false;
    const saved = localStorage.getItem("theme");
    if (saved) return saved === "dark";
    return window.matchMedia?.("(prefers-color-scheme: dark)").matches ?? false;
  });

  useEffect(() => {
    document.documentElement.classList.toggle("dark", darkMode);
    localStorage.setItem("theme", darkMode ? "dark" : "light");
  }, [darkMode]);

  const toggleDarkMode = () => setDarkMode((prev) => !prev);
  const [thumbnailDocument, setThumbnailDocument] = useState<pdfjs.PDFDocumentProxy | null>(null);
  const isInitialLoadDoneRef = useRef(false);

  // Restore cached unsaved multi-document drafts on initial mount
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
        setSelectedAnnotationId(activeDoc.selectedAnnotationId);
        setZoom(activeDoc.zoom ?? 0.9);
        editorStateRef.current = {
          pages: activeDoc.pages,
          annotations: activeDoc.annotations,
          selectedPageId: activeDoc.selectedPageId ?? activeDoc.pages[0]?.id ?? null,
          selectedAnnotationId: activeDoc.selectedAnnotationId,
        };
        setViewMode("editor");
      } catch (err) {
        console.error("Could not restore cached draft", err);
      } finally {
        isInitialLoadDoneRef.current = true;
      }
    });
    return () => {
      active = false;
    };
  }, []);

  // Sync active document state back to documents array
  useEffect(() => {
    if (!activeDocId || !sourceBytes) return;
    setDocuments((prev) =>
      prev.map((doc) =>
        doc.id === activeDocId
          ? {
              ...doc,
              sourceBytes,
              fileName,
              pages,
              annotations,
              selectedPageId,
              selectedAnnotationId,
              zoom,
              lastModified: Date.now(),
            }
          : doc,
      ),
    );
  }, [activeDocId, sourceBytes, fileName, pages, annotations, selectedPageId, selectedAnnotationId, zoom]);

  useEffect(() => {
    const onPointerUp = () => {
      window.document.querySelectorAll(".textLayer.selecting").forEach((element) => {
        element.classList.remove("selecting");
      });
    };
    window.addEventListener("pointerup", onPointerUp);
    window.addEventListener("blur", onPointerUp);
    return () => {
      window.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("blur", onPointerUp);
    };
  }, []);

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
        activeDocumentId: activeDocId,
        savedAt: Date.now(),
      });
    }, 200);
    return () => window.clearTimeout(timer);
  }, [documents, activeDocId]);

  // Handle Escape key to dismiss modals
  useEffect(() => {
    if (!showRemoveModal && !tabToClose && !tabToRemove && !showLimitModal) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setShowRemoveModal(false);
        setTabToClose(null);
        setTabToRemove(null);
        setShowLimitModal(false);
        setPendingFile(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [showRemoveModal, tabToClose, tabToRemove, showLimitModal]);
  const openInputRef = useRef<HTMLInputElement>(null);
  const mergeInputRef = useRef<HTMLInputElement>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const stageScrollRef = useRef<HTMLDivElement>(null);
  const scrollToPageRef = useRef<string | null>(null);
  const scrollFrameRef = useRef<number | null>(null);
  const [undoCount, setUndoCount] = useState(0);
  const [redoCount, setRedoCount] = useState(0);
  const historyRef = useRef<EditSnapshot[]>([]);
  const redoHistoryRef = useRef<EditSnapshot[]>([]);
  const editorStateRef = useRef<EditSnapshot>({
    pages,
    annotations,
    selectedPageId,
    selectedAnnotationId,
  });
  const highlightResizeRef = useRef<{
    id: string;
    pageId: string;
    handle: HighlightHandle;
    point: Point;
    highlight: Extract<Annotation, { type: "highlight" | "image" }>;
    latest?: Extract<Annotation, { type: "highlight" | "image" }>;
  } | null>(null);
  const textResizeRef = useRef<{
    id: string;
    pageId: string;
    handle: HighlightHandle;
    point: Point;
    annotation: TextAnnotation;
    initialWidth: number;
    initialHeight: number;
    undoRecorded: boolean;
    latest?: TextAnnotation;
  } | null>(null);
  const textEditRef = useRef<{ id: string; pageId: string; undoRecorded: boolean } | null>(null);
  const clipboardRef = useRef<Annotation | null>(null);
  const lastArrowMoveRef = useRef(0);
  editorStateRef.current = { pages, annotations, selectedPageId, selectedAnnotationId };

  const recordUndo = () => {
    const snapshot = cloneSnapshot(editorStateRef.current);
    historyRef.current = [
      ...historyRef.current.slice(-49),
      snapshot,
    ];
    redoHistoryRef.current = [];
    setUndoCount(historyRef.current.length);
    setRedoCount(0);
  };

  const clearUndoHistory = () => {
    historyRef.current = [];
    redoHistoryRef.current = [];
    setUndoCount(0);
    setRedoCount(0);
  };

  const undoEdit = useCallback(() => {
    const previous = historyRef.current.pop();
    if (!previous) return;
    redoHistoryRef.current = [...redoHistoryRef.current, cloneSnapshot(editorStateRef.current)];
    textEditRef.current = null;
    setEditingTextId(null);
    setMovingTextId(null);
    const restoredPageId = previous.selectedPageId && previous.pages.some((page) => page.id === previous.selectedPageId)
      ? previous.selectedPageId
      : previous.pages[0]?.id ?? null;
    setPages(previous.pages);
    setAnnotations(previous.annotations);
    editorStateRef.current = previous;
    setUndoCount(historyRef.current.length);
    setRedoCount(redoHistoryRef.current.length);
    scrollToPageRef.current = restoredPageId;
    setSelectedPageId(restoredPageId);
    setSelectedAnnotationId(previous.selectedAnnotationId);
  }, []);

  const redoEdit = useCallback(() => {
    const next = redoHistoryRef.current.pop();
    if (!next) return;
    historyRef.current = [...historyRef.current, cloneSnapshot(editorStateRef.current)].slice(-50);
    textEditRef.current = null;
    setEditingTextId(null);
    setMovingTextId(null);
    const restoredPageId = next.selectedPageId && next.pages.some((page) => page.id === next.selectedPageId)
      ? next.selectedPageId
      : next.pages[0]?.id ?? null;
    setPages(next.pages);
    setAnnotations(next.annotations);
    editorStateRef.current = next;
    setUndoCount(historyRef.current.length);
    setRedoCount(redoHistoryRef.current.length);
    scrollToPageRef.current = restoredPageId;
    setSelectedPageId(restoredPageId);
    setSelectedAnnotationId(next.selectedAnnotationId);
  }, []);

  const currentPageIndex = pages.findIndex((page) => page.id === selectedPageId);
  const currentPage = currentPageIndex >= 0 ? pages[currentPageIndex] : null;
  const currentAnnotations = currentPage ? annotations[currentPage.id] ?? [] : [];
  const selectedAnnotation = currentAnnotations.find((annotation) => annotation.id === selectedAnnotationId) ?? null;

  const navigateToPage = (pageId: string | null) => {
    if (!pageId) return;
    scrollToPageRef.current = pageId;
    setSelectedPageId(pageId);
    setSelectedAnnotationId(null);
    setEditingTextId(null);
    setMovingTextId(null);
    textEditRef.current = null;
  };

  useEffect(() => {
    const pageId = scrollToPageRef.current;
    if (!pageId) return;
    document.getElementById(`page-${pageId}`)?.scrollIntoView({ block: "start", behavior: "smooth" });
    scrollToPageRef.current = null;
  }, [pages, selectedPageId]);

  const handleStageScroll = () => {
    if (scrollFrameRef.current !== null) return;
    scrollFrameRef.current = window.requestAnimationFrame(() => {
      scrollFrameRef.current = null;
      const scroller = stageScrollRef.current;
      if (!scroller) return;
      const bounds = scroller.getBoundingClientRect();
      const pageElements = Array.from(scroller.querySelectorAll<HTMLElement>("[data-page-id]"));
      const pageId = findMostVisiblePage(
        pageElements.map((element) => {
          const rect = element.getBoundingClientRect();
          return { id: element.dataset.pageId ?? "", top: rect.top, bottom: rect.bottom };
        }),
        bounds.top,
        bounds.bottom,
      );
      if (pageId && pageId !== selectedPageId) {
        setSelectedPageId(pageId);
        setSelectedAnnotationId(null);
        setEditingTextId(null);
        setMovingTextId(null);
        textEditRef.current = null;
      }
    });
  };

  useEffect(() => () => {
    if (scrollFrameRef.current !== null) window.cancelAnimationFrame(scrollFrameRef.current);
  }, []);

  const reportRenderError = useCallback((message: string) => setError(message), []);

  useEffect(() => {
    const handleUndoShortcut = (event: KeyboardEvent) => {
      const target = event.target;
      if (target instanceof HTMLElement && target.closest("input, textarea, select, [contenteditable='true']")) return;
      const key = event.key.toLowerCase();
      if ((event.ctrlKey || event.metaKey) && key === "z" && !event.shiftKey && historyRef.current.length > 0) {
        event.preventDefault();
        undoEdit();
      } else if ((event.ctrlKey || event.metaKey) && key === "y" && redoHistoryRef.current.length > 0) {
        event.preventDefault();
        redoEdit();
      } else if ((event.ctrlKey || event.metaKey) && key === "c" && selectedAnnotation
        && selectedAnnotation.type !== "pen" && !window.getSelection()?.toString()) {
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
      } else if (key.startsWith("arrow") && !event.ctrlKey && !event.metaKey && !event.altKey
        && selectedAnnotation && currentPage) {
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
          [currentPage.id]: (existing[currentPage.id] ?? []).map((item) => item.id === moved.id ? moved : item),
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
  }, [undoEdit, redoEdit, selectedAnnotation, currentPage]);

  useEffect(() => {
    if (!sourceBytes) {
      setThumbnailDocument((prev) => {
        if (prev) void prev.destroy();
        return null;
      });
    }
  }, [sourceBytes]);

  const openFile = useCallback(async (file?: File) => {
    if (!file) return;
    setError("");
    setNotice("");

    if (documents.length >= MAX_DOCUMENTS) {
      setPendingFile(file);
      setShowLimitModal(true);
      if (openInputRef.current) openInputRef.current.value = "";
      return;
    }

    try {
      await validatePdfFile(file);
      const bytes = new Uint8Array(await file.arrayBuffer());
      const doc = await pdfjs.getDocument({ data: bytes.slice() }).promise;
      const count = doc.numPages;
      if (count < 1) {
        void doc.destroy();
        throw new Error("This PDF has no pages.");
      }
      const nextPages = createPageItems(count);
      const newDocId = crypto.randomUUID();
      const newTab: DocumentTab = {
        id: newDocId,
        sourceBytes: bytes,
        fileName: file.name,
        pages: nextPages,
        annotations: {},
        selectedPageId: nextPages[0]?.id ?? null,
        selectedAnnotationId: null,
        zoom: 0.9,
        lastModified: Date.now(),
      };

      setThumbnailDocument((prev) => {
        if (prev) void prev.destroy();
        return doc;
      });
      setActiveDocId(newDocId);
      setSourceBytes(bytes);
      setFileName(file.name);
      setPages(nextPages);
      setAnnotations({});
      setDocuments((prev) => [...prev, newTab]);
      editorStateRef.current = {
        pages: nextPages,
        annotations: {},
        selectedPageId: nextPages[0]?.id ?? null,
        selectedAnnotationId: null,
      };
      clearUndoHistory();
      scrollToPageRef.current = nextPages[0].id;
      setSelectedPageId(nextPages[0].id);
      setSelectedAnnotationId(null);
      textEditRef.current = null;
      setEditingTextId(null);
      setTool("select");
      setViewMode("editor");
      setNotice("PDF opened. Your edits stay on this device.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not open this PDF.");
    } finally {
      if (openInputRef.current) openInputRef.current.value = "";
    }
  }, [documents.length]);

  const switchToTab = useCallback(async (tab: DocumentTab) => {
    if (tab.id === activeDocId) return;
    try {
      const doc = await pdfjs.getDocument({ data: tab.sourceBytes.slice() }).promise;
      setThumbnailDocument((prev) => {
        if (prev) void prev.destroy();
        return doc;
      });
      setActiveDocId(tab.id);
      setSourceBytes(tab.sourceBytes);
      setFileName(tab.fileName);
      setPages(tab.pages);
      setAnnotations(tab.annotations);
      setSelectedPageId(tab.selectedPageId ?? tab.pages[0]?.id ?? null);
      setSelectedAnnotationId(tab.selectedAnnotationId);
      setZoom(tab.zoom ?? 0.9);
      editorStateRef.current = {
        pages: tab.pages,
        annotations: tab.annotations,
        selectedPageId: tab.selectedPageId ?? tab.pages[0]?.id ?? null,
        selectedAnnotationId: tab.selectedAnnotationId,
      };
      clearUndoHistory();
      textEditRef.current = null;
      setEditingTextId(null);
      setMovingTextId(null);
      setTool("select");
      setViewMode("editor");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not switch to document.");
    }
  }, [activeDocId]);

  const closeAndRemoveTab = useCallback(async (idToRemove: string) => {
    const remaining = documents.filter((d) => d.id !== idToRemove);
    setDocuments(remaining);

    if (remaining.length === 0) {
      await clearMultiDraft();
      setThumbnailDocument((prev) => {
        if (prev) void prev.destroy();
        return null;
      });
      setActiveDocId(null);
      setSourceBytes(null);
      setFileName("");
      setPages([]);
      setAnnotations({});
      editorStateRef.current = {
        pages: [],
        annotations: {},
        selectedPageId: null,
        selectedAnnotationId: null,
      };
      clearUndoHistory();
      setSelectedPageId(null);
      setSelectedAnnotationId(null);
      setViewMode("home");
      return;
    }

    if (activeDocId === idToRemove) {
      const nextDoc = remaining[0];
      await switchToTab(nextDoc);
    }
  }, [documents, activeDocId, switchToTab]);

  const saveDocumentTab = useCallback(async (docTab: DocumentTab, removeAfter = false): Promise<boolean> => {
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
  }, [closeAndRemoveTab]);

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
    setShowLimitModal(false);
    setTabToRemove(docToRemove);
  };

  const goHome = useCallback(() => {
    setViewMode("home");
  }, []);

  const confirmRemoveDocument = useCallback(async () => {
    const docToRemoveId = tabToRemove?.id ?? activeDocId;
    setTabToRemove(null);
    setShowRemoveModal(false);
    if (!docToRemoveId) return;
    await closeAndRemoveTab(docToRemoveId);
    setNotice("Document removed.");
    if (openInputRef.current) openInputRef.current.value = "";
  }, [tabToRemove, activeDocId, closeAndRemoveTab]);

  const onOpenInput = (event: ChangeEvent<HTMLInputElement>) => void openFile(event.target.files?.[0]);

  const mergeFile = useCallback(async (file?: File) => {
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
      editorStateRef.current = {
        pages: nextPages,
        annotations: {},
        selectedPageId: nextPages[0]?.id ?? null,
        selectedAnnotationId: null,
      };
      clearUndoHistory();
      setFileName(`${fileStem(fileName)}-merged.pdf`);
      scrollToPageRef.current = nextPages[0]?.id ?? null;
      setSelectedPageId(nextPages[0]?.id ?? null);
      setSelectedAnnotationId(null);
      textEditRef.current = null;
      setEditingTextId(null);
      setNotice(`${file.name} was added to the end of this document.`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not merge this PDF.");
    } finally {
      if (mergeInputRef.current) mergeInputRef.current.value = "";
    }
  }, [annotations, fileName, pages, sourceBytes]);

  const onMergeInput = (event: ChangeEvent<HTMLInputElement>) => void mergeFile(event.target.files?.[0]);

  const addImage = useCallback(async (file?: File) => {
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
      // Downscale big images (>2000px) to conserve memory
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
      const pageRatio = pageCanvas && pageCanvas.clientHeight > 0 ? pageCanvas.clientWidth / pageCanvas.clientHeight : 0.77;
      // Fit the picture inside 40% of the page width/height while keeping its aspect ratio.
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
      setTool("select");
      setInspectorOpen(true);
      setRightPanel("properties");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not add this image.");
    } finally {
      if (imageInputRef.current) imageInputRef.current.value = "";
    }
  }, [currentPage]);

  const onImageInput = (event: ChangeEvent<HTMLInputElement>) => void addImage(event.target.files?.[0]);

  const downloadPdf = useCallback(async (currentPageOnly = false) => {
    if (!sourceBytes || !currentPage) return;
    setError("");
    try {
      const selected = currentPageOnly ? new Set([currentPage.id]) : undefined;
      const bytes = await exportPdf(sourceBytes, pages, annotations, selected);
      const defaultName = currentPageOnly
        ? `${fileStem(fileName)}-page-${currentPageIndex + 1}.pdf`
        : `${fileStem(fileName)}-edited.pdf`;
      const saved = await savePdfFile(bytes, defaultName);
      if (saved) {
        setNotice(currentPageOnly ? "Current page downloaded as a PDF." : "Edited PDF saved to your device.");
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not save this PDF.");
    }
  }, [annotations, currentPage, currentPageIndex, fileName, pages, sourceBytes]);

  useEffect(() => {
    const scroller = stageScrollRef.current;
    if (!scroller) return;
    const handleWheel = (event: WheelEvent) => {
      if (!event.ctrlKey && !event.metaKey) return;
      event.preventDefault();
      const direction = event.deltaY < 0 ? 1 : -1;
      setZoom((value) => Math.max(0.4, Math.min(1.6, Math.round((value + direction * 0.1) * 100) / 100)));
    };
    scroller.addEventListener("wheel", handleWheel, { passive: false });
    return () => scroller.removeEventListener("wheel", handleWheel);
  }, [pages.length > 0]);

  const updateCurrentAnnotations = (
    update: (existing: Annotation[]) => Annotation[],
    pageId = currentPage?.id,
  ) => {
    if (!pageId) return;
    setAnnotations((existing) => ({
      ...existing,
      [pageId]: update(existing[pageId] ?? []),
    }));
  };

  const addAnnotation = (pageId: string, point: Point) => {
    if (!pageId || tool !== "text") return;
    setSelectedPageId(pageId);
    recordUndo();
    if (tool === "text") {
      const annotation: Annotation = {
        id: crypto.randomUUID(),
        type: "text",
        x: point.x,
        y: point.y,
        text: "Your text",
        font: "Helvetica",
        fontSize: 16,
        color: "#20242b",
        bold: false,
        italic: false,
      };
      updateCurrentAnnotations((existing) => [...existing, annotation], pageId);
      setSelectedAnnotationId(annotation.id);
      setEditingTextId(null);
      textEditRef.current = null;
      setTool("select");
      return;
    }
  };

  const startHighlight = (pageId: string, point: Point): string => {
    if (!pageId) return "";
    setSelectedPageId(pageId);
    recordUndo();
    const x = Math.min(point.x, 0.98);
    const y = Math.min(point.y, 0.965);
    const annotation: Annotation = {
      id: crypto.randomUUID(),
      type: "highlight",
      x,
      y,
      width: Math.min(0.22, 1 - x),
      height: Math.min(0.035, 1 - y),
      color: "#ffdb66",
      opacity: 0.35,
    };
    updateCurrentAnnotations((existing) => [...existing, annotation], pageId);
    setSelectedAnnotationId(annotation.id);
    return annotation.id;
  };

  const dragHighlight = (pageId: string, id: string, start: Point, end: Point) => {
    const dx = end.x - start.x;
    const dy = end.y - start.y;
    const draggedHorizontally = Math.abs(dx) >= 0.005;
    const draggedVertically = Math.abs(dy) >= 0.012;
    updateAnnotation(id, {
      ...(draggedHorizontally
        ? {
          x: Math.min(start.x, end.x),
          width: Math.min(1 - Math.min(start.x, end.x), Math.max(0.02, Math.abs(dx))),
        }
        : {}),
      ...(draggedVertically
        ? {
          y: Math.min(start.y, end.y),
          height: Math.min(1 - Math.min(start.y, end.y), Math.max(0.015, Math.abs(dy))),
        }
        : {}),
    }, false, pageId);
  };

  const startHighlightResize = (pageId: string, id: string, point: Point, handle: HighlightHandle) => {
    if (!pageId) return;
    const highlight = (annotations[pageId] ?? []).find(
      (annotation) => annotation.id === id && (annotation.type === "highlight" || annotation.type === "image"),
    );
    if (!highlight || (highlight.type !== "highlight" && highlight.type !== "image")) return;
    recordUndo();
    highlightResizeRef.current = {
      id,
      pageId,
      handle,
      point,
      highlight: { ...highlight },
    };
  };

  const resizeHighlight = (id: string, point: Point) => {
    const initial = highlightResizeRef.current;
    if (!initial || initial.id !== id) return;
    const resized = initial.highlight.type === "image"
      ? resizeImageAnnotation(initial.highlight, initial.handle, initial.point, point)
      : resizeHighlightAnnotation(initial.highlight, initial.handle, initial.point, point);
    // Preview directly on the DOM; the final box is committed to state once when the drag ends.
    initial.latest = resized;
    window.document
      .querySelectorAll<HTMLElement>(`[data-highlight-annotation-id="${id}"], [data-image-underlay-id="${id}"]`)
      .forEach((element) => applyFrameGeometry(element, resized));
  };

  const finishHighlightResize = (id: string) => {
    const initial = highlightResizeRef.current;
    if (!initial || initial.id !== id) return;
    highlightResizeRef.current = null;
    const resized = initial.latest;
    if (!resized) return;
    updateAnnotation(id, {
      x: resized.x,
      y: resized.y,
      width: resized.width,
      height: resized.height,
      ...(resized.type === "image" ? { crop: resized.crop } : {}),
    }, false, initial.pageId);
  };

  const startTextResize = (
    pageId: string,
    id: string,
    point: Point,
    handle: HighlightHandle,
    bounds: ResizeBounds,
  ) => {
    if (!pageId) return;
    const annotation = (annotations[pageId] ?? []).find(
      (item) => item.id === id && item.type === "text",
    );
    if (!annotation || annotation.type !== "text") return;
    textResizeRef.current = {
      id,
      pageId,
      handle,
      point,
      annotation: { ...annotation },
      initialWidth: annotation.boxWidth ?? bounds.width,
      initialHeight: annotation.boxHeight ?? bounds.height,
      undoRecorded: false,
    };
  };

  const resizeTextBox = (id: string, point: Point) => {
    const initial = textResizeRef.current;
    if (!initial || initial.id !== id) return;
    const resized = resizeTextAnnotation(
      initial.annotation,
      initial.handle,
      initial.point,
      point,
      initial.initialWidth,
      initial.initialHeight,
    );
    // Preview directly on the DOM so dragging does not re-render the whole app on every frame.
    // The final box is committed to state once, when the drag ends.
    initial.latest = resized;
    const element = window.document.querySelector<HTMLElement>(`[data-text-annotation-id="${id}"]`);
    if (element) {
      element.style.left = `${resized.x * 100}%`;
      element.style.top = `${resized.y * 100}%`;
      element.style.width = `${(resized.boxWidth ?? 0) * 100}%`;
      element.style.height = `${(resized.boxHeight ?? 0) * 100}%`;
    }
  };

  const finishTextResize = (id: string) => {
    const initial = textResizeRef.current;
    if (!initial || initial.id !== id) return;
    textResizeRef.current = null;
    const resized = initial.latest;
    if (!resized) return;
    const initialWidth = initial.annotation.boxWidth ?? initial.initialWidth;
    const initialHeight = initial.annotation.boxHeight ?? initial.initialHeight;
    if (resized.x === initial.annotation.x
      && resized.y === initial.annotation.y
      && resized.boxWidth === initialWidth
      && resized.boxHeight === initialHeight) return;
    recordUndo();
    updateCurrentAnnotations((existing) => existing.map((item) => item.id === id ? resized : item), initial.pageId);
  };

  const addPenAnnotation = useCallback((pageId: string, rawPoints: Point[]) => {
    if (!pageId || rawPoints.length < 2) return;
    const points = simplifyPoints(rawPoints, 0.001);
    recordUndo();
    const annotation: PenAnnotation = {
      id: crypto.randomUUID(),
      type: "pen",
      x: 0,
      y: 0,
      points,
      color: "#315ee8",
      thickness: 2.4,
      opacity: 0.88,
    };
    updateCurrentAnnotations((existing) => [...existing, annotation], pageId);
    setSelectedAnnotationId(annotation.id);
  }, []);

  const updateAnnotation = (id: string, patch: Partial<Annotation>, saveUndo = true, pageId = currentPage?.id) => {
    if (saveUndo) recordUndo();
    updateCurrentAnnotations((existing) => existing.map((item) => item.id === id ? { ...item, ...patch } as Annotation : item), pageId);
  };

  const startTextEditing = (pageId: string, id: string) => {
    setSelectedPageId(pageId);
    setSelectedAnnotationId(id);
    setEditingTextId(id);
    setMovingTextId(null);
    textEditRef.current = { id, pageId, undoRecorded: false };
  };

  const updateTextAnnotation = (pageId: string, id: string, text: string) => {
    if (!pageId) return;
    let edit = textEditRef.current;
    if (!edit || edit.id !== id || edit.pageId !== pageId) {
      edit = { id, pageId, undoRecorded: false };
      textEditRef.current = edit;
    }
    if (!edit.undoRecorded) {
      recordUndo();
      edit.undoRecorded = true;
    }
    updateAnnotation(id, { text }, false, pageId);
  };

  const finishTextEditing = (id: string) => {
    if (textEditRef.current?.id === id) textEditRef.current = null;
    setEditingTextId((current) => current === id ? null : current);
  };

  const annotationDragRef = useRef<{
    id: string;
    pageId: string;
    start: Point;
    annotation: Annotation;
    undoRecorded: boolean;
    latest?: Annotation;
  } | null>(null);

  const startAnnotationDrag = (pageId: string, id: string, point: Point) => {
    if (!pageId) return;
    const annotation = (annotations[pageId] ?? []).find((item) => item.id === id);
    if (!annotation) return;
    annotationDragRef.current = {
      id,
      pageId,
      start: point,
      annotation: annotation.type === "pen"
        ? { ...annotation, points: annotation.points.map((item) => ({ ...item })) }
        : { ...annotation },
      undoRecorded: false,
    };
  };

  const dragAnnotation = (pageId: string, id: string, point: Point, shiftKey = false) => {
    const drag = annotationDragRef.current;
    if (!drag || drag.id !== id) return;
    const dx = point.x - drag.start.x;
    const dy = point.y - drag.start.y;
    if (!drag.undoRecorded && dx === 0 && dy === 0) return;
    if (!drag.undoRecorded) {
      recordUndo();
      drag.undoRecorded = true;
    }
    const delta = drag.annotation.type === "text"
      ? constrainTextDragDelta(dx, dy, shiftKey)
      : { x: dx, y: dy };
    const moved = moveAnnotation(drag.annotation, delta.x, delta.y);
    drag.latest = moved;
    if (moved.type === "pen") {
      updateCurrentAnnotations((existing) => existing.map((item) => item.id === id ? moved : item), pageId);
      return;
    }
    // Preview directly on the DOM so dragging does not re-render the whole app on every move.
    // The final position is committed to state once, when the drag ends.
    window.document
      .querySelectorAll<HTMLElement>(
        `[data-text-annotation-id="${id}"], [data-highlight-annotation-id="${id}"], [data-image-underlay-id="${id}"]`,
      )
      .forEach((element) => {
        element.style.left = `${moved.x * 100}%`;
        element.style.top = `${moved.y * 100}%`;
      });
  };

  const finishAnnotationDrag = (id: string) => {
    const drag = annotationDragRef.current;
    if (!drag || drag.id !== id) return;
    annotationDragRef.current = null;
    const moved = drag.latest;
    if (!moved || moved.type === "pen") return;
    updateCurrentAnnotations((existing) => existing.map((item) => item.id === id ? moved : item), drag.pageId);
  };

  // Restore the full picture; the frame grows back to the uncropped size, kept inside the page.
  const resetImageCrop = (image: ImageAnnotation) => {
    const crop = image.crop;
    if (!crop) return;
    const fullWidth = image.width / (1 - crop.left - crop.right);
    const fullHeight = image.height / (1 - crop.top - crop.bottom);
    const x = Math.max(0, Math.min(1 - fullWidth, image.x - crop.left * fullWidth));
    const y = Math.max(0, Math.min(1 - fullHeight, image.y - crop.top * fullHeight));
    updateAnnotation(image.id, { x, y, width: fullWidth, height: fullHeight, crop: undefined });
  };

  const deleteSelectedAnnotation = () => {
    if (!selectedAnnotationId) return;
    recordUndo();
    updateCurrentAnnotations((existing) => existing.filter((item) => item.id !== selectedAnnotationId));
    setSelectedAnnotationId(null);
    setMovingTextId(null);
  };

  const movePage = (index: number, offset: number) => {
    const target = index + offset;
    if (target < 0 || target >= pages.length) return;
    recordUndo();
    setPages((existing) => {
      const reordered = [...existing];
      [reordered[index], reordered[target]] = [reordered[target], reordered[index]];
      return reordered;
    });
  };

  const rotatePage = () => {
    if (!currentPage) return;
    recordUndo();
    setPages((existing) => existing.map((page) =>
      page.id === currentPage.id ? { ...page, rotation: nextRotation(page.rotation) } : page,
    ));
  };

  const duplicatePage = () => {
    if (!currentPage) return;
    recordUndo();
    const duplicate = { ...currentPage, id: crypto.randomUUID() };
    const sourceAnnotations = annotations[currentPage.id] ?? [];
    const copiedAnnotations = sourceAnnotations.map((annotation) => ({ ...annotation, id: crypto.randomUUID() })) as Annotation[];
    setPages((existing) => [
      ...existing.slice(0, currentPageIndex + 1),
      duplicate,
      ...existing.slice(currentPageIndex + 1),
    ]);
    setAnnotations((existing) => ({ ...existing, [duplicate.id]: copiedAnnotations }));
    scrollToPageRef.current = duplicate.id;
    setSelectedPageId(duplicate.id);
    setSelectedAnnotationId(null);
    textEditRef.current = null;
    setEditingTextId(null);
  };

  const deletePage = () => {
    if (!currentPage || pages.length <= 1) return;
    recordUndo();
    const nextPages = pages.filter((page) => page.id !== currentPage.id);
    const nextIndex = Math.min(currentPageIndex, nextPages.length - 1);
    setPages(nextPages);
    setAnnotations((existing) => {
      const next = { ...existing };
      delete next[currentPage.id];
      return next;
    });
    scrollToPageRef.current = nextPages[nextIndex].id;
    setSelectedPageId(nextPages[nextIndex].id);
    setSelectedAnnotationId(null);
    textEditRef.current = null;
    setEditingTextId(null);
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    const file = event.dataTransfer.files[0];
    if (file) void openFile(file);
  };

  const annotationFont = selectedAnnotation?.type === "text" ? selectedAnnotation.font : "Helvetica";

  return (
    <div className="app-shell" onDragOver={(event) => event.preventDefault()} onDrop={handleDrop}>
      <header className="topbar">
        <div className="brand-group">
          {sourceBytes && viewMode === "editor" && (
            <button
              type="button"
              className="brand-back-button"
              onClick={goHome}
              title="Return to home screen"
              aria-label="Return to home screen"
            >
              <ArrowLeft size={16} />
            </button>
          )}
          <button
            type="button"
            className="brand-button"
            onClick={goHome}
            title="Return to home screen"
            aria-label="Paperplane — Return to home screen"
          >
            <img
              className="brand-logo"
              src={`${import.meta.env.BASE_URL}${darkMode ? "paperplane-logo-header-dark.png" : "paperplane-logo-header.png"}`}
              alt="Paperplane"
            />
          </button>
          <span className="brand-divider" />
          {sourceBytes && viewMode === "editor" ? (
            <div className="document-title">
              <span className="pdf-file-icon">PDF</span>
              <span className="document-title-text" title={fileName}>{fileName}</span>
              <span className="local-badge"><CloudOff size={12} /> Local</span>
            </div>
          ) : <span className="product-label">PDF studio</span>}
        </div>
        <div className="topbar-actions">
          {sourceBytes && viewMode === "editor" && (
            <>
              <button
                type="button"
                className="button button-remove-doc"
                onClick={() => {
                  const currentDoc = documents.find((d) => d.id === activeDocId) ?? null;
                  setTabToRemove(currentDoc);
                }}
                title="Remove this document"
                aria-label="Remove this document"
              >
                <Trash2 size={15} /> Remove document
              </button>
              <button className="button button-outline button-open" onClick={() => openInputRef.current?.click()}>
                <Upload size={15} /> Open PDF
              </button>
              <button className="button button-primary" disabled={!sourceBytes} onClick={() => void downloadPdf()}>
                <Download size={15} /> Save PDF
              </button>
            </>
          )}
          <button
            type="button"
            className="theme-toggle-button"
            onClick={toggleDarkMode}
            title={darkMode ? "Switch to light mode" : "Switch to dark mode"}
            aria-label={darkMode ? "Switch to light mode" : "Switch to dark mode"}
          >
            {darkMode ? <Sun size={16} /> : <Moon size={16} />}
          </button>
        </div>
      </header>

      {sourceBytes && viewMode === "editor" && documents.length > 0 && (
        <nav className="document-tabs-bar" aria-label="Open documents">
          {documents.map((doc) => {
            const isActive = doc.id === activeDocId;
            return (
              <div
                key={doc.id}
                role="tab"
                aria-selected={isActive}
                className={`document-tab${isActive ? " active" : ""}`}
                onClick={() => void switchToTab(doc)}
              >
                <FileText size={13} className="tab-icon" />
                <span className="tab-title" title={doc.fileName}>{doc.fileName}</span>
                <button
                  type="button"
                  className="tab-close-btn"
                  title={`Close ${doc.fileName}`}
                  aria-label={`Close ${doc.fileName}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    setTabToClose(doc);
                  }}
                >
                  <X size={12} />
                </button>
              </div>
            );
          })}
          {documents.length < MAX_DOCUMENTS && (
            <button
              type="button"
              className="tab-add-btn"
              onClick={() => openInputRef.current?.click()}
              title="Open another PDF document (up to 5)"
              aria-label="Open another PDF document"
            >
              <Plus size={13} />
              <span>New tab</span>
            </button>
          )}
        </nav>
      )}

      <main className="workspace">
        {viewMode === "home" || !sourceBytes ? (
          <section className="welcome-screen">
            <div className="welcome-copy">
              <div className="eyebrow"><span className="eyebrow-dot" /> PRIVATE BY DESIGN</div>
              <h1>Your PDFs.<br /><span>Your space.</span></h1>
              <p>A calm, capable PDF workspace that stays right here on your device. No uploads, accounts, or cloud storage.</p>
              <div className="welcome-actions">
                <button className="button button-primary welcome-open" onClick={() => openInputRef.current?.click()}>
                  <FilePlus2 size={17} /> Open a PDF <ArrowRight size={16} />
                </button>
                {sourceBytes && (
                  <button
                    type="button"
                    className="welcome-resume"
                    onClick={() => setViewMode("editor")}
                  >
                    <FileEdit size={17} /> Resume edit unsaved document <ArrowRight size={16} />
                  </button>
                )}
              </div>
              <div className="welcome-footnote"><ShieldCheck size={15} /> Files stay on this device, always.</div>
            </div>
            <div className="welcome-art" aria-hidden="true">
              <div className="art-glow" />
              <div className="art-page page-back"><div /><div /><div /></div>
              <div className="art-page page-front">
                <div className="art-page-head"><span className="art-icon"><FileText size={19} /></span><span className="art-tag">PDF</span></div>
                <div className="art-title-line" /><div className="art-copy-line wide" /><div className="art-copy-line" />
                <div className="art-highlight" /><div className="art-copy-line wide" /><div className="art-copy-line short" />
                <div className="art-chart"><span /><span /><span /><span /><span /></div>
              </div>
              <div className="art-float float-privacy"><ShieldCheck size={16} /><span>Private by design</span></div>
              <div className="art-float float-edit"><PenLine size={15} /><span>Made for markup</span></div>
            </div>
            <div className="welcome-bottom">
              <span><Type size={15} /> Add text & mark up</span><i />
              <span><Files size={15} /> Organize pages</span><i />
              <span><Download size={15} /> Save locally</span>
            </div>
          </section>
        ) : (
          <div className="editor-layout">
            <aside className="page-sidebar">
              <div className="sidebar-heading">
                <div><span className="sidebar-eyebrow">DOCUMENT</span><h2>Pages <span>{pages.length}</span></h2></div>
                <button className="icon-button subtle" aria-label="Merge another PDF" title="Merge another PDF" onClick={() => mergeInputRef.current?.click()}><Plus size={17} /></button>
              </div>
              <button className="merge-button" onClick={() => mergeInputRef.current?.click()}>
                <Files size={15} /><span>Merge another PDF</span><Plus size={15} />
              </button>
              <div className="page-list">
                {pages.map((page, index) => (
                  <PageThumbnail
                    key={page.id}
                    page={page}
                    document={thumbnailDocument}
                    isActive={page.id === selectedPageId}
                    index={index}
                    total={pages.length}
                    onClick={() => navigateToPage(page.id)}
                  />
                ))}
              </div>
              <div className="sidebar-footer">
                <div className="privacy-note"><ShieldCheck size={15} /><span><b>Private by design</b><small>Your PDF stays on this device.</small></span></div>
              </div>
            </aside>

            <section className="document-area">
              <div className="document-toolbar">
                <div className="tool-group">
                  <button className={`tool-button${tool === "select" ? " active" : ""}`} onClick={() => setTool("select")} title="Select">
                    <MousePointer2 size={16} /><span>Select</span>
                  </button>
                  <span className="toolbar-separator" />
                  <button className={`tool-button${tool === "text" ? " active" : ""}`} onClick={() => { setMovingTextId(null); setTool("text"); }} title="Add text">
                    <Type size={16} /><span>Text</span>
                  </button>
                  <button className={`tool-button${tool === "highlight" ? " active" : ""}`} onClick={() => { setMovingTextId(null); setTool("highlight"); }} title="Highlight">
                    <Highlighter size={16} /><span>Highlight</span>
                  </button>
                  <button className={`tool-button${tool === "draw" ? " active" : ""}`} onClick={() => { setMovingTextId(null); setTool("draw"); }} title="Draw">
                    <PenLine size={16} /><span>Draw</span>
                  </button>
                  <button className="tool-button" onClick={() => { setMovingTextId(null); imageInputRef.current?.click(); }} title="Add picture">
                    <ImagePlus size={16} /><span>Picture</span>
                  </button>
                  <span className="toolbar-separator" />
                  <button
                    className="button button-outline undo-button"
                    disabled={undoCount === 0}
                    title="Undo last edit (Ctrl+Z)"
                    aria-label="Undo last edit"
                    onClick={undoEdit}
                  >
                    <Undo2 size={15} /> <span>Undo</span><kbd>Ctrl Z</kbd>
                  </button>
                  <button
                    className="button button-outline redo-button"
                    disabled={redoCount === 0}
                    title="Redo last undone edit (Ctrl+Y)"
                    aria-label="Redo last undone edit"
                    onClick={redoEdit}
                  >
                    <Redo2 size={15} /> <span>Redo</span><kbd>Ctrl Y</kbd>
                  </button>
                </div>
                <div className="toolbar-right">
                  <button className="icon-button mobile-inspector-toggle" onClick={() => setInspectorOpen(true)} aria-label="Open edit panel" title="Open edit panel"><PanelRight size={16} /></button>
                  <span className="page-indicator">
                    <button className="icon-button mini" disabled={currentPageIndex <= 0} onClick={() => navigateToPage(pages[currentPageIndex - 1]?.id ?? null)} aria-label="Previous page"><ChevronLeft size={16} /></button>
                    <b>{currentPageIndex + 1}</b><span>/</span>{pages.length}
                    <button className="icon-button mini" disabled={currentPageIndex >= pages.length - 1} onClick={() => navigateToPage(pages[currentPageIndex + 1]?.id ?? null)} aria-label="Next page"><ChevronRight size={16} /></button>
                  </span>
                  <span className="toolbar-separator" />
                  <button className="icon-button mini" onClick={() => setZoom((value) => Math.max(0.4, Math.round((value - 0.1) * 100) / 100))} aria-label="Zoom out"><ZoomOut size={16} /></button>
                  <span className="zoom-label">{Math.round(zoom * 100)}%</span>
                  <button className="icon-button mini" onClick={() => setZoom((value) => Math.min(1.6, Math.round((value + 0.1) * 100) / 100))} aria-label="Zoom in"><ZoomIn size={16} /></button>
                </div>
              </div>

              {error && <div className="alert alert-error"><Info size={15} /><span>{error}</span><button aria-label="Dismiss error" onClick={() => setError("")}><X size={15} /></button></div>}
              {notice && !error && <div className="alert alert-success"><Check size={15} /><span>{notice}</span><button aria-label="Dismiss message" onClick={() => setNotice("")}><X size={15} /></button></div>}

              {pages.length > 0 ? (
                <div className="page-stage">
                  <div ref={stageScrollRef} className="stage-scroll" onScroll={handleStageScroll}>
                    <div className="stage-content">
                      {pages.map((page, index) => (
                        <section key={page.id} id={`page-${page.id}`} className="continuous-page" data-page-id={page.id}>
                          <div className="stage-page-caption">
                            <span>{getPageLabel(index, pages.length)}</span>
                            {tool !== "select" && <span className="mode-hint">
                              {tool === "text" ? "Click the page to place text" : tool === "highlight" ? "Click and drag to size a highlight" : "Draw on the page"}
                            </span>}
                          </div>
                          <Viewer
                            key={`${page.id}-${page.rotation}`}
                            document={thumbnailDocument}
                            page={page}
                            annotations={annotations[page.id] ?? EMPTY_ARRAY}
                            zoom={zoom}
                            tool={tool}
                            onPlaceAnnotation={addAnnotation}
                            onHighlightStart={startHighlight}
                            onHighlightDrag={dragHighlight}
                            onHighlightEnd={() => setTool("select")}
                            onSelectAnnotation={(pageId, id) => {
                              setSelectedPageId(pageId);
                              setSelectedAnnotationId(id);
                              setEditingTextId(null);
                              setMovingTextId((current) => current === id ? current : null);
                              textEditRef.current = null;
                            }}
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
                            onRenderError={reportRenderError}
                          />
                        </section>
                      ))}
                    </div>
                  </div>
                  <div className="stage-bottom">
                    <span>{fileName}</span>
                  </div>
                </div>
              ) : (
                <div className="empty-pages"><FileText size={28} /><p>No page selected</p></div>
              )}
            </section>

            <aside className={`inspector${inspectorOpen ? " open" : ""}`}>
              <div className="inspector-tabs">
                <button className={rightPanel === "properties" ? "active" : ""} onClick={() => setRightPanel("properties")}>Edit</button>
                <button className={rightPanel === "tools" ? "active" : ""} onClick={() => setRightPanel("tools")}>More tools <span className="soon-dot" /></button>
                <button className="icon-button inspector-mobile-close" onClick={() => setInspectorOpen(false)} aria-label="Close edit panel"><X size={15} /></button>
              </div>
              {rightPanel === "properties" ? (
                <div className="inspector-content">
                  <div className="inspector-title"><h2>{selectedAnnotation ? "Edit markup" : "Page tools"}</h2><p>{selectedAnnotation ? "Adjust your selected annotation." : "Organize and save your pages."}</p></div>
                  {selectedAnnotation?.type === "text" ? (
                    <div className="property-section">
                      <div className="field-row"><span className="field-label">Style</span><div className="text-style-buttons">
                        <button type="button" className={selectedAnnotation.bold ? "active" : ""} aria-label="Bold text" aria-pressed={Boolean(selectedAnnotation.bold)} onClick={() => updateAnnotation(selectedAnnotation.id, { bold: !selectedAnnotation.bold })}><Bold size={15} /></button>
                        <button type="button" className={selectedAnnotation.italic ? "active" : ""} aria-label="Italic text" aria-pressed={Boolean(selectedAnnotation.italic)} onClick={() => updateAnnotation(selectedAnnotation.id, { italic: !selectedAnnotation.italic })}><Italic size={15} /></button>
                      </div></div>
                      <label className="field-label" htmlFor="font-family">Font family</label>
                      <div className="select-wrap"><select id="font-family" value={annotationFont} onChange={(event) => updateAnnotation(selectedAnnotation.id, { font: event.target.value as FontName })}>
                        <option value="Helvetica">Helvetica</option><option value="TimesRoman">Times New Roman</option><option value="Courier">Courier</option>
                      </select><ChevronDown size={14} /></div>
                      <div className="field-row"><label className="field-label" htmlFor="font-size-number">Size</label><FontSizeField value={selectedAnnotation.fontSize} onChange={(fontSize) => updateAnnotation(selectedAnnotation.id, { fontSize })} /></div>
                      <input id="font-size" type="range" min="8" max="48" step="1" value={selectedAnnotation.fontSize} onChange={(event) => updateAnnotation(selectedAnnotation.id, { fontSize: Number(event.target.value) })} />
                      <ColorPicker value={selectedAnnotation.color} onChange={(color) => updateAnnotation(selectedAnnotation.id, { color })} />
                      <FixFrameButton annotation={selectedAnnotation} onToggle={(locked) => updateAnnotation(selectedAnnotation.id, { locked })} />
                      <button className="delete-markup" onClick={deleteSelectedAnnotation}><Trash2 size={15} /> Remove text</button>
                    </div>
                  ) : selectedAnnotation?.type === "highlight" ? (
                    <div className="property-section">
                      <p className="selected-markup-info"><Highlighter size={16} /> Highlight</p>
                      <p className="resize-hint">Click and drag on the page, or drag any edge or corner handle to resize. Use Fix frame to lock it in place.</p>
                      <ColorPicker value={selectedAnnotation.color} onChange={(color) => updateAnnotation(selectedAnnotation.id, { color })} />
                      <div className="field-row"><label className="field-label" htmlFor="highlight-opacity">Opacity</label><span className="field-value">{Math.round((selectedAnnotation.opacity ?? 0.35) * 100)}%</span></div>
                      <input id="highlight-opacity" aria-label="Highlight opacity" type="range" min="10" max="100" step="1" value={Math.round((selectedAnnotation.opacity ?? 0.35) * 100)} onChange={(event) => updateAnnotation(selectedAnnotation.id, { opacity: Number(event.target.value) / 100 })} />
                      <FixFrameButton annotation={selectedAnnotation} onToggle={(locked) => updateAnnotation(selectedAnnotation.id, { locked })} />
                      <button className="delete-markup" title="Delete selected highlight (Delete)" onClick={deleteSelectedAnnotation}><Trash2 size={15} /> Delete highlight <kbd>Delete</kbd></button>
                    </div>
                  ) : selectedAnnotation?.type === "image" ? (
                    <div className="property-section">
                      <p className="selected-markup-info"><ImagePlus size={16} /> Picture</p>
                      <p className="resize-hint">Drag the picture to move it. Corner handles resize it proportionally; edge handles crop it.</p>
                      <div className="field-label">Position</div>
                      <div className="layer-buttons" role="group" aria-label="Picture position relative to text">
                        <button type="button" className={selectedAnnotation.layer === "front" ? "active" : ""} aria-pressed={selectedAnnotation.layer === "front"} onClick={() => updateAnnotation(selectedAnnotation.id, { layer: "front" })}><BringToFront size={15} /> In front of text</button>
                        <button type="button" className={selectedAnnotation.layer === "back" ? "active" : ""} aria-pressed={selectedAnnotation.layer === "back"} onClick={() => updateAnnotation(selectedAnnotation.id, { layer: "back" })}><SendToBack size={15} /> Behind text</button>
                      </div>
                      <FixFrameButton annotation={selectedAnnotation} onToggle={(locked) => updateAnnotation(selectedAnnotation.id, { locked })} />
                      {selectedAnnotation.crop && (selectedAnnotation.crop.left > 0 || selectedAnnotation.crop.top > 0 || selectedAnnotation.crop.right > 0 || selectedAnnotation.crop.bottom > 0) && (
                        <button type="button" className="fix-frame-button" disabled={selectedAnnotation.locked} onClick={() => resetImageCrop(selectedAnnotation)}><Crop size={15} /> Reset crop</button>
                      )}
                      <button className="delete-markup" title="Delete selected picture (Delete)" onClick={deleteSelectedAnnotation}><Trash2 size={15} /> Delete picture <kbd>Delete</kbd></button>
                    </div>
                  ) : selectedAnnotation?.type === "pen" ? (
                    <div className="property-section">
                      <p className="selected-markup-info"><PenLine size={16} /> Freehand drawing</p>
                      <ColorPicker value={selectedAnnotation.color} onChange={(color) => updateAnnotation(selectedAnnotation.id, { color })} />
                      <div className="field-row"><label className="field-label" htmlFor="pen-opacity">Opacity</label><span className="field-value">{Math.round((selectedAnnotation.opacity ?? 0.88) * 100)}%</span></div>
                      <input id="pen-opacity" aria-label="Drawing opacity" type="range" min="10" max="100" step="1" value={Math.round((selectedAnnotation.opacity ?? 0.88) * 100)} onChange={(event) => updateAnnotation(selectedAnnotation.id, { opacity: Number(event.target.value) / 100 })} />
                      <div className="field-row"><label className="field-label" htmlFor="pen-thickness">Stroke width</label><span className="field-value">{selectedAnnotation.thickness.toFixed(1)} px</span></div>
                      <input id="pen-thickness" aria-label="Stroke width" type="range" min="1" max="12" step="0.5" value={selectedAnnotation.thickness} onChange={(event) => updateAnnotation(selectedAnnotation.id, { thickness: Number(event.target.value) })} />
                      <button className="delete-markup" onClick={deleteSelectedAnnotation}><Trash2 size={15} /> Remove drawing</button>
                    </div>
                  ) : (
                    <>
                      <div className="property-section">
                        <div className="section-label">PAGE ARRANGEMENT</div>
                        <button className="action-row" disabled={currentPageIndex <= 0} onClick={() => movePage(currentPageIndex, -1)}><ArrowUp size={16} /><span>Move page up</span><span className="shortcut"><ArrowUp size={12} /></span></button>
                        <button className="action-row" disabled={currentPageIndex >= pages.length - 1} onClick={() => movePage(currentPageIndex, 1)}><ArrowDown size={16} /><span>Move page down</span><span className="shortcut"><ArrowDown size={12} /></span></button>
                        <button className="action-row" onClick={rotatePage}><RotateCw size={16} /><span>Rotate page</span><span className="action-trailing">{currentPage?.rotation ?? 0}°</span></button>
                        <button className="action-row" disabled={pages.length >= 1000} onClick={duplicatePage}><Copy size={16} /><span>Duplicate page</span></button>
                        <button className="action-row danger-row" disabled={pages.length <= 1} onClick={deletePage}><Trash2 size={16} /><span>Delete page</span></button>
                      </div>
                      <div className="property-divider" />
                      <div className="property-section">
                        <div className="section-label">SAVE</div>
                        <button className="action-row" onClick={() => void downloadPdf(true)}><Download size={16} /><span>Download this page</span><MoveUpRight size={14} className="action-trailing" /></button>
                      </div>
                      <div className="font-note"><Info size={15} /><p>Text you add uses the font options above. Existing PDF text stays as originally embedded.</p></div>
                    </>
                  )}
                  <div className="inspector-bottom-note"><CloudOff size={14} /><span>Everything runs locally</span></div>
                </div>
              ) : (
                <div className="inspector-content tools-panel">
                  <div className="inspector-title"><h2>PDF toolkit</h2><p>Every tool is designed to work on-device.</p></div>
                  <div className="toolkit-group-title">READY TO USE</div>
                  <button className="toolkit-card" onClick={() => mergeInputRef.current?.click()}><span className="toolkit-icon blue"><Files size={17} /></span><span><b>Merge PDFs</b><small>Add another PDF to this file</small></span><ChevronRight size={15} /></button>
                  <button className="toolkit-card" onClick={() => void downloadPdf(true)}><span className="toolkit-icon green"><Download size={17} /></span><span><b>Extract a page</b><small>Save the current page alone</small></span><ChevronRight size={15} /></button>
                  <div className="toolkit-group-title coming-title">ON THE ROADMAP <span>COMING SOON</span></div>
                  {[
                    ["Compress PDF", "Reduce file size"],
                    ["Split by page range", "Create smaller PDFs"],
                    ["Watermark", "Stamp text across pages"],
                    ["Fill & sign", "Forms and signature tools"],
                    ["Convert & OCR", "Image and text conversion"],
                  ].map(([title, description]) => (
                    <div className="toolkit-card disabled-tool" key={title}>
                      <span className="toolkit-icon muted"><FileText size={16} /></span>
                      <span><b>{title}</b><small>{description}</small></span>
                      <span className="soon-label">Soon</span>
                    </div>
                  ))}
                  <div className="roadmap-note"><CircleHelp size={15} /><span>Not available yet — no buttons here pretend otherwise.</span></div>
                </div>
              )}
            </aside>
          </div>
        )}
      </main>

      {(showRemoveModal || tabToRemove !== null) && (
        <div
          className="modal-backdrop"
          onClick={() => { setShowRemoveModal(false); setTabToRemove(null); }}
          role="presentation"
        >
          <div
            className="modal-card"
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-labelledby="remove-dialog-title"
          >
            <div className="modal-header">
              <div className="modal-icon-badge danger">
                <Trash2 size={20} />
              </div>
              <div className="modal-title-group">
                <h3 id="remove-dialog-title">Remove document?</h3>
                <p>
                  Are you sure you want to remove{" "}
                  <b>{tabToRemove?.fileName ?? fileName}</b>? Any unsaved edits will be permanently lost.
                </p>
              </div>
            </div>
            <div className="modal-actions">
              <button
                type="button"
                className="button button-outline"
                onClick={() => { setShowRemoveModal(false); setTabToRemove(null); }}
              >
                Cancel
              </button>
              <button
                type="button"
                className="button button-danger"
                onClick={() => void confirmRemoveDocument()}
              >
                <Trash2 size={15} /> Remove document
              </button>
            </div>
          </div>
        </div>
      )}

      {tabToClose && (
        <div
          className="modal-backdrop"
          onClick={() => setTabToClose(null)}
          role="presentation"
        >
          <div
            className="modal-card"
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-labelledby="close-tab-title"
          >
            <div className="modal-header">
              <div className="modal-icon-badge primary">
                <FileText size={20} />
              </div>
              <div className="modal-title-group">
                <h3 id="close-tab-title">Close document?</h3>
                <p>
                  <b>{tabToClose.fileName}</b> has unsaved changes. Would you like to save it before closing?
                </p>
              </div>
            </div>
            <div className="modal-actions">
              <button
                type="button"
                className="button button-outline"
                onClick={() => setTabToClose(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="button button-danger"
                onClick={() => {
                  const doc = tabToClose;
                  setTabToClose(null);
                  setTabToRemove(doc);
                }}
              >
                <Trash2 size={15} /> Remove
              </button>
              <button
                type="button"
                className="button button-primary"
                onClick={() => {
                  const doc = tabToClose;
                  setTabToClose(null);
                  void saveDocumentTab(doc, true);
                }}
              >
                <Download size={15} /> Save
              </button>
            </div>
          </div>
        </div>
      )}

      {showLimitModal && (
        <div
          className="modal-backdrop"
          onClick={() => { setShowLimitModal(false); setPendingFile(null); }}
          role="presentation"
        >
          <div
            className="modal-card modal-card-wide"
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-labelledby="limit-dialog-title"
          >
            <div className="modal-header">
              <div className="modal-icon-badge warning">
                <AlertCircle size={20} />
              </div>
              <div className="modal-title-group">
                <h3 id="limit-dialog-title">Document limit reached (5 max)</h3>
                <p>
                  You have reached the maximum limit of 5 open documents. Please save or remove one of the open documents to open another file.
                </p>
              </div>
            </div>
            <div className="limit-docs-list">
              {documents.map((doc) => (
                <div key={doc.id} className="limit-doc-item">
                  <div className="limit-doc-info">
                    <FileText size={15} />
                    <span title={doc.fileName}>{doc.fileName}</span>
                  </div>
                  <div className="limit-doc-actions">
                    <button
                      type="button"
                      className="button button-outline button-sm"
                      onClick={() => void saveAndReplaceWithPending(doc)}
                    >
                      <Download size={13} /> Save & Close
                    </button>
                    <button
                      type="button"
                      className="button button-danger button-sm"
                      onClick={() => void removeAndReplaceWithPending(doc)}
                    >
                      <Trash2 size={13} /> Remove
                    </button>
                  </div>
                </div>
              ))}
            </div>
            <div className="modal-actions">
              <button
                type="button"
                className="button button-outline"
                onClick={() => { setShowLimitModal(false); setPendingFile(null); }}
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      <input ref={openInputRef} className="visually-hidden" type="file" accept=".pdf,application/pdf" onChange={onOpenInput} />
      <input ref={mergeInputRef} className="visually-hidden" type="file" accept=".pdf,application/pdf" onChange={onMergeInput} />
      <input ref={imageInputRef} className="visually-hidden" type="file" accept="image/png,image/jpeg" onChange={onImageInput} />
    </div>
  );
}

function FontSizeField({ value, onChange }: { value: number; onChange: (value: number) => void }) {
  const [draft, setDraft] = useState(String(value));
  useEffect(() => setDraft(String(value)), [value]);

  const commit = () => {
    const parsed = Math.round(Number(draft));
    if (!draft.trim() || Number.isNaN(parsed)) {
      setDraft(String(value));
      return;
    }
    const clamped = Math.max(FONT_SIZE_MIN, Math.min(FONT_SIZE_MAX, parsed));
    setDraft(String(clamped));
    if (clamped !== value) onChange(clamped);
  };

  return (
    <div className="font-size-field">
      <input
        id="font-size-number"
        type="number"
        aria-label="Font size in points"
        min={FONT_SIZE_MIN}
        max={FONT_SIZE_MAX}
        step={1}
        value={draft}
        onChange={(event) => {
          setDraft(event.target.value);
          const parsed = Number(event.target.value);
          if (Number.isInteger(parsed) && parsed >= FONT_SIZE_MIN && parsed <= FONT_SIZE_MAX && parsed !== value) {
            onChange(parsed);
          }
        }}
        onBlur={commit}
        onKeyDown={(event) => {
          if (event.key === "Enter") commit();
        }}
      />
      <span>pt</span>
    </div>
  );
}

function ColorPicker({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const [open, setOpen] = useState(false);
  const [custom, setCustom] = useState(false);
  const fieldRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (event: globalThis.PointerEvent) => {
      if (event.target instanceof Node && fieldRef.current?.contains(event.target)) return;
      setOpen(false);
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("pointerdown", close);
    window.addEventListener("keydown", closeOnEscape);
    return () => {
      window.removeEventListener("pointerdown", close);
      window.removeEventListener("keydown", closeOnEscape);
    };
  }, [open]);

  const choose = (color: string) => {
    onChange(color);
    setOpen(false);
  };
  const swatch = (color: string, label: string) => (
    <button
      key={`${label}-${color}`}
      type="button"
      className={`palette-swatch${value.toLowerCase() === color.toLowerCase() ? " active" : ""}`}
      style={{ backgroundColor: color }}
      aria-label={`${label} ${color}`}
      title={label}
      onClick={() => choose(color)}
    />
  );

  return (
    <div className="color-field" ref={fieldRef}>
      <div className="color-row">
      <label className="field-label">Color</label>
      <div className="color-options">
        <button
          type="button"
          className="custom-color-control"
          title="More colors"
          aria-label="More colors"
          aria-expanded={open}
          onClick={() => {
            setCustom(false);
            setOpen((current) => !current);
          }}
        >
          <Plus size={13} />
        </button>
      </div>
      </div>
      <div className="quick-colors">
        {QUICK_COLORS.map((color) => (
          <button
            key={color}
            type="button"
            className={`color-swatch${value.toLowerCase() === color ? " active" : ""}`}
            style={{ backgroundColor: color, borderColor: color }}
            aria-label={`Color ${color}`}
            aria-pressed={value.toLowerCase() === color}
            title={color}
            onClick={() => onChange(color)}
          />
        ))}
      </div>
      {open && (
        <div className="color-palette" role="dialog" aria-label="More colors">
          {custom ? (
            <CustomColorPicker value={value} onChange={onChange} onBack={() => setCustom(false)} />
          ) : (
            <>
              <div className="palette-title">Theme Colors</div>
              <div className="palette-grid">
                {THEME_PALETTE.map((row, rowIndex) => row.map((color, columnIndex) => swatch(color, `Theme color ${columnIndex + 1}${rowIndex === 0 ? "" : `, shade ${rowIndex}`}`)))}
              </div>
              <button type="button" className="palette-more" onClick={() => setCustom(true)}>More Colors…</button>
            </>
          )}
        </div>
      )}
    </div>
  );
}

type Hsv = { h: number; s: number; v: number };

function hexToHsv(hex: string): Hsv {
  const r = parseInt(hex.slice(1, 3), 16) / 255;
  const g = parseInt(hex.slice(3, 5), 16) / 255;
  const b = parseInt(hex.slice(5, 7), 16) / 255;
  const max = Math.max(r, g, b);
  const d = max - Math.min(r, g, b);
  let h = 0;
  if (d !== 0) {
    if (max === r) h = ((g - b) / d) % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h = (h * 60 + 360) % 360;
  }
  return { h, s: max === 0 ? 0 : d / max, v: max };
}

function hsvToHex({ h, s, v }: Hsv): string {
  const f = (n: number) => {
    const k = (n + h / 60) % 6;
    return v - v * s * Math.max(0, Math.min(k, 4 - k, 1));
  };
  return `#${[f(5), f(3), f(1)].map((channel) => Math.round(channel * 255).toString(16).padStart(2, "0")).join("")}`;
}

function CustomColorPicker({ value, onChange, onBack }: { value: string; onChange: (value: string) => void; onBack: () => void }) {
  const [hsv, setHsv] = useState<Hsv>(() => hexToHsv(value));
  const [draft, setDraft] = useState(value.slice(1).toUpperCase());
  const hsvRef = useRef(hsv);
  const dragRef = useRef<"area" | "hue" | null>(null);
  const areaRef = useRef<HTMLDivElement>(null);
  const hueRef = useRef<HTMLDivElement>(null);
  const hex = hsvToHex(hsv);

  const apply = (next: Hsv) => {
    hsvRef.current = next;
    setHsv(next);
    setDraft(hsvToHex(next).slice(1).toUpperCase());
  };

  const pick = (kind: "area" | "hue", event: PointerEvent<HTMLDivElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const x = Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width));
    const y = Math.max(0, Math.min(1, (event.clientY - rect.top) / rect.height));
    apply(kind === "area" ? { ...hsvRef.current, s: x, v: 1 - y } : { ...hsvRef.current, h: x * 360 });
  };

  const startDrag = (kind: "area" | "hue") => (event: PointerEvent<HTMLDivElement>) => {
    event.currentTarget.setPointerCapture(event.pointerId);
    dragRef.current = kind;
    pick(kind, event);
  };
  const moveDrag = (kind: "area" | "hue") => (event: PointerEvent<HTMLDivElement>) => {
    if (dragRef.current === kind) pick(kind, event);
  };
  // The color is committed once on release so a drag creates a single undo step.
  const endDrag = () => {
    if (!dragRef.current) return;
    dragRef.current = null;
    onChange(hsvToHex(hsvRef.current));
  };

  const commitDraft = (text: string) => {
    const digits = text.replace("#", "");
    const full = digits.length === 3 ? digits.split("").map((c) => c + c).join("") : digits;
    if (!/^[0-9a-fA-F]{6}$/.test(full)) return false;
    const color = `#${full.toLowerCase()}`;
    hsvRef.current = hexToHsv(color);
    setHsv(hsvRef.current);
    setDraft(full.toUpperCase());
    onChange(color);
    return true;
  };

  return (
    <div className="custom-picker">
      <div
        ref={areaRef}
        className="picker-area"
        style={{ backgroundColor: `hsl(${hsv.h}, 100%, 50%)` }}
        onPointerDown={startDrag("area")}
        onPointerMove={moveDrag("area")}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
      >
        <span className="picker-thumb" style={{ left: `${hsv.s * 100}%`, top: `${(1 - hsv.v) * 100}%` }} />
      </div>
      <div className="picker-controls">
        <span className="picker-preview" style={{ backgroundColor: hex }} />
        <div
          ref={hueRef}
          className="picker-hue"
          onPointerDown={startDrag("hue")}
          onPointerMove={moveDrag("hue")}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
        >
          <span className="picker-thumb" style={{ left: `${(hsv.h / 360) * 100}%`, backgroundColor: `hsl(${hsv.h}, 100%, 50%)` }} />
        </div>
      </div>
      <label className="picker-hex">
        <span>Hex</span>
        <b>#</b>
        <input
          type="text"
          aria-label="Hex color code"
          maxLength={7}
          spellCheck={false}
          value={draft}
          onChange={(event) => {
            setDraft(event.target.value);
            const digits = event.target.value.replace("#", "");
            if (digits.length === 6) commitDraft(digits);
          }}
          onBlur={() => { if (!commitDraft(draft)) setDraft(hex.slice(1).toUpperCase()); }}
          onKeyDown={(event) => { if (event.key === "Enter") event.currentTarget.blur(); }}
        />
      </label>
      <button type="button" className="palette-more" onClick={onBack}>Back to palette</button>
    </div>
  );
}

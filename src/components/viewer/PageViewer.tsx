import { memo, useEffect, useRef, useState, type PointerEvent } from "react";
import { LoaderCircle } from "lucide-react";
import * as pdfjs from "pdfjs-dist";
import { AnnotationLayer } from "../annotations/AnnotationLayer";
import { cropImageStyle, type Point, type RenderedSize, type ResizeBounds } from "../../lib/viewer-utils";
import { isAnnotationDrag, type HighlightResizeHandle } from "../../lib/annotations";
import type { Annotation, ImageAnnotation, PageItem, ToolMode } from "../../types";

export interface PageViewerProps {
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
  onHighlightResizeStart: (pageId: string, id: string, point: Point, handle: HighlightResizeHandle) => void;
  onHighlightResize: (id: string, point: Point) => void;
  onHighlightResizeEnd: (id: string) => void;
  onTextResizeStart: (
    pageId: string,
    id: string,
    point: Point,
    handle: HighlightResizeHandle,
    bounds: ResizeBounds,
  ) => void;
  onTextResize: (id: string, point: Point) => void;
  onTextResizeEnd: (id: string) => void;
  onPenCommit: (pageId: string, points: Point[]) => void;
  selectedAnnotationId: string | null;
  onRenderError: (message: string) => void;
  penThickness?: number;
  penColor?: string;
}

export const PageViewer = memo(function PageViewer({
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
  penThickness,
  penColor,
}: PageViewerProps) {
  const shellRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const textLayerRef = useRef<HTMLDivElement>(null);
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
  const onRenderErrorRef = useRef(onRenderError);
  onRenderErrorRef.current = onRenderError;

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

    const observer = new IntersectionObserver(
      ([entry]) => {
        setInRange(entry.isIntersecting);
      },
      { root: shell.closest(".stage-scroll"), rootMargin: "600px 0px" },
    );
    observer.observe(shell);
    return () => observer.disconnect();
  }, []);

  // Keep displayed canvas style and layout size instantly updated on zoom
  useEffect(() => {
    if (!document) return;
    let active = true;
    document.getPage(page.sourceIndex + 1).then((pdfPage) => {
      if (!active) return;
      const rotation = ((pdfPage.rotate + page.rotation) % 360 + 360) % 360;
      const displayViewport = pdfPage.getViewport({ scale: zoom, rotation });
      setSize((prev) => {
        if (prev && prev.width === displayViewport.width && prev.height === displayViewport.height) {
          return prev;
        }
        return { width: displayViewport.width, height: displayViewport.height };
      });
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
            if (
              !(
                textErr instanceof Error &&
                (textErr.name === "AbortException" || textErr.name === "RenderingCancelledException")
              )
            ) {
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
        if (
          active &&
          !(
            cause instanceof Error &&
            (cause.name === "RenderingCancelledException" || cause.name === "AbortException")
          )
        ) {
          onRenderErrorRef.current(cause instanceof Error ? cause.message : "The PDF page could not be rendered.");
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
  }, [document, page.sourceIndex, page.rotation, renderedZoom, inRange]);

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
      const { rect } = drag;
      const current = {
        x: Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width)),
        y: Math.max(0, Math.min(1, (event.clientY - rect.top) / rect.height)),
      };
      const dx = (current.x - drag.start.x) * rect.width;
      const dy = (current.y - drag.start.y) * rect.height;
      if (!drag.moved && isAnnotationDrag(dx, dy)) drag.moved = true;
      drag.pending = { point: current, shiftKey: event.shiftKey };
      if (drag.frame === null) {
        drag.frame = requestAnimationFrame(() => {
          drag.frame = null;
          const pending = drag.pending;
          drag.pending = null;
          if (pending && annotationDrag.current === drag)
            onAnnotationDrag(page.id, drag.id, pending.point, pending.shiftKey);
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

  const isBackImage = (annotation: Annotation) => annotation.type === "image" && annotation.layer === "back";
  const backImages = annotations.filter(isBackImage) as ImageAnnotation[];
  const overlayStyle = size ? { width: size.width, height: size.height } : undefined;

  const beginAnnotationDrag = (
    id: string,
    event: {
      pointerId: number;
      clientX: number;
      clientY: number;
      currentTarget: Element;
    },
  ) => {
    if (suppressTextClickRef.current) {
      window.clearTimeout(suppressTextClickRef.current.timer);
      suppressTextClickRef.current = null;
    }
    if (tool !== "select") return;
    const layer = event.currentTarget.closest(".annotation-layer") as HTMLDivElement | null;
    if (!layer) return;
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
          <AnnotationLayer
            pageId={page.id}
            annotations={annotations}
            tool={tool}
            zoom={zoom}
            overlayStyle={overlayStyle}
            selectedAnnotationId={selectedAnnotationId}
            movingTextId={movingTextId}
            editingTextId={editingTextId}
            penPreview={penPreview}
            onSelectAnnotation={onSelectAnnotation}
            onPlaceAnnotation={onPlaceAnnotation}
            onStartTextEditing={onStartTextEditing}
            onTextChange={onTextChange}
            onFinishTextEditing={onFinishTextEditing}
            shouldStartTextEditing={shouldStartTextEditing}
            beginAnnotationDrag={beginAnnotationDrag}
            onTextResizeStart={onTextResizeStart}
            onTextResize={onTextResize}
            onTextResizeEnd={onTextResizeEnd}
            onHighlightResizeStart={onHighlightResizeStart}
            onHighlightResize={onHighlightResize}
            onHighlightResizeEnd={onHighlightResizeEnd}
            penThickness={penThickness}
            penColor={penColor}
            handlePointerDown={handlePointerDown}
            handlePointerMove={handlePointerMove}
            handlePointerUp={handlePointerUp}
          />
        )}
      </div>
    </div>
  );
});

import { memo } from "react";
import { TextAnnotationView } from "./TextAnnotationView";
import { HighlightAnnotationView } from "./HighlightAnnotationView";
import { ImageAnnotationView } from "./ImageAnnotationView";
import { hexToRgba } from "../../lib/color-palette";
import type { Annotation, ImageAnnotation, PenAnnotation, ToolMode } from "../../types";
import type { Point, ResizeBounds } from "../../lib/viewer-utils";
import type { HighlightResizeHandle } from "../../lib/annotations";

export interface AnnotationLayerProps {
  pageId: string;
  annotations: Annotation[];
  tool: ToolMode;
  zoom: number;
  overlayStyle?: { width: number; height: number };
  selectedAnnotationId: string | null;
  movingTextId: string | null;
  editingTextId: string | null;
  penPreview: Point[] | null;
  onSelectAnnotation: (pageId: string, id: string) => void;
  onPlaceAnnotation: (pageId: string, point: Point) => void;
  onStartTextEditing: (pageId: string, id: string) => void;
  onTextChange: (pageId: string, id: string, text: string) => void;
  onFinishTextEditing: (id: string) => void;
  shouldStartTextEditing: (id: string) => boolean;
  beginAnnotationDrag: (id: string, event: { pointerId: number; clientX: number; clientY: number; currentTarget: Element }) => void;
  onTextResizeStart: (pageId: string, id: string, point: Point, handle: HighlightResizeHandle, bounds: ResizeBounds) => void;
  onTextResize: (id: string, point: Point) => void;
  onTextResizeEnd: (id: string) => void;
  onHighlightResizeStart: (pageId: string, id: string, point: Point, handle: HighlightResizeHandle) => void;
  onHighlightResize: (id: string, point: Point) => void;
  onHighlightResizeEnd: (id: string) => void;
  handlePointerDown: (event: React.PointerEvent<HTMLDivElement>) => void;
  handlePointerMove: (event: React.PointerEvent<HTMLDivElement>) => void;
  handlePointerUp: () => void;
}

export const AnnotationLayer = memo(function AnnotationLayer({
  pageId,
  annotations,
  tool,
  zoom,
  overlayStyle,
  selectedAnnotationId,
  movingTextId,
  editingTextId,
  penPreview,
  onSelectAnnotation,
  onPlaceAnnotation,
  onStartTextEditing,
  onTextChange,
  onFinishTextEditing,
  shouldStartTextEditing,
  beginAnnotationDrag,
  onTextResizeStart,
  onTextResize,
  onTextResizeEnd,
  onHighlightResizeStart,
  onHighlightResize,
  onHighlightResizeEnd,
  handlePointerDown,
  handlePointerMove,
  handlePointerUp,
}: AnnotationLayerProps) {
  const penAnnotations = annotations.filter((annotation) => annotation.type === "pen") as PenAnnotation[];
  const isBackImage = (annotation: Annotation) => annotation.type === "image" && annotation.layer === "back";
  const backImages = annotations.filter(isBackImage) as ImageAnnotation[];
  const orderedAnnotations = [...backImages, ...annotations.filter((annotation) => !isBackImage(annotation))];

  return (
    <div
      className={`annotation-layer tool-${tool}${movingTextId ? " move-text" : ""}`}
      style={overlayStyle}
      onClick={(event) => {
        const textAnnotationElement =
          event.target instanceof Element ? event.target.closest<HTMLElement>("[data-text-annotation-id]") : null;
        if (textAnnotationElement) {
          const annotationId = textAnnotationElement.dataset.textAnnotationId;
          if (annotationId) {
            onSelectAnnotation(pageId, annotationId);
            const target = event.target instanceof Element ? event.target : null;
            if (target?.closest(".annotation-resize-handle")) return;
            if (tool === "text" && target?.closest(".text-annotation-content") && shouldStartTextEditing(annotationId)) {
              onStartTextEditing(pageId, annotationId);
            }
          }
          return;
        }
        if (tool !== "text") {
          if (editingTextId) onFinishTextEditing(editingTextId);
          return;
        }
        const rect = event.currentTarget.getBoundingClientRect();
        onPlaceAnnotation(pageId, {
          x: Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width)),
          y: Math.max(0, Math.min(1, (event.clientY - rect.top) / rect.height)),
        });
      }}
      onDoubleClick={(event) => {
        let target = event.target instanceof Element ? event.target : null;
        if (target && !target.closest("[data-text-annotation-id]")) {
          target =
            window.document
              .elementsFromPoint(event.clientX, event.clientY)
              .find((element) => element.closest("[data-text-annotation-id]")) ?? target;
        }
        const textAnnotationElement = target?.closest<HTMLElement>("[data-text-annotation-id]");
        const textContent =
          target?.closest(".text-annotation-content") ?? textAnnotationElement?.querySelector(".text-annotation-content");
        const annotationId = textAnnotationElement?.dataset.textAnnotationId;
        if (
          !annotationId ||
          !textContent ||
          target?.closest(".annotation-resize-handle") ||
          target?.closest(".inline-text-editor")
        )
          return;
        onSelectAnnotation(pageId, annotationId);
        if (tool === "select" && shouldStartTextEditing(annotationId)) {
          onStartTextEditing(pageId, annotationId);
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
          return (
            <TextAnnotationView
              key={annotation.id}
              annotation={annotation}
              pageId={pageId}
              zoom={zoom}
              tool={tool}
              isSelected={isSelected}
              isEditing={editingTextId === annotation.id}
              isMoving={movingTextId === annotation.id}
              onSelect={onSelectAnnotation}
              onStartEditing={onStartTextEditing}
              onTextChange={onTextChange}
              onFinishEditing={onFinishTextEditing}
              onDragStart={(id, e) => beginAnnotationDrag(id, e)}
              onResizeStart={onTextResizeStart}
              onResize={onTextResize}
              onResizeEnd={onTextResizeEnd}
              shouldStartTextEditing={shouldStartTextEditing}
            />
          );
        }

        if (annotation.type === "highlight") {
          return (
            <HighlightAnnotationView
              key={annotation.id}
              annotation={annotation}
              pageId={pageId}
              tool={tool}
              isSelected={isSelected}
              onSelect={onSelectAnnotation}
              onDragStart={(id, e) => beginAnnotationDrag(id, e)}
              onResizeStart={onHighlightResizeStart}
              onResize={onHighlightResize}
              onResizeEnd={onHighlightResizeEnd}
            />
          );
        }

        if (annotation.type === "image") {
          return (
            <ImageAnnotationView
              key={annotation.id}
              annotation={annotation}
              pageId={pageId}
              tool={tool}
              isSelected={isSelected}
              onSelect={onSelectAnnotation}
              onDragStart={(id, e) => beginAnnotationDrag(id, e)}
              onResizeStart={onHighlightResizeStart}
              onResize={onHighlightResize}
              onResizeEnd={onHighlightResizeEnd}
            />
          );
        }

        return null;
      })}

      {penAnnotations.length > 0 && (
        <svg
          className="pen-layer"
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          style={{ pointerEvents: "none" }}
        >
          {penAnnotations.map((item) => {
            const isSelected = item.id === selectedAnnotationId;
            return (
              <g
                key={item.id}
                className={`pen-annotation-group${isSelected ? " selected" : ""}`}
                style={{
                  pointerEvents: tool === "select" ? "stroke" : "none",
                  cursor: tool === "select" ? "grab" : "default",
                }}
                onClick={(e) => {
                  if (tool !== "select") return;
                  e.stopPropagation();
                  onSelectAnnotation(pageId, item.id);
                }}
                onPointerDown={(e) => {
                  if (tool !== "select" || e.button !== 0) return;
                  e.stopPropagation();
                  beginAnnotationDrag(item.id, e);
                }}
              >
                {/* Wider hit-target for selection and dragging */}
                <path
                  d={item.points.map((p, i) => `${i === 0 ? "M" : "L"} ${p.x * 100} ${p.y * 100}`).join(" ")}
                  fill="none"
                  stroke="transparent"
                  strokeWidth={Math.max(14, item.thickness + 10)}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  vectorEffect="non-scaling-stroke"
                />
                {/* Selection halo */}
                {isSelected && (
                  <path
                    d={item.points.map((p, i) => `${i === 0 ? "M" : "L"} ${p.x * 100} ${p.y * 100}`).join(" ")}
                    fill="none"
                    stroke="#4774f3"
                    strokeWidth={item.thickness + 4}
                    strokeOpacity={0.45}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    vectorEffect="non-scaling-stroke"
                  />
                )}
                {/* Visible stroke */}
                <path
                  d={item.points.map((p, i) => `${i === 0 ? "M" : "L"} ${p.x * 100} ${p.y * 100}`).join(" ")}
                  fill="none"
                  stroke={hexToRgba(item.color, item.opacity ?? 1)}
                  strokeWidth={item.thickness}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  vectorEffect="non-scaling-stroke"
                />
              </g>
            );
          })}
        </svg>
      )}

      {penPreview && (
        <svg className="pen-layer pen-preview-layer" viewBox="0 0 100 100" preserveAspectRatio="none">
          <path
            d={penPreview.map((p, i) => `${i === 0 ? "M" : "L"} ${p.x * 100} ${p.y * 100}`).join(" ")}
            fill="none"
            stroke="var(--accent-pen, #4774f3)"
            strokeWidth={3}
            strokeLinecap="round"
            strokeLinejoin="round"
            vectorEffect="non-scaling-stroke"
          />
        </svg>
      )}
    </div>
  );
});

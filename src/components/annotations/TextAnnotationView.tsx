import { memo, useEffect, useRef } from "react";
import { ResizeHandle } from "./ResizeHandle";
import type { TextAnnotation, ToolMode } from "../../types";
import type { Point, ResizeBounds } from "../../lib/viewer-utils";
import type { HighlightResizeHandle } from "../../lib/annotations";

export interface TextAnnotationViewProps {
  annotation: TextAnnotation;
  pageId: string;
  zoom: number;
  tool: ToolMode;
  isSelected: boolean;
  isEditing: boolean;
  isMoving: boolean;
  onSelect: (pageId: string, id: string) => void;
  onStartEditing: (pageId: string, id: string) => void;
  onTextChange: (pageId: string, id: string, text: string) => void;
  onFinishEditing: (id: string) => void;
  onDragStart: (id: string, event: { pointerId: number; clientX: number; clientY: number; currentTarget: Element }) => void;
  onResizeStart: (pageId: string, id: string, point: Point, handle: HighlightResizeHandle, bounds: ResizeBounds) => void;
  onResize: (id: string, point: Point) => void;
  onResizeEnd: (id: string) => void;
  shouldStartTextEditing: (id: string) => boolean;
}

export const TextAnnotationView = memo(function TextAnnotationView({
  annotation,
  pageId,
  zoom,
  tool,
  isSelected,
  isEditing,
  isMoving,
  onSelect,
  onStartEditing,
  onTextChange,
  onFinishEditing,
  onDragStart,
  onResizeStart,
  onResize,
  onResizeEnd,
  shouldStartTextEditing,
}: TextAnnotationViewProps) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const isEditingRef = useRef(false);

  const scaledFontSize = Math.max(8, annotation.fontSize * zoom);

  useEffect(() => {
    if (isEditing && !isEditingRef.current && textareaRef.current) {
      textareaRef.current.focus();
      textareaRef.current.select();
    }
    isEditingRef.current = isEditing;
  }, [isEditing]);

  useEffect(() => {
    if (isEditing && textareaRef.current) {
      textareaRef.current.style.height = "auto";
      textareaRef.current.style.height = `${Math.max(textareaRef.current.scrollHeight, 20)}px`;
    }
  }, [isEditing, annotation.text, scaledFontSize]);

  const handles: HighlightResizeHandle[] = [
    "top-left",
    "top-right",
    "bottom-left",
    "bottom-right",
    "top",
    "bottom",
    "left",
    "right",
  ];

  return (
    <div
      ref={containerRef}
      className={`text-annotation${isSelected ? " selected" : ""}${isMoving ? " moving" : ""}${
        annotation.locked ? " locked" : ""
      }`}
      data-text-annotation-id={annotation.id}
      style={{
        left: `${annotation.x * 100}%`,
        top: `${annotation.y * 100}%`,
        width: annotation.boxWidth ? `${annotation.boxWidth * 100}%` : undefined,
        height: annotation.boxHeight ? `${annotation.boxHeight * 100}%` : undefined,
      }}
      onClick={(e) => {
        e.stopPropagation();
        onSelect(pageId, annotation.id);
        if (tool === "text" && !isEditing && shouldStartTextEditing(annotation.id)) {
          onStartEditing(pageId, annotation.id);
        }
      }}
      onDoubleClick={(e) => {
        e.stopPropagation();
        if (!isEditing && shouldStartTextEditing(annotation.id)) {
          onStartEditing(pageId, annotation.id);
        }
      }}
      onPointerDown={(event) => {
        if (isEditing || annotation.locked) return;
        event.stopPropagation();
        onDragStart(annotation.id, event);
      }}
    >
      {isEditing ? (
        <textarea
          ref={textareaRef}
          className="inline-text-editor"
          value={annotation.text}
          style={{
            fontFamily: annotation.font,
            fontSize: `${scaledFontSize}px`,
            color: annotation.color,
            fontWeight: annotation.bold ? "bold" : "normal",
            fontStyle: annotation.italic ? "italic" : "normal",
            lineHeight: 1.25,
            width: annotation.boxWidth ? "100%" : undefined,
          }}
          onChange={(e) => {
            const el = e.target;
            el.style.height = "auto";
            el.style.height = `${el.scrollHeight}px`;
            onTextChange(pageId, annotation.id, el.value);
          }}
          onBlur={() => onFinishEditing(annotation.id)}
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              onFinishEditing(annotation.id);
            }
          }}
          onClick={(e) => e.stopPropagation()}
          onPointerDown={(e) => e.stopPropagation()}
        />
      ) : (
        <div
          className="text-annotation-content"
          style={{
            fontFamily: annotation.font,
            fontSize: `${scaledFontSize}px`,
            color: annotation.color,
            fontWeight: annotation.bold ? "bold" : "normal",
            fontStyle: annotation.italic ? "italic" : "normal",
            lineHeight: 1.25,
          }}
        >
          {annotation.text || " "}
        </div>
      )}

      {isSelected &&
        !isEditing &&
        !annotation.locked &&
        handles.map((handle) => (
          <ResizeHandle
            key={handle}
            shape="text"
            position={handle}
            width={annotation.boxWidth ?? 0.15}
            height={annotation.boxHeight ?? 0.05}
            onResizeStart={(point) => {
              const layer = containerRef.current?.closest(".annotation-layer");
              const bounds = layer
                ? {
                    width: (containerRef.current?.offsetWidth ?? 50) / layer.clientWidth,
                    height: (containerRef.current?.offsetHeight ?? 20) / layer.clientHeight,
                  }
                : { width: 0.15, height: 0.05 };
              onResizeStart(pageId, annotation.id, point, handle, bounds);
            }}
            onResize={(point) => onResize(annotation.id, point)}
            onResizeEnd={() => onResizeEnd(annotation.id)}
          />
        ))}
    </div>
  );
});

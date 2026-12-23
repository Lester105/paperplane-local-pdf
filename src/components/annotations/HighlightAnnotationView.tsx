import { memo } from "react";
import { ResizeHandle } from "./ResizeHandle";
import { hexToRgba } from "../../lib/color-palette";
import type { HighlightAnnotation, ToolMode } from "../../types";
import type { Point } from "../../lib/viewer-utils";
import type { HighlightResizeHandle } from "../../lib/annotations";

export interface HighlightAnnotationViewProps {
  annotation: HighlightAnnotation;
  pageId: string;
  tool: ToolMode;
  isSelected: boolean;
  onSelect: (pageId: string, id: string) => void;
  onDragStart: (id: string, event: { pointerId: number; clientX: number; clientY: number; currentTarget: Element }) => void;
  onResizeStart: (pageId: string, id: string, point: Point, handle: HighlightResizeHandle) => void;
  onResize: (id: string, point: Point) => void;
  onResizeEnd: (id: string) => void;
}

export const HighlightAnnotationView = memo(function HighlightAnnotationView({
  annotation,
  pageId,
  isSelected,
  onSelect,
  onDragStart,
  onResizeStart,
  onResize,
  onResizeEnd,
}: HighlightAnnotationViewProps) {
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
      className={`highlight-annotation${isSelected ? " selected" : ""}${annotation.locked ? " locked" : ""}`}
      data-highlight-id={annotation.id}
      style={{
        left: `${annotation.x * 100}%`,
        top: `${annotation.y * 100}%`,
        width: `${annotation.width * 100}%`,
        height: `${annotation.height * 100}%`,
        backgroundColor: hexToRgba(annotation.color, annotation.opacity ?? 0.35),
      }}
      onClick={(event) => {
        event.stopPropagation();
        onSelect(pageId, annotation.id);
      }}
      onPointerDown={(event) => {
        event.stopPropagation();
        onDragStart(annotation.id, event);
      }}
    >
      {isSelected &&
        !annotation.locked &&
        handles.map((handle) => (
          <ResizeHandle
            key={handle}
            shape="highlight"
            position={handle}
            width={annotation.width}
            height={annotation.height}
            onResizeStart={(point) => onResizeStart(pageId, annotation.id, point, handle)}
            onResize={(point) => onResize(annotation.id, point)}
            onResizeEnd={() => onResizeEnd(annotation.id)}
          />
        ))}
    </div>
  );
});

import { memo } from "react";
import { ResizeHandle } from "./ResizeHandle";
import { cropImageStyle } from "../../lib/viewer-utils";
import type { ImageAnnotation, ToolMode } from "../../types";
import type { Point } from "../../lib/viewer-utils";
import type { HighlightResizeHandle } from "../../lib/annotations";

export interface ImageAnnotationViewProps {
  annotation: ImageAnnotation;
  pageId: string;
  tool: ToolMode;
  isSelected: boolean;
  onSelect: (pageId: string, id: string) => void;
  onDragStart: (id: string, event: { pointerId: number; clientX: number; clientY: number; currentTarget: Element }) => void;
  onResizeStart: (pageId: string, id: string, point: Point, handle: HighlightResizeHandle) => void;
  onResize: (id: string, point: Point) => void;
  onResizeEnd: (id: string) => void;
}

export const ImageAnnotationView = memo(function ImageAnnotationView({
  annotation,
  pageId,
  isSelected,
  onSelect,
  onDragStart,
  onResizeStart,
  onResize,
  onResizeEnd,
}: ImageAnnotationViewProps) {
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
      className={`image-annotation${isSelected ? " selected" : ""}${annotation.locked ? " locked" : ""}`}
      data-image-id={annotation.id}
      style={{
        left: `${annotation.x * 100}%`,
        top: `${annotation.y * 100}%`,
        width: `${annotation.width * 100}%`,
        height: `${annotation.height * 100}%`,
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
      <div className="image-clip">
        <img src={annotation.dataUrl} alt="" draggable={false} style={cropImageStyle(annotation.crop)} />
      </div>
      {isSelected &&
        !annotation.locked &&
        handles.map((handle) => (
          <ResizeHandle
            key={handle}
            shape="image"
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

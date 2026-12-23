import { memo } from "react";
import type { HighlightResizeHandle } from "../../lib/annotations";
import type { Point } from "../../lib/viewer-utils";

export interface ResizeHandleProps {
  position: HighlightResizeHandle;
  shape: "highlight" | "image" | "text";
  width: number;
  height: number;
  onResizeStart: (point: Point) => void;
  onResize: (point: Point) => void;
  onResizeEnd: () => void;
}

export const ResizeHandle = memo(function ResizeHandle({
  position,
  shape,
  width,
  height,
  onResizeStart,
  onResize,
  onResizeEnd,
}: ResizeHandleProps) {
  const isImageEdge = shape === "image" && !position.includes("-");
  const isCorner = position.includes("-");
  const shapeClass = isImageEdge ? "handle-crop" : isCorner ? "handle-corner" : "handle-edge";

  return (
    <div
      className={`annotation-resize-handle handle-${position} ${shapeClass}`}
      data-handle={position}
      data-shape={shape}
      style={{
        "--handle-w": `${width * 100}%`,
        "--handle-h": `${height * 100}%`,
      } as React.CSSProperties}
      onPointerDown={(event) => {
        event.stopPropagation();
        event.preventDefault();
        const target = event.currentTarget;
        target.setPointerCapture(event.pointerId);

        const parentLayer = target.closest(".annotation-layer");
        const getPoint = (e: React.PointerEvent | PointerEvent): Point => {
          if (!parentLayer) return { x: 0, y: 0 };
          const rect = parentLayer.getBoundingClientRect();
          return {
            x: Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)),
            y: Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height)),
          };
        };

        onResizeStart(getPoint(event));

        const handlePointerMove = (e: PointerEvent) => {
          onResize(getPoint(e));
        };

        const handlePointerUp = () => {
          target.removeEventListener("pointermove", handlePointerMove);
          target.removeEventListener("pointerup", handlePointerUp);
          target.removeEventListener("pointercancel", handlePointerUp);
          onResizeEnd();
        };

        target.addEventListener("pointermove", handlePointerMove);
        target.addEventListener("pointerup", handlePointerUp);
        target.addEventListener("pointercancel", handlePointerUp);
      }}
    />
  );
});

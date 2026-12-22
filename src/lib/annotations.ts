import type { Annotation, ImageAnnotation, ImageCrop, TextAnnotation } from "../types";

/**
 * Simplifies a polyline using the Ramer-Douglas-Peucker algorithm.
 * Reduces point count while preserving curve fidelity.
 */
export function simplifyPoints(
  points: Array<{ x: number; y: number }>,
  tolerance = 0.0015,
): Array<{ x: number; y: number }> {
  if (points.length <= 2) return points;

  function getSqDistToSegment(
    p: { x: number; y: number },
    p1: { x: number; y: number },
    p2: { x: number; y: number },
  ) {
    let x = p1.x;
    let y = p1.y;
    let dx = p2.x - x;
    let dy = p2.y - y;

    if (dx !== 0 || dy !== 0) {
      const t = ((p.x - x) * dx + (p.y - y) * dy) / (dx * dx + dy * dy);
      if (t > 1) {
        x = p2.x;
        y = p2.y;
      } else if (t > 0) {
        x += dx * t;
        y += dy * t;
      }
    }

    dx = p.x - x;
    dy = p.y - y;
    return dx * dx + dy * dy;
  }

  const sqTolerance = tolerance * tolerance;

  function rdp(
    pts: Array<{ x: number; y: number }>,
    start: number,
    end: number,
  ): Array<{ x: number; y: number }> {
    let maxSqDist = 0;
    let index = 0;

    for (let i = start + 1; i < end; i++) {
      const sqDist = getSqDistToSegment(pts[i], pts[start], pts[end]);
      if (sqDist > maxSqDist) {
        index = i;
        maxSqDist = sqDist;
      }
    }

    if (maxSqDist > sqTolerance) {
      const left = rdp(pts, start, index);
      const right = rdp(pts, index, end);
      return [...left.slice(0, -1), ...right];
    }
    return [pts[start], pts[end]];
  }

  return rdp(points, 0, points.length - 1);
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export type HighlightResizeHandle = "left" | "right" | "top" | "bottom" | "top-left" | "top-right" | "bottom-left" | "bottom-right";
export type NormalizedPoint = { x: number; y: number };

export function isAnnotationDrag(dx: number, dy: number): boolean {
  return Math.hypot(dx, dy) >= 4;
}

export function constrainTextDragDelta(dx: number, dy: number, shiftKey: boolean): NormalizedPoint {
  if (!shiftKey) return { x: dx, y: dy };
  return Math.abs(dx) >= Math.abs(dy) ? { x: dx, y: 0 } : { x: 0, y: dy };
}

export function moveAnnotation(annotation: Annotation, dx: number, dy: number): Annotation {
  if (annotation.type === "pen") {
    return {
      ...annotation,
      points: annotation.points.map((point) => ({
        x: clamp(point.x + dx, 0, 1),
        y: clamp(point.y + dy, 0, 1),
      })),
    };
  }

  const boxWidth = annotation.type === "text" ? annotation.boxWidth ?? 0 : annotation.width;
  const boxHeight = annotation.type === "text" ? annotation.boxHeight ?? 0 : annotation.height;
  return {
    ...annotation,
    x: clamp(annotation.x + dx, 0, 1 - boxWidth),
    y: clamp(annotation.y + dy, 0, 1 - boxHeight),
  };
}

export function resizeHighlightAnnotation<T extends { x: number; y: number; width: number; height: number }>(
  annotation: T,
  handle: HighlightResizeHandle,
  start: NormalizedPoint,
  end: NormalizedPoint,
): T {
  const minWidth = 0.008;
  const minHeight = 0.008;
  let { x, y, width, height } = annotation;
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const movesLeft = handle.includes("left");
  const movesRight = handle.includes("right");
  const movesTop = handle.includes("top");
  const movesBottom = handle.includes("bottom");

  if (movesLeft) {
    x = Math.max(0, Math.min(annotation.x + annotation.width - minWidth, annotation.x + dx));
    width = annotation.x + annotation.width - x;
  } else if (movesRight) {
    width = Math.max(minWidth, Math.min(1 - annotation.x, annotation.width + dx));
  }

  if (movesTop) {
    y = Math.max(0, Math.min(annotation.y + annotation.height - minHeight, annotation.y + dy));
    height = annotation.y + annotation.height - y;
  } else if (movesBottom) {
    height = Math.max(minHeight, Math.min(1 - annotation.y, annotation.height + dy));
  }

  return { ...annotation, x, y, width, height };
}

export const NO_CROP: ImageCrop = { left: 0, top: 0, right: 0, bottom: 0 };
const MIN_IMAGE_FRAME = 0.02;
const MIN_VISIBLE_FRACTION = 0.05;

/**
 * Image handles: the four edge handles crop the picture (the frame moves, the pixels stay put),
 * the four corner handles resize the whole frame proportionally around the opposite corner.
 */
export function resizeImageAnnotation(
  annotation: ImageAnnotation,
  handle: HighlightResizeHandle,
  start: NormalizedPoint,
  end: NormalizedPoint,
): ImageAnnotation {
  const crop = annotation.crop ?? NO_CROP;
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  let { x, y, width, height } = annotation;

  if (handle.includes("-")) {
    const movesLeft = handle.includes("left");
    const movesTop = handle.includes("top");
    const sx = movesLeft ? -dx : dx;
    const sy = movesTop ? -dy : dy;
    const relative = Math.abs(sx / width) >= Math.abs(sy / height) ? sx / width : sy / height;
    const availableWidth = movesLeft ? x + width : 1 - x;
    const availableHeight = movesTop ? y + height : 1 - y;
    const scale = clamp(
      1 + relative,
      Math.max(MIN_IMAGE_FRAME / width, MIN_IMAGE_FRAME / height),
      Math.min(availableWidth / width, availableHeight / height),
    );
    const nextWidth = width * scale;
    const nextHeight = height * scale;
    if (movesLeft) x = x + width - nextWidth;
    if (movesTop) y = y + height - nextHeight;
    return { ...annotation, x, y, width: nextWidth, height: nextHeight };
  }

  const fullWidth = width / (1 - crop.left - crop.right);
  const fullHeight = height / (1 - crop.top - crop.bottom);
  const next = { ...crop };
  const right = x + width;
  const bottom = y + height;

  if (handle === "left") {
    const edge = clamp(x + dx, Math.max(0, x - crop.left * fullWidth), right - MIN_VISIBLE_FRACTION * fullWidth);
    next.left = Math.max(0, crop.left + (edge - x) / fullWidth);
    x = edge;
    width = right - edge;
  } else if (handle === "right") {
    const edge = clamp(right + dx, x + MIN_VISIBLE_FRACTION * fullWidth, Math.min(1, right + crop.right * fullWidth));
    next.right = Math.max(0, crop.right - (edge - right) / fullWidth);
    width = edge - x;
  } else if (handle === "top") {
    const edge = clamp(y + dy, Math.max(0, y - crop.top * fullHeight), bottom - MIN_VISIBLE_FRACTION * fullHeight);
    next.top = Math.max(0, crop.top + (edge - y) / fullHeight);
    y = edge;
    height = bottom - edge;
  } else {
    const edge = clamp(bottom + dy, y + MIN_VISIBLE_FRACTION * fullHeight, Math.min(1, bottom + crop.bottom * fullHeight));
    next.bottom = Math.max(0, crop.bottom - (edge - bottom) / fullHeight);
    height = edge - y;
  }

  return { ...annotation, x, y, width, height, crop: next };
}

export function resizeTextAnnotation(
  annotation: TextAnnotation,
  handle: HighlightResizeHandle,
  start: NormalizedPoint,
  end: NormalizedPoint,
  initialWidth: number,
  initialHeight: number,
): TextAnnotation {
  const minWidth = 0.02;
  const minHeight = 0.02;
  let { x, y } = annotation;
  let width = annotation.boxWidth ?? initialWidth;
  let height = annotation.boxHeight ?? initialHeight;
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const movesLeft = handle.includes("left");
  const movesRight = handle.includes("right");
  const movesTop = handle.includes("top");
  const movesBottom = handle.includes("bottom");

  if (movesLeft) {
    const right = x + width;
    x = clamp(x + dx, 0, right - minWidth);
    width = right - x;
  } else if (movesRight) {
    width = clamp(width + dx, minWidth, 1 - x);
  }

  if (movesTop) {
    const bottom = y + height;
    y = clamp(y + dy, 0, bottom - minHeight);
    height = bottom - y;
  } else if (movesBottom) {
    height = clamp(height + dy, minHeight, 1 - y);
  }

  return { ...annotation, x, y, boxWidth: width, boxHeight: height };
}

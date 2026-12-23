import { describe, expect, it } from "vitest";
import {
  clearAnnotations,
  constrainTextDragDelta,
  eraseAnnotationById,
  eraseAnnotationsAtPoint,
  isAnnotationDrag,
  isPointInAnnotation,
  moveAnnotation,
  resizeHighlightAnnotation,
  resizeImageAnnotation,
  resizeTextAnnotation,
  simplifyPoints,
} from "./annotations";
import type { Annotation, HighlightAnnotation, ImageAnnotation, PenAnnotation, TextAnnotation } from "../types";

describe("moveAnnotation", () => {
  it("distinguishes plain click jitter from an intentional box drag", () => {
    expect(isAnnotationDrag(1, 1)).toBe(false);
    expect(isAnnotationDrag(4, 0)).toBe(true);
    expect(isAnnotationDrag(0, -5)).toBe(true);
  });

  it("constrains Shift-drag to the dominant axis", () => {
    expect(constrainTextDragDelta(0.2, 0.1, true)).toEqual({ x: 0.2, y: 0 });
    expect(constrainTextDragDelta(0.1, -0.2, true)).toEqual({ x: 0, y: -0.2 });
    expect(constrainTextDragDelta(0.2, 0.1, false)).toEqual({ x: 0.2, y: 0.1 });
  });

  it("moves text while keeping the original annotation unchanged", () => {
    const text: Annotation = {
      id: "text",
      type: "text",
      x: 0.25,
      y: 0.4,
      text: "Note",
      font: "Helvetica",
      fontSize: 16,
      color: "#20242b",
      bold: true,
    };

    expect(moveAnnotation(text, 0.1, -0.15)).toMatchObject({ x: 0.35, y: 0.25, bold: true });
    expect(text).toMatchObject({ x: 0.25, y: 0.4 });
  });

  it("keeps a moved highlight fully inside the page", () => {
    const highlight: HighlightAnnotation = {
      id: "highlight",
      type: "highlight",
      x: 0.2,
      y: 0.3,
      width: 0.25,
      height: 0.1,
      color: "#ffdb66",
    };

    expect(moveAnnotation(highlight, 0.9, 0.9)).toMatchObject({ x: 0.75, y: 0.9 });
  });

  it("moves each pen point and clamps it to the page", () => {
    const pen: Annotation = {
      id: "pen",
      type: "pen",
      x: 0,
      y: 0,
      points: [{ x: 0.2, y: 0.8 }, { x: 0.95, y: 0.9 }],
      color: "#315ee8",
      thickness: 2.4,
    };

    expect(moveAnnotation(pen, 0.2, 0.3)).toMatchObject({
      points: [{ x: 0.4, y: 1 }, { x: 1, y: 1 }],
    });
  });

  it.each([
    ["left", { x: 0.2, y: 0.3 }, { x: 0.1, y: 0.3 }, { x: 0.1, y: 0.2, width: 0.4, height: 0.2 }],
    ["right", { x: 0.5, y: 0.3 }, { x: 0.6, y: 0.3 }, { x: 0.2, y: 0.2, width: 0.4, height: 0.2 }],
    ["top", { x: 0.35, y: 0.2 }, { x: 0.35, y: 0.1 }, { x: 0.2, y: 0.1, width: 0.3, height: 0.3 }],
    ["bottom", { x: 0.35, y: 0.4 }, { x: 0.35, y: 0.5 }, { x: 0.2, y: 0.2, width: 0.3, height: 0.3 }],
  ] as const)("resizes the %s edge independently", (handle, start, end, expected) => {
    const highlight: HighlightAnnotation = {
      id: "highlight",
      type: "highlight",
      x: 0.2,
      y: 0.2,
      width: 0.3,
      height: 0.2,
      color: "#ffdb66",
    };

    const resized = resizeHighlightAnnotation(highlight, handle, start, end);

    expect(resized.x).toBeCloseTo(expected.x);
    expect(resized.y).toBeCloseTo(expected.y);
    expect(resized.width).toBeCloseTo(expected.width);
    expect(resized.height).toBeCloseTo(expected.height);
  });

  it("resizes both dimensions from a corner and clamps to the page", () => {
    const highlight: HighlightAnnotation = {
      id: "highlight",
      type: "highlight",
      x: 0.2,
      y: 0.2,
      width: 0.3,
      height: 0.2,
      color: "#ffdb66",
    };

    expect(resizeHighlightAnnotation(highlight, "bottom-right", { x: 0.5, y: 0.4 }, { x: 1.1, y: 1.1 }))
      .toMatchObject({ x: 0.2, y: 0.2, width: 0.8, height: 0.8 });
  });

  it.each([
    ["left", { x: 0.2, y: 0.3 }, { x: 0.1, y: 0.3 }, { x: 0.1, y: 0.2, boxWidth: 0.4, boxHeight: 0.2 }],
    ["right", { x: 0.5, y: 0.3 }, { x: 0.6, y: 0.3 }, { x: 0.2, y: 0.2, boxWidth: 0.4, boxHeight: 0.2 }],
    ["top", { x: 0.35, y: 0.2 }, { x: 0.35, y: 0.1 }, { x: 0.2, y: 0.1, boxWidth: 0.3, boxHeight: 0.3 }],
    ["bottom", { x: 0.35, y: 0.4 }, { x: 0.35, y: 0.5 }, { x: 0.2, y: 0.2, boxWidth: 0.3, boxHeight: 0.3 }],
  ] as const)("resizes a text box from the %s edge", (handle, start, end, expected) => {
    const text: TextAnnotation = {
      id: "text",
      type: "text",
      x: 0.2,
      y: 0.2,
      text: "Wrapped text",
      font: "Helvetica",
      fontSize: 16,
      color: "#20242b",
      boxWidth: 0.3,
      boxHeight: 0.2,
    };

    const resized = resizeTextAnnotation(text, handle, start, end, 0.3, 0.2);

    expect(resized.x).toBeCloseTo(expected.x);
    expect(resized.y).toBeCloseTo(expected.y);
    expect(resized.boxWidth).toBeCloseTo(expected.boxWidth);
    expect(resized.boxHeight).toBeCloseTo(expected.boxHeight);
  });

  it.each([
    ["top-left", { x: 0.2, y: 0.2 }, { x: 0.1, y: 0.1 }, { x: 0.1, y: 0.1, boxWidth: 0.4, boxHeight: 0.3 }],
    ["top-right", { x: 0.5, y: 0.2 }, { x: 0.6, y: 0.1 }, { x: 0.2, y: 0.1, boxWidth: 0.4, boxHeight: 0.3 }],
    ["bottom-left", { x: 0.2, y: 0.4 }, { x: 0.1, y: 0.5 }, { x: 0.1, y: 0.2, boxWidth: 0.4, boxHeight: 0.3 }],
    ["bottom-right", { x: 0.5, y: 0.4 }, { x: 0.6, y: 0.5 }, { x: 0.2, y: 0.2, boxWidth: 0.4, boxHeight: 0.3 }],
  ] as const)("resizes a text box from the %s corner", (handle, start, end, expected) => {
    const text: TextAnnotation = {
      id: "text",
      type: "text",
      x: 0.2,
      y: 0.2,
      text: "Wrapped text",
      font: "Helvetica",
      fontSize: 16,
      color: "#20242b",
      boxWidth: 0.3,
      boxHeight: 0.2,
    };

    const resized = resizeTextAnnotation(text, handle, start, end, 0.3, 0.2);

    expect(resized.x).toBeCloseTo(expected.x);
    expect(resized.y).toBeCloseTo(expected.y);
    expect(resized.boxWidth).toBeCloseTo(expected.boxWidth);
    expect(resized.boxHeight).toBeCloseTo(expected.boxHeight);
  });

  it("uses measured size for legacy text boxes and clamps corner resize to page bounds", () => {
    const text: TextAnnotation = {
      id: "text",
      type: "text",
      x: 0.7,
      y: 0.7,
      text: "Legacy text",
      font: "Helvetica",
      fontSize: 16,
      color: "#20242b",
    };

    const resized = resizeTextAnnotation(text, "bottom-right", { x: 0.9, y: 0.9 }, { x: 1.3, y: 1.3 }, 0.2, 0.2);
    expect(resized.x).toBeCloseTo(0.7);
    expect(resized.y).toBeCloseTo(0.7);
    expect(resized.boxWidth).toBeCloseTo(0.3);
    expect(resized.boxHeight).toBeCloseTo(0.3);
  });

  it("preserves sub-pixel drag deltas for immediate resizing", () => {
    const text: TextAnnotation = {
      id: "text",
      type: "text",
      x: 0.2,
      y: 0.2,
      text: "Wrapped text",
      font: "Helvetica",
      fontSize: 16,
      color: "#20242b",
      boxWidth: 0.3,
      boxHeight: 0.2,
    };

    const resized = resizeTextAnnotation(
      text,
      "right",
      { x: 0.5, y: 0.3 },
      { x: 0.5005, y: 0.3 },
      0.3,
      0.2,
    );

    expect(resized.boxWidth).toBeCloseTo(0.3005, 5);
  });
});

describe("resizeImageAnnotation", () => {
  const image: ImageAnnotation = {
    id: "i", type: "image", x: 0.2, y: 0.2, width: 0.4, height: 0.2,
    dataUrl: "", format: "png", layer: "front",
  };

  it("crops from an edge handle without changing the other edges", () => {
    const cropped = resizeImageAnnotation(image, "right", { x: 0.6, y: 0.3 }, { x: 0.5, y: 0.3 });
    expect(cropped.x).toBeCloseTo(0.2);
    expect(cropped.width).toBeCloseTo(0.3);
    expect(cropped.height).toBeCloseTo(0.2);
    expect(cropped.crop?.right).toBeCloseTo(0.25);
    expect(cropped.crop?.left).toBe(0);
  });

  it("keeps the picture pixels fixed when cropping the left edge", () => {
    const cropped = resizeImageAnnotation(image, "left", { x: 0.2, y: 0.3 }, { x: 0.3, y: 0.3 });
    expect(cropped.x).toBeCloseTo(0.3);
    expect(cropped.width).toBeCloseTo(0.3);
    expect(cropped.crop?.left).toBeCloseTo(0.25);
  });

  it("restores hidden area when an edge is dragged back out, never past the original picture", () => {
    const cropped = resizeImageAnnotation(image, "right", { x: 0.6, y: 0.3 }, { x: 0.5, y: 0.3 });
    const restored = resizeImageAnnotation(cropped, "right", { x: 0.5, y: 0.3 }, { x: 0.95, y: 0.3 });
    expect(restored.width).toBeCloseTo(0.4);
    expect(restored.crop?.right).toBeCloseTo(0);
  });

  it("scales proportionally from a corner handle around the opposite corner", () => {
    const resized = resizeImageAnnotation(image, "bottom-right", { x: 0.6, y: 0.4 }, { x: 0.8, y: 0.4 });
    expect(resized.x).toBeCloseTo(0.2);
    expect(resized.y).toBeCloseTo(0.2);
    expect(resized.width / resized.height).toBeCloseTo(2);
    expect(resized.width).toBeCloseTo(0.6);
  });

  it("keeps a top-left corner resize anchored to the bottom-right corner and inside the page", () => {
    const resized = resizeImageAnnotation(image, "top-left", { x: 0.2, y: 0.2 }, { x: -1, y: -1 });
    expect(resized.x + resized.width).toBeCloseTo(0.6);
    expect(resized.y + resized.height).toBeCloseTo(0.4);
    expect(resized.x).toBeGreaterThanOrEqual(0);
    expect(resized.y).toBeGreaterThanOrEqual(0);
  });

  it("does not let a crop collapse the picture", () => {
    const cropped = resizeImageAnnotation(image, "right", { x: 0.6, y: 0.3 }, { x: -1, y: 0.3 });
    expect(cropped.width).toBeGreaterThan(0);
  });
});

describe("simplifyPoints", () => {
  it("returns small arrays unchanged", () => {
    const pts = [{ x: 0, y: 0 }, { x: 1, y: 1 }];
    expect(simplifyPoints(pts)).toEqual(pts);
  });

  it("removes redundant collinear points", () => {
    const pts = [
      { x: 0, y: 0 },
      { x: 0.25, y: 0.25 },
      { x: 0.5, y: 0.5 },
      { x: 0.75, y: 0.75 },
      { x: 1, y: 1 },
    ];
    const simplified = simplifyPoints(pts, 0.001);
    expect(simplified).toEqual([{ x: 0, y: 0 }, { x: 1, y: 1 }]);
  });

  it("preserves important corner points", () => {
    const pts = [
      { x: 0, y: 0 },
      { x: 0.5, y: 0.5 },
      { x: 1, y: 0 },
    ];
    const simplified = simplifyPoints(pts, 0.01);
    expect(simplified.length).toBe(3);
  });
});

describe("eraser functions", () => {
  const pen: PenAnnotation = {
    id: "pen-1",
    type: "pen",
    x: 0,
    y: 0,
    points: [
      { x: 0.1, y: 0.1 },
      { x: 0.2, y: 0.2 },
      { x: 0.3, y: 0.3 },
    ],
    color: "#ff0000",
    thickness: 4,
  };

  const highlight: HighlightAnnotation = {
    id: "hl-1",
    type: "highlight",
    x: 0.5,
    y: 0.5,
    width: 0.2,
    height: 0.1,
    color: "#ffff00",
  };

  const text: TextAnnotation = {
    id: "text-1",
    type: "text",
    x: 0.7,
    y: 0.1,
    text: "Sample note",
    font: "Helvetica",
    fontSize: 16,
    color: "#000000",
    boxWidth: 0.2,
    boxHeight: 0.05,
  };

  const image: ImageAnnotation = {
    id: "img-1",
    type: "image",
    x: 0.1,
    y: 0.6,
    width: 0.3,
    height: 0.3,
    dataUrl: "data:image/png;base64,abc",
    format: "png",
    layer: "front",
  };

  it("detects points intersecting pen strokes", () => {
    expect(isPointInAnnotation(pen, { x: 0.15, y: 0.15 })).toBe(true);
    expect(isPointInAnnotation(pen, { x: 0.8, y: 0.8 })).toBe(false);
  });

  it("detects points intersecting highlight bounding boxes", () => {
    expect(isPointInAnnotation(highlight, { x: 0.55, y: 0.55 })).toBe(true);
    expect(isPointInAnnotation(highlight, { x: 0.1, y: 0.1 })).toBe(false);
  });

  it("detects points intersecting text annotations", () => {
    expect(isPointInAnnotation(text, { x: 0.75, y: 0.12 })).toBe(true);
    expect(isPointInAnnotation(text, { x: 0.4, y: 0.4 })).toBe(false);
  });

  it("detects points intersecting image annotations", () => {
    expect(isPointInAnnotation(image, { x: 0.2, y: 0.7 })).toBe(true);
    expect(isPointInAnnotation(image, { x: 0.9, y: 0.9 })).toBe(false);
  });

  it("erases all annotations intersecting a point and preserves others", () => {
    const list: Annotation[] = [pen, highlight, text, image];
    const { remaining, erasedIds } = eraseAnnotationsAtPoint(list, { x: 0.15, y: 0.15 });

    expect(erasedIds).toContain("pen-1");
    expect(remaining.find((a) => a.id === "pen-1")).toBeUndefined();
    expect(remaining.length).toBe(3);
  });

  it("erases annotation by id", () => {
    const list: Annotation[] = [pen, highlight];
    const result = eraseAnnotationById(list, "hl-1");
    expect(result.length).toBe(1);
    expect(result[0].id).toBe("pen-1");
  });

  it("clears annotations by type or all", () => {
    const list: Annotation[] = [pen, highlight, text];
    expect(clearAnnotations(list, "all")).toEqual([]);
    expect(clearAnnotations(list, "pen")).toEqual([highlight, text]);
    expect(clearAnnotations(list, "highlight")).toEqual([pen, text]);
  });
});

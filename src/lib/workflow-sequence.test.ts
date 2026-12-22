import { describe, expect, it } from "vitest";
import { PDFDocument } from "pdf-lib";
import {
  createPageItems,
  exportPdf,
  mergePdfs,
} from "./pdf";
import {
  constrainTextDragDelta,
  moveAnnotation,
  resizeHighlightAnnotation,
  resizeImageAnnotation,
  resizeTextAnnotation,
  simplifyPoints,
} from "./annotations";
import type { Annotation, AnnotationMap, ImageAnnotation, PageItem } from "../types";

interface EditSnapshot {
  pages: PageItem[];
  annotations: AnnotationMap;
  selectedPageId: string | null;
  selectedAnnotationId: string | null;
}

// Helper to generate a test PDF with distinct page sizes and text markers
async function generateTestPdf(
  pageConfigs: Array<{ width: number; height: number; title: string }>,
): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  for (const config of pageConfigs) {
    const page = doc.addPage([config.width, config.height]);
    page.drawText(config.title, { x: 50, y: config.height - 50, size: 24 });
  }
  return await doc.save();
}

// 1x1 transparent PNG data URI for image annotation testing
const SAMPLE_IMAGE_PNG =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";

describe("Full Workflow & Sequence Test Suite", () => {
  describe("Sequence 1: Multi-Document Merge -> Reorder -> Multi-Angle Rotation -> Duplicate -> Export", () => {
    it("executes the entire document restructuring sequence accurately", async () => {
      // 1. Create Document A (3 pages) & Document B (2 pages)
      const docABytes = await generateTestPdf([
        { width: 600, height: 800, title: "Doc A - Page 1" },
        { width: 600, height: 800, title: "Doc A - Page 2" },
        { width: 600, height: 800, title: "Doc A - Page 3" },
      ]);
      const docBBytes = await generateTestPdf([
        { width: 500, height: 700, title: "Doc B - Page 1" },
        { width: 500, height: 700, title: "Doc B - Page 2" },
      ]);

      // 2. Merge Documents into a 5-page master PDF
      const mergedBytes = await mergePdfs(docABytes, docBBytes);
      const mergedDoc = await PDFDocument.load(mergedBytes);
      expect(mergedDoc.getPageCount()).toBe(5);

      // 3. Create PageItem models
      let pages = createPageItems(5);
      expect(pages).toHaveLength(5);

      // 4. Reverse the order of pages [4, 3, 2, 1, 0]
      pages = [...pages].reverse();
      expect(pages.map((p) => p.sourceIndex)).toEqual([4, 3, 2, 1, 0]);

      // 5. Apply multi-angle staggered rotations: 90°, 180°, 270°, 0°, 90°
      pages[0].rotation = 90;
      pages[1].rotation = 180;
      pages[2].rotation = 270;
      pages[3].rotation = 0;
      pages[4].rotation = 90;

      // 6. Duplicate the middle page (index 2) and insert it at index 3
      const duplicatePage: PageItem = {
        id: crypto.randomUUID(),
        sourceIndex: pages[2].sourceIndex,
        rotation: pages[2].rotation,
      };
      pages.splice(3, 0, duplicatePage);
      expect(pages).toHaveLength(6);

      // 7. Delete the first page
      pages.shift();
      expect(pages).toHaveLength(5);

      // 8. Add annotations to the duplicated page and the last page
      const annotations: AnnotationMap = {
        [pages[2].id]: [
          {
            id: "text-dup",
            type: "text",
            x: 0.1,
            y: 0.1,
            text: "Duplicated Page Annotation",
            font: "Courier",
            fontSize: 20,
            color: "#00aa44",
            bold: true,
            italic: true,
          },
        ],
        [pages[4].id]: [
          {
            id: "hl-last",
            type: "highlight",
            x: 0.2,
            y: 0.4,
            width: 0.5,
            height: 0.1,
            color: "#ff9900",
            opacity: 0.5,
          },
        ],
      };

      // 9. Export customized PDF
      const exportedBytes = await exportPdf(mergedBytes, pages, annotations);
      expect(exportedBytes).toBeInstanceOf(Uint8Array);

      // 10. Load and verify exported PDF structure
      const exportedDoc = await PDFDocument.load(exportedBytes);
      expect(exportedDoc.getPageCount()).toBe(5);
      expect(exportedDoc.getPage(0).getRotation().angle).toBe(180);
      expect(exportedDoc.getPage(1).getRotation().angle).toBe(270);
      expect(exportedDoc.getPage(2).getRotation().angle).toBe(270);
      expect(exportedDoc.getPage(3).getRotation().angle).toBe(0);
      expect(exportedDoc.getPage(4).getRotation().angle).toBe(90);
    });
  });

  describe("Sequence 2: Full Annotation Lifecycle (Create -> Resize -> Simplify -> Crop -> Layer -> Export)", () => {
    it("handles full lifecycle of text, highlight, pen, and front/back image stamps", async () => {
      const basePdf = await generateTestPdf([{ width: 612, height: 792, title: "Lifecycle Test" }]);
      const pages = createPageItems(1);
      const pageId = pages[0].id;

      // 1. Text Annotation: Create and Resize
      const textAnn: Annotation = {
        id: "txt-1",
        type: "text",
        x: 0.1,
        y: 0.1,
        text: "Line 1\nLine 2",
        font: "TimesRoman",
        fontSize: 14,
        color: "#111111",
        boxWidth: 0.3,
        boxHeight: 0.15,
      };

      const resizedText = resizeTextAnnotation(
        textAnn,
        "bottom-right",
        { x: 0.4, y: 0.25 },
        { x: 0.6, y: 0.4 },
        0.3,
        0.15,
      );
      expect(resizedText.boxWidth).toBeCloseTo(0.5, 2);
      expect(resizedText.boxHeight).toBeCloseTo(0.3, 2);

      // 2. Highlight Annotation: Create and Resize
      const highlightAnn: Annotation = {
        id: "hl-1",
        type: "highlight",
        x: 0.1,
        y: 0.5,
        width: 0.2,
        height: 0.05,
        color: "#ffff00",
        opacity: 0.4,
      };

      const resizedHighlight = resizeHighlightAnnotation(
        highlightAnn,
        "right",
        { x: 0.3, y: 0.525 },
        { x: 0.6, y: 0.525 },
      );
      expect(resizedHighlight.width).toBeCloseTo(0.5, 2);

      // 3. Pen Annotation: Complex stroke with RDP simplification
      const rawPenPoints = [
        { x: 0.1, y: 0.8 },
        { x: 0.101, y: 0.801 },
        { x: 0.102, y: 0.802 }, // Jitter points on same line
        { x: 0.2, y: 0.9 },
        { x: 0.3, y: 0.75 },
        { x: 0.4, y: 0.85 },
      ];
      const simplifiedPoints = simplifyPoints(rawPenPoints, 0.005);
      expect(simplifiedPoints.length).toBeLessThan(rawPenPoints.length);
      expect(simplifiedPoints[0]).toEqual(rawPenPoints[0]);
      expect(simplifiedPoints[simplifiedPoints.length - 1]).toEqual(rawPenPoints[rawPenPoints.length - 1]);

      const penAnn: Annotation = {
        id: "pen-1",
        type: "pen",
        x: 0,
        y: 0,
        points: simplifiedPoints,
        color: "#2563eb",
        thickness: 3,
        opacity: 0.9,
      };

      // 4. Image Annotations: Back Layer (Watermark) & Front Layer (Stamp with Crop)
      const backImageAnn: ImageAnnotation = {
        id: "img-back",
        type: "image",
        x: 0.2,
        y: 0.2,
        width: 0.6,
        height: 0.6,
        dataUrl: SAMPLE_IMAGE_PNG,
        format: "png",
        layer: "back",
        locked: true,
      };

      const frontImageAnn: ImageAnnotation = {
        id: "img-front",
        type: "image",
        x: 0.6,
        y: 0.7,
        width: 0.25,
        height: 0.2,
        dataUrl: SAMPLE_IMAGE_PNG,
        format: "png",
        layer: "front",
        crop: { top: 0.1, right: 0.1, bottom: 0.1, left: 0.1 },
      };

      const croppedFront = resizeImageAnnotation(
        frontImageAnn,
        "top",
        { x: 0.6, y: 0.7 },
        { x: 0.6, y: 0.72 },
      );
      expect(croppedFront.crop?.top).toBeGreaterThan(0.1);

      // 5. Export document containing all annotation types
      const annotations: AnnotationMap = {
        [pageId]: [backImageAnn, resizedText, resizedHighlight, penAnn, croppedFront],
      };

      const exportedBytes = await exportPdf(basePdf, pages, annotations);
      expect(exportedBytes).toBeInstanceOf(Uint8Array);

      const exportedDoc = await PDFDocument.load(exportedBytes);
      expect(exportedDoc.getPageCount()).toBe(1);
    });
  });

  describe("Sequence 3: Snapshot-Based Undo / Redo History Flow", () => {
    it("correctly models sequential history, branch truncation, and immutable state restores", () => {
      // Helper function matching the app's snapshot cloning
      function cloneSnapshot(snapshot: EditSnapshot): EditSnapshot {
        return {
          pages: [...snapshot.pages],
          annotations: Object.fromEntries(
            Object.entries(snapshot.annotations).map(([k, v]) => [k, [...(v ?? [])]]),
          ),
          selectedPageId: snapshot.selectedPageId,
          selectedAnnotationId: snapshot.selectedAnnotationId,
        };
      }

      // Initial State
      const initialPages = createPageItems(2);
      let currentSnapshot: EditSnapshot = {
        pages: initialPages,
        annotations: {},
        selectedPageId: initialPages[0].id,
        selectedAnnotationId: null,
      };

      const undoStack: EditSnapshot[] = [];
      const redoStack: EditSnapshot[] = [];

      function recordAction(newSnapshot: EditSnapshot) {
        undoStack.push(cloneSnapshot(currentSnapshot));
        redoStack.length = 0; // Truncate redo history on new action
        currentSnapshot = cloneSnapshot(newSnapshot);
      }

      function undo() {
        if (undoStack.length === 0) return;
        const prev = undoStack.pop()!;
        redoStack.push(cloneSnapshot(currentSnapshot));
        currentSnapshot = cloneSnapshot(prev);
      }

      function redo() {
        if (redoStack.length === 0) return;
        const next = redoStack.pop()!;
        undoStack.push(cloneSnapshot(currentSnapshot));
        currentSnapshot = cloneSnapshot(next);
      }

      // Step 1: Add Text Annotation
      const textAnn: Annotation = {
        id: "a1",
        type: "text",
        x: 0.2,
        y: 0.2,
        text: "Step 1",
        font: "Helvetica",
        fontSize: 16,
        color: "#000",
      };
      recordAction({
        ...currentSnapshot,
        annotations: { [initialPages[0].id]: [textAnn] },
        selectedAnnotationId: "a1",
      });
      expect(currentSnapshot.annotations[initialPages[0].id]).toHaveLength(1);

      // Step 2: Rotate Page 0 by 90 deg
      const updatedPages = [...currentSnapshot.pages];
      updatedPages[0] = { ...updatedPages[0], rotation: 90 };
      recordAction({
        ...currentSnapshot,
        pages: updatedPages,
      });
      expect(currentSnapshot.pages[0].rotation).toBe(90);

      // Step 3: Add Highlight Annotation
      const hlAnn: Annotation = {
        id: "a2",
        type: "highlight",
        x: 0.3,
        y: 0.3,
        width: 0.2,
        height: 0.1,
        color: "#ffff00",
      };
      recordAction({
        ...currentSnapshot,
        annotations: {
          ...currentSnapshot.annotations,
          [initialPages[0].id]: [...currentSnapshot.annotations[initialPages[0].id], hlAnn],
        },
        selectedAnnotationId: "a2",
      });
      expect(currentSnapshot.annotations[initialPages[0].id]).toHaveLength(2);

      // Test Undo Sequence: Undo twice (reverts Step 3 and Step 2)
      undo(); // Undo Step 3
      expect(currentSnapshot.annotations[initialPages[0].id]).toHaveLength(1);
      expect(currentSnapshot.pages[0].rotation).toBe(90);

      undo(); // Undo Step 2
      expect(currentSnapshot.pages[0].rotation).toBe(0);
      expect(currentSnapshot.annotations[initialPages[0].id]).toHaveLength(1);

      // Test Redo Sequence: Redo once (reapplies Step 2)
      redo(); // Redo Step 2
      expect(currentSnapshot.pages[0].rotation).toBe(90);

      // Test Branching: Perform new action while redo stack exists
      const penAnn: Annotation = {
        id: "a3",
        type: "pen",
        x: 0,
        y: 0,
        points: [{ x: 0, y: 0 }, { x: 1, y: 1 }],
        color: "#f00",
        thickness: 2,
      };
      recordAction({
        ...currentSnapshot,
        annotations: {
          ...currentSnapshot.annotations,
          [initialPages[0].id]: [...currentSnapshot.annotations[initialPages[0].id], penAnn],
        },
      });

      // Redo stack should now be purged
      expect(redoStack).toHaveLength(0);
      expect(currentSnapshot.annotations[initialPages[0].id]).toHaveLength(2);
      expect(currentSnapshot.annotations[initialPages[0].id][1].id).toBe("a3");
    });
  });

  describe("Sequence 4: Precision Arrow-Key Nudging and Shift-Axis Constraints", () => {
    it("moves annotations by exact relative delta and clamps to document boundary", () => {
      const text: Annotation = {
        id: "nudge-text",
        type: "text",
        x: 0.5,
        y: 0.5,
        text: "Nudge Me",
        font: "Helvetica",
        fontSize: 16,
        color: "#000",
      };

      // 1px nudge in normalized coordinates (~0.001)
      const nudgedRight = moveAnnotation(text, 0.001, 0);
      expect(nudgedRight.x).toBeCloseTo(0.501, 3);
      expect(nudgedRight.y).toBeCloseTo(0.5, 3);

      // 10px shift nudge
      const nudgedDown = moveAnnotation(text, 0, 0.01);
      expect(nudgedDown.x).toBeCloseTo(0.5, 3);
      expect(nudgedDown.y).toBeCloseTo(0.51, 3);

      // Clamping near top-left boundary
      const clampedTopLeft = moveAnnotation(text, -0.6, -0.6);
      expect(clampedTopLeft.x).toBe(0);
      expect(clampedTopLeft.y).toBe(0);

      // Shift constraint preserves dominant drag axis
      const dominantX = constrainTextDragDelta(0.05, 0.01, true);
      expect(dominantX).toEqual({ x: 0.05, y: 0 });

      const dominantY = constrainTextDragDelta(0.01, 0.08, true);
      expect(dominantY).toEqual({ x: 0, y: 0.08 });
    });
  });
});

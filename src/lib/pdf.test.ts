import { describe, expect, it } from "vitest";
import { PDFDocument } from "pdf-lib";
import {
  createPageItems,
  exportPdf,
  mergePdfs,
  validatePdfFile,
} from "./pdf";
import type { AnnotationMap, PageItem } from "../types";

async function createSamplePdfBytes(pageCount = 2): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  for (let i = 0; i < pageCount; i++) {
    const page = doc.addPage([600, 400]);
    page.drawText(`Page ${i + 1}`);
  }
  return await doc.save();
}

describe("PDF Utilities", () => {
  describe("validatePdfFile", () => {
    it("should accept valid PDF file header", async () => {
      const bytes = await createSamplePdfBytes(1);
      const file = new File([bytes], "test.pdf", { type: "application/pdf" });
      await expect(validatePdfFile(file)).resolves.toBeUndefined();
    });

    it("should reject non-pdf extension", async () => {
      const file = new File(["dummy"], "test.txt", { type: "text/plain" });
      await expect(validatePdfFile(file)).rejects.toThrow("Choose a file with a .pdf extension.");
    });

    it("should reject empty file", async () => {
      const file = new File([], "empty.pdf", { type: "application/pdf" });
      await expect(validatePdfFile(file)).rejects.toThrow("That PDF is empty.");
    });

    it("should reject invalid PDF signature", async () => {
      const file = new File(["NOTAPDFHEADER"], "invalid.pdf", { type: "application/pdf" });
      await expect(validatePdfFile(file)).rejects.toThrow("This file does not have a valid PDF signature.");
    });
  });

  describe("createPageItems", () => {
    it("should create correct number of PageItems with defaults", () => {
      const items = createPageItems(3);
      expect(items).toHaveLength(3);
      expect(items[0]).toMatchObject({ sourceIndex: 0, rotation: 0 });
      expect(items[1]).toMatchObject({ sourceIndex: 1, rotation: 0 });
      expect(items[2]).toMatchObject({ sourceIndex: 2, rotation: 0 });
      expect(items[0].id).toBeDefined();
    });
  });

  describe("exportPdf & Annotations", () => {
    it("should export PDF with rotated pages and annotations", async () => {
      const originalBytes = await createSamplePdfBytes(2);
      const pages: PageItem[] = [
        { id: "p1", sourceIndex: 0, rotation: 90 },
        { id: "p2", sourceIndex: 1, rotation: 0 },
      ];
      const annotations: AnnotationMap = {
        p1: [
          {
            id: "t1",
            type: "text",
            x: 0.1,
            y: 0.2,
            text: "Hello World",
            font: "Helvetica",
            fontSize: 16,
            color: "#ff0000",
            bold: true,
            italic: false,
          },
          {
            id: "h1",
            type: "highlight",
            x: 0.2,
            y: 0.3,
            width: 0.4,
            height: 0.1,
            color: "#ffff00",
            opacity: 0.4,
          },
          {
            id: "pen1",
            type: "pen",
            x: 0,
            y: 0,
            points: [
              { x: 0.1, y: 0.1 },
              { x: 0.2, y: 0.2 },
              { x: 0.3, y: 0.15 },
            ],
            color: "#0000ff",
            thickness: 2,
            opacity: 0.9,
          },
        ],
      };

      const exportedBytes = await exportPdf(originalBytes, pages, annotations);
      expect(exportedBytes).toBeInstanceOf(Uint8Array);
      expect(exportedBytes.length).toBeGreaterThan(0);

      // Verify the exported document loads cleanly in PDFDocument
      const exportedDoc = await PDFDocument.load(exportedBytes);
      expect(exportedDoc.getPageCount()).toBe(2);
      expect(exportedDoc.getPage(0).getRotation().angle).toBe(90);
    });

    it("should filter exported pages when selectedPageIds is provided", async () => {
      const originalBytes = await createSamplePdfBytes(3);
      const pages: PageItem[] = [
        { id: "p1", sourceIndex: 0, rotation: 0 },
        { id: "p2", sourceIndex: 1, rotation: 0 },
        { id: "p3", sourceIndex: 2, rotation: 0 },
      ];
      const selected = new Set(["p1", "p3"]);
      const exportedBytes = await exportPdf(originalBytes, pages, {}, selected);
      const exportedDoc = await PDFDocument.load(exportedBytes);
      expect(exportedDoc.getPageCount()).toBe(2);
    });
  });

  describe("mergePdfs", () => {
    it("should merge two PDFs into one", async () => {
      const pdf1 = await createSamplePdfBytes(2);
      const pdf2 = await createSamplePdfBytes(3);
      const mergedBytes = await mergePdfs(pdf1, pdf2);
      const mergedDoc = await PDFDocument.load(mergedBytes);
      expect(mergedDoc.getPageCount()).toBe(5);
    });
  });
});

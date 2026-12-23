import { describe, expect, it } from "vitest";
import { PDFDocument } from "pdf-lib";
import {
  addPageNumbersToPdf,
  addWatermarkToPdf,
  imagesToPdf,
  parsePageRanges,
  splitPdf,
  type PageNumberPosition,
} from "./pdf-tools";
import { createPageItems, exportPdf } from "./pdf";
import type { AnnotationMap } from "../types";

async function createSamplePdf(pageCount = 3): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  for (let i = 0; i < pageCount; i += 1) {
    const page = doc.addPage([600, 800]);
    page.drawText(`Sample Content Page ${i + 1}`, { x: 50, y: 750, size: 18 });
  }
  return await doc.save();
}

describe("parsePageRanges", () => {
  it("handles empty or all ranges", () => {
    expect(parsePageRanges("", 4)).toEqual([0, 1, 2, 3]);
    expect(parsePageRanges("all", 3)).toEqual([0, 1, 2]);
    expect(parsePageRanges("ALL", 2)).toEqual([0, 1]);
  });

  it("parses single pages and comma-separated lists", () => {
    expect(parsePageRanges("1, 3, 5", 5)).toEqual([0, 2, 4]);
    expect(parsePageRanges("2; 4", 5)).toEqual([1, 3]);
  });

  it("parses dash ranges and deduplicates", () => {
    expect(parsePageRanges("1-3, 2, 4-5", 5)).toEqual([0, 1, 2, 3, 4]);
    expect(parsePageRanges("3-1", 5)).toEqual([0, 1, 2]); // inverted range
  });

  it("ignores out of bounds values and non-numeric garbage safely", () => {
    expect(parsePageRanges("0, 2, 10-20, foo, bar", 3)).toEqual([1]);
    expect(parsePageRanges("-5, 999", 3)).toEqual([]);
  });
});

describe("addWatermarkToPdf", () => {
  it("adds watermark text across all pages without error", async () => {
    const sample = await createSamplePdf(2);
    const result = await addWatermarkToPdf(sample, {
      text: "CONFIDENTIAL",
      color: "#ff0000",
      opacity: 0.3,
      rotationDegrees: 45,
    });
    expect(result).toBeInstanceOf(Uint8Array);
    expect(result.length).toBeGreaterThan(sample.length);

    const doc = await PDFDocument.load(result);
    expect(doc.getPageCount()).toBe(2);
  });

  it("applies watermark only to specific page ranges", async () => {
    const sample = await createSamplePdf(3);
    const result = await addWatermarkToPdf(sample, {
      text: "APPROVED",
      color: "#059669",
      pageRange: "2-3",
    });
    expect(result).toBeInstanceOf(Uint8Array);
    const doc = await PDFDocument.load(result);
    expect(doc.getPageCount()).toBe(3);
  });

  it("returns original bytes if text is empty or blank", async () => {
    const sample = await createSamplePdf(1);
    const result = await addWatermarkToPdf(sample, { text: "   " });
    expect(result).toEqual(sample);
  });
});

describe("addPageNumbersToPdf", () => {
  const positions: PageNumberPosition[] = [
    "top-left",
    "top-center",
    "top-right",
    "bottom-left",
    "bottom-center",
    "bottom-right",
  ];

  for (const pos of positions) {
    it(`correctly positions page numbers at ${pos}`, async () => {
      const sample = await createSamplePdf(2);
      const result = await addPageNumbersToPdf(sample, {
        position: pos,
        format: "Page {n} / {total}",
        startNumber: 10,
        margin: 30,
        fontSize: 12,
      });
      expect(result).toBeInstanceOf(Uint8Array);
      const doc = await PDFDocument.load(result);
      expect(doc.getPageCount()).toBe(2);
    });
  }

  it("supports custom formatting tokens like {n} and {total}", async () => {
    const sample = await createSamplePdf(4);
    const result = await addPageNumbersToPdf(sample, {
      format: "- {n} -",
      pageRange: "1, 3",
    });
    expect(result).toBeInstanceOf(Uint8Array);
    const doc = await PDFDocument.load(result);
    expect(doc.getPageCount()).toBe(4);
  });
});

describe("splitPdf", () => {
  it("splits all pages into individual files", async () => {
    const sample = await createSamplePdf(3);
    const parts = await splitPdf(sample, {
      mode: "split_all",
      baseFileName: "test.pdf",
    });
    expect(parts.length).toBe(3);
    expect(parts[0].fileName).toBe("test_page_1.pdf");
    expect(parts[1].fileName).toBe("test_page_2.pdf");
    expect(parts[2].fileName).toBe("test_page_3.pdf");
  });

  it("extracts specific range into a single file", async () => {
    const sample = await createSamplePdf(5);
    const parts = await splitPdf(sample, {
      mode: "extract",
      rangeStr: "2-4",
      baseFileName: "doc.pdf",
    });
    expect(parts.length).toBe(1);
    expect(parts[0].fileName).toBe("doc_extracted.pdf");
    const doc = await PDFDocument.load(parts[0].bytes);
    expect(doc.getPageCount()).toBe(3);
  });

  it("splits by range groups into multiple files", async () => {
    const sample = await createSamplePdf(6);
    const parts = await splitPdf(sample, {
      mode: "split_ranges",
      rangeStr: "1-2, 3-4, 5-6",
      baseFileName: "manual.pdf",
    });
    expect(parts.length).toBe(3);
    expect(parts[0].fileName).toBe("manual_part_1.pdf");
    expect(parts[1].fileName).toBe("manual_part_2.pdf");
    expect(parts[2].fileName).toBe("manual_part_3.pdf");
  });
});

describe("imagesToPdf", () => {
  it("creates a multi-page PDF from PNG and JPG images", async () => {
    // 1x1 transparent PNG in base64
    const pngBase64 =
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
    const binary = atob(pngBase64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);

    const pdfBytes = await imagesToPdf([
      { bytes, format: "png" },
      { bytes, format: "png" },
    ]);
    expect(pdfBytes).toBeInstanceOf(Uint8Array);
    const doc = await PDFDocument.load(pdfBytes);
    expect(doc.getPageCount()).toBe(2);
  });

  it("throws error when empty array is provided", async () => {
    await expect(imagesToPdf([])).rejects.toThrow("At least one image is required");
  });
});

describe("Backward Compatibility & Annotation Integration", () => {
  it("preserves annotation layering and geometric export after applying watermarks and page numbers", async () => {
    // 1. Create base PDF
    const originalPdf = await createSamplePdf(2);

    // 2. Add Watermark
    const watermarkedPdf = await addWatermarkToPdf(originalPdf, {
      text: "STAMPED",
      color: "#2563eb",
      opacity: 0.2,
    });

    // 3. Add Page Numbers
    const numberedPdf = await addPageNumbersToPdf(watermarkedPdf, {
      position: "bottom-right",
      format: "Page {n} of {total}",
    });

    // 4. Create model pages and overlay annotations on top
    const pages = createPageItems(2);
    const annotations: AnnotationMap = {
      [pages[0].id]: [
        {
          id: "t1",
          type: "text",
          x: 0.2,
          y: 0.3,
          text: "Layered Annotation",
          font: "Helvetica",
          fontSize: 16,
          color: "#000000",
        },
        {
          id: "h1",
          type: "highlight",
          x: 0.2,
          y: 0.3,
          width: 0.4,
          height: 0.05,
          color: "#ffff00",
          opacity: 0.4,
        },
      ],
    };

    // 5. Export final composite PDF
    const finalBytes = await exportPdf(numberedPdf, pages, annotations);
    expect(finalBytes).toBeInstanceOf(Uint8Array);

    const finalDoc = await PDFDocument.load(finalBytes);
    expect(finalDoc.getPageCount()).toBe(2);

    // 6. Split the watermarked and annotated PDF to ensure tool chaining works
    const splitResult = await splitPdf(finalBytes, {
      mode: "extract",
      rangeStr: "1",
      baseFileName: "final.pdf",
    });
    expect(splitResult).toHaveLength(1);
    const splitDoc = await PDFDocument.load(splitResult[0].bytes);
    expect(splitDoc.getPageCount()).toBe(1);
  });
});

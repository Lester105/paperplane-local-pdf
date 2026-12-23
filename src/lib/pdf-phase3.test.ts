import { describe, expect, it } from "vitest";
import { PDFDocument } from "pdf-lib";
import {
  analyzePdfDocument,
  compileScannedImagesToPdf,
  compressPdf,
  extractPdfToMarkdown,
} from "./pdf-phase3";

async function createSamplePdf(): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const page = doc.addPage([600, 800]);
  page.drawText("PROJECT OVERVIEW", { x: 50, y: 750, size: 24 });
  page.drawText(
    "The engineering team must complete the security review by Friday. Please ensure all items are delivered.",
    { x: 50, y: 700, size: 14 },
  );
  return await doc.save();
}

describe("compressPdf", () => {
  it("compresses a PDF document and returns size metrics", async () => {
    const sample = await createSamplePdf();
    const result = await compressPdf(sample, { level: "recommended" });

    expect(result.bytes).toBeInstanceOf(Uint8Array);
    expect(result.originalSize).toBeGreaterThan(0);
    expect(result.compressedSize).toBeGreaterThan(0);

    const doc = await PDFDocument.load(result.bytes);
    expect(doc.getPageCount()).toBe(1);
  });
});

describe("extractPdfToMarkdown", () => {
  it("extracts text content into formatted markdown headers and paragraphs", async () => {
    const sample = await createSamplePdf();
    const markdown = await extractPdfToMarkdown(sample);

    expect(markdown).toContain("Page 1");
    expect(markdown).toContain("PROJECT OVERVIEW");
  });
});

describe("analyzePdfDocument", () => {
  it("computes word count, reading time, topics, and action items", async () => {
    const sample = await createSamplePdf();
    const insights = await analyzePdfDocument(sample);

    expect(insights.totalPages).toBe(1);
    expect(insights.wordCount).toBeGreaterThan(5);
    expect(insights.readingTimeMinutes).toBeGreaterThanOrEqual(1);
    expect(insights.actionItems.length).toBeGreaterThan(0);
  });
});

describe("compileScannedImagesToPdf", () => {
  it("compiles scanned images with filters into a valid PDF", async () => {
    // 1x1 transparent PNG in base64
    const pngBase64 =
      "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";

    const pdfBytes = await compileScannedImagesToPdf([
      { dataUrl: pngBase64, filter: "grayscale" },
      { dataUrl: pngBase64, filter: "high-contrast" },
    ]);

    expect(pdfBytes).toBeInstanceOf(Uint8Array);
    const doc = await PDFDocument.load(pdfBytes);
    expect(doc.getPageCount()).toBe(2);
  });
});

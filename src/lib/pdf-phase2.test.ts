import { describe, expect, it } from "vitest";
import { PDFDocument } from "pdf-lib";
import {
  applyPermanentRedactions,
  cropPdfPages,
  type RedactionBox,
} from "./pdf-phase2";

async function createSamplePdf(pageCount = 2): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  for (let i = 0; i < pageCount; i += 1) {
    const page = doc.addPage([600, 800]);
    page.drawText(`Secret Report Page ${i + 1}`, { x: 50, y: 750, size: 20 });
    page.drawText("Confidential Salary: $120,000", { x: 50, y: 700, size: 14 });
  }
  return await doc.save();
}

describe("cropPdfPages", () => {
  it("crops page margins and reduces visible page dimensions", async () => {
    const original = await createSamplePdf(2);
    const cropped = await cropPdfPages(
      original,
      {
        topPercent: 10,
        bottomPercent: 10,
        leftPercent: 10,
        rightPercent: 10,
      },
      "all",
    );

    expect(cropped).toBeInstanceOf(Uint8Array);
    const doc = await PDFDocument.load(cropped);
    const page = doc.getPages()[0];
    const cropBox = page.getCropBox();

    expect(cropBox.x).toBeCloseTo(60, 1);
    expect(cropBox.y).toBeCloseTo(80, 1);
    expect(cropBox.width).toBeCloseTo(480, 1);
    expect(cropBox.height).toBeCloseTo(640, 1);
  });
});

describe("applyPermanentRedactions", () => {
  it("draws solid redaction rectangles and embeds redaction text", async () => {
    const original = await createSamplePdf(2);
    const redactions: RedactionBox[] = [
      {
        id: "r1",
        x: 0.1,
        y: 0.1,
        width: 0.5,
        height: 0.05,
        color: "#000000",
        label: "[REDACTED]",
      },
    ];

    const redacted = await applyPermanentRedactions(original, {
      0: redactions,
    });

    expect(redacted).toBeInstanceOf(Uint8Array);
    expect(redacted.length).toBeGreaterThan(original.length);

    const doc = await PDFDocument.load(redacted);
    expect(doc.getPageCount()).toBe(2);
  });
});

import { degrees, PDFDocument, rgb, StandardFonts } from "pdf-lib";
import * as pdfjs from "pdfjs-dist";

export interface WatermarkOptions {
  text: string;
  fontSize?: number;
  color?: string;
  opacity?: number;
  rotationDegrees?: number;
  pageRange?: string;
}

export type PageNumberPosition =
  | "top-left"
  | "top-center"
  | "top-right"
  | "bottom-left"
  | "bottom-center"
  | "bottom-right";

export interface PageNumberOptions {
  position?: PageNumberPosition;
  format?: string;
  startNumber?: number;
  fontSize?: number;
  color?: string;
  margin?: number;
  pageRange?: string;
}

export type SplitMode = "extract" | "split_all" | "split_ranges";

export interface SplitPdfOptions {
  mode: SplitMode;
  rangeStr?: string;
  baseFileName?: string;
}

export interface PdfToImageOptions {
  format?: "png" | "jpeg";
  scale?: number;
  pageRange?: string;
}

export interface ImageInput {
  bytes: Uint8Array;
  format: "png" | "jpeg";
}

function parseHexColor(value: string) {
  const clean = value.replace(/^#/, "");
  const match = /^([\da-f]{2})([\da-f]{2})([\da-f]{2})$/i.exec(
    clean.length === 3 ? clean.split("").map((c) => c + c).join("") : clean,
  );
  if (!match) return rgb(0.2, 0.2, 0.2);
  return rgb(
    Number.parseInt(match[1], 16) / 255,
    Number.parseInt(match[2], 16) / 255,
    Number.parseInt(match[3], 16) / 255,
  );
}

/**
 * Parses user range string like "1-3, 5, 8-10" into 0-based unique sorted indices.
 */
export function parsePageRanges(rangeStr?: string, totalPages = 1): number[] {
  if (!rangeStr || rangeStr.trim() === "" || rangeStr.trim().toLowerCase() === "all") {
    return Array.from({ length: totalPages }, (_, i) => i);
  }

  const result = new Set<number>();
  const parts = rangeStr.split(/[,;\s]+/).map((s) => s.trim()).filter(Boolean);

  for (const part of parts) {
    if (part.includes("-")) {
      const [startStr, endStr] = part.split("-");
      const start = Number.parseInt(startStr, 10);
      const end = Number.parseInt(endStr, 10);
      if (!Number.isNaN(start) && !Number.isNaN(end)) {
        const min = Math.max(1, Math.min(start, end));
        const max = Math.min(totalPages, Math.max(start, end));
        for (let pageNum = min; pageNum <= max; pageNum += 1) {
          result.add(pageNum - 1);
        }
      }
    } else {
      const pageNum = Number.parseInt(part, 10);
      if (!Number.isNaN(pageNum) && pageNum >= 1 && pageNum <= totalPages) {
        result.add(pageNum - 1);
      }
    }
  }

  return Array.from(result).sort((a, b) => a - b);
}

/**
 * Adds a diagonal/rotated watermark to the specified pages of a PDF.
 */
export async function addWatermarkToPdf(
  sourceBytes: Uint8Array,
  options: WatermarkOptions,
): Promise<Uint8Array> {
  const {
    text,
    fontSize = 48,
    color = "#e11d48",
    opacity = 0.25,
    rotationDegrees = 45,
    pageRange = "all",
  } = options;

  if (!text || text.trim() === "") return sourceBytes;

  const pdfDoc = await PDFDocument.load(sourceBytes.slice());
  const font = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const rgbColor = parseHexColor(color);
  const pages = pdfDoc.getPages();
  const targetIndices = new Set(parsePageRanges(pageRange, pages.length));

  for (let i = 0; i < pages.length; i += 1) {
    if (!targetIndices.has(i)) continue;
    const page = pages[i];
    const { width, height } = page.getSize();
    const textWidth = font.widthOfTextAtSize(text, fontSize);
    const textHeight = font.heightAtSize(fontSize);

    const rad = (rotationDegrees * Math.PI) / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);

    const cx = width / 2;
    const cy = height / 2;

    const x = cx - (textWidth / 2) * cos + (textHeight / 2) * sin;
    const y = cy - (textWidth / 2) * sin - (textHeight / 2) * cos;

    page.drawText(text, {
      x,
      y,
      size: fontSize,
      font,
      color: rgbColor,
      opacity: Math.max(0.05, Math.min(1.0, opacity)),
      rotate: degrees(rotationDegrees),
    });
  }

  return await pdfDoc.save();
}

/**
 * Adds page numbers to headers/footers of specified pages.
 */
export async function addPageNumbersToPdf(
  sourceBytes: Uint8Array,
  options: PageNumberOptions = {},
): Promise<Uint8Array> {
  const {
    position = "bottom-center",
    format = "Page {n} of {total}",
    startNumber = 1,
    fontSize = 10,
    color = "#475569",
    margin = 25,
    pageRange = "all",
  } = options;

  const pdfDoc = await PDFDocument.load(sourceBytes.slice());
  const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const rgbColor = parseHexColor(color);
  const pages = pdfDoc.getPages();
  const targetIndices = new Set(parsePageRanges(pageRange, pages.length));
  const total = pages.length;

  for (let i = 0; i < pages.length; i += 1) {
    if (!targetIndices.has(i)) continue;
    const page = pages[i];
    const { width, height } = page.getSize();
    const pageNum = i + startNumber;

    const text = format
      .replace(/\{n\}/gi, String(pageNum))
      .replace(/\{total\}/gi, String(total));

    const textWidth = font.widthOfTextAtSize(text, fontSize);
    let x = margin;
    let y = margin;

    switch (position) {
      case "top-left":
        x = margin;
        y = height - margin - fontSize;
        break;
      case "top-center":
        x = (width - textWidth) / 2;
        y = height - margin - fontSize;
        break;
      case "top-right":
        x = width - margin - textWidth;
        y = height - margin - fontSize;
        break;
      case "bottom-left":
        x = margin;
        y = margin;
        break;
      case "bottom-center":
        x = (width - textWidth) / 2;
        y = margin;
        break;
      case "bottom-right":
        x = width - margin - textWidth;
        y = margin;
        break;
    }

    page.drawText(text, {
      x,
      y,
      size: fontSize,
      font,
      color: rgbColor,
    });
  }

  return await pdfDoc.save();
}

/**
 * Splits or extracts pages from a PDF.
 */
export async function splitPdf(
  sourceBytes: Uint8Array,
  options: SplitPdfOptions,
): Promise<Array<{ fileName: string; bytes: Uint8Array }>> {
  const { mode, rangeStr = "", baseFileName = "document" } = options;
  const sourceDoc = await PDFDocument.load(sourceBytes.slice());
  const totalPages = sourceDoc.getPageCount();
  const cleanBase = baseFileName.replace(/\.pdf$/i, "");
  const results: Array<{ fileName: string; bytes: Uint8Array }> = [];

  if (mode === "split_all") {
    for (let i = 0; i < totalPages; i += 1) {
      const singleDoc = await PDFDocument.create();
      const [copiedPage] = await singleDoc.copyPages(sourceDoc, [i]);
      singleDoc.addPage(copiedPage);
      const bytes = await singleDoc.save();
      results.push({
        fileName: `${cleanBase}_page_${i + 1}.pdf`,
        bytes,
      });
    }
    return results;
  }

  if (mode === "split_ranges") {
    const rangeGroups = rangeStr.split(/[,;]+/).map((s) => s.trim()).filter(Boolean);
    if (rangeGroups.length === 0) {
      const bytes = await sourceDoc.save();
      return [{ fileName: `${cleanBase}.pdf`, bytes }];
    }

    for (let groupIdx = 0; groupIdx < rangeGroups.length; groupIdx += 1) {
      const group = rangeGroups[groupIdx];
      const indices = parsePageRanges(group, totalPages);
      if (indices.length === 0) continue;
      const subDoc = await PDFDocument.create();
      const copiedPages = await subDoc.copyPages(sourceDoc, indices);
      copiedPages.forEach((p) => subDoc.addPage(p));
      const bytes = await subDoc.save();
      results.push({
        fileName: `${cleanBase}_part_${groupIdx + 1}.pdf`,
        bytes,
      });
    }
    return results;
  }

  // mode === "extract"
  const indices = parsePageRanges(rangeStr, totalPages);
  const extractDoc = await PDFDocument.create();
  const copiedPages = await extractDoc.copyPages(
    sourceDoc,
    indices.length > 0 ? indices : Array.from({ length: totalPages }, (_, i) => i),
  );
  copiedPages.forEach((p) => extractDoc.addPage(p));
  const bytes = await extractDoc.save();
  return [
    {
      fileName: `${cleanBase}_extracted.pdf`,
      bytes,
    },
  ];
}

/**
 * Converts multiple images (PNG/JPEG) into a single PDF document.
 */
export async function imagesToPdf(images: ImageInput[]): Promise<Uint8Array> {
  if (images.length === 0) throw new Error("At least one image is required.");
  const pdfDoc = await PDFDocument.create();

  for (const item of images) {
    const embeddedImage =
      item.format === "png"
        ? await pdfDoc.embedPng(item.bytes)
        : await pdfDoc.embedJpg(item.bytes);

    const { width, height } = embeddedImage;
    const page = pdfDoc.addPage([width, height]);
    page.drawImage(embeddedImage, {
      x: 0,
      y: 0,
      width,
      height,
    });
  }

  return await pdfDoc.save();
}

/**
 * Converts PDF pages into images using PDF.js and HTML5 Canvas.
 */
export async function pdfToImages(
  sourceBytes: Uint8Array,
  options: PdfToImageOptions = {},
): Promise<Array<{ pageNumber: number; dataUrl: string; blob: Blob }>> {
  const { format = "png", scale = 2.0, pageRange = "all" } = options;
  const loadingTask = pdfjs.getDocument({ data: sourceBytes.slice() });
  const pdfDocument = await loadingTask.promise;
  const totalPages = pdfDocument.numPages;
  const targetIndices = parsePageRanges(pageRange, totalPages);
  const results: Array<{ pageNumber: number; dataUrl: string; blob: Blob }> = [];

  const mimeType = format === "jpeg" ? "image/jpeg" : "image/png";

  try {
    for (const pageIndex of targetIndices) {
      const pageNumber = pageIndex + 1;
      const page = await pdfDocument.getPage(pageNumber);
      const viewport = page.getViewport({ scale });

      const canvas = document.createElement("canvas");
      canvas.width = Math.floor(viewport.width);
      canvas.height = Math.floor(viewport.height);
      const context = canvas.getContext("2d");

      if (!context) continue;

      const renderTask = page.render({
        canvasContext: context,
        viewport,
      });

      await renderTask.promise;

      const dataUrl = canvas.toDataURL(mimeType, 0.92);
      const blob = await new Promise<Blob>((resolve, reject) => {
        canvas.toBlob(
          (b) => (b ? resolve(b) : reject(new Error("Failed to create image blob."))),
          mimeType,
          0.92,
        );
      });

      results.push({ pageNumber, dataUrl, blob });
    }
  } finally {
    await pdfDocument.destroy();
  }

  return results;
}

import {
  clip,
  closePath,
  degrees,
  endPath,
  LineCapStyle,
  LineJoinStyle,
  lineTo,
  moveTo,
  PDFDocument,
  type PDFImage,
  popGraphicsState,
  pushGraphicsState,
  rgb,
  setLineCap,
  setLineJoin,
  setLineWidth,
  setStrokingRgbColor,
  StandardFonts,
  stroke,
  type PDFFont,
} from "pdf-lib";
import * as pdfjs from "pdfjs-dist";
import workerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import type { Annotation, AnnotationMap, FontName, ImageAnnotation, PageItem } from "../types";

if (typeof window !== "undefined") {
  pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;
}

export const MAX_PDF_SIZE = 100 * 1024 * 1024;
const STANDARD_FONTS: Record<FontName, StandardFonts[]> = {
  Helvetica: [
    StandardFonts.Helvetica,
    StandardFonts.HelveticaBold,
    StandardFonts.HelveticaOblique,
    StandardFonts.HelveticaBoldOblique,
  ],
  TimesRoman: [
    StandardFonts.TimesRoman,
    StandardFonts.TimesRomanBold,
    StandardFonts.TimesRomanItalic,
    StandardFonts.TimesRomanBoldItalic,
  ],
  Courier: [
    StandardFonts.Courier,
    StandardFonts.CourierBold,
    StandardFonts.CourierOblique,
    StandardFonts.CourierBoldOblique,
  ],
};

export async function validatePdfFile(file: File): Promise<void> {
  if (!file.name.toLowerCase().endsWith(".pdf")) {
    throw new Error("Choose a file with a .pdf extension.");
  }
  if (file.size === 0 || file.size > MAX_PDF_SIZE) {
    throw new Error(file.size === 0 ? "That PDF is empty." : "PDFs must be smaller than 100 MB.");
  }
  const header = new Uint8Array(await file.slice(0, 5).arrayBuffer());
  if (new TextDecoder().decode(header) !== "%PDF-") {
    throw new Error("This file does not have a valid PDF signature.");
  }
}

export async function readPdfPageCount(bytes: Uint8Array): Promise<number> {
  const document = await pdfjs.getDocument({ data: bytes.slice() }).promise;
  try {
    return document.numPages;
  } finally {
    await document.destroy();
  }
}

export function createPageItems(count: number): PageItem[] {
  return Array.from({ length: count }, (_, sourceIndex) => ({
    id: crypto.randomUUID(),
    sourceIndex,
    rotation: 0,
  }));
}

function parseHexColor(value: string) {
  const match = /^#?([\da-f]{2})([\da-f]{2})([\da-f]{2})$/i.exec(value);
  if (!match) throw new Error("Choose a valid color.");
  return rgb(
    Number.parseInt(match[1], 16) / 255,
    Number.parseInt(match[2], 16) / 255,
    Number.parseInt(match[3], 16) / 255,
  );
}

interface PdfViewport {
  width: number;
  height: number;
  convertToPdfPoint: (x: number, y: number) => [number, number];
}

function createPdfViewport(pageWidth: number, pageHeight: number, rotation: number): PdfViewport {
  const rot = ((rotation % 360) + 360) % 360;
  const isSideways = rot === 90 || rot === 270;
  const viewWidth = isSideways ? pageHeight : pageWidth;
  const viewHeight = isSideways ? pageWidth : pageHeight;

  return {
    width: viewWidth,
    height: viewHeight,
    convertToPdfPoint(x: number, y: number): [number, number] {
      if (rot === 0) return [x, pageHeight - y];
      if (rot === 90) return [y, x];
      if (rot === 180) return [pageWidth - x, y];
      return [pageWidth - y, pageHeight - x];
    },
  };
}

function toPdfPoint(
  viewport: PdfViewport,
  x: number,
  y: number,
): { x: number; y: number } {
  const [pdfX, pdfY] = viewport.convertToPdfPoint(x, y);
  return { x: pdfX, y: pdfY };
}

type OutputPage = ReturnType<PDFDocument["getPages"]>[number];

function dataUrlToBytes(dataUrl: string): Uint8Array {
  const comma = dataUrl.indexOf(",");
  const base64 = comma >= 0 ? dataUrl.slice(comma + 1) : dataUrl;
  const binary = atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function drawImageAnnotation(
  annotation: ImageAnnotation,
  page: OutputPage,
  viewport: PdfViewport,
  pdfDocument: PDFDocument,
  imageCache: Record<string, PDFImage>,
  backIndex?: number,
): Promise<void> {
  let image = imageCache[annotation.dataUrl];
  if (!image) {
    const bytes = dataUrlToBytes(annotation.dataUrl);
    image = annotation.format === "png" ? await pdfDocument.embedPng(bytes) : await pdfDocument.embedJpg(bytes);
    imageCache[annotation.dataUrl] = image;
  }
  const crop = annotation.crop ?? { left: 0, top: 0, right: 0, bottom: 0 };
  // The visible frame (after cropping) and the uncropped picture that sits behind it.
  const frameLeft = annotation.x * viewport.width;
  const frameTop = annotation.y * viewport.height;
  const frameRight = frameLeft + annotation.width * viewport.width;
  const frameBottom = frameTop + annotation.height * viewport.height;
  const fullWidth = (annotation.width * viewport.width) / (1 - crop.left - crop.right);
  const fullHeight = (annotation.height * viewport.height) / (1 - crop.top - crop.bottom);
  const left = frameLeft - crop.left * fullWidth;
  const top = frameTop - crop.top * fullHeight;
  // Use the on-screen bottom-left corner as origin so the image stays upright on rotated pages.
  const origin = toPdfPoint(viewport, left, top + fullHeight);
  const bottomRight = toPdfPoint(viewport, left + fullWidth, top + fullHeight);
  const topLeft = toPdfPoint(viewport, left, top);
  const cropped = crop.left > 0 || crop.top > 0 || crop.right > 0 || crop.bottom > 0;
  if (cropped) {
    const corners = [
      toPdfPoint(viewport, frameLeft, frameTop),
      toPdfPoint(viewport, frameRight, frameTop),
      toPdfPoint(viewport, frameRight, frameBottom),
      toPdfPoint(viewport, frameLeft, frameBottom),
    ];
    page.pushOperators(
      pushGraphicsState(),
      moveTo(corners[0].x, corners[0].y),
      lineTo(corners[1].x, corners[1].y),
      lineTo(corners[2].x, corners[2].y),
      lineTo(corners[3].x, corners[3].y),
      closePath(),
      clip(),
      endPath(),
    );
  }
  page.drawImage(image, {
    x: origin.x,
    y: origin.y,
    width: Math.hypot(bottomRight.x - origin.x, bottomRight.y - origin.y),
    height: Math.hypot(topLeft.x - origin.x, topLeft.y - origin.y),
    rotate: degrees((Math.atan2(bottomRight.y - origin.y, bottomRight.x - origin.x) * 180) / Math.PI),
  });
  if (cropped) page.pushOperators(popGraphicsState());
  if (backIndex === undefined) return;
  // drawImage appends its content stream; move it beneath the page content so it sits behind the text.
  const contents = page.node.normalizedEntries().Contents;
  if (!contents) return;
  const last = contents.get(contents.size() - 1);
  contents.remove(contents.size() - 1);
  contents.insert(backIndex, last);
  // Stop pdf-lib from appending later drawing operations to the stream we just moved.
  (page as unknown as { contentStream?: unknown }).contentStream = undefined;
}

async function applyAnnotation(
  annotation: Exclude<Annotation, ImageAnnotation>,
  page: OutputPage,
  viewport: PdfViewport,
  fontCache: Partial<Record<string, PDFFont>>,
  pdfDocument: PDFDocument,
): Promise<void> {
  const x = annotation.x * viewport.width;
  const y = annotation.y * viewport.height;
  const color = parseHexColor(annotation.color);

  if (annotation.type === "text") {
    const fontIndex = (annotation.bold ? 1 : 0) + (annotation.italic ? 2 : 0);
    const fontKey = `${annotation.font}:${fontIndex}`;
    const fontConstant = STANDARD_FONTS[annotation.font][fontIndex];
    let font = fontCache[fontKey];
    if (!font) {
      font = await pdfDocument.embedFont(fontConstant);
      fontCache[fontKey] = font;
    }
    const baseline = toPdfPoint(viewport, x, y + annotation.fontSize);
    page.drawText(annotation.text, {
      x: baseline.x,
      y: baseline.y,
      size: annotation.fontSize,
      font,
      color,
      ...(annotation.boxWidth !== undefined
        ? { maxWidth: annotation.boxWidth * viewport.width, lineHeight: annotation.fontSize * 1.2 }
        : {}),
    });
    return;
  }

  if (annotation.type === "highlight") {
    const left = x;
    const top = y;
    const right = x + annotation.width * viewport.width;
    const bottom = y + annotation.height * viewport.height;
    const points = [
      toPdfPoint(viewport, left, top),
      toPdfPoint(viewport, right, top),
      toPdfPoint(viewport, left, bottom),
      toPdfPoint(viewport, right, bottom),
    ];
    const xs = points.map((point) => point.x);
    const ys = points.map((point) => point.y);
    page.drawRectangle({
      x: Math.min(...xs),
      y: Math.min(...ys),
      width: Math.max(...xs) - Math.min(...xs),
      height: Math.max(...ys) - Math.min(...ys),
      color,
      opacity: annotation.opacity ?? 0.35,
    });
    return;
  }

  if (annotation.type === "pen" && annotation.points.length > 0) {
    const ops: ReturnType<typeof pushGraphicsState>[] = [
      pushGraphicsState(),
      setStrokingRgbColor(color.red, color.green, color.blue),
      setLineWidth(annotation.thickness),
      setLineCap(LineCapStyle.Round),
      setLineJoin(LineJoinStyle.Round),
    ];
    const startPt = toPdfPoint(viewport, annotation.points[0].x * viewport.width, annotation.points[0].y * viewport.height);
    ops.push(moveTo(startPt.x, startPt.y));
    for (let index = 1; index < annotation.points.length; index += 1) {
      const pt = toPdfPoint(viewport, annotation.points[index].x * viewport.width, annotation.points[index].y * viewport.height);
      ops.push(lineTo(pt.x, pt.y));
    }
    ops.push(stroke(), popGraphicsState());
    page.pushOperators(...ops);
  }
}

export async function exportPdf(
  sourceBytes: Uint8Array,
  pages: PageItem[],
  annotations: AnnotationMap,
  selectedPageIds?: Set<string>,
): Promise<Uint8Array> {
  const source = await PDFDocument.load(sourceBytes);
  const output = await PDFDocument.create();
  const chosenPages = pages.filter((page) => !selectedPageIds || selectedPageIds.has(page.id));
  const sourceIndices = chosenPages.map((page) => page.sourceIndex);
  const copiedPages = await output.copyPages(source, sourceIndices);
  const fontCache: Partial<Record<string, PDFFont>> = {};
  const imageCache: Record<string, PDFImage> = {};

  for (let index = 0; index < copiedPages.length; index += 1) {
    const modelPage = chosenPages[index];
    const outputPage = output.addPage(copiedPages[index]);
    const baseRotation = outputPage.getRotation().angle;
    const totalRotation = ((baseRotation + modelPage.rotation) % 360 + 360) % 360;
    outputPage.setRotation(degrees(totalRotation));

    const pageSize = outputPage.getSize();
    const viewport = createPdfViewport(pageSize.width, pageSize.height, totalRotation);
    const pageAnnotations = annotations[modelPage.id] ?? [];
    let backCount = 0;
    for (const annotation of pageAnnotations) {
      if (annotation.type === "image" && annotation.layer === "back") {
        await drawImageAnnotation(annotation, outputPage, viewport, output, imageCache, backCount);
        backCount += 1;
      }
    }
    for (const annotation of pageAnnotations) {
      if (annotation.type === "image") {
        if (annotation.layer === "front") await drawImageAnnotation(annotation, outputPage, viewport, output, imageCache);
      } else {
        await applyAnnotation(annotation, outputPage, viewport, fontCache, output);
      }
    }
  }
  return await output.save();
}

export async function mergePdfs(first: Uint8Array, second: Uint8Array): Promise<Uint8Array> {
  const firstPdf = await PDFDocument.load(first.slice());
  const secondPdf = await PDFDocument.load(second.slice());
  const merged = await PDFDocument.create();
  const firstPages = await merged.copyPages(firstPdf, firstPdf.getPageIndices());
  const secondPages = await merged.copyPages(secondPdf, secondPdf.getPageIndices());
  firstPages.forEach((page) => merged.addPage(page));
  secondPages.forEach((page) => merged.addPage(page));
  return merged.save();
}

export function fileStem(fileName: string): string {
  return fileName.replace(/\.pdf$/i, "").replace(/[<>:"/\\|?*\u0000-\u001f]/g, "-") || "document";
}

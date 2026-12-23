import { PDFDocument, rgb, StandardFonts } from "pdf-lib";
import * as pdfjs from "pdfjs-dist";
import { parsePageRanges } from "./pdf-tools";

export interface CropMargins {
  topPercent: number; // 0 - 50
  bottomPercent: number; // 0 - 50
  leftPercent: number; // 0 - 50
  rightPercent: number; // 0 - 50
}

export interface RedactionBox {
  id: string;
  x: number; // normalized 0 - 1
  y: number; // normalized 0 - 1
  width: number; // normalized 0 - 1
  height: number; // normalized 0 - 1
  color?: string; // default #000000
  label?: string; // e.g. "[REDACTED]"
}

export interface CompareResult {
  pageNumber: number;
  diffPercent: number;
  diffDataUrl: string;
  docADataUrl: string;
  docBDataUrl: string;
}

/**
 * Adjusts the CropBox / MediaBox of PDF pages to crop out outer margins.
 */
export async function cropPdfPages(
  sourceBytes: Uint8Array,
  margins: CropMargins,
  pageRange = "all",
): Promise<Uint8Array> {
  const { topPercent, bottomPercent, leftPercent, rightPercent } = margins;
  const pdfDoc = await PDFDocument.load(sourceBytes.slice());
  const pages = pdfDoc.getPages();
  const targetIndices = new Set(parsePageRanges(pageRange, pages.length));

  for (let i = 0; i < pages.length; i += 1) {
    if (!targetIndices.has(i)) continue;
    const page = pages[i];
    const { width, height } = page.getSize();

    const cropLeft = (leftPercent / 100) * width;
    const cropRight = width - (rightPercent / 100) * width;
    const cropBottom = (bottomPercent / 100) * height;
    const cropTop = height - (topPercent / 100) * height;

    const newWidth = Math.max(10, cropRight - cropLeft);
    const newHeight = Math.max(10, cropTop - cropBottom);

    page.setCropBox(cropLeft, cropBottom, newWidth, newHeight);
  }

  return await pdfDoc.save();
}

function parseHexColor(value: string) {
  const clean = value.replace(/^#/, "");
  const match = /^([\da-f]{2})([\da-f]{2})([\da-f]{2})$/i.exec(
    clean.length === 3 ? clean.split("").map((c) => c + c).join("") : clean,
  );
  if (!match) return rgb(0, 0, 0);
  return rgb(
    Number.parseInt(match[1], 16) / 255,
    Number.parseInt(match[2], 16) / 255,
    Number.parseInt(match[3], 16) / 255,
  );
}

/**
 * Permanently burns redaction blocks into the PDF pages.
 */
export async function applyPermanentRedactions(
  sourceBytes: Uint8Array,
  redactionsByPage: Record<number, RedactionBox[]>,
): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.load(sourceBytes.slice());
  const pages = pdfDoc.getPages();
  let font: Awaited<ReturnType<typeof pdfDoc.embedFont>> | null = null;

  for (let i = 0; i < pages.length; i += 1) {
    const redactions = redactionsByPage[i];
    if (!redactions || redactions.length === 0) continue;

    const page = pages[i];
    const { width, height } = page.getSize();

    for (const box of redactions) {
      const x = box.x * width;
      const y = height - (box.y + box.height) * height;
      const boxW = box.width * width;
      const boxH = box.height * height;
      const boxColor = parseHexColor(box.color ?? "#000000");

      page.drawRectangle({
        x,
        y,
        width: boxW,
        height: boxH,
        color: boxColor,
        borderWidth: 0,
      });

      if (box.label && box.label.trim()) {
        if (!font) {
          font = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
        }
        const fontSize = Math.max(7, Math.min(12, boxH * 0.5));
        const textW = font.widthOfTextAtSize(box.label, fontSize);
        const textH = font.heightAtSize(fontSize);

        const textColor = box.color?.toLowerCase() === "#ffffff" ? rgb(0, 0, 0) : rgb(1, 1, 1);

        page.drawText(box.label, {
          x: x + (boxW - textW) / 2,
          y: y + (boxH - textH) / 2 + 2,
          size: fontSize,
          font,
          color: textColor,
        });
      }
    }
  }

  return await pdfDoc.save();
}

/**
 * Compares two PDF documents page-by-page and generates a pixel diff image.
 */
export async function comparePdfPage(
  docABytes: Uint8Array,
  docBBytes: Uint8Array,
  pageNumber: number,
  scale = 1.5,
): Promise<CompareResult> {
  const taskA = pdfjs.getDocument({ data: docABytes.slice() });
  const taskB = pdfjs.getDocument({ data: docBBytes.slice() });

  const [docA, docB] = await Promise.all([taskA.promise, taskB.promise]);

  try {
    const pageCountA = docA.numPages;
    const pageCountB = docB.numPages;

    if (pageNumber > pageCountA || pageNumber > pageCountB) {
      throw new Error(`Page ${pageNumber} does not exist in both documents.`);
    }

    const [pageA, pageB] = await Promise.all([docA.getPage(pageNumber), docB.getPage(pageNumber)]);

    const viewA = pageA.getViewport({ scale });
    const viewB = pageB.getViewport({ scale });

    const w = Math.max(Math.floor(viewA.width), Math.floor(viewB.width));
    const h = Math.max(Math.floor(viewA.height), Math.floor(viewB.height));

    const canvasA = document.createElement("canvas");
    canvasA.width = w;
    canvasA.height = h;
    const ctxA = canvasA.getContext("2d", { willReadFrequently: true })!;

    const canvasB = document.createElement("canvas");
    canvasB.width = w;
    canvasB.height = h;
    const ctxB = canvasB.getContext("2d", { willReadFrequently: true })!;

    // Fill white backgrounds
    ctxA.fillStyle = "#ffffff";
    ctxA.fillRect(0, 0, w, h);
    ctxB.fillStyle = "#ffffff";
    ctxB.fillRect(0, 0, w, h);

    await Promise.all([
      pageA.render({ canvasContext: ctxA, viewport: viewA }).promise,
      pageB.render({ canvasContext: ctxB, viewport: viewB }).promise,
    ]);

    const imgA = ctxA.getImageData(0, 0, w, h);
    const imgB = ctxB.getImageData(0, 0, w, h);

    const canvasDiff = document.createElement("canvas");
    canvasDiff.width = w;
    canvasDiff.height = h;
    const ctxDiff = canvasDiff.getContext("2d")!;
    const diffImg = ctxDiff.createImageData(w, h);

    const dataA = imgA.data;
    const dataB = imgB.data;
    const dataDiff = diffImg.data;

    let diffPixels = 0;
    const totalPixels = w * h;

    for (let i = 0; i < dataA.length; i += 4) {
      const rA = dataA[i];
      const gA = dataA[i + 1];
      const bA = dataA[i + 2];

      const rB = dataB[i];
      const gB = dataB[i + 1];
      const bB = dataB[i + 2];

      const delta = Math.abs(rA - rB) + Math.abs(gA - gB) + Math.abs(bA - bB);

      if (delta > 30) {
        diffPixels += 1;
        // Highlight diff in vivid magenta/crimson
        dataDiff[i] = 236; // R
        dataDiff[i + 1] = 72; // G
        dataDiff[i + 2] = 153; // B
        dataDiff[i + 3] = 255; // A
      } else {
        // Muted gray background of original
        const gray = Math.round(0.299 * rA + 0.587 * gA + 0.114 * bA);
        dataDiff[i] = gray;
        dataDiff[i + 1] = gray;
        dataDiff[i + 2] = gray;
        dataDiff[i + 3] = 120;
      }
    }

    ctxDiff.putImageData(diffImg, 0, 0);

    const diffPercent = Math.round((diffPixels / totalPixels) * 10000) / 100;

    return {
      pageNumber,
      diffPercent,
      diffDataUrl: canvasDiff.toDataURL("image/png"),
      docADataUrl: canvasA.toDataURL("image/png"),
      docBDataUrl: canvasB.toDataURL("image/png"),
    };
  } finally {
    await Promise.all([docA.destroy(), docB.destroy()]);
  }
}

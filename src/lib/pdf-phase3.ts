import { PDFDocument } from "pdf-lib";
import * as pdfjs from "pdfjs-dist";

export type CompressionLevel = "extreme" | "recommended" | "less";

export interface CompressOptions {
  level?: CompressionLevel;
  onProgress?: (current: number, total: number) => void;
}

export interface CompressResult {
  bytes: Uint8Array;
  originalSize: number;
  compressedSize: number;
  savingsPercent: number;
}

export interface DocumentInsights {
  totalPages: number;
  wordCount: number;
  characterCount: number;
  readingTimeMinutes: number;
  keyTopics: string[];
  summaryParagraphs: string[];
  actionItems: string[];
}

export type ScanFilterMode = "original" | "grayscale" | "high-contrast" | "warm";

/**
 * Compresses a PDF on-device by optimizing resolution and JPEG quality per page.
 */
export async function compressPdf(
  sourceBytes: Uint8Array,
  options: CompressOptions = {},
): Promise<CompressResult> {
  const { level = "recommended", onProgress } = options;
  const originalSize = sourceBytes.length;

  let scale = 1.35;
  let quality = 0.72;

  if (level === "extreme") {
    scale = 1.0;
    quality = 0.55;
  } else if (level === "less") {
    scale = 1.8;
    quality = 0.85;
  }

  const loadingTask = pdfjs.getDocument({ data: sourceBytes.slice() });
  const pdfDocument = await loadingTask.promise;
  const totalPages = pdfDocument.numPages;

  const outputDoc = await PDFDocument.create();

  try {
    if (typeof document === "undefined") {
      // Node.js test environment fallback
      const sourcePdf = await PDFDocument.load(sourceBytes.slice());
      const copied = await outputDoc.copyPages(sourcePdf, sourcePdf.getPageIndices());
      copied.forEach((p) => outputDoc.addPage(p));
    } else {
      for (let pageNum = 1; pageNum <= totalPages; pageNum += 1) {
        if (onProgress) onProgress(pageNum, totalPages);

        const page = await pdfDocument.getPage(pageNum);
        const viewport = page.getViewport({ scale });

        const canvas = document.createElement("canvas");
        canvas.width = Math.floor(viewport.width);
        canvas.height = Math.floor(viewport.height);
        const ctx = canvas.getContext("2d")!;

        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        await page.render({ canvasContext: ctx, viewport }).promise;

        const blob = await new Promise<Blob>((res, rej) => {
          canvas.toBlob((b) => (b ? res(b) : rej(new Error("Canvas conversion failed"))), "image/jpeg", quality);
        });

        const imgBytes = new Uint8Array(await blob.arrayBuffer());
        const embedded = await outputDoc.embedJpg(imgBytes);

        const origViewport = page.getViewport({ scale: 1.0 });
        const outPage = outputDoc.addPage([origViewport.width, origViewport.height]);
        outPage.drawImage(embedded, {
          x: 0,
          y: 0,
          width: origViewport.width,
          height: origViewport.height,
        });
      }
    }

    const compressedBytes = await outputDoc.save({ useObjectStreams: true });
    const compressedSize = compressedBytes.length;
    const savingsPercent =
      originalSize > 0
        ? Math.max(0, Math.round(((originalSize - compressedSize) / originalSize) * 100))
        : 0;

    return {
      bytes: compressedBytes,
      originalSize,
      compressedSize,
      savingsPercent,
    };
  } finally {
    await pdfDocument.destroy();
  }
}

/**
 * Extracts structured Markdown text from a PDF document.
 */
export async function extractPdfToMarkdown(sourceBytes: Uint8Array): Promise<string> {
  const loadingTask = pdfjs.getDocument({ data: sourceBytes.slice() });
  const pdfDocument = await loadingTask.promise;
  const totalPages = pdfDocument.numPages;
  const markdownParts: string[] = [];

  try {
    for (let pageNum = 1; pageNum <= totalPages; pageNum += 1) {
      const page = await pdfDocument.getPage(pageNum);
      const textContent = await page.getTextContent();
      const items = textContent.items as Array<{ str?: string; transform?: number[]; height?: number }>;

      markdownParts.push(`## Page ${pageNum}\n`);

      let currentLine = "";
      let lastY: number | null = null;

      for (const item of items) {
        if (!item.str) continue;
        const str = item.str.trim();
        if (!str) continue;

        const currentY = item.transform ? Math.round(item.transform[5]) : null;

        if (lastY !== null && currentY !== null && Math.abs(currentY - lastY) > 8) {
          if (currentLine) {
            markdownParts.push(formatMarkdownLine(currentLine));
            currentLine = "";
          }
        }

        currentLine = currentLine ? `${currentLine} ${str}` : str;
        lastY = currentY;
      }

      if (currentLine) {
        markdownParts.push(formatMarkdownLine(currentLine));
      }

      if (pageNum < totalPages) {
        markdownParts.push("\n---\n");
      }
    }

    return markdownParts.join("\n\n");
  } finally {
    await pdfDocument.destroy();
  }
}

function formatMarkdownLine(line: string): string {
  const trimmed = line.trim();
  if (trimmed.startsWith("•") || trimmed.startsWith("-") || trimmed.startsWith("*")) {
    return `- ${trimmed.replace(/^[•\-*]\s*/, "")}`;
  }
  if (/^[A-Z\s\d:,.-]{5,40}$/.test(trimmed) && trimmed.length < 50) {
    return `### ${trimmed}`;
  }
  return trimmed;
}

const STOP_WORDS = new Set([
  "the", "and", "a", "to", "of", "in", "is", "that", "it", "for", "as", "with",
  "was", "on", "are", "by", "this", "be", "from", "at", "or", "an", "your",
  "not", "have", "has", "will", "our", "all", "can", "they", "we", "you",
  "page", "document", "more", "also", "their", "which", "into", "than", "other"
]);

/**
 * On-device client-side document intelligence and summary extractor.
 */
export async function analyzePdfDocument(sourceBytes: Uint8Array): Promise<DocumentInsights> {
  const loadingTask = pdfjs.getDocument({ data: sourceBytes.slice() });
  const pdfDocument = await loadingTask.promise;
  const totalPages = pdfDocument.numPages;

  let fullText = "";

  try {
    for (let pageNum = 1; pageNum <= totalPages; pageNum += 1) {
      const page = await pdfDocument.getPage(pageNum);
      const content = await page.getTextContent();
      const pageText = (content.items as Array<{ str?: string }>)
        .map((i) => i.str ?? "")
        .join(" ");
      fullText += ` ${pageText}`;
    }
  } finally {
    await pdfDocument.destroy();
  }

  const cleanText = fullText.replace(/\s+/g, " ").trim();
  const words = cleanText.split(/\s+/).filter(Boolean);
  const wordCount = words.length;
  const characterCount = cleanText.length;
  const readingTimeMinutes = Math.max(1, Math.round(wordCount / 200));

  // Extract key topics by word frequency
  const wordFreq: Record<string, number> = {};
  for (const w of words) {
    const word = w.toLowerCase().replace(/[^a-z0-9]/g, "");
    if (word.length >= 4 && !STOP_WORDS.has(word) && !/^\d+$/.test(word)) {
      wordFreq[word] = (wordFreq[word] ?? 0) + 1;
    }
  }

  const keyTopics = Object.entries(wordFreq)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 7)
    .map(([topic]) => topic.charAt(0).toUpperCase() + topic.slice(1));

  // Sentence extraction for summary and action items
  const sentences = cleanText
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 25 && s.length <= 250);

  const summaryParagraphs = sentences.slice(0, 4);

  const actionKeywords = ["must", "should", "ensure", "complete", "review", "submit", "prepare", "deliver", "verify", "update"];
  const actionItems = sentences
    .filter((s) => actionKeywords.some((kw) => s.toLowerCase().includes(kw)))
    .slice(0, 5);

  return {
    totalPages,
    wordCount,
    characterCount,
    readingTimeMinutes,
    keyTopics,
    summaryParagraphs: summaryParagraphs.length > 0 ? summaryParagraphs : ["Document contains concise tabular or image data."],
    actionItems: actionItems.length > 0 ? actionItems : ["No specific deadline or action clauses detected in document text."],
  };
}

/**
 * Compiles camera photos or scanned images with document contrast filters into a PDF.
 */
export async function compileScannedImagesToPdf(
  scans: Array<{ dataUrl: string; filter?: ScanFilterMode }>,
): Promise<Uint8Array> {
  if (scans.length === 0) throw new Error("At least one scan is required.");
  const pdfDoc = await PDFDocument.create();

  for (const scan of scans) {
    if (typeof Image === "undefined" || typeof document === "undefined") {
      // In Node environment / fallback
      const comma = scan.dataUrl.indexOf(",");
      const base64 = comma >= 0 ? scan.dataUrl.slice(comma + 1) : scan.dataUrl;
      const binary = atob(base64);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
      const embedded = scan.dataUrl.includes("png") ? await pdfDoc.embedPng(bytes) : await pdfDoc.embedJpg(bytes);
      const page = pdfDoc.addPage([embedded.width, embedded.height]);
      page.drawImage(embedded, { x: 0, y: 0, width: embedded.width, height: embedded.height });
    } else {
      const img = new Image();
      await new Promise<void>((res, rej) => {
        img.onload = () => res();
        img.onerror = rej;
        img.src = scan.dataUrl;
      });

      const canvas = document.createElement("canvas");
      canvas.width = img.naturalWidth || 800;
      canvas.height = img.naturalHeight || 1100;
      const ctx = canvas.getContext("2d", { willReadFrequently: true })!;

      ctx.drawImage(img, 0, 0);

      const filter = scan.filter ?? "original";

      if (filter !== "original") {
        const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const data = imgData.data;

        for (let i = 0; i < data.length; i += 4) {
          const r = data[i];
          const g = data[i + 1];
          const b = data[i + 2];
          const gray = 0.299 * r + 0.587 * g + 0.114 * b;

          if (filter === "grayscale") {
            data[i] = gray;
            data[i + 1] = gray;
            data[i + 2] = gray;
          } else if (filter === "high-contrast") {
            const high = gray > 140 ? 255 : Math.max(0, gray * 0.7);
            data[i] = high;
            data[i + 1] = high;
            data[i + 2] = high;
          } else if (filter === "warm") {
            data[i] = Math.min(255, r * 1.05);
            data[i + 1] = Math.min(255, g * 1.02);
            data[i + 2] = Math.max(0, b * 0.95);
          }
        }
        ctx.putImageData(imgData, 0, 0);
      }

      const jpegBlob = await new Promise<Blob>((res, rej) => {
        canvas.toBlob((b) => (b ? res(b) : rej(new Error("Failed to export scan"))), "image/jpeg", 0.88);
      });

      const bytes = new Uint8Array(await jpegBlob.arrayBuffer());
      const embedded = await pdfDoc.embedJpg(bytes);

      const page = pdfDoc.addPage([embedded.width, embedded.height]);
      page.drawImage(embedded, {
        x: 0,
        y: 0,
        width: embedded.width,
        height: embedded.height,
      });
    }
  }

  return await pdfDoc.save();
}

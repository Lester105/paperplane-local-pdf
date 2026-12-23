import type { CSSProperties } from "react";
import { NO_CROP } from "./annotations";
import type { ImageCrop } from "../types";

export type RenderedSize = { width: number; height: number };
export type ResizeBounds = { width: number; height: number };
export type Point = { x: number; y: number };

export function cropImageStyle(crop: ImageCrop = NO_CROP): CSSProperties {
  const visibleWidth = 1 - crop.left - crop.right;
  const visibleHeight = 1 - crop.top - crop.bottom;
  return {
    left: `${-(crop.left / visibleWidth) * 100}%`,
    top: `${-(crop.top / visibleHeight) * 100}%`,
    width: `${100 / visibleWidth}%`,
    height: `${100 / visibleHeight}%`,
  };
}

export function applyFrameGeometry(element: HTMLElement, annotation: { x: number; y: number; width: number; height: number; type?: string; crop?: ImageCrop }) {
  element.style.left = `${annotation.x * 100}%`;
  element.style.top = `${annotation.y * 100}%`;
  element.style.width = `${annotation.width * 100}%`;
  element.style.height = `${annotation.height * 100}%`;
  if (annotation.type !== "image") return;
  const picture = element.querySelector("img");
  if (!picture) return;
  const style = cropImageStyle(annotation.crop);
  picture.style.left = String(style.left);
  picture.style.top = String(style.top);
  picture.style.width = String(style.width);
  picture.style.height = String(style.height);
}

export function getPageLabel(index: number, total: number): string {
  return `Page ${index + 1} of ${total}`;
}

export async function savePdfFile(bytes: Uint8Array, defaultName: string): Promise<boolean> {
  if (typeof window !== "undefined" && "showSaveFilePicker" in window) {
    try {
      const handle = await (window as unknown as {
        showSaveFilePicker: (options: {
          suggestedName: string;
          types: Array<{ description: string; accept: Record<string, string[]> }>;
        }) => Promise<FileSystemFileHandle>;
      }).showSaveFilePicker({
        suggestedName: defaultName,
        types: [
          {
            description: "PDF Document",
            accept: { "application/pdf": [".pdf"] },
          },
        ],
      });
      const writable = await handle.createWritable();
      await writable.write(bytes as BlobPart);
      await writable.close();
      return true;
    } catch (err) {
      if (err instanceof Error && err.name === "AbortError") {
        return false;
      }
    }
  }

  const blob = new Blob([bytes as BlobPart], { type: "application/pdf" });
  const url = URL.createObjectURL(blob);
  const link = window.document.createElement("a");
  link.href = url;
  link.download = defaultName;
  link.click();
  URL.revokeObjectURL(url);
  return true;
}

export function downloadBlobFile(blob: Blob, defaultName: string) {
  const url = URL.createObjectURL(blob);
  const link = window.document.createElement("a");
  link.href = url;
  link.download = defaultName;
  link.click();
  URL.revokeObjectURL(url);
}

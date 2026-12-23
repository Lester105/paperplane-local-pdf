import { memo, useEffect, useRef, useState } from "react";
import { FileText } from "lucide-react";
import * as pdfjs from "pdfjs-dist";
import type { PageItem } from "../../types";

export interface PageThumbnailProps {
  page: PageItem;
  document: pdfjs.PDFDocumentProxy | null;
  isActive: boolean;
  index: number;
  total: number;
  onClick: () => void;
}

export const PageThumbnail = memo(function PageThumbnail({
  page,
  document,
  isActive,
  index,
  total,
  onClick,
}: PageThumbnailProps) {
  const thumbnailCanvas = useRef<HTMLCanvasElement>(null);
  const [thumbnailError, setThumbnailError] = useState(false);

  useEffect(() => {
    const canvas = thumbnailCanvas.current;
    if (!document || !canvas) return;
    let active = true;
    let renderTask: pdfjs.RenderTask | null = null;

    const render = async () => {
      try {
        const pdfPage = await document.getPage(page.sourceIndex + 1);
        if (!active) return;
        const rotation = ((pdfPage.rotate + page.rotation) % 360 + 360) % 360;
        const viewport = pdfPage.getViewport({ scale: 0.2, rotation });
        const context = canvas.getContext("2d", { alpha: false });
        if (!context) throw new Error("This browser could not create a thumbnail canvas.");
        canvas.width = Math.ceil(viewport.width);
        canvas.height = Math.ceil(viewport.height);
        renderTask = pdfPage.render({ canvasContext: context, viewport });
        await renderTask.promise;
      } catch (cause) {
        if (active && !(cause instanceof Error && cause.name === "RenderingCancelledException")) {
          setThumbnailError(true);
        }
      }
    };

    if (typeof IntersectionObserver === "undefined") {
      void render();
    } else {
      const observer = new IntersectionObserver(
        (entries) => {
          if (entries.some((entry) => entry.isIntersecting)) {
            observer.disconnect();
            void render();
          }
        },
        { root: canvas.closest(".page-list"), rootMargin: "100px" },
      );
      observer.observe(canvas);
    }

    return () => {
      active = false;
      renderTask?.cancel();
    };
  }, [document, page.rotation, page.sourceIndex]);

  return (
    <button
      className={`page-card${isActive ? " active" : ""}`}
      onClick={onClick}
      aria-current={isActive ? "page" : undefined}
    >
      <span className="thumbnail-frame">
        <canvas ref={thumbnailCanvas} />
        {thumbnailError && <FileText size={28} className="thumbnail-fallback" />}
      </span>
      <span className="page-card-label">
        <span>Page {index + 1}</span>
        <span className="page-card-count">{total} pages</span>
      </span>
    </button>
  );
});

import { memo, useState } from "react";
import { Image, X } from "lucide-react";
import { pdfToImages } from "../../../lib/pdf-tools";
import { downloadBlobFile } from "../../../lib/viewer-utils";

export interface PdfToImagesModalProps {
  sourceBytes: Uint8Array;
  fileName: string;
  totalPages: number;
  onClose: () => void;
}

export const PdfToImagesModal = memo(function PdfToImagesModal({
  sourceBytes,
  fileName,
  totalPages,
  onClose,
}: PdfToImagesModalProps) {
  const [format, setFormat] = useState<"png" | "jpeg">("png");
  const [scale, setScale] = useState(2.0);
  const [pageRange, setPageRange] = useState("all");
  const [isProcessing, setIsProcessing] = useState(false);
  const [statusMessage, setStatusMessage] = useState("");

  const handleExport = async () => {
    setIsProcessing(true);
    setStatusMessage("Rendering pages to images...");
    try {
      const results = await pdfToImages(sourceBytes, {
        format,
        scale,
        pageRange,
      });

      const cleanName = fileName.replace(/\.pdf$/i, "");
      const ext = format === "jpeg" ? "jpg" : "png";

      setStatusMessage(`Downloading ${results.length} image${results.length > 1 ? "s" : ""}...`);
      for (const item of results) {
        downloadBlobFile(item.blob, `${cleanName}_page_${item.pageNumber}.${ext}`);
      }
      onClose();
    } catch (err) {
      setStatusMessage(err instanceof Error ? err.message : "Failed to convert PDF to images.");
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose} role="presentation">
      <div
        className="modal-card modal-card-wide"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="pdf-to-images-title"
      >
        <div className="modal-header">
          <div className="modal-icon-badge primary">
            <Image size={20} />
          </div>
          <div className="modal-title-group" style={{ flex: 1 }}>
            <h3 id="pdf-to-images-title">Convert PDF to Images</h3>
            <p>Export pages directly to high-resolution PNG or JPG image files.</p>
          </div>
          <button
            type="button"
            className="icon-button"
            onClick={onClose}
            aria-label="Close dialog"
          >
            <X size={16} />
          </button>
        </div>

        <div className="tool-modal-body">
          <div className="form-row-2col">
            <div className="form-group">
              <label className="field-label" htmlFor="image-format">
                Image format
              </label>
              <div className="select-wrap">
                <select
                  id="image-format"
                  value={format}
                  onChange={(e) => setFormat(e.target.value as "png" | "jpeg")}
                >
                  <option value="png">PNG (Lossless, High Quality)</option>
                  <option value="jpeg">JPEG (Compressed, Smaller Size)</option>
                </select>
              </div>
            </div>

            <div className="form-group">
              <label className="field-label" htmlFor="image-scale">
                Quality / Resolution
              </label>
              <div className="select-wrap">
                <select
                  id="image-scale"
                  value={scale}
                  onChange={(e) => setScale(Number(e.target.value))}
                >
                  <option value={1.0}>1x Standard (Web resolution)</option>
                  <option value={1.5}>1.5x Medium Quality</option>
                  <option value={2.0}>2x High-DPI (Crisp text)</option>
                  <option value={3.0}>3x Ultra-High Print Quality</option>
                </select>
              </div>
            </div>
          </div>

          <div className="form-group">
            <label className="field-label" htmlFor="export-pages">
              Pages to export (e.g. "all" or "1-3, 5") — Total: {totalPages} pages
            </label>
            <input
              id="export-pages"
              type="text"
              className="text-input"
              value={pageRange}
              onChange={(e) => setPageRange(e.target.value)}
              placeholder="all"
            />
          </div>

          {statusMessage && <div className="alert-inline">{statusMessage}</div>}
        </div>

        <div className="modal-actions">
          <button type="button" className="button button-outline" onClick={onClose} disabled={isProcessing}>
            Cancel
          </button>
          <button
            type="button"
            className="button button-primary"
            onClick={() => void handleExport()}
            disabled={isProcessing}
          >
            {isProcessing ? "Rendering..." : "Export Images"}
          </button>
        </div>
      </div>
    </div>
  );
});

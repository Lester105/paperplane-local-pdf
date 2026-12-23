import { memo, useState } from "react";
import { Crop, X } from "lucide-react";
import { cropPdfPages, type CropMargins } from "../../../lib/pdf-phase2";
import { savePdfFile } from "../../../lib/viewer-utils";

export interface CropPdfModalProps {
  sourceBytes: Uint8Array;
  fileName: string;
  totalPages: number;
  onClose: () => void;
  onApplyToDocument: (updatedBytes: Uint8Array) => void;
}

export const CropPdfModal = memo(function CropPdfModal({
  sourceBytes,
  fileName,
  totalPages,
  onClose,
  onApplyToDocument,
}: CropPdfModalProps) {
  const [margins, setMargins] = useState<CropMargins>({
    topPercent: 5,
    bottomPercent: 5,
    leftPercent: 5,
    rightPercent: 5,
  });
  const [pageRange, setPageRange] = useState("all");
  const [isProcessing, setIsProcessing] = useState(false);

  const handleApply = async (directDownload = false) => {
    setIsProcessing(true);
    try {
      const cropped = await cropPdfPages(sourceBytes, margins, pageRange);
      if (directDownload) {
        const cleanName = fileName.replace(/\.pdf$/i, "");
        await savePdfFile(cropped, `${cleanName}_cropped.pdf`);
      } else {
        onApplyToDocument(cropped);
      }
      onClose();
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
        aria-labelledby="crop-pdf-title"
      >
        <div className="modal-header">
          <div className="modal-icon-badge primary">
            <Crop size={20} />
          </div>
          <div className="modal-title-group" style={{ flex: 1 }}>
            <h3 id="crop-pdf-title">Crop PDF Pages</h3>
            <p>Trim outer margins across all or selected document pages.</p>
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
              <div className="field-row">
                <label className="field-label" htmlFor="crop-top">
                  Top margin trim
                </label>
                <span className="field-value">{margins.topPercent}%</span>
              </div>
              <input
                id="crop-top"
                type="range"
                min="0"
                max="40"
                step="1"
                value={margins.topPercent}
                onChange={(e) =>
                  setMargins((prev) => ({ ...prev, topPercent: Number(e.target.value) }))
                }
              />
            </div>

            <div className="form-group">
              <div className="field-row">
                <label className="field-label" htmlFor="crop-bottom">
                  Bottom margin trim
                </label>
                <span className="field-value">{margins.bottomPercent}%</span>
              </div>
              <input
                id="crop-bottom"
                type="range"
                min="0"
                max="40"
                step="1"
                value={margins.bottomPercent}
                onChange={(e) =>
                  setMargins((prev) => ({ ...prev, bottomPercent: Number(e.target.value) }))
                }
              />
            </div>
          </div>

          <div className="form-row-2col">
            <div className="form-group">
              <div className="field-row">
                <label className="field-label" htmlFor="crop-left">
                  Left margin trim
                </label>
                <span className="field-value">{margins.leftPercent}%</span>
              </div>
              <input
                id="crop-left"
                type="range"
                min="0"
                max="40"
                step="1"
                value={margins.leftPercent}
                onChange={(e) =>
                  setMargins((prev) => ({ ...prev, leftPercent: Number(e.target.value) }))
                }
              />
            </div>

            <div className="form-group">
              <div className="field-row">
                <label className="field-label" htmlFor="crop-right">
                  Right margin trim
                </label>
                <span className="field-value">{margins.rightPercent}%</span>
              </div>
              <input
                id="crop-right"
                type="range"
                min="0"
                max="40"
                step="1"
                value={margins.rightPercent}
                onChange={(e) =>
                  setMargins((prev) => ({ ...prev, rightPercent: Number(e.target.value) }))
                }
              />
            </div>
          </div>

          <div className="form-group">
            <label className="field-label" htmlFor="crop-pages">
              Pages to crop (e.g. "all" or "1-3, 5") — Total: {totalPages} pages
            </label>
            <input
              id="crop-pages"
              type="text"
              className="text-input"
              value={pageRange}
              onChange={(e) => setPageRange(e.target.value)}
              placeholder="all"
            />
          </div>
        </div>

        <div className="modal-actions">
          <button type="button" className="button button-outline" onClick={onClose} disabled={isProcessing}>
            Cancel
          </button>
          <button
            type="button"
            className="button button-outline"
            onClick={() => void handleApply(true)}
            disabled={isProcessing}
          >
            Download PDF
          </button>
          <button
            type="button"
            className="button button-primary"
            onClick={() => void handleApply(false)}
            disabled={isProcessing}
          >
            {isProcessing ? "Cropping..." : "Apply to Editor"}
          </button>
        </div>
      </div>
    </div>
  );
});

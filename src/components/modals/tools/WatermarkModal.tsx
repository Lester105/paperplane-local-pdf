import { memo, useState } from "react";
import { Stamp, X } from "lucide-react";
import { ColorPickerDropdown } from "../../inspector/ColorPickerDropdown";
import { addWatermarkToPdf } from "../../../lib/pdf-tools";
import { savePdfFile } from "../../../lib/viewer-utils";

export interface WatermarkModalProps {
  sourceBytes: Uint8Array;
  fileName: string;
  totalPages: number;
  onClose: () => void;
  onApplyToDocument?: (updatedBytes: Uint8Array) => void;
}

export const WatermarkModal = memo(function WatermarkModal({
  sourceBytes,
  fileName,
  totalPages,
  onClose,
  onApplyToDocument,
}: WatermarkModalProps) {
  const [text, setText] = useState("CONFIDENTIAL");
  const [color, setColor] = useState("#e11d48");
  const [opacity, setOpacity] = useState(0.25);
  const [fontSize, setFontSize] = useState(48);
  const [rotationDegrees, setRotationDegrees] = useState(45);
  const [pageRange, setPageRange] = useState("all");
  const [isProcessing, setIsProcessing] = useState(false);

  const handleApply = async (directDownload = false) => {
    if (!text.trim()) return;
    setIsProcessing(true);
    try {
      const updated = await addWatermarkToPdf(sourceBytes, {
        text,
        color,
        opacity,
        fontSize,
        rotationDegrees,
        pageRange,
      });

      if (directDownload) {
        const cleanName = fileName.replace(/\.pdf$/i, "");
        await savePdfFile(updated, `${cleanName}_watermarked.pdf`);
      } else if (onApplyToDocument) {
        onApplyToDocument(updated);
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
        aria-labelledby="watermark-title"
      >
        <div className="modal-header">
          <div className="modal-icon-badge primary">
            <Stamp size={20} />
          </div>
          <div className="modal-title-group" style={{ flex: 1 }}>
            <h3 id="watermark-title">Add Watermark</h3>
            <p>Stamp custom text diagonally across your document pages.</p>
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
          <div className="form-group">
            <label className="field-label" htmlFor="watermark-text">
              Watermark text
            </label>
            <input
              id="watermark-text"
              type="text"
              className="text-input"
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="e.g. CONFIDENTIAL, DRAFT"
            />
          </div>

          <div className="form-row-2col">
            <div className="form-group">
              <label className="field-label">Color</label>
              <ColorPickerDropdown value={color} onChange={setColor} />
            </div>
            <div className="form-group">
              <div className="field-row">
                <label className="field-label" htmlFor="watermark-opacity">
                  Opacity
                </label>
                <span className="field-value">{Math.round(opacity * 100)}%</span>
              </div>
              <input
                id="watermark-opacity"
                type="range"
                min="10"
                max="90"
                step="5"
                value={Math.round(opacity * 100)}
                onChange={(e) => setOpacity(Number(e.target.value) / 100)}
              />
            </div>
          </div>

          <div className="form-row-2col">
            <div className="form-group">
              <div className="field-row">
                <label className="field-label" htmlFor="watermark-size">
                  Font size
                </label>
                <span className="field-value">{fontSize} pt</span>
              </div>
              <input
                id="watermark-size"
                type="range"
                min="24"
                max="96"
                step="4"
                value={fontSize}
                onChange={(e) => setFontSize(Number(e.target.value))}
              />
            </div>
            <div className="form-group">
              <div className="field-row">
                <label className="field-label" htmlFor="watermark-angle">
                  Rotation angle
                </label>
                <span className="field-value">{rotationDegrees}°</span>
              </div>
              <input
                id="watermark-angle"
                type="range"
                min="-90"
                max="90"
                step="5"
                value={rotationDegrees}
                onChange={(e) => setRotationDegrees(Number(e.target.value))}
              />
            </div>
          </div>

          <div className="form-group">
            <label className="field-label" htmlFor="watermark-pages">
              Pages to apply (e.g. "all" or "1-3, 5") — Total: {totalPages} pages
            </label>
            <input
              id="watermark-pages"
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
            disabled={!text.trim() || isProcessing}
          >
            Download PDF
          </button>
          <button
            type="button"
            className="button button-primary"
            onClick={() => void handleApply(false)}
            disabled={!text.trim() || isProcessing}
          >
            {isProcessing ? "Applying..." : "Apply to Editor"}
          </button>
        </div>
      </div>
    </div>
  );
});

import { memo, useState } from "react";
import { Hash, X } from "lucide-react";
import { ColorPickerDropdown } from "../../inspector/ColorPickerDropdown";
import {
  addPageNumbersToPdf,
  type PageNumberPosition,
} from "../../../lib/pdf-tools";
import { savePdfFile } from "../../../lib/viewer-utils";

export interface PageNumbersModalProps {
  sourceBytes: Uint8Array;
  fileName: string;
  totalPages: number;
  onClose: () => void;
  onApplyToDocument?: (updatedBytes: Uint8Array) => void;
}

const POSITION_OPTIONS: Array<{ value: PageNumberPosition; label: string }> = [
  { value: "bottom-center", label: "Bottom Center" },
  { value: "bottom-right", label: "Bottom Right" },
  { value: "bottom-left", label: "Bottom Left" },
  { value: "top-center", label: "Top Center" },
  { value: "top-right", label: "Top Right" },
  { value: "top-left", label: "Top Left" },
];

const FORMAT_OPTIONS = [
  { value: "Page {n} of {total}", label: "Page 1 of 5" },
  { value: "{n} / {total}", label: "1 / 5" },
  { value: "Page {n}", label: "Page 1" },
  { value: "{n}", label: "1" },
  { value: "- {n} -", label: "- 1 -" },
];

export const PageNumbersModal = memo(function PageNumbersModal({
  sourceBytes,
  fileName,
  totalPages,
  onClose,
  onApplyToDocument,
}: PageNumbersModalProps) {
  const [position, setPosition] = useState<PageNumberPosition>("bottom-center");
  const [format, setFormat] = useState("Page {n} of {total}");
  const [color, setColor] = useState("#475569");
  const [fontSize, setFontSize] = useState(10);
  const [margin, setMargin] = useState(25);
  const [startNumber, setStartNumber] = useState(1);
  const [pageRange, setPageRange] = useState("all");
  const [isProcessing, setIsProcessing] = useState(false);

  const handleApply = async (directDownload = false) => {
    setIsProcessing(true);
    try {
      const updated = await addPageNumbersToPdf(sourceBytes, {
        position,
        format,
        color,
        fontSize,
        margin,
        startNumber,
        pageRange,
      });

      if (directDownload) {
        const cleanName = fileName.replace(/\.pdf$/i, "");
        await savePdfFile(updated, `${cleanName}_numbered.pdf`);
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
        aria-labelledby="page-numbers-title"
      >
        <div className="modal-header">
          <div className="modal-icon-badge primary">
            <Hash size={20} />
          </div>
          <div className="modal-title-group" style={{ flex: 1 }}>
            <h3 id="page-numbers-title">Add Page Numbers</h3>
            <p>Insert headers or footers with automated page numbering.</p>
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
              <label className="field-label" htmlFor="number-position">
                Position
              </label>
              <div className="select-wrap">
                <select
                  id="number-position"
                  value={position}
                  onChange={(e) => setPosition(e.target.value as PageNumberPosition)}
                >
                  {POSITION_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="form-group">
              <label className="field-label" htmlFor="number-format">
                Format
              </label>
              <div className="select-wrap">
                <select
                  id="number-format"
                  value={format}
                  onChange={(e) => setFormat(e.target.value)}
                >
                  {FORMAT_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          <div className="form-row-2col">
            <div className="form-group">
              <label className="field-label">Color</label>
              <ColorPickerDropdown value={color} onChange={setColor} />
            </div>

            <div className="form-group">
              <div className="field-row">
                <label className="field-label" htmlFor="number-size">
                  Font size
                </label>
                <span className="field-value">{fontSize} pt</span>
              </div>
              <input
                id="number-size"
                type="range"
                min="8"
                max="24"
                step="1"
                value={fontSize}
                onChange={(e) => setFontSize(Number(e.target.value))}
              />
            </div>
          </div>

          <div className="form-row-2col">
            <div className="form-group">
              <div className="field-row">
                <label className="field-label" htmlFor="number-margin">
                  Margin from edge
                </label>
                <span className="field-value">{margin} pt</span>
              </div>
              <input
                id="number-margin"
                type="range"
                min="10"
                max="60"
                step="5"
                value={margin}
                onChange={(e) => setMargin(Number(e.target.value))}
              />
            </div>

            <div className="form-group">
              <label className="field-label" htmlFor="number-start">
                Start counting at
              </label>
              <input
                id="number-start"
                type="number"
                min="1"
                max="1000"
                className="text-input"
                value={startNumber}
                onChange={(e) => setStartNumber(Math.max(1, Number(e.target.value)))}
              />
            </div>
          </div>

          <div className="form-group">
            <label className="field-label" htmlFor="number-pages">
              Pages to apply (e.g. "all" or "1-3, 5") — Total: {totalPages} pages
            </label>
            <input
              id="number-pages"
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
            {isProcessing ? "Applying..." : "Apply to Editor"}
          </button>
        </div>
      </div>
    </div>
  );
});

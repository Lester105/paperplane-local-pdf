import { memo, useState } from "react";
import { Scissors, X } from "lucide-react";
import { splitPdf, type SplitMode } from "../../../lib/pdf-tools";
import { savePdfFile } from "../../../lib/viewer-utils";

export interface SplitPdfModalProps {
  sourceBytes: Uint8Array;
  fileName: string;
  totalPages: number;
  onClose: () => void;
}

export const SplitPdfModal = memo(function SplitPdfModal({
  sourceBytes,
  fileName,
  totalPages,
  onClose,
}: SplitPdfModalProps) {
  const [mode, setMode] = useState<SplitMode>("extract");
  const [rangeStr, setRangeStr] = useState("1-2");
  const [isProcessing, setIsProcessing] = useState(false);
  const [statusMessage, setStatusMessage] = useState("");

  const handleSplit = async () => {
    setIsProcessing(true);
    setStatusMessage("Generating split files...");
    try {
      const files = await splitPdf(sourceBytes, {
        mode,
        rangeStr,
        baseFileName: fileName,
      });

      setStatusMessage(`Downloading ${files.length} file${files.length > 1 ? "s" : ""}...`);
      for (const file of files) {
        await savePdfFile(file.bytes, file.fileName);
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
        aria-labelledby="split-pdf-title"
      >
        <div className="modal-header">
          <div className="modal-icon-badge primary">
            <Scissors size={20} />
          </div>
          <div className="modal-title-group" style={{ flex: 1 }}>
            <h3 id="split-pdf-title">Split PDF</h3>
            <p>Separate pages or extract specific page ranges into new documents.</p>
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
            <label className="field-label">Split method</label>
            <div className="split-mode-selector">
              <label className={`split-option${mode === "extract" ? " selected" : ""}`}>
                <input
                  type="radio"
                  name="split-mode"
                  checked={mode === "extract"}
                  onChange={() => setMode("extract")}
                />
                <div>
                  <strong>Extract specific pages</strong>
                  <small>Combine chosen pages (e.g. 1-3, 5) into a single new PDF</small>
                </div>
              </label>

              <label className={`split-option${mode === "split_all" ? " selected" : ""}`}>
                <input
                  type="radio"
                  name="split-mode"
                  checked={mode === "split_all"}
                  onChange={() => setMode("split_all")}
                />
                <div>
                  <strong>Split every page ({totalPages} files)</strong>
                  <small>Save each page as an individual 1-page PDF file</small>
                </div>
              </label>

              <label className={`split-option${mode === "split_ranges" ? " selected" : ""}`}>
                <input
                  type="radio"
                  name="split-mode"
                  checked={mode === "split_ranges"}
                  onChange={() => setMode("split_ranges")}
                />
                <div>
                  <strong>Split by custom range groups</strong>
                  <small>Separate into distinct files (e.g. 1-2, 3-5 creates 2 files)</small>
                </div>
              </label>
            </div>
          </div>

          {mode !== "split_all" && (
            <div className="form-group">
              <label className="field-label" htmlFor="split-ranges">
                {mode === "extract" ? "Pages to extract" : "Range groups (comma-separated)"}
              </label>
              <input
                id="split-ranges"
                type="text"
                className="text-input"
                value={rangeStr}
                onChange={(e) => setRangeStr(e.target.value)}
                placeholder={mode === "extract" ? "e.g. 1-3, 5" : "e.g. 1-2, 3-4"}
              />
              <span className="field-help">
                Total available pages: 1 to {totalPages}
              </span>
            </div>
          )}

          {statusMessage && <div className="alert-inline">{statusMessage}</div>}
        </div>

        <div className="modal-actions">
          <button type="button" className="button button-outline" onClick={onClose} disabled={isProcessing}>
            Cancel
          </button>
          <button
            type="button"
            className="button button-primary"
            onClick={() => void handleSplit()}
            disabled={isProcessing || (mode !== "split_all" && !rangeStr.trim())}
          >
            {isProcessing ? "Processing..." : "Split & Download"}
          </button>
        </div>
      </div>
    </div>
  );
});

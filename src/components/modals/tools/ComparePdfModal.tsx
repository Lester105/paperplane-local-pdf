import { memo, useRef, useState, type ChangeEvent } from "react";
import { ArrowLeftRight, ChevronLeft, ChevronRight, FileUp, X } from "lucide-react";
import { comparePdfPage, type CompareResult } from "../../../lib/pdf-phase2";

export interface ComparePdfModalProps {
  docABytes: Uint8Array;
  docAName: string;
  onClose: () => void;
}

export const ComparePdfModal = memo(function ComparePdfModal({
  docABytes,
  docAName,
  onClose,
}: ComparePdfModalProps) {
  const [docBBytes, setDocBBytes] = useState<Uint8Array | null>(null);
  const [docBName, setDocBName] = useState("");
  const [pageNumber, setPageNumber] = useState(1);
  const [isComparing, setIsComparing] = useState(false);
  const [result, setResult] = useState<CompareResult | null>(null);
  const [error, setError] = useState("");
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleSelectDocB = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setError("");
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      setDocBBytes(bytes);
      setDocBName(file.name);
      await runComparison(docABytes, bytes, 1);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load document.");
    }
  };

  const runComparison = async (bytesA: Uint8Array, bytesB: Uint8Array, page: number) => {
    setIsComparing(true);
    setError("");
    try {
      const res = await comparePdfPage(bytesA, bytesB, page);
      setResult(res);
      setPageNumber(page);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Comparison failed.");
    } finally {
      setIsComparing(false);
    }
  };

  const handlePrevPage = () => {
    if (pageNumber > 1 && docBBytes) {
      void runComparison(docABytes, docBBytes, pageNumber - 1);
    }
  };

  const handleNextPage = () => {
    if (docBBytes) {
      void runComparison(docABytes, docBBytes, pageNumber + 1);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose} role="presentation">
      <div
        className="modal-card modal-card-wide compare-modal-card"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="compare-pdf-title"
      >
        <div className="modal-header">
          <div className="modal-icon-badge primary">
            <ArrowLeftRight size={20} />
          </div>
          <div className="modal-title-group" style={{ flex: 1 }}>
            <h3 id="compare-pdf-title">Visual PDF Compare</h3>
            <p>Compare two versions of a document with pixel-accurate difference highlighting.</p>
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

        <input
          ref={fileInputRef}
          type="file"
          accept=".pdf,application/pdf"
          className="visually-hidden"
          onChange={handleSelectDocB}
        />

        <div className="tool-modal-body">
          {!docBBytes ? (
            <div
              className="image-drop-area"
              onClick={() => fileInputRef.current?.click()}
            >
              <FileUp size={28} />
              <span>Select the second PDF to compare against <b>{docAName}</b></span>
            </div>
          ) : (
            <div>
              <div className="compare-doc-header">
                <span className="compare-tag blue">Doc A: {docAName}</span>
                <span className="compare-tag purple">Doc B: {docBName}</span>
                {result && (
                  <span className={`diff-badge ${result.diffPercent > 0 ? "has-diff" : "no-diff"}`}>
                    {result.diffPercent > 0 ? `${result.diffPercent}% Changed` : "100% Identical"}
                  </span>
                )}
              </div>

              {result && (
                <div className="compare-visual-grid">
                  <div className="compare-pane">
                    <span className="pane-label">Visual Difference Map</span>
                    <div className="compare-preview-wrap">
                      <img src={result.diffDataUrl} alt="Visual Diff" />
                    </div>
                  </div>
                  <div className="compare-pane">
                    <span className="pane-label">Original (Doc A) vs Revised (Doc B)</span>
                    <div className="compare-preview-split">
                      <img src={result.docADataUrl} alt="Doc A" />
                      <img src={result.docBDataUrl} alt="Doc B" />
                    </div>
                  </div>
                </div>
              )}

              <div className="compare-pagination">
                <button
                  type="button"
                  className="button button-outline"
                  onClick={handlePrevPage}
                  disabled={pageNumber <= 1 || isComparing}
                >
                  <ChevronLeft size={14} /> Previous Page
                </button>
                <span>Page {pageNumber}</span>
                <button
                  type="button"
                  className="button button-outline"
                  onClick={handleNextPage}
                  disabled={isComparing}
                >
                  Next Page <ChevronRight size={14} />
                </button>
              </div>
            </div>
          )}

          {error && <div className="alert-inline alert-error">{error}</div>}
        </div>

        <div className="modal-actions">
          <button type="button" className="button button-outline" onClick={onClose}>
            Close
          </button>
          {docBBytes && (
            <button
              type="button"
              className="button button-outline"
              onClick={() => fileInputRef.current?.click()}
            >
              Change Comparison PDF
            </button>
          )}
        </div>
      </div>
    </div>
  );
});

import { memo, useState } from "react";
import { ArrowDown, Check, FileArchive, Sparkles, X } from "lucide-react";
import { compressPdf, type CompressionLevel, type CompressResult } from "../../../lib/pdf-phase3";
import { savePdfFile } from "../../../lib/viewer-utils";

export interface CompressPdfModalProps {
  sourceBytes: Uint8Array;
  fileName: string;
  onClose: () => void;
  onApplyToDocument: (updatedBytes: Uint8Array) => void;
}

export const CompressPdfModal = memo(function CompressPdfModal({
  sourceBytes,
  fileName,
  onClose,
  onApplyToDocument,
}: CompressPdfModalProps) {
  const [level, setLevel] = useState<CompressionLevel>("recommended");
  const [isCompressing, setIsCompressing] = useState(false);
  const [progress, setProgress] = useState<{ current: number; total: number } | null>(null);
  const [result, setResult] = useState<CompressResult | null>(null);
  const [error, setError] = useState("");

  const formatBytes = (bytes: number) => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  };

  const handleCompress = async () => {
    setIsCompressing(true);
    setError("");
    setResult(null);

    try {
      const res = await compressPdf(sourceBytes, {
        level,
        onProgress: (current, total) => setProgress({ current, total }),
      });
      setResult(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Compression failed.");
    } finally {
      setIsCompressing(false);
      setProgress(null);
    }
  };

  const handleDownload = async () => {
    if (!result) return;
    const cleanName = fileName.replace(/\.pdf$/i, "");
    await savePdfFile(result.bytes, `${cleanName}_compressed.pdf`);
    onClose();
  };

  const handleApplyToEditor = () => {
    if (!result) return;
    onApplyToDocument(result.bytes);
    onClose();
  };

  return (
    <div className="modal-backdrop" onClick={onClose} role="presentation">
      <div
        className="modal-card modal-card-wide"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="compress-pdf-title"
      >
        <div className="modal-header">
          <div className="modal-icon-badge primary">
            <FileArchive size={20} />
          </div>
          <div className="modal-title-group" style={{ flex: 1 }}>
            <h3 id="compress-pdf-title">Compress PDF</h3>
            <p>Reduce document file size with smart on-device canvas optimization.</p>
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
            <label className="field-label">Compression level</label>
            <div className="split-mode-selector">
              <label className={`split-option${level === "recommended" ? " selected" : ""}`}>
                <input
                  type="radio"
                  name="compress-level"
                  checked={level === "recommended"}
                  onChange={() => setLevel("recommended")}
                />
                <div>
                  <strong>Recommended Compression</strong>
                  <small>Best balance between high visual quality and significant size reduction (~40-70% savings)</small>
                </div>
              </label>

              <label className={`split-option${level === "extreme" ? " selected" : ""}`}>
                <input
                  type="radio"
                  name="compress-level"
                  checked={level === "extreme"}
                  onChange={() => setLevel("extreme")}
                />
                <div>
                  <strong>Extreme Compression</strong>
                  <small>Maximum size reduction for email attachments and web sharing (~70-90% savings)</small>
                </div>
              </label>

              <label className={`split-option${level === "less" ? " selected" : ""}`}>
                <input
                  type="radio"
                  name="compress-level"
                  checked={level === "less"}
                  onChange={() => setLevel("less")}
                />
                <div>
                  <strong>Less Compression / High Quality</strong>
                  <small>Preserves ultra-sharp text and graphics with gentle compression (~20-40% savings)</small>
                </div>
              </label>
            </div>
          </div>

          {result && (
            <div className="compress-result-box">
              <div className="compress-stat">
                <span className="stat-label">Original</span>
                <strong className="stat-val">{formatBytes(result.originalSize)}</strong>
              </div>
              <ArrowDown size={18} className="stat-arrow" />
              <div className="compress-stat">
                <span className="stat-label">Compressed</span>
                <strong className="stat-val green">{formatBytes(result.compressedSize)}</strong>
              </div>
              <div className="compress-badge">
                <Sparkles size={14} />
                <span>{result.savingsPercent}% Smaller</span>
              </div>
            </div>
          )}

          {progress && (
            <div className="alert-inline">
              Processing page {progress.current} of {progress.total}...
            </div>
          )}

          {error && <div className="alert-inline alert-error">{error}</div>}
        </div>

        <div className="modal-actions">
          <button type="button" className="button button-outline" onClick={onClose} disabled={isCompressing}>
            Cancel
          </button>
          {!result ? (
            <button
              type="button"
              className="button button-primary"
              onClick={() => void handleCompress()}
              disabled={isCompressing}
            >
              {isCompressing ? "Compressing..." : "Start Compression"}
            </button>
          ) : (
            <>
              <button type="button" className="button button-outline" onClick={() => void handleDownload()}>
                Download PDF
              </button>
              <button type="button" className="button button-primary" onClick={handleApplyToEditor}>
                <Check size={15} /> Apply to Editor
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
});

import { memo, useEffect, useState } from "react";
import { Check, Copy, Download, FileCode, Loader2, X } from "lucide-react";
import { extractPdfToMarkdown } from "../../../lib/pdf-phase3";

export interface PdfToMarkdownModalProps {
  sourceBytes: Uint8Array;
  fileName: string;
  onClose: () => void;
}

export const PdfToMarkdownModal = memo(function PdfToMarkdownModal({
  sourceBytes,
  fileName,
  onClose,
}: PdfToMarkdownModalProps) {
  const [markdown, setMarkdown] = useState<string>("");
  const [loading, setLoading] = useState<boolean>(true);
  const [copied, setCopied] = useState<boolean>(false);
  const [error, setError] = useState<string>("");

  useEffect(() => {
    let active = true;
    const runExtraction = async () => {
      setLoading(true);
      setError("");
      try {
        const md = await extractPdfToMarkdown(sourceBytes);
        if (active) {
          setMarkdown(md);
        }
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : "Failed to extract markdown from PDF.");
        }
      } finally {
        if (active) setLoading(false);
      }
    };

    runExtraction();
    return () => {
      active = false;
    };
  }, [sourceBytes]);

  const handleCopy = async () => {
    if (!markdown) return;
    try {
      await navigator.clipboard.writeText(markdown);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const handleDownload = () => {
    if (!markdown) return;
    const cleanName = fileName.replace(/\.pdf$/i, "");
    const blob = new Blob([markdown], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${cleanName}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="modal-backdrop" onClick={onClose} role="presentation">
      <div
        className="modal-card modal-card-wide"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="pdf-to-md-title"
      >
        <div className="modal-header">
          <div className="modal-icon-badge primary">
            <FileCode size={20} />
          </div>
          <div className="modal-title-group" style={{ flex: 1 }}>
            <h3 id="pdf-to-md-title">PDF to Markdown</h3>
            <p>Extract structured text, headings, and lists cleanly for LLMs and documentation.</p>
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
          {loading ? (
            <div style={{ padding: "40px 20px", textAlign: "center", color: "var(--text-secondary)" }}>
              <Loader2 size={32} className="spin-animation" style={{ margin: "0 auto 12px auto", display: "block" }} />
              <p style={{ margin: 0 }}>Extracting document structure and text...</p>
            </div>
          ) : error ? (
            <div className="tool-error-banner">{error}</div>
          ) : (
            <div className="form-group">
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
                <label className="field-label" style={{ margin: 0 }}>Extracted Markdown</label>
                <span className="field-value">{markdown.length.toLocaleString()} characters</span>
              </div>
              <textarea
                className="text-input"
                style={{
                  width: "100%",
                  height: "320px",
                  fontFamily: "var(--font-mono, monospace)",
                  fontSize: "12.5px",
                  lineHeight: "1.5",
                  resize: "vertical",
                  backgroundColor: "var(--bg-canvas, #181a1f)",
                  color: "var(--text-primary, #e2e8f0)",
                  border: "1px solid var(--border-color, #333)",
                  borderRadius: "6px",
                  padding: "10px",
                }}
                value={markdown}
                onChange={(e) => setMarkdown(e.target.value)}
                readOnly={false}
              />
            </div>
          )}
        </div>

        <div className="modal-footer">
          <button type="button" className="button button-outline" onClick={onClose}>
            Close
          </button>
          <button
            type="button"
            className="button button-outline"
            onClick={handleCopy}
            disabled={loading || !markdown}
          >
            {copied ? <Check size={15} /> : <Copy size={15} />}
            {copied ? "Copied!" : "Copy Markdown"}
          </button>
          <button
            type="button"
            className="button button-primary"
            onClick={handleDownload}
            disabled={loading || !markdown}
          >
            <Download size={15} /> Download .md
          </button>
        </div>
      </div>
    </div>
  );
});

import { memo, useEffect, useState } from "react";
import {
  BookOpen,
  BrainCircuit,
  CheckCircle2,
  Clock,
  Copy,
  FileText,
  Hash,
  ListTodo,
  Loader2,
  Sparkles,
  Tag,
  X,
} from "lucide-react";
import { analyzePdfDocument, type DocumentInsights } from "../../../lib/pdf-phase3";

export interface DocumentIntelligenceModalProps {
  sourceBytes: Uint8Array;
  fileName: string;
  onClose: () => void;
}

export const DocumentIntelligenceModal = memo(function DocumentIntelligenceModal({
  sourceBytes,
  fileName,
  onClose,
}: DocumentIntelligenceModalProps) {
  const [insights, setInsights] = useState<DocumentInsights | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string>("");
  const [copied, setCopied] = useState<boolean>(false);

  useEffect(() => {
    let active = true;
    const runAnalysis = async () => {
      setLoading(true);
      setError("");
      try {
        const res = await analyzePdfDocument(sourceBytes);
        if (active) setInsights(res);
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : "Document analysis failed.");
        }
      } finally {
        if (active) setLoading(false);
      }
    };

    runAnalysis();
    return () => {
      active = false;
    };
  }, [sourceBytes]);

  const handleCopySummary = async () => {
    if (!insights) return;
    const text = [
      `# Document Summary: ${fileName}`,
      `Pages: ${insights.totalPages} | Words: ${insights.wordCount} | Reading Time: ${insights.readingTimeMinutes} min`,
      `\n## Key Topics:`,
      insights.keyTopics.map((t) => `- ${t}`).join("\n"),
      `\n## Summary:`,
      insights.summaryParagraphs.map((p) => `- ${p}`).join("\n"),
      `\n## Action Items:`,
      insights.actionItems.map((a) => `- ${a}`).join("\n"),
    ].join("\n");

    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose} role="presentation">
      <div
        className="modal-card modal-card-wide"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="doc-intel-title"
      >
        <div className="modal-header">
          <div className="modal-icon-badge primary">
            <BrainCircuit size={20} />
          </div>
          <div className="modal-title-group" style={{ flex: 1 }}>
            <h3 id="doc-intel-title">Document Intelligence & Summary</h3>
            <p>100% private on-device document extraction, analytics, and action item detection.</p>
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
              <p style={{ margin: 0 }}>Reading document semantics and computing insights...</p>
            </div>
          ) : error ? (
            <div className="tool-error-banner">{error}</div>
          ) : insights ? (
            <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
              {/* Stat badges */}
              <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: "10px" }}>
                <div className="compare-diff-card">
                  <div className="compare-diff-card-label" style={{ display: "flex", alignItems: "center", gap: 4 }}>
                    <BookOpen size={12} /> Pages
                  </div>
                  <div className="compare-diff-card-value">{insights.totalPages}</div>
                </div>
                <div className="compare-diff-card">
                  <div className="compare-diff-card-label" style={{ display: "flex", alignItems: "center", gap: 4 }}>
                    <Hash size={12} /> Words
                  </div>
                  <div className="compare-diff-card-value">{insights.wordCount.toLocaleString()}</div>
                </div>
                <div className="compare-diff-card">
                  <div className="compare-diff-card-label" style={{ display: "flex", alignItems: "center", gap: 4 }}>
                    <Clock size={12} /> Read Time
                  </div>
                  <div className="compare-diff-card-value">~{insights.readingTimeMinutes} min</div>
                </div>
                <div className="compare-diff-card">
                  <div className="compare-diff-card-label" style={{ display: "flex", alignItems: "center", gap: 4 }}>
                    <FileText size={12} /> Characters
                  </div>
                  <div className="compare-diff-card-value">{insights.characterCount.toLocaleString()}</div>
                </div>
              </div>

              {/* Key Topics */}
              {insights.keyTopics.length > 0 && (
                <div>
                  <div className="section-label" style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 8 }}>
                    <Tag size={13} /> KEY CONCEPTS & TOPICS
                  </div>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: "6px" }}>
                    {insights.keyTopics.map((topic, idx) => (
                      <span
                        key={idx}
                        style={{
                          padding: "4px 10px",
                          borderRadius: "14px",
                          fontSize: "12px",
                          fontWeight: 500,
                          backgroundColor: "var(--accent-tint, rgba(59, 130, 246, 0.15))",
                          color: "var(--accent-color, #3b82f6)",
                          border: "1px solid var(--accent-border, rgba(59, 130, 246, 0.3))",
                        }}
                      >
                        {topic}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {/* Summary */}
              <div>
                <div className="section-label" style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 8 }}>
                  <Sparkles size={13} /> EXECUTIVE SUMMARY
                </div>
                <div
                  style={{
                    backgroundColor: "var(--bg-canvas, #181a1f)",
                    border: "1px solid var(--border-color, #333)",
                    borderRadius: "6px",
                    padding: "12px 14px",
                    fontSize: "13px",
                    lineHeight: "1.6",
                    color: "var(--text-primary)",
                  }}
                >
                  {insights.summaryParagraphs.map((p, idx) => (
                    <p key={idx} style={{ margin: idx === 0 ? 0 : "8px 0 0 0" }}>
                      {p}
                    </p>
                  ))}
                </div>
              </div>

              {/* Action items */}
              <div>
                <div className="section-label" style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 8 }}>
                  <ListTodo size={13} /> ACTION ITEMS & CLAUSES
                </div>
                <div
                  style={{
                    backgroundColor: "var(--bg-canvas, #181a1f)",
                    border: "1px solid var(--border-color, #333)",
                    borderRadius: "6px",
                    padding: "10px 14px",
                  }}
                >
                  {insights.actionItems.map((item, idx) => (
                    <div
                      key={idx}
                      style={{
                        display: "flex",
                        alignItems: "flex-start",
                        gap: 8,
                        fontSize: "12.5px",
                        lineHeight: "1.5",
                        padding: "4px 0",
                        color: "var(--text-secondary)",
                      }}
                    >
                      <CheckCircle2 size={15} style={{ flexShrink: 0, marginTop: 2, color: "#10b981" }} />
                      <span>{item}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ) : null}
        </div>

        <div className="modal-footer">
          <button type="button" className="button button-outline" onClick={onClose}>
            Close
          </button>
          <button
            type="button"
            className="button button-primary"
            onClick={handleCopySummary}
            disabled={loading || !insights}
          >
            <Copy size={15} />
            {copied ? "Copied Summary!" : "Copy Summary & Insights"}
          </button>
        </div>
      </div>
    </div>
  );
});

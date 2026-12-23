import { memo, useRef, useState } from "react";
import { Camera, Download, FileUp, Loader2, Trash2, Wand2, X } from "lucide-react";
import { compileScannedImagesToPdf, type ScanFilterMode } from "../../../lib/pdf-phase3";
import { savePdfFile } from "../../../lib/viewer-utils";

export interface ScanToPdfModalProps {
  onClose: () => void;
  onOpenGeneratedPdf: (file: File) => Promise<void> | void;
}

interface ScanItem {
  id: string;
  dataUrl: string;
  name: string;
  filter: ScanFilterMode;
}

export const ScanToPdfModal = memo(function ScanToPdfModal({
  onClose,
  onOpenGeneratedPdf,
}: ScanToPdfModalProps) {
  const [scans, setScans] = useState<ScanItem[]>([]);
  const [globalFilter, setGlobalFilter] = useState<ScanFilterMode>("high-contrast");
  const [isProcessing, setIsProcessing] = useState(false);
  const [error, setError] = useState("");
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFiles = (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setError("");

    Array.from(files).forEach((file) => {
      const reader = new FileReader();
      reader.onload = (e) => {
        const dataUrl = e.target?.result as string;
        if (dataUrl) {
          setScans((prev) => [
            ...prev,
            {
              id: Math.random().toString(36).substring(2, 9),
              dataUrl,
              name: file.name,
              filter: globalFilter,
            },
          ]);
        }
      };
      reader.readAsDataURL(file);
    });
  };

  const removeScan = (id: string) => {
    setScans((prev) => prev.filter((s) => s.id !== id));
  };

  const updateScanFilter = (id: string, filter: ScanFilterMode) => {
    setScans((prev) => prev.map((s) => (s.id === id ? { ...s, filter } : s)));
  };

  const applyGlobalFilter = (filter: ScanFilterMode) => {
    setGlobalFilter(filter);
    setScans((prev) => prev.map((s) => ({ ...s, filter })));
  };

  const handleGeneratePdf = async (openInEditor: boolean) => {
    if (scans.length === 0) return;
    setIsProcessing(true);
    setError("");

    try {
      const bytes = await compileScannedImagesToPdf(
        scans.map((s) => ({ dataUrl: s.dataUrl, filter: s.filter })),
      );

      const fileName = `scanned_document_${Date.now()}.pdf`;

      if (openInEditor) {
        const generatedFile = new File([bytes as BlobPart], fileName, {
          type: "application/pdf",
        });
        await onOpenGeneratedPdf(generatedFile);
        onClose();
      } else {
        await savePdfFile(bytes, fileName);
        onClose();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to compile scan to PDF.");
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
        aria-labelledby="scan-pdf-title"
      >
        <div className="modal-header">
          <div className="modal-icon-badge primary">
            <Camera size={20} />
          </div>
          <div className="modal-title-group" style={{ flex: 1 }}>
            <h3 id="scan-pdf-title">Scan to PDF</h3>
            <p>Convert photos and document scans with contrast enhancement & binarization.</p>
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
          {error && <div className="tool-error-banner">{error}</div>}

          {/* Filter options */}
          <div className="form-group">
            <label className="field-label">Document Enhancement Preset</label>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 8 }}>
              {[
                { id: "high-contrast", label: "High Contrast (Doc)", desc: "Crisp black & white text" },
                { id: "grayscale", label: "Grayscale", desc: "Smooth gray tones" },
                { id: "warm", label: "Paper Warmth", desc: "Warm book page tone" },
                { id: "original", label: "Original Color", desc: "Unfiltered photo" },
              ].map((f) => (
                <button
                  key={f.id}
                  type="button"
                  className={`button ${globalFilter === f.id ? "button-primary" : "button-outline"}`}
                  style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", padding: "8px 10px", height: "auto", textAlign: "left" }}
                  onClick={() => applyGlobalFilter(f.id as ScanFilterMode)}
                >
                  <span style={{ fontSize: "12px", fontWeight: 600 }}>{f.label}</span>
                  <span style={{ fontSize: "10.5px", opacity: 0.8, marginTop: 2 }}>{f.desc}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Upload area */}
          <div
            className="drop-zone"
            style={{ padding: "20px", cursor: "pointer", marginTop: 10 }}
            onClick={() => fileInputRef.current?.click()}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept="image/png, image/jpeg, image/webp"
              multiple
              style={{ display: "none" }}
              onChange={(e) => handleFiles(e.target.files)}
            />
            <FileUp size={28} style={{ color: "var(--accent-color)", marginBottom: 8 }} />
            <p style={{ margin: 0, fontWeight: 500, fontSize: "13px" }}>
              Click or drag to add photos or scans
            </p>
            <small style={{ color: "var(--text-secondary)", marginTop: 4 }}>
              Supports PNG, JPG, JPEG, WebP
            </small>
          </div>

          {/* Scanned pages list */}
          {scans.length > 0 && (
            <div style={{ marginTop: 16 }}>
              <div className="section-label" style={{ marginBottom: 8 }}>
                SCANNED PAGES ({scans.length})
              </div>
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fill, minmax(130px, 1fr))",
                  gap: 12,
                  maxHeight: "220px",
                  overflowY: "auto",
                  padding: "4px",
                }}
              >
                {scans.map((scan, idx) => (
                  <div
                    key={scan.id}
                    style={{
                      border: "1px solid var(--border-color)",
                      borderRadius: "6px",
                      overflow: "hidden",
                      backgroundColor: "var(--bg-canvas)",
                      position: "relative",
                      display: "flex",
                      flexDirection: "column",
                    }}
                  >
                    <div style={{ position: "relative", height: "120px", backgroundColor: "#000" }}>
                      <img
                        src={scan.dataUrl}
                        alt={`Scan ${idx + 1}`}
                        style={{
                          width: "100%",
                          height: "100%",
                          objectFit: "contain",
                          filter:
                            scan.filter === "grayscale"
                              ? "grayscale(100%)"
                              : scan.filter === "high-contrast"
                              ? "grayscale(100%) contrast(160%)"
                              : scan.filter === "warm"
                              ? "sepia(30%)"
                              : "none",
                        }}
                      />
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          removeScan(scan.id);
                        }}
                        style={{
                          position: "absolute",
                          top: 4,
                          right: 4,
                          backgroundColor: "rgba(0,0,0,0.6)",
                          color: "#fff",
                          border: "none",
                          borderRadius: "4px",
                          padding: "3px",
                          cursor: "pointer",
                        }}
                        aria-label="Remove page"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                    <div style={{ padding: "6px 8px", fontSize: "11px", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                      <span>Page {idx + 1}</span>
                      <select
                        value={scan.filter}
                        onChange={(e) => updateScanFilter(scan.id, e.target.value as ScanFilterMode)}
                        style={{
                          fontSize: "10px",
                          background: "var(--bg-card)",
                          color: "var(--text-primary)",
                          border: "1px solid var(--border-color)",
                          borderRadius: "4px",
                          padding: "1px 4px",
                        }}
                      >
                        <option value="high-contrast">Contrast</option>
                        <option value="grayscale">Gray</option>
                        <option value="warm">Warm</option>
                        <option value="original">Orig</option>
                      </select>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="modal-footer">
          <button type="button" className="button button-outline" onClick={onClose}>
            Cancel
          </button>
          <button
            type="button"
            className="button button-outline"
            onClick={() => handleGeneratePdf(false)}
            disabled={scans.length === 0 || isProcessing}
          >
            {isProcessing ? <Loader2 size={15} className="spin-animation" /> : <Download size={15} />}
            Download PDF
          </button>
          <button
            type="button"
            className="button button-primary"
            onClick={() => handleGeneratePdf(true)}
            disabled={scans.length === 0 || isProcessing}
          >
            {isProcessing ? <Loader2 size={15} className="spin-animation" /> : <Wand2 size={15} />}
            Open in Editor
          </button>
        </div>
      </div>
    </div>
  );
});

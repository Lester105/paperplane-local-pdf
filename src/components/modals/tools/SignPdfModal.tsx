import { memo, useEffect, useRef, useState, type MouseEvent, type TouchEvent } from "react";
import { Check, Eraser, PenTool, Type, Upload, X } from "lucide-react";
import type { ImageAnnotation } from "../../../types";

export interface SignPdfModalProps {
  onClose: () => void;
  onPlaceSignature: (annotation: ImageAnnotation) => void;
}

const STORAGE_KEY = "paperplane-saved-signatures";

export const SignPdfModal = memo(function SignPdfModal({
  onClose,
  onPlaceSignature,
}: SignPdfModalProps) {
  const [tab, setTab] = useState<"draw" | "type" | "upload" | "saved">("draw");
  const [typedName, setTypedName] = useState("");
  const [typedFont, setTypedFont] = useState<"cursive" | "serif" | "sans">("cursive");
  const [inkColor, setInkColor] = useState("#0f172a");
  const [savedSignatures, setSavedSignatures] = useState<string[]>([]);
  const [saveForLater, setSaveForLater] = useState(true);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const isDrawingRef = useRef(false);
  const lastPointRef = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (stored) setSavedSignatures(JSON.parse(stored));
    } catch {
      // ignore
    }
  }, []);

  const clearCanvas = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
  };

  const getCanvasCoords = (e: MouseEvent<HTMLCanvasElement> | TouchEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const clientX = "touches" in e ? e.touches[0].clientX : e.clientX;
    const clientY = "touches" in e ? e.touches[0].clientY : e.clientY;
    return {
      x: (clientX - rect.left) * (canvas.width / rect.width),
      y: (clientY - rect.top) * (canvas.height / rect.height),
    };
  };

  const handleStartDraw = (e: MouseEvent<HTMLCanvasElement> | TouchEvent<HTMLCanvasElement>) => {
    isDrawingRef.current = true;
    const pt = getCanvasCoords(e);
    lastPointRef.current = pt;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (ctx) {
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, 1.5, 0, Math.PI * 2);
      ctx.fillStyle = inkColor;
      ctx.fill();
    }
  };

  const handleDraw = (e: MouseEvent<HTMLCanvasElement> | TouchEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current || !lastPointRef.current) return;
    const pt = getCanvasCoords(e);
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!ctx) return;

    ctx.strokeStyle = inkColor;
    ctx.lineWidth = 3;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    ctx.beginPath();
    ctx.moveTo(lastPointRef.current.x, lastPointRef.current.y);
    ctx.lineTo(pt.x, pt.y);
    ctx.stroke();

    lastPointRef.current = pt;
  };

  const handleEndDraw = () => {
    isDrawingRef.current = false;
    lastPointRef.current = null;
  };

  const handleInsertDataUrl = (dataUrl: string) => {
    if (saveForLater) {
      const updated = [dataUrl, ...savedSignatures.filter((s) => s !== dataUrl)].slice(0, 6);
      setSavedSignatures(updated);
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
      } catch {
        // ignore
      }
    }

    const annotation: ImageAnnotation = {
      id: crypto.randomUUID(),
      type: "image",
      x: 0.35,
      y: 0.75,
      width: 0.3,
      height: 0.12,
      dataUrl,
      format: "png",
      layer: "front",
    };

    onPlaceSignature(annotation);
    onClose();
  };

  const handleCommitDrawn = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dataUrl = canvas.toDataURL("image/png");
    handleInsertDataUrl(dataUrl);
  };

  const handleCommitTyped = () => {
    if (!typedName.trim()) return;
    const canvas = document.createElement("canvas");
    canvas.width = 600;
    canvas.height = 200;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.fillStyle = inkColor;
    ctx.textBaseline = "middle";
    ctx.textAlign = "center";

    const fontStyle =
      typedFont === "cursive"
        ? 'italic 64px "Brush Script MT", "Caveat", "Segoe Script", cursive'
        : typedFont === "serif"
        ? 'italic 52px "Times New Roman", Georgia, serif'
        : '600 48px "Segoe UI", Arial, sans-serif';

    ctx.font = fontStyle;
    ctx.fillText(typedName, 300, 100);

    const dataUrl = canvas.toDataURL("image/png");
    handleInsertDataUrl(dataUrl);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      handleInsertDataUrl(String(reader.result));
    };
    reader.readAsDataURL(file);
  };

  return (
    <div className="modal-backdrop" onClick={onClose} role="presentation">
      <div
        className="modal-card modal-card-wide"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="sign-pdf-title"
      >
        <div className="modal-header">
          <div className="modal-icon-badge primary">
            <PenTool size={20} />
          </div>
          <div className="modal-title-group" style={{ flex: 1 }}>
            <h3 id="sign-pdf-title">Sign Document</h3>
            <p>Draw, type, or upload your signature to place on the page.</p>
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

        <div className="tool-modal-tabs">
          <button
            type="button"
            className={`tool-tab-btn${tab === "draw" ? " active" : ""}`}
            onClick={() => setTab("draw")}
          >
            <PenTool size={14} /> Draw
          </button>
          <button
            type="button"
            className={`tool-tab-btn${tab === "type" ? " active" : ""}`}
            onClick={() => setTab("type")}
          >
            <Type size={14} /> Type
          </button>
          <button
            type="button"
            className={`tool-tab-btn${tab === "upload" ? " active" : ""}`}
            onClick={() => setTab("upload")}
          >
            <Upload size={14} /> Upload
          </button>
          {savedSignatures.length > 0 && (
            <button
              type="button"
              className={`tool-tab-btn${tab === "saved" ? " active" : ""}`}
              onClick={() => setTab("saved")}
            >
              <Check size={14} /> Saved ({savedSignatures.length})
            </button>
          )}
        </div>

        <div className="tool-modal-body">
          {tab === "draw" && (
            <div>
              <div className="sign-canvas-container">
                <canvas
                  ref={canvasRef}
                  width={500}
                  height={180}
                  className="signature-canvas"
                  onMouseDown={handleStartDraw}
                  onMouseMove={handleDraw}
                  onMouseUp={handleEndDraw}
                  onMouseLeave={handleEndDraw}
                  onTouchStart={handleStartDraw}
                  onTouchMove={handleDraw}
                  onTouchEnd={handleEndDraw}
                />
                <button
                  type="button"
                  className="icon-button sign-clear-btn"
                  onClick={clearCanvas}
                  title="Clear signature"
                >
                  <Eraser size={14} /> Clear
                </button>
              </div>
              <div className="sign-color-row">
                <span className="field-label">Ink color:</span>
                {["#0f172a", "#1d4ed8", "#dc2626"].map((c) => (
                  <button
                    key={c}
                    type="button"
                    className={`sign-color-dot${inkColor === c ? " active" : ""}`}
                    style={{ backgroundColor: c }}
                    onClick={() => setInkColor(c)}
                    aria-label={`Ink color ${c}`}
                  />
                ))}
              </div>
            </div>
          )}

          {tab === "type" && (
            <div className="form-group">
              <label className="field-label" htmlFor="type-signature-input">
                Your full name
              </label>
              <input
                id="type-signature-input"
                type="text"
                className="text-input"
                value={typedName}
                onChange={(e) => setTypedName(e.target.value)}
                placeholder="e.g. Bradford Bonto"
              />
              <div className="sign-font-choices">
                <label className={`sign-font-option${typedFont === "cursive" ? " selected" : ""}`}>
                  <input
                    type="radio"
                    name="sign-font"
                    checked={typedFont === "cursive"}
                    onChange={() => setTypedFont("cursive")}
                  />
                  <span style={{ fontFamily: 'italic "Brush Script MT", cursive', fontSize: 20 }}>
                    {typedName || "Bradford Bonto"}
                  </span>
                </label>
                <label className={`sign-font-option${typedFont === "serif" ? " selected" : ""}`}>
                  <input
                    type="radio"
                    name="sign-font"
                    checked={typedFont === "serif"}
                    onChange={() => setTypedFont("serif")}
                  />
                  <span style={{ fontFamily: "Georgia, serif", fontStyle: "italic", fontSize: 17 }}>
                    {typedName || "Bradford Bonto"}
                  </span>
                </label>
              </div>
            </div>
          )}

          {tab === "upload" && (
            <div className="form-group">
              <label className="image-drop-area" htmlFor="upload-sig-file">
                <Upload size={24} />
                <span>Choose signature image (PNG or JPG with transparent/white background)</span>
                <input
                  id="upload-sig-file"
                  type="file"
                  accept="image/png,image/jpeg"
                  className="visually-hidden"
                  onChange={handleFileUpload}
                />
              </label>
            </div>
          )}

          {tab === "saved" && (
            <div className="saved-signatures-grid">
              {savedSignatures.map((sig, i) => (
                <div key={i} className="saved-sig-card" onClick={() => handleInsertDataUrl(sig)}>
                  <img src={sig} alt={`Saved signature ${i + 1}`} />
                </div>
              ))}
            </div>
          )}

          <label className="save-sig-checkbox">
            <input
              type="checkbox"
              checked={saveForLater}
              onChange={(e) => setSaveForLater(e.target.checked)}
            />
            <span>Remember signature on this device</span>
          </label>
        </div>

        <div className="modal-actions">
          <button type="button" className="button button-outline" onClick={onClose}>
            Cancel
          </button>
          {tab === "draw" && (
            <button type="button" className="button button-primary" onClick={handleCommitDrawn}>
              <Check size={15} /> Place Signature
            </button>
          )}
          {tab === "type" && (
            <button
              type="button"
              className="button button-primary"
              onClick={handleCommitTyped}
              disabled={!typedName.trim()}
            >
              <Check size={15} /> Place Signature
            </button>
          )}
        </div>
      </div>
    </div>
  );
});

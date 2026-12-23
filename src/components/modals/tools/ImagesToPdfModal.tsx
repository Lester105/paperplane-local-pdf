import { memo, useRef, useState, type ChangeEvent } from "react";
import { FileUp, FileText, ImagePlus, Trash2, X } from "lucide-react";
import { imagesToPdf, type ImageInput } from "../../../lib/pdf-tools";
import { savePdfFile } from "../../../lib/viewer-utils";

export interface ImagesToPdfModalProps {
  onClose: () => void;
  onOpenGeneratedPdf: (file: File) => Promise<void>;
}

interface ImageItem {
  id: string;
  name: string;
  previewUrl: string;
  bytes: Uint8Array;
  format: "png" | "jpeg";
}

export const ImagesToPdfModal = memo(function ImagesToPdfModal({
  onClose,
  onOpenGeneratedPdf,
}: ImagesToPdfModalProps) {
  const [images, setImages] = useState<ImageItem[]>([]);
  const [isProcessing, setIsProcessing] = useState(false);
  const [error, setError] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    if (files.length === 0) return;

    setError("");
    const newItems: ImageItem[] = [];

    for (const file of files) {
      const isPng = file.type === "image/png" || file.name.toLowerCase().endsWith(".png");
      const isJpg =
        file.type === "image/jpeg" ||
        file.name.toLowerCase().endsWith(".jpg") ||
        file.name.toLowerCase().endsWith(".jpeg");

      if (!isPng && !isJpg) {
        // Convert other image types (like webp) to PNG via canvas
        try {
          const dataUrl = await new Promise<string>((res, rej) => {
            const reader = new FileReader();
            reader.onload = () => res(String(reader.result));
            reader.onerror = rej;
            reader.readAsDataURL(file);
          });
          const img = new Image();
          await new Promise<void>((res, rej) => {
            img.onload = () => res();
            img.onerror = rej;
            img.src = dataUrl;
          });
          const canvas = document.createElement("canvas");
          canvas.width = img.naturalWidth;
          canvas.height = img.naturalHeight;
          const ctx = canvas.getContext("2d");
          if (ctx) {
            ctx.drawImage(img, 0, 0);
            const pngBlob = await new Promise<Blob>((res, rej) => {
              canvas.toBlob((b) => (b ? res(b) : rej(new Error("Canvas conversion failed"))), "image/png");
            });
            const bytes = new Uint8Array(await pngBlob.arrayBuffer());
            newItems.push({
              id: crypto.randomUUID(),
              name: file.name,
              previewUrl: URL.createObjectURL(pngBlob),
              bytes,
              format: "png",
            });
          }
        } catch {
          // Skip unsupported image
        }
      } else {
        const bytes = new Uint8Array(await file.arrayBuffer());
        newItems.push({
          id: crypto.randomUUID(),
          name: file.name,
          previewUrl: URL.createObjectURL(file),
          bytes,
          format: isPng ? "png" : "jpeg",
        });
      }
    }

    setImages((prev) => [...prev, ...newItems]);
    e.target.value = "";
  };

  const handleRemove = (id: string) => {
    setImages((prev) => prev.filter((img) => img.id !== id));
  };

  const handleGenerate = async (openInEditor = true) => {
    if (images.length === 0) return;
    setIsProcessing(true);
    setError("");

    try {
      const inputs: ImageInput[] = images.map((img) => ({
        bytes: img.bytes,
        format: img.format,
      }));

      const pdfBytes = await imagesToPdf(inputs);
      const generatedFile = new File([pdfBytes as BlobPart], "converted_images.pdf", {
        type: "application/pdf",
      });

      if (openInEditor) {
        await onOpenGeneratedPdf(generatedFile);
      } else {
        await savePdfFile(pdfBytes, "converted_images.pdf");
      }
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to generate PDF.");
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
        aria-labelledby="images-to-pdf-title"
      >
        <div className="modal-header">
          <div className="modal-icon-badge primary">
            <ImagePlus size={20} />
          </div>
          <div className="modal-title-group" style={{ flex: 1 }}>
            <h3 id="images-to-pdf-title">Convert Images to PDF</h3>
            <p>Combine multiple JPG, PNG, or WebP images into a single PDF document.</p>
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
          ref={inputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          multiple
          className="visually-hidden"
          onChange={handleFileChange}
        />

        <div className="tool-modal-body">
          <div
            className="image-drop-area"
            onClick={() => inputRef.current?.click()}
          >
            <FileUp size={24} />
            <span>Click or drag images here (JPG, PNG, WebP)</span>
          </div>

          {images.length > 0 && (
            <div className="images-list-grid">
              {images.map((item, index) => (
                <div key={item.id} className="image-preview-card">
                  <img src={item.previewUrl} alt={item.name} />
                  <div className="image-card-info">
                    <span className="image-card-name" title={item.name}>
                      {index + 1}. {item.name}
                    </span>
                    <button
                      type="button"
                      className="icon-button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleRemove(item.id);
                      }}
                      title="Remove image"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {error && <div className="alert-inline alert-error">{error}</div>}
        </div>

        <div className="modal-actions">
          <button type="button" className="button button-outline" onClick={onClose} disabled={isProcessing}>
            Cancel
          </button>
          <button
            type="button"
            className="button button-outline"
            onClick={() => void handleGenerate(false)}
            disabled={images.length === 0 || isProcessing}
          >
            Download PDF
          </button>
          <button
            type="button"
            className="button button-primary"
            onClick={() => void handleGenerate(true)}
            disabled={images.length === 0 || isProcessing}
          >
            <FileText size={15} />
            {isProcessing ? "Converting..." : "Open in Editor"}
          </button>
        </div>
      </div>
    </div>
  );
});

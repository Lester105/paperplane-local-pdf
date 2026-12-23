import { memo } from "react";
import { AlertCircle, Download, FileText, Trash2 } from "lucide-react";
import type { DocumentTab } from "../../lib/draft-storage";

export interface DocumentLimitModalProps {
  documents: DocumentTab[];
  pendingFile: File | null;
  onClose: () => void;
  onSaveAndReplace: (doc: DocumentTab) => void;
  onRemoveAndReplace: (doc: DocumentTab) => void;
}

export const DocumentLimitModal = memo(function DocumentLimitModal({
  documents,
  onClose,
  onSaveAndReplace,
  onRemoveAndReplace,
}: DocumentLimitModalProps) {
  return (
    <div className="modal-backdrop" onClick={onClose} role="presentation">
      <div
        className="modal-card modal-card-wide"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="limit-dialog-title"
      >
        <div className="modal-header">
          <div className="modal-icon-badge warning">
            <AlertCircle size={20} />
          </div>
          <div className="modal-title-group">
            <h3 id="limit-dialog-title">Document limit reached (5 max)</h3>
            <p>
              You have reached the maximum limit of 5 open documents. Please save or remove one of the open
              documents to open another file.
            </p>
          </div>
        </div>
        <div className="limit-docs-list">
          {documents.map((doc) => (
            <div key={doc.id} className="limit-doc-item">
              <div className="limit-doc-info">
                <FileText size={15} />
                <span title={doc.fileName}>{doc.fileName}</span>
              </div>
              <div className="limit-doc-actions">
                <button
                  type="button"
                  className="button button-outline button-sm"
                  onClick={() => onSaveAndReplace(doc)}
                >
                  <Download size={13} /> Save & Close
                </button>
                <button
                  type="button"
                  className="button button-danger button-sm"
                  onClick={() => onRemoveAndReplace(doc)}
                >
                  <Trash2 size={13} /> Remove
                </button>
              </div>
            </div>
          ))}
        </div>
        <div className="modal-actions">
          <button type="button" className="button button-outline" onClick={onClose}>
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
});

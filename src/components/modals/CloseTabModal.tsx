import { memo } from "react";
import { Download, FileText, Trash2 } from "lucide-react";
import type { DocumentTab } from "../../lib/draft-storage";

export interface CloseTabModalProps {
  tab: DocumentTab;
  onCancel: () => void;
  onSave: () => void;
  onRemove: () => void;
}

export const CloseTabModal = memo(function CloseTabModal({
  tab,
  onCancel,
  onSave,
  onRemove,
}: CloseTabModalProps) {
  return (
    <div className="modal-backdrop" onClick={onCancel} role="presentation">
      <div
        className="modal-card"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="close-tab-title"
      >
        <div className="modal-header">
          <div className="modal-icon-badge primary">
            <FileText size={20} />
          </div>
          <div className="modal-title-group">
            <h3 id="close-tab-title">Close document?</h3>
            <p>
              <b>{tab.fileName}</b> has unsaved changes. Would you like to save it before closing?
            </p>
          </div>
        </div>
        <div className="modal-actions">
          <button type="button" className="button button-outline" onClick={onCancel}>
            Cancel
          </button>
          <button type="button" className="button button-danger" onClick={onRemove}>
            <Trash2 size={15} /> Remove
          </button>
          <button type="button" className="button button-primary" onClick={onSave}>
            <Download size={15} /> Save & Close
          </button>
        </div>
      </div>
    </div>
  );
});

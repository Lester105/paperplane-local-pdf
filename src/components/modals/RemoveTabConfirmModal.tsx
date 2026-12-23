import { memo } from "react";
import { Trash2 } from "lucide-react";
import type { DocumentTab } from "../../lib/draft-storage";

export interface RemoveTabConfirmModalProps {
  tab: DocumentTab;
  onCancel: () => void;
  onConfirmRemove: () => void;
}

export const RemoveTabConfirmModal = memo(function RemoveTabConfirmModal({
  tab,
  onCancel,
  onConfirmRemove,
}: RemoveTabConfirmModalProps) {
  return (
    <div className="modal-backdrop" onClick={onCancel} role="presentation">
      <div
        className="modal-card"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="remove-dialog-title"
      >
        <div className="modal-header">
          <div className="modal-icon-badge danger">
            <Trash2 size={20} />
          </div>
          <div className="modal-title-group">
            <h3 id="remove-dialog-title">Remove document?</h3>
            <p>
              Are you sure you want to remove <b>{tab.fileName}</b>? Any unsaved edits will be permanently lost.
            </p>
          </div>
        </div>
        <div className="modal-actions">
          <button type="button" className="button button-outline" onClick={onCancel}>
            Cancel
          </button>
          <button type="button" className="button button-danger" onClick={onConfirmRemove}>
            <Trash2 size={15} /> Remove document
          </button>
        </div>
      </div>
    </div>
  );
});

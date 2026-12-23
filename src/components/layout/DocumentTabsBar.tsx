import { memo } from "react";
import { FileText, Plus, X } from "lucide-react";
import type { DocumentTab } from "../../lib/draft-storage";

export const MAX_DOCUMENTS = 5;

export interface DocumentTabsBarProps {
  documents: DocumentTab[];
  activeDocId: string | null;
  onSwitchTab: (doc: DocumentTab) => void;
  onCloseTab: (doc: DocumentTab) => void;
  onNewTab: () => void;
}

export const DocumentTabsBar = memo(function DocumentTabsBar({
  documents,
  activeDocId,
  onSwitchTab,
  onCloseTab,
  onNewTab,
}: DocumentTabsBarProps) {
  if (documents.length === 0) return null;

  return (
    <nav className="document-tabs-bar" aria-label="Open documents">
      {documents.map((doc) => {
        const isActive = doc.id === activeDocId;
        return (
          <div
            key={doc.id}
            role="tab"
            aria-selected={isActive}
            className={`document-tab${isActive ? " active" : ""}`}
            onClick={() => onSwitchTab(doc)}
          >
            <FileText size={13} className="tab-icon" />
            <span className="tab-title" title={doc.fileName}>
              {doc.fileName}
            </span>
            <button
              type="button"
              className="tab-close-btn"
              title={`Close ${doc.fileName}`}
              aria-label={`Close ${doc.fileName}`}
              onClick={(e) => {
                e.stopPropagation();
                onCloseTab(doc);
              }}
            >
              <X size={12} />
            </button>
          </div>
        );
      })}
      {documents.length < MAX_DOCUMENTS && (
        <button
          type="button"
          className="tab-add-btn"
          onClick={onNewTab}
          title="Open another PDF document (up to 5)"
          aria-label="Open another PDF document"
        >
          <Plus size={13} />
          <span>New tab</span>
        </button>
      )}
    </nav>
  );
});

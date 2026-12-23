import { memo } from "react";
import { ArrowLeft, CloudOff, Download, FileText, Moon, Plus, Sun, Trash2, Upload, X } from "lucide-react";
import type { DocumentTab } from "../../lib/draft-storage";

export const MAX_DOCUMENTS = 5;

export interface HeaderProps {
  darkMode: boolean;
  toggleDarkMode: () => void;
  sourceBytes: Uint8Array | null;
  viewMode: "home" | "editor";
  fileName: string;
  documents: DocumentTab[];
  activeDocId: string | null;
  onGoHome: () => void;
  onOpenPdf: () => void;
  onSavePdf: () => void;
  onRemoveDocument: () => void;
  onSwitchTab: (doc: DocumentTab) => void;
  onCloseTab: (doc: DocumentTab) => void;
  onNewTab: () => void;
}

export const Header = memo(function Header({
  darkMode,
  toggleDarkMode,
  sourceBytes,
  viewMode,
  fileName,
  documents,
  activeDocId,
  onGoHome,
  onOpenPdf,
  onSavePdf,
  onRemoveDocument,
  onSwitchTab,
  onCloseTab,
  onNewTab,
}: HeaderProps) {
  return (
    <header className="topbar">
      <div className="brand-group">
        {sourceBytes && viewMode === "editor" && (
          <button
            type="button"
            className="brand-back-button"
            onClick={onGoHome}
            title="Return to home screen"
            aria-label="Return to home screen"
          >
            <ArrowLeft size={16} />
          </button>
        )}
        <button
          type="button"
          className="brand-button"
          onClick={onGoHome}
          title="Return to home screen"
          aria-label="Paperplane — Return to home screen"
        >
          <img
            className="brand-logo"
            src={`${import.meta.env.BASE_URL}${
              darkMode ? "paperplane-logo-header-dark.png" : "paperplane-logo-header.png"
            }`}
            alt="Paperplane"
          />
        </button>
        <span className="brand-divider" />
        {sourceBytes && viewMode === "editor" ? (
          <div className="document-tabs-inline" role="tablist" aria-label="Open documents">
            {documents.length > 0 ? (
              documents.map((doc) => {
                const isActive = doc.id === activeDocId;
                return (
                  <div
                    key={doc.id}
                    role="tab"
                    aria-selected={isActive}
                    className={`document-tab${isActive ? " active" : ""}`}
                    onClick={() => onSwitchTab(doc)}
                    title={doc.fileName}
                  >
                    <FileText size={13} className="tab-icon" />
                    <span className="tab-title">
                      {doc.fileName}
                    </span>
                    {documents.length > 1 && (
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
                    )}
                  </div>
                );
              })
            ) : (
              <div className="document-title">
                <span className="pdf-file-icon">PDF</span>
                <span className="document-title-text" title={fileName}>
                  {fileName}
                </span>
              </div>
            )}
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
            <span className="local-badge">
              <CloudOff size={12} /> Local
            </span>
          </div>
        ) : (
          <span className="product-label">PDF studio</span>
        )}
      </div>

      <div className="topbar-actions">
        {sourceBytes && viewMode === "editor" && (
          <>
            <button
              type="button"
              className="button button-remove-doc"
              onClick={onRemoveDocument}
              title="Remove this document"
              aria-label="Remove this document"
            >
              <Trash2 size={15} /> Remove document
            </button>
            <button className="button button-outline button-open" onClick={onOpenPdf}>
              <Upload size={15} /> Open PDF
            </button>
            <button className="button button-primary" disabled={!sourceBytes} onClick={onSavePdf}>
              <Download size={15} /> Save PDF
            </button>
          </>
        )}
        <button
          type="button"
          className="theme-toggle-button"
          onClick={toggleDarkMode}
          title={darkMode ? "Switch to light mode" : "Switch to dark mode"}
          aria-label={darkMode ? "Switch to light mode" : "Switch to dark mode"}
        >
          {darkMode ? <Sun size={16} /> : <Moon size={16} />}
        </button>
      </div>
    </header>
  );
});

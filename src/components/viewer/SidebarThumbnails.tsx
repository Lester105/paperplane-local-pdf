import { memo } from "react";
import { Files, Plus, ShieldCheck } from "lucide-react";
import * as pdfjs from "pdfjs-dist";
import { PageThumbnail } from "./PageThumbnail";
import type { PageItem } from "../../types";

export interface SidebarThumbnailsProps {
  sidebarOpen: boolean;
  pages: PageItem[];
  selectedPageId: string | null;
  thumbnailDocument: pdfjs.PDFDocumentProxy | null;
  onSelectPage: (pageId: string) => void;
  onMergeClick?: () => void;
  focusPage?: boolean;
  onToggleFocusPage?: () => void;
}

export const SidebarThumbnails = memo(function SidebarThumbnails({
  sidebarOpen,
  pages,
  selectedPageId,
  thumbnailDocument,
  onSelectPage,
  onMergeClick,
  focusPage = false,
  onToggleFocusPage,
}: SidebarThumbnailsProps) {
  return (
    <aside className={`page-sidebar${sidebarOpen ? " open" : ""}`}>
      <div className="sidebar-heading">
        <div>
          <span className="sidebar-eyebrow">DOCUMENT</span>
          <h2>
            Pages <span>{pages.length}</span>
          </h2>
        </div>
        {onToggleFocusPage ? (
          <label
            className="focus-switch-wrap"
            title={focusPage ? "Focus mode active: viewing single page" : "Focus mode: view active page only"}
          >
            <span className="focus-switch-label">Focus</span>
            <button
              type="button"
              role="switch"
              aria-checked={focusPage}
              aria-label="Toggle focus page mode"
              className={`switch-toggle${focusPage ? " checked" : ""}`}
              onClick={onToggleFocusPage}
            >
              <span className="switch-knob" />
            </button>
          </label>
        ) : onMergeClick ? (
          <button
            type="button"
            className="icon-button subtle"
            aria-label="Merge another PDF"
            title="Merge another PDF"
            onClick={onMergeClick}
          >
            <Plus size={17} />
          </button>
        ) : null}
      </div>
      {onMergeClick && (
        <button type="button" className="merge-button" onClick={onMergeClick}>
          <Files size={15} />
          <span>Merge another PDF</span>
          <Plus size={15} />
        </button>
      )}
      <div className="page-list">
        {pages.map((page, index) => (
          <PageThumbnail
            key={page.id}
            page={page}
            document={thumbnailDocument}
            isActive={page.id === selectedPageId}
            index={index}
            total={pages.length}
            onClick={() => onSelectPage(page.id)}
          />
        ))}
      </div>
      <div className="sidebar-footer">
        <div className="privacy-note">
          <ShieldCheck size={15} />
          <span>
            <b>Private by design</b>
            <small>Your PDF stays on this device.</small>
          </span>
        </div>
      </div>
    </aside>
  );
});

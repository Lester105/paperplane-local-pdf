import { memo } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Highlighter,
  ImagePlus,
  MousePointer2,
  PanelRight,
  PenLine,
  Redo2,
  Stamp,
  Type,
  Undo2,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import type { ToolMode } from "../../types";

export interface MainToolbarProps {
  fileName?: string;
  tool: ToolMode;
  setTool: (tool: ToolMode) => void;
  undoCount: number;
  redoCount: number;
  undoEdit: () => void;
  redoEdit: () => void;
  onAddPicture: () => void;
  currentPageIndex: number;
  totalPages: number;
  onPrevPage: () => void;
  onNextPage: () => void;
  zoom: number;
  setZoom: React.Dispatch<React.SetStateAction<number>>;
  setInspectorOpen: (open: boolean) => void;
}

export const MainToolbar = memo(function MainToolbar({
  fileName,
  tool,
  setTool,
  undoCount,
  redoCount,
  undoEdit,
  redoEdit,
  onAddPicture,
  currentPageIndex,
  totalPages,
  onPrevPage,
  onNextPage,
  zoom,
  setZoom,
  setInspectorOpen,
}: MainToolbarProps) {
  return (
    <div className="document-toolbar">
      {fileName && (
        <div className="toolbar-file-info" title={fileName}>
          <span className="pdf-file-icon">PDF</span>
          <span className="toolbar-file-name">{fileName}</span>
          <span className="toolbar-separator" />
        </div>
      )}
      <div className="tool-group">
        <button
          className={`tool-button${tool === "select" ? " active" : ""}`}
          onClick={() => setTool("select")}
          title="Select"
        >
          <MousePointer2 size={16} />
          <span>Select</span>
        </button>
        <span className="toolbar-separator" />
        <button
          className={`tool-button${tool === "text" ? " active" : ""}`}
          onClick={() => setTool("text")}
          title="Add text"
        >
          <Type size={16} />
          <span>Text</span>
        </button>
        <button
          className={`tool-button${tool === "highlight" ? " active" : ""}`}
          onClick={() => setTool("highlight")}
          title="Highlight"
        >
          <Highlighter size={16} />
          <span>Highlight</span>
        </button>
        <button
          className={`tool-button${tool === "draw" ? " active" : ""}`}
          onClick={() => setTool("draw")}
          title="Draw"
        >
          <PenLine size={16} />
          <span>Draw</span>
        </button>
        <button className="tool-button" onClick={onAddPicture} title="Add picture">
          <ImagePlus size={16} />
          <span>Picture</span>
        </button>
        <button
          className={`tool-button${tool === "watermark" ? " active" : ""}`}
          onClick={() => setTool("watermark")}
          title="Watermark"
        >
          <Stamp size={16} />
          <span>Watermark</span>
        </button>
        <span className="toolbar-separator" />
        <button
          className="button button-outline undo-button"
          disabled={undoCount === 0}
          title="Undo last edit (Ctrl+Z)"
          aria-label="Undo last edit"
          onClick={undoEdit}
        >
          <Undo2 size={15} />
          <span>Undo</span>
          <kbd>Ctrl Z</kbd>
        </button>
        <button
          className="button button-outline redo-button"
          disabled={redoCount === 0}
          title="Redo last undone edit (Ctrl+Y)"
          aria-label="Redo last undone edit"
          onClick={redoEdit}
        >
          <Redo2 size={15} />
          <span>Redo</span>
          <kbd>Ctrl Y</kbd>
        </button>
      </div>

      <div className="toolbar-right">
        <button
          className="icon-button mobile-inspector-toggle"
          onClick={() => setInspectorOpen(true)}
          aria-label="Open edit panel"
          title="Open edit panel"
        >
          <PanelRight size={16} />
        </button>
        <span className="page-indicator">
          <button
            className="icon-button mini"
            disabled={currentPageIndex <= 0}
            onClick={onPrevPage}
            aria-label="Previous page"
          >
            <ChevronLeft size={16} />
          </button>
          <b>{currentPageIndex + 1}</b>
          <span>/</span>
          {totalPages}
          <button
            className="icon-button mini"
            disabled={currentPageIndex >= totalPages - 1}
            onClick={onNextPage}
            aria-label="Next page"
          >
            <ChevronRight size={16} />
          </button>
        </span>
        <span className="toolbar-separator" />
        <button
          className="icon-button mini"
          onClick={() => setZoom((value) => Math.max(0.4, Math.round((value - 0.1) * 100) / 100))}
          aria-label="Zoom out"
        >
          <ZoomOut size={16} />
        </button>
        <span className="zoom-label">{Math.round(zoom * 100)}%</span>
        <button
          className="icon-button mini"
          onClick={() => setZoom((value) => Math.min(1.6, Math.round((value + 0.1) * 100) / 100))}
          aria-label="Zoom in"
        >
          <ZoomIn size={16} />
        </button>
      </div>
    </div>
  );
});

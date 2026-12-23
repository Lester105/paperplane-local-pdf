import { memo } from "react";
import {
  ArrowDown,
  ArrowUp,
  Bold,
  BringToFront,
  ChevronDown,
  ChevronRight,
  CircleHelp,
  CloudOff,
  Copy,
  Crop,
  Download,
  Files,
  FileText,
  Highlighter,
  ImagePlus,
  Info,
  Italic,
  MoveUpRight,
  PenLine,
  RotateCw,
  SendToBack,
  Trash2,
  Type,
  X,
} from "lucide-react";
import { ColorPickerDropdown } from "./ColorPickerDropdown";
import type { Annotation, FontName, PageItem } from "../../types";

export interface InspectorPanelProps {
  inspectorOpen: boolean;
  setInspectorOpen: (open: boolean) => void;
  rightPanel: "properties" | "tools";
  setRightPanel: (panel: "properties" | "tools") => void;
  selectedAnnotation: Annotation | null;
  annotationFont: FontName;
  currentPage: PageItem | null;
  currentPageIndex: number;
  pages: PageItem[];
  updateAnnotation: (id: string, patch: Partial<Annotation>) => void;
  deleteSelectedAnnotation: () => void;
  resetImageCrop: (annotation: Extract<Annotation, { type: "image" }>) => void;
  movePage: (index: number, direction: -1 | 1) => void;
  rotatePage: () => void;
  duplicatePage: () => void;
  deletePage: () => void;
  onDownloadPage: () => void;
  onMergePdfs: () => void;
}

export const InspectorPanel = memo(function InspectorPanel({
  inspectorOpen,
  setInspectorOpen,
  rightPanel,
  setRightPanel,
  selectedAnnotation,
  annotationFont,
  currentPage,
  currentPageIndex,
  pages,
  updateAnnotation,
  deleteSelectedAnnotation,
  resetImageCrop,
  movePage,
  rotatePage,
  duplicatePage,
  deletePage,
  onDownloadPage,
  onMergePdfs,
}: InspectorPanelProps) {
  return (
    <aside className={`inspector${inspectorOpen ? " open" : ""}`}>
      <div className="inspector-tabs">
        <button
          className={rightPanel === "properties" ? "active" : ""}
          onClick={() => setRightPanel("properties")}
        >
          Edit
        </button>
        <button className={rightPanel === "tools" ? "active" : ""} onClick={() => setRightPanel("tools")}>
          More tools <span className="soon-dot" />
        </button>
        <button
          className="icon-button inspector-mobile-close"
          onClick={() => setInspectorOpen(false)}
          aria-label="Close edit panel"
        >
          <X size={15} />
        </button>
      </div>

      {rightPanel === "properties" ? (
        <div className="inspector-content">
          <div className="inspector-title">
            <h2>{selectedAnnotation ? "Edit markup" : "Page tools"}</h2>
            <p>{selectedAnnotation ? "Adjust your selected annotation." : "Organize and save your pages."}</p>
          </div>

          {selectedAnnotation?.type === "text" ? (
            <div className="property-section">
              <p className="selected-markup-info">
                <Type size={16} /> Text
              </p>
              <div className="field-row">
                <span className="field-label">Style</span>
                <div className="text-style-buttons">
                  <button
                    type="button"
                    className={selectedAnnotation.bold ? "active" : ""}
                    aria-label="Bold text"
                    aria-pressed={Boolean(selectedAnnotation.bold)}
                    onClick={() => updateAnnotation(selectedAnnotation.id, { bold: !selectedAnnotation.bold })}
                  >
                    <Bold size={15} />
                  </button>
                  <button
                    type="button"
                    className={selectedAnnotation.italic ? "active" : ""}
                    aria-label="Italic text"
                    aria-pressed={Boolean(selectedAnnotation.italic)}
                    onClick={() => updateAnnotation(selectedAnnotation.id, { italic: !selectedAnnotation.italic })}
                  >
                    <Italic size={15} />
                  </button>
                </div>
              </div>
              <label className="field-label" htmlFor="font-family">
                Font family
              </label>
              <div className="select-wrap">
                <select
                  id="font-family"
                  value={annotationFont}
                  onChange={(event) =>
                    updateAnnotation(selectedAnnotation.id, { font: event.target.value as FontName })
                  }
                >
                  <option value="Helvetica">Helvetica</option>
                  <option value="TimesRoman">Times New Roman</option>
                  <option value="Courier">Courier</option>
                </select>
                <ChevronDown size={14} />
              </div>
              <div className="field-row">
                <label className="field-label" htmlFor="font-size">
                  Size
                </label>
                <span className="field-value">{selectedAnnotation.fontSize} pt</span>
              </div>
              <input
                id="font-size"
                type="range"
                min="8"
                max="48"
                step="1"
                value={selectedAnnotation.fontSize}
                onChange={(event) =>
                  updateAnnotation(selectedAnnotation.id, { fontSize: Number(event.target.value) })
                }
              />
              <ColorPickerDropdown
                value={selectedAnnotation.color}
                onChange={(color) => updateAnnotation(selectedAnnotation.id, { color })}
              />
              <button className="delete-markup" onClick={deleteSelectedAnnotation}>
                <Trash2 size={15} /> Remove text
              </button>
            </div>
          ) : selectedAnnotation?.type === "highlight" ? (
            <div className="property-section">
              <p className="selected-markup-info">
                <Highlighter size={16} /> Highlight
              </p>
              <p className="resize-hint">
                Click and drag on the page, or drag any handle to resize.
              </p>
              <ColorPickerDropdown
                value={selectedAnnotation.color}
                onChange={(color) => updateAnnotation(selectedAnnotation.id, { color })}
              />
              <div className="field-row">
                <label className="field-label" htmlFor="highlight-opacity">
                  Opacity
                </label>
                <span className="field-value">
                  {Math.round((selectedAnnotation.opacity ?? 0.35) * 100)}%
                </span>
              </div>
              <input
                id="highlight-opacity"
                aria-label="Highlight opacity"
                type="range"
                min="10"
                max="100"
                step="1"
                value={Math.round((selectedAnnotation.opacity ?? 0.35) * 100)}
                onChange={(event) =>
                  updateAnnotation(selectedAnnotation.id, { opacity: Number(event.target.value) / 100 })
                }
              />
              <button
                className="delete-markup"
                title="Delete selected highlight (Delete)"
                onClick={deleteSelectedAnnotation}
              >
                <Trash2 size={15} /> Delete highlight <kbd>Delete</kbd>
              </button>
            </div>
          ) : selectedAnnotation?.type === "image" ? (
            <div className="property-section">
              <p className="selected-markup-info">
                <ImagePlus size={16} /> Picture
              </p>
              <p className="resize-hint">
                Drag the picture to move it. Corner handles resize proportionally; edge handles crop it.
              </p>
              <div className="field-label">Position</div>
              <div className="layer-buttons" role="group" aria-label="Picture position relative to text">
                <button
                  type="button"
                  className={selectedAnnotation.layer === "front" ? "active" : ""}
                  aria-pressed={selectedAnnotation.layer === "front"}
                  onClick={() => updateAnnotation(selectedAnnotation.id, { layer: "front" })}
                >
                  <BringToFront size={15} /> In front of text
                </button>
                <button
                  type="button"
                  className={selectedAnnotation.layer === "back" ? "active" : ""}
                  aria-pressed={selectedAnnotation.layer === "back"}
                  onClick={() => updateAnnotation(selectedAnnotation.id, { layer: "back" })}
                >
                  <SendToBack size={15} /> Behind text
                </button>
              </div>
              {selectedAnnotation.crop &&
                (selectedAnnotation.crop.left > 0 ||
                  selectedAnnotation.crop.top > 0 ||
                  selectedAnnotation.crop.right > 0 ||
                  selectedAnnotation.crop.bottom > 0) && (
                  <button
                    type="button"
                    className="fix-frame-button"
                    onClick={() => resetImageCrop(selectedAnnotation)}
                  >
                    <Crop size={15} /> Reset crop
                  </button>
                )}
              <button
                className="delete-markup"
                title="Delete selected picture (Delete)"
                onClick={deleteSelectedAnnotation}
              >
                <Trash2 size={15} /> Delete picture <kbd>Delete</kbd>
              </button>
            </div>
          ) : selectedAnnotation?.type === "pen" ? (
            <div className="property-section">
              <p className="selected-markup-info">
                <PenLine size={16} /> Drawing
              </p>
              <p className="resize-hint">
                Click and drag to move the drawing on the page.
              </p>
              <ColorPickerDropdown
                value={selectedAnnotation.color}
                onChange={(color) => updateAnnotation(selectedAnnotation.id, { color })}
              />
              <div className="field-row">
                <label className="field-label" htmlFor="pen-opacity">
                  Opacity
                </label>
                <span className="field-value">{Math.round((selectedAnnotation.opacity ?? 0.88) * 100)}%</span>
              </div>
              <input
                id="pen-opacity"
                aria-label="Drawing opacity"
                type="range"
                min="10"
                max="100"
                step="1"
                value={Math.round((selectedAnnotation.opacity ?? 0.88) * 100)}
                onChange={(event) =>
                  updateAnnotation(selectedAnnotation.id, { opacity: Number(event.target.value) / 100 })
                }
              />
              <div className="field-row">
                <label className="field-label" htmlFor="pen-thickness">
                  Stroke width
                </label>
                <span className="field-value">{selectedAnnotation.thickness.toFixed(1)} px</span>
              </div>
              <input
                id="pen-thickness"
                aria-label="Stroke width"
                type="range"
                min="1"
                max="12"
                step="0.5"
                value={selectedAnnotation.thickness}
                onChange={(event) =>
                  updateAnnotation(selectedAnnotation.id, { thickness: Number(event.target.value) })
                }
              />
              <button
                className="delete-markup"
                title="Delete selected drawing (Delete)"
                onClick={deleteSelectedAnnotation}
              >
                <Trash2 size={15} /> Delete drawing <kbd>Delete</kbd>
              </button>
            </div>
          ) : (
            <>
              <div className="property-section">
                <div className="section-label">PAGE ARRANGEMENT</div>
                <button
                  className="action-row"
                  disabled={currentPageIndex <= 0}
                  onClick={() => movePage(currentPageIndex, -1)}
                >
                  <ArrowUp size={16} />
                  <span>Move page up</span>
                  <span className="shortcut">
                    <ArrowUp size={12} />
                  </span>
                </button>
                <button
                  className="action-row"
                  disabled={currentPageIndex >= pages.length - 1}
                  onClick={() => movePage(currentPageIndex, 1)}
                >
                  <ArrowDown size={16} />
                  <span>Move page down</span>
                  <span className="shortcut">
                    <ArrowDown size={12} />
                  </span>
                </button>
                <button className="action-row" onClick={rotatePage}>
                  <RotateCw size={16} />
                  <span>Rotate page</span>
                  <span className="action-trailing">{currentPage?.rotation ?? 0}°</span>
                </button>
                <button className="action-row" disabled={pages.length >= 1000} onClick={duplicatePage}>
                  <Copy size={16} />
                  <span>Duplicate page</span>
                </button>
                <button
                  className="action-row danger-row"
                  disabled={pages.length <= 1}
                  onClick={deletePage}
                >
                  <Trash2 size={16} />
                  <span>Delete page</span>
                </button>
              </div>
              <div className="property-divider" />
              <div className="property-section">
                <div className="section-label">SAVE</div>
                <button className="action-row" onClick={onDownloadPage}>
                  <Download size={16} />
                  <span>Download this page</span>
                  <MoveUpRight size={14} className="action-trailing" />
                </button>
              </div>
              <div className="font-note">
                <Info size={15} />
                <p>Text you add uses the font options above. Existing PDF text stays as originally embedded.</p>
              </div>
            </>
          )}
          <div className="inspector-bottom-note">
            <CloudOff size={14} />
            <span>Everything runs locally</span>
          </div>
        </div>
      ) : (
        <div className="inspector-content tools-panel">
          <div className="inspector-title">
            <h2>PDF toolkit</h2>
            <p>Every tool is designed to work on-device.</p>
          </div>
          <div className="toolkit-group-title">READY TO USE</div>
          <button className="toolkit-card" onClick={onMergePdfs}>
            <span className="toolkit-icon blue">
              <Files size={17} />
            </span>
            <span>
              <b>Merge PDFs</b>
              <small>Add another PDF to this file</small>
            </span>
            <ChevronRight size={15} />
          </button>
          <button className="toolkit-card" onClick={onDownloadPage}>
            <span className="toolkit-icon green">
              <Download size={17} />
            </span>
            <span>
              <b>Extract a page</b>
              <small>Save the current page alone</small>
            </span>
            <ChevronRight size={15} />
          </button>
          <div className="toolkit-group-title coming-title">
            ON THE ROADMAP <span>COMING SOON</span>
          </div>
          {[
            ["Compress PDF", "Reduce file size"],
            ["Split by page range", "Create smaller PDFs"],
            ["Watermark", "Stamp text across pages"],
            ["Fill & sign", "Forms and signature tools"],
            ["Convert & OCR", "Image and text conversion"],
          ].map(([title, description]) => (
            <div className="toolkit-card disabled-tool" key={title}>
              <span className="toolkit-icon muted">
                <FileText size={16} />
              </span>
              <span>
                <b>{title}</b>
                <small>{description}</small>
              </span>
              <span className="soon-label">Soon</span>
            </div>
          ))}
          <div className="roadmap-note">
            <CircleHelp size={15} />
            <span>Not available yet — no buttons here pretend otherwise.</span>
          </div>
        </div>
      )}
    </aside>
  );
});

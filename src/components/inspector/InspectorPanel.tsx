import { memo } from "react";
import {
  ArrowDown,
  ArrowLeftRight,
  ArrowUp,
  Bold,
  BrainCircuit,
  BringToFront,
  Camera,
  ChevronDown,
  ChevronRight,
  CircleHelp,
  CloudOff,
  Copy,
  Crop,
  Download,
  FileArchive,
  FileCode,
  Files,
  FileText,
  Hash,
  Highlighter,
  Image,
  ImagePlus,
  Info,
  Italic,
  MoveUpRight,
  PenLine,
  PenTool,
  RotateCw,
  Scissors,
  SendToBack,
  Stamp,
  Trash2,
  Type,
  X,
} from "lucide-react";
import { ColorPickerDropdown } from "./ColorPickerDropdown";
import type { HighlightToolSettings, PenToolSettings, TextToolSettings } from "../../hooks/useAnnotationInteraction";
import type { WatermarkOptions } from "../../lib/pdf-tools";
import type { Annotation, FontName, PageItem, ToolMode } from "../../types";

export interface InspectorPanelProps {
  inspectorOpen: boolean;
  setInspectorOpen: (open: boolean) => void;
  rightPanel: "properties" | "tools";
  setRightPanel: (panel: "properties" | "tools") => void;
  tool: ToolMode;
  textSettings: TextToolSettings;
  setTextSettings: React.Dispatch<React.SetStateAction<TextToolSettings>>;
  highlightSettings: HighlightToolSettings;
  setHighlightSettings: React.Dispatch<React.SetStateAction<HighlightToolSettings>>;
  penSettings: PenToolSettings;
  setPenSettings: React.Dispatch<React.SetStateAction<PenToolSettings>>;
  watermarkSettings: WatermarkOptions;
  setWatermarkSettings: React.Dispatch<React.SetStateAction<WatermarkOptions>>;
  onApplyWatermark?: () => void;
  onDownloadWatermarkedPdf?: () => void;
  isApplyingWatermark?: boolean;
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
  onWatermark?: () => void;
  onPageNumbers?: () => void;
  onSplitPdf?: () => void;
  onPdfToImages?: () => void;
  onImagesToPdf?: () => void;
  onSignPdf?: () => void;
  onCropPdf?: () => void;
  onComparePdf?: () => void;
  onCompressPdf?: () => void;
  onPdfToMarkdown?: () => void;
  onDocumentIntelligence?: () => void;
  onScanToPdf?: () => void;
}

export const InspectorPanel = memo(function InspectorPanel({
  inspectorOpen,
  setInspectorOpen,
  rightPanel,
  setRightPanel,
  tool,
  textSettings,
  setTextSettings,
  highlightSettings,
  setHighlightSettings,
  penSettings,
  setPenSettings,
  watermarkSettings,
  setWatermarkSettings,
  onApplyWatermark,
  onDownloadWatermarkedPdf,
  isApplyingWatermark,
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
  onWatermark,
  onPageNumbers,
  onSplitPdf,
  onPdfToImages,
  onImagesToPdf,
  onSignPdf,
  onCropPdf,
  onComparePdf,
  onCompressPdf,
  onPdfToMarkdown,
  onDocumentIntelligence,
  onScanToPdf,
}: InspectorPanelProps) {
  const getInspectorHeader = () => {
    if (selectedAnnotation) {
      return {
        title: "Edit markup",
        subtitle: "Adjust your selected annotation.",
      };
    }
    if (tool === "draw") {
      return {
        title: "Draw",
        subtitle: "Configure brush and pen settings.",
      };
    }
    if (tool === "highlight") {
      return {
        title: "Highlight",
        subtitle: "Configure highlight color and opacity.",
      };
    }
    if (tool === "text") {
      return {
        title: "Text",
        subtitle: "Configure font style and size.",
      };
    }
    if (tool === "watermark") {
      return {
        title: "Watermark",
        subtitle: "Stamp custom text diagonally across your document pages.",
      };
    }
    return {
      title: "Page tools",
      subtitle: "Organize and save your pages.",
    };
  };

  const headerInfo = getInspectorHeader();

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
            <h2>{headerInfo.title}</h2>
            <p>{headerInfo.subtitle}</p>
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
          ) : tool === "draw" ? (
            <div className="property-section">
              <p className="selected-markup-info">
                <PenLine size={16} /> Draw
              </p>
              <p className="resize-hint">
                Click and drag anywhere on the page to draw.
              </p>
              <ColorPickerDropdown
                value={penSettings.color}
                onChange={(color) => setPenSettings((prev) => ({ ...prev, color }))}
              />
              <div className="field-row">
                <label className="field-label" htmlFor="tool-pen-opacity">
                  Opacity
                </label>
                <span className="field-value">{Math.round((penSettings.opacity ?? 0.88) * 100)}%</span>
              </div>
              <input
                id="tool-pen-opacity"
                aria-label="Drawing opacity"
                type="range"
                min="10"
                max="100"
                step="1"
                value={Math.round((penSettings.opacity ?? 0.88) * 100)}
                onChange={(event) =>
                  setPenSettings((prev) => ({ ...prev, opacity: Number(event.target.value) / 100 }))
                }
              />
              <div className="field-row">
                <label className="field-label" htmlFor="tool-pen-thickness">
                  Stroke width
                </label>
                <span className="field-value">{penSettings.thickness.toFixed(1)} px</span>
              </div>
              <input
                id="tool-pen-thickness"
                aria-label="Stroke width"
                type="range"
                min="1"
                max="12"
                step="0.5"
                value={penSettings.thickness}
                onChange={(event) =>
                  setPenSettings((prev) => ({ ...prev, thickness: Number(event.target.value) }))
                }
              />
            </div>
          ) : tool === "highlight" ? (
            <div className="property-section">
              <p className="selected-markup-info">
                <Highlighter size={16} /> Highlight
              </p>
              <p className="resize-hint">
                Click and drag on the page to highlight text or areas.
              </p>
              <ColorPickerDropdown
                value={highlightSettings.color}
                onChange={(color) => setHighlightSettings((prev) => ({ ...prev, color }))}
              />
              <div className="field-row">
                <label className="field-label" htmlFor="tool-highlight-opacity">
                  Opacity
                </label>
                <span className="field-value">
                  {Math.round((highlightSettings.opacity ?? 0.35) * 100)}%
                </span>
              </div>
              <input
                id="tool-highlight-opacity"
                aria-label="Highlight opacity"
                type="range"
                min="10"
                max="100"
                step="1"
                value={Math.round((highlightSettings.opacity ?? 0.35) * 100)}
                onChange={(event) =>
                  setHighlightSettings((prev) => ({ ...prev, opacity: Number(event.target.value) / 100 }))
                }
              />
            </div>
          ) : tool === "text" ? (
            <div className="property-section">
              <p className="selected-markup-info">
                <Type size={16} /> Text
              </p>
              <p className="resize-hint">
                Click anywhere on the page to place and type text.
              </p>
              <div className="field-row">
                <span className="field-label">Style</span>
                <div className="text-style-buttons">
                  <button
                    type="button"
                    className={textSettings.bold ? "active" : ""}
                    aria-label="Bold text"
                    aria-pressed={Boolean(textSettings.bold)}
                    onClick={() => setTextSettings((prev) => ({ ...prev, bold: !prev.bold }))}
                  >
                    <Bold size={15} />
                  </button>
                  <button
                    type="button"
                    className={textSettings.italic ? "active" : ""}
                    aria-label="Italic text"
                    aria-pressed={Boolean(textSettings.italic)}
                    onClick={() => setTextSettings((prev) => ({ ...prev, italic: !prev.italic }))}
                  >
                    <Italic size={15} />
                  </button>
                </div>
              </div>
              <label className="field-label" htmlFor="tool-font-family">
                Font family
              </label>
              <div className="select-wrap">
                <select
                  id="tool-font-family"
                  value={textSettings.font}
                  onChange={(event) =>
                    setTextSettings((prev) => ({ ...prev, font: event.target.value as FontName }))
                  }
                >
                  <option value="Helvetica">Helvetica</option>
                  <option value="TimesRoman">Times New Roman</option>
                  <option value="Courier">Courier</option>
                </select>
                <ChevronDown size={14} />
              </div>
              <div className="field-row">
                <label className="field-label" htmlFor="tool-font-size">
                  Size
                </label>
                <span className="field-value">{textSettings.fontSize} pt</span>
              </div>
              <input
                id="tool-font-size"
                type="range"
                min="8"
                max="48"
                step="1"
                value={textSettings.fontSize}
                onChange={(event) =>
                  setTextSettings((prev) => ({ ...prev, fontSize: Number(event.target.value) }))
                }
              />
              <ColorPickerDropdown
                value={textSettings.color}
                onChange={(color) => setTextSettings((prev) => ({ ...prev, color }))}
              />
            </div>
          ) : tool === "watermark" ? (
            <div className="property-section">
              <p className="selected-markup-info">
                <Stamp size={16} /> Watermark
              </p>
              <div className="form-group">
                <label className="field-label" htmlFor="inspector-watermark-text">
                  Watermark text
                </label>
                <input
                  id="inspector-watermark-text"
                  type="text"
                  className="text-input"
                  value={watermarkSettings.text}
                  onChange={(e) => setWatermarkSettings((prev) => ({ ...prev, text: e.target.value }))}
                  placeholder="e.g. CONFIDENTIAL, DRAFT"
                />
              </div>
              <div className="field-row">
                <label className="field-label">Color</label>
              </div>
              <ColorPickerDropdown
                value={watermarkSettings.color ?? "#e11d48"}
                onChange={(color) => setWatermarkSettings((prev) => ({ ...prev, color }))}
              />
              <div className="field-row">
                <label className="field-label" htmlFor="inspector-watermark-opacity">
                  Opacity
                </label>
                <span className="field-value">{Math.round((watermarkSettings.opacity ?? 0.25) * 100)}%</span>
              </div>
              <input
                id="inspector-watermark-opacity"
                type="range"
                min="10"
                max="90"
                step="5"
                value={Math.round((watermarkSettings.opacity ?? 0.25) * 100)}
                onChange={(e) =>
                  setWatermarkSettings((prev) => ({ ...prev, opacity: Number(e.target.value) / 100 }))
                }
              />
              <div className="field-row">
                <label className="field-label" htmlFor="inspector-watermark-size">
                  Font size
                </label>
                <span className="field-value">{watermarkSettings.fontSize ?? 48} pt</span>
              </div>
              <input
                id="inspector-watermark-size"
                type="range"
                min="16"
                max="96"
                step="4"
                value={watermarkSettings.fontSize ?? 48}
                onChange={(e) =>
                  setWatermarkSettings((prev) => ({ ...prev, fontSize: Number(e.target.value) }))
                }
              />
              <div className="field-row">
                <label className="field-label" htmlFor="inspector-watermark-angle">
                  Rotation angle
                </label>
                <span className="field-value">{watermarkSettings.rotationDegrees ?? 45}°</span>
              </div>
              <input
                id="inspector-watermark-angle"
                type="range"
                min="-90"
                max="90"
                step="5"
                value={watermarkSettings.rotationDegrees ?? 45}
                onChange={(e) =>
                  setWatermarkSettings((prev) => ({ ...prev, rotationDegrees: Number(e.target.value) }))
                }
              />
              <div className="form-group">
                <label className="field-label" htmlFor="inspector-watermark-pages">
                  Pages ({pages.length} total)
                </label>
                <input
                  id="inspector-watermark-pages"
                  type="text"
                  className="text-input"
                  value={watermarkSettings.pageRange ?? "all"}
                  onChange={(e) =>
                    setWatermarkSettings((prev) => ({ ...prev, pageRange: e.target.value }))
                  }
                  placeholder="all"
                />
              </div>
              <button
                type="button"
                className="button button-primary"
                style={{ marginTop: 6 }}
                onClick={onApplyWatermark}
                disabled={!watermarkSettings.text?.trim() || isApplyingWatermark}
              >
                <Stamp size={15} />
                {isApplyingWatermark ? "Applying..." : "Apply Watermark"}
              </button>
              <button
                type="button"
                className="button button-outline"
                onClick={onDownloadWatermarkedPdf}
                disabled={!watermarkSettings.text?.trim() || isApplyingWatermark}
              >
                <Download size={15} /> Download Watermarked PDF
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
              <small>Combine another PDF with this document</small>
            </span>
            <ChevronRight size={15} />
          </button>
          {onSplitPdf && (
            <button className="toolkit-card" onClick={onSplitPdf}>
              <span className="toolkit-icon blue">
                <Scissors size={17} />
              </span>
              <span>
                <b>Split PDF</b>
                <small>Separate pages or extract page ranges</small>
              </span>
              <ChevronRight size={15} />
            </button>
          )}
          {onWatermark && (
            <button className="toolkit-card" onClick={onWatermark}>
              <span className="toolkit-icon blue">
                <Stamp size={17} />
              </span>
              <span>
                <b>Add Watermark</b>
                <small>Stamp text across pages</small>
              </span>
              <ChevronRight size={15} />
            </button>
          )}
          {onPageNumbers && (
            <button className="toolkit-card" onClick={onPageNumbers}>
              <span className="toolkit-icon blue">
                <Hash size={17} />
              </span>
              <span>
                <b>Page Numbers</b>
                <small>Add header or footer numbering</small>
              </span>
              <ChevronRight size={15} />
            </button>
          )}
          {onPdfToImages && (
            <button className="toolkit-card" onClick={onPdfToImages}>
              <span className="toolkit-icon green">
                <Image size={17} />
              </span>
              <span>
                <b>PDF to Images</b>
                <small>Export pages to PNG / JPG</small>
              </span>
              <ChevronRight size={15} />
            </button>
          )}
          {onImagesToPdf && (
            <button className="toolkit-card" onClick={onImagesToPdf}>
              <span className="toolkit-icon green">
                <ImagePlus size={17} />
              </span>
              <span>
                <b>Images to PDF</b>
                <small>Convert JPG/PNG to a PDF file</small>
              </span>
              <ChevronRight size={15} />
            </button>
          )}
          {onSignPdf && (
            <button className="toolkit-card" onClick={onSignPdf}>
              <span className="toolkit-icon blue">
                <PenTool size={17} />
              </span>
              <span>
                <b>Sign PDF</b>
                <small>Draw, type, or upload signature stamp</small>
              </span>
              <ChevronRight size={15} />
            </button>
          )}
          {onCropPdf && (
            <button className="toolkit-card" onClick={onCropPdf}>
              <span className="toolkit-icon blue">
                <Crop size={17} />
              </span>
              <span>
                <b>Crop PDF</b>
                <small>Trim page margins across document</small>
              </span>
              <ChevronRight size={15} />
            </button>
          )}
          {onComparePdf && (
            <button className="toolkit-card" onClick={onComparePdf}>
              <span className="toolkit-icon purple">
                <ArrowLeftRight size={17} />
              </span>
              <span>
                <b>Compare PDF</b>
                <small>Visual diff against another PDF file</small>
              </span>
              <ChevronRight size={15} />
            </button>
          )}
          {onCompressPdf && (
            <button className="toolkit-card" onClick={onCompressPdf}>
              <span className="toolkit-icon blue">
                <FileArchive size={17} />
              </span>
              <span>
                <b>Compress PDF</b>
                <small>Reduce file size with smart downsampling</small>
              </span>
              <ChevronRight size={15} />
            </button>
          )}
          {onDocumentIntelligence && (
            <button className="toolkit-card" onClick={onDocumentIntelligence}>
              <span className="toolkit-icon purple">
                <BrainCircuit size={17} />
              </span>
              <span>
                <b>Document Intelligence</b>
                <small>Private on-device summary & action items</small>
              </span>
              <ChevronRight size={15} />
            </button>
          )}
          {onPdfToMarkdown && (
            <button className="toolkit-card" onClick={onPdfToMarkdown}>
              <span className="toolkit-icon green">
                <FileCode size={17} />
              </span>
              <span>
                <b>PDF to Markdown</b>
                <small>Extract structured text and lists for LLMs</small>
              </span>
              <ChevronRight size={15} />
            </button>
          )}
          {onScanToPdf && (
            <button className="toolkit-card" onClick={onScanToPdf}>
              <span className="toolkit-icon green">
                <Camera size={17} />
              </span>
              <span>
                <b>Scan to PDF</b>
                <small>Convert camera photos with contrast enhancement</small>
              </span>
              <ChevronRight size={15} />
            </button>
          )}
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
            ["Protect PDF", "Encrypt document with password"],
            ["OCR & Text Extract", "Extract text from scanned pages"],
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

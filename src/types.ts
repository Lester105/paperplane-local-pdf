export type FontName = "Helvetica" | "TimesRoman" | "Courier";
export type ToolMode = "select" | "text" | "highlight" | "draw" | "watermark";

export interface PageItem {
  id: string;
  sourceIndex: number;
  rotation: number;
}

interface PositionedAnnotation {
  id: string;
  x: number;
  y: number;
  /** When true the frame (position and size) cannot be moved or resized. */
  locked?: boolean;
}

export interface TextAnnotation extends PositionedAnnotation {
  type: "text";
  text: string;
  font: FontName;
  fontSize: number;
  color: string;
  bold?: boolean;
  italic?: boolean;
  boxWidth?: number;
  boxHeight?: number;
}

export interface HighlightAnnotation extends PositionedAnnotation {
  type: "highlight";
  width: number;
  height: number;
  color: string;
  opacity?: number;
}

export interface PenAnnotation extends PositionedAnnotation {
  type: "pen";
  points: Array<{ x: number; y: number }>;
  color: string;
  thickness: number;
  opacity?: number;
}

/** Fractions (0-1) of the original picture hidden on each side. */
export interface ImageCrop {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export interface ImageAnnotation extends PositionedAnnotation {
  type: "image";
  dataUrl: string;
  format: "png" | "jpeg";
  /** Size of the visible frame (after cropping), as a fraction of the page. */
  width: number;
  height: number;
  layer: "front" | "back";
  crop?: ImageCrop;
}

export type Annotation = TextAnnotation | HighlightAnnotation | PenAnnotation | ImageAnnotation;
export type AnnotationMap = Record<string, Annotation[]>;

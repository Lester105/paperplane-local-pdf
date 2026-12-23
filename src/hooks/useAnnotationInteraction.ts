import { useCallback, useRef, useState } from "react";
import {
  constrainTextDragDelta,
  moveAnnotation,
  NO_CROP,
  resizeHighlightAnnotation,
  resizeImageAnnotation,
  resizeTextAnnotation,
  simplifyPoints,
  type HighlightResizeHandle,
} from "../lib/annotations";
import type { Point, ResizeBounds } from "../lib/viewer-utils";
import type {
  Annotation,
  FontName,
  HighlightAnnotation,
  ImageAnnotation,
  PenAnnotation,
  TextAnnotation,
  ToolMode,
} from "../types";

export interface TextToolSettings {
  font: FontName;
  fontSize: number;
  color: string;
  bold: boolean;
  italic: boolean;
}

export interface HighlightToolSettings {
  color: string;
  opacity: number;
}

export interface PenToolSettings {
  color: string;
  opacity: number;
  thickness: number;
}

export interface UseAnnotationInteractionProps {
  selectedPageId?: string | null;
  selectedAnnotationId?: string | null;
  setSelectedPageId: (id: string | null) => void;
  setSelectedAnnotationId: (id: string | null) => void;
  updateCurrentAnnotations: (updater: (existing: Annotation[]) => Annotation[], targetPageId?: string) => void;
  recordUndo: () => void;
  setTool: (tool: ToolMode) => void;
}

export function useAnnotationInteraction({
  setSelectedPageId,
  setSelectedAnnotationId,
  updateCurrentAnnotations,
  recordUndo,
  setTool,
}: UseAnnotationInteractionProps) {
  const [movingTextId, setMovingTextId] = useState<string | null>(null);
  const [editingTextId, setEditingTextId] = useState<string | null>(null);

  const [textSettings, setTextSettings] = useState<TextToolSettings>({
    font: "Helvetica",
    fontSize: 16,
    color: "#000000",
    bold: false,
    italic: false,
  });

  const [highlightSettings, setHighlightSettings] = useState<HighlightToolSettings>({
    color: "#ffff00",
    opacity: 0.35,
  });

  const [penSettings, setPenSettings] = useState<PenToolSettings>({
    color: "#000000",
    opacity: 0.88,
    thickness: 3,
  });

  const textEditRef = useRef<{ id: string; pageId: string } | null>(null);
  const dragStartPointRef = useRef<Point | null>(null);

  const highlightResizeRef = useRef<{
    id: string;
    pageId: string;
    handle: HighlightResizeHandle;
    startPoint: Point;
    initialAnnotation: HighlightAnnotation | ImageAnnotation;
  } | null>(null);

  const textResizeRef = useRef<{
    id: string;
    pageId: string;
    handle: HighlightResizeHandle;
    startPoint: Point;
    initialWidth: number;
    initialHeight: number;
    initialAnnotation: TextAnnotation;
  } | null>(null);

  const addAnnotation = useCallback(
    (pageId: string, point: Point) => {
      const id = crypto.randomUUID();
      const annotation: TextAnnotation = {
        id,
        type: "text",
        x: point.x,
        y: point.y,
        text: "Type here...",
        font: textSettings.font,
        fontSize: textSettings.fontSize,
        color: textSettings.color,
        bold: textSettings.bold,
        italic: textSettings.italic,
      };
      recordUndo();
      updateCurrentAnnotations((existing) => [...existing, annotation], pageId);
      setSelectedAnnotationId(id);
      setSelectedPageId(pageId);
      textEditRef.current = { id, pageId };
      setEditingTextId(id);
      setTool("select");
    },
    [recordUndo, setSelectedAnnotationId, setSelectedPageId, setTool, textSettings, updateCurrentAnnotations],
  );

  const startTextEditing = useCallback(
    (pageId: string, id: string) => {
      textEditRef.current = { id, pageId };
      setEditingTextId(id);
      setSelectedPageId(pageId);
      setSelectedAnnotationId(id);
    },
    [setSelectedAnnotationId, setSelectedPageId],
  );

  const updateTextAnnotation = useCallback(
    (pageId: string, id: string, text: string) => {
      updateCurrentAnnotations(
        (existing) =>
          existing.map((item) => (item.id === id && item.type === "text" ? { ...item, text } : item)),
        pageId,
      );
    },
    [updateCurrentAnnotations],
  );

  const finishTextEditing = useCallback(
    (id: string) => {
      if (editingTextId === id) setEditingTextId(null);
      if (textEditRef.current?.id === id) textEditRef.current = null;
    },
    [editingTextId],
  );

  const startHighlight = useCallback(
    (pageId: string, point: Point): string => {
      const id = crypto.randomUUID();
      const annotation: HighlightAnnotation = {
        id,
        type: "highlight",
        x: point.x,
        y: point.y,
        width: 0.01,
        height: 0.02,
        color: highlightSettings.color,
        opacity: highlightSettings.opacity,
      };
      updateCurrentAnnotations((existing) => [...existing, annotation], pageId);
      setSelectedAnnotationId(id);
      setSelectedPageId(pageId);
      return id;
    },
    [highlightSettings, setSelectedAnnotationId, setSelectedPageId, updateCurrentAnnotations],
  );

  const dragHighlight = useCallback(
    (pageId: string, id: string, start: Point, end: Point) => {
      updateCurrentAnnotations(
        (existing) =>
          existing.map((item) => {
            if (item.id !== id || item.type !== "highlight") return item;
            const x = Math.min(start.x, end.x);
            const y = Math.min(start.y, end.y);
            const width = Math.max(0.01, Math.abs(end.x - start.x));
            const height = Math.max(0.01, Math.abs(end.y - start.y));
            return { ...item, x, y, width, height };
          }),
        pageId,
      );
    },
    [updateCurrentAnnotations],
  );

  const startAnnotationDrag = useCallback(
    (pageId: string, id: string, point: Point) => {
      dragStartPointRef.current = point;
      setSelectedPageId(pageId);
      setSelectedAnnotationId(id);
      setMovingTextId(id);
    },
    [setSelectedAnnotationId, setSelectedPageId],
  );

  const dragAnnotation = useCallback(
    (pageId: string, id: string, point: Point, shiftKey: boolean) => {
      if (!dragStartPointRef.current) return;
      const dx = point.x - dragStartPointRef.current.x;
      const dy = point.y - dragStartPointRef.current.y;
      dragStartPointRef.current = point;

      updateCurrentAnnotations((existing) => {
        const target = existing.find((item) => item.id === id);
        if (!target || target.locked) return existing;
        const constrained =
          target.type === "text" ? constrainTextDragDelta(dx, dy, shiftKey) : { x: dx, y: dy };
        const moved = moveAnnotation(target, constrained.x, constrained.y);
        return existing.map((item) => (item.id === id ? moved : item));
      }, pageId);
    },
    [updateCurrentAnnotations],
  );

  const finishAnnotationDrag = useCallback(
    (_id: string) => {
      dragStartPointRef.current = null;
      setMovingTextId(null);
      recordUndo();
    },
    [recordUndo],
  );

  const startHighlightResize = useCallback(
    (
      pageId: string,
      id: string,
      point: Point,
      handle: HighlightResizeHandle,
      annotation?: HighlightAnnotation | ImageAnnotation,
    ) => {
      recordUndo();
      setSelectedAnnotationId(id);
      setSelectedPageId(pageId);
      if (annotation) {
        highlightResizeRef.current = {
          id,
          pageId,
          handle,
          startPoint: point,
          initialAnnotation: annotation,
        };
      } else {
        updateCurrentAnnotations((existing) => {
          const found = existing.find((item) => item.id === id);
          if (found && (found.type === "highlight" || found.type === "image")) {
            highlightResizeRef.current = {
              id,
              pageId,
              handle,
              startPoint: point,
              initialAnnotation: { ...found },
            };
          }
          return existing;
        }, pageId);
      }
    },
    [recordUndo, setSelectedAnnotationId, setSelectedPageId, updateCurrentAnnotations],
  );

  const resizeHighlight = useCallback(
    (id: string, point: Point) => {
      const resizeInfo = highlightResizeRef.current;
      if (!resizeInfo || resizeInfo.id !== id) return;
      const { handle, startPoint, initialAnnotation, pageId } = resizeInfo;

      updateCurrentAnnotations((existing) =>
        existing.map((item) => {
          if (item.id !== id) return item;
          if (item.type === "highlight" && initialAnnotation.type === "highlight") {
            return resizeHighlightAnnotation(initialAnnotation, handle, startPoint, point);
          }
          if (item.type === "image" && initialAnnotation.type === "image") {
            return resizeImageAnnotation(initialAnnotation, handle, startPoint, point);
          }
          return item;
        }),
        pageId,
      );
    },
    [updateCurrentAnnotations],
  );

  const finishHighlightResize = useCallback((_id: string) => {
    highlightResizeRef.current = null;
  }, []);

  const startTextResize = useCallback(
    (
      pageId: string,
      id: string,
      point: Point,
      handle: HighlightResizeHandle,
      bounds: ResizeBounds,
      annotation?: TextAnnotation,
    ) => {
      recordUndo();
      setSelectedAnnotationId(id);
      setSelectedPageId(pageId);
      if (annotation) {
        textResizeRef.current = {
          id,
          pageId,
          handle,
          startPoint: point,
          initialWidth: bounds.width,
          initialHeight: bounds.height,
          initialAnnotation: annotation,
        };
      } else {
        updateCurrentAnnotations((existing) => {
          const found = existing.find((item) => item.id === id);
          if (found && found.type === "text") {
            textResizeRef.current = {
              id,
              pageId,
              handle,
              startPoint: point,
              initialWidth: bounds.width,
              initialHeight: bounds.height,
              initialAnnotation: { ...found, boxWidth: bounds.width, boxHeight: bounds.height },
            };
            return existing.map((item) =>
              item.id === id ? { ...item, boxWidth: bounds.width, boxHeight: bounds.height } : item,
            );
          }
          return existing;
        }, pageId);
      }
    },
    [recordUndo, setSelectedAnnotationId, setSelectedPageId, updateCurrentAnnotations],
  );

  const resizeTextBox = useCallback(
    (id: string, point: Point) => {
      const resizeInfo = textResizeRef.current;
      if (!resizeInfo || resizeInfo.id !== id) return;
      const { handle, startPoint, initialWidth, initialHeight, initialAnnotation, pageId } = resizeInfo;

      updateCurrentAnnotations((existing) =>
        existing.map((item) => {
          if (item.id !== id || item.type !== "text") return item;
          return resizeTextAnnotation(
            initialAnnotation,
            handle,
            startPoint,
            point,
            initialWidth,
            initialHeight,
          );
        }),
        pageId,
      );
    },
    [updateCurrentAnnotations],
  );

  const finishTextResize = useCallback((_id: string) => {
    textResizeRef.current = null;
  }, []);

  const addPenAnnotation = useCallback(
    (pageId: string, rawPoints: Point[]) => {
      const points = simplifyPoints(rawPoints);
      if (points.length < 2) return;
      const annotation: PenAnnotation = {
        id: crypto.randomUUID(),
        type: "pen",
        x: 0,
        y: 0,
        points,
        color: penSettings.color,
        thickness: penSettings.thickness,
        opacity: penSettings.opacity,
      };
      recordUndo();
      updateCurrentAnnotations((existing) => [...existing, annotation], pageId);
      setSelectedPageId(pageId);
      setSelectedAnnotationId(annotation.id);
      setTool("select");
    },
    [penSettings, recordUndo, setSelectedAnnotationId, setSelectedPageId, setTool, updateCurrentAnnotations],
  );

  const resetImageCrop = useCallback(
    (annotation: ImageAnnotation) => {
      updateCurrentAnnotations((existing) =>
        existing.map((item) => (item.id === annotation.id && item.type === "image" ? { ...item, crop: NO_CROP } : item)),
      );
    },
    [updateCurrentAnnotations],
  );

  return {
    movingTextId,
    setMovingTextId,
    editingTextId,
    setEditingTextId,
    textSettings,
    setTextSettings,
    highlightSettings,
    setHighlightSettings,
    penSettings,
    setPenSettings,
    addAnnotation,
    startTextEditing,
    updateTextAnnotation,
    finishTextEditing,
    startHighlight,
    dragHighlight,
    startAnnotationDrag,
    dragAnnotation,
    finishAnnotationDrag,
    startHighlightResize,
    resizeHighlight,
    finishHighlightResize,
    startTextResize,
    resizeTextBox,
    finishTextResize,
    addPenAnnotation,
    resetImageCrop,
  };
}

import { useEffect, useRef, useState } from "react";
import { findMostVisiblePage } from "../lib/page-visibility";
import type { PageItem } from "../types";

export function usePageVisibilityObserver({
  pages,
  stageScrollRef,
  selectedPageId,
  setSelectedPageId,
}: {
  pages: PageItem[];
  stageScrollRef: React.RefObject<HTMLDivElement | null>;
  selectedPageId: string | null;
  setSelectedPageId: (id: string) => void;
}) {
  const [currentPageIndex, setCurrentPageIndex] = useState(0);
  const scrollFrameRef = useRef<number | null>(null);

  useEffect(() => {
    const scroller = stageScrollRef.current;
    if (!scroller || pages.length === 0) return;

    const onScroll = () => {
      if (scrollFrameRef.current !== null) return;
      scrollFrameRef.current = window.requestAnimationFrame(() => {
        scrollFrameRef.current = null;
        const pageElements = Array.from(scroller.querySelectorAll<HTMLElement>("[data-stage-page-id]"));
        if (pageElements.length === 0) return;
        const scrollerRect = scroller.getBoundingClientRect();
        const bounds = pageElements.map((el) => {
          const rect = el.getBoundingClientRect();
          return {
            id: el.dataset.stagePageId || "",
            top: rect.top,
            bottom: rect.bottom,
          };
        });
        const visibleId = findMostVisiblePage(bounds, scrollerRect.top, scrollerRect.bottom);
        if (!visibleId) return;
        const nextIndex = pages.findIndex((item) => item.id === visibleId);
        if (nextIndex >= 0) {
          setCurrentPageIndex(nextIndex);
          if (visibleId !== selectedPageId) {
            setSelectedPageId(visibleId);
          }
        }
      });
    };

    scroller.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      scroller.removeEventListener("scroll", onScroll);
      if (scrollFrameRef.current !== null) {
        window.cancelAnimationFrame(scrollFrameRef.current);
        scrollFrameRef.current = null;
      }
    };
  }, [pages, selectedPageId, setSelectedPageId, stageScrollRef]);

  const scrollToPage = (pageId: string) => {
    const target = stageScrollRef.current?.querySelector<HTMLElement>(`[data-stage-page-id='${pageId}']`);
    target?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return {
    currentPageIndex,
    setCurrentPageIndex,
    scrollToPage,
  };
}

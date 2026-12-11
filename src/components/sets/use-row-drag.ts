"use client";

import { type RefObject, useEffect, useRef, useState } from "react";

// How close to the top or bottom of the window starts it scrolling, and how
// fast (pixels per frame).
const EDGE = 60;
const SPEED = 10;

/**
 * Drag to reorder, for a list whose items carry `data-row-key`. Pointer
 * events, so it works with a mouse, pen or finger (the handle needs
 * `touch-none`). The list reorders as the pointer moves: `onMove` is told the
 * dragged row's new index. Escape puts it back where it started.
 */
export function useRowDrag(
  listRef: RefObject<HTMLElement | null>,
  onMove: (key: number, to: number) => void,
) {
  const [dragging, setDragging] = useState<number | null>(null);
  const stop = useRef<() => void>(undefined);
  // Don't leave listeners behind if the page is left mid-drag.
  useEffect(() => () => stop.current?.(), []);

  function startDrag(key: number, event: React.PointerEvent) {
    const list = listRef.current;
    if (!list || event.button !== 0) return;
    event.preventDefault(); // no text selection
    stop.current?.();

    const pointer = event.pointerId;
    const items = () => [...list.children] as HTMLElement[];
    const start = items().findIndex((item) => item.dataset.rowKey === `${key}`);
    let y = event.clientY;
    let frame = 0;
    setDragging(key);

    // The row goes after every other row whose middle is above the pointer.
    function place() {
      const above = items().filter((item) => {
        if (item.dataset.rowKey === `${key}`) return false;
        const box = item.getBoundingClientRect();
        return box.top + box.height / 2 < y;
      });
      onMove(key, above.length);
    }
    function scroll() {
      const by = y < EDGE ? -SPEED : y > window.innerHeight - EDGE ? SPEED : 0;
      if (by !== 0) {
        window.scrollBy(0, by);
        place();
      }
      frame = requestAnimationFrame(scroll);
    }

    // Listened for on the window: moving the row in the page would drop the
    // handle's own pointer capture.
    const listeners = new AbortController();
    const { signal } = listeners;
    function end() {
      listeners.abort();
      cancelAnimationFrame(frame);
      setDragging(null);
    }
    window.addEventListener(
      "pointermove",
      (move) => {
        if (move.pointerId !== pointer) return;
        y = move.clientY;
        place();
      },
      { signal },
    );
    for (const type of ["pointerup", "pointercancel"] as const) {
      window.addEventListener(
        type,
        (up) => {
          if (up.pointerId === pointer) end();
        },
        { signal },
      );
    }
    window.addEventListener(
      "keydown",
      (press) => {
        if (press.key !== "Escape") return;
        onMove(key, start);
        end();
      },
      { signal },
    );
    frame = requestAnimationFrame(scroll);
    stop.current = end;
  }

  return { dragging, startDrag };
}

"use client";

import { type RefObject, useEffect, useRef, useState } from "react";

// How close to the top or bottom of the window starts it scrolling, and how
// fast (pixels per frame).
const EDGE = 60;
const SPEED = 10;

/**
 * Drag to reorder, for a list whose items carry `data-row-key`. Pointer
 * events, so it works with a mouse, pen or finger (the handle needs
 * `touch-none`). The row itself follows the pointer up and down, and the list
 * makes room for it as it goes: `onMove` is told the dragged row's new index.
 * Escape puts it back where it started.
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
    const isDragged = (item: HTMLElement) => item.dataset.rowKey === `${key}`;
    const start = items().findIndex(isDragged);
    const row = items()[start];
    // Where on the row it was picked up, and how far it is drawn from the
    // place it has in the list.
    const box = row.getBoundingClientRect();
    const grab = event.clientY - box.top;
    let offset = 0;
    let y = event.clientY;
    let frame = 0;
    setDragging(key);

    function follow() {
      const home = row.getBoundingClientRect().top - offset;
      offset = y - grab - home;
      row.style.transform = `translateY(${offset}px)`;
    }

    // The row takes another's place once its leading edge passes the middle
    // of that one.
    function place() {
      const all = items();
      const others = all.filter((item) => !isDragged(item));
      const middle = (item: HTMLElement) => {
        const { top, height } = item.getBoundingClientRect();
        return top + height / 2;
      };
      const from = all.findIndex(isDragged);
      const top = y - grab;
      let to = from;
      while (to < others.length && top + box.height > middle(others[to])) to++;
      if (to === from) {
        while (to > 0 && top < middle(others[to - 1])) to--;
      }
      if (to !== from) onMove(key, to);
    }
    function scroll() {
      const by = y < EDGE ? -SPEED : y > window.innerHeight - EDGE ? SPEED : 0;
      if (by !== 0) {
        window.scrollBy(0, by);
        place();
      }
      // Every frame: the row's place changes as the list reorders.
      follow();
      frame = requestAnimationFrame(scroll);
    }

    // Listened for on the window: moving the row in the page would drop the
    // handle's own pointer capture.
    const listeners = new AbortController();
    const { signal } = listeners;
    function end() {
      listeners.abort();
      cancelAnimationFrame(frame);
      row.style.transform = "";
      setDragging(null);
    }
    window.addEventListener(
      "pointermove",
      (move) => {
        if (move.pointerId !== pointer) return;
        y = move.clientY;
        place();
        follow();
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

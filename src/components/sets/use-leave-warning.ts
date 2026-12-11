"use client";

import { useEffect, useRef } from "react";
import { setPopGuard } from "@/lib/pop-guard";

const UNSAVED = "Leave without saving? Your changes will be lost.";

/** The part of the Navigation API used here; older browsers lack it. */
function historyIndex() {
  const { navigation } = window as unknown as {
    navigation?: { currentEntry: { index: number } | null };
  };
  return navigation?.currentEntry?.index;
}

/**
 * While `dirty`, asks before the page is left: by closing or refreshing it,
 * by a link, or by Back and Forward. `onLeave` runs when the user chooses to
 * leave from within the app. (Without the Navigation API, Back and Forward
 * aren't caught.)
 */
export function useLeaveWarning(
  dirty: boolean,
  onLeave: () => void,
  question = UNSAVED,
) {
  const state = useRef({ dirty, onLeave, question });
  // Where this page sits in the history, to find the way back to it. Noted
  // while there is typing to lose: on arriving, the page can be on screen
  // before the router has added its history entry.
  const home = useRef<number>(undefined);
  useEffect(() => {
    state.current = { dirty, onLeave, question };
    if (dirty) home.current = historyIndex();
  });

  // Effects are cleaned up when Next hides the page, so only the editor on
  // screen is listening.
  useEffect(() => {
    // How far Back or Forward went, while we're on the way back to ask.
    let away: number | null = null;
    let leaving = false;

    function confirmLeave() {
      if (!window.confirm(state.current.question)) return false;
      state.current.onLeave();
      return true;
    }

    function onBeforeUnload(event: BeforeUnloadEvent) {
      if (state.current.dirty) event.preventDefault();
    }

    function onClick(event: MouseEvent) {
      if (!state.current.dirty || event.button !== 0) return;
      // A click that opens a new tab or window leaves this page alone.
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) {
        return;
      }
      const link = (event.target as Element).closest?.("a[href]");
      if (!(link instanceof HTMLAnchorElement)) return;
      if (link.target === "_blank") return;
      // Another site unloads the page, which beforeunload covers.
      if (link.origin !== window.location.origin) return;
      if (!confirmLeave()) {
        event.preventDefault();
        event.stopPropagation();
      }
    }

    // The browser has already moved by the time this fires. So keep it from
    // the router, step back here, ask, and repeat the move if they say yes.
    function onPopState(event: PopStateEvent) {
      if (leaving) {
        leaving = false;
        return;
      }
      if (away !== null) {
        event.stopImmediatePropagation();
        const distance = away;
        away = null;
        if (confirmLeave()) {
          leaving = true;
          window.history.go(distance);
        }
        return;
      }
      const now = historyIndex();
      const here = home.current;
      if (!state.current.dirty || here === undefined || now === undefined) {
        return;
      }
      if (now === here) return;
      event.stopImmediatePropagation();
      away = now - here;
      window.history.go(-away);
    }

    const removeGuard = setPopGuard(onPopState);
    // Capture, to run before React's own handlers.
    window.addEventListener("beforeunload", onBeforeUnload);
    window.addEventListener("click", onClick, true);
    return () => {
      window.removeEventListener("beforeunload", onBeforeUnload);
      window.removeEventListener("click", onClick, true);
      removeGuard();
    };
  }, []);
}

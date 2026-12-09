"use client";

import { Menu, X } from "lucide-react";
import { usePathname } from "next/navigation";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  Suspense,
  useState,
} from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/** Where the sidebar stops being a drawer: Tailwind's `md` breakpoint. */
const DESKTOP_QUERY = "(min-width: 768px)";

const DrawerContext = createContext<{
  open: boolean;
  setOpen: (open: boolean) => void;
  toggleRef: React.RefObject<HTMLButtonElement | null>;
}>({ open: false, setOpen: () => {}, toggleRef: { current: null } });

/**
 * The library's frame: the sidebar beside the page on wide screens, and a
 * drawer on small ones, opened with <SidebarToggle>. While the drawer is
 * open the page behind it is inert (no clicks, no tabbing, hidden from
 * screen readers), Escape or a tap on the dim area closes it, and so does
 * going to another page or widening the window. Focus moves into the
 * drawer when it opens and back to the toggle when it closes.
 */
export function LibraryShell({
  sidebar,
  children,
}: {
  sidebar: React.ReactNode;
  children: React.ReactNode;
}) {
  const [open, setOpenState] = useState(false);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  const close = useCallback(() => setOpenState(false), []);
  // Closing by hand puts focus back on the button, once the page behind
  // is usable again (focus can't go to an inert element).
  const refocus = useRef(false);
  const setOpen = useCallback((next: boolean) => {
    setOpenState(next);
    if (!next) refocus.current = true;
  }, []);
  useEffect(() => {
    if (open || !refocus.current) return;
    refocus.current = false;
    toggleRef.current?.focus({ preventScroll: true });
  }, [open]);

  useEffect(() => {
    if (!open) return;
    // A button that is still hidden can't take focus, and the drawer may
    // not be showing yet when this runs, so try again for a few frames.
    let frame = 0;
    let tries = 0;
    const focusClose = () => {
      const button = closeRef.current;
      button?.focus();
      if (button && document.activeElement !== button && tries++ < 10) {
        frame = requestAnimationFrame(focusClose);
      }
    };
    focusClose();
    const wide = window.matchMedia(DESKTOP_QUERY);
    const onChange = () => wide.matches && setOpenState(false);
    const onKey = (event: KeyboardEvent) => {
      // Escape with a menu or dialog open (from the drawer) closes only
      // that, even if focus hasn't moved into it yet.
      const popup = document.querySelector(
        '[role="menu"], [role="dialog"], [role="alertdialog"]',
      );
      if (event.key === "Escape" && !popup) setOpen(false);
    };
    wide.addEventListener("change", onChange);
    // Capture, to look before the popup's own handler has removed it.
    document.addEventListener("keydown", onKey, true);
    return () => {
      cancelAnimationFrame(frame);
      wide.removeEventListener("change", onChange);
      document.removeEventListener("keydown", onKey, true);
    };
  }, [open, setOpen]);

  return (
    <DrawerContext.Provider value={{ open, setOpen, toggleRef }}>
      {/* The URL is only known per request, hence the Suspense. */}
      <Suspense fallback={null}>
        <CloseOnNavigate onNavigate={close} />
      </Suspense>
      <div className="flex flex-1">
        <aside
          id="library-sidebar"
          aria-label="Library"
          className={cn(
            "flex w-72 shrink-0 flex-col gap-4 border-r bg-background p-3 md:w-60 md:bg-muted/30",
            // A drawer below md: off-screen (and out of the tab order)
            // until opened.
            "max-md:fixed max-md:inset-y-0 max-md:left-0 max-md:z-40 max-md:shadow-lg max-md:transition-transform max-md:duration-200 motion-reduce:max-md:transition-none",
            open
              ? "max-md:translate-x-0"
              : "max-md:invisible max-md:-translate-x-full",
          )}
        >
          <div className="flex items-center justify-between">
            <p className="px-2 pt-1 text-lg font-semibold">Flashcards</p>
            <Button
              ref={closeRef}
              type="button"
              variant="ghost"
              size="icon-sm"
              className="md:hidden"
              aria-label="Close folders"
              onClick={() => setOpen(false)}
            >
              <X aria-hidden />
            </Button>
          </div>
          {sidebar}
        </aside>

        {open && (
          <div
            aria-hidden
            className="fixed inset-0 z-30 bg-black/40 md:hidden"
            onClick={() => setOpen(false)}
          />
        )}

        <div
          className="flex min-w-0 flex-1 flex-col"
          inert={open ? true : undefined}
        >
          {children}
        </div>
      </div>
    </DrawerContext.Provider>
  );
}

/** Choosing a folder goes to a new page; the drawer shouldn't stay open. */
function CloseOnNavigate({ onNavigate }: { onNavigate: () => void }) {
  const pathname = usePathname();
  // Compared with where it was when this mounted (it can mount late, after
  // the drawer was opened), so mounting itself never closes anything.
  const shown = useRef(pathname);
  useEffect(() => {
    if (shown.current === pathname) return;
    shown.current = pathname;
    onNavigate();
  }, [pathname, onNavigate]);
  return null;
}

/** The top bar's button for the drawer; only shown on small screens. */
export function SidebarToggle() {
  const { open, setOpen, toggleRef } = useContext(DrawerContext);
  return (
    <Button
      ref={toggleRef}
      type="button"
      variant="outline"
      size="icon"
      className="md:hidden"
      aria-label="Folders"
      aria-controls="library-sidebar"
      aria-expanded={open}
      onClick={() => setOpen(true)}
    >
      <Menu aria-hidden />
    </Button>
  );
}

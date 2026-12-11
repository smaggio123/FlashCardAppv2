/**
 * Lets the page on screen see Back and Forward before Next's router does, and
 * stop it. A listener added by the page itself is too late: the router's runs
 * first and takes the page off screen.
 */
type Guard = (event: PopStateEvent) => void;

let current: Guard | null = null;

/** Called once, from instrumentation-client.ts. */
export function installPopGuard() {
  window.addEventListener("popstate", (event) => current?.(event), true);
}

/** Makes `guard` the one asked, until the returned function is called. */
export function setPopGuard(guard: Guard) {
  current = guard;
  return () => {
    if (current === guard) current = null;
  };
}

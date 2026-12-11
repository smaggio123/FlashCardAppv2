"use client";

import { Search } from "lucide-react";
import { usePathname, useSearchParams } from "next/navigation";
import {
  createContext,
  Suspense,
  useContext,
  useEffect,
  useState,
} from "react";
import { Input } from "@/components/ui/input";

// The search box sits in the layout's top bar and the set list in the page,
// so the query is shared through context. Filtering happens in the browser,
// on every keystroke, over the sets the page already loaded.
//
// The query is also kept in the URL as ?q=, so it survives a refresh and
// comes back with the Back button. Going to another folder leaves it behind,
// since folder links don't carry it.
const SearchContext = createContext<{
  query: string;
  setQuery: (query: string) => void;
}>({ query: "", setQuery: () => {} });

export function LibrarySearchProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [query, setQueryState] = useState("");
  // Written with the History API: no request to the server, and no new entry
  // for Back to step through letter by letter.
  const setQuery = (next: string) => {
    setQueryState(next);
    const url = new URL(window.location.href);
    if (next) url.searchParams.set("q", next);
    else url.searchParams.delete("q");
    window.history.replaceState(null, "", url);
  };
  return (
    <SearchContext.Provider value={{ query, setQuery }}>
      {/* The URL is only known per request, hence the Suspense. */}
      <Suspense fallback={null}>
        <QueryFromUrl onChange={setQueryState} />
      </Suspense>
      {children}
    </SearchContext.Provider>
  );
}

/** Takes up the URL's query on arriving at a page: a load, a link or Back. */
function QueryFromUrl({ onChange }: { onChange: (query: string) => void }) {
  const pathname = usePathname();
  const params = useSearchParams();
  useEffect(() => {
    // Read from the address bar: while typing, the hook can lag behind it,
    // and a stale value must not overwrite newer text.
    const now = new URLSearchParams(window.location.search);
    onChange(now.get("q") ?? "");
  }, [pathname, params, onChange]);
  return null;
}

export function useLibrarySearch() {
  return useContext(SearchContext).query;
}

export function LibrarySearchInput() {
  const { query, setQuery } = useContext(SearchContext);
  return (
    <div className="relative max-w-md flex-1">
      <Search
        aria-hidden
        className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
      />
      <Input
        type="search"
        aria-label="Search sets"
        placeholder="Search sets"
        autoComplete="off"
        className="pl-8"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Escape") setQuery("");
        }}
      />
    </div>
  );
}

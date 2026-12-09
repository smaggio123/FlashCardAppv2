"use client";

import { Search } from "lucide-react";
import { createContext, useContext, useState } from "react";
import { Input } from "@/components/ui/input";

// The search box sits in the layout's top bar and the set list in the page,
// so the query is shared through context. Filtering happens in the browser,
// on every keystroke, over the sets the page already loaded.
const SearchContext = createContext<{
  query: string;
  setQuery: (query: string) => void;
}>({ query: "", setQuery: () => {} });

export function LibrarySearchProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [query, setQuery] = useState("");
  return (
    <SearchContext.Provider value={{ query, setQuery }}>
      {children}
    </SearchContext.Provider>
  );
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

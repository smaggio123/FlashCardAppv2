"use client";

import { ArrowDown, ArrowUp } from "lucide-react";
import { useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  formatSortChoice,
  isSetSort,
  parseSortChoice,
  SET_SORTS,
  type SortChoice,
} from "@/lib/library/sort-sets";

// One choice for every set list, remembered in this browser.
const STORAGE_KEY = "setSort";
const listeners = new Set<() => void>();
// Used when the browser won't let us store it.
let unsaved: string | null = null;

// The stored text rather than the parsed choice: the snapshot must compare
// equal while nothing changes.
function read() {
  if (unsaved !== null) return unsaved;
  try {
    return localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

function save(choice: SortChoice) {
  const value = formatSortChoice(choice);
  try {
    localStorage.setItem(STORAGE_KEY, value);
    unsaved = null;
  } catch {
    unsaved = value;
  }
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  window.addEventListener("storage", listener); // changed in another tab
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}

/** The chosen order. The server, which can't know it, uses the default. */
export function useSetSort(): SortChoice {
  return parseSortChoice(useSyncExternalStore(subscribe, read, () => null));
}

/**
 * The sort button, in two joined halves. The arrow on the left shows the
 * direction (up for ascending) and reverses it when clicked; "Sort: …" opens a
 * menu that picks both the category and the order. Choosing another category
 * starts it in its usual direction.
 */
export function SetSortMenu({ choice }: { choice: SortChoice }) {
  const { sort, reversed } = choice;
  const current = SET_SORTS.find((option) => option.value === sort)!;
  // Names usually run upwards (A to Z), dates downwards (newest first).
  const ascending = sort === "name" ? !reversed : reversed;
  const Direction = ascending ? ArrowUp : ArrowDown;
  const order = reversed ? current.backward : current.forward;

  return (
    <div role="group" aria-label="Sort sets" className="flex">
      <Button
        type="button"
        variant="outline"
        size="icon-sm"
        className="rounded-r-none focus-visible:z-10"
        aria-label={`Reverse order, now ${ascending ? "ascending" : "descending"}: ${order}`}
        title={order}
        onClick={() => save({ sort, reversed: !reversed })}
      >
        <Direction aria-hidden />
      </Button>
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button
              variant="outline"
              size="sm"
              className="-ml-px rounded-l-none"
            />
          }
        >
          Sort: {current.label}
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-44">
          <DropdownMenuGroup>
            <DropdownMenuLabel>Sort by</DropdownMenuLabel>
            <DropdownMenuRadioGroup
              value={sort}
              onValueChange={(value) => {
                if (isSetSort(value) && value !== sort) {
                  save({ sort: value, reversed: false });
                }
              }}
            >
              {SET_SORTS.map((option) => (
                <DropdownMenuRadioItem
                  key={option.value}
                  value={option.value}
                  closeOnClick
                >
                  {option.label}
                </DropdownMenuRadioItem>
              ))}
            </DropdownMenuRadioGroup>
          </DropdownMenuGroup>
          <DropdownMenuSeparator />
          <DropdownMenuGroup>
            <DropdownMenuLabel>Order</DropdownMenuLabel>
            <DropdownMenuRadioGroup
              value={reversed}
              onValueChange={(value) =>
                save({ sort, reversed: value === true })
              }
            >
              <DropdownMenuRadioItem value={false} closeOnClick>
                {current.forward}
              </DropdownMenuRadioItem>
              <DropdownMenuRadioItem value={true} closeOnClick>
                {current.backward}
              </DropdownMenuRadioItem>
            </DropdownMenuRadioGroup>
          </DropdownMenuGroup>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}

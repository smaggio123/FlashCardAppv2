"use client";

import type { RefObject } from "react";
import { Button } from "@/components/ui/button";

/**
 * Keys under an answer box for letters that are hard to type. A key puts its
 * letter where the cursor is (a capital with Shift) and leaves focus in the
 * box. Shows nothing when there are no such letters.
 */
export function AccentKeys({
  letters,
  inputRef,
  onType,
}: {
  letters: string[];
  inputRef: RefObject<HTMLInputElement | null>;
  /** The box's new text. */
  onType: (text: string) => void;
}) {
  if (letters.length === 0) return null;

  function type(letter: string) {
    const input = inputRef.current;
    if (!input) return;
    input.setRangeText(
      letter,
      input.selectionStart ?? input.value.length,
      input.selectionEnd ?? input.value.length,
      "end",
    );
    input.focus();
    onType(input.value);
  }

  return (
    <div
      role="group"
      aria-label="Insert a letter"
      className="flex flex-wrap gap-1"
    >
      {letters.map((letter) => (
        <Button
          key={letter}
          type="button"
          variant="outline"
          size="icon-sm"
          title="Shift-click for a capital"
          // Keeps the cursor in the box.
          onMouseDown={(event) => event.preventDefault()}
          onClick={(event) =>
            type(event.shiftKey ? letter.toUpperCase() : letter)
          }
        >
          {letter}
        </Button>
      ))}
    </div>
  );
}

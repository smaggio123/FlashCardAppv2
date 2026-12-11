"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import type { Question } from "@/lib/study/test-generator";
import { type Link, addLink } from "@/lib/study/test-run";
import { cn } from "@/lib/utils";
import type { Flashcard } from "./flashcard-deck";

type Side = "term" | "definition";

/**
 * A test's matching question: pick a term and a definition (in either
 * order) to link them. Everything stays on screen, linked items share a
 * number, and linking one again moves it. Nothing is marked here.
 */
export function LinkingBoard({
  question,
  cards,
  links,
  onChange,
}: {
  question: Extract<Question, { type: "matching" }>;
  cards: Flashcard[];
  links: Link[];
  onChange: (links: Link[]) => void;
}) {
  const [picked, setPicked] = useState<{ side: Side; card: number } | null>(
    null,
  );

  function pick(side: Side, card: number) {
    if (!picked || picked.side === side) {
      const same = picked?.side === side && picked.card === card;
      setPicked(same ? null : { side, card });
      return;
    }
    const term = side === "term" ? card : picked.card;
    const definition = side === "definition" ? card : picked.card;
    onChange(addLink(links, term, definition));
    setPicked(null);
  }

  function item(side: Side, card: number) {
    const column = side === "term" ? 0 : 1;
    const link = links.find((pair) => pair[column] === card);
    // Numbered by the term's place, so a number stays put as links change.
    const number = link ? question.cards.indexOf(link[0]) + 1 : null;
    const selected = picked?.side === side && picked.card === card;
    const text = side === "term" ? cards[card].term : cards[card].definition;
    return (
      <button
        key={card}
        type="button"
        aria-pressed={selected}
        onClick={() => pick(side, card)}
        className={cn(
          "flex min-h-14 cursor-pointer items-center gap-2 rounded-lg border bg-card p-3 text-left shadow-xs outline-none",
          "hover:border-foreground/40 focus-visible:ring-3 focus-visible:ring-ring/50",
          side === "term" ? "font-medium" : "text-sm",
          link && "border-foreground",
          selected && "border-foreground bg-muted ring-2 ring-foreground/40",
        )}
      >
        {number !== null && (
          <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-foreground text-xs text-background">
            <span className="sr-only">Link </span>
            {number}
          </span>
        )}
        <span className="min-w-0 wrap-anywhere whitespace-pre-line">
          {text}
        </span>
      </button>
    );
  }

  const column = "grid content-start gap-2";
  const heading =
    "text-xs font-medium tracking-wide text-muted-foreground uppercase";
  return (
    <div className="grid grid-cols-1 gap-3">
      <p className="text-sm font-medium">Link each term to its definition</p>
      <div className="grid grid-cols-2 gap-3 sm:gap-4">
        <div role="group" aria-label="Terms" className={column}>
          <span className={heading}>Terms</span>
          {question.cards.map((card) => item("term", card))}
        </div>
        <div role="group" aria-label="Definitions" className={column}>
          <span className={heading}>Definitions</span>
          {question.definitions.map((card) => item("definition", card))}
        </div>
      </div>
      <div className="flex items-center justify-between gap-2">
        <p role="status" className="text-sm text-muted-foreground">
          {links.length} of {question.cards.length} linked
        </p>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          disabled={links.length === 0}
          onClick={() => {
            onChange([]);
            setPicked(null);
          }}
        >
          Clear links
        </Button>
      </div>
    </div>
  );
}

"use client";

import {
  Check,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  RotateCcw,
  Shuffle,
  X,
} from "lucide-react";
import {
  useEffect,
  useLayoutEffect,
  useReducer,
  useRef,
  useState,
} from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  type DeckAction,
  type DeckState,
  atStart,
  cardsMarked,
  deckActionForKey,
  deckReducer,
  parseDeck,
  roundOrder,
  startDeck,
} from "@/lib/study/flashcards";
import type { AnswerChecks } from "@/lib/study/answers";
import { cn } from "@/lib/utils";

export type Flashcard = {
  id: string;
  term: string;
  definition: string;
} & AnswerChecks;

/** Keys typed into these go to the field, not the deck. */
function isTextField(target: EventTarget | null) {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable ||
      ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName))
  );
}

/** Buttons and links handle Space/Enter themselves (e.g. the card flips). */
function isInteractive(target: EventTarget | null) {
  return (
    target instanceof HTMLElement &&
    target.closest("button, a, [role=button]") !== null
  );
}

/** Where this tab keeps the round, until it's closed. */
const storageKey = (setId: string) => `flashcards:round:${setId}`;

function loadRound(setId: string, signature: string, count: number) {
  try {
    const saved = sessionStorage.getItem(storageKey(setId));
    // A round saved before the cards were edited no longer fits.
    if (!saved?.startsWith(`${signature}\n`)) return null;
    return parseDeck(saved.slice(signature.length + 1), count);
  } catch {
    return null; // Storage blocked (e.g. some private modes).
  }
}

type PlayerState = DeckState & { restored: boolean };
type PlayerAction = DeckAction | { type: "restore"; saved: DeckState | null };

function playerReducer(state: PlayerState, action: PlayerAction): PlayerState {
  if (action.type === "restore") {
    return { ...(action.saved ?? state), restored: true };
  }
  const next = deckReducer(state, action);
  return next === state ? state : { ...next, restored: state.restored };
}

/**
 * The set page's flashcards: one card at a time. Click the card, or press
 * Space or Enter, to flip it; ← and → move between cards. A turned card can
 * be marked known or missed, and the round ends with the results. The round
 * is kept in this tab (not saved to the account).
 */
export function FlashcardDeck({
  setId,
  cards,
}: {
  setId: string;
  cards: Flashcard[];
}) {
  const [state, dispatch] = useReducer(
    playerReducer,
    cards.length,
    (count) => ({
      ...startDeck(count),
      restored: false,
    }),
  );
  const rootRef = useRef<HTMLElement>(null);
  const [confirmingSwap, setConfirmingSwap] = useState(false);
  // Changes with the cards' text and order, not with their answer checks.
  const signature = JSON.stringify(
    cards.map((card) => [card.id, card.term, card.definition]),
  );

  // Layout effects: they run as the page becomes interactive, so a quick click
  // can't get in before the saved round is back, and a change is stored at once.
  useLayoutEffect(() => {
    dispatch({
      type: "restore",
      saved: loadRound(setId, signature, cards.length),
    });
  }, [setId, signature, cards.length]);
  useLayoutEffect(() => {
    if (!state.restored) return;
    try {
      sessionStorage.setItem(
        storageKey(setId),
        `${signature}\n${JSON.stringify(state)}`,
      );
    } catch {
      // Not kept, but the round still works.
    }
  }, [state, setId, signature]);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.defaultPrevented || event.altKey || event.ctrlKey) return;
      if (event.metaKey || isTextField(event.target)) return;
      const action = deckActionForKey(event.key);
      const root = rootRef.current;
      if (!action || !root) return;
      // The rest of the page keeps its keys: only act with nothing focused
      // or focus in the deck, and while the deck is on screen.
      const target = event.target as Node;
      if (target !== document.body && !root.contains(target)) return;
      const box = root.getBoundingClientRect();
      if (box.bottom <= 0 || box.top >= window.innerHeight) return;
      if (action.type === "flip") {
        // Let a focused button or link act on its own key press, and don't
        // flip over and over while the key is held down.
        if (isInteractive(event.target) || event.repeat) return;
      }
      event.preventDefault(); // Space would scroll.
      dispatch(action);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const index = state.order[state.position];
  const card = cards[index];
  if (!card) return null;
  const total = state.order.length;
  const isFirst = state.position === 0;
  const isLast = state.position === total - 1;
  const showsDefinition = state.flipped !== state.definitionFirst;
  const side = showsDefinition ? "Definition" : "Term";
  const front = state.definitionFirst ? "Definition" : "Term";
  const back = state.definitionFirst ? "Term" : "Definition";
  const text = { Term: card.term, Definition: card.definition };
  const mark = state.marks[index];
  const startRound = (round: number[]) =>
    dispatch({ type: "start", order: roundOrder(round, state.shuffled) });
  const everyCard = cards.map((_, i) => i);
  const swapSides = (order: number[]) =>
    dispatch({
      type: "setDefinitionFirst",
      definitionFirst: !state.definitionFirst,
      order,
    });

  return (
    <section
      ref={rootRef}
      aria-label="Flashcards"
      className="grid grid-cols-1 gap-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-semibold">Flashcards</h2>
        <div className="flex flex-wrap gap-2">
          <Button
            variant={state.shuffled ? "default" : "outline"}
            size="sm"
            aria-pressed={state.shuffled}
            title="Starts the round again"
            onClick={() =>
              dispatch({
                type: "setShuffled",
                shuffled: !state.shuffled,
                order: roundOrder(state.order, !state.shuffled),
              })
            }
          >
            <Shuffle aria-hidden /> Shuffle
          </Button>
          <Button
            variant={state.definitionFirst ? "default" : "outline"}
            size="sm"
            aria-pressed={state.definitionFirst}
            onClick={() => {
              // Free before any progress; otherwise ask first.
              if (atStart(state)) swapSides(state.order);
              else setConfirmingSwap(true);
            }}
          >
            Definition first
          </Button>
        </div>
      </div>

      <Dialog open={confirmingSwap} onOpenChange={setConfirmingSwap}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Start over?</DialogTitle>
            <DialogDescription>
              Switching to {state.definitionFirst ? "term" : "definition"} will
              reset your progress. You&apos;ll start over with every card.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose render={<Button variant="outline" />}>
              Cancel
            </DialogClose>
            <Button
              onClick={() => {
                swapSides(roundOrder(everyCard, state.shuffled));
                setConfirmingSwap(false);
              }}
            >
              Start over
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {state.done ? (
        <DeckResults
          state={state}
          cards={cards}
          onStudyMissed={() => startRound(cardsMarked(state, "missed"))}
          onRestart={() => startRound(everyCard)}
        />
      ) : (
        <>
          <div className="flex items-center justify-between text-sm text-muted-foreground">
            <span>
              Card {state.position + 1} of {total}
            </span>
            <span className="hidden sm:inline">
              Space to flip · ← → to move
            </span>
          </div>
          <div
            className="h-1 overflow-hidden rounded-full bg-muted"
            role="progressbar"
            aria-label="Progress"
            aria-valuemin={1}
            aria-valuemax={total}
            aria-valuenow={state.position + 1}
          >
            <div
              className="h-full bg-foreground/70 transition-[width] motion-reduce:transition-none"
              style={{ width: `${((state.position + 1) / total) * 100}%` }}
            />
          </div>

          {/* Screen readers hear which card and side is showing. */}
          <p className="sr-only" aria-live="polite">
            Card {state.position + 1} of {total}, {side.toLowerCase()} side
          </p>

          <button
            type="button"
            onClick={() => dispatch({ type: "flip" })}
            className="group h-72 rounded-xl [perspective:1200px] focus-visible:outline-none sm:h-80"
          >
            {/* The name comes from this text, not from an aria-label: a label
                would have to repeat the faces' visible text to be allowed. */}
            <span className="sr-only">
              {`${side}: ${text[side]}. Click to flip.`}
            </span>
            {/* A new element per card: moving shows the next card front up
                at once, instead of animating back over and revealing its
                other side on the way. */}
            <div
              key={`${index}-${state.definitionFirst}`}
              className={cn(
                "relative size-full transition-transform duration-500 [transform-style:preserve-3d] motion-reduce:transition-none",
                state.flipped && "[transform:rotateY(180deg)]",
              )}
            >
              <CardFace
                label={front}
                text={text[front]}
                hidden={state.flipped}
              />
              <CardFace
                label={back}
                text={text[back]}
                hidden={!state.flipped}
                back
              />
            </div>
          </button>

          {/* Keeps its height, so the buttons below don't jump. */}
          <div className="flex min-h-9 items-center justify-center gap-3">
            {state.revealed || mark ? (
              <>
                <Button
                  variant="outline"
                  aria-pressed={mark === "missed"}
                  className="text-destructive aria-pressed:border-destructive"
                  onClick={() => dispatch({ type: "mark", mark: "missed" })}
                >
                  <X aria-hidden /> Missed it
                </Button>
                <Button
                  variant="outline"
                  aria-pressed={mark === "known"}
                  className="text-green-700 aria-pressed:border-green-700 dark:text-green-400"
                  onClick={() => dispatch({ type: "mark", mark: "known" })}
                >
                  <Check aria-hidden /> Got it
                </Button>
              </>
            ) : (
              <p className="text-sm text-muted-foreground">
                Flip the card to mark it.
              </p>
            )}
          </div>

          <div className="flex items-center justify-between gap-2">
            <Button
              variant="outline"
              onClick={() => dispatch({ type: "previous" })}
              disabled={isFirst}
            >
              <ChevronLeft aria-hidden /> Previous
            </Button>
            <Button variant="ghost" onClick={() => dispatch({ type: "flip" })}>
              <RefreshCw aria-hidden /> Flip
            </Button>
            {isLast ? (
              <Button
                variant="outline"
                onClick={() => dispatch({ type: "finish" })}
              >
                See results
              </Button>
            ) : (
              <Button
                variant="outline"
                onClick={() => dispatch({ type: "next" })}
              >
                Next <ChevronRight aria-hidden />
              </Button>
            )}
          </div>
        </>
      )}
    </section>
  );
}

function DeckResults({
  state,
  cards,
  onStudyMissed,
  onRestart,
}: {
  state: DeckState;
  cards: Flashcard[];
  onStudyMissed: () => void;
  onRestart: () => void;
}) {
  const missed = cardsMarked(state, "missed");
  const unmarked = cardsMarked(state, undefined).length;
  return (
    <div className="grid grid-cols-1 gap-4 rounded-xl border bg-card p-6">
      <h3 className="text-xl font-semibold">Round done</h3>
      <p role="status">
        You got {cardsMarked(state, "known").length} of {state.order.length},
        missed {missed.length}
        {unmarked > 0 && ` and left ${unmarked} unmarked`}.
      </p>
      {missed.length > 0 && (
        <ul
          aria-label="Missed terms"
          className="grid grid-cols-1 gap-1 text-sm"
        >
          {missed.map((i) => (
            <li
              key={cards[i].id}
              className="grid grid-cols-1 gap-1 rounded-md bg-muted px-3 py-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] sm:gap-4"
            >
              <span className="font-medium wrap-anywhere">{cards[i].term}</span>
              <span className="wrap-anywhere whitespace-pre-line text-muted-foreground">
                {cards[i].definition}
              </span>
            </li>
          ))}
        </ul>
      )}
      <div className="flex flex-wrap gap-2">
        {missed.length > 0 && (
          <Button onClick={onStudyMissed}>
            Study missed ({missed.length})
          </Button>
        )}
        <Button variant="outline" onClick={onRestart}>
          <RotateCcw aria-hidden /> Start over
        </Button>
      </div>
    </div>
  );
}

function CardFace({
  label,
  text,
  hidden,
  back = false,
}: {
  label: string;
  text: string;
  hidden: boolean;
  back?: boolean;
}) {
  return (
    <div
      aria-hidden
      className={cn(
        "absolute inset-0 flex flex-col rounded-xl border bg-card p-6 shadow-sm [backface-visibility:hidden] group-hover:border-foreground/30 group-focus-visible:ring-3 group-focus-visible:ring-ring/50",
        back && "[transform:rotateY(180deg)]",
        // Without 3D support (or with reduced motion) only one face shows.
        hidden && "motion-reduce:invisible",
      )}
    >
      <span className="text-left text-xs font-medium tracking-wide text-muted-foreground uppercase">
        {label}
      </span>
      {/* Long text scrolls; short text sits in the middle. */}
      <div className="mt-2 min-h-0 flex-1 overflow-y-auto">
        <p className="flex min-h-full items-center justify-center text-center text-2xl leading-snug wrap-anywhere whitespace-pre-line sm:text-3xl">
          {text}
        </p>
      </div>
    </div>
  );
}

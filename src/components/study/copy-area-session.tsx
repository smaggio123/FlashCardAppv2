"use client";

import { Eye, Pencil, RotateCcw } from "lucide-react";
import {
  useEffect,
  useId,
  useLayoutEffect,
  useReducer,
  useRef,
  useState,
} from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { isCorrectAnswer, specialLetters } from "@/lib/study/answers";
import {
  MAX_SECONDS,
  MIN_SECONDS,
  copyAreaReducer,
  isDefinitionShown,
  isDone,
  parseSeconds,
  secondsLeft,
  startCopyArea,
} from "@/lib/study/copy-area";
import { saveCopyAreaSecondsAction } from "@/lib/study/settings-actions";
import { type AnswerSide, promptSide } from "@/lib/study/written";
import { cn } from "@/lib/utils";
import { AnswerWithPicker, SIDE_NAMES, answerInputProps } from "./answer-parts";
import { StartOverDialog } from "./start-over-dialog";
import { AccentKeys } from "./accent-keys";
import type { Flashcard } from "./flashcard-deck";

/** Where this browser keeps the countdown length. */
const SECONDS_KEY = "flashcards:copy-area-seconds";

/**
 * Copy Area mode: the card's other side, and below it the one to type out
 * (the definition unless switched). That one hides while you type and shows
 * again when the countdown in the corner runs out (see
 * src/lib/study/copy-area.ts), so you write it from memory but can look
 * when stuck; Show brings it back at once. The
 * box turns green when it matches, and Submit moves on.
 */
export function CopyAreaSession({
  cards,
  savedSeconds,
}: {
  cards: Flashcard[];
  /** The countdown length saved on the account, if any. */
  savedSeconds: number | null;
}) {
  const [state, dispatch] = useReducer(copyAreaReducer, cards.length, (total) =>
    startCopyArea(total, savedSeconds ?? undefined),
  );
  const [answerWith, setAnswerWith] = useState<AnswerSide>("definition");
  const [switchTo, setSwitchTo] = useState<AnswerSide | null>(null);
  const [typed, setTyped] = useState("");
  const [mismatch, setMismatch] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const inputId = useId();
  const errorId = useId();
  const inputRef = useRef<HTMLInputElement>(null);

  const card = cards[state.position];
  const shown = isDefinitionShown(state);

  // With none saved on the account (or no account), use this browser's.
  useLayoutEffect(() => {
    if (savedSeconds !== null) return;
    let stored = null;
    try {
      stored = parseSeconds(localStorage.getItem(SECONDS_KEY));
    } catch {
      // Storage blocked: the default length it is.
    }
    if (stored !== null) dispatch({ type: "setSeconds", seconds: stored });
  }, [savedSeconds]);

  // While hidden, tick the countdown; the reducer shows the definition
  // once the deadline passes. Each keystroke moves the deadline.
  useEffect(() => {
    if (state.hiddenUntil === null) return;
    const tick = () => {
      const time = Date.now();
      setNow(time);
      dispatch({ type: "expire", now: time });
    };
    tick();
    const interval = setInterval(tick, 100);
    return () => clearInterval(interval);
  }, [state.hiddenUntil]);

  // The box has focus for each new card.
  useEffect(() => {
    inputRef.current?.focus();
  }, [state.position, answerWith]);

  const prompt = promptSide(answerWith);

  function swapSides(side: AnswerSide) {
    setAnswerWith(side);
    setTyped("");
    setMismatch(false);
    dispatch({ type: "restart" });
  }

  const settings = (
    <>
      <AnswerWithPicker
        value={answerWith}
        onPick={(side) => {
          // Free before any progress; otherwise ask first.
          if (state.position === 0) swapSides(side);
          else setSwitchTo(side);
        }}
      />
      <StartOverDialog
        open={switchTo !== null}
        onOpenChange={(open) => !open && setSwitchTo(null)}
        switchingTo={switchTo ?? answerWith}
        onConfirm={() => switchTo && swapSides(switchTo)}
      />
    </>
  );

  if (isDone(state) || !card) {
    return (
      <div className="grid grid-cols-1 gap-4">
        {settings}
        <div className="grid grid-cols-1 gap-4 rounded-xl border bg-card p-6">
          <h2 className="text-xl font-semibold">All done</h2>
          <p role="status">
            You copied all {cards.length}{" "}
            {cards.length === 1 ? answerWith : `${answerWith}s`}.
          </p>
          <Button
            variant="outline"
            autoFocus
            className="justify-self-start"
            onClick={() => dispatch({ type: "restart" })}
          >
            <RotateCcw aria-hidden /> Start over
          </Button>
        </div>
      </div>
    );
  }

  function submit(event: React.FormEvent) {
    event.preventDefault();
    if (typed.trim() === "") return;
    if (!state.correct) {
      setMismatch(true);
      return;
    }
    setTyped("");
    setMismatch(false);
    dispatch({ type: "next" });
  }

  function type(text: string) {
    setTyped(text);
    setMismatch(false);
    dispatch({
      type: "type",
      correct: isCorrectAnswer(text, card[answerWith], card),
      now: Date.now(),
    });
  }

  const letters = specialLetters(cards.map((c) => c[answerWith]));
  const seconds = secondsLeft(state, now);
  return (
    <div className="grid grid-cols-1 gap-4">
      {settings}
      <div className="flex items-center justify-between gap-4">
        <Countdown
          secondsLeft={seconds}
          length={state.seconds}
          running={!shown}
          onChange={(value) => {
            dispatch({ type: "setSeconds", seconds: value });
            try {
              localStorage.setItem(SECONDS_KEY, String(value));
            } catch {
              // Not kept in this browser.
            }
            void saveCopyAreaSecondsAction(value);
          }}
          onDone={() => inputRef.current?.focus()}
        />
        <span className="text-sm text-muted-foreground">
          Card {state.position + 1} of {cards.length}
        </span>
      </div>
      <div
        className="h-1 overflow-hidden rounded-full bg-muted"
        role="progressbar"
        aria-label="Progress"
        aria-valuemin={0}
        aria-valuemax={cards.length}
        aria-valuenow={state.position}
      >
        <div
          className="h-full bg-foreground/70 transition-[width] motion-reduce:transition-none"
          style={{ width: `${(state.position / cards.length) * 100}%` }}
        />
      </div>

      <section
        aria-label={SIDE_NAMES[prompt]}
        className="flex min-h-32 flex-col rounded-xl border bg-card p-6 shadow-sm"
      >
        <span className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
          {SIDE_NAMES[prompt]}
        </span>
        <p className="m-auto py-2 text-center text-2xl wrap-anywhere whitespace-pre-line">
          {card[prompt]}
        </p>
      </section>

      <section
        aria-label={SIDE_NAMES[answerWith]}
        className="grid grid-cols-1 gap-2 rounded-xl border border-dashed p-4"
      >
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
            {SIDE_NAMES[answerWith]}
          </span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={shown}
            onClick={() => {
              dispatch({ type: "show" });
              inputRef.current?.focus();
            }}
          >
            <Eye aria-hidden /> Show
          </Button>
        </div>
        <div className="relative">
          {/* Hidden with visibility, so the box keeps its size. */}
          <p
            className={cn(
              "text-center text-lg wrap-anywhere whitespace-pre-line",
              !shown && "invisible",
            )}
          >
            {card[answerWith]}
          </p>
          {!shown && (
            <p className="absolute inset-0 flex items-center justify-center text-sm text-muted-foreground">
              Hidden while you type
            </p>
          )}
        </div>
      </section>

      <form onSubmit={submit} className="grid grid-cols-1 gap-3">
        <label htmlFor={inputId} className="text-sm font-medium">
          Type the {answerWith}
        </label>
        <Input
          ref={inputRef}
          id={inputId}
          value={typed}
          placeholder={`Fill in the ${answerWith} here`}
          onChange={(event) => type(event.target.value)}
          {...answerInputProps}
          aria-invalid={mismatch || undefined}
          aria-describedby={mismatch ? errorId : undefined}
          className={cn(
            "h-11 text-base",
            state.correct &&
              "border-green-600 focus-visible:border-green-600 focus-visible:ring-green-600/30",
          )}
        />
        <AccentKeys letters={letters} inputRef={inputRef} onType={type} />
        {mismatch && (
          <p id={errorId} role="alert" className="text-sm text-destructive">
            That doesn&apos;t match the {answerWith} yet.
          </p>
        )}
        <Button
          type="submit"
          disabled={typed.trim() === ""}
          className="justify-self-center px-6"
        >
          Submit
        </Button>
      </form>
    </div>
  );
}

/**
 * The countdown in the corner. It's a button: clicking it (or Enter or
 * Space) turns it into a number box for the length in seconds. Enter or
 * clicking away saves; Escape cancels. A pencil and a darker border on
 * hover or focus show that it can be changed.
 */
function Countdown({
  secondsLeft,
  length,
  running,
  onChange,
  onDone,
}: {
  secondsLeft: number;
  length: number;
  running: boolean;
  onChange: (seconds: number) => void;
  /** After saving or cancelling, so focus can go back to the answer box. */
  onDone: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const cancelled = useRef(false);
  const inputId = useId();

  function finish(save: boolean) {
    if (save) {
      const value = parseSeconds(draft);
      if (value !== null) onChange(value);
    }
    setEditing(false);
    onDone();
  }

  if (editing) {
    return (
      <div className="flex items-center gap-2">
        <label htmlFor={inputId} className="sr-only">
          Countdown length in seconds
        </label>
        <Input
          id={inputId}
          type="number"
          inputMode="numeric"
          min={MIN_SECONDS}
          max={MAX_SECONDS}
          step={1}
          autoFocus
          value={draft}
          onFocus={(event) => event.target.select()}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              finish(true);
            } else if (event.key === "Escape") {
              event.preventDefault();
              cancelled.current = true;
              finish(false);
            }
          }}
          onBlur={() => {
            // Escape already closed it; don't save on the blur that follows.
            if (cancelled.current) cancelled.current = false;
            else finish(true);
          }}
          className="h-12 w-20 text-center font-mono text-lg"
        />
        <span className="text-sm text-muted-foreground">
          seconds ({MIN_SECONDS}–{MAX_SECONDS})
        </span>
      </div>
    );
  }

  return (
    <button
      type="button"
      title="Change how long the definition stays hidden"
      aria-label={`Countdown: ${secondsLeft} ${secondsLeft === 1 ? "second" : "seconds"}. Change length`}
      onClick={() => {
        cancelled.current = false;
        setDraft(String(length));
        setEditing(true);
      }}
      className={cn(
        "group relative flex size-12 cursor-pointer items-center justify-center rounded-lg border font-mono text-lg tabular-nums transition-colors outline-none",
        "hover:border-foreground hover:bg-muted focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50",
        running ? "border-foreground/40" : "text-muted-foreground",
      )}
    >
      {secondsLeft}
      <Pencil
        aria-hidden
        className="absolute right-1 bottom-1 size-2.5 opacity-40 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100"
      />
    </button>
  );
}

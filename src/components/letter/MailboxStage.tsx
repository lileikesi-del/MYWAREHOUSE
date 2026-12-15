"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { hideChristmasLoading } from "@/lib/loadingVeil";

/**
 * The postbox, shut: the corner of a letter just showing in the slot.
 * `open.jpg` is the same drawing with only three things changed (the flap folded
 * down, the light spilling out, the letter risen) so the two cross-fade with
 * nothing else moving.
 */
const CLOSED_SRC = "/assets/mailbox/closed.jpg";
const OPEN_SRC = "/assets/mailbox/open.jpg";

/**
 * Timeline from the tap (the CSS keyframes / delays in globals.css mirror these):
 *   0             flap drops, light spills, the drawing starts to lean in
 *   BLACK_AT      the screen starts going dark (a cut, not a dissolve)
 *   + BLACK_IN    fully black: the 3D envelope is swapped in underneath
 *   + HOLD        the black is held a beat
 *   + FADE_OUT    the black lifts and the envelope is simply there
 */
const BLACK_AT = 1050;
const BLACK_IN_MS = 220;
const BLACK_HOLD_MS = 260;
/** The black lifting; also the stage's own opacity transition in globals.css. */
const FADE_OUT_MS = 650;

const REVEAL_MS = BLACK_AT + BLACK_IN_MS;
const DONE_MS = REVEAL_MS + BLACK_HOLD_MS + FADE_OUT_MS;

/** Where the letter sits in the drawing (fractions of the image): the zoom
 * turns about this point and carries it to the middle of the screen. */
const LETTER_AT = { x: 66.5, y: 22 };
/** The slot, for the glow that spills out when the flap drops. */
const SLOT_AT = { x: 53.6, y: 40.6 };

/** If the callout text is ever changed again, keep it short: the arc is laid
 * out for 5 glyphs. "有你的信！" sits on a shallow arch at the postbox's
 * top-right, each glyph hopping in turn (game-style attention getter). */
const CALLOUT_TEXT = "有你的信！";
const CALLOUT_RADIUS_EM = 6.4;
const CALLOUT_STEP_DEG = 14;
const CALLOUT_GLYPHS = Array.from(CALLOUT_TEXT).map((char, i, all) => {
  const angle = (i - (all.length - 1) / 2) * CALLOUT_STEP_DEG;
  const rad = (angle * Math.PI) / 180;
  return {
    char,
    x: CALLOUT_RADIUS_EM * Math.sin(rad),
    y: CALLOUT_RADIUS_EM * (1 - Math.cos(rad)),
    angle,
  };
});

/** [left %, top %, fall seconds, delay seconds, radius px]. */
const SNOW: [number, number, number, number, number][] = [
  [6, 12, 7.5, -2, 2.2],
  [18, 4, 9, -5, 1.6],
  [31, 18, 8, -1, 1.8],
  [45, 6, 10, -6, 2],
  [58, 15, 8.5, -4, 1.5],
  [70, 3, 9.5, -7, 2.4],
  [82, 20, 7, -3, 1.6],
  [93, 9, 8, -5.5, 2],
];

interface Props {
  recipientName: string;
  /** The screen is black: the 3D envelope underneath may take over now. */
  onReveal(): void;
  /** The black has lifted: safe to unmount. */
  onDone(): void;
}

type Phase = "idle" | "opening" | "black" | "fading";

/**
 * The recipient's first step, before the 3D envelope: their letter is waiting
 * in a snowy postbox. Tapping it folds the flap down, the light spills out and
 * the drawing leans in toward the letter; the screen cuts to black, and out of
 * the black the real envelope is simply there.
 *
 * Two ready-made illustrations, painted at once: this lifts the loading veil
 * without making the recipient wait on Three.js.
 */
export function MailboxStage({ recipientName, onReveal, onDone }: Props) {
  const [phase, setPhase] = useState<Phase>("idle");
  const timers = useRef<number[]>([]);

  const open = useCallback(() => {
    if (phase !== "idle") return;
    if (typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      onReveal();
      onDone();
      return;
    }
    setPhase("opening");
    timers.current.push(
      window.setTimeout(() => {
        setPhase("black");
        onReveal();
      }, REVEAL_MS),
      window.setTimeout(() => setPhase("fading"), REVEAL_MS + BLACK_HOLD_MS),
      window.setTimeout(onDone, DONE_MS),
    );
  }, [phase, onReveal, onDone]);

  useEffect(() => {
    hideChristmasLoading();
    const pending = timers.current;
    return () => pending.forEach((t) => window.clearTimeout(t));
  }, []);

  return (
    <div className="mb-stage absolute inset-0 z-[60] overflow-hidden" data-phase={phase}>
      <div className="mb-view absolute inset-0 flex flex-col items-center justify-center gap-4 px-5 text-center">
        <div>
          <p className="text-[11px] leading-4 tracking-[0.32em] text-stone-400">来信了</p>
          <p className="mx-auto mt-1.5 max-w-[16rem] truncate text-sm text-stone-600">给「{recipientName}」的信</p>
        </div>

        <div
          className="relative w-[min(78vw,340px,50dvh)]"
          style={{ aspectRatio: "4 / 5" }}
        >
          <button
            type="button"
            onClick={open}
            disabled={phase !== "idle"}
            aria-label={`打开邮箱，取出给${recipientName}的信`}
            className="mb-stack absolute inset-0 block h-full w-full appearance-none rounded-2xl p-0 outline-none disabled:cursor-default focus-visible:ring-2 focus-visible:ring-stone-300"
            style={{ transformOrigin: `${LETTER_AT.x}% ${LETTER_AT.y}%` }}
          >
          {/* eslint-disable-next-line @next/next/no-img-element -- must paint with the page, before hydration */}
          <img
            className="mb-plate absolute inset-0 h-full w-full object-cover"
            src={CLOSED_SRC}
            alt=""
            width={895}
            height={1120}
            decoding="async"
            fetchPriority="high"
            draggable={false}
          />
          {/* eslint-disable-next-line @next/next/no-img-element -- mounted up front so it is ready at the tap */}
          <img
            className="mb-plate mb-open absolute inset-0 h-full w-full object-cover"
            src={OPEN_SRC}
            alt=""
            width={895}
            height={1120}
            decoding="async"
            draggable={false}
          />
          {/* Light spilling from the slot as the flap drops. */}
          <span
            className="mb-glow pointer-events-none absolute rounded-full"
            style={{ left: `${SLOT_AT.x}%`, top: `${SLOT_AT.y}%` }}
            aria-hidden="true"
          />
          </button>

          {/* "有你的信！" — black brush lettering hopping along a shallow arch
              at the postbox's top-right; only while the letter is still shut. */}
          {phase === "idle" && (
            <div className="mb-callout" aria-hidden="true">
              {CALLOUT_GLYPHS.map(({ char, x, y, angle }, i) => (
                <span
                  key={`${char}-${i}`}
                  className="mb-callout-char"
                  style={{
                    transform: `translate(${x.toFixed(3)}em, ${y.toFixed(3)}em) rotate(${angle.toFixed(2)}deg)`,
                  }}
                >
                  <span className="mb-callout-glyph">{char}</span>
                </span>
              ))}
            </div>
          )}
        </div>

        <p className="min-h-5 text-xs leading-5 text-stone-400">
          {phase === "idle" ? <span className="animate-pulse motion-reduce:animate-none">点一下，打开邮箱</span> : null}
        </p>

        {/* A little falling snow over the drawing. */}
        <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
          {SNOW.map(([left, top, duration, delay, r]) => (
            <span
              key={`${left}-${top}`}
              className="mb-snow absolute rounded-full bg-white"
              style={{
                left: `${left}%`,
                top: `${top}%`,
                width: `${r * 2}px`,
                height: `${r * 2}px`,
                animationDuration: `${duration}s`,
                animationDelay: `${delay}s`,
              }}
            />
          ))}
        </div>
      </div>

      {/* The cut: fades in over the drawing, holds, then lifts off the envelope. */}
      <div className="mb-curtain pointer-events-none absolute inset-0" aria-hidden="true" />
    </div>
  );
}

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

/** The opened drawing holds while the flap drops, then the letter flies to the
 * centre of the screen; the 3D envelope underneath fades in while this fades.
 * (Keep in step with `mb-fly` in globals.css.) */
const REVEAL_MS = 1000;
/** Overlay fade once the postbox is on its way out; matches the CSS transition. */
const FADE_MS = 450;
/** Where the letter sits in the drawing (fractions of the image): the zoom
 * turns about this point and carries it to the middle of the screen. */
const LETTER_AT = { x: 66.5, y: 22 };
/** The slot, for the glow that spills out when the flap drops. */
const SLOT_AT = { x: 53.6, y: 40.6 };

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
  /** The postbox is on its way out: the 3D envelope underneath may fade in now. */
  onReveal(): void;
  /** Fully faded: safe to unmount. */
  onDone(): void;
}

type Phase = "idle" | "opening" | "fading";

/**
 * The recipient's first step, before the 3D envelope: their letter is waiting
 * in a snowy postbox. Tapping it folds the flap down; the letter rises out in
 * a spill of light and flies to the middle of the screen, where the real
 * envelope takes over while this fades away.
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
        setPhase("fading");
        onReveal();
      }, REVEAL_MS),
      window.setTimeout(onDone, REVEAL_MS + FADE_MS),
    );
  }, [phase, onReveal, onDone]);

  useEffect(() => {
    hideChristmasLoading();
    const pending = timers.current;
    return () => pending.forEach((t) => window.clearTimeout(t));
  }, []);

  return (
    <div
      className="mb-stage absolute inset-0 z-20 flex flex-col items-center justify-center gap-4 overflow-hidden px-5 text-center"
      data-phase={phase}
    >
      <div>
        <p className="text-[11px] leading-4 tracking-[0.32em] text-stone-400">来信了</p>
        <p className="mx-auto mt-1.5 max-w-[16rem] truncate text-sm text-stone-600">给「{recipientName}」的信</p>
      </div>

      <button
        type="button"
        onClick={open}
        disabled={phase !== "idle"}
        aria-label={`打开邮箱，取出给${recipientName}的信`}
        className="mb-stack relative block w-[min(78vw,340px,50dvh)] appearance-none rounded-2xl p-0 outline-none disabled:cursor-default focus-visible:ring-2 focus-visible:ring-stone-300"
        style={{ aspectRatio: "4 / 5", transformOrigin: `${LETTER_AT.x}% ${LETTER_AT.y}%` }}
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
  );
}

"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ENVELOPE_PAPER, WAX } from "@/lib/envelope/envelopeModel";
import type { EnvelopeColor, Seal } from "@/lib/letter/model";
import { hideChristmasLoading } from "@/lib/loadingVeil";

/**
 * Long enough for the envelope to rise out of the slot and fly at the viewer
 * (keep in step with the `.mb-letter` keyframes in globals.css).
 */
const TAKE_MS = 1550;
/** Overlay fade once the envelope has flown; matches the CSS opacity transition. */
const FADE_MS = 450;

interface Props {
  recipientName: string;
  envelopeColor: EnvelopeColor;
  seal: Seal;
  /** The mailbox starts fading: the 3D envelope underneath may fade in now. */
  onReveal(): void;
  /** Fully faded: safe to unmount. */
  onDone(): void;
}

type Phase = "idle" | "opening" | "fading";

/**
 * The recipient's first step, before the 3D envelope: their letter is waiting
 * in a little winter mailbox. Tapping it folds the door open, the envelope
 * (in the sender's paper and wax colours) rises out of the slot and flies at
 * the viewer; the real envelope takes over underneath while this fades away.
 *
 * Pure HTML + one inline SVG: it paints at once, so it also lifts the loading
 * veil instead of making the recipient wait on Three.js.
 */
export function MailboxStage({ recipientName, envelopeColor, seal, onReveal, onDone }: Props) {
  const [phase, setPhase] = useState<Phase>("idle");
  const timers = useRef<number[]>([]);
  const paper = ENVELOPE_PAPER[envelopeColor];
  const wax = WAX[seal.color].color;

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
      }, TAKE_MS),
      window.setTimeout(onDone, TAKE_MS + FADE_MS),
    );
  }, [phase, onReveal, onDone]);

  useEffect(() => {
    hideChristmasLoading();
    const pending = timers.current;
    return () => pending.forEach((t) => window.clearTimeout(t));
  }, []);

  return (
    <div
      className="mb-stage absolute inset-0 z-20 flex flex-col items-center justify-center gap-3 overflow-hidden bg-[#fbfaf9] px-5 text-center"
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
        className="relative block w-[min(76vw,320px,46dvh)] appearance-none rounded-2xl p-0 outline-none disabled:cursor-default focus-visible:ring-2 focus-visible:ring-stone-300"
        style={{ aspectRatio: "360 / 440" }}
      >
        <svg viewBox="0 0 360 440" className="h-full w-full overflow-visible" aria-hidden="true" focusable="false">
          <defs>
            <radialGradient id="mb-glow" cx="50%" cy="46%" r="55%">
              <stop offset="0" stopColor="#f5eee1" />
              <stop offset="1" stopColor="#fbfaf9" stopOpacity="0" />
            </radialGradient>
            <linearGradient id="mb-body" x1="0" y1="0" x2="0.4" y2="1">
              <stop stopColor="#5f846d" />
              <stop offset="1" stopColor="#3f604d" />
            </linearGradient>
            <linearGradient id="mb-door" x1="0" y1="0" x2="0.3" y2="1">
              <stop stopColor="#70957d" />
              <stop offset="1" stopColor="#557863" />
            </linearGradient>
            <linearGradient id="mb-wood" x1="0" y1="0" x2="1" y2="0">
              <stop stopColor="#9a7553" />
              <stop offset="1" stopColor="#7b593c" />
            </linearGradient>
            <linearGradient id="mb-snow" x1="0" y1="0" x2="0" y2="1">
              <stop stopColor="#ffffff" />
              <stop offset="1" stopColor="#f0ebe1" />
            </linearGradient>
          </defs>

          <circle cx="180" cy="232" r="170" fill="url(#mb-glow)" />

          {/* far drift */}
          <path d="M-12 404 Q70 382 160 396 T372 392 V452 H-12 Z" fill="#f4eee5" />

          {/* the post */}
          <ellipse cx="180" cy="402" rx="52" ry="8" fill="#8b7c6b" opacity=".18" />
          <rect x="170" y="292" width="20" height="122" rx="5" fill="url(#mb-wood)" stroke="#6f4f36" strokeWidth="1.6" />
          <path d="M176 306 V390 M184 312 V384" stroke="#6f4f36" strokeWidth="1" opacity=".45" strokeLinecap="round" />

          {/* light burst when the envelope comes out */}
          <g className="mb-burst" aria-hidden="true">
            <circle cx="180" cy="226" r="104" fill="#f7eed8" />
          </g>

          <g className="mb-box">
            <path
              d="M112 298 V196 C112 172 130 154 158 154 H202 C230 154 248 172 248 196 V298 Z"
              fill="url(#mb-body)"
              stroke="#2c4637"
              strokeWidth="2"
            />
            <path
              d="M120 296 V198 C120 178 136 163 160 162 H200 C224 163 240 178 240 198 V296"
              fill="none"
              stroke="#ffffff"
              strokeWidth="1"
              opacity=".12"
            />
            {/* snow cap */}
            <path
              d="M113 196 C114 172 132 150 159 149 H201 C228 150 246 172 247 196"
              fill="none"
              stroke="url(#mb-snow)"
              strokeWidth="12"
              strokeLinecap="round"
            />
            <path d="M117 199 q-3 10 3 14 q5 -7 2 -15 Z" fill="#fff" />
            <path d="M242 199 q4 9 0 14 q-5 -6 -3 -15 Z" fill="#fff" />

            {/* dark interior, shown once the door folds away */}
            <rect x="129" y="188" width="102" height="104" rx="11" fill="#1d2c24" />
            <rect x="129" y="188" width="102" height="104" rx="11" fill="none" stroke="#2c4637" strokeWidth="2" />

            {/* the letter (same paper & wax the 3D envelope will have) */}
            <g className="mb-letter">
              <rect
                x="140"
                y="198"
                width="80"
                height="56"
                rx="3.5"
                fill={paper.paper}
                stroke={paper.ink}
                strokeOpacity=".35"
                strokeWidth="1.3"
              />
              <path d="M143 201.5 H217" stroke="#fff" strokeOpacity=".35" strokeWidth="1" />
              {/* stamp */}
              <rect x="202" y="203" width="13" height="16" rx="1.5" fill="#f6eddb" stroke="#b4554c" strokeWidth="1.2" />
              <path d="M208.5 207.5 l3.6 6.2 h-7.2 Z" fill="#4e735d" />
              <path d="M208.5 213.7 v2.2" stroke="#79553c" strokeWidth="1.4" strokeLinecap="round" />
              {/* address lines */}
              <path
                d="M149 219 H186 M149 226 H201 M149 233 H177"
                stroke={paper.ink}
                strokeOpacity=".38"
                strokeWidth="2"
                strokeLinecap="round"
              />
              {/* wax seal, in the sender's seal colour */}
              <circle cx="180" cy="243.5" r="7" fill={wax} stroke="#000" strokeOpacity=".18" strokeWidth="1" />
              <circle cx="178.2" cy="241.6" r="2.2" fill="#fff" opacity=".28" />
            </g>

            {/* front door: folds down (foreshortens) to reveal the letter */}
            <g className="mb-door">
              <rect x="126" y="184" width="108" height="106" rx="10" fill="url(#mb-door)" stroke="#2c4637" strokeWidth="1.8" />
              <path d="M135 192 H225" stroke="#fff" strokeOpacity=".14" strokeWidth="1.4" strokeLinecap="round" />
              <rect x="143" y="198" width="74" height="11" rx="5.5" fill="#1d2c24" />
              <path d="M147 214 H213" stroke="#3f604d" strokeWidth="1.2" strokeOpacity=".55" strokeLinecap="round" />
              <path
                d="M180 228 l3.1 6.8 7.4 .8 -5.5 4.9 1.6 7.2 -6.6 -4 -6.6 4 1.6 -7.2 -5.5 -4.9 7.4 -.8 Z"
                fill="#cfe0cc"
                opacity=".5"
              />
              <circle cx="180" cy="276" r="4.6" fill="#dcc188" stroke="#a3864b" strokeWidth="1.2" />
              <circle cx="178.6" cy="274.5" r="1.3" fill="#fff" opacity=".55" />
            </g>
          </g>

          {/* red flag on the side */}
          <g className="mb-flag">
            <rect x="249" y="212" width="5" height="56" rx="2.5" fill="#9c4038" stroke="#7a2e29" strokeWidth="1.2" />
            <path d="M254 214 L291 222.5 L254 241 Z" fill="#b35249" stroke="#8c3831" strokeWidth="1.4" strokeLinejoin="round" />
          </g>

          {/* front snow drift tucks the post in */}
          <path d="M-12 421 Q60 402 130 414 Q180 424 236 410 Q300 396 372 416 V452 H-12 Z" fill="#fff" stroke="#ece5da" strokeWidth="1.5" />

          {/* a few stars and drifting flakes */}
          <path className="mb-twinkle" style={{ animationDelay: "-0.9s" }} d="M64 78 l2 6.5 6.5 2 -6.5 2 -2 6.5 -2 -6.5 -6.5 -2 6.5 -2 Z" fill="#cfae72" />
          <path className="mb-twinkle" d="M298 62 l1.6 5 5 1.6 -5 1.6 -1.6 5 -1.6 -5 -5 -1.6 5 -1.6 Z" fill="#cfae72" />
          <g fill="#ffffff">
            <circle className="mb-snow" style={{ animationDuration: "7.5s", animationDelay: "-2s" }} cx="50" cy="26" r="2.2" />
            <circle className="mb-snow" style={{ animationDuration: "9s", animationDelay: "-5s" }} cx="96" cy="8" r="1.6" />
            <circle className="mb-snow" style={{ animationDuration: "8s", animationDelay: "-1s" }} cx="300" cy="16" r="2" />
            <circle className="mb-snow" style={{ animationDuration: "10s", animationDelay: "-6s" }} cx="330" cy="74" r="1.5" />
            <circle className="mb-snow" style={{ animationDuration: "8.5s", animationDelay: "-4s" }} cx="26" cy="120" r="1.8" />
            <circle className="mb-snow" style={{ animationDuration: "9.5s", animationDelay: "-7s" }} cx="272" cy="118" r="1.4" />
          </g>
        </svg>
      </button>

      <p className="min-h-5 text-xs leading-5 text-stone-400">
        {phase === "idle" ? <span className="animate-pulse motion-reduce:animate-none">点一下，打开邮箱</span> : null}
      </p>
    </div>
  );
}

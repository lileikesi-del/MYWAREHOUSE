"use client";

import { useEffect, useRef, type RefObject } from "react";
import type { CardHandle } from "@/components/ChristmasCard3D";
import { SLOTS, SLOT_FACE } from "@/lib/card/slots";

type Pt = { x: number; y: number };

/**
 * The split, in the signature slot's own 0..1 box. Signatures are right-
 * aligned, so it sits over the right side where the name ends: a short jagged
 * crack with a few offshoots, not a line across the whole page.
 */
const MAIN: [number, number][] = [
  [0.46, 0.56],
  [0.54, 0.28],
  [0.6, 0.62],
  [0.68, 0.22],
  [0.74, 0.56],
  [0.82, 0.28],
  [0.88, 0.6],
  [0.94, 0.38],
  [0.985, 0.52],
];

const BRANCHES: [number, number][][] = [
  [
    [0.54, 0.28],
    [0.5, 0.06],
  ],
  [
    [0.68, 0.22],
    [0.72, 0.04],
  ],
  [
    [0.82, 0.28],
    [0.86, 0.08],
  ],
  [
    [0.74, 0.56],
    [0.78, 0.84],
  ],
];

/** A generous invisible tap area around the crack, so a finger can click it. */
const HIT: [number, number][] = [
  [0.4, -0.3],
  [1.03, -0.3],
  [1.03, 1.3],
  [0.4, 1.3],
];

/** Bilinear map from the slot's 0..1 box onto the four projected screen corners. */
function bilinear(corners: Pt[], u: number, v: number): Pt {
  const [tl, tr, br, bl] = corners as [Pt, Pt, Pt, Pt];
  const topX = tl.x + (tr.x - tl.x) * u;
  const topY = tl.y + (tr.y - tl.y) * u;
  const bottomX = bl.x + (br.x - bl.x) * u;
  const bottomY = bl.y + (br.y - bl.y) * u;
  return { x: topX + (bottomX - topX) * v, y: topY + (bottomY - topY) * v };
}

function toPath(corners: Pt[], points: [number, number][]): string {
  return points
    .map(([u, v], i) => {
      const p = bilinear(corners, u, v);
      return `${i === 0 ? "M" : "L"}${p.x.toFixed(1)} ${p.y.toFixed(1)}`;
    })
    .join(" ");
}

interface Props {
  card: RefObject<CardHandle | null>;
  /** Show the crack (the card is open and the photo is still tucked away). */
  active: boolean;
  /** The crack was clicked: open the photo and its song. */
  onOpen(): void;
}

/**
 * A small crack drawn across the sender's name once the recipient taps it
 * five times. Its geometry is re-projected every frame so it rides the card's
 * breathing and tilt; clicking it calls `onOpen`.
 */
export function EggCrack({ card, active, onOpen }: Props) {
  const glowRef = useRef<SVGPathElement | null>(null);
  const mainRef = useRef<SVGPathElement | null>(null);
  const branchRefs = useRef<(SVGPathElement | null)[]>([]);
  const hitRef = useRef<SVGPolygonElement | null>(null);

  useEffect(() => {
    if (!active) return;
    let raf = 0;
    const tick = () => {
      const corners = card.current?.projectFace(SLOT_FACE, SLOTS.signature.box) ?? null;
      if (corners) {
        const [tl, tr, br, bl] = corners as [Pt, Pt, Pt, Pt];
        const height =
          (Math.hypot(bl.x - tl.x, bl.y - tl.y) + Math.hypot(br.x - tr.x, br.y - tr.y)) / 2;
        const stroke = Math.min(4.4, Math.max(1.5, height * 0.048));
        const main = toPath(corners, MAIN);
        glowRef.current?.setAttribute("d", main);
        glowRef.current?.setAttribute("stroke-width", String(stroke * 3));
        mainRef.current?.setAttribute("d", main);
        mainRef.current?.setAttribute("stroke-width", String(stroke));
        BRANCHES.forEach((points, i) => {
          const el = branchRefs.current[i];
          el?.setAttribute("d", toPath(corners, points));
          el?.setAttribute("stroke-width", String(Math.max(1, stroke * 0.68)));
        });
        hitRef.current?.setAttribute(
          "points",
          HIT.map(([u, v]) => {
            const p = bilinear(corners, u, v);
            return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
          }).join(" "),
        );
      }
      raf = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(raf);
  }, [active, card]);

  if (!active) return null;

  return (
    <div className="egg-crack">
      <svg aria-hidden="true">
        <path ref={glowRef} className="egg-crack-glow" pathLength={1} />
        {BRANCHES.map((_, i) => (
          <path
            key={i}
            ref={(el) => {
              branchRefs.current[i] = el;
            }}
            className="egg-crack-line egg-crack-branch"
            pathLength={1}
            style={{ animationDelay: `${240 + i * 70}ms` }}
          />
        ))}
        <path ref={mainRef} className="egg-crack-line" pathLength={1} />
        <polygon
          ref={hitRef}
          className="egg-crack-hit"
          role="button"
          aria-label="点开这条裂缝"
          onClick={(e) => {
            e.stopPropagation();
            onOpen();
          }}
        />
      </svg>
    </div>
  );
}

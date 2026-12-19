"use client";

import { useEffect, useRef, type RefObject } from "react";
import type { CardHandle } from "@/components/ChristmasCard3D";
import { FACE_FRAMES } from "@/lib/card/elementLayout";
import { SLOTS, SLOT_FACE } from "@/lib/card/slots";
import { INK_COLORS, renderSlotImage } from "@/lib/card/textCanvas";
import { EGG_DISSOLVE_MS } from "@/lib/letter/eggTimeline";
import type { FontId, Ink } from "@/lib/letter/model";

type Pt = { x: number; y: number };

interface Props {
  card: RefObject<CardHandle | null>;
  /** The sender's signature as stored (renderSlotImage adds the printed dash). */
  text: string;
  font: FontId;
  ink: Ink;
  /** While the card is shut the dissolve waits exactly where it was. */
  open: boolean;
  /** The last particle has left: the name is gone and the crack can begin. */
  onDone(): void;
}

const STEP = 2;
const MAX_PARTICLES = 1100;
const DURATION_S = EGG_DISSOLVE_MS / 1000;

const clamp01 = (t: number) => Math.min(1, Math.max(0, t));
const smooth = (a: number, b: number, t: number) => {
  const x = clamp01((t - a) / (b - a));
  return x * x * (3 - 2 * x);
};

/** Small deterministic PRNG: the same name breaks into the same dust every time. */
function mulberry(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface Particle {
  /** Position in the slot box, 0..1. */
  u: number;
  v: number;
  /** Seconds after the dissolve starts before this grain lets go. */
  delay: number;
  /** Seconds it takes to drift away and fade. */
  life: number;
  /** Upward travel, as a fraction of the slot's screen height. */
  rise: number;
  /** Sideways travel, as a fraction of the slot's screen width. */
  drift: number;
  sway: number;
  freq: number;
  phase: number;
}

/** Bilinear map from the slot's 0..1 box onto the four projected screen corners. */
function bilinear(corners: Pt[], u: number, v: number): Pt {
  const [tl, tr, br, bl] = corners as [Pt, Pt, Pt, Pt];
  const topX = tl.x + (tr.x - tl.x) * u;
  const topY = tl.y + (tr.y - tl.y) * u;
  const bottomX = bl.x + (br.x - bl.x) * u;
  const bottomY = bl.y + (br.y - bl.y) * u;
  return { x: topX + (bottomX - topX) * v, y: topY + (bottomY - topY) * v };
}

/**
 * The sender's name coming apart. Five taps on the signature first break the
 * ink into hundreds of tiny grains (sampled from the very same canvas the card
 * draws the name with, so the hand-off is seamless): they lift, drift and fade
 * over about seven seconds while the mesh's own ink fades out underneath.
 * Once the last grain is gone `onDone` hands over to the crack.
 */
export function EggDissolve({ card, text, font, ink, open, onDone }: Props) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const openRef = useRef(open);
  openRef.current = open;
  const doneRef = useRef(onDone);
  doneRef.current = onDone;

  useEffect(() => {
    let cancelled = false;
    let raf = 0;
    let timer = 0;

    if (typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      card.current?.fadeSlot("signature", 0);
      timer = window.setTimeout(() => {
        if (!cancelled) doneRef.current();
      }, 120);
      return () => {
        cancelled = true;
        window.clearTimeout(timer);
      };
    }

    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d") ?? null;
    const face = FACE_FRAMES[SLOT_FACE];
    const box = SLOTS.signature.box;

    void (async () => {
      let src: HTMLCanvasElement | null = null;
      try {
        const img = await renderSlotImage(text, "signature", font, INK_COLORS[ink], face.width / face.height);
        src = img.canvas;
      } catch {
        src = null;
      }
      if (cancelled) return;
      if (!src || !canvas || !ctx) {
        // No canvas: skip straight to a blank signature, then hand over.
        card.current?.fadeSlot("signature", 0);
        timer = window.setTimeout(() => {
          if (!cancelled) doneRef.current();
        }, 120);
        return;
      }

      // Sample the name's opaque pixels on a coarse grid: each grain is one
      // step cell, so together they still read as the name before they lift.
      const srcCtx = src.getContext("2d");
      const sw = src.width;
      const sh = src.height;
      const raw: { u: number; v: number }[] = [];
      if (srcCtx) {
        const data = srcCtx.getImageData(0, 0, sw, sh).data;
        for (let y = 0; y < sh; y += STEP) {
          for (let x = 0; x < sw; x += STEP) {
            if (data[(y * sw + x) * 4 + 3] > 70) raw.push({ u: (x + 0.5) / sw, v: (y + 0.5) / sh });
          }
        }
      }
      // Thin dense names to the particle budget (uniform stride keeps strokes even).
      const stride = Math.max(1, raw.length / MAX_PARTICLES);
      const picked: { u: number; v: number }[] = [];
      for (let i = 0; i < raw.length; i += stride) picked.push(raw[Math.floor(i)]);
      const grainStep = STEP * Math.sqrt(stride); // source px per surviving grain

      const rng = mulberry(0x5eed1234 ^ sw ^ (sh << 8));
      const particles: Particle[] = picked.map(({ u, v }) => ({
        u,
        v,
        // A gentle left-to-right wave, with jitter so it never feels mechanical.
        delay: 0.3 + u * 1.7 + rng() * 0.9,
        life: 3.2 + rng() * 0.7,
        rise: 0.85 + rng() * 1.25,
        drift: -0.1 + rng() * 0.45,
        sway: 0.05 + rng() * 0.12,
        freq: 2 + rng() * 2.5,
        phase: rng() * Math.PI * 2,
      }));
      const color = INK_COLORS[ink];

      let vw = 0;
      let vh = 0;
      let dpr = 1;
      const fit = () => {
        // The canvas fills <main>, exactly the frame projectFace reports in.
        const rect = canvas.getBoundingClientRect();
        const w = Math.round(rect.width) || window.innerWidth || 1;
        const h = Math.round(rect.height) || window.innerHeight || 1;
        const d = Math.min(2, window.devicePixelRatio || 1);
        if (w === vw && h === vh && d === dpr) return;
        vw = w;
        vh = h;
        dpr = d;
        canvas.width = Math.round(w * d);
        canvas.height = Math.round(h * d);
      };
      fit();

      let t = 0;
      let last = performance.now();
      let finished = false;

      const tick = (now: number) => {
        if (cancelled) return;
        const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
        last = now;
        if (!openRef.current) {
          // Card shut mid-dissolve: hold the particles and the ink where they are.
          ctx.setTransform(1, 0, 0, 1, 0, 0);
          ctx.clearRect(0, 0, canvas.width, canvas.height);
          raf = requestAnimationFrame(tick);
          return;
        }
        fit();
        t += dt;

        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, vw, vh);

        const corners = card.current?.projectFace(SLOT_FACE, box) ?? null;
        if (!corners) {
          raf = requestAnimationFrame(tick);
          return;
        }
        const [tl, tr, , bl] = corners as [Pt, Pt, Pt, Pt];
        const slotW = Math.hypot(tr.x - tl.x, tr.y - tl.y);
        const slotH = Math.hypot(bl.x - tl.x, bl.y - tl.y);

        // The card's own ink fades under the grains; the grains at rest redraw
        // it, so the name never blinks away before its pieces start to drift.
        card.current?.fadeSlot("signature", 1 - smooth(0.8, 3.2, t));

        ctx.fillStyle = color;
        const baseScreen = grainStep * (slotW / sw);
        for (const p of particles) {
          const at = bilinear(corners, p.u, p.v);
          let x = at.x;
          let y = at.y;
          let size = baseScreen * 1.15;
          let alpha = 1;
          if (t > p.delay) {
            const pr = Math.min(1, (t - p.delay) / p.life);
            const e = pr * pr * (3 - 2 * pr);
            x += p.drift * slotW * e + Math.sin(pr * p.freq * Math.PI + p.phase) * p.sway * slotW * e;
            y -= p.rise * slotH * e;
            size *= 1 - 0.72 * pr;
            alpha = Math.pow(1 - pr, 0.9);
          }
          if (alpha <= 0.01) continue;
          ctx.globalAlpha = alpha;
          ctx.fillRect(x - size / 2, y - size / 2, size, size);
        }
        ctx.globalAlpha = 1;

        if (t >= DURATION_S) {
          card.current?.fadeSlot("signature", 0);
          ctx.setTransform(1, 0, 0, 1, 0, 0);
          ctx.clearRect(0, 0, canvas.width, canvas.height);
          if (!finished) {
            finished = true;
            doneRef.current();
          }
          return; // no more frames; the crack takes over
        }
        raf = requestAnimationFrame(tick);
      };
      last = performance.now();
      raf = requestAnimationFrame(tick);
    })();

    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
      window.clearTimeout(timer);
    };
  }, [card, text, font, ink]);

  return <canvas ref={canvasRef} className="egg-dissolve" aria-hidden="true" style={{ visibility: open ? "visible" : "hidden" }} />;
}

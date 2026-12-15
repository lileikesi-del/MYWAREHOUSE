"use client";

import { useEffect, useRef, type CSSProperties } from "react";
import {
  advanceField,
  createBackdropField,
  dustTwinkle,
  dustX,
  flakeX,
  hexToRgba,
  type SnowLayer,
} from "@/lib/letter/backdrop";
import { TEMPLATE_MAP } from "@/lib/templates";
import type { CardTemplateId } from "@/lib/types";

interface Props {
  templateId: CardTemplateId;
  /** The card has drawn: let the backdrop bloom in behind it. */
  on: boolean;
}

/** Off-screen sprite size for the soft round dots (drawn once, stamped every frame). */
const SPRITE_PX = 64;

/** Flake sizes are tuned on a 900px-tall stage; scale gently with the viewport. */
function stageScale(height: number): number {
  return Math.max(0.72, Math.min(1.6, height / 900));
}

/**
 * Soft white dot for a snowflake. Far/mid flakes keep a crisp bright core with
 * a cool pale rim (so white still reads on ivory paper); near flakes are a
 * loose, out-of-focus blur, like snow close to the lens.
 */
function makeSnowSprite(layer: SnowLayer): HTMLCanvasElement {
  const sprite = document.createElement("canvas");
  sprite.width = SPRITE_PX;
  sprite.height = SPRITE_PX;
  const g = sprite.getContext("2d");
  if (!g) return sprite;
  const half = SPRITE_PX / 2;
  const grad = g.createRadialGradient(half, half, 0, half, half, half);
  if (layer === "near") {
    grad.addColorStop(0, "rgba(255, 255, 255, 0.98)");
    grad.addColorStop(0.3, "rgba(255, 255, 255, 0.8)");
    grad.addColorStop(0.56, "rgba(212, 225, 240, 0.5)");
    grad.addColorStop(0.8, "rgba(168, 189, 214, 0.24)");
    grad.addColorStop(1, "rgba(168, 189, 214, 0)");
  } else {
    grad.addColorStop(0, "rgba(255, 255, 255, 1)");
    grad.addColorStop(0.5, "rgba(255, 255, 255, 1)");
    grad.addColorStop(0.64, "rgba(206, 220, 236, 0.74)");
    grad.addColorStop(0.84, "rgba(156, 176, 200, 0.34)");
    grad.addColorStop(1, "rgba(148, 169, 196, 0)");
  }
  g.fillStyle = grad;
  g.fillRect(0, 0, SPRITE_PX, SPRITE_PX);
  return sprite;
}

/** Warm golden speck with a soft halo for the rising dust. */
function makeDustSprite(): HTMLCanvasElement {
  const sprite = document.createElement("canvas");
  sprite.width = SPRITE_PX;
  sprite.height = SPRITE_PX;
  const g = sprite.getContext("2d");
  if (!g) return sprite;
  const half = SPRITE_PX / 2;
  const grad = g.createRadialGradient(half, half, 0, half, half, half);
  grad.addColorStop(0, "rgba(255, 240, 196, 1)");
  grad.addColorStop(0.24, "rgba(246, 190, 90, 0.94)");
  grad.addColorStop(0.55, "rgba(226, 148, 50, 0.4)");
  grad.addColorStop(1, "rgba(226, 148, 50, 0)");
  g.fillStyle = grad;
  g.fillRect(0, 0, SPRITE_PX, SPRITE_PX);
  return sprite;
}

/**
 * Scene behind a received card, so the opened letter is not a blank studio:
 * ① a wash of the card's own template colour creeping in from the edges,
 * ② a warm paper vignette with a little grain, ③ a layered slow snowfall
 * (small far flakes, soft near ones swinging in the wind) with a little
 * rising gold dust. Purely decorative and pointer-transparent; sits above
 * the WebGL canvas (which paints an opaque studio sweep) but below the
 * envelope, the mailbox and the controls.
 *
 * The snow is painted on one small 2D canvas, one stamped sprite per flake,
 * so its drift/sway stays smooth and cheap on phones; with reduced motion it
 * shows a single still frame instead.
 */
export function LetterBackdrop({ templateId, on }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const accent = TEMPLATE_MAP[templateId].accentColor;
  const style = {
    "--lb-wash-1": hexToRgba(accent, 0.17),
    "--lb-wash-2": hexToRgba(accent, 0.34),
    "--lb-wash-3": hexToRgba(accent, 0.14),
  } as CSSProperties;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const field = createBackdropField();
    const snowSprites: Record<SnowLayer, HTMLCanvasElement> = {
      far: makeSnowSprite("far"),
      mid: makeSnowSprite("mid"),
      near: makeSnowSprite("near"),
    };
    const dustSprite = makeDustSprite();

    let w = 0;
    let h = 0;
    let raf = 0;
    let last = 0;
    let t = 0;

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = Math.max(1, rect.width);
      h = Math.max(1, rect.height);
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const draw = () => {
      ctx.clearRect(0, 0, w, h);
      const scale = stageScale(h);
      // Dust first (behind the flakes), twinkling as it rises.
      for (const m of field.dust) {
        const size = m.size * scale * 2;
        const x = dustX(m, t) * w;
        const y = m.y * h;
        ctx.globalAlpha = m.opacity * dustTwinkle(m, t);
        ctx.drawImage(dustSprite, x - size / 2, y - size / 2, size, size);
      }
      // Snow, far layer first so nearer flakes pass in front of farther ones.
      for (const f of field.flakes) {
        const size = f.size * scale;
        const x = flakeX(f, t) * w;
        const y = f.y * h;
        ctx.globalAlpha = f.opacity;
        ctx.drawImage(snowSprites[f.layer], x - size / 2, y - size / 2, size, size);
      }
      ctx.globalAlpha = 1;
    };

    const step = (now: number) => {
      const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
      last = now;
      t += dt;
      advanceField(field, dt);
      draw();
      raf = window.requestAnimationFrame(step);
    };

    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
    const run = () => {
      if (raf) window.cancelAnimationFrame(raf);
      raf = 0;
      if (reduce.matches) {
        draw(); // one still frame of falling snow
        return;
      }
      last = performance.now();
      raf = window.requestAnimationFrame(step);
    };

    resize();
    run();

    const observer =
      typeof ResizeObserver === "undefined"
        ? null
        : new ResizeObserver(() => {
            resize();
            if (reduce.matches) draw();
          });
    observer?.observe(canvas);
    reduce.addEventListener("change", run);

    return () => {
      if (raf) window.cancelAnimationFrame(raf);
      observer?.disconnect();
      reduce.removeEventListener("change", run);
    };
  }, []);

  return (
    <div className="lb-stage" data-on={on ? "true" : "false"} style={style} aria-hidden="true">
      {/* ① template-colour wash: clear over the card, deepening to the edges */}
      <div className="lb-wash" />
      {/* ② warm paper falloff towards the corners */}
      <div className="lb-vignette" />
      {/* ② a whisper of paper tooth */}
      <div className="lb-grain" />
      {/* ③ layered snowfall and rising gold dust, painted on one 2D canvas */}
      <canvas ref={canvasRef} className="lb-canvas" />
    </div>
  );
}

/**
 * Backdrop behind a received card (src/components/letter/LetterBackdrop.tsx):
 * the template's own colour washing in from the edges (①), a paper vignette
 * (②), and a slow snowfall with a little rising gold dust (③). The snow is
 * simulated here as plain data — deterministic, so a still frame is the same
 * everywhere, and testable without a DOM — while the component paints it.
 */

export type SnowLayer = "far" | "mid" | "near";

/** One snowflake drifting down the stage. Positions are stage fractions. */
export interface Flake {
  layer: SnowLayer;
  /** Base horizontal position, 0..1 of the stage width. */
  x: number;
  /** Vertical position, 0..1 of the stage height (0 top, 1 bottom). */
  y: number;
  /** Fall speed, stage heights per second. */
  fall: number;
  /** Steady sideways wind, stage widths per second. */
  wind: number;
  /** Side-to-side swing around the path, stage widths. */
  sway: number;
  /** Swing cycles per second. */
  swayHz: number;
  /** Swing phase offset, radians. */
  phase: number;
  /** Sprite diameter, px on a 900px-tall stage. */
  size: number;
  /** Peak alpha. */
  opacity: number;
}

/** A speck of gold dust rising slowly, twinkling. Positions are stage fractions. */
export interface GoldMote {
  x: number;
  y: number;
  /** Rise speed, stage heights per second. */
  rise: number;
  sway: number;
  swayHz: number;
  phase: number;
  /** Sprite diameter, px on a 900px-tall stage. */
  size: number;
  opacity: number;
  twinkleHz: number;
  twinklePhase: number;
}

export interface BackdropField {
  flakes: Flake[];
  dust: GoldMote[];
}

/** Flake counts per depth layer: many small far flakes, a few big soft near ones. */
export const FLAKE_COUNTS: Record<SnowLayer, number> = { far: 64, mid: 40, near: 12 };
export const DUST_COUNT = 12;

/** mulberry32: tiny deterministic PRNG so the snowfall is the same everywhere. */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const round = (value: number, digits = 3): number => Number(value.toFixed(digits));
const TAU = Math.PI * 2;

/** `#rrggbb` / `#rgb` → `rgba(r, g, b, alpha)`; unknown input falls back to template gold. */
export function hexToRgba(hex: string, alpha: number): string {
  const raw = hex.trim().replace(/^#/, "");
  const full = raw.length === 3 ? raw.replace(/./g, (c) => c + c) : raw;
  const match = /^([0-9a-f]{6})$/i.exec(full);
  const n = match ? parseInt(match[1], 16) : 0xb8954f;
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
}

/** Wrap a stage fraction into [0, 1). */
export function wrap01(value: number): number {
  return value - Math.floor(value);
}

/** Per-layer feel: far flakes are tiny and slow, near ones big, fast and loose. */
const LAYER_RANGES: Record<
  SnowLayer,
  {
    fall: [number, number];
    wind: [number, number];
    sway: [number, number];
    swayHz: [number, number];
    size: [number, number];
    opacity: [number, number];
  }
> = {
  far: { fall: [0.035, 0.06], wind: [0.004, 0.012], sway: [0.008, 0.02], swayHz: [0.12, 0.26], size: [3, 5], opacity: [0.6, 0.86] },
  mid: { fall: [0.07, 0.105], wind: [0.005, 0.014], sway: [0.018, 0.038], swayHz: [0.15, 0.32], size: [4.6, 7.2], opacity: [0.7, 0.95] },
  near: { fall: [0.14, 0.22], wind: [0.008, 0.018], sway: [0.035, 0.065], swayHz: [0.12, 0.24], size: [10, 16], opacity: [0.55, 0.8] },
};

const lerp = (rnd: () => number, [lo, hi]: [number, number]): number => lo + rnd() * (hi - lo);

/** The starting field: deterministic for a given seed. */
export function createBackdropField(seed = 20261225): BackdropField {
  const rnd = mulberry32(seed);
  const flakes: Flake[] = [];
  (["far", "mid", "near"] as const).forEach((layer) => {
    const r = LAYER_RANGES[layer];
    for (let i = 0; i < FLAKE_COUNTS[layer]; i += 1) {
      flakes.push({
        layer,
        x: rnd(),
        y: rnd(),
        fall: round(lerp(rnd, r.fall)),
        wind: round(lerp(rnd, r.wind), 4),
        sway: round(lerp(rnd, r.sway)),
        swayHz: round(lerp(rnd, r.swayHz)),
        phase: round(rnd() * TAU),
        size: round(lerp(rnd, r.size), 1),
        opacity: round(lerp(rnd, r.opacity), 2),
      });
    }
  });
  const dust: GoldMote[] = [];
  for (let i = 0; i < DUST_COUNT; i += 1) {
    dust.push({
      x: rnd(),
      y: rnd(),
      rise: round(0.02 + rnd() * 0.03, 4),
      sway: round(0.01 + rnd() * 0.02),
      swayHz: round(0.08 + rnd() * 0.12),
      phase: round(rnd() * TAU),
      size: round(3.6 + rnd() * 2.6, 1),
      opacity: round(0.55 + rnd() * 0.35, 2),
      twinkleHz: round(0.3 + rnd() * 0.5),
      twinklePhase: round(rnd() * TAU),
    });
  }
  return { flakes, dust };
}

/** Advance the snowfall by `dt` seconds: flakes fall and drift, dust rises. */
export function advanceField(field: BackdropField, dt: number): void {
  for (const f of field.flakes) {
    f.y = wrap01(f.y + f.fall * dt);
    f.x = wrap01(f.x + f.wind * dt);
  }
  for (const m of field.dust) {
    m.y = wrap01(m.y - m.rise * dt);
  }
}

/** A flake's on-screen x at time `t`, swinging gently either side of its path. */
export function flakeX(f: Flake, t: number): number {
  return wrap01(f.x + Math.sin(t * f.swayHz * TAU + f.phase) * f.sway);
}

/** A dust mote's on-screen x at time `t`. */
export function dustX(m: GoldMote, t: number): number {
  return wrap01(m.x + Math.sin(t * m.swayHz * TAU + m.phase) * m.sway);
}

/** A dust mote's twinkle, 0.25..1 of its peak opacity. */
export function dustTwinkle(m: GoldMote, t: number): number {
  return 0.625 + 0.375 * Math.sin(t * m.twinkleHz * TAU + m.twinklePhase);
}

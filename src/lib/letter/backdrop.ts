/**
 * Backdrop behind a received card (src/components/letter/LetterBackdrop.tsx):
 * the template's own colour washing in from the edges (①), a paper vignette
 * (②), and a few slow flakes and gold motes (③). Kept as plain data so the
 * layout is deterministic — the server and client render the same sky — and
 * so it can be unit-tested without a DOM.
 */

/** One drifting speck over the letter stage. */
export interface BackdropMote {
  kind: "snow" | "dust";
  /** Horizontal position, percent of the stage width. */
  left: number;
  /** Dot diameter, px. */
  size: number;
  /** One pass through the stage, seconds. */
  duration: number;
  /** Negative: the mote is already mid-pass when the stage fades in. */
  delay: number;
  /** Horizontal drift over one pass, px. */
  drift: number;
  /** Peak opacity. */
  opacity: number;
}

const SNOW_COUNT = 18;
const DUST_COUNT = 14;

/** mulberry32: tiny deterministic PRNG so the sky is identical everywhere. */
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

const round = (value: number, digits = 2): number => Number(value.toFixed(digits));

/** `#rrggbb` / `#rgb` → `rgba(r, g, b, alpha)`; unknown input falls back to template gold. */
export function hexToRgba(hex: string, alpha: number): string {
  const raw = hex.trim().replace(/^#/, "");
  const full = raw.length === 3 ? raw.replace(/./g, (c) => c + c) : raw;
  const match = /^([0-9a-f]{6})$/i.exec(full);
  const n = match ? parseInt(match[1], 16) : 0xb8954f;
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
}

/** The sparse sky: slow white flakes drifting down and gold dust rising. */
export function backdropMotes(seed = 20261225): BackdropMote[] {
  const rnd = mulberry32(seed);
  const motes: BackdropMote[] = [];
  for (let i = 0; i < SNOW_COUNT; i += 1) {
    const duration = 18 + rnd() * 16;
    motes.push({
      kind: "snow",
      left: round(rnd() * 100),
      size: round(3 + rnd() * 5, 1),
      duration: round(duration, 1),
      delay: round(-rnd() * duration, 1),
      drift: round((rnd() - 0.5) * 48, 1),
      opacity: round(0.42 + rnd() * 0.36, 2),
    });
  }
  for (let i = 0; i < DUST_COUNT; i += 1) {
    const duration = 15 + rnd() * 13;
    motes.push({
      kind: "dust",
      left: round(rnd() * 100),
      size: round(2.5 + rnd() * 3, 1),
      duration: round(duration, 1),
      delay: round(-rnd() * duration, 1),
      drift: round((rnd() - 0.5) * 32, 1),
      opacity: round(0.5 + rnd() * 0.35, 2),
    });
  }
  return motes;
}

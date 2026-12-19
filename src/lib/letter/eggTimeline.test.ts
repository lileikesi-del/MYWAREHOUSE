import { describe, expect, it } from "vitest";
import {
  CRACK_BRANCH_MS,
  CRACK_GAP_MS,
  CRACK_MAIN_MS,
  EGG_DISSOLVE_MS,
  EGG_PHOTO_REVEAL_MS,
  EGG_SONG_DELAY_MS,
  crackSchedule,
  eggSongStartMs,
} from "./eggTimeline";

describe("eggTimeline", () => {
  it("gives the dissolve about seven seconds before anything cracks", () => {
    expect(EGG_DISSOLVE_MS).toBe(7000);
  });

  it("waits for the photo to settle, then keeps three quiet seconds before the song", () => {
    expect(EGG_PHOTO_REVEAL_MS).toBeGreaterThanOrEqual(1500);
    expect(EGG_SONG_DELAY_MS).toBe(3000);
    expect(eggSongStartMs(false)).toBe(EGG_PHOTO_REVEAL_MS + 3000);
    // With reduced motion the photo is simply there: only the three quiet seconds remain.
    expect(eggSongStartMs(true)).toBe(3000);
  });

  it("draws the crack strokes one at a time, with no overlap", () => {
    const s = crackSchedule(4);
    const strokes = [s.main, ...s.branches];
    expect(s.main).toEqual({ delayMs: 0, durationMs: CRACK_MAIN_MS });
    for (let i = 1; i < strokes.length; i += 1) {
      const prevEnd = strokes[i - 1].delayMs + strokes[i - 1].durationMs;
      expect(strokes[i].delayMs).toBeGreaterThanOrEqual(prevEnd + CRACK_GAP_MS);
      expect(strokes[i].durationMs).toBe(CRACK_BRANCH_MS);
    }
    const last = strokes[strokes.length - 1];
    expect(s.totalMs).toBe(last.delayMs + last.durationMs);
  });

  it("handles a crack with no branches", () => {
    const s = crackSchedule(0);
    expect(s.branches).toEqual([]);
    expect(s.totalMs).toBe(CRACK_MAIN_MS);
  });
});

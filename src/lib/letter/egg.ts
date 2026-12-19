/**
 * The hidden tap sequence on a letter: tapping the sender's name quickly
 * enough five times opens a crack there. Kept pure so the timing is testable.
 */
export const EGG_TAPS = 5;

/** Longest pause allowed between two taps; a slower reader starts over. */
export const EGG_TAP_GAP_MS = 1200;

export interface EggTapState {
  count: number;
  lastAt: number;
}

export const NO_EGG_TAPS: EggTapState = { count: 0, lastAt: 0 };

/**
 * Register one tap at `now` (ms, performance clock). Returns the next state
 * and whether this tap was the one that completed the sequence; after a
 * trigger (or a pause longer than the gap) counting starts again from zero.
 */
export function registerEggTap(state: EggTapState, now: number): { state: EggTapState; triggered: boolean } {
  const count = state.count > 0 && now - state.lastAt <= EGG_TAP_GAP_MS ? state.count + 1 : 1;
  if (count >= EGG_TAPS) return { state: { ...NO_EGG_TAPS }, triggered: true };
  return { state: { count, lastAt: now }, triggered: false };
}

/**
 * Easter egg timing, shared by the dissolve and the crack so the two can be
 * tuned in one place (and tested without a browser).
 *
 * The signature breaks into drifting particles over about seven seconds; only
 * once the name is gone does the crack start. Its strokes appear one at a
 * time: the main split first, then each offshoot in turn.
 */
export const EGG_DISSOLVE_MS = 7000;

/** The main split drawing on its own, start to finish. */
export const CRACK_MAIN_MS = 1600;
/** A branch drawing on its own, start to finish. */
export const CRACK_BRANCH_MS = 620;
/** Quiet beat between the end of one stroke and the start of the next. */
export const CRACK_GAP_MS = 150;

export interface StrokeTiming {
  delayMs: number;
  durationMs: number;
}

export interface CrackSchedule {
  main: StrokeTiming;
  branches: StrokeTiming[];
  /** When the last branch has finished: the crack is whole and clickable. */
  totalMs: number;
}

export function crackSchedule(branchCount: number): CrackSchedule {
  const branches: StrokeTiming[] = Array.from({ length: Math.max(0, branchCount) }, (_, i) => ({
    delayMs: CRACK_MAIN_MS + CRACK_GAP_MS + i * (CRACK_BRANCH_MS + CRACK_GAP_MS),
    durationMs: CRACK_BRANCH_MS,
  }));
  const totalMs =
    CRACK_MAIN_MS +
    (branches.length > 0 ? CRACK_GAP_MS + branches.length * CRACK_BRANCH_MS + (branches.length - 1) * CRACK_GAP_MS : 0);
  return { main: { delayMs: 0, durationMs: CRACK_MAIN_MS }, branches, totalMs };
}

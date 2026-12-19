import { describe, expect, it } from "vitest";
import { EGG_TAP_GAP_MS, EGG_TAPS, NO_EGG_TAPS, registerEggTap } from "./egg";

describe("registerEggTap", () => {
  it("triggers on the fifth quick tap", () => {
    let state = NO_EGG_TAPS;
    for (let i = 1; i < EGG_TAPS; i += 1) {
      const r = registerEggTap(state, i * 200);
      expect(r.triggered).toBe(false);
      expect(r.state.count).toBe(i);
      state = r.state;
    }
    const fifth = registerEggTap(state, EGG_TAPS * 200);
    expect(fifth.triggered).toBe(true);
    expect(fifth.state).toEqual(NO_EGG_TAPS);
  });

  it("starts over after a pause longer than the gap", () => {
    let state = NO_EGG_TAPS;
    for (let i = 0; i < EGG_TAPS - 1; i += 1) state = registerEggTap(state, i * 100).state;
    const late = registerEggTap(state, (EGG_TAPS - 1) * 100 + EGG_TAP_GAP_MS + 1);
    expect(late.triggered).toBe(false);
    expect(late.state.count).toBe(1);
  });

  it("allows a gap exactly at the limit", () => {
    let state = NO_EGG_TAPS;
    for (let i = 0; i < EGG_TAPS - 1; i += 1) state = registerEggTap(state, i * EGG_TAP_GAP_MS).state;
    const last = registerEggTap(state, EGG_TAPS * EGG_TAP_GAP_MS - EGG_TAP_GAP_MS);
    expect(last.triggered).toBe(true);
  });

  it("can trigger again after the first sequence", () => {
    let state = NO_EGG_TAPS;
    let triggered = false;
    for (let i = 0; i < EGG_TAPS; i += 1) {
      const r = registerEggTap(state, i * 150);
      state = r.state;
      triggered = r.triggered;
    }
    expect(triggered).toBe(true);
    let again = false;
    for (let i = 0; i < EGG_TAPS; i += 1) {
      const r = registerEggTap(state, 10_000 + i * 150);
      state = r.state;
      again = r.triggered;
    }
    expect(again).toBe(true);
  });
});

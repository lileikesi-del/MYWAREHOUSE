import { describe, expect, it } from "vitest";
import { isSealHit } from "./sealHit";

const box = { left: 100, top: 50 };
const spot = { x: 180, y: 260, r: 30 }; // ring centre in the box's own coordinates

describe("isSealHit: only a tap on the wax breaks the seal", () => {
  it("accepts a tap inside the ring", () => {
    expect(isSealHit({ x: 280, y: 310 }, box, spot)).toBe(true);
  });

  it("accepts a near miss inside the generous halo (30px ring × 1.7 = 51px)", () => {
    expect(isSealHit({ x: 280 + 48, y: 310 }, box, spot)).toBe(true);
  });

  it("ignores taps elsewhere on the scene once the ring is measured", () => {
    expect(isSealHit({ x: 120, y: 100 }, box, spot)).toBe(false);
    expect(isSealHit({ x: 280, y: 310 + 52 }, box, spot)).toBe(false);
  });

  it("never drops a tap below the 44px minimum target on small phones", () => {
    const tiny = { ...spot, r: 12 }; // 12 × 1.7 = 20.4 < 44
    expect(isSealHit({ x: 280 + 40, y: 310 }, box, tiny)).toBe(true);
  });

  it("lets the tap through before the scene has drawn (r not measured yet)", () => {
    expect(isSealHit({ x: 0, y: 0 }, box, { x: 0, y: 0, r: 0 })).toBe(true);
  });
});

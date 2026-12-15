import { describe, expect, it } from "vitest";
import {
  advanceField,
  createBackdropField,
  DUST_COUNT,
  dustTwinkle,
  dustX,
  FLAKE_COUNTS,
  flakeX,
  hexToRgba,
  wrap01,
  type BackdropField,
  type SnowLayer,
} from "./backdrop";

describe("hexToRgba", () => {
  it("expands 6-digit and 3-digit hex with the given alpha", () => {
    expect(hexToRgba("#b8954f", 0.3)).toBe("rgba(184, 149, 79, 0.3)");
    expect(hexToRgba("#abc", 0.5)).toBe("rgba(170, 187, 204, 0.5)");
    expect(hexToRgba("5B7561", 0)).toBe("rgba(91, 117, 97, 0)");
  });

  it("falls back to the template gold for anything unreadable", () => {
    expect(hexToRgba("", 0.25)).toBe("rgba(184, 149, 79, 0.25)");
    expect(hexToRgba("not-a-colour", 0.25)).toBe("rgba(184, 149, 79, 0.25)");
  });
});

describe("wrap01", () => {
  it("keeps fractions inside [0, 1) for negatives and large values", () => {
    expect(wrap01(0.25)).toBe(0.25);
    expect(wrap01(-0.25)).toBe(0.75);
    expect(wrap01(2.75)).toBe(0.75);
    expect(wrap01(1)).toBe(0);
  });
});

describe("createBackdropField", () => {
  it("is deterministic: the same seed gives the same snowfall", () => {
    expect(createBackdropField()).toEqual(createBackdropField());
    expect(createBackdropField(1)).not.toEqual(createBackdropField(2));
  });

  it("lays out three depth layers of flakes plus rising gold dust", () => {
    const field = createBackdropField();
    for (const layer of ["far", "mid", "near"] as SnowLayer[]) {
      expect(field.flakes.filter((f) => f.layer === layer)).toHaveLength(FLAKE_COUNTS[layer]);
    }
    expect(field.dust).toHaveLength(DUST_COUNT);
    for (const f of field.flakes) {
      expect(f.x).toBeGreaterThanOrEqual(0);
      expect(f.x).toBeLessThan(1);
      expect(f.y).toBeGreaterThanOrEqual(0);
      expect(f.y).toBeLessThan(1);
      expect(f.fall).toBeGreaterThan(0);
      expect(f.size).toBeGreaterThan(1);
      expect(f.size).toBeLessThanOrEqual(16);
      expect(f.opacity).toBeGreaterThan(0.3);
      expect(f.opacity).toBeLessThanOrEqual(0.95);
    }
    for (const m of field.dust) {
      expect(m.rise).toBeGreaterThan(0);
      expect(m.size).toBeGreaterThan(1);
      expect(m.opacity).toBeGreaterThan(0.3);
    }
  });

  it("makes nearer flakes bigger and faster than far ones, so it reads as depth", () => {
    const avg = (layer: SnowLayer, key: "size" | "fall" | "sway") => {
      const list = createBackdropField().flakes.filter((f) => f.layer === layer);
      return list.reduce((sum, f) => sum + f[key], 0) / list.length;
    };
    expect(avg("near", "size")).toBeGreaterThan(avg("mid", "size"));
    expect(avg("mid", "size")).toBeGreaterThan(avg("far", "size"));
    expect(avg("near", "fall")).toBeGreaterThan(avg("mid", "fall"));
    expect(avg("mid", "fall")).toBeGreaterThan(avg("far", "fall"));
    expect(avg("near", "sway")).toBeGreaterThan(avg("far", "sway"));
  });
});

describe("advanceField", () => {
  it("lets snow fall and wind drift it, wraps at the edges, keeps it in range", () => {
    const field = createBackdropField();
    const flake = field.flakes[0];
    const startY = flake.y;
    const startX = flake.x;
    advanceField(field, 1);
    expect(flake.y).toBe(wrap01(startY + flake.fall));
    expect(flake.x).toBe(wrap01(startX + flake.wind));
    for (let i = 0; i < 600; i += 1) advanceField(field, 0.1);
    for (const f of field.flakes) {
      expect(f.y).toBeGreaterThanOrEqual(0);
      expect(f.y).toBeLessThan(1);
      expect(f.x).toBeGreaterThanOrEqual(0);
      expect(f.x).toBeLessThan(1);
    }
  });

  it("lets dust rise (y wraps downwards) and keeps sway/twinkle bounded", () => {
    const field: BackdropField = createBackdropField();
    const mote = field.dust[0];
    const startY = mote.y;
    advanceField(field, 1);
    expect(mote.y).toBe(wrap01(startY - mote.rise));

    for (let i = 0; i < 80; i += 1) {
      const t = i * 0.25;
      expect(flakeX(field.flakes[10], t)).toBeGreaterThanOrEqual(0);
      expect(flakeX(field.flakes[10], t)).toBeLessThan(1);
      expect(dustX(mote, t)).toBeGreaterThanOrEqual(0);
      expect(dustX(mote, t)).toBeLessThan(1);
      const twinkle = dustTwinkle(mote, t);
      expect(twinkle).toBeGreaterThanOrEqual(0.25);
      expect(twinkle).toBeLessThanOrEqual(1);
    }
  });
});

import { describe, expect, it } from "vitest";
import { backdropMotes, hexToRgba } from "./backdrop";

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

describe("backdropMotes", () => {
  it("is deterministic: the server and client render the same sky", () => {
    expect(backdropMotes()).toEqual(backdropMotes());
    expect(backdropMotes(1)).not.toEqual(backdropMotes(2));
  });

  it("mixes a sparse fall of snow with rising gold dust, all in range", () => {
    const motes = backdropMotes();
    expect(motes.filter((m) => m.kind === "snow")).toHaveLength(18);
    expect(motes.filter((m) => m.kind === "dust")).toHaveLength(14);
    for (const m of motes) {
      expect(m.left).toBeGreaterThanOrEqual(0);
      expect(m.left).toBeLessThan(100);
      expect(m.size).toBeGreaterThan(1);
      expect(m.size).toBeLessThanOrEqual(8);
      expect(m.duration).toBeGreaterThanOrEqual(14);
      expect(m.duration).toBeLessThanOrEqual(34);
      expect(m.delay).toBeLessThanOrEqual(0);
      expect(m.delay).toBeGreaterThanOrEqual(-34);
      expect(Math.abs(m.drift)).toBeLessThanOrEqual(24);
      expect(m.opacity).toBeGreaterThan(0.25);
      expect(m.opacity).toBeLessThanOrEqual(0.86);
    }
  });

  it("keeps the snow slower than the dust on average, so the scene breathes", () => {
    const avg = (kind: "snow" | "dust") => {
      const list = backdropMotes().filter((m) => m.kind === kind);
      return list.reduce((sum, m) => sum + m.duration, 0) / list.length;
    };
    expect(avg("snow")).toBeGreaterThan(avg("dust"));
  });
});

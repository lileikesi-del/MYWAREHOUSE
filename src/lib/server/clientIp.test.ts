import { describe, expect, it } from "vitest";
import { clientIp } from "./clientIp";

const h = (name: string, value: string) => new Headers({ [name]: value });

describe("clientIp: only trusts the hop our proxy added", () => {
  it("prefers X-Real-IP, which Nginx overwrites with the real peer", () => {
    expect(
      clientIp(
        new Headers({
          "x-real-ip": "203.0.113.7",
          "x-forwarded-for": "1.2.3.4, 203.0.113.7",
        }),
      ),
    ).toBe("203.0.113.7");
  });

  it("falls back to the last X-Forwarded-For hop, ignoring client-supplied ones", () => {
    expect(clientIp(h("x-forwarded-for", "1.2.3.4, 5.6.7.8, 203.0.113.7"))).toBe("203.0.113.7");
    expect(clientIp(h("x-forwarded-for", " 203.0.113.7 "))).toBe("203.0.113.7");
  });

  it("never returns a spoofable first hop when the header is malformed", () => {
    expect(clientIp(h("x-forwarded-for", ", , 203.0.113.7, "))).toBe("203.0.113.7");
    expect(clientIp(h("x-forwarded-for", ""))).toBe("local");
  });

  it("falls back to a local bucket with no proxy headers", () => {
    expect(clientIp(new Headers())).toBe("local");
  });
});

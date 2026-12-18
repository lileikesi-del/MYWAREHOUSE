import { describe, expect, it } from "vitest";
import {
  GATE_COOKIE,
  gateConfig,
  gateCookieHeader,
  isAnswerAccepted,
  isSecureRequest,
  issueGateToken,
  normalizeAnswer,
  readCookie,
  verifyGateToken,
} from "./writeGate";

const env = {
  WRITE_GATE_QUESTION: "我的小猫叫什么？",
  WRITE_GATE_ANSWER: "年糕|Nian Gao",
};

describe("write gate config", () => {
  it("stays off until both question and answer are configured", () => {
    expect(gateConfig({}).enabled).toBe(false);
    expect(gateConfig({ WRITE_GATE_QUESTION: "Q" }).enabled).toBe(false);
    expect(gateConfig({ WRITE_GATE_ANSWER: "a" }).enabled).toBe(false);
    expect(gateConfig(env).enabled).toBe(true);
  });

  it("defaults to 30 days and clamps odd values", () => {
    expect(gateConfig(env).days).toBe(30);
    expect(gateConfig({ ...env, WRITE_GATE_DAYS: "7" }).days).toBe(7);
    expect(gateConfig({ ...env, WRITE_GATE_DAYS: "0" }).days).toBe(1);
    expect(gateConfig({ ...env, WRITE_GATE_DAYS: "9999" }).days).toBe(365);
    expect(gateConfig({ ...env, WRITE_GATE_DAYS: "abc" }).days).toBe(30);
  });

  it("splits answer aliases on the pipe", () => {
    expect(gateConfig(env).answers).toEqual(["年糕", "niangao"]);
  });
});

describe("answer matching", () => {
  const config = gateConfig(env);

  it("folds whitespace, width and case", () => {
    expect(normalizeAnswer("  Nian  Gao ")).toBe("niangao");
    expect(normalizeAnswer("１２月２５日")).toBe("12月25日");
  });

  it("accepts any configured alias and rejects others", async () => {
    expect(await isAnswerAccepted("年糕", config)).toBe(true);
    expect(await isAnswerAccepted(" 年年 糕 ", config)).toBe(false);
    expect(await isAnswerAccepted("NIAN GAO", config)).toBe(true);
    expect(await isAnswerAccepted("饺子", config)).toBe(false);
    expect(await isAnswerAccepted("", config)).toBe(false);
  });

  it("accepts everything when the gate is off", async () => {
    expect(await isAnswerAccepted("whatever", gateConfig({}))).toBe(true);
  });
});

describe("gate pass token", () => {
  const config = gateConfig(env);
  const now = 1_800_000_000_000;

  it("round-trips a freshly issued pass", async () => {
    const token = await issueGateToken(config, now);
    expect(await verifyGateToken(token, config, now + 1000)).toBe(true);
  });

  it("expires after the configured number of days", async () => {
    const token = await issueGateToken(config, now);
    expect(await verifyGateToken(token, config, now + 30 * 86_400_000 - 1000)).toBe(true);
    expect(await verifyGateToken(token, config, now + 30 * 86_400_000 + 2000)).toBe(false);
  });

  it("rejects tampered, malformed and missing tokens", async () => {
    const token = await issueGateToken(config, now);
    const [v, exp, sig] = token.split(".");
    expect(await verifyGateToken(`${v}.${Number(exp) + 999999}.${sig}`, config, now)).toBe(false);
    expect(await verifyGateToken(`${v}.${exp}.${sig.slice(0, -1)}0`, config, now)).toBe(false);
    expect(await verifyGateToken("not-a-token", config, now)).toBe(false);
    expect(await verifyGateToken(undefined, config, now)).toBe(false);
  });

  it("invalidates old passes when the answer (and therefore the secret) changes", async () => {
    const token = await issueGateToken(config, now);
    const changed = gateConfig({ ...env, WRITE_GATE_ANSWER: "汤圆" });
    expect(await verifyGateToken(token, changed, now + 1000)).toBe(false);
  });

  it("passes everyone through when the gate is off", async () => {
    expect(await verifyGateToken(null, gateConfig({}), now)).toBe(true);
  });
});

describe("cookie helpers", () => {
  it("reads the pass cookie out of a header", () => {
    expect(readCookie(`a=1; ${GATE_COOKIE}=v1.123.abc; b=2`, GATE_COOKIE)).toBe("v1.123.abc");
    expect(readCookie("a=1", GATE_COOKIE)).toBeUndefined();
    expect(readCookie(null, GATE_COOKIE)).toBeUndefined();
  });

  it("sets HttpOnly, SameSite=Lax and Secure only over https", () => {
    const plain = gateCookieHeader("tok", 30, false);
    expect(plain).toContain(`${GATE_COOKIE}=tok`);
    expect(plain).toContain("HttpOnly");
    expect(plain).toContain("SameSite=Lax");
    expect(plain).toContain(`Max-Age=${30 * 86_400}`);
    expect(plain).not.toContain("Secure");
    expect(gateCookieHeader("tok", 30, true)).toContain("; Secure");
  });

  it("detects https behind a proxy", () => {
    expect(isSecureRequest(new Request("http://internal/x", { headers: { "x-forwarded-proto": "https" } }))).toBe(true);
    expect(isSecureRequest(new Request("http://internal/x"))).toBe(false);
    expect(isSecureRequest(new Request("https://example.com/x"))).toBe(true);
  });
});

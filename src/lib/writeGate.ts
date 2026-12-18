/**
 * Write gate: a question only friends can answer, guarding the writing side
 * (the editor and the send/upload APIs). Receiving a letter never asks for it.
 *
 * Configured from the environment:
 *   WRITE_GATE_QUESTION  the question shown before the editor
 *   WRITE_GATE_ANSWER    accepted answer(s); separate aliases with "|"
 *   WRITE_GATE_DAYS      how long one solved answer stays valid (default 30)
 *   WRITE_GATE_SECRET    optional cookie signing secret; defaults to a value
 *                        derived from the answers, so changing an answer
 *                        also invalidates old passes
 *
 * With the question or the answer unset the gate is off (local dev, tests).
 * Answers are compared after NFKC + case-folding + removing all whitespace.
 */

export const GATE_COOKIE = "cc_write_pass";
export const GATE_REQUIRED_MESSAGE = "写信前请先通过验证";

const TOKEN_VERSION = "v1";
const DEFAULT_DAYS = 30;
const MAX_DAYS = 365;

export interface WriteGateConfig {
  enabled: boolean;
  question: string;
  /** Accepted answers, already normalised. */
  answers: string[];
  secret: string;
  days: number;
}

type Env = Record<string, string | undefined>;

/** Trim, fold width/case and drop whitespace so "12 月 25 日" matches "12月25日". */
export function normalizeAnswer(raw: string): string {
  return raw.normalize("NFKC").toLowerCase().replace(/[\s\u3000]+/g, "");
}

export function gateConfig(env: Env = process.env): WriteGateConfig {
  const question = (env.WRITE_GATE_QUESTION ?? "").trim();
  const answers = (env.WRITE_GATE_ANSWER ?? "")
    .split("|")
    .map(normalizeAnswer)
    .filter(Boolean);
  const daysRaw = Number.parseInt(env.WRITE_GATE_DAYS ?? "", 10);
  const days = Number.isFinite(daysRaw) ? Math.min(MAX_DAYS, Math.max(1, daysRaw)) : DEFAULT_DAYS;
  const secret = (env.WRITE_GATE_SECRET ?? "").trim() || `answer:${answers.join("|")}`;
  return { enabled: question !== "" && answers.length > 0, question, answers, secret, days };
}

const encoder = new TextEncoder();

function subtle(): SubtleCrypto {
  const c = globalThis.crypto;
  if (!c?.subtle) throw new Error("Web Crypto is not available");
  return c.subtle;
}

function toHex(buffer: ArrayBuffer): string {
  return Array.from(new Uint8Array(buffer), (b) => b.toString(16).padStart(2, "0")).join("");
}

async function sha256Hex(text: string): Promise<string> {
  return toHex(await subtle().digest("SHA-256", encoder.encode(text)));
}

async function hmacHex(secret: string, message: string): Promise<string> {
  const key = await subtle().importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return toHex(await subtle().sign("HMAC", key, encoder.encode(message)));
}

/** Compares every character without bailing out early. */
function safeEqual(a: string, b: string): boolean {
  let diff = a.length ^ b.length;
  const len = Math.max(a.length, b.length);
  for (let i = 0; i < len; i += 1) {
    diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  }
  return diff === 0;
}

/** True when the gate is off, or the answer matches any accepted alias. */
export async function isAnswerAccepted(input: string, config: WriteGateConfig): Promise<boolean> {
  if (!config.enabled) return true;
  const given = await sha256Hex(normalizeAnswer(input));
  let matched = false;
  for (const answer of config.answers) {
    // Hash both sides first so the comparison leaks neither length nor content.
    if (safeEqual(given, await sha256Hex(answer))) matched = true;
  }
  return matched;
}

/** Signed pass: `v1.<exp unix seconds>.<hmac hex>`. */
export async function issueGateToken(config: WriteGateConfig, nowMs = Date.now()): Promise<string> {
  const exp = Math.floor(nowMs / 1000) + config.days * 86_400;
  const payload = `${TOKEN_VERSION}.${exp}`;
  return `${payload}.${await hmacHex(config.secret, payload)}`;
}

/** True when the gate is off, or the cookie token is authentic and unexpired. */
export async function verifyGateToken(token: string | null | undefined, config: WriteGateConfig, nowMs = Date.now()): Promise<boolean> {
  if (!config.enabled) return true;
  if (!token) return false;
  const parts = token.split(".");
  if (parts.length !== 3 || parts[0] !== TOKEN_VERSION) return false;
  const exp = Number(parts[1]);
  const nowSec = Math.floor(nowMs / 1000);
  if (!Number.isInteger(exp) || exp <= nowSec) return false;
  if (exp > nowSec + config.days * 86_400 + 60) return false;
  const expected = await hmacHex(config.secret, `${parts[0]}.${parts[1]}`);
  return safeEqual(parts[2], expected);
}

export function readCookie(header: string | null | undefined, name: string): string | undefined {
  if (!header) return undefined;
  for (const part of header.split(";")) {
    const eq = part.indexOf("=");
    if (eq < 0) continue;
    if (part.slice(0, eq).trim() !== name) continue;
    const value = part.slice(eq + 1).trim();
    try {
      return decodeURIComponent(value);
    } catch {
      return value;
    }
  }
  return undefined;
}

export function gateCookieHeader(token: string, days: number, secure: boolean): string {
  const attrs = [`${GATE_COOKIE}=${token}`, "Path=/", "HttpOnly", "SameSite=Lax", `Max-Age=${days * 86_400}`];
  if (secure) attrs.push("Secure");
  return attrs.join("; ");
}

/** Behind Nginx the request URL is plain http, so trust the proxy's header first. */
export function isSecureRequest(request: Request): boolean {
  const forwarded = request.headers.get("x-forwarded-proto");
  if (forwarded) return forwarded.split(",")[0]!.trim() === "https";
  try {
    return new URL(request.url).protocol === "https:";
  } catch {
    return false;
  }
}

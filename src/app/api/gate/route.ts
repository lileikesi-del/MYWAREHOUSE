import { z } from "zod";
import { fail, ok, readJson, toErrorResponse } from "@/lib/server/http";
import {
  GATE_COOKIE,
  gateConfig,
  gateCookieHeader,
  isAnswerAccepted,
  isSecureRequest,
  issueGateToken,
  readCookie,
  verifyGateToken,
} from "@/lib/writeGate";

const bodySchema = z.object({
  answer: z.string().trim().min(1, "先写下你的答案").max(200, "答案太长了"),
});

/** Brute-force throttle for wrong answers: 8 tries per IP per 10 minutes. */
const WINDOW_MS = 10 * 60_000;
const MAX_FAILURES = 8;
const failures = new Map<string, { count: number; resetAt: number }>();

function clientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]!.trim();
    if (first) return first;
  }
  return request.headers.get("x-real-ip")?.trim() || "local";
}

function tooManyFailures(ip: string, now: number): boolean {
  const entry = failures.get(ip);
  if (!entry) return false;
  if (entry.resetAt <= now) {
    failures.delete(ip);
    return false;
  }
  return entry.count >= MAX_FAILURES;
}

function recordFailure(ip: string, now: number): void {
  const entry = failures.get(ip);
  if (!entry || entry.resetAt <= now) failures.set(ip, { count: 1, resetAt: now + WINDOW_MS });
  else entry.count += 1;
  if (failures.size > 5_000) {
    for (const [key, value] of failures) if (value.resetAt <= now) failures.delete(key);
  }
}

/** What the gate page needs: is a question required, and are we already through? */
export async function GET(request: Request): Promise<Response> {
  try {
    const config = gateConfig();
    const token = readCookie(request.headers.get("cookie"), GATE_COOKIE);
    const unlocked = await verifyGateToken(token, config);
    return ok({ required: config.enabled, unlocked, question: config.enabled ? config.question : null });
  } catch (error) {
    return toErrorResponse(error, "GET /api/gate");
  }
}

export async function POST(request: Request): Promise<Response> {
  try {
    const config = gateConfig();
    if (!config.enabled) return ok({ unlocked: true });
    const parsed = bodySchema.safeParse(await readJson(request, 4_096));
    if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "请求参数不合法", 400);
    if (await verifyGateToken(readCookie(request.headers.get("cookie"), GATE_COOKIE), config)) {
      return ok({ unlocked: true });
    }
    const ip = clientIp(request);
    const now = Date.now();
    if (tooManyFailures(ip, now)) return fail("试错次数有点多，过几分钟再来吧", 429);
    if (!(await isAnswerAccepted(parsed.data.answer, config))) {
      recordFailure(ip, now);
      return fail("回答不太对，再想一想～", 401);
    }
    failures.delete(ip);
    const token = await issueGateToken(config, now);
    return Response.json(
      { success: true, data: { unlocked: true } },
      { status: 200, headers: { "set-cookie": gateCookieHeader(token, config.days, isSecureRequest(request)) } },
    );
  } catch (error) {
    return toErrorResponse(error, "POST /api/gate");
  }
}

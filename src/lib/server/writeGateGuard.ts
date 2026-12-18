import { gateConfig, GATE_COOKIE, GATE_REQUIRED_MESSAGE, readCookie, verifyGateToken } from "@/lib/writeGate";
import { HttpError } from "./http";

/**
 * Call at the top of every write-side API (creating a letter, uploading audio).
 * Throws 403 when the write gate is on and this request has no valid pass.
 * Recipient-facing routes (reading a letter, marking it opened, fetching audio)
 * must never call this.
 */
export async function requireWriteGate(request: Request): Promise<void> {
  const config = gateConfig();
  if (!config.enabled) return;
  const token = readCookie(request.headers.get("cookie"), GATE_COOKIE);
  if (!(await verifyGateToken(token, config))) throw new HttpError(GATE_REQUIRED_MESSAGE, 403);
}

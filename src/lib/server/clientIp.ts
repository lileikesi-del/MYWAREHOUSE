/**
 * The client address as seen through the reverse proxy, for throttling.
 *
 * Nginx overwrites X-Real-IP with $remote_addr and appends the real peer to
 * any client-sent X-Forwarded-For, so the left-most X-Forwarded-For entry is
 * attacker-controlled and must never be trusted: prefer X-Real-IP, and take
 * the LAST X-Forwarded-For hop (the one our proxy added) as the fallback.
 */
export function clientIp(headers: Headers): string {
  const real = headers.get("x-real-ip")?.trim();
  if (real) return real;
  const forwarded = headers.get("x-forwarded-for");
  if (forwarded) {
    const hops = forwarded
      .split(",")
      .map((hop) => hop.trim())
      .filter(Boolean);
    const last = hops[hops.length - 1];
    if (last) return last;
  }
  return "local";
}

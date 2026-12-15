/**
 * Where the recipient may tap to break the seal.
 *
 * The open envelope is deliberately a small target: tapping the scene at large
 * used to crack the seal by accident the moment the page arrived. The scene
 * measures the seal's ring on screen every frame (projected from the 3D wax)
 * and hands it to this test.
 */

/** Seal ring on screen, in CSS px relative to the scene element's box. */
export interface SealSpot {
  x: number;
  y: number;
  /** Half-width of the ring; 0 until the scene has drawn a frame. */
  r: number;
}

export interface ClientPoint {
  x: number;
  y: number;
}

/** Room the element has, in client coordinates (a DOMRect is assignable). */
export interface BoxRect {
  left: number;
  top: number;
}

/**
 * True when a tap at `point` lands on the seal. A generous halo around the wax
 * keeps thumbs from missing; before the first frame (`r` still 0) every tap
 * counts so the gesture is never silently swallowed.
 */
export function isSealHit(point: ClientPoint, box: BoxRect, spot: SealSpot, halo = 1.7, minRadiusPx = 44): boolean {
  if (spot.r <= 0) return true;
  const radius = Math.max(spot.r * halo, minRadiusPx);
  return Math.hypot(point.x - box.left - spot.x, point.y - box.top - spot.y) <= radius;
}

// The block: a pillowy superellipsoid. Units are centimetres, centred on the origin.
export const HALF = [2.75, 2.55, 1.85];
const P = 3.7;
export const CELL = 0.25;              // cm per simulation cell
export const CENTER = [40, 36, 26];    // block centre, in cells

/** H: half sizes as currently turned (the block only rests at quarter turns). */
export function field(x, y, z, H = HALF) {
  return (Math.abs(x / H[0]) ** P + Math.abs(y / H[1]) ** P + Math.abs(z / H[2]) ** P) ** (1 / P);
}
export function normalAt(x, y, z) {
  const g = (v, h) => Math.sign(v) * Math.abs(v / h) ** (P - 1) / h;
  const a = g(x, HALF[0]), b = g(y, HALF[1]), c = g(z, HALF[2]), l = Math.hypot(a, b, c) || 1;
  return [a / l, b / l, c / l];
}
/** Approximate signed distance (cm), negative inside. */
export function sdf(x, y, z) {
  const f = field(x, y, z);
  if (f < 0.05) return -HALF[2];
  const s = 1 / f;
  const px = x * s, py = y * s, pz = z * s, n = normalAt(px, py, pz);
  return (x - px) * n[0] + (y - py) * n[1] + (z - pz) * n[2];
}
export function onSurface(d) {
  const s = 1 / field(d[0], d[1], d[2]);
  return [d[0] * s, d[1] * s, d[2] * s];
}
export function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
/** Height of the block's face above its middle plane at (x, y), with the footprint widened by `pad`. 0 outside. */
export function heightAt(x, y, pad = 0, H = HALF) {
  const q = 1 - Math.abs(x / (H[0] + pad)) ** P - Math.abs(y / (H[1] + pad)) ** P;
  return q <= 0 ? 0 : H[2] * q ** (1 / P);
}

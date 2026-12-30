// The solid shapes toys are made in. Units are centimetres, centred on the origin.
export const CELL = 0.25;              // cm per simulation cell
export const CENTER = [40, 36, 26];    // middle of the toy, in cells
const P = 3.7;                         // how square the block is

/** H: half sizes as currently turned (a toy only rests at quarter turns); H.p: how square it is, 2 being round. */
export function field(x, y, z, H = HALF) {
  const p = H.p || P; return (Math.abs(x / H[0]) ** p + Math.abs(y / H[1]) ** p + Math.abs(z / H[2]) ** p) ** (1 / p);
}
/** Height of a toy's face above its middle plane at (x, y), with the footprint widened by `pad`. 0 outside. */
export function heightAt(x, y, pad = 0, H = HALF) {
  const p = H.p || P, q = 1 - Math.abs(x / (H[0] + pad)) ** p - Math.abs(y / (H[1] + pad)) ** p;
  return q <= 0 ? 0 : H[2] * q ** (1 / p);
}
/** f must grow evenly with distance (f(k·p) = k·f(p)) and be 1 on the surface; grad points outwards. */
function solid(half, f, grad) {
  const normalAt = (x, y, z) => { const g = grad(x, y, z), l = Math.hypot(...g) || 1; return g.map(v => v / l); };
  return {
    half, field: f, normalAt,
    /** Approximate signed distance (cm), negative inside. */
    sdf(x, y, z) { const v = f(x, y, z); if (v < 0.05) return -half[2]; const s = 1 / v, px = x * s, py = y * s, pz = z * s, n = normalAt(px, py, pz); return (x - px) * n[0] + (y - py) * n[1] + (z - pz) * n[2]; },
    onSurface(d) { const s = 1 / f(d[0], d[1], d[2]); return [d[0] * s, d[1] * s, d[2] * s]; },
  };
}
/** A pillowy superellipsoid. */
export const HALF = [2.75, 2.55, 1.85];
export const BLOCK = solid(HALF, (x, y, z) => field(x, y, z), (x, y, z) => { const g = (v, h) => Math.sign(v) * Math.abs(v / h) ** (P - 1) / h; return [g(x, HALF[0]), g(y, HALF[1]), g(z, HALF[2])]; });
export const { normalAt, sdf, onSurface } = BLOCK;

/** An egg on its side, blunt end to the right. */
const EH = Object.assign([3.5, 2.45, 2.2], { p: 2 }), BLUNT = 0.085;
const egg = (x, y, z) => { const a = x / EH[0], l = Math.hypot(a, y / EH[1], z / EH[2]), u = l ? a / l : 0; return l / (1 - BLUNT * (5 * u * u * u - 3 * u) / 2); };
export const EGG = solid(EH, egg, (x, y, z) => { const e = 1e-3; return [egg(x + e, y, z) - egg(x - e, y, z), egg(x, y + e, z) - egg(x, y - e, z), egg(x, y, z + e) - egg(x, y, z - e)]; });

/** A rice cake pressed into shape by hand: round and plump, not quite even. */
const MH = Object.assign([2.8, 2.6, 1.95], { p: 2.45 }), dough = (x, y, z) => { const l = Math.hypot(x, y, z); if (!l) return 0; const t = Math.atan2(y, x), out = (x * x + y * y) / (l * l); return field(x, y, z, MH) * (1 - 0.022 * out * (Math.sin(2 * t + 0.6) + 0.6 * Math.sin(3 * t + 2.1) + 0.35 * Math.sin(5 * t))); };
export const MOCHI = solid(MH, dough, (x, y, z) => { const e = 1e-3; return [dough(x + e, y, z) - dough(x - e, y, z), dough(x, y + e, z) - dough(x, y - e, z), dough(x, y, z + e) - dough(x, y, z - e)]; });

export function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

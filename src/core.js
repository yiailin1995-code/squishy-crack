// The filling: one solid lump of clay, described by how far its surface is from the middle in every direction.
// It cannot be hollow, tear, or be drawn out into strands: from the middle to the surface it is always full.
// Fingers push the surface in; the same volume comes up again where nothing is pressing, above all through cracks in the shell.
import { BLOCK, CELL, CENTER, rng } from './shape.js';
import { KINDS } from './kinds.js';

export const ISO = 1.25;
const N = 40;                 // grid squares along each side of the six faces
const STRIDE = 32;            // floats per marker: 0 position (cells) · 28 resting position (cells from the middle)
const INSET = 0.11;           // cm from the outside of the shell to the filling
const CORE = 0.95;            // cm: how near the middle a finger's surface gets. The finger stops there, so the clay under it stays as flat as the finger made it
const MOST = 1.42;            // the furthest a bulge can reach, likewise
const STEEP = 1.15;           // steepest slope the clay holds (rise over run)
const FULL = [0.025, 0.07];   // share of the clay squeezed inside with nowhere to go: from here it resists, and here it stops the finger
const RISE = 0.07;            // cm a point can come up per frame; what finds no room waits inside until the fingers let go
const CLIFF = 1.7, BUMP = 0.035; // never exceeded, pressed or not: steepest slope, and how far (cm) a point stands out from its neighbours
const SPREAD = 12, TAKE = 0.16; // per frame: how far displaced clay travels inside, and how quickly it comes up

export function createCore() {
  // ---------- directions: a cube blown up to a sphere, vertices shared along its edges ----------
  const U = [], grid = new Int32Array(6 * (N + 1) * (N + 1)), seen = new Map(), index = [], quads = [];
  for (let f = 0; f < 6; f++) {
    const ax = f >> 1, sg = f & 1 ? 1 : -1, u = (ax + 1) % 3, v = (ax + 2) % 3, at = (i, j) => (f * (N + 1) + i) * (N + 1) + j;
    for (let i = 0; i <= N; i++) for (let j = 0; j <= N; j++) {
      const d = [0, 0, 0]; d[ax] = sg; d[u] = Math.tan((i / N - 0.5) * Math.PI / 2); d[v] = Math.tan((j / N - 0.5) * Math.PI / 2);
      const l = Math.hypot(...d), key = d.map(c => Math.round(c / l * 1e5)).join();
      if (!seen.has(key)) { seen.set(key, U.length / 3); U.push(d[0] / l, d[1] / l, d[2] / l); }
      grid[at(i, j)] = seen.get(key);
    }
    for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
      const a = grid[at(i, j)], b = grid[at(i + 1, j)], c = grid[at(i + 1, j + 1)], d = grid[at(i, j + 1)]; quads.push([a, b, c, d]);
      if (sg > 0) index.push(a, b, c, a, c, d); else index.push(a, c, b, a, d, c);
    }
  }
  const n = U.length / 3, X = new Float32Array(U), tris = new Uint32Array(index), F = () => new Float32Array(n);
  // neighbours across the squares' sides, and each vertex's share of the sphere
  const links = Array.from({ length: n }, () => new Set()), area = F();
  for (const q of quads) for (let k = 0; k < 4; k++) { links[q[k]].add(q[(k + 1) % 4]); links[q[(k + 1) % 4]].add(q[k]); }
  for (let t = 0; t < index.length; t += 3) { const p = k => U.slice(index[t + k] * 3, index[t + k] * 3 + 3), [a, b, c] = [p(0), p(1), p(2)], e = b.map((v, k) => v - a[k]), g = c.map((v, k) => v - a[k]), s = Math.hypot(e[1] * g[2] - e[2] * g[1], e[2] * g[0] - e[0] * g[2], e[0] * g[1] - e[1] * g[0]) / 6; for (let k = 0; k < 3; k++) area[index[t + k]] += s; }
  const near = new Int32Array(n * 4); links.forEach((s, i) => { const a = [...s]; for (let k = 0; k < 4; k++) near[i * 4 + k] = a[k % a.length]; }); // cube corners have three

  const run = new Float32Array(n * 4); for (let i = 0; i < n; i++) for (let b = 0; b < 4; b++) { const j = near[i * 4 + b]; run[i * 4 + b] = Math.hypot(X[i * 3] - X[j * 3], X[i * 3 + 1] - X[j * 3 + 1], X[i * 3 + 2] - X[j * 3 + 2]); }
  const pairs = []; for (let i = 0; i < n; i++) for (const j of links[i]) if (j > i) pairs.push(i, j); const edge = new Uint16Array(pairs), ne = edge.length / 2; // n is under 10 000
  const gap = F(); for (let i = 0; i < n; i++) { let g = 9; for (let b = 0; b < 4; b++) { const j = near[i * 4 + b]; g = Math.min(g, Math.hypot(X[i * 3] - X[j * 3], X[i * 3 + 1] - X[j * 3 + 1], X[i * 3 + 2] - X[j * 3 + 2])); } gap[i] = g; }

  // ---------- state ----------
  const r = F(), r0 = F(), load = F(), tmp = F(), open = F(), held = new Uint8Array(n), worked = F(), accept = F().fill(1), vel = F(), give = F().fill(9), ask = F(), rough = F(), yolk = F(), soft = F(), tends = F(), home = F(), lumpy = F(), normal = new Float32Array(n * 3), rest = new Float32Array(n * 3);
  const C = new Float32Array(64 * 16); let packed = 0, ncol = 0, moved = true, calm = false, puffed = 0, broken = 0, owner = null, second = null, rim = null;
  const R = rng(9), waves = Array.from({ length: 22 }, (_, i) => { const k = 1.6 + i * 0.27, d = [R() - 0.5, R() - 0.5, R() - 0.5], l = Math.hypot(...d); return [...d.map(v => v / l * k), R() * 7, 1 / Math.sqrt(k)]; });
  let form = null, slack = null, total = 0;
  /** Fill a toy of this shape. flat: half sizes of what it slumps into, if not a ball. */
  function mould(shape, flat) {
    form = shape; slack = flat;
    for (let i = 0; i < n; i++) {
      const s = shape.onSurface([X[i * 3], X[i * 3 + 1], X[i * 3 + 2]]), l = Math.hypot(...s); r0[i] = l - INSET;
      let h = 0; for (const w of waves) h += w[4] * Math.sin(s[0] * w[0] + s[1] * w[1] + s[2] * w[2] + w[3]);
      rough[i] = 0.5 - Math.abs(h) * 0.45; lumpy[i] = 1 + 0.022 * Math.tanh(h * 0.5); for (let a = 0; a < 3; a++) rest[i * 3 + a] = s[a] / CELL; // soft creases between rounded folds
    }
    const ball = r0.reduce((a, v) => a + v, 0) / n; total = 0;
    for (let i = 0; i < n; i++) { tends[i] = flat ? 1 / Math.hypot(X[i * 3] / flat[0], X[i * 3 + 1] / flat[1], X[i * 3 + 2] / flat[2]) - INSET : ball + (r0[i] - ball) * 0.45; total += area[i] * r0[i] ** 3 / 3; } // tends: where kneading takes it, between the toy's own shape and a ball
  }
  mould(BLOCK, null);

  // ---------- markers: bits of clay just under the surface that the shell rides on ----------
  const marks = []; for (let i = 0; i < n; i += 5) for (const f of [0.82, 0.93]) marks.push([i, f]);
  const count = marks.length, P = new Float32Array(count * STRIDE), D = new Float32Array(count * 3);
  const radius = (x, y, z, F = r) => { // surface distance in a direction, between the grid's vertices
    const ax = Math.abs(x), ay = Math.abs(y), az = Math.abs(z), a = ax >= ay && ax >= az ? 0 : ay >= az ? 1 : 2, m = a === 0 ? x : a === 1 ? y : z, w = 1 / (Math.abs(m) || 1e-9);
    const p = (Math.atan((a === 0 ? y : a === 1 ? z : x) * w) * 4 / Math.PI + 1) * N / 2, q = (Math.atan((a === 0 ? z : a === 1 ? x : y) * w) * 4 / Math.PI + 1) * N / 2;
    const i = Math.min(N - 1, Math.max(0, p | 0)), j = Math.min(N - 1, Math.max(0, q | 0)), g = ((a * 2 + (m > 0 ? 1 : 0)) * (N + 1) + i) * (N + 1) + j, s = p - i, t = q - j;
    return (F[grid[g]] * (1 - t) + F[grid[g + 1]] * t) * (1 - s) + (F[grid[g + N + 1]] * (1 - t) + F[grid[g + N + 2]] * t) * s;
  };
  const place = () => { for (let k = 0; k < count; k++) { const x = D[k * 3], y = D[k * 3 + 1], z = D[k * 3 + 2], l = radius(x, y, z) * marks[k][1] / CELL; P[k * STRIDE] = CENTER[0] + x * l; P[k * STRIDE + 1] = CENTER[1] + y * l; P[k * STRIDE + 2] = CENTER[2] + z * l; } };
  let K = KINDS.classic; // K.puff: foam clay swells a little once the shell no longer holds it in · K.round: passes a frame that round off ridges
  function reset(kind = KINDS.classic) {
    K = kind; if (K.shape !== form || K.flat !== slack) mould(K.shape, K.flat); yolk.fill(0); soft.set(tends); home.set(r0); self.heal = self.gather = 0; self.floor = null; vel.fill(0); r.set(r0); load.fill(0); held.fill(0); worked.fill(0); accept.fill(1); give.fill(9); ask.fill(0); ncol = 0; packed = 0; calm = false; puffed = 0; broken = 0;
    marks.forEach(([i], k) => { for (let a = 0; a < 3; a++) D[k * 3 + a] = X[i * 3 + a]; }); P.fill(0); place();
    for (let k = 0; k < count; k++) for (let a = 0; a < 3; a++) P[k * STRIDE + 28 + a] = P[k * STRIDE + a] - CENTER[a];
  }

  // ---------- pressing ----------
  function press() {
    held.fill(0); ask.fill(0); const yields = Math.min(1, Math.max(0, (FULL[1] - packed) / (FULL[1] - FULL[0])));
    for (let c = 0; c < ncol; c++) {
      const o = c * 16, q = k => (C[o + k] - CENTER[k % 4]) * CELL;
      let ax = q(0), ay = q(1), az = q(2); const ra = C[o + 3] * CELL, ex = q(4) - ax, ey = q(5) - ay, ez = q(6) - az, dr = C[o + 7] * CELL - ra, il = 1 / Math.max(1e-6, ex * ex + ey * ey + ez * ez);
      const s0 = Math.min(1, Math.max(0, -(ax * ex + ay * ey + az * ez) * il)); if (Math.hypot(ax + ex * s0, ay + ey * s0, az + ez * s0) > 5.2 + Math.max(ra, ra + dr)) continue; // nowhere near
      { const x = ax + ex * s0, y = ay + ey * s0, z = az + ez * s0, d = Math.hypot(x, y, z), out = CORE + ra + dr * s0 - d; if (d < 0.02) continue; if (out > 0) { ax += x / d * out; ay += y / d * out; az += z / d * out; } }
      for (let i = 0; i < n; i++) {
        const x = X[i * 3], y = X[i * 3 + 1], z = X[i * 3 + 2], was = r[i]; let t = was;
        for (let it = 0; it < 6; it++) { // walk down the ray until clear of the finger
          const px = x * t - ax, py = y * t - ay, pz = z * t - az, s = Math.min(1, Math.max(0, (px * ex + py * ey + pz * ez) * il)), nx = px - ex * s, ny = py - ey * s, nz = pz - ez * s, d = Math.sqrt(nx * nx + ny * ny + nz * nz), in_ = ra + dr * s - d;
          if (in_ < (it ? 0.004 : -0.05)) break; held[i] = 1; if (in_ <= 0) break;
          if (x * nx + y * ny + z * nz > 0.15 * d) break; // the finger is nearer the middle than this bit of clay: it is buried, leave its cover on
          t -= in_; if (t <= CORE * 0.9) { t = CORE * 0.9; break; }
        }
        if (t < was) { const low = Math.min(was, r0[i] - give[i]); if (t < low) { ask[i] = Math.max(ask[i], low - t); t = low; } t = was - (was - t) * yields; } // unbroken shell holds the finger off the clay beneath it
        if (t < was) { if (was - t > 5e-4) moved = true; load[i] += area[i] * (was ** 3 - t ** 3) / 3; worked[i] = Math.min(1, worked[i] + (was - t) * (K.flour ? 0.75 : 0.9)); r[i] = t; }
      }
    }
    if (K.flour && moved) for (let it = 0; it < 3; it++) { for (let i = 0; i < n; i++) { const k = i * 4; tmp[i] = (worked[near[k]] + worked[near[k + 1]] + worked[near[k + 2]] + worked[near[k + 3]]) / 4; } for (let i = 0; i < n; i++) worked[i] += (tmp[i] - worked[i]) * 0.6; } // flour smears: no hard edge round a fingerprint
    // lying on a table: what is squeezed down has to go out at the sides
    if (self.floor) { const { n: N, d } = self.floor; for (let i = 0; i < n; i++) {
      const f = -(X[i * 3] * N[0] + X[i * 3 + 1] * N[1] + X[i * 3 + 2] * N[2]); if (f < 0.05 || r[i] * f < d) continue; const was = r[i], t = d / f; // 2: held, but not by a finger
      held[i] ||= 2; if (was - t > 5e-4) moved = true; load[i] += area[i] * (was ** 3 - t ** 3) / 3; r[i] = t;
    } }
  }
  /** Displaced clay moves about inside and comes up wherever nothing holds it down. */
  function flow() {
    let sum = 0; for (let i = 0; i < n; i++) sum += load[i];
    if (sum > 1e-5) {
      for (let it = 0; it < SPREAD; it++) { for (let i = 0; i < n; i++) tmp[i] = load[i] * 0.2; for (let i = 0; i < n; i++) { const a = tmp[i], k = i * 4; load[i] -= a * 4; load[near[k]] += a; load[near[k + 1]] += a; load[near[k + 2]] += a; load[near[k + 3]] += a; } }
      // markers drift away from where the clay is being squeezed, so plates of shell part
      for (let k = 0; k < count; k++) {
        const i = nearest(D[k * 3], D[k * 3 + 1], D[k * 3 + 2]); let gx = 0, gy = 0, gz = 0;
        for (let b = 0; b < 4; b++) { const j = near[i * 4 + b], d = load[j] / area[j] - load[i] / area[i]; gx += d * (X[j * 3] - X[i * 3]); gy += d * (X[j * 3 + 1] - X[i * 3 + 1]); gz += d * (X[j * 3 + 2] - X[i * 3 + 2]); }
        const g = Math.hypot(gx, gy, gz), s = g > 1e-6 ? Math.min(0.012, g * 0.35) / g : 0, x = D[k * 3] - gx * s, y = D[k * 3 + 1] - gy * s, z = D[k * 3 + 2] - gz * s, l = 1 / Math.hypot(x, y, z); D[k * 3] = x * l; D[k * 3 + 1] = y * l; D[k * 3 + 2] = z * l;
      }
      // a gap between fingers takes little, the open side takes most
      for (let i = 0; i < n; i++) open[i] = held[i] ? 0 : 1;
      for (let it = 0; it < 4; it++) { for (let i = 0; i < n; i++) { const k = i * 4; tmp[i] = (open[near[k]] + open[near[k + 1]] + open[near[k + 2]] + open[near[k + 3]]) / 4; } for (let i = 0; i < n; i++) open[i] = Math.min(open[i], tmp[i]); }
      let stay = 0, room = 0;
      for (let i = 0; i < n; i++) {
        const w = open[i] * accept[i] * Math.min(1, Math.max(0, (r0[i] * MOST - r[i]) / 0.6)), give = Math.min(load[i] * Math.min(0.9, TAKE * w), RISE * area[i] * r[i] * r[i]); tmp[i] = w * area[i] * r[i] * r[i]; room += tmp[i];
        load[i] -= give; stay += load[i]; if (give > 0) { const up = give / (area[i] * r[i] * r[i]); r[i] += up; if (K.yolk) yolk[i] = Math.min(1, yolk[i] + up * K.yolk); }
      }
      // pressure reaches the whole lump: part of what is left comes up everywhere at once
      if (room > 0 && stay > 0) { const up = Math.min(stay * 0.12 / room, RISE / 2), keep = 1 - up * room / stay; for (let i = 0; i < n; i++) { load[i] *= keep; if (tmp[i] > 0) r[i] += up * tmp[i] / (area[i] * r[i] * r[i]); } }
    }
    // being worked, clay rounds itself: ridges go down and hollows fill, volume for volume. Left alone it keeps its shape.
    const busy = Math.min(1, sum / total * 60);
    if (busy > 0.02) for (let it = 0; it < K.round; it++) {
      for (let i = 0; i < n; i++) tmp[i] = r[i] - soft[i];
      const k = 0.2 * busy; for (let e = 0; e < ne; e++) { const i = edge[e * 2], j = edge[e * 2 + 1], v = (tmp[i] - tmp[j]) * k, p = area[i], q = area[j]; if (p < q) { r[i] -= v; r[j] += v * p / q; } else { r[i] -= v * q / p; r[j] += v; } }
    }
    if (K.sag && busy > 0.02) { const k = K.sag / 60 * busy; for (let i = 0; i < n; i++) if (!held[i]) r[i] += (soft[i] - r[i]) * k; } // pressed, it spreads; settle() keeps the volume
    // too steep: the edge slumps, whoever is pressing; stops by itself once the slope holds
    for (let it = 0; it < 3; it++) for (let i = 0; i < n; i++) for (let k = i * 4, end = k + 4; k < end; k++) {
      const j = near[k], a = r[i], b = r[j], rise = a - b; if (rise <= 0) continue;
      const over = rise - STEEP * run[k] * (a + b) / 2; if (over <= 0 || (held[j] && rise < 0.5)) continue; // a finger is in the way
      if (over > 1e-3) moved = true; const v = over * 0.22; r[i] = a - v; r[j] = b + v * area[i] * a * a / (area[j] * b * b);
    }
  }
  /** Whatever the fingers do, no spikes, teeth or cliffs: what stands out goes back inside. */
  function tame() {
    for (let it = 0; it < 6; it++) {
      let cut = 0;
      for (let q = 0; q < n; q++) {
        const i = it & 1 ? n - 1 - q : q, k = i * 4, a = r[near[k]], b = r[near[k + 1]], c = r[near[k + 2]], d = r[near[k + 3]], m = (a + b + c + d) / 4, lo = Math.min(a, b, c, d), was = r[i];
        const top = Math.min(m + BUMP, lo + CLIFF * gap[i] * (lo + was) / 2), t = was > top ? top : was < m - BUMP * 2 ? m - BUMP * 2 : was;
        if (t !== was) { r[i] = t; load[i] += area[i] * (was ** 3 - t ** 3) / 3; cut++; if (Math.abs(was - t) > 1e-3) moved = true; }
      }
      if (!cut) break;
    }
  }
  /** Nothing is ever lost: whatever the passes above rounded away goes back inside and comes up like any other clay. */
  function settle() {
    let have = 0, inside = 0; for (let i = 0; i < n; i++) { have += area[i] * r[i] ** 3 / 3; inside += load[i]; }
    const lack = total * (1 + puffed) - have - inside; if (Math.abs(inside + lack) < 1e-5 && Math.abs(lack) < 1e-5) return;
    if (inside + lack >= 0) { const k = inside > 1e-6 ? (inside + lack) / inside : 0; if (k) for (let i = 0; i < n; i++) load[i] = Math.max(0, load[i] * k); else for (let i = 0; i < n; i++) load[i] = (inside + lack) * area[i] / 12.5; }
    else { load.fill(0); const k = Math.cbrt(total * (1 + puffed) / have); for (let i = 0; i < n; i++) r[i] *= k; } // a touch too big: shrink evenly
  }
  /** Fillings that do not keep a dent: jelly springs back and shakes, dough creeps back. Volume is put right in settle(). */
  function spring(dt) {
    const rate = Math.max(K.back, self.heal); if (!K.wobble && !rate) return;
    let busy = false; for (let i = 0; i < n && !busy; i++) busy = held[i] === 1; const ease = busy ? 0.12 : 1; let far = 0;
    if (K.wobble) { const h = dt / 4, w2 = K.wobble ** 2 * ease; for (let i = 0; i < n; i++) { if (held[i]) { vel[i] = 0; continue; } const was = r[i]; for (let s = 0; s < 4; s++) { vel[i] += ((home[i] - r[i]) * w2 - vel[i] * 5) * h; r[i] += vel[i] * h; } r[i] = Math.max(CORE * 0.9, Math.min(r0[i] * MOST, r[i])); far = Math.max(far, Math.abs(r[i] - was)); } }
    else { const k = 1 - Math.exp(-dt * rate * ease); for (let i = 0; i < n; i++) if (!held[i]) { const d = (home[i] - r[i]) * k; r[i] += d; far = Math.max(far, Math.abs(d)); } }
    if (far > 3e-4) moved = true;
  }
  /** Squeezed together between two fingers it becomes a ball, dents and all, and that is the shape it keeps from then on. */
  function ball(dt) {
    if (self.heal) { const k = 1 - Math.exp(-dt * self.heal * 0.5); for (let i = 0; i < n; i++) { home[i] += (r0[i] - home[i]) * k; soft[i] += (tends[i] - soft[i]) * k; } } // calm mode: slowly its own shape again
    if (self.gather < 0.05) return; const k = 1 - Math.exp(-dt * self.gather), b = Math.cbrt(total * (1 + puffed) * 0.75 / Math.PI); let far = 0;
    for (let i = 0; i < n; i++) { const t = b * lumpy[i]; home[i] += (t - home[i]) * k; soft[i] += (t - soft[i]) * k; if (!held[i]) { const d = (t - r[i]) * k; r[i] += d; far = Math.max(far, Math.abs(d)); } }
    if (far > 3e-4) moved = true;
  }
  const nearest = (x, y, z) => { const ax = Math.abs(x), ay = Math.abs(y), az = Math.abs(z), a = ax >= ay && ax >= az ? 0 : ay >= az ? 1 : 2, m = a === 0 ? x : a === 1 ? y : z, w = 1 / Math.abs(m), q = v => Math.min(N, Math.max(0, Math.round((Math.atan(v * w) * 4 / Math.PI + 1) * N / 2))); return grid[((a * 2 + (m > 0 ? 1 : 0)) * (N + 1) + q(a === 0 ? y : a === 1 ? z : x)) * (N + 1) + q(a === 0 ? z : a === 1 ? x : y)]; };

  const self = {
    heal: 0, // 1/s: in the calm mode every filling slowly takes its shape again
    gather: 0, // 1/s: how fast it is being squeezed into a ball
    floor: null, // { n: which way is up, d: cm from the middle down to the table }, in the toy's own frame
    P, C, STRIDE, count, reset, get total() { return total; },
    /** How much of what lies at the surface in direction p is yolk, 0…1; and the same for every vertex of the mesh. */
    yolkAt: p => radius(p[0], p[1], p[2], yolk), get yolk() { return K.yolk ? yolk : K.flour ? worked : null; }, // or, for a floured toy, where the flour has been rubbed off
    w: {
      setColliders(c) { ncol = Math.min(64, c); },
      /** Around 2.5 deep inside, 1.25 at the surface, 0 a little way out. Cell coordinates. */
      density(x, y, z) { x = (x - CENTER[0]) * CELL; y = (y - CENTER[1]) * CELL; z = (z - CENTER[2]) * CELL; const l = Math.sqrt(x * x + y * y + z * z); return l < 1 ? 2.5 : Math.min(2.5, Math.max(0, ISO + (radius(x, y, z) - l) * 4)); },
    },
    volume() { let s = 0; for (let i = 0; i < n; i++) s += area[i] * r[i] ** 3 / 3 + load[i]; return s; },
    radii: r, original: r0, get packed() { return packed; },
    /** Distance from the middle to the surface in direction p, and the way the surface faces there. */
    surface(p) {
      const l = Math.hypot(...p) || 1, d = p.map(v => v / l), a = Math.abs(d[0]) < 0.6 ? [1, 0, 0] : [0, 1, 0], cr = (u, v) => [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
      const unit = v => { const m = Math.hypot(...v) || 1; return v.map(c => c / m); }, s = unit(cr(d, a)), t = cr(d, s), at = (x, y) => { const q = unit(d.map((v, k) => v + s[k] * x + t[k] * y)), k = radius(...q); return q.map(v => v * k); }, e = 0.13;
      const A = at(e, 0), B = at(-e, 0), E = at(0, e), G = at(0, -e), n = unit(cr(A.map((v, k) => v - B[k]), E.map((v, k) => v - G[k]))), f = n[0] * d[0] + n[1] * d[1] + n[2] * d[2] < 0 ? -1 : 1;
      return { r: radius(...d), n: n.map(v => v * f) };
    },
    /** How far (cm) fingers would push each shard in if it were not holding, worst point of each. */
    pressure(count) { const p = new Float32Array(count); if (owner) for (let i = 0; i < n; i++) if (ask[i] > p[owner[i]]) p[owner[i]] = ask[i]; return p; },
    /** The shell tells the filling what still covers it. shards: [{ c, whole, free }], cracks: broken bonds [{ a, b }] */
    cover(shards, edges) {
      if (!owner || owner.of !== shards) {
        owner = new Int32Array(n); owner.of = shards; second = new Int32Array(n); rim = F();
        for (let i = 0; i < n; i++) { let a = 1e9, b = 1e9; for (let k = 0; k < shards.length; k++) { const c = shards[k].c, d = Math.hypot(rest[i * 3] * CELL - c[0], rest[i * 3 + 1] * CELL - c[1], rest[i * 3 + 2] * CELL - c[2]); if (d < a) { b = a; second[i] = owner[i]; a = d; owner[i] = k; } else if (d < b) { b = d; second[i] = k; } } rim[i] = (b - a) / 2; }
      }
      const cut = new Set(); let gone = 0; for (const e of edges) if (e.broken) { cut.add(e.a * 1000 + e.b); cut.add(e.b * 1000 + e.a); gone++; } broken = gone / edges.length;
      for (let i = 0; i < n; i++) { const s = shards[owner[i]], open = cut.has(owner[i] * 1000 + second[i]); accept[i] = s.free ? 1.5 : open ? 0.35 + 2.2 * Math.max(0, 1 - rim[i] / 0.22) : 0.3 - 0.2 * s.whole; give[i] = s.free || s.whole < 0.1 ? 9 : 0.08 + 1.6 * Math.max(0, 1 - s.whole) ** 1.6; }
    },
    /** Returns false when nothing moved, so that clay left alone costs next to nothing.
        times: how many 1/60 s steps of flowing to take, when pictures are drawn less often */
    step(dt, times = 1) {
      const swell = Math.min(K.puff * Math.min(1, broken * 2), puffed + dt * 0.12) - puffed;
      if (swell > 0) { puffed += swell; let s = 0; for (let i = 0; i < n; i++) s += accept[i] * area[i]; for (let i = 0; i < n; i++) load[i] += swell * total * accept[i] * area[i] / s; }
      moved = swell > 0; press(); spring(dt); ball(dt); if (calm && !moved) return false;
      for (let k = 0; k < times; k++) { flow(); tame(); } settle(); place();
      let inside = 0; for (let i = 0; i < n; i++) inside += load[i]; packed = inside / total; calm = !moved && inside < total * 2e-4; return true;
    },
    mesh(first = true) {
      const verts = new Float32Array(n * 10), pos = new Float32Array(n * 3), k1 = 1 / CELL;
      for (let i = 0; i < n; i++) { const l = r[i] + /* creases fade where the clay is pressed thin */ worked[i] * rough[i] * 0.1 * K.crease * Math.min(1, r[i] / r0[i]) ** 3; pos[i * 3] = X[i * 3] * l; pos[i * 3 + 1] = X[i * 3 + 1] * l; pos[i * 3 + 2] = X[i * 3 + 2] * l; }
      normal.fill(0);
      for (let t = 0; t < tris.length; t += 3) {
        const a = tris[t] * 3, b = tris[t + 1] * 3, c = tris[t + 2] * 3, ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2], vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2], x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
        normal[a] += x; normal[a + 1] += y; normal[a + 2] += z; normal[b] += x; normal[b + 1] += y; normal[b + 2] += z; normal[c] += x; normal[c + 1] += y; normal[c + 2] += z;
      }
      for (let i = 0; i < n; i++) {
        const k = i * 3, o = i * 10, l = 1 / (Math.hypot(normal[k], normal[k + 1], normal[k + 2]) || 1), nx = normal[k] * l, ny = normal[k + 1] * l, nz = normal[k + 2] * l;
        let dark = 0; for (const [h, w] of [[0.35, 0.3], [0.8, 0.45]]) { const x = pos[k] + nx * h, y = pos[k + 1] + ny * h, z = pos[k + 2] + nz * h, over = radius(x, y, z) - Math.hypot(x, y, z) + h * 0.6; if (over > 0) dark += w * Math.min(1, over / h); }
        verts[o] = pos[k] * k1 + CENTER[0]; verts[o + 1] = pos[k + 1] * k1 + CENTER[1]; verts[o + 2] = pos[k + 2] * k1 + CENTER[2];
        verts[o + 3] = nx; verts[o + 4] = ny; verts[o + 5] = nz; verts[o + 6] = rest[k]; verts[o + 7] = rest[k + 1]; verts[o + 8] = rest[k + 2]; verts[o + 9] = 1 - dark;
      }
      return first ? { verts, index: tris.slice() } : { verts };
    },
  };
  reset(); return self;
}

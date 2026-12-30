// Brittle shell: a thin skin pre-cut into Voronoi shards. Connected shards move as one rigid plate;
// bonds snap when a finger breaks through or when the filling underneath bends too far.
import { KINDS } from './kinds.js';
import { CELL, CENTER, rng } from './shape.js';

export const SHARDS = 78;
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const len = a => Math.hypot(a[0], a[1], a[2]);
export const rot = (q, v) => {
  const [x, y, z, w] = q, tx = 2 * (y * v[2] - z * v[1]), ty = 2 * (z * v[0] - x * v[2]), tz = 2 * (x * v[1] - y * v[0]);
  return [v[0] + w * tx + y * tz - z * ty, v[1] + w * ty + z * tx - x * tz, v[2] + w * tz + x * ty - y * tx];
};
const qmul = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
const qnorm = q => { const l = Math.hypot(...q) || 1; return q.map(v => v / l); };

/** Cut the surface into shards. Pure geometry: shared by the worker (physics) and the page (rendering). */
export function buildShell(seed = 1, withMesh = true, { thick: THICK, shape: { half: HALF, normalAt, onSurface } } = KINDS.classic) {
  const R = rng(seed);
  // seeds: best-candidate sampling, with uneven spacing so shard sizes vary
  const seeds = [];
  while (seeds.length < SHARDS) {
    let best, bd = -1;
    for (let c = 0; c < 7; c++) {
      let d; do { d = [R() * 2 - 1, R() * 2 - 1, R() * 2 - 1]; } while (len(d) > 1 || len(d) < 0.1);
      const p = onSurface([d[0] * HALF[0], d[1] * HALF[1], d[2] * HALF[2]]);
      let m = 1e9; for (const s of seeds) m = Math.min(m, len(sub(p, s)));
      if (m > bd) { bd = m; best = p; }
    }
    seeds.push(best);
  }
  const near = seeds.map((s, i) => seeds.map((t, j) => [len(sub(s, t)), j]).filter(e => e[1] !== i).sort((a, b) => a[0] - b[0]).slice(0, 22).map(e => e[1]));

  // base surface: projected cube
  const N = 20, tris = [];
  for (let f = 0; f < 6; f++) {
    const ax = f >> 1, sg = f & 1 ? 1 : -1, u = (ax + 1) % 3, v = (ax + 2) % 3;
    const at = (i, j) => { const d = [0, 0, 0]; d[ax] = sg * HALF[ax]; d[u] = Math.tan((i / N - 0.5) * Math.PI / 2) * HALF[u]; d[v] = Math.tan((j / N - 0.5) * Math.PI / 2) * HALF[v]; return onSurface(d); };
    for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
      const a = at(i, j), b = at(i + 1, j), c = at(i + 1, j + 1), d = at(i, j + 1);
      if (sg > 0) tris.push([a, b, c], [a, c, d]); else tris.push([a, c, b], [a, d, c]);
    }
  }
  // brittle skin does not break along ruler lines: bend every cut sideways, the same way on both sides of it
  const ph = [R() * 6, R() * 6, R() * 6], rag = p => { const w = [0, 1, 2].map(k => { const a = p[(k + 1) % 3], b = p[(k + 2) % 3]; return 0.075 * Math.sin(a * 4.3 + b * 2.9 + ph[k]) + 0.018 * Math.sin(a * 9.7 - b * 8.1 + ph[k] * 2); }); return onSurface([p[0] + w[0], p[1] + w[1], p[2] + w[2]]); };
  const pos = [], nrm = [], shard = [], side = [], rim = [], bonds = new Map();
  const put = (p, n, s, k) => {
    pos.push(p[0], p[1], p[2]); nrm.push(n[0], n[1], n[2]); shard.push(s); side.push(k); if (k) { rim.push(0); return; }
    let m = 9; const S = seeds[s]; for (const o of near[s].slice(0, 9)) { const O = seeds[o], g = sub(O, S); m = Math.min(m, dot(g, [(O[0] + S[0]) / 2 - p[0], (O[1] + S[1]) / 2 - p[1], (O[2] + S[2]) / 2 - p[2]]) / len(g)); } rim.push(Math.max(0, m)); // cm to the nearest crack
  };
  const inner = p => { const n = normalAt(...p); return [p[0] - n[0] * THICK, p[1] - n[1] * THICK, p[2] - n[2] * THICK]; };
  for (let s = 0; s < SHARDS; s++) {
    const S = seeds[s];
    for (const t of tris) {
      if (len(sub(t[0], S)) > 3) continue;
      let poly = t.map((p, i) => ({ p, e: -1 })); // e = neighbour across the edge leaving this vertex
      for (const o of near[s]) {
        const O = seeds[o], n = sub(O, S), m = dot(n, [(O[0] + S[0]) / 2, (O[1] + S[1]) / 2, (O[2] + S[2]) / 2]);
        const out = [];
        for (let i = 0; i < poly.length; i++) {
          const a = poly[i], b = poly[(i + 1) % poly.length], da = dot(a.p, n) - m, db = dot(b.p, n) - m;
          const cut = () => { const k = da / (da - db); return [0, 1, 2].map(c => a.p[c] + (b.p[c] - a.p[c]) * k); };
          if (da <= 0) { out.push(a); if (db > 0) out.push({ p: cut(), e: o }); }
          else if (db <= 0) out.push({ p: cut(), e: a.e });
        }
        poly = out; if (poly.length < 3) break;
      }
      if (poly.length < 3) continue;
      for (let i = 0; i < poly.length; i++) {
        const a = poly[i], b = poly[(i + 1) % poly.length];
        if (a.e < 0) continue;
        const L = len(sub(a.p, b.p)); if (L < 1e-6) continue;
        if (a.e > s) {
          const key = s * 1000 + a.e, e = bonds.get(key) || { a: s, b: a.e, len: 0, mid: [0, 0, 0] };
          e.len += L; for (let c = 0; c < 3; c++) e.mid[c] += (a.p[c] + b.p[c]) / 2 * L; bonds.set(key, e);
        }
        if (withMesh) { // broken rim
          const pa = rag(a.p), pb = rag(b.p), A = inner(pa), B = inner(pb), n = sub(seeds[a.e], S).map(v => v / len(sub(seeds[a.e], S)));
          put(pa, n, s, 1); put(A, n, s, 1); put(B, n, s, 1); put(pa, n, s, 1); put(B, n, s, 1); put(pb, n, s, 1);
        }
      }
      if (withMesh) for (let i = 1; i + 1 < poly.length; i++) {
        const q = [poly[0].p, poly[i].p, poly[i + 1].p].map(rag);
        for (const p of q) put(p, normalAt(...p), s, 0);
        for (const p of [q[0], q[2], q[1]]) put(inner(p), normalAt(...p).map(v => -v), s, 2);
      }
    }
  }
  const edges = [...bonds.values()].filter(e => e.len > 0.04).map(e => ({ ...e, mid: e.mid.map(v => v / e.len) }));
  return { seeds, edges, pos: new Float32Array(pos), nrm: new Float32Array(nrm), shard: new Float32Array(shard), side: new Float32Array(side), rim: new Float32Array(rim) };
}

// Breaking in stages: a push opens a small patch; from there cracks creep outwards, and only as fast as the fingers work.
const PATCH = 0.6;               // cm round the fingertip where everything cracks
const SEAMS = [3.3, 2.5, 1.7];   // cm the long cracks run from there; they cut the shell into a few large pieces
const RUN = 9;                   // cm/s a crack runs
const HAIR = [0.5, 0.8];         // share of the push it can take at which hairlines appear, then spread
const LIP = 0.3;                 // cm the broken rim of a large piece stands up
const SLIT = 0.05;               // cm each side of a crack draws back
const CREEP = [3, 18];           // bonds a second that give while pressing still, and while kneading hard
const BEAR = 0.55;               // cm a finger leans past an unbroken piece before its bonds start to go
export const AWAY = 400;         // cm
const NEAR = 2.3;                // cm from a pressing fingertip that cracks creep easily; further off takes much more bending

export class Shell {
  constructor(core, seed, kind = KINDS.classic) {
    this.core = core; this.k = kind; this.R = rng(seed * 77 + 5);
    const g = buildShell(seed, false, kind);
    // shards belong to larger plates; bonds inside a plate are much tougher, so big pieces survive
    const hubs = g.seeds.filter(() => this.R() < kind.plates), plateOf = c => { let b = 0, m = 1e9; hubs.forEach((h, i) => { const d = len(sub(h, c)); if (d < m) { m = d; b = i; } }); return b; };
    const pl = g.seeds.map(plateOf);
    this.edges = g.edges.map(e => { const same = pl[e.a] === pl[e.b]; return { ...e, same, broken: false, tough: same ? 0.75 + this.R() * 0.8 : 0.26 + this.R() * 0.3 }; });
    this.s = g.seeds.map(c => ({ c, n: kind.shape.normalAt(...c), links: [], patch: [], comp: 0, q: [0, 0, 0, 1], p: [...c], fq: [0, 0, 0, 1], whole: 1, free: null, buried: 0, wet: 0 }));
    this.edges.forEach(e => { this.s[e.a].links.push(e); this.s[e.b].links.push(e); });
    const { P, STRIDE, count } = core;
    for (const s of this.s) {
      const t = s.c.map((v, i) => (v - s.n[i] * 0.3) / CELL), d = [];
      for (let i = 0; i < count; i++) { const o = i * STRIDE + 28, r = (P[o] - t[0]) ** 2 + (P[o + 1] - t[1]) ** 2 + (P[o + 2] - t[2]) ** 2; if (r < 16) d.push([r, i]); }
      d.sort((a, b) => a[0] - b[0]); s.patch = d.slice(0, 16).map(e => e[1]);
      const m = [0, 0, 0]; for (const i of s.patch) for (let k = 0; k < 3; k++) m[k] += P[i * STRIDE + 28 + k] / s.patch.length;
      s.rest = m;
    }
    this.turn = [0, 0, 0, 1]; // block frame → world
    this.pending = []; this.pops = []; this.events = []; this.brokenCount = 0; this.time = 0; this.ration = 0;
    this.out = new Float32Array(SHARDS * 12); // position, light · turn · how much yolk has run over it
    if (kind.bare) { // nothing to break: every piece is put away out of sight, behind the viewer
      for (const e of this.edges) e.broken = true; this.brokenCount = this.edges.length;
      for (const s of this.s) { s.p = [0, 0, AWAY]; s.free = { p: [0, 0, AWAY], q: [0, 0, 0, 1], v: [0, 0, 0], w: [0, 0, 0], rest: true }; }
    }
    this.components(); this.stiffen(); this.write();
  }
  get cracked() { return this.brokenCount > 0; }

  components() {
    for (const s of this.s) s.comp = -1;
    this.comps = [];
    for (let i = 0; i < SHARDS; i++) {
      if (this.s[i].comp >= 0) continue;
      const id = this.comps.length, m = [i]; this.s[i].comp = id;
      for (let h = 0; h < m.length; h++) for (const e of this.s[m[h]].links) {
        if (e.broken) continue; const o = e.a === m[h] ? e.b : e.a;
        if (this.s[o].comp < 0) { this.s[o].comp = id; m.push(o); }
      }
      this.comps.push({ m, q: [...this.s[i].q] });
    }
    for (const s of this.s) {
      let k = 0; s.slip = [0, 0, 0];
      for (const e of s.links) { if (!e.broken) { k += e.len; continue; } const o = this.s[e.a].c === s.c ? this.s[e.b] : this.s[e.a], d = sub(s.c, o.c), l = len(d); for (let a = 0; a < 3; a++) s.slip[a] += d[a] / l * SLIT; }
      const l = len(s.slip); if (l > 0.09) s.slip = s.slip.map(v => v * 0.09 / l);
      s.whole = k / s.links.reduce((a, e) => a + e.len, 1e-6);
    }
  }
  stiffen() {
    this.core.cover(this.s, this.edges);
  }
  snap(e, energy) {
    if (e.broken) return; e.broken = true; this.brokenCount++; this.dirty = true;
    this.events.push({ size: e.len, energy, x: this.s[e.a].p[0] });
  }
  /** A finger leaning on unbroken shell: first hairlines, then a wider star of them. They stay when it lets go. */
  lean(pt, load) {
    if (this.cracked) return; const stage = load > HAIR[1] ? 2 : load > HAIR[0] ? 1 : 0; if (!stage) return; let fresh = 0;
    this.s.forEach((s, i) => {
      const l = len(sub(s.c, pt)), f = Math.max(0, 1 - l / (stage > 1 ? 2 : 1.3)), want = f * (stage > 1 ? 0.07 : 0.045) * (0.35 + 0.65 * (i * 7 % 5) / 4);
      if (want > (s.dent || 0) + 0.004) { s.dent = want; fresh = 1; }
    });
    if (fresh) { this.events.push({ size: 0.3, energy: 0.25 + 0.15 * stage, x: pt[0] }); for (const s of this.s) if (s.dent) for (let a = 0; a < 3; a++) s.p[a] = s.c[a] - s.n[a] * s.dent; this.write(); }
  }
  /** Three long cracks run out from a fingertip, splitting the shell into large pieces. */
  seams(pt, strength) {
    const n = this.k.shape.normalAt(...pt), up = Math.abs(n[0]) < 0.6 ? [1, 0, 0] : [0, 1, 0], cr = (u, v) => [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const u = cr(n, up), ul = len(u), U = u.map(v => v / ul), W = cr(n, U), turn = this.R() * 6.283, used = this.cracked ? 0.75 : 1;
    SEAMS.forEach((reach, k) => {
      if (k > 1 && this.cracked) return; // later cracks join those already there
      const a = turn + k * 2.09 + (this.R() - 0.5) * 0.7, dir = U.map((v, i) => v * Math.cos(a) + W[i] * Math.sin(a)), m = cr(dir, n), ph = this.R() * 6;
      const side = c => { const d = sub(c, pt); return dot(d, m) + 0.28 * Math.sin(dot(d, dir) * 1.9 + ph) - 0.28 * Math.sin(ph); };
      for (const e of this.edges) {
        if (e.broken) continue; const d = sub(e.mid, pt), l = len(d); if (l > reach * strength * used || dot(d, dir) < 0 && l > 0.5) continue;
        if (side(this.s[e.a].c) * side(this.s[e.b].c) < 0) this.pending.push({ e, t: this.time + l / (RUN * this.k.run) + this.R() * 0.03, energy: 0.8 / (0.8 + l * 0.5) });
      }
    });
    for (const s of this.s) if (len(sub(s.c, pt)) < 4) s.hit = pt;
  }
  /** Cut loose along a crack, a large piece tips: the rim by the finger stands up, the far side stays on the clay. */
  pry(c, dt, thumbs, kneading) {
    const m = c.m.map(i => this.s[i]); c.tip = null; if (c.m.length > 34 || m[0].free) return;
    const h = m.find(s => s.hit)?.hit; if (!h) return; const k = m.length, mid = [0, 0, 0], avg = [0, 0, 0];
    for (const s of m) for (let a = 0; a < 3; a++) { mid[a] += s.c[a] / k; avg[a] += s.n[a] / k; }
    const flat = len(avg), n = avg.map(v => v / (flat || 1)), d = sub(h, mid), up = dot(d, n), t = d.map((v, a) => v - n[a] * up), tl = len(t); if (tl < 0.2) return;
    const u = t.map(v => v / tl); let ext = 0.5, near = 9; for (const s of m) { ext = Math.max(ext, Math.abs(dot(sub(s.c, mid), u)) + 0.45); for (const q of thumbs) near = Math.min(near, len(sub(q, s.p))); }
    const ease = (v, a, b) => { const x = Math.max(0, Math.min(1, (v - a) / (b - a))); return x * x * (3 - 2 * x); };
    let th = 0, v = 0, worn = 0; for (const s of m) { th += (s.pry || 0) / k; v += (s.pv || 0) / k; s.worn = (s.worn || 0) + dt * 0.22 * Math.min(1, kneading); worn += s.worn / k; }
    const want = this.k.lip * Math.min(0.3, LIP / (2 * ext)) * ease(flat, 0.45, 0.85) * ease(near, 0.7, 1.15) * Math.max(0, 1 - worn) * (k < 4 ? 0.55 : 1);
    for (let i = 0; i < 2; i++) { v += ((want - th) * 800 - v * 26) * dt / 2; th += v * dt / 2; } // it springs up and settles
    th = Math.max(0, Math.min(0.4, th)); for (const s of m) { s.pry = th; s.pv = v; } if (th < 0.002) return;
    const ax = rot(c.q, [u[1] * n[2] - u[2] * n[1], u[2] * n[0] - u[0] * n[2], u[0] * n[1] - u[1] * n[0]]), sn = Math.sin(th / 2);
    c.tip = { q: [ax[0] * sn, ax[1] * sn, ax[2] * sn, Math.cos(th / 2)], at: rot(c.q, sub(mid.map((v, a) => (v - u[a] * ext) / CELL), c.X)).map((v, a) => (v + c.x[a]) * CELL) };
  }
  /** A fingertip punches through: cracks run outwards from `pt` (block-local cm, rest space of shard `id`). */
  impact(id, pt, strength) {
    const o = this.s[id];
    strength *= this.k.patch; const r0 = PATCH * strength;
    this.events.push({ size: 1.4, energy: 1, x: o.p[0], main: true, first: !this.cracked });
    // the pieces right under the thumb shatter and fly off, so the filling shows
    this.s.forEach((s, i) => { const l = len(sub(s.c, pt)); if (!s.free && l < (0.45 + 0.3 * this.R()) * strength) this.pops.push({ i, t: this.time + 0.03 + l * 0.07 + this.R() * 0.12, from: pt }); });
    for (const e of this.edges) {
      if (e.broken) continue;
      const l = len(sub(e.mid, pt)); if (l > r0) continue;
      if (this.R() < 0.96 * (e.same && l > r0 * 0.8 ? 0.22 : 1)) this.pending.push({ e, t: this.time + l / 14 + this.R() * 0.05 * l, energy: 0.9 / (0.6 + l) });
    }
    this.seams(pt, strength);
  }
  /** Closest still-solid shard under a fingertip, or null. `tip` in block-local cm. */
  probe(tip, r) {
    let best = null, bd = 1.25;
    if (!this.cracked) { // pristine block: use the exact surface
      const depth = r - this.k.shape.sdf(...tip); if (depth <= 0) return null;
      let id = 0, m = 1e9; this.s.forEach((s, i) => { const d = len(sub(tip, s.p)); if (d < m) { m = d; id = i; } });
      return { id, n: this.k.shape.normalAt(...tip), depth };
    }
    for (let i = 0; i < SHARDS; i++) {
      const s = this.s[i]; if (s.free || s.whole < 0.55 || this.comps[s.comp].m.length < 3) continue;
      const d = sub(tip, s.p), n = rot(s.q, s.n), h = dot(d, n);
      if (h > r || h < -1.6) continue;
      const side = Math.sqrt(Math.max(0, dot(d, d) - h * h));
      if (side < bd) { bd = side; best = { id: i, n, depth: r - h }; }
    }
    return best && best.depth > 0 ? best : null;
  }

  /** The clay is being drawn out: the shell over the part that lengthens comes apart. */
  part() {
    const w = this.stretch; let n = 0;
    for (const e of this.edges) {
      if (e.broken || n > 3) continue; const p = this.s[e.a].p, q = this.s[e.b].p; if (this.s[e.a].free || this.s[e.b].free) continue;
      const x = w.on(p), y = w.on(q); if (Math.abs(w.along(x) - w.along(y)) - Math.abs(x - y) > 0.12 + 0.2 * e.tough) { this.snap(e, 0.35); this.regroup = true; n++; }
    }
  }
  /** ground: how far (0…1) the whole lump has been kneaded through. */
  step(dt, origin, plate, thumbs = [], kneading = 0, touched = true, ground = 0) {
    this.time += dt; this.dirty = !!this.regroup; this.regroup = false;
    // sealed in with the filling, the last of the shell is ground into it
    if (this.k.bag && touched && ground > 0.25) this.s.forEach((s, i) => {
      s.mixed = Math.min(1.6, (s.mixed || 0) + dt * Math.min(1, kneading) * (0.12 + 0.3 * (i * 7 % 10) / 10));
      if (s.mixed > 0.5 && s.whole > 0) { const e = s.links.find(e => !e.broken); if (e) this.snap(e, 0.25); }
    });
    const { P, STRIDE } = this.core;
    this.pending = this.pending.filter(k => { if (k.t > this.time) return true; this.snap(k.e, k.energy); return false; });
    if (!this.cracked) return;
    this.pops = this.pops.filter(k => {
      if (k.t > this.time) return true;
      const s = this.s[k.i]; if (s.free) return false;
      for (const e of s.links) this.snap(e, 0.35);
      if (this.k.bag) s.mixed = 0.35 + 0.3 * this.R(); else this.release(s, origin, plate, sub(s.c, k.from)); return false;
    });
    if (this.dirty) { this.components(); this.stiffen(); }
    // moments of the filling under each shard
    for (const s of this.s) {
      const x = [0, 0, 0], A = new Array(9).fill(0), n = s.patch.length;
      for (const i of s.patch) for (let k = 0; k < 3; k++) x[k] += P[i * STRIDE + k] - CENTER[k];
      for (let k = 0; k < 3; k++) x[k] /= n;
      for (const i of s.patch) { const o = i * STRIDE; for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) A[a * 3 + b] += (P[o + a] - CENTER[a] - x[a]) * (P[o + 28 + b] - s.rest[b]); }
      s.x = x; s.A = A;
    }
    for (const c of this.comps) {
      const x = [0, 0, 0], X = [0, 0, 0], A = new Array(9).fill(0), k = c.m.length;
      for (const i of c.m) for (let a = 0; a < 3; a++) { x[a] += this.s[i].x[a] / k; X[a] += this.s[i].rest[a] / k; }
      for (const i of c.m) { const s = this.s[i], n = s.patch.length; for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) A[a * 3 + b] += s.A[a * 3 + b] + n * (s.x[a] - x[a]) * (s.rest[b] - X[b]); }
      c.q = fitRotation(A, c.q); c.x = x; c.X = X;
      for (const i of c.m) { const s = this.s[i], r = rot(c.q, sub(s.rest, X)); s.dev = [s.x[0] - x[0] - r[0], s.x[1] - x[1] - r[1], s.x[2] - x[2] - r[2]]; }
    }
    // it only breaks while something is pressing on it, a few bonds at a time, starting from cracks that are already there
    this.ration = touched ? Math.min(3, this.ration + dt * this.k.creep * (CREEP[0] + (CREEP[1] - CREEP[0]) * Math.min(1, kneading))) : 0;
    if (this.ration >= 1) {
      const weak = [], lean = this.core.pressure(SHARDS);
      for (const e of this.edges) {
        if (e.broken) continue;
        const a = this.s[e.a], b = this.s[e.b]; if (a.whole > 0.999 && b.whole > 0.999) continue;
        const strain = len(sub(a.dev, b.dev)) / (len(sub(a.rest, b.rest)) + 0.5), mid = a.p.map((v, k) => (v + b.p[k]) / 2);
        let d = 9; for (const t of thumbs) d = Math.min(d, len(sub(t, mid)));
        const push = Math.max(lean[e.a], lean[e.b]) / BEAR * 0.5 / Math.max(0.35, e.tough), over = Math.max(push, strain / (e.tough * (d < NEAR ? 0.8 : 0.8 + 1.1 * (d - NEAR)))); if (over > 1) weak.push([over, e, strain]);
      }
      weak.sort((p, q) => q[0] - p[0]); for (const [, e, strain] of weak) { if (this.ration < 1) break; this.ration--; this.snap(e, Math.min(0.5, strain * 1.6)); }
    }
    if (this.dirty) { this.components(); this.stiffen(); for (const c of this.comps) this.fit(c); }

    const k = 1 - Math.exp(-dt * 38);
    for (const c of this.comps) this.pry(c, dt, thumbs, kneading);
    for (const c of this.comps) for (const i of c.m) {
      const s = this.s[i];
      if (s.free) { this.fall(s, dt, origin, plate); continue; }
      const r = rot(c.q, sub(s.c.map(v => v / CELL), c.X));
      const n = rot(c.q, s.n);
      // ride on top of the filling when it swells past the shell (unless a fold has swallowed the shard)
      const up0 = s.raise || 0, den = g => { const h = g - up0; return this.core.w.density(CENTER[0] + (s.p[0] + n[0] * h) / CELL, CENTER[1] + (s.p[1] + n[1] * h) / CELL, CENTER[2] + (s.p[2] + n[2] * h) / CELL); };
      // the filling has gone from under this piece: let it break off its plate and settle on the clay, not hang in the air
      s.gap = den(-0.3) < 0.7 && den(-0.5) < 0.9 ? (s.gap || 0) + dt : 0;
      if (touched && s.gap > 0.12 && c.m.length > 1 && this.ration > 0) { this.ration -= 2; for (const e of s.links) if (!e.broken) { e.broken = true; this.brokenCount++; } this.regroup = true; s.gap = 0; }
      // lift it just clear of the clay, judged at its middle and towards its corners
      const base = [0, 1, 2].map(a => (c.x[a] + r[a]) * CELL), f = this.core.surface(base), up = Math.abs(n[0]) < 0.6 ? [1, 0, 0] : [0, 1, 0], u = [n[1] * up[2] - n[2] * up[1], n[2] * up[0] - n[0] * up[2], n[0] * up[1] - n[1] * up[0]], w = [n[1] * u[2] - n[2] * u[1], n[2] * u[0] - n[0] * u[2], n[0] * u[1] - n[1] * u[0]];
      let over = f.r - len(base); for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const q = base.map((v, k) => v + (u[k] * a + w[k] * b) * 0.38); over = Math.max(over, (this.core.surface(q).r - len(q)) * 0.8); }
      // the clay under it has turned away: it comes loose from its plate rather than jut out over the edge
      if (c.m.length > 4 && dot(f.n, n) < 0.78) { s.jut = (s.jut || 0) + dt; if (touched && s.jut > 0.1 && this.ration > 0) { this.ration -= 2; for (const e of s.links) if (!e.broken) { e.broken = true; this.brokenCount++; } this.regroup = true; s.jut = 0; } } else s.jut = 0;
      // kneaded for a while, loose pieces are worked into the clay and disappear, soonest under the fingers
      if (c.m.length < 4 && kneading > 0.05) s.mixed = Math.min(1.6, (s.mixed || 0) + dt * Math.min(1, kneading) * (0.1 + 0.25 * (i * 7 % 10) / 10) * (thumbs.some(t => len(sub(t, s.p)) < 1.7) ? 5 : 1) * (this.k.bag ? 2 : 1));
      const want = -0.7 * Math.max(0, (s.mixed || 0) - 0.6) + Math.max(-0.25, Math.min(1.1, over * Math.max(0.5, dot(f.n, base) / (len(base) || 1)) + (this.k.thick + 0.02 + 0.04 * (i % 5) / 4) * this.k.proud));
      s.lift = (s.lift || 0) + (want - (s.lift || 0)) * (1 - Math.exp(-dt * 20));
      // a single piece with air beneath it sinks until it rests on clay; with none in reach it drops off
      if (c.m.length < 3 && s.gap > 0) { s.sink = Math.min(0.8, (s.sink || 0) + 3 * dt); if (s.sink >= 0.8 && s.gap > 0.5 && !this.k.bag) { this.release(s, origin, plate, n, 0.15); continue; } }
      else if (s.sink && den(0.25) > 1.2) s.sink = Math.max(0, s.sink - 2 * dt);
      const lift = s.lift - (s.sink || 0);
      if (this.k.ooze && touched && s.whole < 0.98) s.wet = Math.min(1, s.wet + dt * this.k.ooze * (1 - 0.6 * s.whole) * Math.min(1, this.core.yolkAt(base) * 1.6) * (0.6 + kneading) * (0.4 + (i * 13 % 10) / 8));
      const slip = rot(c.q, s.slip); let target = base.map((v, a) => v + n[a] * lift + slip[a]); const old = [...s.p];
      if (c.tip) { const was = target, r = rot(c.tip.q, sub(was, c.tip.at)); target = r.map((v, a) => v + c.tip.at[a]); s.raise = Math.max(0, dot(sub(target, was), n)); } else s.raise = 0;
      for (let a = 0; a < 3; a++) s.p[a] += (target[a] - s.p[a]) * k;
      // small pieces lie flat on the clay beneath them instead of sticking up
      let cq = c.q; if (c.m.length < 5) { const g = [n[1] * f.n[2] - n[2] * f.n[1], n[2] * f.n[0] - n[0] * f.n[2], n[0] * f.n[1] - n[1] * f.n[0]]; cq = qnorm(qmul(qnorm([...g, 1.02 + dot(n, f.n)]), c.q)); }
      if (c.tip) cq = qmul(c.tip.q, cq);
      const d = s.q[0] * cq[0] + s.q[1] * cq[1] + s.q[2] * cq[2] + s.q[3] * cq[3] < 0 ? -1 : 1;
      s.q = qnorm(s.q.map((v, a) => v + (cq[a] * d - v) * k));
      s.v = [0, 1, 2].map(a => (s.p[a] - old[a]) / dt);
      // loose flakes rubbed by a thumb come off too
      if (c.m.length < 3 && thumbs.some(t => len(sub(t, s.p)) < 1.05) && this.R() < dt * 4 * this.k.flake) { for (const e of s.links) this.snap(e, 0.2); this.release(s, origin, plate, sub(s.p, thumbs[0])); continue; }
      // small loose flakes thrown about hard enough come off
      if (!this.k.bag && c.m.length === 1 && s.whole === 0 && len(s.v) > 9 && this.R() < dt * 1.6 && origin) {
        const T = this.turn, wp = rot(T, this.stretch ? this.stretch.out(s.p) : s.p), wv = rot(T, n.map((v, a) => v * 9 + s.v[a] * 0.4));
        s.free = { p: wp.map((v, a) => v + origin[a]), q: qmul(T, s.q), v: wv.map((v, a) => v + plate.n[a] * 4), w: [this.R() * 16 - 8, this.R() * 16 - 8, this.R() * 10 - 5], rest: false };
      }
    }
    this.write(origin);
  }
  release(s, origin, plate, out, force = 1) {
    const T = this.turn, n = rot(T, rot(s.q, s.n)), l = len(out) || 1, p = rot(T, this.stretch ? this.stretch.out(s.p) : s.p); out = rot(T, out);
    s.free = { p: p.map((v, a) => v + origin[a] + n[a] * 0.15), q: qmul(T, s.q), v: n.map((v, a) => (v * (9 + 8 * this.R()) + out[a] / l * (9 + 9 * this.R()) + plate.n[a] * 6) * force), w: [this.R() * 24 - 12, this.R() * 24 - 12, this.R() * 16 - 8], rest: false };
  }
  fit(c) {
    const x = [0, 0, 0], X = [0, 0, 0], A = new Array(9).fill(0), k = c.m.length;
    for (const i of c.m) for (let a = 0; a < 3; a++) { x[a] += this.s[i].x[a] / k; X[a] += this.s[i].rest[a] / k; }
    for (const i of c.m) { const s = this.s[i], n = s.patch.length; for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) A[a * 3 + b] += s.A[a * 3 + b] + n * (s.x[a] - x[a]) * (s.rest[b] - X[b]); }
    c.q = fitRotation(A, c.q); c.x = x; c.X = X;
  }
  /** plate = { n: unit normal, d: offset }, world cm. Gravity points into the plate. */
  fall(s, dt, origin, plate) {
    const f = s.free, N = plate.n;
    if (!f.rest) {
      for (let a = 0; a < 3; a++) { f.v[a] -= N[a] * 190 * dt; f.p[a] += f.v[a] * dt; }
      const l = Math.hypot(...f.w) || 1, h = l * dt / 2, sn = Math.sin(h) / l;
      f.q = qnorm(qmul([f.w[0] * sn, f.w[1] * sn, f.w[2] * sn, Math.cos(h)], f.q));
      const under = plate.d - dot(N, f.p);
      if (under > 0) { // land flat on the plate
        for (let a = 0; a < 3; a++) f.p[a] += N[a] * under;
        let n = rot(f.q, s.n); if (dot(n, N) < 0) n = n.map(v => -v);
        f.q = qnorm(qmul([n[1] * N[2] - n[2] * N[1], n[2] * N[0] - n[0] * N[2], n[0] * N[1] - n[1] * N[0], 1 + dot(n, N)], f.q));
        f.rest = true; this.events.push({ size: 0.3, energy: 0.12, x: f.p[0], tick: true });
      }
    }
    const T = this.turn, inv = [-T[0], -T[1], -T[2], T[3]];
    s.p = rot(inv, f.p.map((v, a) => v - origin[a])); s.q = qmul(inv, f.q);
  }
  write() {
    const w = this.core.w;
    const pulled = this.stretch?.d;
    this.s.forEach((s, i) => {
      const n = rot(s.q, s.n), at = k => w.density(CENTER[0] + (s.p[0] + n[0] * k) / CELL, CENTER[1] + (s.p[1] + n[1] * k) / CELL, CENTER[2] + (s.p[2] + n[2] * k) / CELL);
      const ao = s.free ? 1 : 1 - 0.5 * Math.min(1, at(0.5) / 2.5) - 0.35 * Math.min(1, at(1.0) / 2.5);
      if (!pulled || s.free) { this.out.set([...s.p, ao, ...s.q, s.wet], i * 12); return; }
      // riding on clay that has been drawn out: move with it and lie along it
      const b = s.p.map((v, k) => v - n[k] * 0.08), m = this.stretch.normal(b, n), o = this.stretch.out(b);
      this.out.set([...o.map((v, k) => v + m[k] * 0.08), ao, ...qnorm(qmul([n[1] * m[2] - n[2] * m[1], n[2] * m[0] - n[0] * m[2], n[0] * m[1] - n[1] * m[0], 1 + dot(n, m)], s.q)), s.wet], i * 12);
    });
  }
}

// Müller et al., "A robust method to extract the rotational part of deformations"
function fitRotation(A, q0) {
  let q = q0;
  for (let it = 0; it < 6; it++) {
    const X = rot(q, [1, 0, 0]), Y = rot(q, [0, 1, 0]), Z = rot(q, [0, 0, 1]);
    const a = [A[0], A[3], A[6]], b = [A[1], A[4], A[7]], c = [A[2], A[5], A[8]];
    const cr = (u, v) => [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const s = 1 / (Math.abs(dot(X, a) + dot(Y, b) + dot(Z, c)) + 1e-6), k = cr(X, a), l = cr(Y, b), m = cr(Z, c);
    const w = [0, 1, 2].map(i => (k[i] + l[i] + m[i]) * s), t = len(w); if (t < 1e-5) break;
    const sn = Math.sin(t / 2) / t; q = qnorm(qmul([w[0] * sn, w[1] * sn, w[2] * sn, Math.cos(t / 2)], q));
  }
  return q;
}

// Pulling the lump out. The clay itself (core.js) is worked out as if it had never been pulled; this maps that
// shape to the drawn-out one and back. What lies between the two grips gets longer and, by exactly as much, thinner, so
// no clay is lost and it stays solid; what lies beyond the grips just moves along.
export const GRIP = 1.55;  // cm from the middle where each hand holds on, unless a toy says otherwise
export const MOST = 3.6;   // cm each half can be drawn out
const S = u => u >= 1 ? 1 : u <= -1 ? -1 : u * (15 - 10 * u * u + 3 * u ** 4) / 8, S1 = u => Math.abs(u) >= 1 ? 0 : 15 * (1 - u * u) ** 2 / 8, S2 = u => Math.abs(u) >= 1 ? 0 : -7.5 * u * (1 - u * u);

export function createStretch() {
  const st = { d: 0, u: [1, 0, 0], g: GRIP }; // how far each half is drawn out (cm), which way (unit vector in the block's own frame), and how far out it is held: further out means a longer, smoother neck
  const thin = x => 1 / Math.sqrt(1 + st.d / st.g * S1(x / st.g)), on = p => p[0] * st.u[0] + p[1] * st.u[1] + p[2] * st.u[2];
  return Object.assign(st, {
    /** How far along the pull p lies, cm from the middle. */
    on,
    /** How much of the pull reaches a point x cm from the middle, 0…1. */
    share: x => S(x / st.g),
    /** Where position x along the pull ends up. */
    along: x => x + st.d * S(x / st.g),
    back(X) { if (!st.d) return X; let lo = X - st.d, hi = X + st.d; for (let i = 0; i < 22; i++) { const m = (lo + hi) / 2; if (st.along(m) < X) lo = m; else hi = m; } return (lo + hi) / 2; },
    thin,
    /** Unpulled → pulled, cm from the middle. */
    out(p) { if (!st.d) return [...p]; const x = on(p), k = thin(x), g = st.along(x) - x * k; return p.map((v, i) => v * k + st.u[i] * g); },
    /** Pulled → unpulled. */
    in(p) { if (!st.d) return [...p]; const X = on(p), x = st.back(X), k = 1 / thin(x), g = x - X * k; return p.map((v, i) => v * k + st.u[i] * g); },
    /** Which way a surface that faced n at p (both unpulled) faces now. */
    normal(p, n) {
      if (!st.d) return [...n]; const x = on(p), a = on(n), k = thin(x), dk = -0.5 * k ** 3 * st.d / (st.g * st.g) * S2(x / st.g);
      const across = p[0] * n[0] + p[1] * n[1] + p[2] * n[2] - x * a, g = (a - dk * across / k) * k * k - a / k, m = n.map((v, i) => v / k + st.u[i] * g), l = Math.hypot(...m) || 1; return m.map(v => v / l);
    },
  });
}

/** Any number of pulls, one on top of another: each draws out the shape the ones before it left, whichever way it goes. */
export function createLayers() {
  const list = [], L = {
    list,
    /** How far it is drawn out altogether, cm; 0 when it is not. */
    get d() { let s = 0; for (const l of list) s += l.d * l.d; return Math.sqrt(s); },
    get top() { return list[list.length - 1]; },
    get u() { return L.top?.u || [1, 0, 0]; },
    add(u, g = GRIP, d = 0) { const l = createStretch(); l.u = u; l.g = g; l.d = d; list.push(l); return l; },
    set(layers = []) { list.length = 0; for (const l of layers) L.add(l.u, l.g, l.d); return L; },
    out(p) { let q = [...p]; for (const l of list) q = l.out(q); return q; },
    in(p) { let q = [...p]; for (let i = list.length - 1; i >= 0; i--) q = list[i].in(q); return q; },
    normal(p, n) { let q = p, m = [...n]; for (const l of list) { m = l.normal(q, m); q = l.out(q); } return m; },
    /** How thin the clay round p (unpulled) has become, 1 being as it was. */
    thin(p) { let q = p, k = 1; for (const l of list) { k *= l.thin(l.on(q)); q = l.out(q); } return k; },
    /** How much of all that lengthening lies along u. */
    reach(u) { let s = 0; for (const l of list) s += l.d * Math.abs(l.on(u)); return s; },
    /** How much further apart p and q have come by any one pull. */
    widen(p, q) { let w = 0; for (const l of list) { const x = l.on(p), y = l.on(q); w = Math.max(w, Math.abs(l.along(x) - l.along(y)) - Math.abs(x - y)); p = l.out(p); q = l.out(q); } return w; },
    /** The whole mesh at once: ten numbers a point, position (cells from the corner) and normal first. down: which way is down; returns how far it reaches that way, cm. */
    draw(v, cell, center, down) {
      let low = 0;
      for (let o = 0; o < v.length; o += 10) {
        let x = (v[o] - center[0]) * cell, y = (v[o + 1] - center[1]) * cell, z = (v[o + 2] - center[2]) * cell, a = v[o + 3], b = v[o + 4], c = v[o + 5];
        for (const { d, g, u: [p, q, r] } of list) {
          const t = x * p + y * q + z * r, s = t / g;
          if (s >= 1 || s <= -1) { const e = s > 0 ? d : -d; x += p * e; y += q * e; z += r * e; continue; }
          const w = 1 - s * s, k = 1 / Math.sqrt(1 + d / g * 1.875 * w * w), e = t + d * s * (15 - 10 * s * s + 3 * s ** 4) / 8 - t * k;
          const n = a * p + b * q + c * r, dk = 3.75 * k ** 3 * d / (g * g) * s * w, h = (n - dk * (x * a + y * b + z * c - t * n) / k) * k * k - n / k;
          a = a / k + p * h; b = b / k + q * h; c = c / k + r * h; x = x * k + p * e; y = y * k + q * e; z = z * k + r * e;
        }
        if (down) low = Math.max(low, x * down[0] + y * down[1] + z * down[2]);
        const l = 1 / (Math.hypot(a, b, c) || 1); v[o] = x / cell + center[0]; v[o + 1] = y / cell + center[1]; v[o + 2] = z / cell + center[2]; v[o + 3] = a * l; v[o + 4] = b * l; v[o + 5] = c * l;
      }
      return low;
    },
  };
  return L;
}

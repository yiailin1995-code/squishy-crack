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

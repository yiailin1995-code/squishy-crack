// Pulling the lump out sideways. The clay itself (core.js) is worked out as if it had never been pulled; this maps that
// shape to the drawn-out one and back. What lies between the two grips gets longer and, by exactly as much, thinner, so
// no clay is lost and it stays solid; what lies beyond the grips just moves along.
export const GRIP = 1.55;  // cm from the middle where each hand holds on
export const MOST = 3.6;   // cm each half can be drawn out
const S = u => u >= 1 ? 1 : u <= -1 ? -1 : u * (15 - 10 * u * u + 3 * u ** 4) / 8, S1 = u => Math.abs(u) >= 1 ? 0 : 15 * (1 - u * u) ** 2 / 8, S2 = u => Math.abs(u) >= 1 ? 0 : -7.5 * u * (1 - u * u);

export function createStretch() {
  const st = { d: 0, a: 0 }; // how far each half is drawn out (cm), and along which of the block's own axes
  const thin = x => 1 / Math.sqrt(1 + st.d / GRIP * S1(x / GRIP));
  return Object.assign(st, {
    /** Where position x along the pull ends up. */
    along: x => x + st.d * S(x / GRIP),
    back(X) { if (!st.d) return X; let lo = X - st.d, hi = X + st.d; for (let i = 0; i < 22; i++) { const m = (lo + hi) / 2; if (st.along(m) < X) lo = m; else hi = m; } return (lo + hi) / 2; },
    thin,
    /** Unpulled → pulled, cm from the middle. */
    out(p) { if (!st.d) return [...p]; const k = thin(p[st.a]); return p.map((v, i) => i === st.a ? st.along(v) : v * k); },
    /** Pulled → unpulled. */
    in(p) { if (!st.d) return [...p]; const x = st.back(p[st.a]), k = thin(x); return p.map((v, i) => i === st.a ? x : v / k); },
    /** Which way a surface that faced n at p (both unpulled) faces now. */
    normal(p, n) {
      if (!st.d) return [...n]; const x = p[st.a], k = thin(x), f = 1 / (k * k), dk = -0.5 * k ** 3 * st.d / (GRIP * GRIP) * S2(x / GRIP), m = n.map(v => v / k); let t = n[st.a];
      for (let i = 0; i < 3; i++) if (i !== st.a) t -= dk * p[i] * m[i]; m[st.a] = t / f; const l = Math.hypot(...m) || 1; return m.map(v => v / l);
    },
  });
}

// The calm mode's pace: breathe in for four seconds while letting go, breathe out for six while squeezing.
export const IN = 4, OUT = 6;
/** t: seconds since it began → which half, how open the ring is (0…1), and how many full breaths are behind you. */
export function breath(t) {
  const u = t % (IN + OUT), out = u >= IN, k = out ? (u - IN) / OUT : u / IN, e = 0.5 - 0.5 * Math.cos(k * Math.PI);
  return { out, open: out ? 1 - e : e, count: Math.floor(t / (IN + OUT)), left: Math.ceil(out ? IN + OUT - u : IN - u) };
}

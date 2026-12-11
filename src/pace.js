// Camera play: hand tracking and the 3D picture share one graphics chip, and tracking loses. Drawn flat out at 60 frames a second,
// the picture made each reading of the hands take 400–600 ms on an Intel Iris laptop; at 30, never queueing a second frame, about 65 ms.
export const LEVELS = [{ fps: 30, px: 0.9e6 }, { fps: 30, px: 0.6e6 }, { fps: 24, px: 0.5e6 }, { fps: 20, px: 0.4e6 }];
const SLOW = 100, PATIENCE = 3000; // ms per reading that is too slow, and for how long before the picture gives way
const QUICK = 60, REST = 15000; // likewise for giving the picture back; laptops slow down when hot and recover later

export function createPace() {
  let level = 0, drawn = -1e9, since = null, good = null, rest = REST, ms = null, last = 0;
  return {
    get level() { return level; }, get px() { return LEVELS[level].px; },
    reset() { level = 0; since = good = ms = null; rest = REST; },
    /** Is it time for the next picture? Half a screen refresh of slack, so 30 means every second refresh of a 60 Hz screen. */
    due(now) { if (now - drawn < 1000 / LEVELS[level].fps - 8) return false; drawn = now; return true; },
    /** After each reading of the hands. True when the picture should change size. */
    reading(took, now) {
      ms = ms === null ? took : ms + (took - ms) * (1 - Math.exp(-(now - last) / 1000)); last = now;
      if (since === null || ms < SLOW) since = now;
      if (good === null || ms > QUICK) good = now;
      if (now - since > PATIENCE && level < LEVELS.length - 1) { level++; since = good = null; return true; }
      if (now - good > rest && level > 0) { level--; since = good = null; rest *= 2; return true; } // each try takes longer, so it does not go back and forth
      return false;
    },
  };
}

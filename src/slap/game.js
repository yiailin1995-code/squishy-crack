// The rules of the three ways to play. No picture and no sound in here, so that they can be tested.
export const GAMES = { rounds: '闖關', rush: '三十秒', free: '隨便打' };
export const RUSH = 30;   // seconds
export const ROW = 1600;  // ms between two slaps for them to be in a row
export const SHUT = 1.5;  // a slap while he is talking counts this much more
export const LEFT = 0.3;  // slaps at a head that is already flying hurt the next one, by at most this share of what he can take
export const AGAIN = 1.8; // seconds without a slap after the end before the next slap starts a new game: whoever is still going should see the result
const STEP = 0.08, STEPS = 6; // each slap in a row counts a little more than the one before, up to a point

export function createGame(foes) {
  let at = -1e9, last = 0, rest = 0, owed = 0;
  const count = (power, side, now, more = 1) => { g.row = now - at < ROW ? g.row + 1 : 1; g.swap = g.row > 1 && side !== last ? g.swap + 1 : 1; at = now; last = side; const damage = Math.max(1, Math.round(power * (1 + STEP * Math.min(g.row - 1, STEPS)) * more)); g.n++; g.sum += damage; g.top = Math.max(g.top, power); return damage; };
  const g = {
    kind: 'rounds', foe: 0,
    start(kind = g.kind) { Object.assign(g, { kind, foe: kind === 'rounds' ? 0 : g.foe, n: 0, sum: 0, time: 0, top: 0, row: 0, swap: 0, going: false, over: false }); g.hp = foes[g.foe].hp; at = -1e9; rest = owed = 0; },
    /** power: 1…100. Returns what came of it, or null if it only hurts: the game is over, and the hand has not rested yet. */
    hit(power, side, now, talking = false) {
      let fresh = false; if (g.over) { const ready = rest >= AGAIN; rest = 0; if (!ready) return null; g.start(); fresh = true; }
      g.going = true; const damage = count(power, side, now, talking ? SHUT : 1);
      let ko = false; if (g.kind === 'rounds') { g.hp = Math.max(0, g.hp - damage); ko = g.hp === 0; if (ko && g.foe === foes.length - 1) { g.over = true; rest = 0; } }
      return { damage, ko, fresh, note: talking ? '趁他說話，1.5 倍' : g.swap > 2 ? `左右開弓 ${g.swap} 下` : g.row > 1 ? `連續 ${g.row} 下` : '' };
    },
    /** He is in the air, or the next one is only just coming down. It counts all the same, but not in the rush: there the clock is standing still. */
    chase(power, side, now) {
      if (g.over) { rest = 0; return null; } if (!g.going || g.kind === 'rush') return null;
      const damage = count(power, side, now); if (g.kind === 'rounds') { if (g.hp > 0) g.hp = Math.max(1, g.hp - damage); else owed += damage; } return { damage, ko: false, fresh: false, note: g.kind === 'rounds' ? '追打，算在下一位身上' : '追打' };
    },
    next() { g.foe = (g.foe + 1) % foes.length; const all = foes[g.foe].hp; g.hp = all - Math.min(owed, Math.round(all * LEFT)); owed = 0; },
    /** live: is there somebody to hit? The clock starts with the first slap. Returns true when the time is up. */
    tick(dt, live = true) {
      if (g.over) { rest += dt; return false; } if (!g.going || !live) return false; g.time += dt;
      if (g.kind !== 'rush' || g.time < RUSH) return false; g.time = RUSH; g.over = true; rest = 0; return true;
    },
    get ready() { return g.over && rest >= AGAIN; },
  };
  g.start(); return g;
}

/** Is this result better than the best so far? Fewest seconds in the rounds, most points in the rush. */
export const beats = (kind, now, best) => !best || (kind === 'rounds' ? now < best : now > best);
export const clockOf = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

const PAUSE = /[，。！？、…．\s]/;
/** What a line sounds like: one squeak for every word sign, and when. Also moves the mouth and lets the words appear. */
export function syllables(text) {
  const list = []; let t = 0; const ask = /？$/.test(text);
  [...text].forEach((c, i) => { if (PAUSE.test(c)) { t += c === '…' ? 0.12 : 0.15; return; } const k = c.codePointAt(0), len = 0.082 + (k % 5) * 0.008; list.push({ i, at: t, len, vowel: k % 5, pitch: 0.88 + (k % 7) * 0.045 }); t += len + 0.014; });
  if (list.length) list.at(-1).pitch *= ask ? 1.45 : 0.8; return { list, length: t };
}
/** How far the mouth is open, 0…1, t seconds into the line. */
export const mouthAt = (line, t) => { const s = line.list.find(a => t >= a.at && t < a.at + a.len + 0.02); return s ? Math.sin((t - s.at) / (s.len + 0.02) * Math.PI) * (0.6 + 0.1 * s.vowel) : 0; };

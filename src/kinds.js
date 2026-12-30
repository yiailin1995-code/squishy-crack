// The toys on the tray. Each is the same machinery with different numbers: its shape, how the shell breaks, how the filling moves, how both look and sound.
import { BLOCK, EGG, MOCHI } from './shape.js';
import { GRIP } from './stretch.js';
const BASE = {
  shape: BLOCK,
  bag: false,      // sealed in a clear bag: nothing drops off, broken bits get kneaded in
  // shell
  bare: false,     // no shell at all
  thick: 0.075,    // cm
  tough: 1,        // how hard a push it takes to break
  plates: 0.24,    // share of shards that start a large plate of their own: fewer means bigger pieces
  patch: 1,        // size of the hole a finger makes
  run: 1,          // how fast cracks run
  creep: 1,        // how fast it goes on breaking under the fingers
  flake: 1,        // how readily loose bits drop off
  lip: 1,          // how far the rim of a broken piece stands up
  proud: 1,        // how much of its thickness a broken piece keeps above the filling
  // filling
  drag: 6,         // 1/s, how quickly a finger sinks in; higher is softer
  pull: 1,         // how far it can be drawn out (share of the most)
  grip: GRIP,      // cm from the middle beyond which it no longer gets thinner when pulled
  recoil: 0,       // 1/s, how fast it shrinks back once let go
  back: 0,         // 1/s, how fast dents fill themselves
  wobble: 0,       // rad/s, jelly: dents spring back and shake at this speed
  puff: 0.07, round: 5, crease: 1,
  flat: null,      // half sizes of the pancake it spreads into while worked…
  sag: 0,          // …and how fast, 1/s
  dust: 0,         // powder thrown off
  flour: null,     // floured skin: { skin: colour underneath, glow: light coming through where it is thin }
  // the toy as a whole, under a real finger on a screen
  quiver: 0.25, hz: 5.5, still: 9, // how much it spreads and shakes · how fast · how soon it stops (1/s)
  // a filling in two layers: white outside, and a yolk that comes out wherever the filling is squeezed up
  layers: null,    // colours { white, yolk, blend }
  yolk: 0,         // 1/cm, how soon what rises is yolk
  ooze: 0,         // 1/s, how fast it creeps over the broken shell
  blend: 0,        // 1/s, how fast kneading turns it all into one colour
  // sound: speed of the recordings, and where the highs are cut (Hz)
  voice: null,     // name of its own recordings; with those the numbers below are not needed
  snap: 1, snapCut: 20000, snapGain: 1, rub: 1, rubCut: 3600, rubGain: 1,
};
const kind = (name, note, look, k) => ({ ...BASE, name, note, ...look, ...k });

export const KINDS = {
  classic: kind('原味', '脆殼軟泥', { shell: { color: 0xeee2cb, roughness: 0.34, clearcoat: 0.55 }, fill: { color: 0xffffff, roughness: 0.82 } }, {}),
  choco: kind('巧克力', '厚殼，裂得慢', { shell: { color: 0x3a1a0e, roughness: 0.38, clearcoat: 0.45 }, fill: { color: 0xa8683f, roughness: 0.55 } },
    { quiver: 0.12, thick: 0.15, tough: 1.25, plates: 0.13, patch: 1.1, run: 0.55, creep: 0.5, flake: 0.4, drag: 5, pull: 0.7, puff: 0.03, crease: 0.6, snap: 0.68, snapCut: 5200, rub: 0.85, rubCut: 2600 }),
  mochi: kind('麻糬', '沒有殼，拉得長', { shell: { color: 0xeba9ae, roughness: 0.85, clearcoat: 0 }, fill: { color: 0xf3b4b8, roughness: 0.6 } },
    { shape: MOCHI, bare: true, drag: 9, grip: 1.9, recoil: 0.8, back: 0.8, puff: 0, round: 9, crease: 0, dust: 0.35, quiver: 1, hz: 4.2, still: 3.6, flour: { skin: 0xe58792, glow: 0xff7d78 }, rub: 0.78, rubCut: 2100 }),
  egg: kind('鹹鴨蛋', '裝在袋子裡，一捏就爆漿', { shell: { color: 0xf3f7e8, roughness: 0.45, clearcoat: 1 }, fill: { color: 0xffffff, roughness: 0.55, clearcoat: 1 } },
    { shape: EGG, bag: true, quiver: 0.6, hz: 4.8, still: 5, thick: 0.2, tough: 0.75, plates: 0.2, patch: 1.15, run: 1.7, creep: 1.8, flake: 0, lip: 0.2, proud: 0.2, drag: 9, pull: 0.5, puff: 0.05, crease: 1.2, flat: [4.2, 3.15, 1.45], sag: 0.9,
      layers: { white: 0xeef0e6, yolk: 0xff5400, blend: 0xfb6416 }, yolk: 2.4, ooze: 0.35, blend: 0.1, voice: 'egg', snap: 1.12, rub: 1.15, rubCut: 7000, rubGain: 1.6 }),
};
export const ORDER = Object.keys(KINDS);

// Plays clips cut from the reference video (tools/cut-sound.mjs). If they are not there, synthesised ones stand in.
import { KINDS } from './kinds.js';
import { renderCrack, renderSquish } from './grain.js';

const GAP = 0.07;    // s between small snaps
const OWN = typeof __OWN_SOUNDS__ === 'undefined' ? [] : __OWN_SOUNDS__; // toys whose own recordings are in public/sound (see vite.config.js)
/** How loud the filling is: a soft rustle under the fingers, well below the shell. activity: 0 still … 1 steady … 2 vigorous. */
export const clayGain = a => a < 0.03 ? 0 : (0.26 + 0.2 * Math.sqrt(Math.min(a, 2))) * Math.min(1, a * 8);

export function createAudio(base = './') {
  let K = KINDS.classic, calm = false, shellBus, shellCut, fillCut, tap = null;
  let ctx, out, bus, common, own = {}, whole = null, muted = false, last = 0, mainAt = -1, next = 0;
  const pick = a => a[Math.random() * a.length | 0], rnd = (a, b) => a + (b - a) * Math.random();
  function start() {
    try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch { /* older iPhones stay silent when the ring switch is off */ }
    if (ctx) { ctx.resume(); return; }
    ctx = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' });
    const sr = ctx.sampleRate, buffer = d => { const b = ctx.createBuffer(1, d.length, sr); b.copyToChannel(d, 0); return b; };
    out = ctx.createGain(); out.gain.value = muted ? 0 : 1; out.connect(ctx.destination);
    bus = ctx.createGain(); bus.gain.value = 0; const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 0.5; fillCut = lp.frequency; bus.connect(lp).connect(out);
    shellBus = ctx.createGain(); const sc = ctx.createBiquadFilter(); sc.type = 'lowpass'; sc.Q.value = 0.5; shellCut = sc.frequency; shellBus.connect(sc).connect(out); tone();
    load().catch(e => {
      console.warn('Recorded sounds are missing, using synthesised ones.', e);
      const set = s => Array.from({ length: 12 }, (_, i) => { const b = buffer(renderCrack(sr, s, i + 1 + s * 100)); return [b, 0, b.duration]; });
      common = { cracks: set(1), opens: set(1), snaps: set(0.1), clay: [buffer(renderSquish(sr))] };
    });
  }
  const top = f => Math.min(f, ctx.sampleRate * 0.49);
  /** Toys without recordings of their own share one set, played slower or faster and with more or less of the highs. The calm mode softens all of them. */
  function tone() { if (!ctx) return; const o = own[K.voice]; fillCut.value = top(calm ? Math.min(o ? 5000 : 20000, K.rubCut * 0.7) : o ? 16000 : K.rubCut); shellCut.value = top(Math.min(o ? 20000 : K.snapCut, calm ? 3800 : 20000)); shellBus.gain.value = K.snapGain * (calm ? 0.5 : 1); }
  async function load() {
    const get = async f => { const r = await fetch(`${base}sound/${f}`); if (!r.ok) throw new Error(`${f}: ${r.status}`); return r; };
    /** clay: the filling being worked, from freshly broken to kneaded through */
    const set = async (name, ...clay) => {
      const [map, shell, ...beds] = await Promise.all([get(`${name}.json`).then(r => r.json()), ...[name, ...clay].map(f => get(`${f}.wav`).then(async r => ctx.decodeAudioData(await r.arrayBuffer())))]), of = l => l.map(c => [shell, ...c]);
      const cracks = of(map.crack), opens = of(map.open || map.crack).filter(c => c[2] > 0.45); return { cracks, opens: opens.length ? opens : cracks, snaps: of(map.snap), clay: beds };
    };
    common = await set('shell', 'clay');
    if (OWN.includes('egg')) set('egg', 'egg-crunch', 'egg-knead').then(s => { own.egg = s; tone(); }, e => console.warn('The egg uses the shared recordings.', e));
  }
  const clip = ([b, at, len], when, gain, x, rate) => {
    if (!own[K.voice]) rate *= K.snap;
    const s = ctx.createBufferSource(), g = ctx.createGain(), p = ctx.createStereoPanner(); s.buffer = b; s.playbackRate.value = rate; g.gain.value = gain; p.pan.value = Math.max(-0.5, Math.min(0.5, x / 7));
    s.connect(g).connect(p).connect(shellBus); s.start(when, at, len); return { g: g.gain, gain, end: when + len / rate };
  };
  return {
    start,
    get running() { return ctx?.state === 'running'; },
    kind(k) { K = k; whole = null; tone(); }, calm(v) { calm = v; tone(); },
    /** The sound as a stream, for recording a clip. */
    stream() { if (!ctx) return null; if (!tap) { tap = ctx.createMediaStreamDestination(); out.connect(tap); const hush = ctx.createConstantSource(); hush.offset.value = 0; hush.connect(tap); hush.start(); } return tap.stream; },
    mute(v) { muted = v; if (out) out.gain.setTargetAtTime(v ? 0 : 1, ctx.currentTime, 0.02); },
    /** events: shell bonds that snapped. activity: how busily fingers move through the filling. x: where (cm). strain: a finger leaning on the shell. */
    play(events, activity, x = 0, strain = 0, touch = true, mixed = 0) {
      const { cracks, opens, snaps, clay } = own[K.voice] || common || {}; if (!clay) return;
      const now = ctx.currentTime;
      // a shell breaking open crackles on for a while; it stops if the fingers let go
      if (whole && !touch) { whole.g.setTargetAtTime(0, now, 0.04); whole = null; last = now; } else if (whole && now > whole.end) whole = null;
      if (Math.random() < strain * 0.8) events = [...events, { size: 0.05, energy: 0.2, x }];
      // a few clear snaps rather than a hail of them: the loudest first, never closer together than GAP
      for (const e of events.slice().sort((p, q) => (q.main ? 9 : q.energy * q.size) - (p.main ? 9 : p.energy * p.size)).slice(0, 2)) {
        if (e.main) { if (now - mainAt < (whole ? 0.3 : 0.14)) continue; mainAt = now; if (e.first) { whole = clip(pick(opens), now, 0.9, e.x, rnd(0.96, 1.04)); last = Math.min(whole.end, now + 0.45); continue; } last = now + 0.16; clip(pick(cracks), now, 0.85, e.x, rnd(0.95, 1.06)); continue; } // a recorded break already holds its own little snaps
        if (last - now > 0.05) continue;
        const when = Math.max(now, last + GAP * rnd(0.6, 1.6)); last = when; clip(pick(snaps), when, Math.min(0.55, 0.06 + 0.5 * e.energy * Math.sqrt(e.size)), e.x, rnd(0.92, 1.12));
      }
      // the filling: overlapping stretches of the recording, turned up and down with the fingers
      const loud = clayGain(activity) * K.rubGain, g = bus.gain; g.cancelScheduledValues(now); g.setTargetAtTime(loud, now, loud ? 0.03 : 0.06); g.setTargetAtTime(0, now + 0.2, 0.06); // fades by itself if frames stop coming
      if (loud && next < now + 0.12) {
        const len = rnd(0.7, 1.5), fade = 0.1, when = Math.max(now, next), s = ctx.createBufferSource(), v = ctx.createGain(), bed = clay[Math.min(clay.length - 1, Math.random() * 0.6 + mixed * 1.6 | 0)]; s.buffer = bed; s.playbackRate.value = rnd(0.9, 1.04) * (own[K.voice] ? 1.03 : K.rub);
        v.gain.setValueAtTime(0, when); v.gain.linearRampToValueAtTime(1, when + fade); v.gain.setValueAtTime(1, when + len - fade); v.gain.linearRampToValueAtTime(0, when + len);
        s.connect(v).connect(bus); s.start(when, Math.random() * Math.max(0, bed.duration - 1.8)); s.stop(when + len); next = when + len - fade;
      }
    },
  };
}

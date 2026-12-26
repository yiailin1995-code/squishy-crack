// Reads the hands for the slapping game. The same reader as tracker.worker.js, but helped along where a webcam in a living room lets it down: noise in the dark
// is averaged away first (calm.js), and a hand that is not found in the whole picture gets a second chance in a square cut out around it (look.js).
// It reads one hand only. Looking for a second one in every picture made each reading half as long again.
import { FilesetResolver, HandLandmarker } from '@mediapipe/tasks-vision';
import { createCalm, measure, noisy, DARK } from './calm.js';
import { createLook } from './look.js';

const WIDE = 640, DULL = 480, CALM = 320, CUT = 320; // dots across: the picture as it is read, the same when it is dark, when it is noisy too (the smaller, the more of the noise averages out: with 480 every third hand was not found, with 320 every fifth), and the square
const CHECK = 12; // how often a picture that was fine is measured again
let made; Object.defineProperty(self, 'ModuleFactory', { get: () => made, set: f => { if (f) made = f; } }); // the library throws this away after the first model, and there are two
const sheet = () => { const c = new OffscreenCanvas(1, 1), x = c.getContext('2d', { willReadFrequently: false }); return { c, x, size(w, h) { if (c.width !== w || c.height !== h) { c.width = w; c.height = h; } x.imageSmoothingQuality = 'medium'; return x; } }; }; // medium: every dot counts; low takes a few and leaves the noise in. Kept on the graphics chip: shrinking there and fetching the small picture takes 4 ms, fetching the big one 19
const page = sheet(), cut = sheet(), calm = createCalm(), look = createLook();
const blank = new OffscreenCanvas(64, 36); blank.getContext('2d').fillRect(0, 0, 64, 36);
let whole, close, count = 0, seen = { light: 128, noise: 0, gain: 1 }, dots = null, stamp = 0;

const pack = r => r.landmarks.map((l, i) => ({ image: l, world: r.worldLandmarks[i], side: r.handedness[i][0].categoryName }));
/** The picture as the reader gets it. */
function prepare(f) {
  const rough = noisy(seen), bad = rough || seen.gain > DARK, W = Math.min(f.width, rough ? CALM : bad ? DULL : WIDE), H = Math.round(f.height * W / f.width);
  const x = page.size(W, H); x.drawImage(f, 0, 0, W, H); if (!bad && count++ % CHECK) return page.c;
  const d = x.getImageData(0, 0, W, H), m = measure(d.data, W, H, dots), k = dots ? 0.2 : 1; dots = m.dots; m.noise *= WIDE / W; // a smaller picture has less noise, or it would be taken for a good one as soon as it is made smaller
  seen = bad ? { light: seen.light + (m.light - seen.light) * k, noise: seen.noise + (m.noise - seen.noise) * k, gain: seen.gain + (m.gain - seen.gain) * k } : m; // slowly, or the brightness flickers
  if (noisy(seen)) calm.run(d.data, W, H, seen.gain); else { calm.clear(); if (seen.gain > DARK) for (let i = 0; i < d.data.length; i++) if ((i & 3) !== 3) d.data[i] *= seen.gain; else return page.c; }
  x.putImageData(d, 0, 0); return page.c;
}
/** Look at a square of the picture only. */
function near(src, q, w, h) {
  const k = src.width / w; cut.size(CUT, CUT).drawImage(src, q.x * k, q.y * k, q.s * k, q.s * k, 0, 0, CUT, CUT);
  return pack(close.detect(cut.c)).map(a => ({ ...a, image: a.image.map(p => ({ x: (q.x + p.x * q.s) / w, y: (q.y + p.y * q.s) / h, z: p.z })) }));
}
onmessage = async ({ data }) => {
  if (data.type === 'init') {
    try {
      const files = await FilesetResolver.forVisionTasks(data.base, true);
      const make = (delegate, runningMode, numHands, find) => HandLandmarker.createFromOptions(files, { baseOptions: { modelAssetPath: `${data.base}/hand_landmarker.task`, delegate }, canvas: new OffscreenCanvas(1, 1), runningMode, numHands, minHandDetectionConfidence: find, minHandPresenceConfidence: 0.35, minTrackingConfidence: 0.35 });
      const both = async d => { whole = await make(d, 'VIDEO', 1, 0.35); close = await make(d, 'IMAGE', 1, 0.2); };
      let delegate = 'GPU'; try { await both('GPU'); } catch { delegate = 'CPU'; await both('CPU'); }
      whole.detectForVideo(blank, stamp = performance.now()); close.detect(blank); // the first run compiles shaders and can take seconds: get it over with while loading
      postMessage({ type: 'ready', delegate });
    } catch (e) { postMessage({ type: 'error', message: String(e?.message || e) }); }
    return;
  }
  if (data.type === 'clear') { look.clear(); calm.clear(); count = 0; dots = null; seen = { light: 128, noise: 0, gain: 1 }; return; }
  if (data.type === 'aim') { look.aim(data.on); return; }
  if (data.type === 'follow') { look.follow(data.time, data.x, data.y); return; }
  const t = performance.now(), { frame: f, time } = data, w = f.width, h = f.height;
  try {
    const src = prepare(f), prep = performance.now() - t, all = () => pack(whole.detectForVideo(src, stamp = Math.max(stamp + 1, time)));
    const r = look.read(time, w, h, data.moved, { whole: all, near: q => near(src, q, w, h), forget: () => whole.detectForVideo(blank, stamp += 1) }), found = r.hand ? [r.hand] : []; // with nothing to see it lets go, and looks for a hand anew
    postMessage({ type: 'hands', time, ms: performance.now() - t, w, h, image: found.map(a => a.image), world: found.map(a => a.world), side: found.map(a => a.side), near: r.near, other: r.other, prep, light: seen.light, noise: seen.noise });
  } catch (e) { postMessage({ type: 'hands', time, ms: 0, w, h, image: [], world: [], side: [], light: seen.light, noise: seen.noise, error: String(e) }); }
  f.close();
};

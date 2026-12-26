// The webcam: hands are read in a worker; meanwhile a tiny copy of each picture tells what moved, for when a hand is too fast to read.
import { createMotion, shrink } from './motion.js';

const LEAST = 33, W = 288, K = 3; // ms between two readings at best; width of the copy, which is made this much smaller again
export const PROBLEMS = { NotAllowedError: '鏡頭權限被拒絕。請在網址列旁允許鏡頭後再試，也可以先不用鏡頭玩。', NotFoundError: '找不到鏡頭，可以先不用鏡頭玩。', NotReadableError: '鏡頭正被其他程式使用，請關閉後再試。', Unsupported: '這個瀏覽器不支援鏡頭，可以先不用鏡頭玩。' };

export function createCamera(video, { onHands, onMotion }) {
  let worker, stream = null, busy = false, shot = 0, sent = 0, stamp = 0, began = 0, later = 0, see = createMotion(), moved = [];
  const small = document.createElement('canvas'); small.width = W; small.height = 162; const c = small.getContext('2d', { willReadFrequently: true });
  const load = () => worker ||= new Promise((ok, fail) => {
    const w = new Worker(new URL('./reader.worker.js', import.meta.url), { type: 'module' });
    w.onerror = e => fail(new Error(e.message || '手部辨識載入失敗'));
    w.onmessage = ({ data }) => { if (data.type === 'ready') ok(w); else if (data.type === 'error') fail(new Error(data.message)); else { busy = false; send(); if (stream) onHands(data, performance.now()); } };
    w.postMessage({ type: 'init', base: new URL(`${import.meta.env.BASE_URL}mediapipe`, location.href).href });
  });
  const next = () => video.requestVideoFrameCallback ? video.requestVideoFrameCallback(pump) : setTimeout(pump, 33);
  function pump(now, meta) {
    if (!stream) return;
    next(); const t = performance.now(), at = meta?.captureTime; shot = at > t - 300 && at <= t ? at : t; // when the picture was taken, if the browser says
    const H = Math.round(W * video.videoHeight / video.videoWidth) || 162; if (small.height !== H) small.height = H;
    c.imageSmoothingQuality = 'medium'; c.drawImage(video, 0, 0, W, H); const p = shrink(c.getImageData(0, 0, W, H).data, W, H, K), m = see(p.grey, p.w, p.h, p.tint); for (const q of m.spots) moved.push({ t: shot, x: q.x, y: q.y }); send(); onMotion(shot, m, video.videoWidth, video.videoHeight);
  }
  async function send() {
    if (!stream || busy || shot <= sent || video.readyState < 2) return;
    const wait = began + LEAST - performance.now(); if (wait > 1) { clearTimeout(later); later = setTimeout(send, wait); return; }
    busy = true; began = performance.now(); sent = shot; const time = stamp = Math.max(shot, stamp + 1);
    try { const frame = await createImageBitmap(video); (await worker).postMessage({ type: 'frame', frame, time, moved: moved.splice(0) }, [frame]); } catch { busy = false; }
  }
  return {
    get on() { return !!stream; },
    async start(tell) {
      try {
        if (!navigator.mediaDevices?.getUserMedia) throw Object.assign(new Error(), { name: 'Unsupported' });
        stream = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 60, min: 24 }, facingMode: 'user' }, audio: false }).catch(e => { if (e.name !== 'OverconstrainedError') throw e; return navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' }, audio: false }); });
        video.srcObject = stream; await video.play(); tell('正在載入手部辨識…'); (await load()).postMessage({ type: 'clear' }); see = createMotion(); moved = []; pump();
      } catch (e) { this.stop(); if (!PROBLEMS[e.name]) worker = null; throw new Error(PROBLEMS[e.name] || `手部辨識載入失敗：${e.message}`); }
    },
    /** The player is being shown where to hold the hand, or not any more. */
    aim(on) { worker?.then(w => w.postMessage({ type: 'aim', on }), () => {}); },
    /** The hand that plays is at (x, y) of the picture, 0…1, though it was not read there. */
    follow(time, x, y) { worker?.then(w => w.postMessage({ type: 'follow', time, x, y }), () => {}); },
    stop() { stream?.getTracks().forEach(t => t.stop()); stream = null; video.srcObject = null; clearTimeout(later); },
  };
}

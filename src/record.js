// One tap records a short upright clip of the toy, with its sound: the picture is copied from the stage into a 9:16 frame.
// Only the 3D picture is copied. The webcam image never enters a clip.
const W = 720, H = 1280, WIDEST = 0.8; // widest the picture may be (width over height), so a drawn-out lump still fits
export const LONGEST = 15; // s
const TYPES = ['video/mp4;codecs=avc1.42E01F,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];

/** Which part of a w×h picture to copy, centred on x, and where it goes in the upright frame. */
export function frameOf(w, h, x) {
  const a = Math.min(WIDEST, Math.max(W / H, w / h)), sw = Math.min(w, h * a), sh = sw / a, dh = W / a;
  return { sx: Math.min(w - sw, Math.max(0, x - sw / 2)), sy: (h - sh) / 2, sw, sh, dy: (H - dh) / 2, dh };
}

export function createRecorder(stage) {
  const type = globalThis.MediaRecorder && stage.captureStream ? TYPES.find(t => MediaRecorder.isTypeSupported(t)) : null;
  const canvas = document.createElement('canvas'); canvas.width = W; canvas.height = H; const c = canvas.getContext('2d', { alpha: false });
  let rec = null, began = 0, focus = null, done = null;
  const self = {
    supported: !!type, get on() { return !!rec; }, get left() { return rec ? Math.max(0, LONGEST - (performance.now() - began) / 1000) : 0; },
    /** sound: a MediaStream or null. Resolves with the finished clip. */
    start(sound) {
      if (rec) return done;
      const stream = canvas.captureStream(30), parts = []; sound?.getAudioTracks().forEach(t => stream.addTrack(t));
      focus = null; const r = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 6e6, audioBitsPerSecond: 128e3 });
      done = new Promise((ok, fail) => {
        r.ondataavailable = e => { if (e.data.size) parts.push(e.data); };
        const end = () => { stream.getVideoTracks().forEach(t => t.stop()); rec = null; }; // the sound track belongs to the page and stays open
        r.onstop = () => { end(); const mime = type.split(';')[0]; if (parts.length) ok({ blob: new Blob(parts, { type: mime }), ext: mime === 'video/mp4' ? 'mp4' : 'webm' }); else fail(new Error('沒有錄到畫面')); };
        r.onerror = e => { end(); fail(e.error || new Error('錄影中斷')); };
      });
      r.start(); rec = r; began = performance.now(); return done;
    },
    stop() { if (rec?.state === 'recording') rec.stop(); },
    /** Call straight after the stage was drawn. x: where the toy is, 0…1 across the stage. */
    draw(x, title, note) {
      if (!rec) return; if (self.left <= 0) { self.stop(); return; }
      const w = stage.width, h = stage.height; focus = focus === null ? x : focus + (x - focus) * 0.08;
      const f = frameOf(w, h, focus * w); c.fillStyle = '#0b0d15'; c.fillRect(0, 0, W, H);
      c.drawImage(stage, f.sx, f.sy, f.sw, f.sh, 0, f.dy, W, f.dh);
      if (f.dy > 20) for (const [y, to] of [[f.dy, 1], [f.dy + f.dh, -1]]) { const g = c.createLinearGradient(0, y, 0, y + to * 110); g.addColorStop(0, '#0b0d15'); g.addColorStop(1, 'rgba(11,13,21,0)'); c.fillStyle = g; c.fillRect(0, to > 0 ? y - 1 : y - 110, W, 111); }
      const font = '"PingFang TC","Noto Sans TC","Microsoft JhengHei",system-ui,sans-serif'; c.textAlign = 'center'; c.shadowColor = 'rgba(0,0,0,.6)'; c.shadowBlur = 14;
      c.fillStyle = '#f1e9da'; c.font = `600 60px ${font}`; c.fillText(title, W / 2, 130); c.fillStyle = '#cfc8bb'; c.font = `400 32px ${font}`; c.fillText(note, W / 2, 182); c.shadowBlur = 0; c.shadowColor = 'transparent';
    },
  };
  return self;
}

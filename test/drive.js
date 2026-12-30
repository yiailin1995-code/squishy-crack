// Dev helper, run in the page: const D = await (await import('/test/drive.js')).drive(); plays camera mode with made-up, noisy hands.
import { startPose } from '../src/controls.js';
export async function drive(noise = 0.25) {
  const A = window.__app; let clock;
  A.setMode('camera'); document.body.classList.add('playing'); A.S.setBudget(0.9e6); await A.makeGhosts(); A.setPhase('guide'); A.manual = true; clock = performance.now();
  const run = async (n, f, on = ['right', 'left']) => {
    let act = 0, ev = 0;
    for (let i = 0; i < n; i++) {
      const o = f(i / n);
      if (o && i % 2 === 0) {
        const r = { w: 640, h: 480, time: clock - 60, image: [], world: [], side: [] }, j = () => (Math.random() - 0.5) * noise;
        for (const s of on) {
          const m = s === 'right' ? 1 : -1, c = o.close || 0, p = startPose(m), mid = p[4].clone().lerp(p[8], 0.5); p[4].lerp(mid, c * 0.95); p[8].lerp(mid, c * 0.95);
          r.image.push(p.map(q => ({ x: 0.5 - (q.x + j() + m * (11 + (o.dx || 0))) * 11 / 640, y: 0.5 - (q.y + j() - 5 + (o.dy || 0)) * 11 / 480 }))); r.world.push(p.map(q => ({ x: -q.x / 100, y: -q.y / 100, z: -(q.z + j() * 3) / 100 }))); r.side.push('Left');
        }
        A.cam.feed(r, clock);
      }
      clock += 1000 / 60; await A.tick(1); if (A.last) { act += A.last.activity; ev += A.last.events.length; }
    }
    return { act: +(act / n).toFixed(2), ev, broken: +A.last.broken.toFixed(2) };
  };
  const D = {
    run, start: () => run(140, () => ({})), squeeze: (n = 50, dx = 0) => run(n, u => ({ close: u, dx: u * dx })), hold: (n, dx = 0) => run(n, () => ({ close: 1, dx })), release: async () => { await run(35, u => ({ close: 1 - u })); await run(45, () => ({})); },
    /** Careless hands: squeeze, then haul the lump about, hands apart and together, over and over. */
    wild: (n = 240) => run(n, u => { const t = u * n / 60; return { close: Math.min(1, Math.max(0, 0.65 + 0.75 * Math.sin(t * 3.1))), dx: 5 * Math.sin(t * 2.3), dy: 4 * Math.sin(t * 1.7) }; }),
    /** Small movements with the fingers nearly closed, as in real kneading. How closed: real fingers never read as 0. */
    knead: (n = 120, from = 0.75, to = 0.95) => run(n, u => ({ close: from + (to - from) * (0.5 - 0.5 * Math.cos(u * n / 60 * 7)) })),
    gap: s => +A.hands[s].J[4].distanceTo(A.hands[s].J[8]).toFixed(2),
    async turn(x, y) { A.turn(x, y); await run(50, () => ({})); },
    /** Close-ups of the block from four sides, hands hidden, as one picture on the page. */
    async sheet(sides = [0, 1, 2, 3]) {
      const { S } = A, b = S.block, q0 = b.quaternion.clone(), vis = [A.hands.left.group, A.hands.right.group], was = vis.map(g => g.visible), cv = document.createElement('canvas'); cv.width = 1200; cv.height = 900;
      vis.forEach(g => { g.visible = false; }); const c = cv.getContext('2d'), z = S.camera.zoom; S.camera.zoom = 1.5; S.camera.updateProjectionMatrix(); const V = S.camera.position.constructor, Q = b.quaternion.constructor;
      const p0 = b.position.clone(); b.position.set(0, 0.7, 0);
      sides.forEach((s, i) => { b.quaternion.copy(q0).premultiply(new Q().setFromAxisAngle(s < 3 ? new V(0, 1, 0) : new V(1, 0, 0), s < 3 ? s * 1.9 : 1.57)); b.updateMatrixWorld(true); S.render(); const g = S.renderer.domElement, h = g.height, w = h * 4 / 3; c.drawImage(g, (g.width - w) / 2, 0, w, h, (i % 2) * 600, (i >> 1) * 450, 600, 450); });
      b.quaternion.copy(q0); b.position.copy(p0); S.camera.zoom = z; S.camera.updateProjectionMatrix(); vis.forEach((g, i) => { g.visible = was[i]; });
      document.getElementById('sheet')?.remove(); cv.id = 'sheet'; cv.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;object-fit:contain;background:#000;z-index:99'; document.body.append(cv);
    },
    clear() { document.getElementById('sheet')?.remove(); },
  };
  return (window.D = D);
}
/** Pretend fingers on the screen. const F = (await import('/test/drive.js')).fingers(); x, y in cm from the toy's resting place, y up. */
export function fingers() {
  const A = window.__app, cv = document.getElementById('stage'), Vec = A.origin.constructor, down = new Set(); A.manual = true;
  const px = (x, y) => { const p = new Vec(x, y, 1).project(A.S.camera), r = cv.getBoundingClientRect(); return { clientX: r.left + (p.x + 1) / 2 * r.width, clientY: r.top + (1 - p.y) / 2 * r.height }; };
  const send = (type, id, x, y) => cv.dispatchEvent(new PointerEvent(type, { ...px(x, y), pointerId: id, pointerType: 'touch', isPrimary: id === 1, bubbles: true, cancelable: true }));
  const real = cv.setPointerCapture; cv.setPointerCapture = () => {}; // pretend pointers cannot be captured
  const F = {
    /** n frames; at(u) gives where each finger is, u running 0…1: [[x, y], …] or null for one that is up. */
    async run(n, at) {
      let act = 0, snaps = 0, ms = 0, peak = 0;
      for (let i = 0; i < n; i++) {
        (at ? at(n > 1 ? i / (n - 1) : 1) : []).forEach((p, k) => { const id = k + 1; if (p) { send(down.has(id) ? 'pointermove' : 'pointerdown', id, ...p); down.add(id); } else if (down.delete(id)) send('pointerup', id, 0, 0); });
        await A.tick(1); const l = A.last; if (l) { act += l.activity; snaps += l.events.length; ms += l.ms; peak = Math.max(peak, l.ms); }
      }
      return { act: +(act / n).toFixed(2), snaps, broken: +(A.last?.broken ?? 0).toFixed(2), pulled: +(A.last?.pulled ?? 0).toFixed(2), ms: +(ms / n).toFixed(1), peak: +peak.toFixed(1) };
    },
    async up(n = 0) { for (const id of [...down]) { send('pointerup', id, 0, 0); down.delete(id); } return n ? F.run(n) : null; },
    end() { cv.setPointerCapture = real; A.manual = false; },
    /** Pictures of what fn does, side by side on the page: shots [[label, fn], …] */
    async strip(shots, cols = 3) {
      const g = A.S.renderer.domElement, w = 400, h = Math.round(w * 1.1), rows = Math.ceil(shots.length / cols), out = document.createElement('canvas'); out.width = w * cols; out.height = h * rows; const c = out.getContext('2d'), log = [];
      for (const [i, [label, fn]] of shots.entries()) {
        log.push([label, await fn()]); A.S.render(); const sw = g.width, sh = sw * 1.1, x = (i % cols) * w, y = (i / cols | 0) * h; c.drawImage(g, 0, Math.max(0, (g.height - sh) / 2), sw, sh, x, y, w, h);
        for (const f of A.touch.state.tips) if (f) { const q = px(f.p[0] + A.origin.x, f.p[1] + A.origin.y), r = cv.getBoundingClientRect(), k = w / r.width; c.beginPath(); c.arc(x + q.clientX * k, y + (q.clientY - r.height / 2) * k + h / 2, 0.7 * w / 8.4, 0, 7); c.strokeStyle = '#0af'; c.lineWidth = 2; c.stroke(); }
        c.fillStyle = '#fff'; c.font = '18px system-ui'; c.fillText(label, x + 10, y + 24);
      }
      document.getElementById('sheet')?.remove(); out.id = 'sheet'; out.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;object-fit:contain;background:#000;z-index:99'; document.body.append(out); return log;
    },
  };
  return (window.F = F);
}

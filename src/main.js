import * as THREE from 'three';
import './style.css';
import { createScene, PLATE, PLATE_N, BED } from './scene.js';
import { built, loadHand } from './hand.js';
import models from 'virtual:models';
import { createAudio } from './audio.js';
import { KINDS, ORDER } from './kinds.js';
import { breath } from './breath.js';
import { createRecorder } from './record.js';
import { createPace } from './pace.js';
import { createPointer, createCameraHands, startPose } from './controls.js';
import { createTouch } from './touch.js';
import { createJiggle } from './jiggle.js';

const $ = id => document.getElementById(id), V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const TOUCH = matchMedia('(pointer: coarse)').matches, S = createScene($('stage')), LITE = import.meta.env.MODE === 'artifact', audio = createAudio(import.meta.env.BASE_URL), pointer = createPointer($('stage'), S.camera), touch = createTouch($('stage'), S.camera, TOUCH), jiggle = createJiggle(), cam = createCameraHands(), pace = createPace();
const sim = new Worker(new URL('./sim.worker.js', import.meta.url), { type: 'module' });
let mode = 'pointer', seed = 1, busy = true, failed = null, last = null, pendingDt = 0, epoch = 0, muted = false, kind = 'classic';
const clip = createRecorder($('stage')); let calm = false, calmTime = 0, mood = 0;
// Listen from the start: the worker is often up before the hands have loaded (the await below), and a message nobody listens for is lost.
sim.onmessage = ({ data }) => { if (data.type === 'ready') busy = false; }; sim.onerror = e => { failed = e; };
const origin = V(), stats = { sim: 0, track: 0, fps: 60, rate: 0, gap: 100, delay: 80 };

Object.assign(built, models);
if (LITE) { document.body.classList.add('lite'); $('mouse').classList.add('main'); $('mouse').textContent = '開始捏'; document.querySelector('#intro p').textContent = '外殼脆，裡面軟。按住把它捏開，再往外拖把內餡拉長。'; document.querySelector('#intro small').textContent = '用滑鼠或手指玩，建議打開聲音。'; }
if (TOUCH) { document.body.classList.add('touch'); if (!LITE) { $('mouse').textContent = '開始捏'; $('camera').textContent = '改用鏡頭'; $('mouse').className = 'main'; $('camera').className = ''; $('camera').before($('mouse')); document.querySelector('#intro p').textContent = '外殼脆，裡面軟。手指直接按在螢幕上捏。'; document.querySelector('#intro small').textContent = '建議打開聲音。也可以用鏡頭隔空捏，畫面只在你的裝置上辨識，不會上傳。'; } }
S.newShell(seed);
// Real fingers on the screen need no hands in the picture, so there they are not even loaded until the camera or a mouse is used.
const hands = {}; let handed = null;
const needHands = () => handed ||= Promise.all(['right', 'left'].map(async s => { const h = await loadHand(s, S.skin, S.nail, S.sleeve); hands[s] = h; h.group.visible = false; S.scene.add(h.group); }));
let bare = false;
function setBare(v) { if (bare === v) return; bare = v; document.body.classList.toggle('bare', v); touch.drop(); jiggle.reset(); S.spread(0); S.sit(v ? 'touch' : 'hands'); if (!v) needHands(); }
if (TOUCH) setBare(true); else await needHands();
addEventListener('pointerdown', e => { if (mode === 'pointer') setBare(TOUCH || e.pointerType !== 'mouse'); }, true); // a laptop can have both: go by what is touching it now
// In a mirror your right hand is on the right but looks like a left hand, so camera play swaps the models.
const model = s => hands[mode === 'camera' ? (s === 'right' ? 'left' : 'right') : s];
const ghosts = {}; let phase = 'guide', alone = 0;
async function makeGhosts() {
  if (ghosts.right) return;
  for (const s of ['right', 'left']) { const mat = S.ghost(), h = await loadHand(s === 'right' ? 'left' : 'right', mat, mat, mat); h.group.traverse(o => { o.castShadow = o.receiveShadow = false; if (o.isMesh && !o.isSkinnedMesh) o.visible = false; }); h.mat = mat; h.group.visible = false; ghosts[s] = h; S.scene.add(h.group); }
  const c = createCameraHands(); for (const s of ['right', 'left']) { const m = s === 'right' ? 1 : -1; c.hands[s].lm = startPose(m); c.hands[s].center.set(m * 5, -2.9, 0); }
  c.begin(['right', 'left']); for (let i = 0; i < 80; i++) c.play(['right', 'left'], s => ghosts[s], 1 / 60, true);
  for (const s of ['right', 'left']) ghosts[s].commit();
}
const GUIDE = { none: '舉起手，讓鏡頭看到拇指和食指', turn: '轉一下手，讓鏡頭同時看到兩個指尖', wide: '拇指和食指張開一點', solo: '很好，另一隻手也可以一起來', hold: '很好，保持一下' };

sim.onerror = e => say(`模擬啟動失敗：${e.message || '請重新整理'}`); if (failed) sim.onerror(failed);
sim.onmessage = ({ data }) => {
  if (data.type === 'ready') { busy = false; return; }
  busy = false; if (data.epoch !== undefined && data.epoch !== epoch) return;
  last = data; S.update(data); audio.play(data.events, data.activity, data.stirX, strain(data.load), data.touch, data.mixed); stats.sim += (data.ms - stats.sim) * 0.1;
  feel(data);
  document.body.classList.toggle('done', !KINDS[kind].bare && (data.broken > 0.85 || data.mixed > 0.95)); // nothing left to crack: point out the button for a fresh one
  if (data.broken > 0.02) {
    stretched ||= data.pulled > 1; gathered ||= stretched && data.pulled < 0.5;
    const tip = squeezed || calm ? '' : data.broken > 0.4 && !stretched && KINDS[kind].pull > 0.5 ? (mode === 'camera' ? '兩手捏緊，再往左右拉，可以把內餡拉長' : TOUCH ? '按住往外拖，可以把它拉長' : '按住再往旁邊拖，可以把內餡拉長') : stretched && !gathered ? (mode === 'camera' ? '捏緊往中間靠，可以推回一團' : TOUCH ? '換個方向再拉一次，或兩指捏合，捏成一團' : '按住一端往中間拖，可以推回一團') : !turned && !TOUCH ? '按方向鍵或右上角按鈕，可以把它轉到別的面' : '';
    $('hint').classList.toggle('gone', !tip); if (tip) $('hint').textContent = tip;
  }
};

/** What goes with a break besides its sound: powder, and a tap in the hand on phones that can. */
let buzzed = 0;
function feel({ events, activity, touch: touched }) {
  const main = events.some(e => e.main), K = KINDS[kind];
  if (TOUCH && navigator.vibrate && navigator.userActivation?.hasBeenActive && touched && !muted && performance.now() - buzzed > (main ? 60 : 160)) { const ms = main ? (calm ? 8 : 18) : events.some(e => !e.tick && e.energy > 0.25) ? 5 : 0; if (ms) { navigator.vibrate(ms); buzzed = performance.now(); } }
  if (K.dust && squeezed && (main || Math.random() < activity * 0.35 * K.dust)) for (const p of bare ? touch.state.tips.filter(Boolean).map(t => V(...t.p).add(origin)) : ['right', 'left'].map(model).filter(H => H?.group.visible).map(H => H.tip(0))) S.puff(p, Math.ceil((main ? 28 : 3) * K.dust));
}
// the shell creaks a little while a finger leans harder on it, just before it gives
let loads = []; const strain = l => { let s = 0; l.forEach((v, i) => { s += Math.max(0, v - (loads[i] || 0)); }); loads = l; return s; };
// ---------- turning the block to another face ----------
const turnQ = new THREE.Quaternion(), goalQ = new THREE.Quaternion(); let size = KINDS[kind].shape.half, squeezed = false, turned = false, stretched = false, gathered = false;
const turning = () => turnQ.angleTo(goalQ) > 0.08;
/** x: +1 right, -1 left · y: +1 up, -1 down. The face you see moves that way. Not while something is stuck in it. */
function turn(x, y) {
  if (!playing() || turning()) return;
  if (squeezed) { say('先鬆開手指，再轉面'); return; }
  goalQ.premultiply(new THREE.Quaternion().setFromAxisAngle(x ? V(0, 1, 0) : V(1, 0, 0), (x || -y) * Math.PI / 2)).normalize();
  const H = KINDS[kind].shape.half, c = [V(H[0]), V(0, H[1]), V(0, 0, H[2])].map(v => v.applyQuaternion(goalQ)); size = Object.assign(['x', 'y', 'z'].map(a => c.reduce((s, v) => s + Math.abs(v[a]), 0)), { p: H.p });
  turned = true; $('hint').classList.add('gone');
}
const playing = () => document.body.classList.contains('playing') && !$('clip').open;
/** How the toy is turned now. On the plate it lies as the plate does and leans towards the fingers. */
const lieQ = new THREE.Quaternion(), leanQ = new THREE.Quaternion(), euler = new THREE.Euler();
function lie() { if (!bare || mode !== 'pointer') return turnQ; return lieQ.setFromUnitVectors(V(0, 0, 1), PLATE_N).multiply(turnQ).premultiply(leanQ.setFromEuler(euler.set(-jiggle.y, jiggle.x, 0))); }
// ---------- frame ----------
let prev = performance.now(), slow = 0;
let manual = false;
function loop(now) { requestAnimationFrame(loop); if (manual || (mode === 'camera' && !(S.idle && pace.due(now)))) return; frame(now); }
function frame(now) {
  const dt = Math.min((now - prev) / 1000, 0.1); prev = now; pendingDt += dt;
  stats.fps += (1 / Math.max(dt, 1e-3) - stats.fps) * 0.05;
  if (mode === 'pointer' && document.visibilityState === 'visible') { slow = dt >= 0.1 ? 0 : dt > 0.028 ? slow + 1 : Math.max(0, slow - 0.5); if (slow > 50 && S.quality > 0.55) { S.setQuality(S.quality - 0.15); slow = 0; } }

  turnQ.slerp(goalQ, 1 - Math.exp(-dt * 13)); if (turnQ.angleTo(goalQ) < 0.01) turnQ.copy(goalQ);
  const info = {}, t = now / 1000, long = last?.across ? last.pulled : 0; let rays = [], key, pull = null, grip = null, fingers = null;
  if (mode === 'pointer' && bare) {
    const f = touch.update(dt, { H: size, origin, last, neck: KINDS[kind].grip, soft: KINDS[kind].drag }), K = KINDS[kind];
    grip = f.grip; squeezed = f.count > 0; fingers = f.tips;
    origin.lerp(V(f.shift.x, f.shift.y, 0).addScaledVector(PLATE_N, (f.count || !last?.low ? size[2] : Math.min(size[2], last.low)) - BED), 1 - Math.exp(-dt * (f.count ? 30 : 9)));
    const give = K.bare ? 1 : 0.25 + 0.75 * Math.min(1, (last?.broken || 0) * 2); jiggle.update(dt, f.press * give, f.lean, K); S.spread(jiggle.spread); // a whole shell holds it stiff
    for (const s in ghosts) ghosts[s].group.visible = false; for (const s in hands) hands[s].group.visible = false;
  } else if (mode === 'pointer') {
    origin.lerp(playing() ? V(0, Math.sin(t * 1.1) * 0.05, 0) : V(0, -1.2, -3.6), 1 - Math.exp(-dt * 8));
    pointer.update(dt, size, long); pull = pointer.state.pull; squeezed = pointer.state.press > 0.12;
    for (const s in ghosts) ghosts[s].group.visible = false;
    if (hands.left && hands.right) for (const s of ['right', 'left']) { info[s] = { press: [0], ...pointer.apply(hands[s], s === 'right' ? 1 : -1, origin, t) }; hands[s].group.visible = playing(); }
  } else {
    const on = ['right', 'left'].filter(s => cam.visible(s, now));
    on.forEach(s => cam.predict(s, now));
    if (phase === 'guide') {
      const g = cam.guide(now, dt); $('guide-text').textContent = GUIDE[g.step]; $('guide-bar').style.transform = `scaleX(${g.progress})`;
      for (const s of ['right', 'left']) if (ghosts[s]) { const u = ghosts[s].mat.uniforms.k; u.value += ((g.ok[s] ? 1 : 0) - u.value) * (1 - Math.exp(-dt * 10)); }
      if (g.progress >= 1) startPlay(on);
    } else { alone = on.length ? 0 : alone + dt; if (alone > 6) setPhase('guide'); }
    for (const s of ['right', 'left']) { if (ghosts[s]) ghosts[s].group.visible = phase === 'guide'; model(s).group.visible = phase === 'live' && on.includes(s); }
    const plan = on.length ? cam.play(on, model, dt, phase === 'live', size, last) : null; rays = plan?.rays || []; key = plan?.key; pull = plan?.pull ?? null; if (plan) Object.assign(info, plan.info);
    squeezed = Object.values(info).some(i => i.e > 0.2);
    const to = phase === 'guide' ? V() : plan ? plan.home : V(0, -1, -2.6);
    if (plan && phase === 'live') origin.lerp(to, 1 - Math.exp(-dt * 40)); else origin.lerp(to, 1 - Math.exp(-dt * 6));
    const lost = on.length === 2 && ['right', 'left'].find(s => cam.lost(s, now));
    $('dots').textContent = lost ? `暫時看不到${lost === 'right' ? '右' : '左'}手，先用另一隻手帶` : on.length === 2 ? '雙手都看到了' : on.length ? '只看到一隻手' : '沒看到手';
  }

  // contact: hold fingertips on the solid shell, then solve the finger to match
  const tips = [], caps = [], pads = [], thumbs = [], solid = !turning() && (mode === 'pointer' || phase === 'live'); // corners swing past the fingers while it turns
  if (fingers) { if (solid) tips.push(...fingers); } else if (hands.left && hands.right) ['right', 'left'].forEach((s, h) => {
    const H = model(s), on = !!info[s] && H.group.visible, press = on ? info[s].press : [];
    for (let k = 0; k < 5; k++) tips.push(on && solid && (mode === 'pointer' || k < 2) ? { p: H.tip(k).sub(origin).toArray(), r: k ? 0.62 : 0.74, press: press.includes(k), deep: mode === 'camera' && press.includes(k) ? info[s].deep : 0, limit: mode === 'camera' ? 1.35 : 0.8, force: mode === 'camera' ? 1 : 1.5 } : null);
    if (!on) return;
    if (last) for (let k = 0; k < 5; k++) { const o = last.offs[h * 5 + k]; if (o && Math.hypot(...o) > 0.01) { const to = H.J[k * 4 + 4].clone().add(V(...o)); if (mode === 'camera' && k < 2) H.bend(k, to); else H.reach(k, to, 4); } }
    for (const k of press) thumbs.push(H.J[k * 4 + 3], H.J[k * 4 + 4]);
    H.commit(); if (solid) H.capsules(caps, origin, info[s].stick, mode === 'camera' ? 2 : 5); if (solid && mode === 'camera') { const ax = V(0, 0, info[s].deep / 2), up = info[s].dir, c = V(0, 0, -info[s].deep / 2); H.pads(caps, origin.clone().sub(c), [[0, up.clone().negate(), ax, 0.74, info[s].hold[0]], [1, up, ax, 0.62, info[s].hold[1]]], info[s].pull, info[s].mid); pads.push(caps.slice(-20)); }
    if (solid && mode === 'pointer') H.pads(caps, origin, [[0, V(0, 0, 1), V(0, 0.5, 0), 0.74]], 0);
  });
  // side by side, the two hands press as one broad surface, so no ridge is left standing between them
  if (pads.length > 1 && long < 0.5) for (const d of [0, 10]) for (const t of [0, 0.33, 0.67, 1]) {
    for (const p of pads) for (let k = 0; k < 4; k++) caps.push(p[d + k] + (p[d + 4 + k] - p[d + k]) * t);
    caps.push(0, 0);
  }
  S.block.position.copy(origin); if (last) S.block.quaternion.fromArray(last.turn); else S.block.quaternion.copy(lie());
  if (!busy) {
    busy = true;
    sim.postMessage({ type: 'frame', epoch, dt: pendingDt, origin: origin.toArray(), turn: lie().toArray(), floor: bare && mode === 'pointer' ? size[2] : 0, calm, pull, grip, stick: !!fingers, fold: turning(), rays, key, rub: Object.values(info).reduce((a, i) => Math.max(a, i.rub || 0), 0), plate: PLATE, tips, colliders: new Float32Array(caps) }); pendingDt = 0;
  }
  const to = calm ? 1 : 0; if (mood !== to) { mood = Math.abs(to - mood) < 0.004 ? to : mood + (to - mood) * (1 - Math.exp(-dt * 1.6)); S.mood(mood); }
  if (calm && (mode === 'pointer' || phase === 'live')) breathe(dt);
  S.drift(dt); S.contact(thumbs); S.render();
  if (clip.on) { clip.draw(S.block.position.clone().project(S.camera).x / 2 + 0.5, '捏捏樂', KINDS[kind].name); const left = `停止 ${Math.ceil(clip.left)}`; if ($('record').textContent !== left) $('record').textContent = left; }
}
requestAnimationFrame(loop);

// ---------- camera ----------
let tracker, stream, video = $('video'), tracking = false;
function startTracker() {
  return tracker ||= new Promise((ok, fail) => {
    const w = new Worker(new URL('./tracker.worker.js', import.meta.url), { type: 'module' });
    w.onerror = e => fail(new Error(e.message || '手部辨識載入失敗'));
    w.onmessage = ({ data }) => {
      if (data.type === 'ready') { stats.delegate = data.delegate; ok(w); } else if (data.type === 'error') fail(new Error(data.message));
      else {
        tracking = false; send(); // a newer camera frame may be waiting already
        const n = performance.now(), since = Math.min(n - (stats.at || 0), 2000), k = 1 - Math.exp(-since / 1000); stats.at = n; // averaged over about a second
        stats.track += (data.ms - stats.track) * k; stats.gap += (since - stats.gap) * k; stats.rate = 1000 / stats.gap; stats.delay += (n - data.time - stats.delay) * k;
        cam.feed(data, n); drawPreview(data); if (mode === 'camera' && document.visibilityState === 'visible' && pace.reading(data.ms, n)) S.setBudget(pace.px);
      }
    };
    w.postMessage({ type: 'init', base: new URL(`${import.meta.env.BASE_URL}mediapipe`, location.href).href });
  });
}
// Read the newest camera frame as soon as the last one is done; frames that arrive in between are skipped.
// No more than about 20 a second: more would only heat the machine, and a hot laptop slows everything down.
const LEAST = 45; let shot = 0, sent = 0, stamp = 0, began = 0, later = 0; // when the newest frame was taken, and the last one sent
const nextFrame = () => video.requestVideoFrameCallback ? video.requestVideoFrameCallback(pump) : setTimeout(pump, 33);
function pump(now = performance.now(), meta) {
  if (!stream) return;
  nextFrame(); const t = performance.now(), c = meta?.captureTime; shot = c > t - 300 && c <= t ? c : t; send();
}
async function send() {
  if (!stream || tracking || shot <= sent || video.readyState < 2) return;
  const wait = began + LEAST - performance.now(); if (wait > 1) { clearTimeout(later); later = setTimeout(send, wait); return; }
  tracking = true; began = performance.now(); sent = shot; const time = stamp = Math.max(shot, stamp + 1);
  try { const frame = await createImageBitmap(video); (await tracker).postMessage({ type: 'frame', frame, time }, [frame]); } catch { tracking = false; }
}
setInterval(() => { if (mode === 'camera') $('perf').textContent = `辨識每秒 ${Math.round(stats.rate)} 次，延遲 ${Math.round(stats.delay)} 毫秒，畫面每秒 ${Math.round(stats.fps)} 格`; }, 500);
async function useCamera() {
  const b = $('camera'); b.disabled = true; b.textContent = '正在準備鏡頭…';
  try {
    const loaded = needHands();
    if (!navigator.mediaDevices?.getUserMedia) throw Object.assign(new Error(), { name: 'Unsupported' });
    stream = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 30 }, facingMode: 'user' }, audio: false });
    video.srcObject = stream; await video.play();
    b.textContent = '正在載入手部辨識…'; await startTracker(); await loaded;
    setBare(false); mode = 'camera'; document.body.dataset.mode = 'camera'; pace.reset(); S.setBudget(pace.px); await makeGhosts(); enter(); setPhase('guide'); pump();
  } catch (e) {
    stopCamera();
    const tool = TOUCH ? '手指' : '滑鼠';
    say({ NotAllowedError: `鏡頭權限被拒絕。請在瀏覽器裡允許鏡頭後再試，或先用${tool}玩。`, NotFoundError: `找不到鏡頭，可以先用${tool}玩。`, NotReadableError: '鏡頭正被其他程式使用，請關閉後再試。', Unsupported: `這個瀏覽器不支援鏡頭，可以先用${tool}玩。` }[e.name] || `手部辨識載入失敗：${e.message}`);
  }
  b.disabled = false; b.textContent = TOUCH ? '改用鏡頭' : '開啟鏡頭';
}
function stopCamera() { stream?.getTracks().forEach(t => t.stop()); stream = null; S.setBudget(2.0e6); mode = 'pointer'; document.body.dataset.mode = 'pointer'; if (TOUCH) setBare(true); }
const pc = $('preview').getContext('2d');
const LINKS = [[1, 2, 3, 4], [5, 6, 7, 8]]; // only the two fingers that matter
function drawPreview(d) {
  const c = pc.canvas, w = c.width, h = c.height; pc.setTransform(-1, 0, 0, 1, w, 0); pc.drawImage(video, 0, 0, w, h);
  pc.strokeStyle = '#fff'; pc.lineWidth = 2; pc.lineJoin = 'round';
  for (const l of d.image) for (const k of LINKS) { pc.beginPath(); k.forEach((i, n) => pc[n ? 'lineTo' : 'moveTo'](l[i].x * w, l[i].y * h)); pc.stroke(); }
  pc.fillStyle = '#8fe0a4'; for (const l of d.image) for (const i of [4, 8]) { pc.beginPath(); pc.arc(l[i].x * w, l[i].y * h, 6, 0, 7); pc.fill(); }
}

// ---------- interface ----------
function say(text) { const n = $('note'); n.textContent = text; n.hidden = false; clearTimeout(say.t); say.t = setTimeout(() => { n.hidden = true; }, 7000); }
function setPhase(p) { phase = p; document.body.dataset.phase = p; alone = 0; if (p === 'guide') { cam.state = null; cam.hint = null; } }
function startPlay(on) { cam.begin(on); setPhase('live'); $('hint').classList.remove('gone'); $('hint').textContent = '拇指和食指慢慢捏緊'; }
// ---------- calm mode ----------
const STILL = matchMedia('(prefers-reduced-motion: reduce)');
function breathe(dt) {
  calmTime += dt; const b = breath(calmTime), text = b.out ? '吐氣，慢慢捏緊' : '吸氣，慢慢放開', n = b.count ? `已經呼吸 ${b.count} 次` : '跟著圓圈的節奏就好';
  $('ring').style.transform = `scale(${STILL.matches ? 0.8 : 0.55 + 0.45 * b.open})`; $('ring').style.opacity = 0.45 + 0.55 * b.open;
  if ($('breath-text').textContent !== text) $('breath-text').textContent = text; if ($('breath-count').textContent !== n) $('breath-count').textContent = n;
}
function setCalm(v) { calm = v; calmTime = 0; document.body.classList.toggle('calm', v); $('calm').textContent = v ? '結束解壓' : '解壓模式'; audio.calm(v); }
$('skip').onclick = () => startPlay(['right', 'left'].filter(s => cam.visible(s, performance.now())));
function enter() {
  $('note').hidden = true;
  document.body.classList.add('playing'); $('hint').classList.remove('gone');
  $('hint').textContent = mode === 'camera' ? '' : TOUCH ? '用兩根手指從兩邊夾住它，慢慢捏緊' : '按住往下壓，壓住往外拖會拉長，往中間拖會收回';
}
function fresh() { turnQ.identity(); goalQ.identity(); size = KINDS[kind].shape.half; seed++; epoch++; last = null; S.newShell(seed, kind); audio.kind(KINDS[kind]); sim.postMessage({ type: 'reset', seed, kind }); }
function choose(id) { if (!id) return; kind = id; for (const b of $('kinds').children) { const on = b.dataset.kind === id; b.setAttribute('aria-pressed', on); if (on) b.scrollIntoView({ block: 'nearest', inline: 'nearest' }); } fresh(); }
for (const id of ORDER) { const b = document.createElement('button'), dot = document.createElement('i'); dot.style.background = `#${KINDS[id].shell.color.toString(16).padStart(6, '0')}`; b.append(dot, KINDS[id].name); b.dataset.kind = id; b.title = KINDS[id].note; b.setAttribute('aria-pressed', id === kind); b.onclick = () => choose(id); $('kinds').append(b); }
$('camera').onclick = () => { audio.start(); useCamera(); };
$('mouse').onclick = () => { audio.start(); enter(); };
$('new').onclick = fresh;
$('switch').onclick = () => { audio.start(); if (mode === 'camera') { stopCamera(); enter(); } else useCamera(); };
$('sound').onclick = e => { muted = !muted; audio.start(); audio.mute(muted); e.currentTarget.textContent = muted ? '開啟聲音' : '靜音'; };
$('calm').onclick = () => { audio.start(); setCalm(!calm); };
$('stage').addEventListener('pointerup', () => audio.start()); // phones only let sound begin when a finger lifts
// ---------- a clip to keep or share ----------
let clipUrl = null, clipFile = null;
$('record').hidden = LITE || !clip.supported;
$('record').onclick = async () => {
  if (clip.on) { clip.stop(); return; }
  audio.start();
  try {
    document.body.classList.add('recording'); const { blob, ext } = await clip.start(audio.stream());
    clipFile = new File([blob], `捏捏樂-${KINDS[kind].name}.${ext}`, { type: blob.type }); clipUrl = URL.createObjectURL(blob);
    $('clip-video').src = clipUrl; $('clip-save').href = clipUrl; $('clip-save').download = clipFile.name; $('clip-share').hidden = !navigator.canShare?.({ files: [clipFile] }); $('clip').showModal(); $('clip-video').play().catch(() => {});
  } catch (e) { say(`錄影失敗：${e.message || '請再試一次'}`); }
  document.body.classList.remove('recording'); $('record').textContent = '錄影';
};
$('clip-share').onclick = () => navigator.share({ files: [clipFile], title: '捏捏樂' }).catch(e => { if (e.name !== 'AbortError') say('這裡沒辦法直接分享，請先儲存影片。'); });
$('clip-close').onclick = () => $('clip').close();
$('clip').addEventListener('close', () => { $('clip-video').pause(); $('clip-video').removeAttribute('src'); $('clip-video').load(); const old = clipUrl; setTimeout(() => URL.revokeObjectURL(old), 60000); clipUrl = clipFile = null; }); // a save may still be reading it
document.addEventListener('visibilitychange', () => { if (document.hidden) clip.stop(); });
$('stage').addEventListener('pointerdown', e => { audio.start(); if (playing() && !calm) { const id = S.pick(e.clientX, e.clientY); if (id && id !== kind) choose(id); } if (!document.body.classList.contains('playing')) enter(); });
$('turn-x').onclick = () => turn(1, 0); $('turn-y').onclick = () => turn(0, 1);
addEventListener('keydown', e => { const d = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key]; if (d && playing() && !e.repeat) { e.preventDefault(); turn(...d); } });
addEventListener('keydown', e => { if (e.metaKey || e.ctrlKey || e.altKey || !playing()) return; if (e.key === 'r') fresh(); else if (e.key === 'Escape' && calm) setCalm(false); else if (!calm && ORDER[e.key - 1]) choose(ORDER[e.key - 1]); });
if (import.meta.env.DEV) window.__app = {
  /** Advance n frames of 1/60 s regardless of tab visibility, waiting for physics each time. */
  async tick(n) { manual = true; for (let i = 0; i < n; i++) { const t0 = performance.now(); while (busy && performance.now() - t0 < 2000) await new Promise(r => { const c = new MessageChannel(); c.port1.onmessage = r; c.port2.postMessage(0); }); frame(prev + 1000 / 60); } }, set manual(v) { manual = v; prev = performance.now(); }, S, stats, clip, audio, choose, setCalm, get kind() { return kind; }, cam, pace, hands, pointer, touch, jiggle, setBare, needHands, origin, startTracker, get last() { return last; }, turn, get size() { return size; }, makeGhosts, setPhase, startPlay, get phase() { return phase; }, setMode(m) { mode = m; document.body.dataset.mode = m; } };

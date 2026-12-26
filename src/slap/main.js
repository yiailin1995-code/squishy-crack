import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import './slap.css';
import { loadHand } from '../hand.js';
import { createPace } from '../pace.js';
import { createFace, clay } from './face.js';
import { createSound } from './sound.js';
import { createCamera } from './camera.js';
import { createAim, drawHand, SPOT } from './place.js';
import { createHands, createSwing, gradeOf, CHEEK, POINTER } from './swing.js';
import { FOES } from './foes.js';
import { createGame, beats, clockOf, syllables, mouthAt, GAMES, RUSH } from './game.js';

const $ = id => document.getElementById(id), V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), clamp = THREE.MathUtils.clamp;
const STILL = matchMedia('(prefers-reduced-motion: reduce)'), TOUCH = matchMedia('(pointer: coarse)').matches;
let mode = 'pointer', playing = false, muted = false;

// ---------- stage ----------
const canvas = $('stage'), renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.9; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(25, 1, 10, 260);
const room = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.05).texture; scene.add(new THREE.HemisphereLight(0xf4f8ff, 0xb08a68, 2.3));
const key = new THREE.DirectionalLight(0xfff0dc, 2.9); key.position.set(-22, 34, 40); key.castShadow = true; key.shadow.mapSize.set(1024, 1024); Object.assign(key.shadow.camera, { left: -26, right: 26, top: 26, bottom: -26, near: 10, far: 110 }); key.shadow.bias = -0.0008; key.shadow.normalBias = 0.16; key.shadow.radius = 5;
const rim = new THREE.DirectionalLight(0x8fe3ff, 1.5); rim.position.set(26, 14, -22); scene.add(key, rim);
const floor = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), new THREE.ShadowMaterial({ opacity: 0.3, color: 0x04181c })); floor.rotation.x = -Math.PI / 2; floor.position.y = -21.6; floor.receiveShadow = true; scene.add(floor);
const face = createFace(FOES[0].look); scene.add(face.group); for (const m of face.shiny) { m.envMap = room; m.envMapIntensity = 0.45; } // only what shines mirrors the room: it costs a lot per dot

const SHARP = 1.8e6; let budget = SHARP, eye = V(), aside = 1;
function resize() {
  const w = canvas.clientWidth || innerWidth, h = canvas.clientHeight || innerHeight, a = w / h; renderer.setPixelRatio(Math.min(devicePixelRatio, 1.6, Math.sqrt(budget / (w * h)))); renderer.setSize(w, h, false);
  const high = Math.max(43.5, 31 / a), d = high / 2 / Math.tan(camera.fov * Math.PI / 360); eye.set(0, a < 0.8 ? -3 : 1.5, d); // on an upright phone the words need the lower part
  camera.aspect = a; camera.updateProjectionMatrix();
}
addEventListener('resize', resize); resize();
const gl = renderer.getContext(); let fence = null, asked = 0;
/** Has the graphics chip finished the last picture? Queueing another behind it would keep the hand reader waiting. */
function idle() { if (fence && gl.clientWaitSync(fence, 0, 0) === gl.TIMEOUT_EXPIRED && performance.now() - asked < 300) return false; if (fence) gl.deleteSync(fence); fence = null; return true; }

// ---------- hands: white clay gloves ----------
const glove = clay(0xf3ece0, { rough: 0.7 }), cuff = clay(0xc8402b, { side: THREE.DoubleSide }), none = new THREE.MeshBasicMaterial({ visible: false });
const gloves = Object.fromEntries(await Promise.all(['right', 'left'].map(async s => { const h = await loadHand(s, glove, none, cuff); h.group.visible = false; scene.add(h.group); return [s, h]; })));
/** An open hand, fingers along f, palm facing p. The hand model only takes directions from this. */
function openHand(f, p, right = true) {
  const s = V().crossVectors(f, p).multiplyScalar(right ? 1 : -1).normalize(), at = (a, b, c = 0) => V().addScaledVector(f, a).addScaledVector(s, b).addScaledVector(p, c), L = [at(0, 0), at(2.6, 2.4, 0.6), at(5, 4.2, 1), at(7.4, 5.2, 1.1), at(9.4, 5.8, 1.1)];
  for (const [b, a] of [[2.5, 0.12], [0.6, 0.03], [-1.2, -0.06], [-2.8, -0.16]]) for (let j = 0; j < 4; j++) L.push(at(9 + j * 2.6, b + a * j * 2.6, j * j * 0.16));
  return L;
}
const DIM = 40, GRAINY = 9.5; // a picture darker than this, 0…255, or noisier, is hard to read hands from
const SCALE = 0.62; // the camera sees more room than the scene shows
/** Where a hand at p (cm in front of the camera) belongs in the scene. Passing the face, it swings round the front of it. */
function place(p, out) { const x = p.x * SCALE, over = 1 - THREE.MathUtils.smoothstep(Math.abs(x), 6.5, 13); return out.set(x, clamp(p.y * 0.5 - 1.5, -13, 11), Math.max(5.5 + over * 9, mode === 'camera' ? Math.min(20, 6 + (p.z - 45) * 0.3) : 5.5)); }

// ---------- the two ways to slap ----------
const hands = createHands({ one: true }), mouse = { swing: createSwing(POINTER), pts: null, right: 1, seen: -1e9 }, views = new Map();
const cast = new THREE.Raycaster(), plane = new THREE.Plane(V(0, 0, 1), -5), hitAt = V();
const point = e => { const r = canvas.getBoundingClientRect(); cast.setFromCamera({ x: (e.clientX - r.left) / r.width * 2 - 1, y: 1 - (e.clientY - r.top) / r.height * 2 }, camera); return cast.ray.intersectPlane(plane, hitAt) && { x: hitAt.x / SCALE, y: (hitAt.y + 1.5) / 0.5 * 0.6, z: 60 }; };
canvas.addEventListener('pointermove', e => { if (mode !== 'pointer' || !playing || (e.pointerType === 'touch' && !e.isPrimary)) return; const p = point(e); if (!p) return; mouse.seen = performance.now(); land(mouse.swing.feed(mouse.seen, p), mouse); });
canvas.addEventListener('pointerdown', e => { sound.start(); if (e.pointerType === 'touch' && e.isPrimary) mouse.swing.clear(); });
canvas.addEventListener('pointerenter', () => mouse.swing.clear());
canvas.addEventListener('pointerup', () => sound.start()); // phones only let sound begin when a finger lifts
const cam = createCamera($('video'), {
  onHands(d, now) { for (const h of hands.feed(d)) land(h, h.slot); almost(hands.missed(), now); if (aim) { goal = aim.feed(now, d.image[0], d.w, d.h); if (goal.k >= 1) ready(true); } preview(d); stats.ms += (d.ms - stats.ms) * 0.1; stats.late += (now - d.time - stats.late) * 0.1; stats.light = d.light; stats.noise = d.noise; if (!dim()) lit = now; if (document.visibilityState === 'visible' && pace.reading(d.ms, now)) { budget = pace.px; resize(); } },
  onMotion(t, m, w, h) { for (const hit of hands.feedBlur(t, m, w, h)) { if (hit.dot) cam.follow(t, hit.dot.x, hit.dot.y); land(hit, hit.slot); } },
});
const stats = { ms: 0, late: 0, light: 128, noise: 0 }, pace = createPace(), sound = createSound();

// ---------- a slap ----------
const kept = { get(k) { try { return Number(localStorage.getItem(`slap-${k}`)) || 0; } catch { return 0; } }, set(k, v) { try { localStorage.setItem(`slap-${k}`, v); } catch { /* private browsing */ } } };
const best = { camera: kept.get('best-camera'), pointer: kept.get('best-pointer') }, game = createGame(FOES); // a mouse and an arm are not the same game, so each has its own best
let stop = 0, slow = 0, shake = 0, punch = 0, lean = 0, lastHit = -1e9, foe = FOES[0], told = false; const bits = createBits(), pow = createPow();
function land(hit, from) {
  const now = performance.now(); if (!hit || !playing || now - lastHit < 120) return; lastHit = now; if (aim) ready(); // no need to be shown any more
  const p = (hit.power / 100) ** 0.75, big = hit.power >= 70, cut = chat.on, away = face.away, r = away ? game.chase(hit.power, hit.side, now) : game.hit(hit.power, hit.side, now, cut); // high marks are rare, but a fair slap should still look like one
  if (r?.fresh) begin(game.kind, false);
  const at = face.hit(hit.side, p, hit.push), view = views.get(from); if (away) { face.juggle(hit.side, p); at.set(clamp(at.x, -24, 24), clamp(at.y, -14, 20), at.z); } face.update(0.03, gaze, 0); // already bent out of shape when the picture freezes
  if (view) { view.stuck = V(at.x + hit.side * 1.2, at.y - 3, at.z + 1.5); }
  if (!away) hush(true); sound.slap(p, hit.side); sound.cry(p, foe.voice); stop = 0.03 + 0.09 * p; slow = big ? 0.28 : 0; if (!STILL.matches) { shake = p * p; punch = p; lean = hit.side * p; }
  bits.burst(at, hit.side, Math.round(4 + 34 * p * p), foe.look.skin); if (hit.power >= 45) bits.burst(face.mouth(), hit.side, Math.round(16 * p), 0xd8f1f5, 0.5); if (hit.power >= 78) { const t = face.loseTooth(); if (t) { bits.tooth(t, hit.side); sound.tooth(); } } pow.show(at, p);
  if (TOUCH && !muted && navigator.vibrate) navigator.vibrate(Math.round(8 + 40 * p));
  $('tip').classList.add('gone'); if (!away) answer(hit.power); if (!r) { shout(gradeOf(hit.power), '', p, hit.side, big); return; } // the game is over: this one is just for fun
  const record = hit.power > best[mode]; if (record) { best[mode] = hit.power; kept.set(`best-${mode}`, hit.power); }
  $('power').textContent = hit.power; $('speed').textContent = `${mode === 'camera' ? `手速約每秒 ${(hit.speed / 100).toFixed(1)} 公尺` : `速度 ${Math.min(100, Math.round(hit.speed / POINTER.top * 100))}%`}\n${hit.push ? '推進' : '蓄力'} ${Math.round(hit.travel * 100)}%${game.kind === 'free' ? '' : `，${game.kind === 'rush' ? '得分' : '傷害'} ${r.damage}`}`; $('last').hidden = false; $('last').dataset.grade = gradeOf(hit.power);
  shout(r.ko ? '打飛了' : gradeOf(hit.power), r.note, r.ko ? 1 : p, hit.side, big || r.ko, cut); showBest(record); board();
  if (r.ko) { slow = 0.45; chat.wait = 1e9; sound.bell(); const next = FOES[(FOES.indexOf(foe) + 1) % FOES.length]; swap(next, hit.side, p); if (game.over) setTimeout(() => { if (game.over) finish(); }, 1100); else setTimeout(() => talk(foe.out, true), 120); }
}
/** A slap that did not count: say why, or it looks as if nobody was watching. */
const WHY = { slow: '再揮快一點', back: '手先收回來一點，再打下一下', high: '手太高了，低一點', low: '手太低了，高一點' }; let said = -1e9;
function almost(why, now) { if (!why || !playing || aim || now - lastHit < 500 || now - said < 1500) return; said = now; shout('差一點', WHY[why], 0, 0, false); }
/** The head goes flying and another one drops in. side 0: it just hops off. */
function swap(next, side = 0, p = 0.5) {
  hush(true); chat.wait = 1e9; coming = { foe: next, won: !!side };
  face.launch(side, p, { get look() { return coming.foe.look; }, onWear() { hush(); foe = coming.foe; if (coming.won && !game.over) game.next(); board(); }, onLand() { sound.boing(); talk(game.over ? '好了，我認輸。' : foe.first); board(); if (game.kind === 'rounds' && !game.over && foe !== FOES[game.foe]) swap(FOES[game.foe]); } });
}
let coming = null; // the next head, while the last one is in the air
function showBest(fresh = false) { $('best').textContent = best[mode] || '–'; $('best').classList.toggle('fresh', fresh); }
function shout(text, note, p, side, big, cut = false) {
  const w = document.createElement('b'); w.textContent = text; if (note) { const i = document.createElement('i'); i.textContent = note; if (cut) i.className = 'cut'; w.append(i); }
  w.style.fontSize = `calc(clamp(2.4rem, 7.5vw, 7rem) * ${0.55 + 0.6 * p})`; if (big) w.className = 'hard'; $('words').replaceChildren(w); const tilt = side * -7;
  const a = w.animate(STILL.matches ? [{ opacity: 1 }, { opacity: 1, offset: 0.7 }, { opacity: 0 }] : [{ transform: `rotate(${tilt * 2.2}deg) scale(${1.5 + p})`, opacity: 0 }, { transform: `rotate(${tilt}deg) scale(1)`, opacity: 1, offset: 0.1, easing: 'cubic-bezier(.2,.9,.3,1)' }, { transform: `rotate(${tilt}deg) scale(1.03)`, opacity: 1, offset: 0.72 }, { transform: `rotate(${tilt}deg) scale(1.05)`, opacity: 0 }], { duration: 700 + 700 * p, fill: 'forwards' });
  a.onfinish = () => w.remove();
}
/** Whatever flies off: crumbs of clay, spit, teeth. */
function createBits() {
  const N = 160, pos = new Float32Array(N * 3), v = Array.from({ length: N }, () => null), m = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.42, 1), new THREE.MeshStandardMaterial({ roughness: 0.55 }), N), M = new THREE.Matrix4(), off = new THREE.Matrix4().makeScale(0, 0, 0), tint = new THREE.Color(); let next = 0;
  for (let i = 0; i < N; i++) { m.setMatrixAt(i, off); m.setColorAt(i, tint); } m.castShadow = true; m.frustumCulled = false; scene.add(m);
  const teeth = [0, 1].map(() => { const t = new THREE.Mesh(new THREE.CapsuleGeometry(0.62, 0.6, 4, 14).scale(1.05, 1, 0.6), new THREE.MeshStandardMaterial({ color: 0xfff8ea, roughness: 0.28 })); t.visible = false; t.castShadow = true; scene.add(t); return { t, v: V(), n: 0 }; }), FLOOR = floor.position.y + 0.5; let turn = 0;
  return {
    burst(at, side, n, color, size = 1) { tint.set(color); for (; n > 0; n--) { const i = next++ % N, r = () => Math.random() - 0.5; pos.set([at.x + r() * 4 * size, at.y + r() * 4 * size, at.z + r() * 2], i * 3); m.setColorAt(i, tint); v[i] = { x: -side * Math.random() * 30 / size + r() * 34, y: 10 + Math.random() * 34, z: 6 + Math.random() * 26, s: (0.35 + Math.random() * 0.8) * size }; } m.instanceColor.needsUpdate = true; },
    tooth(at, side) { const q = teeth[turn++ % 2]; q.t.position.copy(at); q.t.visible = true; q.v.set(-side * (12 + Math.random() * 10), 30, 26); q.n = 0; },
    update(dt) {
      let any = false; v.forEach((q, i) => { if (!q) return; any = true; q.y -= 120 * dt; pos[i * 3] += q.x * dt; pos[i * 3 + 1] += q.y * dt; pos[i * 3 + 2] += q.z * dt; if (pos[i * 3 + 1] < -30) { v[i] = null; m.setMatrixAt(i, off); return; } m.setMatrixAt(i, M.makeScale(q.s, q.s * 0.8, q.s).setPosition(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2])); }); if (any) m.instanceMatrix.needsUpdate = true;
      for (const q of teeth) if (q.t.visible) { q.v.y -= 130 * dt; q.t.position.addScaledVector(q.v, dt); q.t.rotation.x += q.v.z * dt * 0.7; q.t.rotation.z -= q.v.x * dt * 0.7; if (q.t.position.y < FLOOR && q.v.y < 0) { q.t.position.y = FLOOR; q.v.y *= -0.45; q.v.x *= 0.6; q.v.z *= 0.5; if (++q.n > 5) q.v.set(0, 0, 0); } if (q.n > 5 && (q.t.userData.t = (q.t.userData.t || 0) + dt) > 3) { q.t.visible = false; q.t.userData.t = 0; } }
    },
  };
}
/** The burst where the hand lands: there for a few pictures, like in a comic. */
function createPow() {
  const s = new THREE.Shape(), T = 22; for (let i = 0; i < T; i++) { const a = i / T * Math.PI * 2, r = i % 2 ? 0.62 + 0.08 * Math.sin(i * 5) : 1 + 0.28 * Math.sin(i * 2.3); s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); }
  const make = (c, z) => { const m = new THREE.Mesh(new THREE.ShapeGeometry(s), new THREE.MeshBasicMaterial({ color: c, transparent: true, depthTest: false, toneMapped: false })); m.renderOrder = z; m.visible = false; scene.add(m); return m; }, a = make(0xe0482c, 8), b = make(0xfbf1dc, 9); let t = 9, size = 0;
  return {
    show(at, p) { if (p < 0.3 || STILL.matches) return; t = 0; size = 2 + 4.6 * p * p; const r = Math.random() * 6; for (const m of [a, b]) { m.position.set(at.x * 1.12, at.y, at.z + 4); m.rotation.z = r; } },
    update(dt) { t += dt; const k = t / 0.14, on = k < 1; a.visible = b.visible = on; if (!on) return; const g = size * (0.55 + 0.6 * Math.sqrt(k)); a.scale.setScalar(g); b.scale.setScalar(g * (0.78 - 0.5 * k)); a.material.opacity = b.material.opacity = 1 - k ** 3; },
  };
}

// ---------- he talks back ----------
const chat = { on: false, line: null, text: '', t: 0, wait: 2.5, tone: 'idle', bags: new Map() };
/** One of his lines for this mood; none comes twice before all have been said. */
function pick(tone) { const list = foe[tone]; let bag = chat.bags.get(list); if (!bag?.length) { bag = list.map((_, i) => i).sort(() => Math.random() - 0.5); if (list.length > 1 && list[bag.at(-1)] === chat.text) bag.unshift(bag.pop()); chat.bags.set(list, bag); } return list[bag.pop()]; }
function talk(text, away = false) {
  if (!playing || (face.away && !away)) return; const n = $('talk'), v = views.get(mode === 'camera' ? hands.hand : mouse); Object.assign(chat, { on: !away, line: syllables(text), text, t: 0 }); sound.speak(chat.line, foe.voice);
  n.className = v?.on && v.at.x > 0 ? 'left' : ''; words(away ? text.length : 0); n.hidden = false; if (away) setTimeout(() => { if (!chat.on) n.hidden = true; }, 900); // beside the head, away from the hand
}
/** The words he has not got to yet are there but not seen, so that the lines do not jump. */
function words(to) { if (words.to === to && words.of === chat.text) return; words.to = to; words.of = chat.text; const s = document.createElement('span'); s.textContent = chat.text.slice(to); $('talk').replaceChildren(chat.text.slice(0, to), s); }
/** cut: he was hit in the middle of it. */
function hush(cut = false) { sound.hush(); face.chat = 0; if (chat.on && cut) { const n = $('talk'); n.textContent = `${chat.text.slice(0, words.to).replace(/[，。！？…]+$/, '')}——`; words.of = null; n.classList.add('cut'); setTimeout(() => { if (!chat.on) n.hidden = true; }, 420); } else $('talk').hidden = true; chat.on = false; }
/** After a slap he may have something to say about it, once he has come round. */
function answer(power) { chat.wait = 3 + Math.random() * 2.5; chat.tone = 'idle'; if (Math.random() < 0.42) { chat.tone = power < 28 ? 'weak' : power < 62 ? 'fair' : 'hard'; chat.wait = 0.45 + power / 60 + Math.random() * 0.5; } }
function chatter(dt) {
  if (chat.on) {
    chat.t += dt; const last = chat.line.list.filter(a => a.at <= chat.t).at(-1), list = [...chat.text]; let to = last ? last.i + 1 : 0; while (to < list.length && to && /[，。！？、…]/.test(list[to])) to++;
    words(list.slice(0, to).join('').length); face.chat = mouthAt(chat.line, chat.t) * 0.85; if (chat.t > chat.line.length + 0.75) { hush(); chat.wait = 3.2 + Math.random() * 3; chat.tone = 'idle'; } return;
  }
  if (!playing || face.away || game.over || (chat.wait -= dt) > 0) return; talk(pick(chat.tone));
  if (!told && game.n > 1 && game.kind !== 'free') { told = true; tip('趁他說話的時候打，算 1.5 倍'); }
}

// ---------- the game ----------
const ABOUT = { rounds: '五個對手，把他們一個個打飛。', rush: '三十秒內打出最高分，打第一下才開始計時。', free: '沒有時間，也沒有輸贏。' };
/** fresh: false if a slap has started it, which already counts. */
function begin(kind, fresh = true) {
  if (fresh) game.start(kind); kept.set('game', Object.keys(GAMES).indexOf(kind)); document.body.dataset.game = kind; $('result').hidden = true; $('last').hidden = true; told = false; lastTick = 0; for (const b of document.querySelectorAll('.games button')) b.setAttribute('aria-pressed', b.dataset.game === kind); for (const n of document.querySelectorAll('.about')) n.textContent = ABOUT[kind];
  if (fresh && playing) { hush(); chat.wait = 1.2; if (kind === 'rounds') { if (face.away) coming = { foe: FOES[0], won: false }; else if (foe !== FOES[0]) swap(FOES[0]); } } board();
}
let lastTick = 0;
function board() {
  const left = Math.ceil(RUSH - game.time); $('name').textContent = foe.name; $('count').textContent = game.n; $('left').textContent = game.kind === 'rounds' ? `${FOES.indexOf(foe) + 1} / ${FOES.length}` : game.kind === 'rush' ? `${left} 秒` : '';
  const k = game.kind === 'rush' ? 1 - game.time / RUSH : face.away || game.over ? game.over && !face.away ? 1 : 0 : game.hp / foe.hp; $('hp-now').style.transform = $('hp-late').style.transform = `scaleX(${k.toFixed(3)})`; $('foe').classList.toggle('low', game.kind === 'rush' ? left <= 5 : k < 0.3);
  $('mark-name').textContent = game.kind === 'rush' ? '得分' : '時間'; $('mark').textContent = game.kind === 'rush' ? game.sum : clockOf(game.time);
}
function finish() {
  const rush = game.kind === 'rush', now = rush ? game.sum : Math.round(game.time * 10) / 10, key = `${game.kind}-${mode}`, old = kept.get(key), record = beats(game.kind, now, old); if (record) kept.set(key, now);
  $('title').textContent = rush ? `${now} 分` : '全部打飛'; $('facts').textContent = `${rush ? '三十秒' : `用了 ${clockOf(now)}，`}打了 ${game.n} 下，最大力 ${game.top}`; $('record').textContent = record ? old ? '新紀錄！' : '' : `最佳紀錄 ${rush ? `${old} 分` : clockOf(old)}`; $('how').textContent = '或停一下，再打他一巴掌就重來';
  board(); $('result').hidden = false; $('last').hidden = true; sound.cheer(); if (rush) { hush(); chat.wait = 1e9; setTimeout(() => { if (game.over) talk('時間到，手痠了吧？'); }, 900); }
}

// ---------- frame ----------
let prev = performance.now(), manual = false, clock = 0; const gaze = V(0, 0, 40), REST = V(4, 3, 40);
function show(from, model, now, dt) {
  const view = views.get(from) || views.set(from, { at: V(30, 0, 8), on: false, stuck: null, pts: null, model }).get(from), s = mode === 'camera' ? hands.shown(from, now) : from.swing.state(now);
  if (!s || !playing) { view.on = false; if (view.model) view.model.group.visible = false; return null; }
  if (view.model !== model) { if (view.model) view.model.group.visible = false; view.model = model; }
  const to = place(s, V()); if (view.stuck) { if (stop > 0) to.copy(view.stuck); else view.stuck = null; }
  view.at.lerp(to, view.on ? 1 - Math.exp(-dt * (view.stuck ? 90 : 38)) : 1);
  let L; if (from.pts) { const k = view.on && view.pts ? 1 - Math.exp(-dt * 26) : 1; view.pts ||= from.pts.map(() => V()); view.pts.forEach((q, i) => q.lerp(tmp.fromArray(from.pts[i]), k)); L = view.pts; } else { const lean = clamp(s.x / 26, -1, 1); L = openHand(V(-0.16 - 0.24 * lean, 0.86, -0.46).normalize(), V(-0.86, -0.02, -0.5 - 0.1 * lean).normalize()); }
  view.on = true; model.pose(L); const palm = tmp.set(0, 0, 0); for (const i of [0, 5, 9, 13, 17]) palm.addScaledVector(model.J[i], 0.2); model.shift(palm.negate().add(view.at)); model.commit(); model.group.visible = true; return s;
}
const tmp = V();
function frame(now) {
  const late = Math.max(0, now - prev) / 1000, real = Math.min(late, 0.1); prev = now; clock += real;
  if (mode === 'camera' && playing) for (const h of hands.update(now)) land(h, h.slot);
  let dt = real; if (stop > 0) { stop -= real; dt = 0; } else if (slow > 0) { slow -= real; dt = real * 0.35; }
  const seen = []; for (const g of Object.values(gloves)) g.group.visible = false;
  if (mode === 'camera') { const s = hands.hand, q = s && show(s, gloves[s.right >= 0 ? 'right' : 'left'], now, real); if (q) seen.push({ q, at: views.get(s).at }); }
  else { if (now - mouse.seen < 900 || !TOUCH) { const b = now - mouse.seen > 100 && playing ? mouse.swing.state(mouse.seen + 1) : null; const q = b ? rest(b, real) : show(mouse, gloves.right, now, real); if (q) seen.push({ q, at: views.get(mouse).at }); } }
  const near = seen.sort((a, b) => b.q.threat - a.q.threat)[0]; gaze.copy(near ? near.at : REST); if (!near) gaze.x += Math.sin(clock * 0.7) * 14;
  sound.wind(playing && stop <= 0 ? Math.max(0, ...seen.map(a => a.q.speed)) * (mode === 'camera' ? 1 : 0.5) : 0);
  if (playing) { if (game.tick(Math.min(late, 1), !face.away)) finish(); else if (game.going && !game.over) { board(); const left = Math.ceil(RUSH - game.time); if (game.kind === 'rush' && left <= 5 && left !== lastTick) { lastTick = left; sound.tick(left === 1); } } if (!aim) chatter(real); }
  face.update(dt, gaze, near ? near.q.threat : 0); bits.update(dt); pow.update(real); shake *= Math.exp(-real * 7); punch *= Math.exp(-real * (stop > 0 ? 1 : 6)); lean *= Math.exp(-real * 8);
  camera.position.copy(eye).add(tmp.set(Math.sin(clock * 71) * shake * 1.5, Math.cos(clock * 83) * shake * 1.2, -eye.z * 0.09 * punch)); camera.lookAt(camera.position.x * 0.6, eye.y - 3.5 + 1.6 * punch, 0); camera.rotateZ(lean * 0.05);
  if (aside > 0) { if (playing) aside = STILL.matches || aside < 0.005 ? 0 : aside * Math.exp(-real * 6); const w = canvas.clientWidth, h = canvas.clientHeight; if (aside > 0) camera.setViewOffset(w, h, w > h * 0.8 ? -aside * Math.min(w * 0.24, h * 0.34) : 0, w > h * 0.8 ? 0 : aside * h * 0.12, w, h); else camera.clearViewOffset(); } // beside the words of the first page, or above them
  renderer.render(scene, camera); if (fence) gl.deleteSync(fence); fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); asked = performance.now(); gl.flush(); tell(near?.q);
}
/** A mouse that stops sends nothing: the hand stays where it is, at rest. */
function rest(b, dt) { const s = mouse.swing; const q = { ...b, speed: 0, threat: b.charge * 0.7 }; const keep = { swing: { state: () => q }, pts: null }; const view = views.get(mouse); if (view) views.set(keep, view); const r = show(keep, gloves.right, 0, dt); views.delete(keep); void s; return r; }
let since = 0, count = 0;
/** Without the camera: if the picture cannot keep up, draw fewer dots. */
function keepUp(now) { if (now - since > 4000 || !document.hasFocus()) { // a page out of sight is slowed down by the browser: that says nothing
  since = now; count = 0; return; } count++; if (now - since < 1500) return; const fps = count / (now - since) * 1000; since = now; count = 0; if (fps < 45 && budget > 5e5) { budget *= 0.65; resize(); } }
function loop(now) { requestAnimationFrame(loop); if (manual || (mode === 'camera' && !(idle() && pace.due(now)))) return; if (mode === 'pointer') keepUp(now); frame(now); }

// ---------- words on the page ----------
let lit = 0; const dim = () => stats.light < DIM || stats.noise > GRAINY; // when there was last enough light to see a hand by
function tell(q) {
  if (!playing) return; const k = q ? q.charge : 0; $('charge-bar').style.transform = `scaleX(${k.toFixed(3)})`; $('charge').classList.toggle('full', k > 0.85);
  if (mode !== 'camera') return; const cm = q ? Math.round(q.z / 5) * 5 : 0;
  const now = performance.now(), dark = now - lit > 1500; if (q) had = now; lost = !q && now - had > 1200 && !hands.outside(now);
  if (aim) { const text = dark && !goal.k ? '開燈，或讓光照到手' : goal.say || '還沒看到手'; if ($('state').textContent !== text) $('state').textContent = text; return; }
  const out = q ? null : hands.outside(now); // drawn back out of the picture is fine
  const text = !q ? out === 'back' ? '把手收回來，才能打下一下' : dark ? '開燈，或讓光照到手，會準很多' : out ? '手在畫面外，可以直接揮進來' : '把手舉到上面的手形裡' : q.z < 32 ? '太近了，往後退一點，小心打到螢幕' : q.back ? '把手收回來，才能打下一下' : q.z > 130 ? '靠近一點會更準' : k < 0.3 && Math.abs(q.x) < CHEEK + 4 ? '把手往旁邊拉開' : k > 0.85 ? '揮過去' : '再拉開一點會更大力'; if ($('state').textContent !== text) $('state').textContent = text; $('state').classList.toggle('warn', !!q && q.z < 32);
  const far = (q ? `手離鏡頭約 ${cm} 公分` : out && !dark ? '手在畫面外' : '沒看到手') + (dark ? '，光線太暗' : ''); if ($('far').textContent !== far) $('far').textContent = far;
}
// ---------- where to hold the hand ----------
let aim = null, goal = { k: 0, side: 0, say: '' }, had = 0, lost = false; const spare = document.createElement('canvas'), veil = document.createElement('canvas');
/** With the camera a game starts by showing where the hand is seen best. */
function guide() { aim = createAim(); goal = { k: 0, side: 0, say: '' }; $('preview').width = 800; document.body.classList.add('aiming'); cam.aim(true); }
function ready(done = false) { if (!aim) return; if (done && goal?.side) hands.begin(goal.side); aim = null; had = performance.now(); $('preview').width = 400; document.body.classList.remove('aiming'); cam.aim(false); chat.wait = 1.2; if (done) sound.tick(true); }
/** The drawn hands in the small picture: both, or only the one on the side where the player holds a hand. */
function outline(w, h) {
  const v = veil.getContext('2d'), both = [1, -1].filter(s => goal.side !== -s), draw = (g, s, colour, fill) => drawHand(g, spare, w * (0.5 + s * SPOT.x), h * SPOT.y, SPOT.tall * Math.min(w, h), s, colour, fill); if (veil.width !== w || veil.height !== h) { veil.width = w; veil.height = h; }
  v.globalCompositeOperation = 'source-over'; v.clearRect(0, 0, w, h); v.fillStyle = 'rgba(6, 38, 43, .62)'; v.fillRect(0, 0, w, h); v.globalCompositeOperation = 'destination-out'; for (const s of both) draw(v, s, '#000', 1); pc.drawImage(veil, 0, 0); // all but the hands is in the shade
  for (const s of both) draw(pc, s, goal.k ? '#ffc53d' : '#fbf1dc', goal.k * 0.45);
}
const pc = $('preview').getContext('2d');
function preview(d) {
  const w = pc.canvas.width, h = Math.round(w * d.h / d.w) || pc.canvas.height; if (h !== pc.canvas.height) pc.canvas.height = h; pc.setTransform(-1, 0, 0, 1, w, 0); pc.drawImage($('video'), 0, 0, w, h);
  if (aim || lost) { pc.setTransform(1, 0, 0, 1, 0, 0); if (!aim) goal.side = goal.k = 0; outline(w, h); pc.setTransform(-1, 0, 0, 1, w, 0); }
  pc.fillStyle = '#ffd34d';
  for (const l of d.image) for (const p of l) { pc.beginPath(); pc.arc(p.x * w, p.y * h, w / 115, 0, 7); pc.fill(); }
}
function say(text) { const n = $('note'); n.textContent = text; n.hidden = false; clearTimeout(say.t); say.t = setTimeout(() => { n.hidden = true; }, 7000); }
function tip(text) { $('tip').textContent = text; $('tip').classList.remove('gone'); }
function enter() { playing = true; document.body.classList.add('playing'); $('note').hidden = true; tip(mode === 'camera' ? '把手拉開，快速揮過去，收回來再打下一下' : TOUCH ? '手指快速劃過他的臉' : '滑鼠快速甩過他的臉，越快越大力'); begin(game.kind); if (mode === 'camera') guide(); }
function setMode(m) { ready(); mode = m; document.body.dataset.mode = m; hands.clear(); mouse.swing.clear(); if (m === 'camera') { pace.reset(); budget = pace.px; lit = performance.now(); } else { cam.stop(); budget = SHARP; } resize(); showBest(); }
async function useCamera() {
  const b = [$('camera'), $('switch')]; b.forEach(x => { x.disabled = true; }); $('camera').textContent = '正在準備鏡頭…'; if (playing) say('正在準備鏡頭…');
  try { await cam.start(t => { $('camera').textContent = t; if (playing) say(t); }); setMode('camera'); enter(); } catch (e) { setMode('pointer'); say(e.message); }
  b.forEach(x => { x.disabled = false; }); $('camera').textContent = '開啟鏡頭';
}
$('camera').onclick = () => { sound.start(); useCamera(); };
$('mouse').onclick = () => { sound.start(); enter(); };
$('switch').onclick = () => { sound.start(); if (mode === 'camera') { setMode('pointer'); enter(); } else useCamera(); };
$('sound').onclick = e => { muted = !muted; sound.start(); sound.mute(muted); e.currentTarget.textContent = muted ? '開啟聲音' : '靜音'; };
$('skip').onclick = () => { sound.start(); ready(); };
$('heal').onclick = () => face.heal();
$('change').onclick = () => { if (!face.away) swap(FOES[(FOES.indexOf(foe) + 1) % FOES.length]); };
$('again').onclick = () => { sound.start(); begin(game.kind); };
for (const n of document.querySelectorAll('.games')) for (const k in GAMES) { const b = document.createElement('button'); b.textContent = GAMES[k]; b.dataset.game = k; b.onclick = () => { sound.start(); if (playing && k === game.kind && !game.over) return; begin(k); if (playing) tip(ABOUT[k]); }; n.append(b); }
begin(Object.keys(GAMES)[kept.get('game')] || 'rounds');
if (TOUCH) $('mouse').textContent = '用手指玩';
showBest();
requestAnimationFrame(loop);
if (import.meta.env.DEV) window.__slap = { get aim() { return aim && goal; }, face, hands, mouse, land, enter, setMode, stats, pace, game, chat, talk, begin, swap, best, camera, renderer, scene, gloves, set manual(v) { manual = v; prev = performance.now(); }, step(ms = 1000 / 60) { frame(prev + ms); }, get now() { return prev; } };

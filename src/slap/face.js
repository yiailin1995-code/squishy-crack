// A clay bobblehead: a soft, jowly head on a coil spring, with a wig that does not always stay on. It can change its looks, and be knocked clean off its spring.
// Centimetres. The head's middle rests at the origin; it looks towards +z, at the player.
import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), clamp = THREE.MathUtils.clamp, smooth = THREE.MathUtils.smoothstep, lerp = THREE.MathUtils.lerp;
const A = 8.2, B = 10.2, C = 8.6;
const wide = t => A * (1 - 0.14 * t), deep = t => C * (1 - 0.06 * t); // heavier below: that is what wobbles
const front = (x, y) => { const t = y / B; return deep(t) * Math.sqrt(Math.max(0, 1 - (x / wide(t)) ** 2 - t * t)); };
export const CHEEKS = [1, -1].map(s => V(6.4 * s, -2.9, front(6.4, -2.9)));
const NORMAL = CHEEKS.map(c => V(c.x / A ** 2, c.y / B ** 2, c.z / C ** 2).normalize());
const FOOT = -15.5, SEAT = -17.2; // where the head hinges, and the top of the stand

/** Soft, repeating noise, worked out once: the hand reader needs the graphics chip more than the clay does. 16 lumps across 64 dots. */
const noise = (() => {
  const N = 64, L = 16, r = Float32Array.from({ length: L ** 3 }, (_, i) => { const v = Math.sin(i * 127.1 + 11.7) * 43758.5453; return v - Math.floor(v); }), d = new Uint16Array(N ** 3), at = (x, y, z) => r[(x % L) + (y % L) * L + (z % L) * L * L];
  const cut = Array.from({ length: N }, (_, i) => { const t = i / N * L, c = Math.floor(t), f = t - c; return [c, f * f * (3 - 2 * f)]; });
  for (let z = 0, i = 0; z < N; z++) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++, i++) {
    const [a, u] = cut[x], [b, v] = cut[y], [c, w] = cut[z], row = (q, k) => lerp(at(a, q, k), at(a + 1, q, k), u);
    d[i] = THREE.DataUtils.toHalfFloat(lerp(lerp(row(b, c), row(b + 1, c), v), lerp(row(b, c + 1), row(b + 1, c + 1), v), w));
  }
  const t = new THREE.Data3DTexture(d, N, N, N); Object.assign(t, { format: THREE.RedFormat, type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, wrapR: THREE.RepeatWrapping, unpackAlignment: 2, needsUpdate: true }); return t;
})();
const NOISE = /* glsl */`uniform sampler3D uNoise; float n3(vec3 p){ return texture(uNoise, p/16.).r; }
vec3 bumpN(vec3 N, vec3 vp, float h, float k){ vec3 sx=dFdx(vp), sy=dFdy(vp), r1=cross(sy,N), r2=cross(N,sx); float d=dot(sx,r1);
 vec3 g=sign(d)*(dFdx(h)*r1+dFdy(h)*r2); return normalize(abs(d)*N-k*g); }`;

/** Kneaded clay: a little uneven, with faint dents. `more` adds to the colour step, `press` to the height. */
export function clay(color, { more = '', press = '0.', uniforms = {}, rough = 0.62, ...rest } = {}) {
  const m = new THREE.MeshStandardMaterial({ color, roughness: rough, ...rest });
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, uniforms, { uNoise: { value: noise } });
    const own = Object.keys(uniforms).length ? 'uniform sampler2D uMask; uniform vec3 uK[2], uN[2], uF[2], uS[2]; uniform vec2 uPrint, uRed; float gPrint;' : '';
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 restPos; varying vec3 vR;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvR = restPos;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vR;\n${NOISE}\n${own}`)
      .replace('#include <color_fragment>', `float lump = n3(vR*.8), grain = n3(vR*2.6); diffuseColor.rgb *= .93 + .12*lump + .05*grain;\n${more}`)
      .replace('#include <normal_fragment_maps>', `{ float h = lump*.5 + grain*.12 + n3(vR*vec3(9.,3.,9.))*.03 + (${press}); normal = bumpN(normal, -vViewPosition, h, .34); }`);
  };
  m.customProgramCacheKey = () => `clay ${more} ${press}`; // or three would give them all the first one's program
  return m;
}
export const withRest = g => { g.setAttribute('restPos', g.attributes.position.clone()); return g; };

/** The print of a hand, fingers up and thumb to the right, white on black. */
function handMask() {
  const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d'); x.fillStyle = '#000'; x.fillRect(0, 0, 256, 256); x.filter = 'blur(2.5px)'; x.fillStyle = x.strokeStyle = '#fff'; x.lineCap = 'round';
  x.beginPath(); x.ellipse(122, 172, 42, 44, 0, 0, 7); x.fill();
  for (const [a, b, u, v, w] of [[92, 140, 72, 72, 20], [112, 132, 102, 44, 22], [134, 132, 134, 38, 22], [154, 138, 166, 56, 21], [156, 178, 204, 134, 23]]) { x.lineWidth = w; x.beginPath(); x.moveTo(a, b); x.lineTo(u, v); x.stroke(); }
  const t = new THREE.CanvasTexture(c); t.anisotropy = 4; return t;
}

export function createFace(first) {
  const group = new THREE.Group(), hinge = new THREE.Group(), head = new THREE.Group(), socket = new THREE.Object3D(); hinge.position.y = FOOT; head.position.y = socket.position.y = -FOOT; hinge.add(head, socket); group.add(hinge); // the socket is where the head belongs, also while it is in the air
  const add = (geo, mat, parent = head) => { const m = new THREE.Mesh(withRest(geo), mat); m.castShadow = m.receiveShadow = true; parent.add(m); return m; };

  // ---------- skin ----------
  const uPrint = new THREE.Vector2(), uRed = new THREE.Vector2();
  // fingers of the print point back to the ear and a little up; its thumb points up
  const F = NORMAL.map((n, i) => V(0, 1, 0).cross(n).multiplyScalar(i ? -1 : 1).add(V(0, 0.32, 0)).normalize()), S = NORMAL.map((n, i) => V().crossVectors(n, F[i]).multiplyScalar(i ? -1 : 1).normalize());
  const uniforms = { uMask: { value: handMask() }, uK: { value: CHEEKS }, uN: { value: NORMAL }, uF: { value: F }, uS: { value: S }, uPrint: { value: uPrint }, uRed: { value: uRed } };
  const read = i => `{ vec3 d = vR-uK[${i}]; float on = smoothstep(-6.5,-4.,dot(d,uN[${i}])); vec2 q = vec2(dot(d,uS[${i}]),dot(d,uF[${i}]))/13.5+vec2(.5,.42); gPrint += texture2D(uMask,q).r*on*uPrint[${i}]; red += exp(-dot(d,d)/15.)*uRed[${i}]; }`;
  const skinMat = clay(0xf09c10, { uniforms, press: '-gPrint*.55', more: `float red = 0.; gPrint = 0.; ${read(0)} ${read(1)} diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.80,.10,.05), clamp(.42*red+.78*gPrint,0.,.9));` });
  let geo = new THREE.SphereGeometry(1, 92, 68); geo.deleteAttribute('uv'); geo.deleteAttribute('normal'); geo = mergeVertices(geo, 1e-4);
  const P = geo.attributes.position, n = P.count, p = V();
  /** The head's shape in the direction of (x, y, z) on a unit ball. */
  const shape = (x, y, z, out) => {
    out.set(wide(y) * x, B * y, deep(y) * z); let push = 0;
    CHEEKS.forEach(c => { push += 0.75 * Math.exp(-((out.distanceTo(c) / 3.6) ** 2)); });
    for (const s of [1, -1]) push -= 0.55 * Math.exp(-(((out.x - 2.95 * s) / 2) ** 2 + ((out.y - 1.7) / 1.9) ** 2)) * (z > 0);
    push += 0.7 * Math.exp(-((out.x / 2.6) ** 2 + ((out.y + 8.2) / 1.7) ** 2)) * (z > 0) + 0.35 * Math.exp(-((out.x / 6) ** 2 + ((out.y - 4.6) / 1.1) ** 2)) * (z > 0);
    return out.addScaledVector(V(x, y, z), push);
  };
  for (let i = 0; i < n; i++) { p.fromBufferAttribute(P, i); shape(p.x, p.y, p.z, p); P.setXYZ(i, p.x, p.y, p.z); }
  geo.computeVertexNormals(); P.setUsage(THREE.DynamicDrawUsage);
  const skin = add(geo, skinMat), rest = P.array.slice(), nrm = geo.attributes.normal.array.slice();

  /** How strongly a spot is moved by each cheek, and how loose the flesh is there. */
  const weigh = (x, y, z) => {
    const r = CHEEKS.map(c => Math.hypot(x - c.x, y - c.y, z - c.z));
    return [r[0], r[1], ...r.map(d => Math.exp(-((d / 3.3) ** 2))), ...r.map(d => Math.exp(-(((d - 5) / 1.7) ** 2))), (1 - smooth(y, -3, 5)) * smooth(z, -4, 4)];
  };
  const W = new Float32Array(n * 7); for (let i = 0; i < n; i++) W.set(weigh(rest[i * 3], rest[i * 3 + 1], rest[i * 3 + 2]), i * 7);

  const dent = [0, 0], dentV = [0, 0], swell = [0, 0], print = [0, 0], wave = [{ a: 0, t: 9 }, { a: 0, t: 9 }], flesh = V(), fleshV = V();
  const out3 = [0, 0, 0];
  /** Where the clay at a spot has gone to, from its rest place. w: from weigh(), starting at o. */
  function shift(w, o, nx, ny, nz) {
    let d = 0;
    for (let s = 0; s < 2; s++) { d += w[o + 2 + s] * (swell[s] * 1.25 - dent[s] * 2.7) + w[o + 4 + s] * dent[s] * 0.95; const v = wave[s]; if (v.a > 0.01 && w[o + s] < v.t * 70) d += v.a * Math.sin(w[o + s] * 1.35 - v.t * 30) * Math.exp(-w[o + s] * 0.13); }
    const f = w[o + 6]; out3[0] = nx * d + flesh.x * f; out3[1] = ny * d + flesh.y * f; out3[2] = nz * d; return out3;
  }
  let still = false; const shown = [0, 0];
  function mould() {
    const busy = Math.abs(dent[0]) + Math.abs(dent[1]) + flesh.length() + wave[0].a + wave[1].a > 0.004 || Math.abs(swell[0] - shown[0]) + Math.abs(swell[1] - shown[1]) > 0.02; if (!busy && still) return; still = !busy; shown[0] = swell[0]; shown[1] = swell[1];
    const a = P.array;
    for (let i = 0; i < n; i++) { const k = i * 3, d = shift(W, i * 7, nrm[k], nrm[k + 1], nrm[k + 2]); a[k] = rest[k] + d[0]; a[k + 1] = rest[k + 1] + d[1]; a[k + 2] = rest[k + 2] + d[2]; }
    P.needsUpdate = true; geo.computeVertexNormals();
  }
  const anchor = (x, y, z, more = 1) => { const w = weigh(x, y, z), q = V(x / A ** 2, y / B ** 2, z / C ** 2).normalize(); return out => { const d = shift(w, 0, q.x, q.y, q.z); return out.set(x + d[0] * more, y + d[1] * more, z + d[2] * more); }; };

  // ---------- features ----------
  const ball = (r, w = 32, h = 22) => new THREE.SphereGeometry(r, w, h), dark = 0x3b1f16;
  const noseMat = clay(0xe86a1c), lidMat = clay(0xe08a10, { side: THREE.DoubleSide }), browMat = clay(dark), nose = add(ball(1).scale(2.15, 1.95, 2.0), noseMat), noseAt = anchor(0, -1.2, front(0, -1.2) + 1.1, 1.5);
  for (const s of [1, -1]) { const e = add(ball(1).scale(0.95, 2.1, 1.6), skinMat); e.position.set(s * (wide(0) + 0.35), 0.4, -0.6); e.rotation.set(0, s * -0.35, s * -0.12); }
  const white = new THREE.MeshStandardMaterial({ color: 0xfff8ea, roughness: 0.28 }), black = new THREE.MeshStandardMaterial({ color: 0x120c0a, roughness: 0.18 });
  const eyes = [1, -1].map(s => {
    const g = new THREE.Group(), look = new THREE.Group(); head.add(g); g.add(look); const w = new THREE.Mesh(ball(1.85), white); w.receiveShadow = true; look.add(w);
    const b = new THREE.Mesh(new THREE.SphereGeometry(1.9, 28, 12, 0, Math.PI * 2, 0, 0.42), black); b.rotation.x = Math.PI / 2; look.add(b);
    const lid = r => add(new THREE.SphereGeometry(r, 32, 14, 0, Math.PI * 2, 0, Math.PI / 2), lidMat, g), up = lid(2.08), down = lid(2.0);
    const brow = add(new THREE.CapsuleGeometry(0.55, 2.7, 6, 16).rotateZ(Math.PI / 2), browMat);
    return { s, g, look, up, down, brow, at: anchor(2.95 * s, 1.75, front(2.95, 1.75) - 0.75, 0.8), browAt: anchor(3.1 * s, 4.35, front(3.1, 4.35) + 0.75, 0.8) };
  });

  // lips: one soft ring, closed most of the time
  const RING = 44, TUBE = 9, lipG = new THREE.BufferGeometry(), lipP = new Float32Array(RING * TUBE * 3), ix = [];
  for (let i = 0; i < RING; i++) for (let j = 0; j < TUBE; j++) { const a = i * TUBE + j, b = i * TUBE + (j + 1) % TUBE, c = ((i + 1) % RING) * TUBE + j, d = ((i + 1) % RING) * TUBE + (j + 1) % TUBE; ix.push(a, b, c, b, d, c); }
  lipG.setAttribute('position', new THREE.BufferAttribute(lipP, 3).setUsage(THREE.DynamicDrawUsage)); lipG.setIndex(ix); const lipMat = clay(0xd1583a, { rough: 0.5 }), lips = add(lipG, lipMat); lips.frustumCulled = false;
  const gapG = new THREE.BufferGeometry(), gapP = new Float32Array((RING * 3 + 1) * 3), gx = []; for (let i = 0; i < RING; i++) { const j = (i + 1) % RING; gx.push(0, i + 1, j + 1); for (const o of [1, RING + 1]) gx.push(o + i, o + RING + i, o + j, o + j, o + RING + i, o + RING + j); }
  gapG.setAttribute('position', new THREE.BufferAttribute(gapP, 3).setUsage(THREE.DynamicDrawUsage)); gapG.setIndex(gx); const gap = new THREE.Mesh(gapG, new THREE.MeshBasicMaterial({ color: 0x2a0a08, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -40 })); gap.frustumCulled = false; head.add(gap);
  const teeth = [0.62, -0.62].map(x => { const t = new THREE.Mesh(new THREE.CapsuleGeometry(0.5, 0.35, 4, 12).scale(1.05, 1, 0.5), white); t.userData = { x, lost: false }; head.add(t); return t; });
  const mouthAt = anchor(0, -5.2, 0, 1.2), M = { lid: 0.6, brow: 0, lift: 0, odd: 0.6, open: 0, smile: 0.7, wide: 2.9, skew: 0.4 };
  let chat = 0; const at = V(), spine = Array.from({ length: RING }, () => V());
  function speak() {
    mouthAt(at); const O = 0.16 + M.open + chat;
    for (let i = 0; i < RING; i++) {
      const a = i / RING * Math.PI * 2, c = Math.cos(a), x = at.x + M.skew * (0.5 + 0.5 * Math.abs(c)) + M.wide * c, y = at.y + Math.sin(a) * O + M.smile * (c * c - 0.45) + M.skew * 0.12 * c;
      spine[i].set(x, y, front(clamp(x, -7, 7), clamp(y, -9.4, 0)) + 0.25 + 0.55 * (M.open + chat) * 0.3);
    }
    const mx = at.x + M.skew, inside = (i, x, y) => gapP.set([x, y, front(clamp(x, -7, 7), clamp(y, -9.4, 0)) + 0.16], i * 3); inside(0, mx, at.y);
    const t = V(), u = V(), w = V();
    for (let i = 0; i < RING; i++) {
      t.subVectors(spine[(i + 1) % RING], spine[(i + RING - 1) % RING]).normalize(); u.set(0, 0, 1).addScaledVector(t, -t.z).normalize(); w.crossVectors(t, u); const r = 0.6 - 0.2 * Math.abs(Math.cos(i / RING * Math.PI * 2)) ** 3;
      for (let j = 0; j < TUBE; j++) { const b = j / TUBE * Math.PI * 2, c = Math.cos(b) * r, d = Math.sin(b) * r, k = (i * TUBE + j) * 3; lipP[k] = spine[i].x + u.x * c + w.x * d; lipP[k + 1] = spine[i].y + u.y * c + w.y * d; lipP[k + 2] = spine[i].z + u.z * c + w.z * d; }
      [0.36, 0.7, 1].forEach((k, o) => inside(i + 1 + o * RING, lerp(mx, spine[i].x, k), lerp(at.y, spine[i].y, k)));
    }
    lipG.attributes.position.needsUpdate = gapG.attributes.position.needsUpdate = true; lipG.computeVertexNormals();
    for (const q of teeth) { q.visible = M.open + chat > 0.45 && !q.userData.lost; const x = at.x + M.skew + q.userData.x; q.position.set(x, at.y + O + M.smile * -0.45 - 0.62, front(x, -4.6) + 0.34); }
  }

  // ---------- wig ----------
  // each kind: how far down it reaches, how far it stands off the head, and what else bends it. e: 0 at the top … 1 at the rim, a: round the head
  const HAIR = {
    bowl: [1.02, (q, e, a) => { const lock = Math.abs(Math.sin(a * 6.5 + e * 3.4 + 0.6 * Math.sin(a * 2))); return [0.35 + 0.95 * lock * smooth(e, 0.05, 0.5) + 0.75 * (1 - e) + (q.z > 0 ? 0.9 * smooth(q.z, 0.3, 0.9) : 0), 0, e > 0.82 ? 1.1 * lock * (e - 0.82) * -6 : 0]; }],
    thin: [0.74, (q, e) => [0.16 + 0.62 * Math.abs(Math.sin(q.z * 11 + q.x * 1.5)) * (1 - e ** 3), 1.3 * (1 - e) - 0.4, 0]], // three hairs, combed over
    slick: [0.92, (q, e, a) => [0.7 + 0.35 * Math.abs(Math.sin(a * 10)) * smooth(e, 0.1, 0.5) + 2.6 * smooth(q.z, 0.1, 0.62) * (1 - 0.35 * smooth(e, 0.8, 1)), 1.5 * smooth(q.z, 0, 0.6), 1.2 * smooth(q.z, 0.2, 0.7)]], // a quiff
    cap: [1.04, (q, e) => { const k = 1 - e; return [0.5 + 0.75 * smooth(e, 0.84, 0.9), 8.6 * k ** 2.2, 6.4 * k ** 1.4 - 6.8 * k ** 4]; }],
    fuzz: [0.52, (q, e, a) => [0.2 + 0.75 * Math.abs(Math.sin(a * 9 + e * 5)) * (1 - 0.4 * e), 0, 0]],
  };
  for (const k in HAIR) { const [reach, bend] = HAIR[k], g = new THREE.SphereGeometry(1, 72, 26, 0, Math.PI * 2, 0, reach), q = g.attributes.position; for (let i = 0; i < q.count; i++) { p.fromBufferAttribute(q, i); shape(p.x, p.y, p.z, at); const [out, x, y] = bend(p, Math.acos(clamp(p.y, -1, 1)) / reach, Math.atan2(p.z, p.x)); at.addScaledVector(p, out); q.setXYZ(i, at.x + x, at.y + y, at.z); } g.computeVertexNormals(); HAIR[k] = withRest(g); }
  const wigMat = clay(dark, { side: THREE.DoubleSide, rough: 0.7 }), wig = new THREE.Mesh(HAIR.bowl, wigMat); wig.castShadow = true; wig.receiveShadow = true; group.add(wig);
  // what goes with the hair, and flies off with it
  const pale = clay(0xf3ece0), tube = (pts, r) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(q => V(...q))), 24, r, 10), extra = { cap: new THREE.Group(), fuzz: new THREE.Group(), headset: new THREE.Group() }; for (const k in extra) wig.add(extra[k]);
  add(ball(1.7), pale, extra.cap).position.set(9, 9.9, 0);
  for (const e of [1, -1]) { add(tube([[1.6 * e, 9.6, 1.5], [3 * e, 12.8, 3.2], [6.4 * e, 13.6, 4.6]], 0.26), wigMat, extra.fuzz); add(ball(0.75, 20, 14), wigMat, extra.fuzz).position.set(6.4 * e, 13.6, 4.6); }
  { const g = add(new THREE.TorusGeometry(9.3, 0.42, 10, 48, Math.PI), pale, extra.headset); g.scale.y = 1.36; for (const e of [1, -1]) add(new THREE.CylinderGeometry(2.1, 2.1, 1.3, 28).rotateZ(Math.PI / 2), pale, extra.headset).position.set(9.3 * e, 0, 0); add(tube([[-9.3, -1, 0.6], [-9, -5, 5], [-5.6, -6.6, 8.6]], 0.24), pale, extra.headset); add(ball(0.72, 20, 14), wigMat, extra.headset).position.set(-5.6, -6.6, 8.6); }

  // ---------- glasses, moustache, stars ----------
  const glasses = new THREE.Group(), RIM = [0, 1.75, front(2.95, 1.75) + 1.2]; { const m = new THREE.MeshStandardMaterial({ color: 0x1b1f22, roughness: 0.3 }); for (const e of [1, -1]) { const r = new THREE.Mesh(new THREE.TorusGeometry(2.45, 0.24, 10, 40), m); r.position.x = 2.95 * e; r.castShadow = true; glasses.add(r); } const b = new THREE.Mesh(new THREE.CapsuleGeometry(0.22, 0.6, 4, 10).rotateZ(Math.PI / 2), m); glasses.add(b); }
  glasses.position.set(...RIM); head.add(glasses); const specs = { on: false, wear: false, v: V(), spin: 0, t: 0, tilt: 0 };
  const tache = [1, -1].map(e => { const m = add(ball(1).scale(1.75, 0.72, 0.7), wigMat); m.rotation.z = e * -0.3; m.userData.x = 1.35 * e; return m; }), tacheAt = anchor(0, -3.55, front(0, -3.55) + 0.55, 1.2);
  const spike = new THREE.Shape(); for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2 + Math.PI / 2, r = i % 2 ? 0.42 : 1; spike[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); }
  const starG = new THREE.ExtrudeGeometry(spike, { depth: 0.22, bevelEnabled: true, bevelSize: 0.1, bevelThickness: 0.1, bevelSegments: 2, steps: 1 }), starM = new THREE.MeshStandardMaterial({ color: 0xffd34d, roughness: 0.4 }), stars = Array.from({ length: 5 }, () => { const m = new THREE.Mesh(starG, starM); m.visible = false; group.add(m); return m; }); let dizzy = 0;
  const hair = { on: true, v: V(), spin: V(), t: 0, slip: 0, slipV: 0 }, fly = { on: false, at: V(), v: V(), spin: 0, turn: 0, t: 0, drop: false, next: null };
  let look = first;

  // ---------- spring and stand ----------
  const TURNS = 5.5, SEG = 150, ROUND = 8, coilG = new THREE.BufferGeometry(), coilP = new Float32Array((SEG + 1) * ROUND * 3), cx = [];
  for (let i = 0; i < SEG; i++) for (let j = 0; j < ROUND; j++) { const a = i * ROUND + j, b = i * ROUND + (j + 1) % ROUND; cx.push(a, b, a + ROUND, b, b + ROUND, a + ROUND); }
  coilG.setAttribute('position', new THREE.BufferAttribute(coilP, 3).setUsage(THREE.DynamicDrawUsage)); coilG.setIndex(cx);
  const coil = new THREE.Mesh(coilG, new THREE.MeshStandardMaterial({ color: 0xd9dde0, metalness: 0.85, roughness: 0.28 })); coil.castShadow = coil.receiveShadow = true; coil.frustumCulled = false; group.add(coil);
  const stand = new THREE.Mesh(new THREE.LatheGeometry([[0, 0], [6.1, 0], [6.5, -0.15], [6.6, -0.5], [6.6, -2.4], [7.3, -2.8], [7.5, -3.2], [7.5, -4.1], [7.2, -4.38], [0, -4.38]].reverse().map(q => new THREE.Vector2(...q)), 96), new THREE.MeshStandardMaterial({ color: 0xc8402b, roughness: 0.42 })); stand.position.y = SEAT; stand.castShadow = stand.receiveShadow = true; group.add(stand);
  const a0 = V(0, SEAT, 0), a1 = V(), t0 = V(0, 1, 0), t1 = V(), cp = V(), ct = V(), c1 = V(), c2 = V(), cr = V();
  function wind() {
    a1.set(0, -9.2, 0).applyMatrix4(socket.matrixWorld); t1.set(0, 1, 0).transformDirection(socket.matrixWorld); group.worldToLocal(a1); const L = a1.distanceTo(a0);
    for (let i = 0; i <= SEG; i++) {
      const u = i / SEG, u2 = u * u, u3 = u2 * u;
      cp.set(0, 0, 0).addScaledVector(a0, 2 * u3 - 3 * u2 + 1).addScaledVector(t0, (u3 - 2 * u2 + u) * L).addScaledVector(a1, 3 * u2 - 2 * u3).addScaledVector(t1, (u3 - u2) * L);
      ct.set(0, 0, 0).addScaledVector(a0, 6 * u2 - 6 * u).addScaledVector(t0, (3 * u2 - 4 * u + 1) * L).addScaledVector(a1, 6 * u - 6 * u2).addScaledVector(t1, (3 * u2 - 2 * u) * L).normalize();
      c1.set(0, 0, 1).cross(ct).normalize(); c2.crossVectors(ct, c1); const a = u * TURNS * Math.PI * 2 + yaw * u; cr.set(0, 0, 0).addScaledVector(c1, Math.cos(a)).addScaledVector(c2, Math.sin(a));
      for (let j = 0; j < ROUND; j++) { const b = j / ROUND * Math.PI * 2, k = (i * ROUND + j) * 3, r = 2.7 + 0.42 * Math.cos(b), h = 0.42 * Math.sin(b); coilP[k] = cp.x + cr.x * r + ct.x * h; coilP[k + 1] = cp.y + cr.y * r + ct.y * h; coilP[k + 2] = cp.z + cr.z * r + ct.z * h; }
    }
    coilG.attributes.position.needsUpdate = true; coilG.computeVertexNormals();
  }

  // ---------- movement ----------
  let yaw = 0, yawV = 0, roll = 0, rollV = 0, pitch = 0, pitchV = 0, bob = 0, bobV = 0, clock = 0, blink = 2, scare = 0; const hurt = { t: -99, p: 0, side: 1 }, gaze = V(0, 0, 40), local = V();
  function step(h) {
    // turning is a spring that lets go when pushed hard enough: the head goes right round and settles facing you again
    const lean = scare * Math.sign(gaze.x || 1);
    yawV += (-62 * Math.sin(yaw) - 1.9 * yawV) * h; yaw += yawV * h;
    rollV += (-170 * (roll - 0.13 * lean) - 420 * roll ** 3 - 2.3 * rollV) * h; roll += rollV * h;
    pitchV += (-190 * (pitch + 0.1 * scare) - 420 * pitch ** 3 - 2.6 * pitchV) * h; pitch += pitchV * h;
    bobV += (-240 * bob - 5 * bobV) * h; bob += bobV * h;
    for (let s = 0; s < 2; s++) { dentV[s] += (-900 * dent[s] - 34 * dentV[s]) * h; dent[s] += dentV[s] * h; }
    fleshV.x += (-520 * flesh.x - 11 * fleshV.x + yawV * -6 + rollV * 10) * h; fleshV.y += (-620 * flesh.y - 12 * fleshV.y - bobV * 9 - Math.abs(yawV) * 2) * h; flesh.addScaledVector(fleshV, h); flesh.clampLength(0, 2.4);
    if (hair.on) { hair.slipV += (-130 * hair.slip - 7 * hair.slipV - yawV * 1.6) * h; hair.slip += hair.slipV * h; }
  }
  const mood = {
    smug: { lid: 0.62, brow: -0.12, lift: 0, odd: 0.7, open: 0, smile: 0.75, wide: 2.9, skew: 0.45 },
    scared: k => ({ lid: 0.02, brow: 0.5 * k, lift: 0.4 + 0.8 * k, odd: 0, open: 0.2 + 0.75 * k, smile: -0.35, wide: 2.3 - 0.4 * k, skew: 0 }),
    ouch: (p, s) => ({ lid: 1, brow: -0.5, lift: -0.9, odd: 0, open: 0.35 + 1.5 * p, smile: -0.7, wide: 2.5 - 0.5 * p, skew: -s * (0.5 + 1.5 * p) }),
    dazed: p => ({ lid: p > 0.55 ? 0.2 : 0.72, brow: 0.42, lift: 0.4, odd: 0.25, open: 0.15 + 0.6 * p, smile: -0.55, wide: 2.2, skew: 0.3 }),
  };
  function feel(dt) {
    const since = clock - hurt.t, p = hurt.p, ouch = since < 0.16 + 0.5 * p, dazed = since < 0.8 + 2.4 * p || fly.on && !fly.drop;
    const g = ouch ? mood.ouch(p, hurt.side) : dazed ? mood.dazed(p) : scare > 0.12 ? mood.scared(scare) : mood.smug, k = 1 - Math.exp(-dt * (ouch ? 45 : 9));
    for (const key in M) M[key] += (g[key] - M[key]) * k;
    blink -= dt; if (blink < -0.13) blink = 1.5 + Math.random() * 3.5; const lid = blink < 0 && !ouch ? 1 : Math.min(1, M.lid + (dazed ? 0 : look.sleepy || 0)), giddy = dazed && !ouch && (p > 0.55 || fly.on); dizzy += ((giddy ? 1 : 0) - dizzy) * (1 - Math.exp(-dt * (giddy ? 12 : 6)));
    local.copy(gaze); head.worldToLocal(local);
    for (const e of eyes) {
      const puffy = smooth(swell[e.s > 0 ? 0 : 1], 0.55, 1.4); // a swollen cheek pushes the eye shut
      e.at(e.g.position); e.up.rotation.x = lerp(-0.62, 0.3, Math.max(lid, puffy * 0.7)); e.down.rotation.x = Math.PI - lerp(-0.72, -0.24 + 0.3 * puffy, Math.max(lid, puffy));
      if (giddy) { const a = clock * 11 * e.s; e.look.rotation.set(Math.sin(a) * 0.42, Math.cos(a) * 0.42, 0); } else { const x = clamp((local.x - e.g.position.x) / 34, -0.55, 0.55), y = clamp((local.y - e.g.position.y) / 34, -0.4, 0.4); e.look.rotation.x += (-y - e.look.rotation.x) * (1 - Math.exp(-dt * 18)); e.look.rotation.y += (x - e.look.rotation.y) * (1 - Math.exp(-dt * 18)); }
      e.browAt(e.brow.position); e.brow.position.y += M.lift + (e.s > 0 ? M.odd : 0); e.brow.rotation.set(-0.25, e.s * 0.3, -e.s * M.brow);
    }
    noseAt(nose.position); if (look.beak) { nose.position.y -= 1.5; nose.position.z += 1.9; }
    for (const m of tache) if (m.visible) { tacheAt(m.position); m.position.x += m.userData.x + M.skew * 0.4; m.position.y += M.open * 0.12 + chat * 0.35; }
    stars.forEach((m, i) => { m.visible = dizzy > 0.03; if (!m.visible) return; const a = clock * 4.2 + i / stars.length * Math.PI * 2; m.position.set(Math.cos(a) * 9.6, 10.4 + Math.sin(a * 2 + 1) * 0.7, Math.sin(a) * 9.6).applyMatrix4(head.matrixWorld); group.worldToLocal(m.position); m.rotation.set(0, clock * 5 + i, 0.2); m.scale.setScalar(1.15 * dizzy); });
  }
  function dress(dt) {
    if (hair.on) { head.matrixWorld.decompose(wig.position, wig.quaternion, p); group.worldToLocal(wig.position); wig.quaternion.multiply(turn.setFromEuler(euler.set(0, hair.slip, hair.tilt || 0))); wig.visible = head.visible; return; }
    hair.t += dt; hair.v.y -= 190 * dt; wig.position.addScaledVector(hair.v, dt); wig.quaternion.premultiply(turn.setFromAxisAngle(axis.copy(hair.spin).normalize(), hair.spin.length() * dt)); wig.visible = wig.position.y > -40;
    if (hair.t > 1.9 && !hair.back) { hair.back = true; wig.position.set(0, 34, 0); hair.v.set(0, 0, 0); hair.spin.set(0, 0.001, 0); wig.quaternion.identity(); wig.visible = true; }
    if (hair.back && wig.position.y < hinge.position.y + head.position.y) { hair.on = true; hair.back = false; hair.tilt = (Math.random() - 0.5) * 0.34; bobV -= 14; rollV += hair.tilt * 3; }
  }
  /** The glasses go askew, or right off; a while later he has found them. */
  function spectacles(dt) {
    glasses.visible = specs.wear && (specs.on || specs.t < 1.2); if (!specs.wear) return;
    if (specs.on) { specs.tilt *= Math.exp(-dt * 0.35); glasses.position.set(RIM[0] + flesh.x * 0.3, RIM[1] - Math.abs(specs.tilt) * 1.6, RIM[2]); glasses.rotation.set(0, 0, specs.tilt); return; }
    specs.t += dt; specs.v.y -= 170 * dt; glasses.position.addScaledVector(specs.v, dt); glasses.rotation.z += specs.spin * dt; glasses.rotation.x += specs.spin * 0.6 * dt; if (specs.t > 3.2 && !fly.on) { specs.on = true; specs.t = 0; specs.tilt = 0.12; }
  }
  /** Knocked off its spring, and a while later the next one drops in from above. */
  function flight(dt) {
    if (!fly.on) return; fly.t += dt; fly.v.y -= (fly.drop ? 230 : 95) * dt; fly.at.addScaledVector(fly.v, dt); fly.turn += fly.spin * dt;
    if (!fly.drop && fly.t > 0.95) { fly.drop = true; wear(fly.next.look); yaw = roll = pitch = yawV = rollV = pitchV = 0; fly.at.set(0, 40, 0); fly.v.set(0, 0, 0); fly.turn = fly.spin = 0; fly.next.onWear?.(); }
    if (fly.drop && fly.at.y <= 0) { fly.on = false; fly.at.set(0, 0, 0); bobV -= 46; rollV += Math.random() < 0.5 ? 1.6 : -1.6; fly.next.onLand?.(); }
  }
  function wear(l) {
    look = l; skinMat.color.set(l.skin); lidMat.color.set(l.lid); noseMat.color.set(l.nose); lipMat.color.set(l.lips); wigMat.color.set(l.tint); browMat.color.set(l.hair === 'cap' ? 0x3c5268 : l.tint); nose.scale.set(...(l.beak ? [0.42, 0.42, 1.75] : [1, 1, 1])); nose.rotation.x = l.beak ? 0.5 : 0;
    wig.geometry = HAIR[l.hair]; extra.cap.visible = l.hair === 'cap'; extra.fuzz.visible = l.hair === 'fuzz'; extra.headset.visible = !!l.headset; Object.assign(hair, { on: true, back: false, slip: 0, slipV: 0, tilt: 0 });
    Object.assign(specs, { wear: !!l.glasses, on: true, t: 0, tilt: 0 }); for (const m of tache) m.visible = !!l.tache; swell.fill(0); print.fill(0); dent.fill(0); for (const t of teeth) t.userData.lost = false; hurt.t = -99; dizzy = 0; still = false;
  }
  const turn = new THREE.Quaternion(), euler = new THREE.Euler(), axis = V();

  const face = {
    group, head, eyes, M, hurt, shiny: [white, black, coil.material, stand.material],
    get yaw() { return yaw; }, get away() { return fly.on; }, get look() { return look; }, wear,
    /** How far he opens his mouth to talk, 0…1. */
    set chat(v) { chat = v; }, get wigOn() { return hair.on; }, swell, print,
    /** side: +1 when the hand came from the player's right. p: 0…1. push: it came straight at the face. Returns the spot, in the scene. */
    hit(side, p, push = false) {
      local.set(side * 20, -4, 14).applyMatrix4(turnBack.copy(head.matrixWorld).invert()); const c = local.distanceTo(CHEEKS[0]) < local.distanceTo(CHEEKS[1]) ? 0 : 1; // it may still be swinging, so that cheek need not be the usual one
      yawV = yawV * 0.3 - side * (3 + 27 * p ** 1.15); rollV += side * (1.6 + 7.5 * p); pitchV -= (push ? 5 : 1.6) * p; bobV -= 5 * p;
      dent[c] = Math.max(dent[c], 0.35 + 0.65 * p); dentV[c] = 0; wave[c] = { a: 0.12 + 0.75 * p, t: 0 }; still = false;
      swell[c] = Math.min(1.5, swell[c] + 0.06 + 0.5 * p * p); print[c] = Math.min(1, Math.max(print[c], 0.25 + 0.85 * p)); Object.assign(hurt, { t: clock, p, side }); Object.assign(M, mood.ouch(p, side));
      if (p >= 0.76 && hair.on) { hair.on = false; hair.back = false; hair.t = 0; hair.v.set(-side * (22 + 30 * p), 62 + 34 * p, 8); hair.spin.set(3, 2, side * 9); }
      if (specs.on) { if (p >= 0.56) { specs.on = false; specs.t = 0; specs.v.set(-side * (20 + 26 * p), 34 + 22 * p, 16); specs.spin = side * 9; } else specs.tilt = clamp(specs.tilt + side * (0.12 + 0.3 * p), -0.5, 0.5); }
      return CHEEKS[c].clone().applyMatrix4(head.matrixWorld);
    },
    /** Clean off the spring, away from the hand. side 0: straight up. next: { look, onWear, onLand } */
    launch(side, p, next) { Object.assign(fly, { on: true, drop: false, t: 0, turn: 0, spin: side * (7 + 5 * p), next }); fly.at.set(0, 0, 0); fly.v.set(-side * (46 + 34 * p), side ? 44 + 16 * p : 110, side ? 6 : 0); bobV += 26; rollV -= side * 5; },
    /** Slapped again in mid-air. */
    juggle(side, p) { if (!fly.on || fly.drop) return; fly.v.x -= side * (16 + 30 * p); fly.v.y = Math.max(fly.v.y, 0) + 22 + 26 * p; fly.spin += side * (5 + 6 * p); },
    /** One tooth less. Returns where it was, or null if there is none left. */
    loseTooth() { const t = teeth.find(q => !q.userData.lost); if (!t) return null; t.userData.lost = true; return t.position.clone().applyMatrix4(head.matrixWorld); },
    /** Where the mouth is, in the scene. */
    mouth() { return at.set(M.skew, -5.2, front(0, -5.2) + 0.8).applyMatrix4(head.matrixWorld).clone(); },
    /** look: where the hand is, in the scene. threat: 0…1. */
    update(dt, look, threat) {
      clock += dt; gaze.lerp(look, 1 - Math.exp(-dt * 14)); scare += (threat - scare) * (1 - Math.exp(-dt * (threat > scare ? 16 : 5)));
      for (let left = Math.min(dt, 0.1); left > 1e-6; left -= 1 / 240) step(Math.min(left, 1 / 240));
      if (Math.abs(yawV) < 0.6 && Math.abs(Math.sin(yaw)) < 0.05) yaw -= Math.round(yaw / (Math.PI * 2)) * Math.PI * 2;
      for (let s = 0; s < 2; s++) { wave[s].t += dt; wave[s].a *= Math.exp(-dt * 4.6); swell[s] *= Math.exp(-dt / 28); print[s] *= Math.exp(-dt / 11); }
      uPrint.set(print[0], print[1]); uRed.set(swell[0], swell[1]);
      flight(dt); hinge.rotation.set(pitch, 0, roll); hinge.position.y = FOOT + bob + Math.sin(clock * 1.7) * 0.12; socket.rotation.set(pitch * 0.4, yaw, roll * 0.35); head.rotation.set(pitch * 0.4, yaw, roll * 0.35 + fly.turn); head.position.set(fly.at.x, fly.at.y - FOOT, fly.at.z); group.updateMatrixWorld(true);
      feel(dt); mould(); speak(); spectacles(dt); dress(dt); wind();
    },
    heal() { swell.fill(0); print.fill(0); still = false; for (const t of teeth) t.userData.lost = false; },
  };
  const turnBack = new THREE.Matrix4();
  wear(first); face.update(1 / 60, V(0, 0, 40), 0);
  return face;
}

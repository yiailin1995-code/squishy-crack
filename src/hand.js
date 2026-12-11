// A skinned hand driven by 21 landmarks (MediaPipe order). Bone lengths always come from the model,
// only directions come from tracking, so the hand never stretches or wobbles in size.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const F = ['index-finger', 'middle-finger', 'ring-finger', 'pinky-finger'];
const NAMES = ['wrist', 'thumb-metacarpal', 'thumb-phalanx-proximal', 'thumb-phalanx-distal', 'thumb-tip',
  ...F.flatMap(f => ['phalanx-proximal', 'phalanx-intermediate', 'phalanx-distal', 'tip'].map(p => `${f}-${p}`))];
const META = F.map(f => `${f}-metacarpal`);
export const CHAINS = [[1, 2, 3, 4], [5, 6, 7, 8], [9, 10, 11, 12], [13, 14, 15, 16], [17, 18, 19, 20]];
const RAD = [[1.25, 1.0, 0.86, 0.66], [0.9, 0.78, 0.7, 0.56], [0.9, 0.78, 0.7, 0.56], [0.86, 0.74, 0.66, 0.54], [0.76, 0.64, 0.58, 0.48]];
const PAD = 1.55; // cm
const INDEX = 0.86; // the model's index finger is long for a pinch: this much of its length is kept
const V = () => new THREE.Vector3(), tmpQ = new THREE.Quaternion();

function palmQuat(wrist, idx, mid, ring, pinky) {
  const f = V().add(idx).add(mid).add(ring).divideScalar(3).sub(wrist).normalize();
  const n = V().crossVectors(f, V().subVectors(idx, pinky)).normalize(), s = V().crossVectors(n, f);
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(f, s, n));
}

/** Hand models carried inside the program (base64), when they cannot be files of their own. */
export const built = {};

export async function loadHand(side, material, nailMaterial, sleeveMaterial) {
  const gltf = built[side] ? await new GLTFLoader().parseAsync(Uint8Array.from(atob(built[side]), c => c.charCodeAt(0)).buffer, '') : await new GLTFLoader().loadAsync(`${import.meta.env.BASE_URL}models/${side}.glb`);
  gltf.scene.updateMatrixWorld(true);
  let mesh; gltf.scene.traverse(o => { if (o.isSkinnedMesh) mesh = o; });
  const bones = {}; mesh.skeleton.bones.forEach((b, i) => { bones[b.name] = { b, i }; });
  // bind pose in centimetres
  const bind = name => { const m = mesh.skeleton.boneInverses[bones[name].i].clone().invert(), p = V(), q = new THREE.Quaternion(), s = V(); m.decompose(p, q, s); return { p: p.multiplyScalar(100), q }; };
  const rest = NAMES.map(bind), meta = META.map(bind);
  const P = rest.map(r => r.p);
  const restPalm = palmQuat(P[0], P[5], P[9], P[13], P[17]).invert();
  const geo = mesh.geometry.clone().scale(100, 100, 100);

  // soft pink at fingertips and knuckles
  const pos = geo.attributes.position, tint = new Float32Array(pos.count), v = V();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i); let t = 0;
    for (const c of CHAINS) { t = Math.max(t, Math.exp(-((v.distanceTo(P[c[3]]) / 1.15) ** 2))); for (const j of [c[1], c[2]]) t = Math.max(t, 0.45 * Math.exp(-((v.distanceTo(P[j]) / 0.95) ** 2))); }
    tint[i] = t;
  }
  geo.setAttribute('tint', new THREE.BufferAttribute(tint, 1));
  geo.setAttribute('restPos', pos.clone());

  const order = mesh.skeleton.bones.map(b => b.name);
  const newBones = order.map(() => { const b = new THREE.Bone(); b.matrixAutoUpdate = false; return b; });
  const inv = order.map(n => { const r = bind(n); return new THREE.Matrix4().compose(r.p, r.q, new THREE.Vector3(1, 1, 1)).invert(); });
  const skin = new THREE.SkinnedMesh(geo, material), group = new THREE.Group();
  newBones.forEach(b => group.add(b)); group.add(skin);
  skin.bind(new THREE.Skeleton(newBones, inv), new THREE.Matrix4());
  skin.frustumCulled = false; skin.castShadow = skin.receiveShadow = true;

  // sleeve: follows the wrist cross-section off screen, with a rolled cuff
  const back = V().add(P[5]).add(P[9]).add(P[13]).divideScalar(3).sub(P[0]).normalize().negate();
  let far = -1e9; for (let i = 0; i < pos.count; i++) far = Math.max(far, v.fromBufferAttribute(pos, i).dot(back));
  const e1 = V().crossVectors(back, V().subVectors(P[5], P[17])).normalize(), e2 = V().crossVectors(back, e1), SEG = 40, ring = new Float32Array(SEG), mid = V(); let cnt = 0;
  for (let i = 0; i < pos.count; i++) { v.fromBufferAttribute(pos, i); if (v.dot(back) > far - 0.9) { mid.add(v); cnt++; } }
  mid.divideScalar(cnt).addScaledVector(back, far - 0.5 - mid.dot(back));
  for (let i = 0; i < pos.count; i++) { v.fromBufferAttribute(pos, i); if (v.dot(back) < far - 0.9) continue; v.sub(mid); const a = Math.atan2(v.dot(e2), v.dot(e1)), r = Math.hypot(v.dot(e1), v.dot(e2)); for (let k = 0; k < SEG; k++) ring[k] = Math.max(ring[k], r * Math.cos(a - k / SEG * 6.28319)); }
  const ap = [], ai = [], ROWS = 8;
  for (let r = 0; r <= ROWS; r++) for (let k = 0; k <= SEG; k++) { const a = k / SEG * 6.28319, z = r / ROWS, q = r === 0 ? ring[k % SEG] * 0.9 : ring[k % SEG] * (1.02 + 0.3 * z) + 0.28 + (r === 1 ? -0.1 : 0); v.copy(mid).addScaledVector(e1, Math.cos(a) * q).addScaledVector(e2, Math.sin(a) * q).addScaledVector(back, [-0.2, -0.42, -0.2, 0.5, 1.6, 4, 8, 13, 19][r]); ap.push(v.x, v.y, v.z); if (r < ROWS && k < SEG) { const o = r * (SEG + 1) + k; ai.push(o, o + 1, o + SEG + 1, o + 1, o + SEG + 2, o + SEG + 1); } }
  const ag = new THREE.BufferGeometry(); ag.setAttribute('position', new THREE.Float32BufferAttribute(ap, 3)); ag.setIndex(ai); ag.computeVertexNormals();
  ag.setAttribute('restPos', ag.attributes.position.clone()); ag.setAttribute('tint', new THREE.Float32BufferAttribute(new Float32Array(ap.length / 3), 1));
  const arm = new THREE.Mesh(ag, sleeveMaterial); arm.castShadow = arm.receiveShadow = true; group.add(arm);

  // nails: found by shooting a ray at the back of each fingertip in the bind pose
  const probe = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })), ray = new THREE.Raycaster(), nails = [];
  const palmN = V().set(0, 0, 1).applyQuaternion(restPalm.clone().invert()).multiplyScalar(side === 'right' ? -1 : 1);
  CHAINS.forEach((c, k) => {
    const d = V().subVectors(P[c[3]], P[c[2]]).normalize();
    let up = palmN.clone().negate();
    if (k === 0) up = V().crossVectors(d, palmN).multiplyScalar(side === 'right' ? 1 : -1).lerp(palmN, 0.3);
    up.addScaledVector(d, -up.dot(d)).normalize();
    const o = V().lerpVectors(P[c[2]], P[c[3]], k ? 0.95 : 0.9); ray.set(o.clone().addScaledVector(up, 4), up.clone().negate());
    const h = ray.intersectObject(probe)[0]; if (!h) return;
    const w = k === 0 ? 0.62 : k === 4 ? 0.4 : 0.5;
    const nail = new THREE.Mesh(nailGeometry(w, w * 1.3), nailMaterial); nail.castShadow = false; nail.receiveShadow = true;
    const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(V().crossVectors(d, up), d, up));
    const rel = h.point.clone().addScaledVector(up, -0.05).sub(P[c[2]]); if (k === 1) rel.addScaledVector(d, rel.dot(d) * (INDEX - 1));
    nail.userData = { j: c[2], rel, q };
    nails.push(nail); group.add(nail);
  });

  const J = NAMES.map(() => V()), Q = NAMES.map(() => new THREE.Quaternion()), one = new THREE.Vector3(1, 1, 1), short = new THREE.Vector3(1, 1, INDEX); // bones run along their own z
  const palmQ = new THREE.Quaternion();
  return {
    group, J, rest: P, restPalm,
    /** lm: 21 Vector3 in cm. Only directions and the wrist position are used. */
    pose(lm) {
      palmQ.copy(palmQuat(lm[0], lm[5], lm[9], lm[13], lm[17])).multiply(restPalm);
      J[0].copy(lm[0]); Q[0].copy(palmQ);
      CHAINS.forEach(c => {
        J[c[0]].subVectors(P[c[0]], P[0]).applyQuaternion(palmQ).add(J[0]);
        let parent = palmQ;
        for (let i = 0; i < 3; i++) {
          const a = c[i], b = c[i + 1], rd = V().subVectors(P[b], P[a]), L = rd.length() * (a >= 5 && a < 8 ? INDEX : 1);
          const want = V().subVectors(lm[b], lm[a]).normalize();
          const cur = rd.applyQuaternion(parent).normalize();
          Q[a].setFromUnitVectors(cur, want).multiply(parent);
          J[b].copy(J[a]).addScaledVector(want, L); parent = Q[a];
        }
        Q[c[3]].copy(Q[c[2]]);
      });
    },
    /** Bend one finger so its tip reaches `target` (CCD). */
    reach(k, target, iterations = 4) {
      const c = CHAINS[k], tip = J[c[3]];
      for (let it = 0; it < iterations; it++) for (let i = 2; i >= 0; i--) {
        const a = V().subVectors(tip, J[c[i]]).normalize(), b = V().subVectors(target, J[c[i]]).normalize();
        tmpQ.setFromUnitVectors(a, b).slerp(new THREE.Quaternion(), i === 2 ? 0.55 : 0.15);
        for (let j = i; j < 4; j++) { if (j > i) J[c[j]].sub(J[c[i]]).applyQuaternion(tmpQ).add(J[c[i]]); Q[c[j]].premultiply(tmpQ); }
      }
    },
    /** Bend one finger as a finger bends: every joint the same way, about `axis`, sharing the bend as a real one does.
        The fingertip lands on `target` if it is within reach. */
    bend(k, target, axis = this.axes[k]) {
      this.axes[k] = axis; const c = CHAINS[k], B = J[c[0]], l = [0, 1, 2].map(i => J[c[i]].distanceTo(J[c[i + 1]])), share = k ? [1, 0.62] : [1, 0.75];
      const to = V().subVectors(target, B), far = to.length(), n = axis.clone().addScaledVector(to, -axis.dot(to) / (far * far + 1e-6)).normalize();
      const shape = a => { const p = a * share[0], q = p + a * share[1]; return [l[0] + l[1] * Math.cos(p) + l[2] * Math.cos(q), l[1] * Math.sin(p) + l[2] * Math.sin(q)]; };
      let lo = 0.12, hi = k ? 1.75 : 1.2; for (let i = 0; i < 18; i++) { const a = (lo + hi) / 2; if (Math.hypot(...shape(a)) > far) lo = a; else hi = a; }
      const [x, y] = shape(lo), first = to.normalize().applyAxisAngle(n, -Math.atan2(y, x)), turns = [0, lo * share[0], lo * (share[0] + share[1])];
      let parent = palmQ;
      for (let i = 0; i < 3; i++) {
        const a = c[i], b = c[i + 1], want = first.clone().applyAxisAngle(n, turns[i]), cur = V().subVectors(P[b], P[a]).applyQuaternion(parent).normalize();
        Q[a].setFromUnitVectors(cur, want).multiply(parent); J[b].copy(J[a]).addScaledVector(want, l[i]); parent = Q[a];
      }
      Q[c[3]].copy(Q[c[2]]);
    },
    axes: [],
    shift(d) { for (const j of J) j.add(d); },
    tip(k, out = V()) { const c = CHAINS[k]; return out.lerpVectors(J[c[2]], J[c[3]], 0.75); },
    commit() {
      const set = (name, p, q, s = one) => newBones[order.indexOf(name)].matrix.compose(p, q, s);
      NAMES.forEach((n, i) => set(n, J[i], tmpQ.copy(Q[i]).multiply(rest[i].q), i >= 5 && i < 8 ? short : one));
      META.forEach((n, i) => set(n, V().subVectors(meta[i].p, P[0]).applyQuaternion(palmQ).add(J[0]), tmpQ.copy(palmQ).multiply(meta[i].q)));
      arm.quaternion.copy(palmQ); arm.position.copy(P[0]).applyQuaternion(palmQ).negate().add(J[0]);
      for (const m of nails) { const { j, rel, q } = m.userData; m.position.copy(rel).applyQuaternion(Q[j]).add(J[j]); m.quaternion.copy(Q[j]).multiply(q); }
    },
    /** Tapered capsules: a3 ra b3 rb stick friction, relative to `origin`. */
    /** Broad, rounded pressing surfaces behind the fingertips. A bare finger is so thin that it cuts a trench; flesh and the
        rest of the hand spread the load, so the lump is flattened and swells elsewhere.
        list: [digit, outward direction, axis half-length vector, fingertip radius, how close to `mid` it may come] */
    pads(out, origin, list, stick, mid) {
      for (const [k, away, axis, r, hold] of list) {
        const c = this.tip(k); if (mid) c.addScaledVector(away, Math.max(0, hold - V().subVectors(c, mid).dot(away)));
        c.sub(origin).addScaledVector(away, PAD - r); out.push(c.x + axis.x, c.y + axis.y, c.z + axis.z, PAD, c.x - axis.x, c.y - axis.y, c.z - axis.z, PAD, stick, 0.9);
      }
    },
    capsules(out, origin, stick, digits = 5) {
      const put = (a, b, ra, rb, s) => out.push(a.x - origin.x, a.y - origin.y, a.z - origin.z, ra, b.x - origin.x, b.y - origin.y, b.z - origin.z, rb, s, 0.5);
      CHAINS.slice(0, digits).forEach((c, k) => { for (let i = 0; i < 3; i++) put(J[c[i]], J[c[i + 1]], RAD[k][i], RAD[k][i + 1], i === 2 ? stick : stick * 0.4); });
      if (digits === 5) put(J[0], J[5], 1.5, 1.1, 0); if (digits === 5) { put(J[0], J[9], 1.5, 1.1, 0); put(J[0], J[17], 1.4, 1.0, 0); }
    },
  };
}

function nailGeometry(w, l) {
  const g = new THREE.PlaneGeometry(2, 2, 12, 12), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i), y = p.getY(i);
    const r = (Math.abs(x) ** 3.2 + Math.abs(y) ** 3.2) ** (1 / 3.2) / Math.max(Math.abs(x), Math.abs(y), 1e-6); x /= Math.max(r, 1); y /= Math.max(r, 1);
    p.setXYZ(i, x * w, y * l, 0.07 - 0.26 * w * x * x - 0.08 * y * y);
  }
  g.computeVertexNormals(); return g;
}

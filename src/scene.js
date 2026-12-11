import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { SHARDS, buildShell } from './shell.js';
import { CELL, CENTER, HALF, normalAt, onSurface } from './shape.js';

const NOISE = /* glsl */`
float h31(vec3 p){ p=fract(p*.1031); p+=dot(p,p.zyx+31.32); return fract((p.x+p.y)*p.z); }
float n3(vec3 p){ vec3 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
 return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),
            mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z); }
vec3 bumpN(vec3 N, vec3 vp, float h, float k){ vec3 sx=dFdx(vp), sy=dFdy(vp), r1=cross(sy,N), r2=cross(N,sx); float d=dot(sx,r1);
 vec3 g=sign(d)*(dFdx(h)*r1+dFdy(h)*r2); return normalize(abs(d)*N-k*g); }`;

// tilt of the table relative to the viewer's line of sight
const TILT = 0.66;
export const PLATE_N = new THREE.Vector3(0, Math.sin(TILT), Math.cos(TILT));
const PLATE_P = new THREE.Vector3(0, -2.4, -6.6);
export const PLATE = { n: PLATE_N.toArray(), d: PLATE_N.dot(PLATE_P) + 0.12 };

// soft dark line where a thumb meets the surface (thumbs given as view-space capsules)
const CAPS = { value: Array.from({ length: 8 }, () => new THREE.Vector4(0, 0, 1e4, 0.8)) };
const CONTACT = `uniform vec4 uCaps[8];
float nearThumb(vec3 p){ float d = 9.; for (int i=0;i<8;i+=2){ vec3 a=uCaps[i].xyz, b=uCaps[i+1].xyz, e=b-a; float t=clamp(dot(p-a,e)/max(dot(e,e),1e-4),0.,1.); d=min(d, length(p-a-e*t)-uCaps[i].w); } return smoothstep(-.15,.75,d); }`;
function ao(shader, expr) {
  shader.uniforms.uCaps = CAPS; shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>\n${CONTACT}`); // darken indirect and direct light in creases, with a warm bounce
  shader.fragmentShader = shader.fragmentShader.replace('#include <aomap_fragment>', `
    { float a = (${expr}) * mix(.38, 1., nearThumb(-vViewPosition)); vec3 t = mix(vec3(.50,.455,.46), vec3(1.), a);
      reflectedLight.indirectDiffuse *= t*t; reflectedLight.directDiffuse *= mix(vec3(.80,.76,.75), vec3(1.), a); reflectedLight.indirectSpecular *= a*a; }`);
}

export function createScene(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.92;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
  const scene = new THREE.Scene(); scene.background = new THREE.Color(0x0b0d15);
  const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(new RoomEnvironment(), 0.05).texture; scene.environmentIntensity = 0.42;
  const camera = new THREE.PerspectiveCamera(26, 1, 5, 140);
  const key = new THREE.DirectionalLight(0xfff1e2, 2.7); key.position.set(-11, 19, 22); key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024); Object.assign(key.shadow.camera, { left: -17, right: 17, top: 17, bottom: -17, near: 5, far: 70 }); key.shadow.bias = -0.0006; key.shadow.normalBias = 0.12; key.shadow.radius = 4;
  const rim = new THREE.DirectionalLight(0xbfd0ff, 0.55); rim.position.set(16, 6, 8); scene.add(key, rim);

  // ---------- table ----------
  const table = new THREE.Group(); table.position.copy(PLATE_P); table.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), PLATE_N); scene.add(table);
  const top = new THREE.Mesh(new THREE.PlaneGeometry(160, 160), new THREE.MeshStandardMaterial({ color: 0x05070e, roughness: 0.7, envMapIntensity: 0.2 })); top.position.z = -1.5; top.receiveShadow = true; table.add(top);
  const prof = [[0, 0], [5.6, 0], [6.1, 0.06], [6.7, 0.42], [7.1, 0.62], [9.6, 1.12], [9.95, 1.16], [10.1, 1.05], [9.9, 0.9], [7, 0.2], [6, -0.5], [0, -0.5]];
  const curve = new THREE.CatmullRomCurve3(prof.map(p => new THREE.Vector3(p[0], p[1], 0)), false, 'centripetal');
  const plateG = new THREE.LatheGeometry(curve.getPoints(70).map(p => new THREE.Vector2(Math.max(0, p.x), p.y)), 288);
  { const p = plateG.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), r = Math.hypot(x, z), a = Math.atan2(z, x), m = THREE.MathUtils.smoothstep(r, 7.1, 7.6) * (1 - THREE.MathUtils.smoothstep(r, 9.3, 9.8)); p.setY(i, p.getY(i) + m * 0.13 * Math.pow(Math.abs(Math.sin(a * 24)), 0.6)); const b = THREE.MathUtils.smoothstep(r, 9.45, 9.7) * Math.max(0, Math.sin(a * 72)) * 0.07; p.setY(i, p.getY(i) + b); } plateG.computeVertexNormals(); }
  const plate = new THREE.Mesh(plateG, new THREE.MeshPhysicalMaterial({ color: 0xd2b98a, roughness: 0.36, clearcoat: 0.35, clearcoatRoughness: 0.25, side: THREE.DoubleSide })); plate.rotation.x = Math.PI / 2; plate.castShadow = plate.receiveShadow = true; table.add(plate);

  const oval = (w, h) => { const s = new THREE.Shape(), r = h / 2; s.absarc(w / 2 - r, 0, r, -Math.PI / 2, Math.PI / 2); s.absarc(-w / 2 + r, 0, r, Math.PI / 2, Math.PI * 1.5); return s; };
  const wood = new THREE.MeshStandardMaterial({ color: 0xa8613a, roughness: 0.55 });
  wood.onBeforeCompile = s => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vO;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvO=position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vO;\n${NOISE}`).replace('#include <color_fragment>', `
      float g = n3(vec3(vO.x*.12, vO.y*.5, 3.))*9. + n3(vec3(vO.x*.6, vO.y*5., 1.))*.8; diffuseColor.rgb *= .82 + .24*smoothstep(.1,.9,fract(g)) + .08*n3(vec3(vO.x*2., vO.y*30., 0.));`);
  };
  const tray = new THREE.Group(), base = new THREE.Mesh(new THREE.ExtrudeGeometry(oval(17, 8.2), { depth: 0.35, bevelSize: 0.2, bevelThickness: 0.2, bevelSegments: 4, curveSegments: 40 }), wood);
  const ringS = oval(17.6, 8.8); ringS.holes.push(oval(16.4, 7.6));
  const ring = new THREE.Mesh(new THREE.ExtrudeGeometry(ringS, { depth: 0.9, bevelSize: 0.14, bevelThickness: 0.14, bevelSegments: 4, curveSegments: 40 }), wood);
  tray.add(base, ring); tray.position.set(7.5, 15.2, -1.2); tray.rotation.z = -0.36; tray.traverse(o => { o.castShadow = o.receiveShadow = true; }); table.add(tray);

  // ---------- spare blocks ----------
  const blockMat = new THREE.MeshPhysicalMaterial({ color: 0xeee2cb, roughness: 0.34, clearcoat: 0.55, clearcoatRoughness: 0.22 });
  const bg = new THREE.BoxGeometry(2, 2, 2, 22, 22, 22);
  { const p = bg.attributes.position, n = bg.attributes.normal; for (let i = 0; i < p.count; i++) { const q = onSurface([p.getX(i) * HALF[0], p.getY(i) * HALF[1], p.getZ(i) * HALF[2]]); p.setXYZ(i, ...q); n.setXYZ(i, ...normalAt(...q)); } }
  const spots = [[-5, 1, 0, .2], [-1.2, -1.2, 0, -.3], [3.4, .6, 0, .5], [-3.2, -.2, 3.1, .9], [1.2, .4, 3.2, -.5], [-.9, 1.9, 0.6, 1.2], [6.1, -.4, 0, 1.4]];
  const spare = new THREE.InstancedMesh(bg, blockMat, spots.length), M = new THREE.Matrix4();
  spots.forEach(([x, y, z, a], i) => spare.setMatrixAt(i, M.compose(new THREE.Vector3(x, y, z + 2.3), new THREE.Quaternion().setFromEuler(new THREE.Euler((i % 3 - 1) * .12 * (z > 1), .1 * (i % 2), a)), new THREE.Vector3(.86, .86, .86))));
  spare.castShadow = spare.receiveShadow = true; tray.add(spare);

  // ---------- the block in the hands ----------
  const block = new THREE.Group(); scene.add(block);
  const fillG = new THREE.BufferGeometry(), CAP = 60000;
  const ib = new THREE.InterleavedBuffer(new Float32Array(CAP * 10), 10).setUsage(THREE.DynamicDrawUsage);
  fillG.setAttribute('position', new THREE.InterleavedBufferAttribute(ib, 3, 0)); fillG.setAttribute('normal', new THREE.InterleavedBufferAttribute(ib, 3, 3));
  fillG.setAttribute('rest', new THREE.InterleavedBufferAttribute(ib, 3, 6)); fillG.setAttribute('ao', new THREE.InterleavedBufferAttribute(ib, 1, 9));
  fillG.setIndex(new THREE.BufferAttribute(new Uint32Array(CAP * 6), 1).setUsage(THREE.DynamicDrawUsage)); fillG.setDrawRange(0, 0);
  const fillMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.82, envMapIntensity: 1.15 });
  fillMat.onBeforeCompile = s => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 rest; attribute float ao; varying vec3 vR; varying float vA;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvR=rest*.25; vA=ao;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vR; varying float vA;\n${NOISE}`)
      .replace('#include <normal_fragment_maps>', `{ float fw = length(fwidth(vR)); float h = n3(vR*1.7)*.5 + n3(vR*5.)*.16*smoothstep(.12,.02,fw) + n3(vR*21.)*.09*smoothstep(.06,.01,fw); normal = bumpN(normal, -vViewPosition, h, .10); }`);
    ao(s, 'smoothstep(0.,.95,vA)');
  };
  const fill = new THREE.Mesh(fillG, fillMat); fill.frustumCulled = false; fill.castShadow = fill.receiveShadow = true;
  fill.scale.setScalar(CELL); fill.position.set(-CENTER[0] * CELL, -CENTER[1] * CELL, -CENTER[2] * CELL); block.add(fill);

  const tex = new THREE.DataTexture(new Float32Array(SHARDS * 8), 2, SHARDS, THREE.RGBAFormat, THREE.FloatType);
  const patch = s => {
    s.uniforms.tShard = { value: tex };
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
      attribute float shard, side; attribute vec3 seed; uniform highp sampler2D tShard; varying float vA, vSide; varying vec3 vR;
      vec3 qr(vec4 q, vec3 v){ return v + 2.*cross(q.xyz, cross(q.xyz, v) + q.w*v); }`)
      .replace('#include <beginnormal_vertex>', 'vec4 sQ = texelFetch(tShard, ivec2(1,int(shard)), 0); vec3 objectNormal = qr(sQ, normal);')
      .replace('#include <begin_vertex>', `vec4 sP = texelFetch(tShard, ivec2(0,int(shard)), 0); vec4 sQ2 = texelFetch(tShard, ivec2(1,int(shard)), 0);
        vec3 transformed = sP.xyz + qr(sQ2, position - seed); vA = sP.w; vSide = side; vR = position;`);
  };
  const shellMat = new THREE.MeshPhysicalMaterial({ color: 0xeee2cb, roughness: 0.34, clearcoat: 0.55, clearcoatRoughness: 0.22 });
  shellMat.onBeforeCompile = s => {
    patch(s);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying float vA, vSide; varying vec3 vR;\n${NOISE}`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = roughness + .06*n3(vR*5.) + .35*step(.5,vSide);');
    ao(s, 'vA');
  };
  const depthMat = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }); depthMat.onBeforeCompile = patch;
  const shell = new THREE.Mesh(new THREE.BufferGeometry(), shellMat); shell.customDepthMaterial = depthMat; shell.frustumCulled = false; shell.castShadow = shell.receiveShadow = true; block.add(shell);

  function newShell(seed) {
    const g = buildShell(seed), b = new THREE.BufferGeometry(), sd = new Float32Array(g.pos.length);
    g.shard.forEach((s, i) => sd.set(g.seeds[s], i * 3));
    for (const [k, v, n] of [['position', g.pos, 3], ['normal', g.nrm, 3], ['shard', g.shard, 1], ['side', g.side, 1], ['seed', sd, 3]]) b.setAttribute(k, new THREE.BufferAttribute(v, n));
    shell.geometry.dispose(); shell.geometry = b;
    g.seeds.forEach((s, i) => tex.image.data.set([...s, 1, 0, 0, 0, 1], i * 8)); tex.needsUpdate = true;
    fillG.setDrawRange(0, 0);
  }

  // ---------- skin ----------
  const skin = new THREE.MeshStandardMaterial({ color: 0xcf8d6a, roughness: 0.52, envMapIntensity: 1.1 });
  skin.onBeforeCompile = s => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float tint; attribute vec3 restPos; varying float vT; varying vec3 vR;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvT=tint; vR=restPos;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying float vT; varying vec3 vR;\n${NOISE}`)
      .replace('#include <color_fragment>', `float m = n3(vR*1.3)*.6+n3(vR*3.7)*.4; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.80,.36,.27), .55*vT + .16*(m-.5)); diffuseColor.rgb *= .95+.1*m;`)
      .replace('#include <normal_fragment_maps>', 'normal = bumpN(normal, -vViewPosition, n3(vR*16.)*.5+n3(vR*34.)*.3, .022);')
      .replace('#include <aomap_fragment>', `{ float nl = dot(normal, normalize(vec3(-.35,.6,.7))); reflectedLight.directDiffuse += diffuseColor.rgb*vec3(.34,.10,.06)*smoothstep(-.55,.15,nl)*smoothstep(.65,.0,nl); }`);
  };
  const ghost = () => { // outline hand for the starting pose
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: true, uniforms: { c: { value: new THREE.Color(0xfff1d8) }, k: { value: 0 } },
      vertexShader: `#include <common>\n#include <skinning_pars_vertex>\nvarying vec3 n, v; void main(){\n#include <beginnormal_vertex>\n#include <skinbase_vertex>\n#include <skinnormal_vertex>\n#include <begin_vertex>\n#include <skinning_vertex>\nvec4 p = modelViewMatrix*vec4(transformed,1.); n = normalMatrix*objectNormal; v = -p.xyz; gl_Position = projectionMatrix*p; }`,
      fragmentShader: `varying vec3 n, v; uniform vec3 c; uniform float k; void main(){ float f = 1.-abs(dot(normalize(n),normalize(v))); gl_FragColor = vec4(mix(c, vec3(.45,.95,.6), k), .10 + .85*pow(f,1.6)); }` });
    return m;
  };
  const nail = new THREE.MeshPhysicalMaterial({ color: 0xe9b5a2, roughness: 0.25, clearcoat: 0.7, clearcoatRoughness: 0.15, side: THREE.DoubleSide });

  const sleeve = new THREE.MeshStandardMaterial({ color: 0x39435a, roughness: 0.95, side: THREE.DoubleSide });
  sleeve.onBeforeCompile = s => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vR;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvR=position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vR;\n${NOISE}`).replace('#include <normal_fragment_maps>', 'normal = bumpN(normal, -vViewPosition, n3(vR*vec3(9.,9.,9.))*.5+n3(vR*2.)*.8, .05);');
  };

  // ---------- still background, drawn once ----------
  // Table, plate, tray and spare blocks never move: render them once, then show the picture behind the live
  // scene. Live shadows land on an invisible catcher over the plate.
  const still = new THREE.Scene(); still.background = scene.background; still.environment = scene.environment; still.environmentIntensity = scene.environmentIntensity;
  const baked = new THREE.WebGLRenderTarget(4, 4, { samples: 4, type: THREE.HalfFloatType });
  const catcher = new THREE.Mesh(new THREE.CircleGeometry(16, 48), new THREE.ShadowMaterial({ opacity: 0.42, color: 0x0a0604 }));
  catcher.position.copy(PLATE_P).addScaledVector(PLATE_N, 0.04); catcher.quaternion.copy(table.quaternion); catcher.receiveShadow = true; scene.add(catcher);
  scene.remove(table); still.add(table);
  function bake() {
    const s = renderer.getDrawingBufferSize(new THREE.Vector2()); baked.setSize(s.x, s.y);
    still.add(key, rim); renderer.shadowMap.needsUpdate = true; renderer.setRenderTarget(baked); renderer.render(still, camera); renderer.setRenderTarget(null);
    scene.add(key, rim); scene.background = baked.texture;
  }

  const gl = renderer.getContext(); let fence = null, asked = 0;
  let quality = 1, budget = 2.0e6;
  function resize() {
    const w = canvas.clientWidth || innerWidth, h = canvas.clientHeight || innerHeight, a = w / h;
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5, Math.sqrt(budget / (w * h))) * quality); renderer.setSize(w, h, false);
    const view = Math.max(15.2, 13.5 / a), d = view / 2 / Math.tan(camera.fov * Math.PI / 360);
    camera.aspect = a; camera.position.set(0, 0.7, d); camera.lookAt(0, 0.7, 0); camera.updateProjectionMatrix(); camera.updateMatrixWorld(); bake();
  }
  addEventListener('resize', resize); resize();
  return {
    renderer, scene, camera, block, skin, nail, sleeve, ghost, newShell, plate,
    /** Fewer pixels while the camera is on: hand tracking shares this GPU. */
    setBudget(px) { budget = px; resize(); },
    setQuality(q) { quality = q; resize(); }, get quality() { return quality; },
    update(f) {
      tex.image.data.set(f.shards); tex.needsUpdate = true; if (!f.verts) return;
      ib.array.set(f.verts); ib.clearUpdateRanges(); ib.addUpdateRange(0, f.verts.length); ib.needsUpdate = true;
      if (!f.index) return; // the lump keeps the same triangles throughout
      const ix = fillG.index; ix.array.set(f.index); ix.clearUpdateRanges(); ix.addUpdateRange(0, f.index.length); ix.needsUpdate = true;
      fillG.setDrawRange(0, f.index.length);
    },
    contact(j) { for (let i = 0; i < 8; i++) { const c = CAPS.value[i]; if (j[i]) { const p = j[i].clone().applyMatrix4(camera.matrixWorldInverse); c.set(p.x, p.y, p.z, 0.72); } else c.set(0, 0, 1e4, 0.72); } },
    render() { renderer.render(scene, camera); if (fence) gl.deleteSync(fence); fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); asked = performance.now(); gl.flush(); },
    /** Has the graphics chip finished the last picture? Queueing another behind it would keep hand tracking waiting. */
    get idle() { if (fence && gl.clientWaitSync(fence, 0, 0) === gl.TIMEOUT_EXPIRED && performance.now() - asked < 300) return false; if (fence) gl.deleteSync(fence); fence = null; return true; },
  };
}

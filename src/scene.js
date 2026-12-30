import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { SHARDS, buildShell } from './shell.js';
import { CELL, CENTER } from './shape.js';
import { KINDS, ORDER } from './kinds.js';

const NOISE = /* glsl */`
float h31(vec3 p){ p=fract(p*.1031); p+=dot(p,p.zyx+31.32); return fract((p.x+p.y)*p.z); }
float n3(vec3 p){ vec3 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
 return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),
            mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z); }
vec3 bumpN(vec3 N, vec3 vp, float h, float k){ vec3 sx=dFdx(vp), sy=dFdy(vp), r1=cross(sy,N), r2=cross(N,sx); float d=dot(sx,r1);
 vec3 g=sign(d)*(dFdx(h)*r1+dFdy(h)*r2); return normalize(abs(d)*N-k*g); }`;
// Clear film drawn tight over something soft: sharp ridges between smooth, slack patches. Height at p, about 0…1.
const FILM = /* glsl */`uniform float uFilm;
float film(vec3 p){ vec3 q=p+.7*vec3(n3(p*.8),n3(p*.8+9.),n3(p*.8+17.)); float a=1.-abs(2.*n3(q*1.5)-1.), b=1.-abs(2.*n3(q*3.4+5.)-1.); return a*a*.7+b*b*.3; }`;
const filmed = s => { // the shine follows the film, not what is under it
  s.fragmentShader = s.fragmentShader.replace('#include <clearcoat_normal_fragment_begin>', `#include <clearcoat_normal_fragment_begin>
    #ifdef USE_CLEARCOAT
    if (uFilm > .001) { vec3 V = normalize(vViewPosition); float f = dot(clearcoatNormal, V); // seen edge-on a wrinkle must not turn away from the viewer, or it goes black
      vec3 c = bumpN(clearcoatNormal, -vViewPosition, film(vR), uFilm*smoothstep(.1,.55,f)); clearcoatNormal = normalize(c + V*max(0., .25 - dot(c, V))); }
    #endif`);
};

// Two ways to set the table. tilt: of the table relative to the viewer's line of sight · at: middle of the plate · size: of everything on the table
// · wide, high: least that must be in view, cm; room: or this much beside the toy, for fingers to come in from the sides · sharp: most screen pixels per CSS pixel · mid: height in the middle of the picture · sun, bright, sky, shade, blur: the light and its shadows
export const BED = 1.95; // cm: how high above the plate the middle of a toy lies
const flat = tilt => new THREE.Vector3(0, Math.sin(tilt), Math.cos(tilt));
const SEATS = {
  hands: { tilt: 0.66, at: new THREE.Vector3(0, -2.4, -6.6), size: 1, wide: 12.6, high: 15.2, mid: 0.7, sharp: 1.5, sun: [-11, 19, 22], bright: 2.7, sky: 0.42, shade: 0.42, blur: 4 },   // hands hold the toy above the plate
  touch: { tilt: 0.24, at: flat(0.24).multiplyScalar(-BED), size: 0.74, room: 2.9, high: 11.5, mid: 0.5, sharp: 2, sun: [-17, 17, 15], bright: 2.35, sky: 0.32, shade: 0.36, blur: 5 }, // lower light, so that dents show  // it lies on the plate, seen from above, about as big as a real one
};
export const PLATE_N = new THREE.Vector3(), PLATE = { n: [0, 0, 1], d: 0 };

// soft dark line where a thumb meets the surface (thumbs given as view-space capsules)
const CAPS = { value: Array.from({ length: 8 }, () => new THREE.Vector4(0, 0, 1e4, 0.8)) };
const CONTACT = `uniform vec4 uCaps[8];
float nearThumb(vec3 p){ float d = 9.; for (int i=0;i<8;i+=2){ vec3 a=uCaps[i].xyz, b=uCaps[i+1].xyz, e=b-a; float t=clamp(dot(p-a,e)/max(dot(e,e),1e-4),0.,1.); d=min(d, length(p-a-e*t)-uCaps[i].w); } return smoothstep(-.15,.75,d); }`;
function ao(shader, expr, deep = 'vec3(.50,.455,.46)', more = '') {
  shader.uniforms.uCaps = CAPS; shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>\n${CONTACT}`); // darken indirect and direct light in creases, with a warm bounce
  shader.fragmentShader = shader.fragmentShader.replace('#include <aomap_fragment>', `
    { float a = (${expr}) * mix(.38, 1., nearThumb(-vViewPosition)); vec3 t = mix(${deep}, vec3(1.), a);
      reflectedLight.indirectDiffuse *= t*t; reflectedLight.directDiffuse *= mix(vec3(.80,.76,.75), vec3(1.), a); reflectedLight.indirectSpecular *= a*a; }
    ${more}`);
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
  const table = new THREE.Group(); scene.add(table); // placed by sit()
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

  // ---------- one of each toy ----------
  const cast = new Map(), solidOf = shape => { // one mesh per shape
    if (cast.has(shape)) return cast.get(shape); const g = new THREE.BoxGeometry(2, 2, 2, 22, 22, 22), p = g.attributes.position, n = g.attributes.normal, h = shape.half;
    for (let i = 0; i < p.count; i++) { const q = shape.onSurface([p.getX(i) * h[0], p.getY(i) * h[1], p.getZ(i) * h[2]]); p.setXYZ(i, ...q); n.setXYZ(i, ...shape.normalAt(...q)); } cast.set(shape, g); return g;
  };
  const spots = [[-5.7, .1, .2], [-1.95, -.2, -.14], [1.8, .2, .12], [5.4, 0, 1.9]], spare = {};
  ORDER.forEach((id, i) => {
    const [x, y, a] = spots[i], m = new THREE.Mesh(solidOf(KINDS[id].shape), new THREE.MeshPhysicalMaterial({ clearcoatRoughness: 0.22, ...KINDS[id].shell })); m.scale.setScalar(.66); m.position.set(x, y, 1.75); m.rotation.z = a;
    m.castShadow = m.receiveShadow = true; m.userData.kind = id; spare[id] = m; tray.add(m);
  });

  // ---------- the block in the hands ----------
  const block = new THREE.Group(); scene.add(block);
  const fillG = new THREE.BufferGeometry(), CAP = 60000;
  const ib = new THREE.InterleavedBuffer(new Float32Array(CAP * 10), 10).setUsage(THREE.DynamicDrawUsage);
  fillG.setAttribute('position', new THREE.InterleavedBufferAttribute(ib, 3, 0)); fillG.setAttribute('normal', new THREE.InterleavedBufferAttribute(ib, 3, 3));
  fillG.setAttribute('rest', new THREE.InterleavedBufferAttribute(ib, 3, 6)); fillG.setAttribute('ao', new THREE.InterleavedBufferAttribute(ib, 1, 9));
  const yolk = new THREE.BufferAttribute(new Float32Array(CAP), 1).setUsage(THREE.DynamicDrawUsage); fillG.setAttribute('yolk', yolk);
  fillG.setIndex(new THREE.BufferAttribute(new Uint32Array(CAP * 6), 1).setUsage(THREE.DynamicDrawUsage)); fillG.setDrawRange(0, 0);
  const fillMat = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.82, clearcoatRoughness: 0.12, envMapIntensity: 1.15 });
  // a filling in layers: white, the yolk that breaks out of it, and the one colour they end up as
  const uni = { uFlour: { value: 0 }, uPull: { value: 0 }, uSkin: { value: new THREE.Color() }, uGlow: { value: new THREE.Color() }, uFilm: { value: 0 }, uCrumb: { value: 0 }, uLayers: { value: 0 }, uMix: { value: 0 }, uWhite: { value: new THREE.Color() }, uYolk: { value: new THREE.Color() }, uBlend: { value: new THREE.Color() } };
  fillMat.onBeforeCompile = s => {
    Object.assign(s.uniforms, uni); filmed(s);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 rest; attribute float ao, yolk; varying vec3 vR; varying float vA, vY;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvR=rest*.25; vA=ao; vY=yolk;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vR; varying float vA, vY; uniform float uLayers, uMix, uFlour, uPull; uniform vec3 uWhite, uYolk, uBlend, uSkin, uGlow; float flour = 0.;\n${NOISE}\n${FILM}`)
      .replace('#include <color_fragment>', `if (uLayers > .5) {
        float a = n3(vR*1.2)*.55 + n3(vR*3.3)*.3 + n3(vR*9.)*.15, y = smoothstep(-.04, .05, vY*1.1 + uMix*1.5 - .12 - a);
        vec3 q = vR + 1.2*vec3(n3(vR*.9), n3(vR*.9+7.), n3(vR*.9+13.)); float s = n3(q*vec3(1.6,4.6,1.6));
        vec3 c = mix(uWhite*(.93+.1*a), uYolk*(.9+.2*a), y);
        c = mix(c, uWhite, .75*smoothstep(.56,.7,s)*smoothstep(.12,.4,uMix)*(1.-smoothstep(.6,1.,uMix))); // white dragged through it
        diffuseColor.rgb = mix(c, uBlend*(.9+.2*s), smoothstep(.45,1.,uMix)); }
      else if (uFlour > .5) { // rice cake: smooth, moist skin under a patchy dusting of flour, which fingers rub off and pulling thins out
        vec3 q = mat3(0.,.8,.6, -.8,.36,-.48, -.6,-.48,.64)*vR, w = q + .5*vec3(n3(q*2.), n3(q*2.+9.), n3(q*2.+17.)); // turned and warped, or its grid shows
        float g = n3(w*1.3)*.4 + n3(w.yzx*2.9)*.35 + n3(q*8.)*.25, grain = n3(q*30.);
        flour = smoothstep(.0, .8, g*.8 + .38 - .72*clamp(vY + uPull*.5, 0., 1.)) * (.74 + .26*grain);
        diffuseColor.rgb = mix(uSkin*(.94+.1*g), vec3(1.,.94,.925), .62*flour); }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = uFlour > .5 ? mix(.36, .96, flour) : roughness;')
      .replace('#include <emissivemap_fragment>', 'if (uLayers > .5) totalEmissiveRadiance += diffuseColor.rgb*vec3(.22,.13,.10)*vA;') // light carries a little way into it
      .replace('#include <normal_fragment_maps>', `{ float fw = length(fwidth(vR)); float h = n3(vR*1.7)*.5 + n3(vR*5.)*.16*smoothstep(.12,.02,fw) + n3(vR*21.)*.09*smoothstep(.06,.01,fw); if (uFlour > .5) h = n3(vR*1.1)*.35 + flour*(.10 + .10*n3(vR*21.)*smoothstep(.06,.01,fw)); normal = bumpN(normal, -vViewPosition, h, .10); }`);
    ao(s, 'smoothstep(0.,.95,vA)', 'mix(vec3(.50,.455,.46), vec3(.70,.40,.42), uFlour)', `if (uFlour > .5) { // light goes a little way in and comes out again: shade is never grey, and the edge of it glows
      float nl = dot(normal, normalize(vec3(-.35,.6,.7))), nv = clamp(dot(normal, normalize(vViewPosition)), 0., 1.);
      reflectedLight.directDiffuse += diffuseColor.rgb*uGlow*(.30*smoothstep(-.8,.1,nl)*smoothstep(.75,-.1,nl) + .10*uPull);
      reflectedLight.indirectDiffuse += vec3(1.,.93,.92)*flour*.14*pow(1.-nv, 2.4); }`); // flour catches light edge-on
  };
  const fill = new THREE.Mesh(fillG, fillMat); fill.frustumCulled = false; fill.castShadow = fill.receiveShadow = true;
  fill.scale.setScalar(CELL); fill.position.set(-CENTER[0] * CELL, -CENTER[1] * CELL, -CENTER[2] * CELL); block.add(fill);

  const tex = new THREE.DataTexture(new Float32Array(SHARDS * 12), 3, SHARDS, THREE.RGBAFormat, THREE.FloatType);
  const patch = s => {
    s.uniforms.tShard = { value: tex };
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
      attribute float shard, side, rim; attribute vec3 seed; uniform highp sampler2D tShard; varying float vA, vSide, vWet, vRim; varying vec3 vR;
      vec3 qr(vec4 q, vec3 v){ return v + 2.*cross(q.xyz, cross(q.xyz, v) + q.w*v); }`)
      .replace('#include <beginnormal_vertex>', 'vec4 sQ = texelFetch(tShard, ivec2(1,int(shard)), 0); vec3 objectNormal = qr(sQ, normal);')
      .replace('#include <begin_vertex>', `vec4 sP = texelFetch(tShard, ivec2(0,int(shard)), 0); vec4 sQ2 = texelFetch(tShard, ivec2(1,int(shard)), 0);
        vec3 transformed = sP.xyz + qr(sQ2, position - seed); vA = sP.w; vSide = side; vR = position; vRim = rim; vWet = texelFetch(tShard, ivec2(2,int(shard)), 0).x;`);
  };
  const shellMat = new THREE.MeshPhysicalMaterial({ color: 0xeee2cb, roughness: 0.34, clearcoat: 0.55, clearcoatRoughness: 0.22 });
  shellMat.onBeforeCompile = s => {
    patch(s); Object.assign(s.uniforms, uni); filmed(s);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying float vA, vSide, vWet, vRim; varying vec3 vR; uniform float uMix, uCrumb; uniform vec3 uYolk, uBlend;\n${NOISE}\n${FILM}`)
      .replace('#include <color_fragment>', `if (vWet > .001) { float a = n3(vR*1.2)*.55 + n3(vR*3.3)*.3 + n3(vR*9.)*.15; // yolk creeping in from the cracks
        diffuseColor.rgb = mix(diffuseColor.rgb, mix(uYolk*(.9+.2*a), uBlend, smoothstep(.45,1.,uMix)), smoothstep(-.03, .05, vWet*1.35 - vRim*.45 - n3(vR*.75+3.)*.95 - a*.25) * (1. - step(.5,vSide)*(1.-uMix))); }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = roughness + .06*n3(vR*5.) + .35*step(.5,vSide);').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb*.3*uCrumb*step(.5,vSide);');
    ao(s, 'vA');
  };
  const depthMat = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }); depthMat.onBeforeCompile = patch;
  const shell = new THREE.Mesh(new THREE.BufferGeometry(), shellMat); shell.customDepthMaterial = depthMat; shell.frustumCulled = false; shell.castShadow = shell.receiveShadow = true; block.add(shell);

  // ---------- the clear bag round it ----------
  // Two sheets welded along a wavy edge. It lies on what is in it (that is the shine above); this is the loose part that stands out all round:
  // next to nothing but a few thin glints where it is folded.
  const bagG = new THREE.CircleGeometry(1, 96), bagMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.3, envMapIntensity: 1, side: THREE.DoubleSide, transparent: true, depthWrite: false, premultipliedAlpha: true });
  const bagSize = { value: new THREE.Vector2(4.2, 3.3) };
  bagMat.onBeforeCompile = s => {
    s.uniforms.uSize = bagSize; s.uniforms.uFilm = { value: 0 };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform vec2 uSize; varying vec3 vR; varying float vE;').replace('#include <begin_vertex>', `float e = length(position.xy), t = atan(position.y, position.x); vE = e;
      vec2 o = e < .01 ? vec2(0.) : position.xy/e * e / pow(pow(abs(cos(t)), 3.4) + pow(abs(sin(t)), 3.4), 1./3.4); // between an oval and a rectangle
      vec3 transformed = vec3(o*uSize*(1. + e*.014*sin(t*46.)), -.3); vR = vec3(o*vec2(4.,3.2), 0.);`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vR; varying float vE;\n${NOISE}\n${FILM}`)
      .replace('#include <opaque_fragment>', `vec3 q = vR + 3.7 + .9*vec3(n3(vR*.7), n3(vR*.7+9.), 0.); float r1 = 1.-abs(2.*n3(q*.95)-1.), r2 = 1.-abs(2.*n3(q*vec3(2.6,1.3,1.)+4.)-1.), lit = n3(vR*1.1+20.);
        float fold = pow(r1, 26.)*smoothstep(.42,.7,lit) + .55*pow(r2, 34.)*smoothstep(.5,.75,1.-lit), sheen = .02*smoothstep(.55,.95,n3(q*.6+31.));
        float weld = smoothstep(.022,.0,abs(vE-.985)) + .45*smoothstep(.012,.0,abs(vE-.915)), a = clamp(.02 + sheen + .13*min(fold,.8) + .07*weld*(.4+.9*lit), 0., 1.);
        gl_FragColor = vec4(vec3(.90,.95,1.)*a*.5, a*.55);`)
      .replace('#include <premultiplied_alpha_fragment>', '');
  };
  const bag = new THREE.Mesh(bagG, bagMat); bag.frustumCulled = false; bag.visible = false; block.add(bag);

  let inHand = null, half = KINDS.classic.shape.half, seat = null; // seat: how the table is set now, see SEATS
  function newShell(seed, kind = 'classic') {
    const K = KINDS[kind]; for (const [m, look] of [[shellMat, K.shell], [fillMat, K.fill]]) { const { color, ...rest } = look; m.color.set(color); Object.assign(m, { clearcoat: 0, ...rest }); m.needsUpdate = true; }
    uni.uLayers.value = K.layers ? 1 : 0; uni.uFlour.value = K.flour ? 1 : 0; uni.uPull.value = 0; if (K.flour) { uni.uSkin.value.set(K.flour.skin); uni.uGlow.value.set(K.flour.glow); } block.scale.setScalar(1);
    uni.uCrumb.value = K.bag ? 1 : 0; uni.uMix.value = uni.uFilm.value = 0; if (K.layers) { uni.uWhite.value.set(K.layers.white); uni.uYolk.value.set(K.layers.yolk); uni.uBlend.value.set(K.layers.blend); }
    bag.visible = K.bag; half = K.shape.half; bagSize.value.set(half[0] + 0.85, half[1] + 0.95);
    dustMat.color.set(K.fill.color).lerp(new THREE.Color(0xffffff), 0.35); specks.fill(1e4); dustG.attributes.position.needsUpdate = true; flying.clear(); shell.visible = !K.bare;
    if (inHand !== kind) { for (const id in spare) spare[id].visible = id !== kind; inHand = kind; if (seat.room) resize(); else bake(); } // the one in your hands is not on the tray
    const g = buildShell(seed, true, K), b = new THREE.BufferGeometry(), sd = new Float32Array(g.pos.length);
    g.shard.forEach((s, i) => sd.set(g.seeds[s], i * 3));
    for (const [k, v, n] of [['position', g.pos, 3], ['normal', g.nrm, 3], ['shard', g.shard, 1], ['side', g.side, 1], ['rim', g.rim, 1], ['seed', sd, 3]]) b.setAttribute(k, new THREE.BufferAttribute(v, n));
    shell.geometry.dispose(); shell.geometry = b;
    g.seeds.forEach((s, i) => tex.image.data.set([...s, 1, 0, 0, 0, 1, 0, 0, 0, 0], i * 12)); tex.needsUpdate = true;
    fillG.setDrawRange(0, 0);
  }

  // ---------- powder ----------
  const SPECKS = 360, specks = new Float32Array(SPECKS * 3).fill(1e4), flying = new Map(), dustG = new THREE.BufferGeometry(); let nextSpeck = 0;
  dustG.setAttribute('position', new THREE.BufferAttribute(specks, 3).setUsage(THREE.DynamicDrawUsage));
  const dot = document.createElement('canvas'); dot.width = dot.height = 32; { const c = dot.getContext('2d'), g = c.createRadialGradient(16, 16, 2, 16, 16, 15); g.addColorStop(0, '#fff'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(0, 0, 32, 32); }
  const dustMat = new THREE.PointsMaterial({ size: 0.2, map: new THREE.CanvasTexture(dot), transparent: true, opacity: 0.9, depthWrite: false });
  const dust = new THREE.Points(dustG, dustMat); dust.frustumCulled = false; scene.add(dust);
  /** n specks fly off around p (world cm), drift down and stay on the plate. */
  function puff(p, n) { for (; n > 0; n--) { const i = nextSpeck++ % SPECKS, r = () => Math.random() - 0.5; specks.set([p.x + r() * 1.1, p.y + r() * 1.1, p.z + r() * 0.6], i * 3); flying.set(i, [r() * 9, r() * 7 + 2, 2 + Math.random() * 4]); } }
  function drift(dt) {
    if (!flying.size) return; const g = 34, slow = Math.exp(-dt * 1.8);
    for (const [i, v] of flying) {
      let under = PLATE.d; for (let a = 0; a < 3; a++) { v[a] = (v[a] - PLATE.n[a] * g * dt) * slow; specks[i * 3 + a] += v[a] * dt; under -= PLATE.n[a] * specks[i * 3 + a]; }
      if (under > 0) { for (let a = 0; a < 3; a++) specks[i * 3 + a] += PLATE.n[a] * under; flying.delete(i); }
    }
    dustG.attributes.position.needsUpdate = true;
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
  const catcher = new THREE.Mesh(new THREE.CircleGeometry(16, 48), new THREE.ShadowMaterial({ color: 0x0a0604 }));
  catcher.receiveShadow = true; scene.add(catcher);
  /** Set the table: 'hands' or 'touch'. */
  function sit(name) {
    if (seat === SEATS[name]) return; seat = SEATS[name]; PLATE_N.copy(flat(seat.tilt)); PLATE.n = PLATE_N.toArray(); PLATE.d = PLATE_N.dot(seat.at) + 0.12 * seat.size;
    key.position.set(...seat.sun); key.intensity = seat.bright; key.shadow.radius = seat.blur; catcher.material.opacity = seat.shade; scene.environmentIntensity = still.environmentIntensity = seat.sky;
    table.position.copy(seat.at); table.scale.setScalar(seat.size); table.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), PLATE_N);
    catcher.position.copy(seat.at).addScaledVector(PLATE_N, 0.04); catcher.quaternion.copy(table.quaternion); resize();
  }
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
    renderer.setPixelRatio(Math.min(devicePixelRatio, seat.sharp, Math.sqrt(budget / (w * h))) * quality); renderer.setSize(w, h, false);
    const view = Math.max(seat.high, (seat.wide || 2 * half[0] + seat.room) / a), d = view / 2 / Math.tan(camera.fov * Math.PI / 360);
    camera.aspect = a; camera.position.set(0, seat.mid, d); camera.lookAt(0, seat.mid, 0); camera.updateProjectionMatrix(); camera.updateMatrixWorld(); bake();
  }
  addEventListener('resize', resize); sit('hands');
  return {
    puff, drift, sit,
    /** The toy as a whole spreads by this share, and gets as much thinner. */
    spread(k) { block.scale.set(1 + k, 1 + k, 1 / (1 + k) ** 2); },
    /** Which toy on the tray is under this point of the screen? */
    pick(x, y) { const b = canvas.getBoundingClientRect(), r = new THREE.Raycaster(); r.setFromCamera({ x: (x - b.left) / b.width * 2 - 1, y: 1 - (y - b.top) / b.height * 2 }, camera); return r.intersectObjects(Object.values(spare).filter(m => m.visible), false)[0]?.object.userData.kind ?? null; },
    /** 0 as usual … 1 dimmed and warm, for the calm mode. */
    mood(k) { renderer.toneMappingExposure = 0.92 - 0.3 * k; key.color.setRGB(1, 0.88 - 0.14 * k, 0.76 - 0.3 * k); },
    renderer, scene, camera, block, skin, nail, sleeve, ghost, newShell, plate,
    /** Fewer pixels while the camera is on: hand tracking shares this GPU. */
    setBudget(px) { budget = px; resize(); },
    setQuality(q) { quality = q; resize(); }, get quality() { return quality; },
    update(f) {
      tex.image.data.set(f.shards); tex.needsUpdate = true; uni.uMix.value = f.mixed; uni.uPull.value = Math.min(1, f.pulled / 2.5); if (bag.visible) uni.uFilm.value += ((f.cracked ? 0.05 + 0.12 * Math.min(1, f.broken + f.mixed) : 0.01) - uni.uFilm.value) * 0.06;
      if (!f.verts) return; const v = f.verts;
      if (f.yolk) { yolk.array.set(f.yolk); yolk.clearUpdateRanges(); yolk.addUpdateRange(0, f.yolk.length); yolk.needsUpdate = true; }
      if (bag.visible) { let x = 0, y = 0; for (let o = 0; o < v.length; o += 10) { x = Math.max(x, Math.abs(v[o] - CENTER[0])); y = Math.max(y, Math.abs(v[o + 1] - CENTER[1])); } const s = bagSize.value; s.x += (Math.max(half[0] + 0.6, x * CELL + 0.55) - s.x) * 0.2; s.y += (Math.max(half[1] + 0.7, y * CELL + 0.65) - s.y) * 0.2; } // it fills out as the lump spreads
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

import * as THREE from 'three';
import { Water } from 'three/addons/objects/Water.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';
import { sound } from './audio.js';

window.__ready = true;
gsap.registerPlugin(ScrollTrigger);
const root = document.documentElement;
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const small = innerWidth < 760 || matchMedia('(pointer: coarse)').matches;
const $ = (q) => document.querySelector(q);

const gateBar = $('.gate-bar i');
const gateText = $('.gate-text');
const setLoad = (p, text) => { gateBar.style.transform = `scaleX(${p})`; if (text) gateText.textContent = text; };

/* ============================================================
   Journey value s:
   0 hero · 1 VIT Bhopal · 2 Kolkata · 3 Bristol · 4–7 research · 8 rest
   ============================================================ */
const ABOUT = 3;
const STAGES = 7;
const state = { s: 0, target: 0 };
const view = { yaw: 0, pitch: 0, zoom: 1, ty: 0, tp: 0, tz: 1 };   // the visitor's own look-around

let seed = 11;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const col = (r, g, b) => new THREE.Color().setRGB(r, g, b); // linear; values over 1 bloom
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const UP = V(0, 1, 0);

const FOG_GLSL = /* glsl */`
  uniform vec3 uFogColor; uniform float uFogDensity;
  vec3 applyFog(vec3 c, vec3 wp){
    float d = length(wp - cameraPosition);
    float f = 1.0 - exp(-uFogDensity * uFogDensity * d * d);
    return mix(c, uFogColor, clamp(f, 0.0, 1.0));
  }`;
const fog = { uFogColor: { value: col(0.018, 0.024, 0.048) }, uFogDensity: { value: small ? 0.0058 : 0.005 } };
const shared = { uTime: { value: 0 }, uMove: { value: 0 } };
const VERT = `varying vec3 vW; varying vec3 vN; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * w; }`;
const IVERT = `varying vec3 vW; varying vec3 vN; void main(){ mat4 m = modelMatrix * instanceMatrix; vec4 w = m * vec4(position, 1.0); vW = w.xyz; vN = normalize(mat3(m) * normal); gl_Position = projectionMatrix * viewMatrix * w; }`;

/* ---------- The map: one river runs from India (east) to Bristol (west) ---------- */
const PITCH = 14;
const R = small ? 6 : 9;
const EDGE = R * PITCH;
const SITE = V(21, 0, 21);
const TOWER = V(42, 0, -42);
const LIB_Z = -22, LIB_X0 = -70, LIB_STEP = 4.3, STACKS = 12;
const CLIFTON = V(70, 0, 0);
const HOWRAH = V(430, 0, 0);
const TCS = V(330, 0, -48);
const VIT = V(762, 0, -82);
const halfW = (x) => 13 + 34 * Math.exp(-((x - HOWRAH.x) ** 2) / (2 * 95 * 95));   // the Hooghly widens at Kolkata

let renderer, scene, camera, composer, water;
const parts = {};

function shader(frag, uniforms = {}, instanced = false, extra = {}) {
  return new THREE.ShaderMaterial({ uniforms: { ...fog, ...shared, ...uniforms }, vertexShader: instanced ? IVERT : VERT, fragmentShader: FOG_GLSL + 'uniform float uTime;\n' + frag, ...extra });
}

// Glowing points (lamps) with fog; optional blink.
function lights(positions, rgb, size, blink = 0) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('aPhase', new THREE.BufferAttribute(new Float32Array(positions.length / 3).map(() => rnd()), 1));
  return new THREE.Points(g, new THREE.ShaderMaterial({
    uniforms: { ...fog, ...shared, uCol: { value: col(...rgb) }, uSize: { value: size }, uBlink: { value: blink }, uPix: { value: Math.min(devicePixelRatio, 1.75) } },
    transparent: true, depthWrite: false,
    vertexShader: `attribute float aPhase; uniform float uSize, uPix, uTime, uBlink; varying vec3 vW; varying float vOn;
      void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vec4 mv = viewMatrix * w;
        vOn = uBlink > 0.0 ? step(0.82, fract(uTime * 0.45 + aPhase)) : 0.85 + 0.15 * sin(uTime * 2.0 + aPhase * 30.0);
        gl_PointSize = uSize * uPix * (260.0 / -mv.z); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: FOG_GLSL + `uniform vec3 uCol; varying vec3 vW; varying float vOn;
      void main(){ float d = length(gl_PointCoord - 0.5); float a = smoothstep(0.5, 0.1, d) * vOn; if (a < 0.01) discard;
        gl_FragColor = vec4(applyFog(uCol, vW), a); }`,
  }));
}

// Beams between two points, as one instanced mesh (bridge trusses, chains).
function beams(list, material) {
  material.vertexShader = IVERT;
  const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), material, list.length);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), dir = new THREE.Vector3(), mid = new THREE.Vector3();
  list.forEach(([a, b, t], i) => {
    dir.subVectors(b, a); const len = dir.length();
    q.setFromUnitVectors(V(0, 0, 1), dir.normalize());
    mid.addVectors(a, b).multiplyScalar(0.5);
    mesh.setMatrixAt(i, m.compose(mid, q, V(t, t, len)));
  });
  return mesh;
}

// A tileable normal map for the water, made from integer-frequency waves (no image download).
function waterNormals() {
  const N = 256, c = document.createElement('canvas'); c.width = c.height = N;
  const ctx = c.getContext('2d'), img = ctx.createImageData(N, N);
  const waves = [];
  while (waves.length < 28) {
    const kx = Math.round((rnd() - 0.5) * 22), ky = Math.round((rnd() - 0.5) * 22);
    if (kx || ky) waves.push({ kx, ky, a: (0.4 + rnd()) / Math.hypot(kx, ky), p: rnd() * 6.2832 });
  }
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    let dx = 0, dy = 0;
    for (const w of waves) {
      const c0 = Math.cos(6.2832 * (w.kx * x + w.ky * y) / N + w.p) * w.a * 6.2832 / N;
      dx += c0 * w.kx; dy += c0 * w.ky;
    }
    const nx = -dx * 3.2, ny = -dy * 3.2, l = Math.hypot(nx, ny, 1), i = (y * N + x) * 4;
    img.data[i] = (nx / l * 0.5 + 0.5) * 255; img.data[i + 1] = (ny / l * 0.5 + 0.5) * 255; img.data[i + 2] = (1 / l * 0.5 + 0.5) * 255; img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

function buildWorld() {
  const canvas = $('#world');
  renderer = new THREE.WebGLRenderer({ canvas, antialias: !small, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, small ? 1.5 : 1.75));
  renderer.setSize(innerWidth, innerHeight, false);
  scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(fog.uFogColor.value, fog.uFogDensity.value);
  camera = new THREE.PerspectiveCamera(small ? 55 : 42, innerWidth / innerHeight, 0.5, 3000);

  /* ---------- Sky and stars ---------- */
  scene.add(new THREE.Mesh(new THREE.SphereGeometry(1400, 48, 24), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false,
    vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `varying vec3 vDir;
      void main(){
        float h = vDir.y;
        vec3 top = vec3(0.002, 0.003, 0.01), mid = vec3(0.012, 0.02, 0.05), low = vec3(0.018, 0.024, 0.048);
        vec2 d = normalize(vDir.xz);
        float west = pow(max(dot(d, normalize(vec2(-0.55, -1.0))), 0.0), 5.0);
        float east = pow(max(dot(d, normalize(vec2(1.0, -0.4))), 0.0), 6.0);
        vec3 c = mix(mid, top, smoothstep(0.08, 0.7, h));
        vec3 horizon = low + vec3(0.3, 0.1, 0.04) * west * 0.85 + vec3(0.22, 0.09, 0.03) * east;
        c = mix(horizon, c, smoothstep(-0.01, 0.2, h));
        gl_FragColor = vec4(c, 1.0);
      }`,
  })));
  {
    const pos = [];
    for (let i = 0; i < 1500; i++) {
      const th = rnd() * Math.PI * 2, ph = Math.acos(0.12 + rnd() * 0.88);
      pos.push(Math.cos(th) * Math.sin(ph) * 1300, Math.cos(ph) * 1300, Math.sin(th) * Math.sin(ph) * 1300);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    scene.add(new THREE.Points(g, new THREE.PointsMaterial({ color: col(0.75, 0.82, 1.0), size: 1.3, sizeAttenuation: false, transparent: true, opacity: 0.55, depthWrite: false, fog: false })));
  }

  /* ---------- Water: reflective, with moving ripples and a warm glint ---------- */
  water = new Water(new THREE.PlaneGeometry(5000, 5000), {
    textureWidth: small ? 256 : 640, textureHeight: small ? 256 : 640,
    waterNormals: waterNormals(),
    sunDirection: V(-0.45, 0.18, -1).normalize(),
    sunColor: 0xffb070, waterColor: 0x020810, distortionScale: 1.6, fog: true,
  });
  water.material.uniforms.size.value = 5.5;
  water.rotation.x = -Math.PI / 2;
  water.position.y = -0.8;
  scene.add(water);

  /* ---------- Land: two banks with stone embankments, a GIS grid on top ---------- */
  {
    const top = [], wall = [];
    const X0 = -1600, X1 = 1600, STEP = 8;
    for (const side of [1, -1]) {
      for (let x = X0; x < X1; x += STEP) {
        const a = halfW(x) * side, b = halfW(x + STEP) * side, far = 1600 * side;
        const quad = (arr, p) => arr.push(...p[0], ...p[1], ...p[2], ...p[0], ...p[2], ...p[3]);
        const tq = side > 0 ? [[x, 0, a], [x, 0, far], [x + STEP, 0, far], [x + STEP, 0, b]] : [[x, 0, a], [x + STEP, 0, b], [x + STEP, 0, far], [x, 0, far]];
        quad(top, tq);
        const wq = side > 0 ? [[x, -2, a], [x, 0, a], [x + STEP, 0, b], [x + STEP, -2, b]] : [[x, -2, a], [x + STEP, -2, b], [x + STEP, 0, b], [x, 0, a]];
        quad(wall, wq);
      }
    }
    const mk = (arr) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(arr, 3)); g.computeVertexNormals(); return g; };
    const ground = new THREE.Mesh(mk(top), shader(`varying vec3 vW; varying vec3 vN;
      float grid(vec2 p, float size, float w){
        vec2 d = abs(fract(p / size + 0.5) - 0.5) * size;
        vec2 l = 1.0 - smoothstep(vec2(w), vec2(w) + fwidth(p) * 1.2, d);
        return max(l.x, l.y);
      }
      float box(vec2 p, vec2 c, float r){ vec2 d = abs(p - c); return 1.0 - smoothstep(r, r + 50.0, max(d.x, d.y)); }
      void main(){
        float city = max(box(vW.xz, vec2(0.0), ${EDGE.toFixed(1)}), max(box(vW.xz, vec2(${HOWRAH.x.toFixed(1)}, 0.0), 95.0), box(vW.xz, vec2(${VIT.x.toFixed(1)}, ${VIT.z.toFixed(1)}), 45.0)));
        vec3 c = vec3(0.003, 0.004, 0.008);
        c += vec3(0.05, 0.14, 0.22) * grid(vW.xz, 14.0, 0.05) * mix(0.15, 0.38, city);
        c += vec3(0.04, 0.08, 0.13) * grid(vW.xz + 7.0, 3.5, 0.015) * 0.2 * city;
        c += vec3(0.05, 0.1, 0.16) * grid(vW.xz, 70.0, 0.12) * 0.3 * (1.0 - city);
        gl_FragColor = vec4(applyFog(c, vW), 1.0);
      }`));
    const stone = new THREE.Mesh(mk(wall), shader(`varying vec3 vW; varying vec3 vN;
      void main(){ float course = step(0.9, fract(vW.y * 1.4)) + step(0.94, fract(vW.x * 0.6 + floor(vW.y * 1.4) * 0.5));
        vec3 c = vec3(0.03, 0.028, 0.027) + vec3(0.02) * course; gl_FragColor = vec4(applyFog(c, vW), 1.0); }`, {}, false, { side: THREE.DoubleSide }));
    scene.add(ground, stone);
  }

  /* ---------- Buildings: Bristol, Kolkata and the VIT campus ---------- */
  const lots = [], beacons = [];
  const split = (cx, cz, size) => {
    const r = rnd(), q = size / 2 - 0.15, h = size / 2 - 0.3;
    return r < 0.35 ? [[0, 0, size, size]] : r < 0.7 ? [[-q / 2, 0, h, size], [q / 2, 0, h, size]] : [[-q / 2, -q / 2, h, h], [q / 2, -q / 2, h, h], [-q / 2, q / 2, h, h], [q / 2, q / 2, h, h]];
  };
  // Bristol
  const reservedB = (cx, cz) =>
    Math.abs(cz) < 15 ||
    (Math.abs(cx - SITE.x) < 2 && Math.abs(cz - SITE.z) < 2) ||
    (cz < -14 && cz > -30 && cx > LIB_X0 - 8 && cx < LIB_X0 + STACKS * LIB_STEP + 4) ||
    Math.hypot(cx - TOWER.x, cz - TOWER.z) < 14 ||
    (Math.abs(cx - CLIFTON.x) < 26 && Math.abs(cz) < 48);
  for (let i = -R; i < R; i++) for (let j = -R; j < R; j++) {
    const cx = i * PITCH + 7, cz = j * PITCH + 7;
    if (reservedB(cx, cz)) continue;
    const centre = Math.exp(-((cx * cx + cz * cz) / (95 * 95)));
    for (const [ox, oz, w, d] of split(cx, cz, 9)) {
      const h = Math.min(2.5 + rnd() * 6 + centre * Math.pow(rnd(), 1.6) * 52 + (rnd() < 0.05 ? 18 : 0), 44);
      lots.push([cx + ox, cz + oz, w - 0.5, d - 0.5, 0, h]);
      if (h > 24 && w > 4) { const h2 = 4 + rnd() * 8; lots.push([cx + ox, cz + oz, (w - 0.5) * 0.62, (d - 0.5) * 0.62, h, h2]); beacons.push(cx + ox, h + h2 + 0.8, cz + oz); }
    }
  }
  // Kolkata: dense and low-rise on both banks of the Hooghly
  for (let i = -8; i < 8; i++) for (let j = -9; j < 9; j++) {
    const cx = HOWRAH.x + i * 12 + 6, cz = j * 12 + 6;
    if (Math.abs(cz) < halfW(cx) + 5 || Math.abs(cx - HOWRAH.x) < 10 || Math.hypot(cx - TCS.x, cz - TCS.z) < 16) continue;
    if (Math.abs(cx - HOWRAH.x) > 80 && rnd() < 0.4) continue;
    for (const [ox, oz, w, d] of split(cx, cz, 9)) lots.push([cx + ox, cz + oz, w - 0.5, d - 0.5, 0, Math.min(3 + rnd() * 9 + (rnd() < 0.08 ? 12 : 0), 24)]);
  }
  // VIT Bhopal campus: low academic blocks around a court
  [[742, -62, 26, 10, 12], [784, -62, 18, 10, 9], [740, -96, 10, 24, 14], [786, -100, 22, 12, 10], [763, -126, 34, 10, 8], [808, -78, 8, 30, 7]]
    .forEach(([x, z, w, d, h]) => lots.push([x, z, w, d, 0, h]));

  const bMat = shader(`uniform float uLit; varying vec3 vW; varying vec3 vN;
      float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      void main(){
        vec3 n = normalize(vN);
        float t = clamp(vW.y / 60.0, 0.0, 1.0);
        float seed = hash(floor(vW.xz / 4.5));
        vec3 c = mix(vec3(0.005, 0.007, 0.013), vec3(0.016, 0.021, 0.036), t);
        if (n.y > 0.5) c = vec3(0.008, 0.011, 0.02);
        c += vec3(0.07, 0.028, 0.014) * max(dot(n, normalize(vec3(-0.55, 0.12, -1.0))), 0.0) * (0.35 + 0.65 * t);
        c += vec3(0.01, 0.02, 0.04) * pow(1.0 - abs(dot(n, normalize(cameraPosition - vW))), 4.0);
        if (abs(n.y) < 0.5) {
          float u = abs(n.x) > 0.5 ? vW.z : vW.x;
          vec2 q = vec2(u / 1.35, vW.y / 1.85);
          vec2 cell = floor(q), f = fract(q);
          float win = step(0.2, f.x) * step(f.x, 0.8) * step(0.28, f.y) * step(f.y, 0.74);
          float r = hash(cell + seed * 91.7 + n.xz * 13.0);
          float floorLit = step(0.97, hash(vec2(cell.y, seed * 17.0)));
          float lit = max(step(0.84, r), floorLit * step(0.3, r)) * step(1.6, vW.y);
          float flick = 0.85 + 0.15 * sin(uTime * 0.6 + r * 40.0);
          vec3 wc = mix(vec3(1.0, 0.6, 0.28), vec3(0.62, 0.82, 1.0), clamp(step(0.95, r) + floorLit * 0.6, 0.0, 1.0));
          c += win * lit * wc * (0.8 + 0.9 * hash(cell + 3.1)) * flick * uLit;
          c += win * (1.0 - lit) * vec3(0.004, 0.006, 0.011);
        }
        gl_FragColor = vec4(applyFog(c, vW), 1.0);
      }`, { uLit: { value: 1 } }, true);
  const city = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), bMat, lots.length);
  const m4 = new THREE.Matrix4(), q0 = new THREE.Quaternion();
  lots.forEach(([x, z, w, d, y0, h], k) => city.setMatrixAt(k, m4.compose(V(x, y0 + h / 2, z), q0, V(w, h, d))));
  scene.add(city);
  parts.city = bMat;
  scene.add(lights(beacons, [3.0, 0.35, 0.2], 1.6, 1));      // aviation lights

  /* ---------- Traffic in Bristol ---------- */
  {
    const n = small ? 280 : 760;
    const g = new THREE.InstancedBufferGeometry().copy(new THREE.BoxGeometry(0.32, 0.2, 1.5));
    g.instanceCount = n;
    const attrs = { aAxis: [], aLine: [], aSpeed: [], aPhase: [], aSide: [] };
    for (let i = 0; i < n; i++) {
      const alongX = rnd() < 0.55, dir = rnd() < 0.5 ? 1 : -1;
      let k = Math.floor(rnd() * (2 * R + 1)) - R;
      if (alongX && Math.abs(k) < 2) k = k < 0 ? -2 : 2;
      attrs.aAxis.push(alongX ? 0 : 1); attrs.aLine.push(k * PITCH + dir); attrs.aSpeed.push(dir * (7 + rnd() * 9)); attrs.aPhase.push(rnd() * 400); attrs.aSide.push(rnd() < 0.5 ? 1 : -1);
    }
    Object.entries(attrs).forEach(([k, a]) => g.setAttribute(k, new THREE.InstancedBufferAttribute(new Float32Array(a), 1)));
    const traffic = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: { ...fog, ...shared },
      vertexShader: `attribute float aAxis, aLine, aSpeed, aPhase, aSide; uniform float uMove; varying vec3 vW; varying float vHead; varying float vEdge;
        void main(){
          float L = aAxis < 0.5 ? ${(2 * EDGE).toFixed(1)} : ${(EDGE - 16).toFixed(1)};
          float d = mod(aPhase + uMove * abs(aSpeed), L);
          if (aSpeed < 0.0) d = L - d;
          vec3 p; vec3 local = position;
          if (aAxis < 0.5) { p = vec3(-${EDGE.toFixed(1)} + d, 0.3, aLine); local = vec3(position.z, position.y, position.x); }
          else { p = vec3(aLine, 0.3, aSide * (16.0 + d)); }
          vEdge = smoothstep(0.0, 8.0, d) * smoothstep(L, L - 8.0, d);
          vHead = step(0.0, aSpeed);
          vec4 w = modelMatrix * vec4(p + local, 1.0); vW = w.xyz;
          gl_Position = projectionMatrix * viewMatrix * w;
        }`,
      fragmentShader: FOG_GLSL + `varying vec3 vW; varying float vHead; varying float vEdge;
        void main(){ vec3 c = mix(vec3(2.4, 0.22, 0.1), vec3(2.2, 1.9, 1.4), vHead) * vEdge; gl_FragColor = vec4(applyFog(c, vW), 1.0); }`,
    }));
    traffic.frustumCulled = false;
    scene.add(traffic);
  }

  /* ---------- Low mist over the water and streets ---------- */
  if (!small) {
    const mist = new THREE.Mesh(new THREE.PlaneGeometry(1400, 700), new THREE.ShaderMaterial({
      uniforms: { ...shared }, transparent: true, depthWrite: false,
      vertexShader: `varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: `uniform float uTime; varying vec3 vW;
        float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
        float fbm(vec2 p){ float v = 0.0, a = 0.5; for (int i = 0; i < 4; i++){ v += a * n(p); p *= 2.03; a *= 0.5; } return v; }
        void main(){
          float m = fbm(vW.xz * 0.018 + vec2(uTime * 0.012, uTime * 0.007));
          float a = smoothstep(0.42, 0.85, m) * 0.16;
          a *= smoothstep(10.0, 60.0, length(vW - cameraPosition));
          gl_FragColor = vec4(vec3(0.05, 0.075, 0.12), a);
        }`,
    }));
    mist.rotation.x = -Math.PI / 2; mist.position.set(300, 4, 0);
    scene.add(mist);
  }

  /* ---------- Bristol: Clifton Suspension Bridge across a rocky gorge ---------- */
  {
    const X = CLIFTON.x, DECK = 10;
    const rock = shader(`varying vec3 vW; varying vec3 vN;
      float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      void main(){
        vec3 n = normalize(vN);
        float strata = 0.5 + 0.5 * sin(vW.y * 2.3 + h(floor(vW.xz * 0.5)) * 3.0);
        vec3 c = mix(vec3(0.03, 0.027, 0.024), vec3(0.06, 0.05, 0.043), strata);
        float flood = exp(-abs(vW.x - ${X.toFixed(1)}) / 16.0) * smoothstep(-1.0, 9.0, vW.y);
        c += vec3(0.26, 0.15, 0.07) * flood * (0.4 + 0.6 * max(dot(n, normalize(vec3(0.0, 0.3, -sign(vW.z)))), 0.0));
        gl_FragColor = vec4(applyFog(c, vW), 1.0);
      }`);
    for (const side of [1, -1]) {
      const g = new THREE.BoxGeometry(52, 10, 34, 26, 5, 8);
      const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
        if (y > -4.9) { const nse = Math.sin(x * 0.7) * Math.cos(z * 0.9 + y) + Math.sin(x * 1.9 + y * 2.1) * 0.5; p.setXYZ(i, x, y + (y > 4.9 ? nse * 0.6 : 0), z + nse * 0.9); }
      }
      g.computeVertexNormals();
      const cliff = new THREE.Mesh(g, rock);
      cliff.position.set(X, 4, side * (13 + 17));
      scene.add(cliff);
    }
    const stone = shader(`varying vec3 vW; varying vec3 vN;
      void main(){
        vec3 n = normalize(vN);
        float up = 1.0 - smoothstep(${DECK.toFixed(1)}, 34.0, vW.y);
        vec3 c = vec3(0.05, 0.043, 0.036) + vec3(0.55, 0.36, 0.2) * (0.18 + 0.5 * up) * (0.5 + 0.5 * max(dot(n, normalize(cameraPosition - vW)), 0.0));
        float course = step(0.93, fract(vW.y * 1.1));
        c *= 1.0 - course * 0.35;
        gl_FragColor = vec4(applyFog(c, vW), 1.0);
      }`);
    const group = new THREE.Group();
    const box = (w, h, d, x, y, z, mat) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); b.position.set(x, y, z); group.add(b); };
    for (const zt of [-17, 17]) {           // the two stone towers, each an arch the road passes through
      box(2.0, 24, 3.6, X - 2.7, 8 + 12, zt, stone);
      box(2.0, 24, 3.6, X + 2.7, 8 + 12, zt, stone);
      box(7.4, 4.5, 3.6, X, 29.5, zt, stone);
      box(8.2, 0.8, 4.2, X, 32.1, zt, stone);
    }
    const deckMat = shader(`varying vec3 vW; varying vec3 vN; void main(){ gl_FragColor = vec4(applyFog(vec3(0.02, 0.022, 0.03), vW), 1.0); }`);
    box(5.4, 0.7, 66, X, DECK, 0, deckMat);
    // Chains: a catenary between the towers, back-stays down to the cliffs, lamps all along them.
    const cy = (z) => { const a = Math.abs(z); return a <= 17 ? 31 - 19 * (1 - (z / 17) ** 2) : 31 - (a - 17) / 15 * 21; };
    const chainList = [], bulbs = [], hang = [];
    const chainMat = shader(`varying vec3 vW; varying vec3 vN; void main(){ gl_FragColor = vec4(applyFog(vec3(0.09, 0.08, 0.07), vW), 1.0); }`);
    for (const ox of [-2.7, 2.7]) {
      for (let z = -32; z < 32; z += 1) chainList.push([V(X + ox, cy(z), z), V(X + ox, cy(z + 1), z + 1), 0.28]);
      for (let z = -32; z <= 32; z += 0.8) bulbs.push(X + ox, cy(z) + 0.25, z);
      for (let z = -15; z <= 15; z += 1.6) hang.push([V(X + ox, cy(z), z), V(X + ox, DECK, z), 0.07]);
    }
    for (let z = -32; z <= 32; z += 2.4) bulbs.push(X - 2.6, DECK + 0.8, z, X + 2.6, DECK + 0.8, z);
    group.add(beams(chainList, chainMat), beams(hang, chainMat));
    group.add(lights(bulbs, [2.7, 2.0, 1.15], 1.15));
    scene.add(group);
    parts.clifton = group;
  }

  /* ---------- Kolkata: Howrah Bridge, a cantilever truss over the Hooghly ---------- */
  {
    const X = HOWRAH.x, DECK = 7, TW = 4.6;
    // Top-chord height along the span: suspended span, cantilever arms rising to the towers, anchor arms down to the banks.
    const top = (z) => {
      const a = Math.abs(z);
      if (a <= 16) return DECK + 15 + 2 * (1 - (a / 16) ** 2);
      if (a <= 42) return DECK + 15 + 22 * Math.pow((a - 16) / 26, 1.7);
      return DECK + 37 - 28 * Math.pow(Math.min((a - 42) / 34, 1), 0.85);
    };
    const steel = shader(`varying vec3 vW; varying vec3 vN;
      void main(){
        vec3 n = normalize(vN);
        float rim = pow(1.0 - abs(dot(n, normalize(cameraPosition - vW))), 2.0);
        vec3 c = vec3(0.09, 0.1, 0.115) + rim * vec3(0.16, 0.19, 0.24);
        c += vec3(0.42, 0.36, 0.26) * (0.3 + 0.7 * exp(-max(vW.y - ${DECK.toFixed(1)}, 0.0) / 14.0)) * 0.36;
        gl_FragColor = vec4(applyFog(c, vW), 1.0);
      }`);
    const list = [], bulbs = [];
    const L = 76, P = 2.5;
    for (const ox of [-TW, TW]) {
      const x = X + ox;
      for (let z = -L; z < L; z += P) {
        const z2 = z + P;
        list.push([V(x, top(z), z), V(x, top(z2), z2), 0.85]);                    // top chord
        list.push([V(x, DECK, z), V(x, DECK, z2), 0.7]);                           // bottom chord
        list.push([V(x, DECK, z), V(x, top(z), z), 0.38]);                         // verticals
        const k = Math.round((z + L) / P) % 2;                                     // alternating diagonals
        list.push(k ? [V(x, DECK, z), V(x, top(z2), z2), 0.3] : [V(x, top(z), z), V(x, DECK, z2), 0.3]);
        if (Math.abs(z) < L - 1) for (let b = 0; b < 1; b += 0.5) bulbs.push(x, top(z + b * P) + 0.5, z + b * P);
      }
      for (const zt of [-42, 42]) {                                                // the two main towers on piers in the river
        list.push([V(x, -1, zt - 1.5), V(x, top(zt) + 1, zt - 1.5), 0.8]);
        list.push([V(x, -1, zt + 1.5), V(x, top(zt) + 1, zt + 1.5), 0.8]);
        for (let y = 0; y < top(zt); y += 4) list.push([V(x, y, zt - 1.5), V(x, y + 4, zt + 1.5), 0.2], [V(x, y, zt + 1.5), V(x, y + 4, zt - 1.5), 0.2]);
      }
    }
    for (let z = -L; z <= L; z += 5) {                                             // cross bracing between the two trusses
      list.push([V(X - TW, top(z), z), V(X + TW, top(z), z), 0.25]);
      if (top(z) - DECK > 12) list.push([V(X - TW, top(z), z), V(X + TW, top(z + 5), z + 5), 0.15]);
    }
    for (const zt of [-42, 42]) list.push([V(X - TW, top(zt) + 1, zt), V(X + TW, top(zt) + 1, zt), 0.7]);
    scene.add(beams(list, steel));
    const deck = new THREE.Mesh(new THREE.BoxGeometry(2 * TW - 0.6, 0.6, 2 * L), shader(`varying vec3 vW; varying vec3 vN; void main(){ gl_FragColor = vec4(applyFog(vec3(0.025, 0.027, 0.032), vW), 1.0); }`));
    deck.position.set(X, DECK - 0.4, 0);
    scene.add(deck);
    for (const zt of [-42, 42]) { const pier = new THREE.Mesh(new THREE.BoxGeometry(2 * TW + 4, 3, 6), shader(`varying vec3 vW; varying vec3 vN; void main(){ gl_FragColor = vec4(applyFog(vec3(0.04, 0.038, 0.035), vW), 1.0); }`)); pier.position.set(X, -0.5, zt); scene.add(pier); }
    for (let z = -L; z <= L; z += 3) bulbs.push(X - TW + 0.6, DECK + 0.6, z, X + TW - 0.6, DECK + 0.6, z);
    scene.add(lights(bulbs, [2.4, 2.15, 1.7], 0.95));
    parts.howrahTop = V(X, top(0) + 2, 0);
  }

  /* ---------- Kolkata: the TCS office, a glass tower ---------- */
  {
    const glass = shader(`varying vec3 vW; varying vec3 vN;
      float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      void main(){
        vec3 n = normalize(vN); vec3 v = normalize(cameraPosition - vW);
        float fres = pow(1.0 - max(dot(n, v), 0.0), 2.5);
        vec3 c = mix(vec3(0.01, 0.025, 0.05), vec3(0.08, 0.16, 0.26), fres);
        if (abs(n.y) < 0.5) {
          float u = abs(n.x) > 0.5 ? vW.z : vW.x;
          float mull = step(0.92, fract(u / 1.6)) + step(0.9, fract(vW.y / 2.2));
          c += vec3(0.05, 0.12, 0.16) * mull;
          float fl = floor(vW.y / 2.2);
          float lit = step(0.55, hash(vec2(fl, floor(u / 6.4))));
          c += vec3(0.85, 0.95, 1.0) * 0.35 * lit * step(0.18, fract(vW.y / 2.2)) * step(fract(vW.y / 2.2), 0.82);
          c += vec3(0.3, 1.2, 1.6) * smoothstep(57.0, 59.0, vW.y);
        }
        gl_FragColor = vec4(applyFog(c, vW), 1.0);
      }`);
    const tower = new THREE.Mesh(new THREE.BoxGeometry(14, 60, 14), glass); tower.position.set(TCS.x, 30, TCS.z);
    const wing = new THREE.Mesh(new THREE.BoxGeometry(30, 10, 22), glass); wing.position.set(TCS.x - 6, 5, TCS.z - 14);
    scene.add(tower, wing);
  }

  /* ---------- The journey: my light travels from India to Bristol ---------- */
  {
    const H0 = V(-82, 31, 107);
    const RING = V(VIT.x, 30, VIT.z);
    const legs = [
      new THREE.CatmullRomCurve3([H0, V(120, 95, 70), V(520, 90, -10), RING]),
      new THREE.CatmullRomCurve3([RING, V(630, 72, -64), V(505, 62, -34), parts.howrahTop.clone()]),
      new THREE.CatmullRomCurve3([parts.howrahTop.clone(), V(300, 60, -60), V(165, 42, -42), V(CLIFTON.x, 22, 0)]),
    ];
    const ghostMat = new THREE.MeshBasicMaterial({ color: col(0.5, 0.3, 0.14), transparent: true, opacity: 0.3 });
    const liveMat = new THREE.MeshBasicMaterial({ color: col(2.6, 1.55, 0.7), transparent: true, opacity: 0.9, fog: false });
    const trails = legs.map((c) => {
      scene.add(new THREE.Mesh(new THREE.TubeGeometry(c, 200, 0.16, 6, false), ghostMat));
      const t = new THREE.Mesh(new THREE.TubeGeometry(c, 200, 0.3, 6, false), liveMat);
      t.geometry.setDrawRange(0, 0); scene.add(t); return t;
    });
    const me = new THREE.Mesh(new THREE.SphereGeometry(1.6, 24, 12), new THREE.MeshBasicMaterial({ color: col(3.0, 2.0, 1.0), fog: false }));
    me.position.copy(H0);
    scene.add(me);

    // Above the VIT campus: an oscilloscope ring of waves, for electrical engineering.
    const waves = [0, 1].map((k) => {
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(320 * 3), 3));
      const l = new THREE.LineLoop(g, new THREE.LineBasicMaterial({ color: k ? col(0.6, 1.4, 2.0) : col(2.4, 1.4, 0.6), transparent: true }));
      l.position.copy(RING); l.frustumCulled = false; scene.add(l); return l;
    });
    const core1 = new THREE.Mesh(new THREE.IcosahedronGeometry(2.2, 1), new THREE.MeshBasicMaterial({ color: col(2.4, 1.4, 0.6), wireframe: true }));
    core1.position.copy(RING); scene.add(core1);
    parts.life = { legs, trails, me, waves, core1, H0, RING };
  }

  /* ---------- Research: proposal site ---------- */
  {
    const box = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(9, 22, 9)), new THREE.LineBasicMaterial({ color: col(0.8, 2.4, 3.2), transparent: true, opacity: 0 }));
    box.position.set(SITE.x, 11, SITE.z);
    const pad = new THREE.Mesh(new THREE.PlaneGeometry(10, 10), new THREE.MeshBasicMaterial({ color: col(0.15, 0.55, 0.8), transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
    pad.rotation.x = -Math.PI / 2; pad.position.set(SITE.x, 0.06, SITE.z);
    scene.add(box, pad);
    parts.site = { box, pad };
  }

  /* ---------- Research: the library of twelve documents ---------- */
  {
    const per = 22, n = STACKS * per;
    const g = new THREE.BoxGeometry(1, 1, 1);
    const hit = new Float32Array(n), stackIdx = new Float32Array(n);
    const mat = new THREE.ShaderMaterial({
      uniforms: { ...fog, uRetrieve: { value: 0 }, uFlash: { value: new Array(STACKS).fill(0) } },
      vertexShader: `attribute float aHit; attribute float aStack; uniform float uFlash[${STACKS}];
        varying vec3 vW; varying vec3 vN; varying float vHit; varying float vFlash;
        void main(){
          mat4 m = modelMatrix * instanceMatrix;
          vec4 w = m * vec4(position, 1.0); vW = w.xyz; vN = normalize(mat3(m) * normal);
          vHit = aHit; vFlash = uFlash[int(aStack)];
          gl_Position = projectionMatrix * viewMatrix * w;
        }`,
      fragmentShader: FOG_GLSL + `uniform float uRetrieve; varying vec3 vW; varying vec3 vN; varying float vHit; varying float vFlash;
        void main(){
          vec3 n = normalize(vN);
          vec3 c = vec3(0.16, 0.18, 0.23) * (0.45 + 0.55 * max(n.y, 0.0)) + vec3(0.1, 0.045, 0.025) * max(dot(n, normalize(vec3(-0.55, 0.1, -1.0))), 0.0);
          c += vHit * uRetrieve * vec3(0.32, 1.15, 1.6);
          c += vFlash * vec3(0.22, 1.25, 0.6);
          gl_FragColor = vec4(applyFog(c, vW), 1.0);
        }`,
    });
    const stacks = new THREE.InstancedMesh(g, mat, n);
    const tops = [];
    let k = 0;
    for (let s = 0; s < STACKS; s++) {
      const x = LIB_X0 + s * LIB_STEP, count = s === 0 ? per : 12 + Math.floor(rnd() * 10);
      const relevant = s === 0 || rnd() < 0.55;
      for (let p = 0; p < per; p++) {
        const on = p < count;
        const q = new THREE.Quaternion().setFromAxisAngle(UP, (rnd() - 0.5) * 0.14);
        stacks.setMatrixAt(k, m4.compose(V(x + (rnd() - 0.5) * 0.3, 0.5 + p * 0.62, LIB_Z + (rnd() - 0.5) * 0.3), q, on ? V(3, 0.24, 4.4) : V(0, 0, 0)));
        hit[k] = on && relevant && rnd() < 0.16 ? 1 : 0;
        stackIdx[k] = s;
        k++;
      }
      tops.push(V(x, 0.5 + count * 0.62 + 0.6, LIB_Z));
    }
    g.setAttribute('aHit', new THREE.InstancedBufferAttribute(hit, 1));
    g.setAttribute('aStack', new THREE.InstancedBufferAttribute(stackIdx, 1));
    scene.add(stacks);
    parts.lib = { mat, tops };
  }

  /* ---------- Research: the model tower ---------- */
  {
    const body = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 5.4, 62, 48, 1, true), shader(`uniform float uThink; varying vec3 vW; varying vec3 vN;
        void main(){
          vec3 n = normalize(vN); vec3 v = normalize(cameraPosition - vW);
          float rim = pow(1.0 - max(dot(n, v), 0.0), 3.0);
          vec3 c = vec3(0.02, 0.028, 0.05) + rim * vec3(0.15, 0.35, 0.55);
          float band = smoothstep(0.93, 1.0, fract(vW.y * 0.09 - uTime * 0.35));
          float seams = smoothstep(0.96, 1.0, abs(fract(atan(n.z, n.x) * 3.8197) - 0.5) * 2.0);
          c += (band * 1.6 + seams * 0.25) * vec3(0.45, 1.5, 2.2) * (0.12 + uThink);
          gl_FragColor = vec4(applyFog(c, vW), 1.0);
        }`, { uThink: { value: 0 } }));
    body.position.set(TOWER.x, 31, TOWER.z);
    const crown = new THREE.Mesh(new THREE.SphereGeometry(2.2, 32, 16), new THREE.MeshBasicMaterial({ color: col(0.5, 1.6, 2.3) }));
    crown.position.set(TOWER.x, 64, TOWER.z);
    const rings = [];
    for (let i = 0; i < 5; i++) {
      const r = new THREE.Mesh(new THREE.TorusGeometry(7.5 + i * 0.6, 0.09, 8, 96), new THREE.MeshBasicMaterial({ color: col(0.4, 1.3, 1.9), transparent: true, opacity: 0.2 }));
      r.rotation.x = Math.PI / 2; r.position.set(TOWER.x, 14 + i * 10, TOWER.z);
      rings.push(r);
    }
    scene.add(body, crown, ...rings);
    parts.tower = { mat: body.material, crown, rings, top: V(TOWER.x, 64, TOWER.z) };
  }

  /* ---------- Research: the request's path ---------- */
  {
    const libMid = V(LIB_X0 + 5.5 * LIB_STEP, 20, LIB_Z);
    const legs = [
      new THREE.CatmullRomCurve3([V(SITE.x, 1, SITE.z), V(SITE.x, 9, SITE.z), V(SITE.x, 19, SITE.z)]),
      new THREE.CatmullRomCurve3([V(SITE.x, 19, SITE.z), V(10, 26, 2), V(-15, 26, -10), libMid]),
      new THREE.CatmullRomCurve3([libMid, V(-20, 34, -28), V(15, 52, -44), V(TOWER.x, 64, TOWER.z)]),
    ];
    const trailMat = new THREE.MeshBasicMaterial({ color: col(0.45, 1.5, 2.2), transparent: true, opacity: 0.85 });
    const trails = legs.map((c) => {
      const t = new THREE.Mesh(new THREE.TubeGeometry(c, 160, 0.11, 6, false), trailMat);
      t.geometry.setDrawRange(0, 0); scene.add(t); return t;
    });
    const orb = new THREE.Mesh(new THREE.SphereGeometry(0.9, 24, 12), new THREE.MeshBasicMaterial({ color: col(1.6, 2.6, 3.2) }));
    orb.add(new THREE.PointLight(0x8edcff, 0, 40, 1.6));
    scene.add(orb);
    parts.req = { legs, trails, orb };
  }

  /* ---------- Research: 13 claims fly back to the sources; 9 find support ---------- */
  {
    const lib = parts.lib.tops, from = parts.tower.top;
    const supported = [0, 2, 3, 5, 6, 8, 9, 10, 11];
    parts.claims = Array.from({ length: 13 }, (_, i) => {
      const ok = i < 9;
      const stack = ok ? supported[i] : -1;
      const to = ok ? lib[stack].clone() : V(LIB_X0 + rnd() * STACKS * LIB_STEP, 8 + rnd() * 10, LIB_Z + 14 + rnd() * 10);
      const ctrl = from.clone().lerp(to, 0.5).add(V(0, 26 + rnd() * 10, (rnd() - 0.5) * 20));
      const mesh = new THREE.Mesh(new THREE.SphereGeometry(0.55, 16, 8), new THREE.MeshBasicMaterial({ color: col(0.6, 1.8, 2.6), transparent: true }));
      mesh.visible = false;
      scene.add(mesh);
      return { ok, stack, curve: new THREE.QuadraticBezierCurve3(from.clone(), ctrl, to), mesh, delay: i * 0.035 };
    });
  }

  /* ---------- Glow ---------- */
  composer = new EffectComposer(renderer);
  composer.setPixelRatio(Math.min(devicePixelRatio, small ? 1.25 : 1.5));
  composer.addPass(new RenderPass(scene, camera));
  composer.addPass(new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), small ? 0.7 : 0.8, 0.6, 0.75));
  composer.addPass(new OutputPass());

  addEventListener('resize', () => {
    camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
    renderer.setSize(innerWidth, innerHeight, false);
    composer.setSize(innerWidth, innerHeight);
  });
}

/* ============================================================
   Camera: one keyframe per chapter, plus the visitor's own orbit and zoom
   ============================================================ */
const KEYS = [
  { p: V(-125, 30, 150), t: V(10, 22, -40) },          // 0 hero: Bristol at blue hour
  { p: V(694, 28, 4), t: V(VIT.x, 20, VIT.z) },        // 1 VIT Bhopal campus
  { p: V(565, 13, 6), t: V(430, 21, -10) },            // 2 Kolkata: Howrah Bridge, TCS behind
  { p: V(-4, 7, 10), t: V(CLIFTON.x, 17, 0) },         // 3 Bristol: Clifton from the water
  { p: V(-12, 58, -12), t: V(16, 8, 21) },             // 4 research 1: the proposal site
  { p: V(-28, 22, 9), t: V(-46, 7, -22) },             // 5 research 2: the library
  { p: V(6, 70, 6), t: V(42, 46, -42) },               // 6 research 3: the model tower
  { p: V(-44, 108, 76), t: V(-8, 10, -30) },           // 7 research 4: the audit from above
  { p: V(-175, 20, 5), t: V(0, 16, 0) },               // 8 rest: low along the river
];
if (small) KEYS.forEach((k, i) => { if (i !== 5 && i !== 3) k.p.lerp(k.t, -0.14); });
const ease = (x) => x * x * (3 - 2 * x);
const clamp01 = (x) => Math.min(Math.max(x, 0), 1);
const bell = (x, c, w) => clamp01(1 - Math.abs(x - c) / w);
const span = (x, a, b) => clamp01((x - a) / (b - a));

const camPos = KEYS[0].p.clone(), camTgt = KEYS[0].t.clone();
const wantPos = new THREE.Vector3(), wantTgt = new THREE.Vector3(), off = new THREE.Vector3(), axis = new THREE.Vector3();
const mouse = { x: 0, y: 0, sx: 0, sy: 0 };
addEventListener('pointermove', (e) => { mouse.x = e.clientX / innerWidth - 0.5; mouse.y = e.clientY / innerHeight - 0.5; });

const tags = {
  orb: $('.tag-orb'), orbText: $('.tag-orb .tag-text'), site: $('.tag-site'), lib: $('.tag-lib'), model: $('.tag-model'),
  me: $('.tag-me'), meText: $('.tag-me .tag-text'), b1: $('.tag-b1'), b2: $('.tag-b2'), b3: $('.tag-b3'),
  howrah: $('.tag-howrah'), clifton: $('.tag-clifton'),
};
const tmp = new THREE.Vector3();
function place(el, pos, alpha, dy = -34) {
  tmp.copy(pos).project(camera);
  const vis = tmp.z < 1 && alpha > 0.01 && Math.abs(tmp.x) < 1.1 && Math.abs(tmp.y) < 1.1;
  el.style.opacity = vis ? alpha : 0;
  if (vis) el.style.transform = `translate(${Math.min(Math.max((tmp.x * 0.5 + 0.5) * innerWidth, 90), innerWidth - 90)}px, ${Math.max((-tmp.y * 0.5 + 0.5) * innerHeight + dy, 150)}px) translate(-50%, -100%)`;
}
const cards = [...document.querySelectorAll('.step .caption')];
const heroCopy = [...document.querySelectorAll('.hero-copy, .scroll-hint')];
// Which side each chapter's card sits on: -1 left (subject framed right), 1 right, 0 none.
const sides = [0, ...[...document.querySelectorAll('.step')].map((el) => (el.classList.contains('step-right') ? 1 : -1)), 0];
sides[0] = -0.6;   // hero text is on the left; keep the guiding light to its right
function frame(s) {
  const W = innerWidth, H = innerHeight;
  const i = Math.min(Math.floor(s), sides.length - 2), f = ease(clamp01(s - i));
  const side = sides[i] + (sides[i + 1] - sides[i]) * f;
  if (W < 760) camera.setViewOffset(W, H, 0, Math.abs(side) * 0.22 * H, W, H);
  else camera.setViewOffset(W, H, side * 0.2 * W, 0, W, H);
}
function reveal(trail, p, segs = 160) {
  trail.geometry.setDrawRange(0, Math.min(Math.floor(p * segs) * 36, trail.geometry.index.count));
}

function update(dt, time) {
  shared.uTime.value = time;
  if (!reduce) shared.uMove.value = time;
  water.material.uniforms.time.value = reduce ? 0 : time * 0.55;
  const k = reduce ? 1 : 1 - Math.exp(-dt * 3.2);
  state.s += (state.target - state.s) * k;
  view.yaw += (view.ty - view.yaw) * k; view.pitch += (view.tp - view.pitch) * k; view.zoom += (view.tz - view.zoom) * k;
  const s = state.s, r = s - ABOUT;

  const i = Math.min(Math.floor(s), KEYS.length - 2), f = ease(clamp01(s - i));
  wantPos.lerpVectors(KEYS[i].p, KEYS[i + 1].p, f);
  wantTgt.lerpVectors(KEYS[i].t, KEYS[i + 1].t, f);
  const dist = KEYS[i].p.distanceTo(KEYS[i + 1].p);
  if (dist > 150) wantPos.y += Math.sin(Math.PI * f) * dist * 0.14;     // long flights arc high over the cities
  if (!reduce) {
    wantPos.applyAxisAngle(UP, Math.sin(time * 0.05) * 0.08 * span(s, 7.2, 8));
    mouse.sx += (mouse.x - mouse.sx) * 0.04; mouse.sy += (mouse.y - mouse.sy) * 0.04;
    wantPos.x += mouse.sx * 6; wantPos.y -= mouse.sy * 4;
    wantPos.y += Math.sin(time * 0.3) * 0.6;
  }
  // The visitor's orbit and zoom around the chapter's subject.
  off.subVectors(wantPos, wantTgt).applyAxisAngle(UP, view.yaw);
  axis.set(off.z, 0, -off.x).normalize();
  off.applyAxisAngle(axis, -view.pitch).multiplyScalar(view.zoom);
  wantPos.copy(wantTgt).add(off);
  wantPos.y = Math.max(wantPos.y, 1.5);

  camPos.lerp(wantPos, reduce ? 1 : 1 - Math.exp(-dt * 4));
  camTgt.lerp(wantTgt, reduce ? 1 : 1 - Math.exp(-dt * 4));
  camera.position.copy(camPos);
  camera.lookAt(camTgt);
  frame(s);

  cards.forEach((el, n) => {
    const d = s - (n + 1), a = clamp01((0.46 - Math.abs(d)) / 0.2);
    if (el._a === a) return;
    el._a = a;
    el.style.opacity = a;
    el.style.visibility = a > 0.01 ? 'visible' : 'hidden';
    el.style.transform = reduce ? '' : `translateY(${(-d * 48).toFixed(1)}px)`;
  });
  const ha = 1 - span(s, 0.15, 0.6);
  if (heroCopy[0]._a !== ha) heroCopy.forEach((el) => { el._a = ha; el.style.opacity = ha; el.style.visibility = ha > 0.01 ? 'visible' : 'hidden'; });

  /* About me: my light leaves the hero and travels from India to Bristol. */
  const L = parts.life;
  const lifeP = [span(s, 0.12, 0.95), span(s, 1.05, 1.95), span(s, 2.05, 2.95)];
  lifeP.forEach((p, n) => reveal(L.trails[n], p, 200));
  const leg = lifeP[2] > 0 ? 2 : lifeP[1] > 0 ? 1 : 0;
  L.legs[leg].getPointAt(ease(lifeP[leg]), L.me.position);
  if (s < 0.12 && !reduce) L.me.position.y += Math.sin(time * 1.4) * 1.2;   // hovering, waiting to guide
  const meA = 1 - span(s, 3.3, 3.8);
  L.me.scale.setScalar(Math.max(meA, 0.001) * (1 + 0.15 * Math.sin(time * 3)));
  const w1 = 0.35 + bell(s, 1, 0.9) * 0.65;
  L.waves.forEach((l, n) => {
    const pos = l.geometry.attributes.position, N = pos.count;
    for (let j = 0; j < N; j++) {
      const th = (j / N) * Math.PI * 2;
      const rad = 10 + n * 1.6 + Math.sin(th * (6 + n * 3) + time * (1.4 - n * 0.5)) * (1.4 - n * 0.5) * w1;
      pos.setXYZ(j, Math.cos(th) * rad, Math.sin(th * 3 + time) * 0.8 * w1, Math.sin(th) * rad);
    }
    pos.needsUpdate = true;
    l.rotation.set(0.5 + n * 0.4, time * (0.15 + n * 0.1), 0.2);
    l.material.opacity = w1;
  });
  L.core1.rotation.set(time * 0.3, time * 0.4, 0);
  parts.city.uniforms.uLit.value = 1 + bell(s, 3, 0.7) * 0.25;

  /* Research step 1: the proposal appears. */
  const siteA = span(r, 0.45, 1) * (1 - span(r, 3.6, 4.6) * 0.7);
  parts.site.box.material.opacity = siteA * (0.75 + 0.25 * Math.sin(time * 2));
  parts.site.pad.material.opacity = siteA * 0.35;

  /* The request travels: one leg per research step. */
  const legP = [span(r, 0.55, 1.05), span(r, 1.1, 2.0), span(r, 2.1, 3.0)];
  const { legs, trails, orb } = parts.req;
  legP.forEach((p, n) => reveal(trails[n], p));
  const rl = legP[2] > 0 ? 2 : legP[1] > 0 ? 1 : 0;
  legs[rl].getPointAt(ease(legP[rl]), orb.position);
  const orbA = span(r, 0.5, 0.7) * (1 - span(r, 3.0, 3.25));
  orb.scale.setScalar(Math.max(orbA, 0.001) * (1 + 0.12 * Math.sin(time * 4)));
  orb.children[0].intensity = orbA * 60;
  trails.forEach((t) => { t.material.opacity = 0.85 * (1 - span(r, 4.2, 5) * 0.75); });

  /* Step 2: matching pages light up. */
  parts.lib.mat.uniforms.uRetrieve.value = span(r, 1.6, 2.0) * (1 - span(r, 4.2, 5) * 0.6);

  /* Step 3: the model thinks. */
  const think = span(r, 2.5, 3.0) * (1 - span(r, 3.6, 4.4) * 0.7);
  parts.tower.mat.uniforms.uThink.value = think;
  parts.tower.rings.forEach((ring, n) => {
    ring.material.opacity = 0.15 + think * 0.85;
    ring.rotation.z = time * (0.1 + n * 0.03) * (n % 2 ? 1 : -1);
    ring.position.y = 14 + n * 10 + Math.sin(time * 0.8 + n) * think * 1.5;
  });
  parts.tower.crown.scale.setScalar(0.6 + think * 0.6 + legP[2] * 0.3);

  /* Step 4: claims fly back to the sources. */
  const audit = span(r, 3.05, 3.95);
  const flash = new Array(STACKS).fill(0);
  parts.claims.forEach((c) => {
    const t = clamp01((audit - c.delay) / 0.55);
    c.mesh.visible = t > 0 && r < 4.9;
    if (!c.mesh.visible) return;
    if (c.ok) {
      c.curve.getPoint(ease(t), c.mesh.position);
      c.mesh.material.color.setRGB(0.6 - 0.25 * t, 1.8 + 0.2 * t, 2.6 - 1.7 * t);
      c.mesh.material.opacity = 1;
      if (t >= 1) flash[c.stack] = 1;
    } else {
      c.curve.getPoint(ease(Math.min(t, 0.62)), c.mesh.position);
      c.mesh.material.color.setRGB(0.6 + 2.0 * t, 1.8 - 1.2 * t, 2.6 - 2.1 * t);
      c.mesh.material.opacity = 1 - span(t, 0.75, 1) * 0.6;
      c.mesh.position.y -= span(t, 0.62, 1) * 6;
    }
    c.mesh.scale.setScalar(1 + 0.2 * Math.sin(time * 5 + c.delay * 50));
  });
  parts.lib.mat.uniforms.uFlash.value = flash.map((v) => v * (1 - span(r, 4.4, 5) * 0.5));

  /* Floating labels. */
  const meText = s < 0.12 ? 'follow me' : s < 1.05 ? 'to Bhopal, India' : s < 2.05 ? 'to Kolkata' : 'to Bristol, UK';
  if (tags.meText.textContent !== meText) tags.meText.textContent = meText;
  place(tags.me, L.me.position, meA * (1 - bell(s, 1, 0.3)) * (1 - bell(s, 2, 0.3)) * (1 - span(s, 2.75, 2.95)), -24);
  place(tags.b1, V(L.RING.x, L.RING.y + 15, L.RING.z), bell(s, 1, 0.5));
  place(tags.b2, V(TCS.x, 66, TCS.z), bell(s, 2, 0.5));
  place(tags.howrah, V(HOWRAH.x, 47, 42), bell(s, 2, 0.5), -10);
  place(tags.b3, V(CLIFTON.x, 36, -17), bell(s, 3, 0.5));
  place(tags.clifton, V(CLIFTON.x, 36, 17), bell(s, 3, 0.5), -10);
  const orbText = r < 1.1 ? 'a planning question' : r < 2.1 ? 'searching 12 documents' : 'drafting the answer';
  if (tags.orbText.textContent !== orbText) tags.orbText.textContent = orbText;
  place(tags.orb, orb.position, orbA * (1 - span(r, 2.85, 3.0)), -26);
  place(tags.site, V(SITE.x, 23, SITE.z), bell(r, 1, 0.45));
  place(tags.lib, V(LIB_X0 + 5.5 * LIB_STEP, 16, LIB_Z), bell(r, 2, 0.45));
  place(tags.model, V(TOWER.x, 68, TOWER.z), bell(r, 3, 0.45));
}

let worldOK = false;
try { buildWorld(); worldOK = true; } catch (err) {
  console.warn('3D unavailable:', err);
  root.classList.add('no-webgl');
  $('#world').remove();
}

if (worldOK) {
  setLoad(0.6, 'Lighting the bridges');
  const clock = new THREE.Clock();
  renderer.setAnimationLoop(() => {
    const dt = Math.min(clock.getDelta(), 0.1);
    update(dt, clock.elapsedTime);
    composer.render();
  });
}

/* ============================================================
   Scroll: one gesture moves exactly one chapter
   ============================================================ */
let lenis;
if (!reduce) {
  lenis = new Lenis({ lerp: 0.1, anchors: true });
  lenis.stop();
  lenis.on('scroll', ScrollTrigger.update);
  gsap.ticker.add((t) => lenis.raf(t * 1000));
  gsap.ticker.lagSmoothing(0);
}

const spacer = $('#about-1');
const chapterH = () => spacer.offsetHeight;
const sync = () => { state.target = Math.min(Math.max(scrollY / chapterH(), 0), STAGES + 1); };
addEventListener('scroll', sync, { passive: true });
addEventListener('resize', sync);
sync();

const entered = () => root.classList.contains('entered');
let animating = false, blocked = false, lastWheel = 0, safety;
const resetView = () => { view.ty = 0; view.tp = 0; view.tz = 1; };
function goTo(y) {
  animating = true; resetView();
  clearTimeout(safety); safety = setTimeout(() => { animating = false; }, 1900);
  const done = () => { animating = false; };
  if (lenis) lenis.scrollTo(y, { duration: 1.5, easing: (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2), lock: true, force: true, onComplete: done });
  else { scrollTo(0, y); done(); }
}
const inZone = (dir) => { const y = scrollY, last = STAGES * chapterH(); return dir > 0 ? y < last + 4 : y > 2 && y <= last + 4; };
function step(dir) {
  const h = chapterH(), y = scrollY;
  if (dir > 0 && y >= STAGES * h - 4) return goTo($('#work').getBoundingClientRect().top + scrollY - 72);
  const n = dir > 0 ? Math.floor(y / h + 0.02) + 1 : Math.ceil(y / h - 0.02) - 1;
  goTo(Math.min(Math.max(n, 0), STAGES) * h);
}
const clampZoom = (z) => Math.min(Math.max(z, 0.45), 1.9);

addEventListener('wheel', (e) => {
  if (!entered()) return;
  const now = performance.now(), gap = now - lastWheel; lastWheel = now;
  if (gap > 200) blocked = false;
  const look = state.target < STAGES + 0.6;
  if (e.ctrlKey) { if (look) { e.preventDefault(); view.tz = clampZoom(view.tz * Math.exp(e.deltaY * 0.01)); } return; }   // trackpad pinch
  if (look && Math.abs(e.deltaX) > Math.abs(e.deltaY) * 1.2) { e.preventDefault(); e.stopImmediatePropagation(); view.ty -= e.deltaX * 0.004; return; }
  const dir = Math.sign(e.deltaY);
  if (!dir || !inZone(dir)) return;
  e.preventDefault(); e.stopImmediatePropagation();
  if (animating || blocked || Math.abs(e.deltaY) < 2) return;
  blocked = true; step(dir);
}, { passive: false, capture: true });

addEventListener('keydown', (e) => {
  const t = e.target instanceof Element ? e.target : document.body;
  if (!entered() || t.closest('input, textarea, select, [contenteditable]')) return;
  const space = e.key === ' ' && !t.closest('button, a');
  const dir = ['ArrowDown', 'PageDown'].includes(e.key) || (space && !e.shiftKey) ? 1 : ['ArrowUp', 'PageUp'].includes(e.key) || (space && e.shiftKey) ? -1 : 0;
  if (!dir || !inZone(dir)) return;
  e.preventDefault();
  if (!animating) step(dir);
}, { capture: true });

// Scrollbar drags or anchor jumps that stop between chapters settle on the nearest one.
let idle;
addEventListener('scroll', () => {
  clearTimeout(idle);
  idle = setTimeout(() => {
    const h = chapterH(), y = scrollY, n = Math.round(y / h);
    if (!animating && entered() && y < STAGES * h - 4 && Math.abs(y - n * h) > 3) goTo(n * h);
  }, 220);
}, { passive: true });

/* ---------- Look around: drag to orbit, pinch or buttons to zoom, swipe to step on touch ---------- */
const pointers = new Map();
let gesture = null;
const lookable = (t) => t instanceof Element && !t.closest('a, button, input, textarea, .caption, .top, .route, .look, .deck, .contact, .gate');
addEventListener('pointerdown', (e) => {
  if (!entered() || state.target > STAGES + 0.6 || !lookable(e.target) || (e.pointerType === 'mouse' && e.button !== 0)) return;
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY });
  if (pointers.size === 2) { const [a, b] = [...pointers.values()]; gesture = { mode: 'pinch', d: Math.hypot(a.x - b.x, a.y - b.y), z: view.tz }; }
  else gesture = { mode: e.pointerType === 'mouse' ? 'orbit' : null };
});
addEventListener('pointermove', (e) => {
  const p = pointers.get(e.pointerId);
  if (!p || !gesture) return;
  const dx = e.clientX - p.x, dy = e.clientY - p.y;
  p.x = e.clientX; p.y = e.clientY;
  if (gesture.mode === 'pinch') {
    const [a, b] = [...pointers.values()];
    view.tz = clampZoom(gesture.z * gesture.d / Math.max(Math.hypot(a.x - b.x, a.y - b.y), 1));
    return;
  }
  if (!gesture.mode) {                     // touch: horizontal drags orbit, vertical swipes change chapter
    const tx = e.clientX - p.x0, ty = e.clientY - p.y0;
    if (Math.hypot(tx, ty) < 10) return;
    gesture.mode = Math.abs(tx) > Math.abs(ty) ? 'orbit' : 'swipe';
  }
  if (gesture.mode === 'orbit') {
    root.classList.add('is-dragging');
    view.ty -= dx * 0.005;
    view.tp = Math.min(Math.max(view.tp + dy * 0.004, -0.45), 0.7);
  }
});
const endPointer = (e) => {
  const p = pointers.get(e.pointerId);
  if (!p) return;
  pointers.delete(e.pointerId);
  if (gesture?.mode === 'swipe' && pointers.size === 0) {
    const ty = e.clientY - p.y0;
    if (Math.abs(ty) > 40 && !animating) { const dir = ty < 0 ? 1 : -1; if (inZone(dir)) step(dir); }
  }
  if (pointers.size === 0) { gesture = null; root.classList.remove('is-dragging'); }
};
addEventListener('pointerup', endPointer);
addEventListener('pointercancel', endPointer);
addEventListener('dblclick', (e) => { if (lookable(e.target)) resetView(); });
let gestureZ = 1;   // Safari trackpad pinch
addEventListener('gesturestart', (e) => { e.preventDefault(); gestureZ = view.tz; });
addEventListener('gesturechange', (e) => { e.preventDefault(); if (state.target < STAGES + 0.6) view.tz = clampZoom(gestureZ / e.scale); });

const look = $('.look');
look.addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return;
  const z = b.dataset.zoom;
  if (z === 'reset') resetView(); else view.tz = clampZoom(view.tz * (z === 'in' ? 0.75 : 1.33));
});

const route = $('.route');
const routeLinks = [...route.querySelectorAll('a')];
let lastStage = 0;
gsap.ticker.add(() => {
  const s = state.target, stage = Math.round(s);
  route.classList.toggle('is-off', s < 0.5 || s > STAGES + 0.4);
  look.classList.toggle('is-off', s > STAGES + 0.4 || !entered());
  routeLinks.forEach((a, n) => {
    a.classList.toggle('is-active', stage === n + 1);
    a.classList.toggle('is-done', stage > n + 1);
  });
  if (stage !== lastStage && stage >= 1 && stage <= STAGES && entered()) sound.stage(stage);
  lastStage = stage;
});

if (!reduce) {
  gsap.utils.toArray('.big, .lead, .row, .timeline li, .contact-title').forEach((el) => {
    gsap.from(el, { y: 40, autoAlpha: 0, duration: 1.1, ease: 'power3.out', scrollTrigger: { trigger: el, start: 'top 88%' } });
  });
}

/* ============================================================
   Sound toggle and entry
   ============================================================ */
const toggle = $('.sound-toggle');
function setSound(on) {
  sound.set(on);
  toggle.setAttribute('aria-pressed', String(on));
  toggle.querySelector('.sound-state').textContent = on ? 'Sound on' : 'Sound off';
}
toggle.addEventListener('click', () => { sound.start(); setSound(!sound.on); });

const actions = $('.gate-actions');
const fontsReady = document.fonts ? document.fonts.ready : Promise.resolve();
fontsReady.then(() => setTimeout(() => {
  setLoad(1, 'Ready');
  actions.hidden = false;
  gsap.from(actions.children, { y: 16, autoAlpha: 0, stagger: 0.08, duration: reduce ? 0 : 0.8, ease: 'power3.out' });
  actions.querySelector('button').focus({ preventScroll: true });
}, reduce ? 0 : 500));

document.querySelectorAll('[data-enter]').forEach((b) => b.addEventListener('click', () => {
  const withSound = b.dataset.enter === 'sound';
  if (withSound) { sound.start(); setSound(true); sound.bloom(); } else setSound(false);
  root.classList.add('entered');
  gsap.to('.gate', {
    autoAlpha: 0, duration: reduce ? 0 : 1.4, ease: 'power2.inOut',
    onComplete: () => { root.classList.remove('is-loading'); lenis?.start(); },
  });
  if (!reduce) {
    gsap.from('.hello', { y: 24, autoAlpha: 0, duration: 1.2, ease: 'power3.out', delay: 0.25 });
    gsap.from('.name span', { yPercent: 110, duration: 1.6, ease: 'expo.out', stagger: 0.12, delay: 0.4 });
    gsap.from('.lede, .guide, .scroll-hint', { y: 30, autoAlpha: 0, duration: 1.2, ease: 'power3.out', stagger: 0.12, delay: 0.85 });
  }
}));

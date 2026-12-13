import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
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

const gateBar = document.querySelector('.gate-bar i');
const gateText = document.querySelector('.gate-text');
const setLoad = (p, text) => { gateBar.style.transform = `scaleX(${p})`; if (text) gateText.textContent = text; };

/* ============================================================
   Journey value s:
   0 hero · 1–3 about me · 4–7 research · 8 rest of the page
   ============================================================ */
const ABOUT = 3;            // research stages start after the about-me chapters
const STAGES = 7;           // panels after the hero
const state = { s: 0, target: 0 };

let seed = 11;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const col = (r, g, b) => new THREE.Color().setRGB(r, g, b); // linear; values over 1 bloom
const V = (x, y, z) => new THREE.Vector3(x, y, z);

const FOG_GLSL = /* glsl */`
  uniform vec3 uFogColor; uniform float uFogDensity;
  vec3 applyFog(vec3 c, vec3 wp){
    float d = length(wp - cameraPosition);
    float f = 1.0 - exp(-uFogDensity * uFogDensity * d * d);
    return mix(c, uFogColor, clamp(f, 0.0, 1.0));
  }`;
const fog = { uFogColor: { value: col(0.018, 0.024, 0.048) }, uFogDensity: { value: small ? 0.0062 : 0.0054 } };
const shared = { uTime: { value: 0 }, uMove: { value: 0 } };

const PITCH = 14;
const R = small ? 6 : 9;
const EDGE = R * PITCH;
const SITE = V(21, 0, 21);
const TOWER = V(42, 0, -42);
const BRIDGE_X = 70;
const LIB_Z = -22, LIB_X0 = -70, LIB_STEP = 4.3, STACKS = 12;

let renderer, scene, camera, composer;
const parts = {};

// A plain dark surface with fog and a little rim light.
function solid(rgb, rim = 0.12) {
  return new THREE.ShaderMaterial({
    uniforms: { ...fog, uCol: { value: col(...rgb) }, uRim: { value: rim } },
    vertexShader: `varying vec3 vW; varying vec3 vN; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: FOG_GLSL + `uniform vec3 uCol; uniform float uRim; varying vec3 vW; varying vec3 vN;
      void main(){ vec3 n = normalize(vN); float r = pow(1.0 - max(dot(n, normalize(cameraPosition - vW)), 0.0), 3.0);
        gl_FragColor = vec4(applyFog(uCol + r * uRim * vec3(0.4, 0.6, 1.0), vW), 1.0); }`,
  });
}

// Glowing points (lights) with fog; optional blink.
function lights(positions, rgb, size, blink = 0) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  const ph = new Float32Array(positions.length / 3).map(() => rnd());
  g.setAttribute('aPhase', new THREE.BufferAttribute(ph, 1));
  return new THREE.Points(g, new THREE.ShaderMaterial({
    uniforms: { ...fog, ...shared, uCol: { value: col(...rgb) }, uSize: { value: size }, uBlink: { value: blink }, uPix: { value: Math.min(devicePixelRatio, 1.75) } },
    transparent: true, depthWrite: false,
    vertexShader: `attribute float aPhase; uniform float uSize, uPix, uTime, uBlink; varying vec3 vW; varying float vOn;
      void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vec4 mv = viewMatrix * w;
        vOn = uBlink > 0.0 ? step(0.82, fract(uTime * 0.45 + aPhase)) : 1.0;
        gl_PointSize = uSize * uPix * (260.0 / -mv.z); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: FOG_GLSL + `uniform vec3 uCol; varying vec3 vW; varying float vOn;
      void main(){ float d = length(gl_PointCoord - 0.5); float a = smoothstep(0.5, 0.1, d) * vOn; if (a < 0.01) discard;
        gl_FragColor = vec4(applyFog(uCol, vW), a); }`,
  }));
}

function buildWorld() {
  const canvas = document.getElementById('world');
  renderer = new THREE.WebGLRenderer({ canvas, antialias: !small, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, small ? 1.5 : 1.75));
  renderer.setSize(innerWidth, innerHeight, false);
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(small ? 55 : 42, innerWidth / innerHeight, 0.5, 2400);

  /* ---------- Sky and stars ---------- */
  scene.add(new THREE.Mesh(new THREE.SphereGeometry(1100, 48, 24), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false,
    vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `varying vec3 vDir;
      void main(){
        float h = vDir.y;
        vec3 top = vec3(0.002, 0.003, 0.01), mid = vec3(0.012, 0.02, 0.05), low = vec3(0.018, 0.024, 0.048);
        float west = pow(max(dot(normalize(vec3(vDir.x, 0.0, vDir.z)), normalize(vec3(-0.55, 0.0, -1.0))), 0.0), 5.0);
        float east = pow(max(dot(normalize(vec3(vDir.x, 0.0, vDir.z)), normalize(vec3(1.0, 0.0, -0.75))), 0.0), 8.0);
        vec3 c = mix(mid, top, smoothstep(0.08, 0.7, h));
        vec3 horizon = low + vec3(0.3, 0.1, 0.04) * west * 0.85 + vec3(0.16, 0.07, 0.03) * east;
        c = mix(horizon, c, smoothstep(-0.01, 0.2, h));
        gl_FragColor = vec4(c, 1.0);
      }`,
  })));
  {
    const n = 1400, pos = [];
    for (let i = 0; i < n; i++) {
      const th = rnd() * Math.PI * 2, ph = Math.acos(0.12 + rnd() * 0.88);
      pos.push(Math.cos(th) * Math.sin(ph) * 1000, Math.cos(ph) * 1000, Math.sin(th) * Math.sin(ph) * 1000);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    scene.add(new THREE.Points(g, new THREE.PointsMaterial({ color: col(0.75, 0.82, 1.0), size: 1.3, sizeAttenuation: false, transparent: true, opacity: 0.55, depthWrite: false })));
  }

  /* ---------- Ground: a GIS planning grid ---------- */
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(3000, 3000), new THREE.ShaderMaterial({
    uniforms: { ...fog },
    vertexShader: `varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: FOG_GLSL + `varying vec3 vW;
      float grid(vec2 p, float size, float w){
        vec2 d = abs(fract(p / size + 0.5) - 0.5) * size;
        vec2 fw = fwidth(p) * 1.2;
        vec2 l = 1.0 - smoothstep(vec2(w), vec2(w) + fw, d);
        return max(l.x, l.y);
      }
      void main(){
        float city = 1.0 - smoothstep(${EDGE.toFixed(1)}, ${(EDGE + 60).toFixed(1)}, max(abs(vW.x), abs(vW.z)));
        vec3 c = vec3(0.003, 0.004, 0.008);
        c += vec3(0.05, 0.14, 0.22) * grid(vW.xz, 14.0, 0.05) * mix(0.18, 0.4, city);
        c += vec3(0.04, 0.08, 0.13) * grid(vW.xz + 7.0, 3.5, 0.015) * 0.2 * city;
        c += vec3(0.05, 0.1, 0.16) * grid(vW.xz, 70.0, 0.12) * 0.35 * (1.0 - city);
        gl_FragColor = vec4(applyFog(c, vW), 1.0);
      }`,
  }));
  ground.rotation.x = -Math.PI / 2;
  scene.add(ground);

  /* ---------- River with rippling reflections ---------- */
  const riverGeo = new THREE.PlaneGeometry(3000, 26);
  let river;
  if (small) {
    river = new THREE.Mesh(riverGeo, new THREE.MeshBasicMaterial({ color: col(0.012, 0.018, 0.035) }));
  } else {
    river = new Reflector(riverGeo, {
      clipBias: 0.003, textureWidth: innerWidth * 0.5, textureHeight: innerHeight * 0.5,
      shader: {
        name: 'RiverShader',
        uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null }, uTime: { value: 0 }, uFogColor: { value: fog.uFogColor.value }, uFogDensity: { value: fog.uFogDensity.value } },
        vertexShader: `uniform mat4 textureMatrix; varying vec4 vUv; varying vec3 vW;
          void main(){ vUv = textureMatrix * vec4(position, 1.0); vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
        fragmentShader: FOG_GLSL + `uniform sampler2D tDiffuse; uniform float uTime; varying vec4 vUv; varying vec3 vW;
          void main(){
            vec2 d = vec2(sin(vW.x * 0.23 + uTime * 0.8) + 0.6 * sin(vW.x * 0.71 - uTime * 1.25 + vW.z * 0.5),
                          cos(vW.z * 0.9 + uTime * 1.1 + vW.x * 0.11) + 0.5 * sin(vW.x * 1.3 + uTime * 0.6));
            vec4 uv = vUv; uv.xy += d * 0.0055 * uv.w;
            vec3 refl = texture2DProj(tDiffuse, uv).rgb;
            vec3 c = refl * vec3(0.6, 0.7, 0.85) + vec3(0.003, 0.005, 0.01);
            gl_FragColor = vec4(applyFog(c, vW), 1.0);
          }`,
      },
    });
  }
  river.rotation.x = -Math.PI / 2;
  river.position.y = 0.04;
  scene.add(river);
  parts.river = river;

  /* ---------- Buildings ---------- */
  const reserved = (cx, cz) =>
    Math.abs(cz) < 14 ||
    (Math.abs(cx - SITE.x) < 2 && Math.abs(cz - SITE.z) < 2) ||
    (cz < -14 && cz > -30 && cx > LIB_X0 - 8 && cx < LIB_X0 + STACKS * LIB_STEP + 4) ||
    (Math.hypot(cx - TOWER.x, cz - TOWER.z) < 14);
  const lots = [], beacons = [];
  for (let i = -R; i < R; i++) for (let j = -R; j < R; j++) {
    const cx = i * PITCH + 7, cz = j * PITCH + 7;
    if (reserved(cx, cz)) continue;
    const centre = Math.exp(-((cx * cx + cz * cz) / (95 * 95)));
    const split = rnd();
    const cells = split < 0.35 ? [[0, 0, 9, 9]] : split < 0.7 ? [[-2.3, 0, 4.4, 9], [2.3, 0, 4.4, 9]] : [[-2.3, -2.3, 4.4, 4.4], [2.3, -2.3, 4.4, 4.4], [-2.3, 2.3, 4.4, 4.4], [2.3, 2.3, 4.4, 4.4]];
    for (const [ox, oz, w, d] of cells) {
      const h = Math.min(2.5 + rnd() * 6 + centre * Math.pow(rnd(), 1.6) * 52 + (rnd() < 0.05 ? 18 : 0), 44);
      const x = cx + ox, z = cz + oz;
      lots.push([x, z, w - 0.5, d - 0.5, 0, h]);
      if (h > 24 && w > 4) {                         // a stepped crown on tall towers
        const h2 = 4 + rnd() * 8;
        lots.push([x, z, (w - 0.5) * 0.62, (d - 0.5) * 0.62, h, h2]);
        beacons.push(x, h + h2 + 0.8, z);
      }
    }
  }
  const bMat = new THREE.ShaderMaterial({
    uniforms: { ...fog, ...shared, uLit: { value: 1 } },
    vertexShader: `varying vec3 vW; varying vec3 vN; varying float vSeed;
      void main(){
        mat4 m = modelMatrix * instanceMatrix;
        vec4 w = m * vec4(position, 1.0); vW = w.xyz;
        vN = normalize(mat3(m) * normal);
        vSeed = fract(sin(dot(instanceMatrix[3].xz, vec2(12.9898, 78.233))) * 43758.5453);
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: FOG_GLSL + `uniform float uLit; uniform float uTime; varying vec3 vW; varying vec3 vN; varying float vSeed;
      float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      void main(){
        vec3 n = normalize(vN);
        float t = clamp(vW.y / 60.0, 0.0, 1.0);
        vec3 c = mix(vec3(0.005, 0.007, 0.013), vec3(0.016, 0.021, 0.036), t);
        if (n.y > 0.5) c = vec3(0.008, 0.011, 0.02);
        c += vec3(0.07, 0.028, 0.014) * max(dot(n, normalize(vec3(-0.55, 0.12, -1.0))), 0.0) * (0.35 + 0.65 * t);
        c += vec3(0.01, 0.02, 0.04) * pow(1.0 - abs(dot(n, normalize(cameraPosition - vW))), 4.0);
        if (abs(n.y) < 0.5) {
          float u = abs(n.x) > 0.5 ? vW.z : vW.x;
          vec2 q = vec2(u / 1.35, vW.y / 1.85);
          vec2 cell = floor(q), f = fract(q);
          float win = step(0.2, f.x) * step(f.x, 0.8) * step(0.28, f.y) * step(f.y, 0.74);
          float r = hash(cell + vSeed * 91.7 + n.xz * 13.0);
          float floorLit = step(0.97, hash(vec2(cell.y, vSeed * 17.0)));
          float lit = max(step(0.84, r), floorLit * step(0.3, r)) * step(1.6, vW.y);
          float flick = 0.85 + 0.15 * sin(uTime * 0.6 + r * 40.0);
          vec3 wc = mix(vec3(1.0, 0.6, 0.28), vec3(0.62, 0.82, 1.0), clamp(step(0.95, r) + floorLit * 0.6, 0.0, 1.0));
          c += win * lit * wc * (0.8 + 0.9 * hash(cell + 3.1)) * flick * uLit;
          c += win * (1.0 - lit) * vec3(0.004, 0.006, 0.011);
        }
        gl_FragColor = vec4(applyFog(c, vW), 1.0);
      }`,
  });
  const city = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), bMat, lots.length);
  const m4 = new THREE.Matrix4(), q0 = new THREE.Quaternion();
  lots.forEach(([x, z, w, d, y0, h], k) => city.setMatrixAt(k, m4.compose(V(x, y0 + h / 2, z), q0, V(w, h, d))));
  scene.add(city);
  parts.city = bMat;
  scene.add(lights(beacons, [3.0, 0.35, 0.2], 1.6, 1));      // aviation lights

  /* ---------- Traffic: head and tail lights streaming along the streets ---------- */
  {
    const n = small ? 280 : 760;
    const g = new THREE.InstancedBufferGeometry().copy(new THREE.BoxGeometry(0.32, 0.2, 1.5));
    g.instanceCount = n;
    const axis = new Float32Array(n), line = new Float32Array(n), speed = new Float32Array(n), phase = new Float32Array(n), side = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const alongX = rnd() < 0.55, dir = rnd() < 0.5 ? 1 : -1;
      axis[i] = alongX ? 0 : 1;
      let k = Math.floor(rnd() * (2 * R + 1)) - R;
      if (alongX && k === 0) k = 1;
      line[i] = k * PITCH + dir * 1.0;
      speed[i] = dir * (7 + rnd() * 9);
      phase[i] = rnd() * 400;
      side[i] = rnd() < 0.5 ? 1 : -1;
    }
    [['aAxis', axis], ['aLine', line], ['aSpeed', speed], ['aPhase', phase], ['aSide', side]].forEach(([k, a]) => g.setAttribute(k, new THREE.InstancedBufferAttribute(a, 1)));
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

  /* ---------- Low mist drifting through the streets ---------- */
  if (!small) {
    const mist = new THREE.Mesh(new THREE.PlaneGeometry(700, 700), new THREE.ShaderMaterial({
      uniforms: { ...shared }, transparent: true, depthWrite: false,
      vertexShader: `varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: `uniform float uTime; varying vec3 vW;
        float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
        float fbm(vec2 p){ float v = 0.0, a = 0.5; for (int i = 0; i < 4; i++){ v += a * n(p); p *= 2.03; a *= 0.5; } return v; }
        void main(){
          float m = fbm(vW.xz * 0.018 + vec2(uTime * 0.012, uTime * 0.007));
          float a = smoothstep(0.42, 0.85, m) * 0.18 * smoothstep(340.0, 120.0, length(vW.xz));
          a *= smoothstep(10.0, 60.0, length(vW - cameraPosition));
          gl_FragColor = vec4(vec3(0.05, 0.075, 0.12), a);
        }`,
    }));
    mist.rotation.x = -Math.PI / 2; mist.position.y = 5;
    scene.add(mist);
  }

  /* ---------- A suspension bridge over the river: arriving in Bristol ---------- */
  {
    const dark = solid([0.012, 0.016, 0.028], 0.25);
    const group = new THREE.Group();
    [-13, 13].forEach((z) => {
      const t = new THREE.Mesh(new THREE.BoxGeometry(2.2, 30, 3.4), dark); t.position.set(BRIDGE_X, 15, z); group.add(t);
    });
    const deck = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.8, 58), dark); deck.position.set(BRIDGE_X, 9, 0); group.add(deck);
    const bulbs = [], cable = [], hangers = [];
    const cy = (z) => {
      const a = Math.abs(z);
      if (a <= 13) return 29 - 14.5 * (1 - (z / 13) ** 2);
      return 29 - (a - 13) / 16 * 20;
    };
    [-2.3, 2.3].forEach((ox) => {
      for (let step = 0; step < 116; step++) {
        const z = -29 + step * 0.5;
        cable.push(BRIDGE_X + ox, cy(z), z, BRIDGE_X + ox, cy(z + 0.5), z + 0.5);
        if (step % 3 === 0) bulbs.push(BRIDGE_X + ox, cy(z) + 0.15, z);
        if (Math.abs(z) < 13 && step % 4 === 0) hangers.push(BRIDGE_X + ox, cy(z), z, BRIDGE_X + ox, 9.4, z);
      }
    });
    for (let z = -28; z <= 28; z += 2.5) bulbs.push(BRIDGE_X - 2.6, 9.7, z, BRIDGE_X + 2.6, 9.7, z);
    const lineMat = new THREE.LineBasicMaterial({ color: col(0.08, 0.12, 0.2) });
    const lg = (arr) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(arr, 3)); return new THREE.LineSegments(g, lineMat); };
    group.add(lg(cable), lg(hangers));
    const bl = lights(bulbs, [2.6, 2.0, 1.2], 1.1);
    group.add(bl);
    scene.add(group);
    parts.bridge = { bulbs: bl.material };
  }

  /* ---------- About me: my path from India to Bristol ---------- */
  {
    const B1 = V(470, 92, -330), B2 = V(255, 78, -175), ARRIVE = V(BRIDGE_X, 31, 0);
    const start = V(820, 120, -560);
    const legs = [
      new THREE.CatmullRomCurve3([start, V(650, 110, -450), B1]),
      new THREE.CatmullRomCurve3([B1, V(370, 96, -250), B2]),
      new THREE.CatmullRomCurve3([B2, V(170, 70, -90), V(110, 48, -25), ARRIVE]),
    ];
    const ghostMat = new THREE.MeshBasicMaterial({ color: col(0.5, 0.3, 0.14), transparent: true, opacity: 0.35 });
    const liveMat = new THREE.MeshBasicMaterial({ color: col(2.6, 1.55, 0.7), transparent: true, opacity: 0.9 });
    const trails = legs.map((c) => {
      scene.add(new THREE.Mesh(new THREE.TubeGeometry(c, 160, 0.16, 6, false), ghostMat));
      const t = new THREE.Mesh(new THREE.TubeGeometry(c, 160, 0.28, 6, false), liveMat);
      t.geometry.setDrawRange(0, 0); scene.add(t); return t;
    });
    const me = new THREE.Mesh(new THREE.SphereGeometry(1.6, 24, 12), new THREE.MeshBasicMaterial({ color: col(3.0, 2.0, 1.0) }));
    scene.add(me);

    // Milestone 1, electrical engineering: an oscilloscope ring of waves.
    const waves = [0, 1].map((k) => {
      const N = 320;
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3));
      const l = new THREE.LineLoop(g, new THREE.LineBasicMaterial({ color: k ? col(0.6, 1.4, 2.0) : col(2.4, 1.4, 0.6), transparent: true }));
      l.position.copy(B1); l.frustumCulled = false; scene.add(l); return l;
    });
    const core1 = new THREE.Mesh(new THREE.IcosahedronGeometry(2.2, 1), new THREE.MeshBasicMaterial({ color: col(2.4, 1.4, 0.6), wireframe: true }));
    core1.position.copy(B1); scene.add(core1);

    // Milestone 2, building systems at TCS: a turning network of services.
    const net = new THREE.Group(); net.position.copy(B2);
    const nodes = [];
    for (let i = 0; i < 54; i++) {
      const y = 1 - (i / 53) * 2, r = Math.sqrt(1 - y * y), th = i * 2.39996;
      nodes.push(V(Math.cos(th) * r * 12, y * 12, Math.sin(th) * r * 12));
    }
    const edges = [];
    nodes.forEach((a, i) => {
      nodes.map((b, j) => [a.distanceTo(b), j]).filter(([, j]) => j > i).sort((p, q) => p[0] - q[0]).slice(0, 3)
        .forEach(([, j]) => edges.push(a.x, a.y, a.z, nodes[j].x, nodes[j].y, nodes[j].z));
    });
    const eg = new THREE.BufferGeometry(); eg.setAttribute('position', new THREE.Float32BufferAttribute(edges, 3));
    net.add(new THREE.LineSegments(eg, new THREE.LineBasicMaterial({ color: col(0.35, 1.2, 1.1), transparent: true, opacity: 0.7 })));
    const np = new THREE.BufferGeometry(); np.setAttribute('position', new THREE.Float32BufferAttribute(nodes.flatMap((v) => [v.x, v.y, v.z]), 3));
    net.add(new THREE.Points(np, new THREE.PointsMaterial({ color: col(2.2, 1.5, 0.7), size: 0.9, sizeAttenuation: true })));
    net.add(new THREE.Mesh(new THREE.SphereGeometry(2, 24, 12), new THREE.MeshBasicMaterial({ color: col(0.6, 2.0, 1.8) })));
    scene.add(net);

    parts.life = { legs, trails, me, waves, core1, net, B1, B2 };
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
        const q = new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), (rnd() - 0.5) * 0.14);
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
    const body = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 5.4, 62, 48, 1, true), new THREE.ShaderMaterial({
      uniforms: { ...fog, ...shared, uThink: { value: 0 } },
      vertexShader: `varying vec3 vW; varying vec3 vN; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: FOG_GLSL + `uniform float uThink; uniform float uTime; varying vec3 vW; varying vec3 vN;
        void main(){
          vec3 n = normalize(vN); vec3 v = normalize(cameraPosition - vW);
          float rim = pow(1.0 - max(dot(n, v), 0.0), 3.0);
          vec3 c = vec3(0.02, 0.028, 0.05) + rim * vec3(0.15, 0.35, 0.55);
          float band = smoothstep(0.93, 1.0, fract(vW.y * 0.09 - uTime * 0.35));
          float seams = smoothstep(0.96, 1.0, abs(fract(atan(n.z, n.x) * 3.8197) - 0.5) * 2.0);
          c += (band * 1.6 + seams * 0.25) * vec3(0.45, 1.5, 2.2) * (0.12 + uThink);
          gl_FragColor = vec4(applyFog(c, vW), 1.0);
        }`,
    }));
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
    const light = new THREE.PointLight(0x8edcff, 0, 40, 1.6);
    orb.add(light);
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
  composer.addPass(new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), small ? 0.7 : 0.82, 0.6, 0.75));
  composer.addPass(new OutputPass());

  addEventListener('resize', () => {
    camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
    renderer.setSize(innerWidth, innerHeight, false);
    composer.setSize(innerWidth, innerHeight);
  });
}

/* ============================================================
   Camera: one keyframe per chapter
   ============================================================ */
const KEYS = [
  { p: V(-125, 30, 150), t: V(10, 22, -40) },   // 0 hero: the skyline at blue hour
  { p: V(420, 82, -275), t: V(470, 92, -330) }, // 1 where I started: the wave ring
  { p: V(212, 72, -128), t: V(255, 78, -175) }, // 2 building at scale: the network
  { p: V(20, 15, 10), t: V(BRIDGE_X, 17, 0) },  // 3 now, Bristol: the bridge
  { p: V(-12, 58, -12), t: V(16, 8, 21) },      // 4 research 1: the proposal site
  { p: V(-28, 22, 9), t: V(-46, 7, -22) },      // 5 research 2: the library
  { p: V(6, 70, 6), t: V(42, 46, -42) },        // 6 research 3: the model tower
  { p: V(-44, 108, 76), t: V(-8, 10, -30) },    // 7 research 4: the audit from above
  { p: V(-175, 20, 5), t: V(0, 16, 0) },        // 8 rest: low along the river
];
if (small) KEYS.forEach((k, i) => { if (i !== 5 && i !== 3) k.p.lerp(k.t, -0.14); });
const ease = (x) => x * x * (3 - 2 * x);
const clamp01 = (x) => Math.min(Math.max(x, 0), 1);
const bell = (x, c, w) => clamp01(1 - Math.abs(x - c) / w);
const span = (x, a, b) => clamp01((x - a) / (b - a));

const camPos = KEYS[0].p.clone(), camTgt = KEYS[0].t.clone();
const wantPos = new THREE.Vector3(), wantTgt = new THREE.Vector3();
const mouse = { x: 0, y: 0, sx: 0, sy: 0 };
addEventListener('pointermove', (e) => { mouse.x = e.clientX / innerWidth - 0.5; mouse.y = e.clientY / innerHeight - 0.5; });

const $ = (s) => document.querySelector(s);
const tags = {
  orb: $('.tag-orb'), orbText: $('.tag-orb .tag-text'), site: $('.tag-site'), lib: $('.tag-lib'), model: $('.tag-model'),
  me: $('.tag-me'), meText: $('.tag-me .tag-text'), b1: $('.tag-b1'), b2: $('.tag-b2'), b3: $('.tag-b3'),
};
const tmp = new THREE.Vector3();
function place(el, pos, alpha, dy = -34) {
  tmp.copy(pos).project(camera);
  const vis = tmp.z < 1 && alpha > 0.01;
  el.style.opacity = vis ? alpha : 0;
  if (vis) el.style.transform = `translate(${(tmp.x * 0.5 + 0.5) * innerWidth}px, ${(-tmp.y * 0.5 + 0.5) * innerHeight + dy}px) translate(-50%, -100%)`;
}
const cards = [...document.querySelectorAll('.step .caption')];
const heroCopy = [...document.querySelectorAll('.hero-copy, .scroll-hint')];
// Which side each chapter's card sits on: -1 left (subject framed right), 1 right, 0 none.
const sides = [0, ...[...document.querySelectorAll('.step')].map((el) => (el.classList.contains('step-right') ? 1 : -1)), 0];
function frame(s) {
  const W = innerWidth, H = innerHeight;
  const i = Math.min(Math.floor(s), sides.length - 2), f = ease(clamp01(s - i));
  const side = sides[i] + (sides[i + 1] - sides[i]) * f;
  if (W < 760) {
    const up = Math.abs(side) * 0.22 * H;          // phone: card at the bottom, subject higher up
    camera.setViewOffset(W, H, 0, up, W, H);
  } else {
    camera.setViewOffset(W, H, side * 0.2 * W, 0, W, H);
  }
}
function reveal(trail, p) {
  const tot = trail.geometry.index.count;
  trail.geometry.setDrawRange(0, Math.min(Math.floor(p * 160) * 36, tot));
}

function update(dt, time) {
  shared.uTime.value = time;
  if (!reduce) shared.uMove.value = time;
  if (parts.river.material.uniforms?.uTime) parts.river.material.uniforms.uTime.value = time;
  state.s += (state.target - state.s) * (reduce ? 1 : 1 - Math.exp(-dt * 3.2));
  const s = state.s, r = s - ABOUT;

  const i = Math.min(Math.floor(s), KEYS.length - 2), f = ease(clamp01(s - i));
  wantPos.lerpVectors(KEYS[i].p, KEYS[i + 1].p, f);
  wantTgt.lerpVectors(KEYS[i].t, KEYS[i + 1].t, f);
  if (!reduce) {
    wantPos.applyAxisAngle(V(0, 1, 0), Math.sin(time * 0.05) * 0.08 * span(s, 7.2, 8));
    mouse.sx += (mouse.x - mouse.sx) * 0.04; mouse.sy += (mouse.y - mouse.sy) * 0.04;
    wantPos.x += mouse.sx * 6; wantPos.y -= mouse.sy * 4;
    wantPos.y += Math.sin(time * 0.3) * 0.6;
  }
  camPos.lerp(wantPos, reduce ? 1 : 1 - Math.exp(-dt * 4));
  camTgt.lerp(wantTgt, reduce ? 1 : 1 - Math.exp(-dt * 4));
  camera.position.copy(camPos);
  camera.lookAt(camTgt);
  frame(s);
  const ha = 1 - span(s, 0.15, 0.6);
  if (heroCopy[0]._a !== ha) heroCopy.forEach((el) => { el._a = ha; el.style.opacity = ha; el.style.visibility = ha > 0.01 ? 'visible' : 'hidden'; });
  cards.forEach((el, k) => {
    const d = s - (k + 1), a = clamp01((0.46 - Math.abs(d)) / 0.2);
    if (el._a === a) return;
    el._a = a;
    el.style.opacity = a;
    el.style.visibility = a > 0.01 ? 'visible' : 'hidden';
    el.style.transform = reduce ? '' : `translateY(${(-d * 48).toFixed(1)}px)`;
  });

  /* About me: the warm light travels from India to Bristol. */
  const L = parts.life;
  const lifeP = [span(s, 0.25, 1.0), span(s, 1.05, 2.0), span(s, 2.05, 3.0)];
  lifeP.forEach((p, k) => reveal(L.trails[k], p));
  const leg = lifeP[2] > 0 ? 2 : lifeP[1] > 0 ? 1 : 0;
  L.legs[leg].getPointAt(ease(lifeP[leg]), L.me.position);
  const meA = span(s, 0.2, 0.4) * (1 - span(s, 3.3, 3.8));
  L.me.scale.setScalar(Math.max(meA, 0.001) * (1 + 0.15 * Math.sin(time * 3)));
  const w1 = 0.35 + bell(s, 1, 0.9) * 0.65;
  L.waves.forEach((l, k) => {
    const pos = l.geometry.attributes.position, N = pos.count;
    for (let j = 0; j < N; j++) {
      const th = (j / N) * Math.PI * 2;
      const rad = 10 + k * 1.6 + Math.sin(th * (6 + k * 3) + time * (1.4 - k * 0.5)) * (1.4 - k * 0.5) * w1;
      pos.setXYZ(j, Math.cos(th) * rad, Math.sin(th * 3 + time) * 0.8 * w1, Math.sin(th) * rad);
    }
    pos.needsUpdate = true;
    l.rotation.set(0.5 + k * 0.4, time * (0.15 + k * 0.1), 0.2);
    l.material.opacity = w1;
  });
  L.core1.rotation.set(time * 0.3, time * 0.4, 0);
  L.net.rotation.set(0.3, time * 0.12, 0.1 * Math.sin(time * 0.2));
  L.net.scale.setScalar(0.85 + bell(s, 2, 0.9) * 0.25);
  parts.bridge.bulbs.uniforms.uCol.value.setRGB(2.6, 2.0, 1.2).multiplyScalar(0.75 + bell(s, 3, 0.8) * 0.6);
  parts.city.uniforms.uLit.value = 1 + bell(s, 3, 0.7) * 0.35;

  /* Research step 1: the proposal appears. */
  const siteA = span(r, 0.45, 1) * (1 - span(r, 3.6, 4.6) * 0.7);
  parts.site.box.material.opacity = siteA * (0.75 + 0.25 * Math.sin(time * 2));
  parts.site.pad.material.opacity = siteA * 0.35;

  /* The request travels: one leg per research step. */
  const legP = [span(r, 0.55, 1.05), span(r, 1.1, 2.0), span(r, 2.1, 3.0)];
  const { legs, trails, orb } = parts.req;
  legP.forEach((p, k) => reveal(trails[k], p));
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
  parts.tower.rings.forEach((ring, k) => {
    ring.material.opacity = 0.15 + think * 0.85;
    ring.rotation.z = time * (0.1 + k * 0.03) * (k % 2 ? 1 : -1);
    ring.position.y = 14 + k * 10 + Math.sin(time * 0.8 + k) * think * 1.5;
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
  const meText = s < 1.05 ? 'India' : s < 2.05 ? 'Kolkata' : 'on the way to the UK';
  if (tags.meText.textContent !== meText) tags.meText.textContent = meText;
  place(tags.me, L.me.position, meA * (1 - bell(s, 1, 0.25)) * (1 - bell(s, 2, 0.25)) * (1 - span(s, 2.8, 3)), -22);
  place(tags.b1, V(L.B1.x, L.B1.y + 14, L.B1.z), bell(s, 1, 0.5));
  place(tags.b2, V(L.B2.x, L.B2.y + 16, L.B2.z), bell(s, 2, 0.5));
  place(tags.b3, V(BRIDGE_X, 36, 0), bell(s, 3, 0.5));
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
  document.getElementById('world').remove();
}

if (worldOK) {
  setLoad(0.6, 'Lighting the windows');
  const clock = new THREE.Clock();
  renderer.setAnimationLoop(() => {
    const dt = Math.min(clock.getDelta(), 0.1);
    update(dt, clock.elapsedTime);
    composer.render();
  });
}

/* ============================================================
   Scroll
   ============================================================ */
let lenis;
if (!reduce) {
  lenis = new Lenis({ lerp: 0.1, anchors: true });
  lenis.stop();
  lenis.on('scroll', ScrollTrigger.update);
  gsap.ticker.add((t) => lenis.raf(t * 1000));
  gsap.ticker.lagSmoothing(0);
}

// One value drives the camera and the cards: each chapter is one spacer's height of scroll.
const spacer = $('#about-1');
const sync = () => { state.target = Math.min(Math.max(scrollY / spacer.offsetHeight, 0), STAGES + 1); };
addEventListener('scroll', sync, { passive: true });
addEventListener('resize', sync);
sync();

const route = $('.route');
const routeLinks = [...route.querySelectorAll('a')];
let lastStage = 0;
gsap.ticker.add(() => {
  const s = state.target, stage = Math.round(s);
  route.classList.toggle('is-off', s < 0.5 || s > STAGES + 0.4);
  routeLinks.forEach((a, k) => {
    a.classList.toggle('is-active', stage === k + 1);
    a.classList.toggle('is-done', stage > k + 1);
  });
  if (stage !== lastStage && stage >= 1 && stage <= STAGES && root.classList.contains('entered')) sound.stage(stage);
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
    gsap.from('.name span', { yPercent: 110, duration: 1.6, ease: 'expo.out', stagger: 0.12, delay: 0.3 });
    gsap.from('.kicker, .lede, .scroll-hint', { y: 30, autoAlpha: 0, duration: 1.2, ease: 'power3.out', stagger: 0.1, delay: 0.7 });
  }
}));


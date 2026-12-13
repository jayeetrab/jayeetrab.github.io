/* The world: a real map (OpenStreetMap via OpenFreeMap, terrain via Mapterhorn) rendered by MapLibre,
   with a three.js layer that draws the real buildings, water, roads, cars, traffic lights and bridges
   around the places in my story. */
import * as THREE from 'three';
import { VectorTile } from '@mapbox/vector-tile';
import Pbf from 'pbf';

const ML = window.maplibregl;
const small = innerWidth < 760 || matchMedia('(pointer: coarse)').matches;
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const clamp01 = (x) => Math.min(Math.max(x, 0), 1);
const span = (x, a, b) => clamp01((x - a) / (b - a));
const bell = (x, c, w) => clamp01(1 - Math.abs(x - c) / w);
const ease = (x) => x * x * (3 - 2 * x);
const V = (x, y, z) => new THREE.Vector3(x, y, z);
let seed = 7;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

/* ---------- Real places ---------- */
export const LL = {
  vit: [76.8498, 23.0755],
  howrah: [88.346975, 22.58505],            // centre of the Howrah Bridge deck
  clifton: [-2.627805, 51.454965],          // centre of the Clifton Suspension Bridge span
  wills: [-2.60457, 51.45636],              // Wills Memorial Building, University of Bristol
  square: [-2.59468, 51.45052],             // Queen Square, Bristol
};
const AREAS = {
  vit: { ll: LL.vit, r: small ? 650 : 900, india: true },
  kolkata: { ll: LL.howrah, r: small ? 900 : 1300, india: true },
  bristol: { ll: [-2.6115, 51.4527], r: small ? 1500 : 2100, india: false },
};

/* ---------- Mercator helpers ---------- */
const mercX = (lon) => (lon + 180) / 360;
const mercY = (lat) => (1 - Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360)) / Math.PI) / 2;
const lonOf = (mx) => mx * 360 - 180;
const latOf = (my) => (Math.atan(Math.sinh(Math.PI * (1 - 2 * my))) * 180) / Math.PI;

/* ---------- Terrain: decode the same terrarium tiles MapLibre drapes, so models sit on the ground ---------- */
const DEM_URL = 'https://tiles.mapterhorn.com/{z}/{x}/{y}.webp';
const DEM_Z = 12;
const demTiles = new Map();
async function demTile(x, y) {
  const key = `${x}/${y}`;
  if (!demTiles.has(key)) demTiles.set(key, (async () => {
    const res = await fetch(DEM_URL.replace('{z}', DEM_Z).replace('{x}', x).replace('{y}', y));
    if (!res.ok) return null;
    const bmp = await createImageBitmap(await res.blob());
    const c = document.createElement('canvas'); c.width = bmp.width; c.height = bmp.height;
    const ctx = c.getContext('2d', { willReadFrequently: true }); ctx.drawImage(bmp, 0, 0);
    return { w: bmp.width, d: ctx.getImageData(0, 0, bmp.width, bmp.height).data };
  })());
  return demTiles.get(key);
}
const demReady = new Map();
function elevAt(mx, my) {
  const n = 2 ** DEM_Z, fx = mx * n, fy = my * n, tx = Math.floor(fx), ty = Math.floor(fy);
  const t = demReady.get(`${tx}/${ty}`);
  if (!t) return 0;
  const px = (fx - tx) * t.w - 0.5, py = (fy - ty) * t.w - 0.5;
  const x0 = Math.min(Math.max(Math.floor(px), 0), t.w - 2), y0 = Math.min(Math.max(Math.floor(py), 0), t.w - 2);
  const ax = clamp01(px - x0), ay = clamp01(py - y0);
  const h = (x, y) => { const i = (y * t.w + x) * 4; return t.d[i] * 256 + t.d[i + 1] + t.d[i + 2] / 256 - 32768; };
  return (h(x0, y0) * (1 - ax) + h(x0 + 1, y0) * ax) * (1 - ay) + (h(x0, y0 + 1) * (1 - ax) + h(x0 + 1, y0 + 1) * ax) * ay;
}

/* ---------- Vector tiles (OpenMapTiles schema, z14) ---------- */
let tileURL = null;
async function vectorTile(x, y) {
  if (!tileURL) tileURL = fetch('https://tiles.openfreemap.org/planet').then((r) => r.json()).then((j) => j.tiles[0]);
  const url = (await tileURL).replace('{z}', 14).replace('{x}', x).replace('{y}', y);
  const res = await fetch(url);
  return res.ok ? new VectorTile(new Pbf(await res.arrayBuffer())) : null;
}

/* ---------- Shared shader pieces ---------- */
const U = {
  uTime: { value: 0 },
  uFogCol: { value: new THREE.Color(0.075, 0.09, 0.15) },
  uFogD: { value: small ? 1 / 1500 : 1 / 2100 },
  uSunDir: { value: V(-0.86, 0.12, 0.49).normalize() },     // the last light of dusk, low in the west
};
const FOG = /* glsl */`
  uniform vec3 uFogCol; uniform float uFogD; uniform vec3 uCam; uniform vec3 uSunDir;
  float fogF(vec3 w){ float d = length(w - uCam) * uFogD; return 1.0 - exp(-d * d); }
  vec3 fog(vec3 c, vec3 w){ return mix(c, uFogCol, fogF(w)); }
  float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }`;

function mat(frag, vert, uniforms = {}, extra = {}) {
  return new THREE.ShaderMaterial({ uniforms: { ...U, uCam: { value: V(0, 0, 0) }, ...uniforms }, vertexShader: vert, fragmentShader: 'uniform float uTime;\n' + FOG + frag, ...extra });
}
const VERT = `varying vec3 vW; varying vec3 vN; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * w; }`;
const IVERT = `varying vec3 vW; varying vec3 vN; void main(){ mat4 m = modelMatrix * instanceMatrix; vec4 w = m * vec4(position, 1.0); vW = w.xyz; vN = normalize(mat3(m) * normal); gl_Position = projectionMatrix * viewMatrix * w; }`;

/* Glowing points that keep a size in metres (lamps, headlights, signals). */
function glowPoints(count, { size = 1.4, color = [1, 0.8, 0.5], extraVert = '', extraFrag = '' } = {}) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3));
  g.setAttribute('aCol', new THREE.BufferAttribute(new Float32Array(count * 3).map((_, i) => color[i % 3]), 3));
  g.setAttribute('aPhase', new THREE.BufferAttribute(new Float32Array(count).map(() => rnd()), 1));
  const m = new THREE.ShaderMaterial({
    uniforms: { ...U, uCam: { value: V(0, 0, 0) }, uPx: { value: 1 }, uSize: { value: size } },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `attribute vec3 aCol; attribute float aPhase; uniform float uPx, uSize, uTime; uniform vec3 uCam; varying vec3 vC; varying vec3 vW; varying float vA;
      ${extraVert}
      void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vC = aCol; vA = 1.0;
        ${extraFrag}
        gl_Position = projectionMatrix * viewMatrix * w;
        gl_PointSize = clamp(uSize * uPx / gl_Position.w, 1.5, 48.0); }`,
    fragmentShader: `uniform float uTime;` + FOG + `varying vec3 vC; varying vec3 vW; varying float vA;
      void main(){ vec2 q = gl_PointCoord - 0.5; float d = length(q);
        float a = (smoothstep(0.5, 0.0, d) * 0.55 + smoothstep(0.16, 0.0, d)) * vA; if (a < 0.01) discard;
        gl_FragColor = vec4(vC * a * (1.0 - fogF(vW)), 1.0); }`,
  });
  const p = new THREE.Points(g, m);
  p.frustumCulled = false;
  return p;
}

/* ---------- One local frame per area: x east, y up, z south, in metres ---------- */
class Area {
  constructor(key, cfg) {
    Object.assign(this, cfg);
    this.key = key;
    this.mx = mercX(cfg.ll[0]); this.my = mercY(cfg.ll[1]);
    this.s = ML.MercatorCoordinate.fromLngLat(cfg.ll, 0).meterInMercatorCoordinateUnits();
    this.alt = 0;
    this.scene = new THREE.Scene();
    this.matrix = new THREE.Matrix4();
    this.mvp = new THREE.Matrix4();
    this.cam = V(0, 0, 0);
    this.mats = [];
    this.ready = false;
    this.grow = 0;
  }
  toLocal(mx, my) { return [(mx - this.mx) / this.s, (my - this.my) / this.s]; }
  llToLocal([lon, lat]) { return this.toLocal(mercX(lon), mercY(lat)); }
  localToLL(x, z) { return [lonOf(this.mx + x * this.s), latOf(this.my + z * this.s)]; }
  elev(x, z) { return elevAt(this.mx + x * this.s, this.my + z * this.s) - this.alt; }
  setMatrix() {
    const mz = this.alt * this.s;
    this.matrix.makeTranslation(this.mx, this.my, mz)
      .multiply(new THREE.Matrix4().makeScale(this.s, -this.s, this.s))
      .multiply(new THREE.Matrix4().makeRotationX(Math.PI / 2));
  }
  add(o) { this.scene.add(o); o.traverse?.((c) => { if (c.material?.uniforms?.uCam) this.mats.push(c.material); }); return o; }
}
const areas = Object.fromEntries(Object.entries(AREAS).map(([k, v]) => [k, new Area(k, v)]));

/* ---------- Load the real data for an area ---------- */
async function loadArea(A) {
  const r = A.r * A.s, z = 14, n = 2 ** z;
  const x0 = Math.floor((A.mx - r) * n), x1 = Math.floor((A.mx + r) * n);
  const y0 = Math.floor((A.my - r) * n), y1 = Math.floor((A.my + r) * n);
  // Terrain tiles first, so everything can sit on the ground.
  const dn = 2 ** DEM_Z, dj = [];
  for (let tx = Math.floor((A.mx - r) * dn); tx <= Math.floor((A.mx + r) * dn); tx++)
    for (let ty = Math.floor((A.my - r) * dn); ty <= Math.floor((A.my + r) * dn); ty++)
      dj.push(demTile(tx, ty).then((t) => t && demReady.set(`${tx}/${ty}`, t)));
  await Promise.all(dj);
  A.alt = elevAt(A.mx, A.my);
  A.setMatrix();

  const jobs = [];
  for (let tx = x0; tx <= x1; tx++) for (let ty = y0; ty <= y1; ty++) jobs.push(vectorTile(tx, ty).then((vt) => ({ vt, tx, ty })));
  const tiles = (await Promise.all(jobs)).filter((t) => t.vt);
  const toL = (tx, ty, p, ext) => A.toLocal((tx + p.x / ext) / n, (ty + p.y / ext) / n);
  const each = (layerName, fn) => tiles.forEach(({ vt, tx, ty }) => {
    const L = vt.layers[layerName]; if (!L) return;
    for (let i = 0; i < L.length; i++) {
      const f = L.feature(i);
      fn(f, f.loadGeometry().map((ring) => ring.map((p) => toL(tx, ty, p, L.extent))));
    }
  });

  const buildings = [], water = [], roads = [];
  each('building', (f, rings) => { if (!f.properties.hide_3d) buildings.push({ p: f.properties, polys: polygons(rings) }); });
  each('water', (f, rings) => { if (f.type === 3) water.push(...polygons(rings)); });
  const ROAD = { motorway: 1, trunk: 1, primary: 1, secondary: 1, tertiary: 0.7 };
  each('transportation', (f, lines) => {
    const c = f.properties.class;
    if (f.type !== 2 || !ROAD[c] || f.properties.brunnel === 'tunnel' || f.properties.ramp) return;
    lines.forEach((l) => roads.push({ pts: l, bridge: f.properties.brunnel === 'bridge', w: ROAD[c] }));
  });
  return { buildings, water, roads };
}

// MVT rings: exterior rings have positive signed area (y down); holes follow their exterior.
function polygons(rings) {
  const out = [];
  rings.forEach((ring) => {
    let a = 0;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) a += (ring[j][0] - ring[i][0]) * (ring[i][1] + ring[j][1]);
    if (a > 0 || !out.length) out.push([ring]); else out[out.length - 1].push(ring);
  });
  return out;
}

/* ---------- Buildings: real footprints and heights, lit windows ---------- */
function buildBuildings(A, list) {
  const pos = [], nor = [], u = [], rel = [], sd = [];
  const R2 = A.r * A.r;
  const seen = new Set();
  for (const { p, polys } of list) {
    for (const poly of polys) {
      const outer = poly[0];
      if (outer.length < 4) continue;
      let cx = 0, cz = 0;
      outer.forEach(([x, z]) => { cx += x; cz += z; }); cx /= outer.length; cz /= outer.length;
      if (cx * cx + cz * cz > R2) continue;
      let h = p.render_height ?? 6;
      if (A.india && h <= 5) h = 6 + Math.floor(rnd() * 5) * 3.2;      // unknown heights: typical 2–6 storey blocks
      const key = `${Math.round(cx)},${Math.round(cz)},${Math.round(h)}`;
      if (seen.has(key)) continue;
      seen.add(key);
      let base = Infinity;
      outer.forEach(([x, z], i) => { if (i % 2 === 0) base = Math.min(base, A.elev(x, z)); });
      base = Math.min(base, A.elev(cx, cz));
      const y0 = base - 3, top = base + h, minH = base + (p.render_min_height ?? 0);
      const s = rnd() * 100;
      for (const ring of poly) {
        let acc = 0;
        for (let i = 0; i < ring.length - 1; i++) {
          const [ax, az] = ring[i], [bx, bz] = ring[i + 1];
          const len = Math.hypot(bx - ax, bz - az);
          if (len < 0.05) continue;
          const nx = (bz - az) / len, nz = -(bx - ax) / len;
          const lo = (p.render_min_height ?? 0) > 0 ? minH : y0;
          const quad = [[ax, lo, az, acc], [bx, lo, bz, acc + len], [bx, top, bz, acc + len], [ax, lo, az, acc], [bx, top, bz, acc + len], [ax, top, az, acc]];
          quad.forEach(([x, y, z, uu]) => { pos.push(x, y, z); nor.push(nx, 0, nz); u.push(uu); rel.push(y - base); sd.push(s); });
          acc += len;
        }
      }
      const contour = outer.map(([x, z]) => new THREE.Vector2(x, z));
      const holes = poly.slice(1).map((r) => r.map(([x, z]) => new THREE.Vector2(x, z)));
      const all = contour.concat(...holes);
      THREE.ShapeUtils.triangulateShape(contour, holes).forEach((tri) => tri.forEach((k) => {
        pos.push(all[k].x, top, all[k].y); nor.push(0, 1, 0); u.push(0); rel.push(h); sd.push(s);
      }));
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('aU', new THREE.Float32BufferAttribute(u, 1));
  g.setAttribute('aRel', new THREE.Float32BufferAttribute(rel, 1));
  g.setAttribute('aSeed', new THREE.Float32BufferAttribute(sd, 1));
  const m = mat(`
    uniform float uWarm; varying vec3 vW; varying vec3 vN; varying float vU, vRel, vSeed;
    void main(){
      vec3 n = normalize(vN); if (!gl_FrontFacing && n.y < 0.5) n = -n;
      float tone = hash(vec2(vSeed, 1.7));
      vec3 wall = mix(vec3(0.07, 0.075, 0.09), vec3(0.12, 0.105, 0.095), tone) * uWarm;
      vec3 c = wall * (0.55 + 0.45 * n.y) + vec3(0.2, 0.1, 0.05) * max(dot(n, uSunDir), 0.0) * 0.7;
      c += vec3(0.05, 0.07, 0.11) * (1.0 - abs(n.y)) * clamp(vRel / 60.0, 0.0, 1.0);   // sky light on upper floors
      if (n.y < 0.5) {
        vec2 q = vec2(vU / 3.2, vRel / 3.4);
        vec2 cell = floor(q), f = fract(q);
        float win = step(0.2, f.x) * step(f.x, 0.8) * step(0.26, f.y) * step(f.y, 0.76) * step(0.9, vRel);
        float r = hash(cell + vSeed * 13.1);
        float lit = max(step(0.66, r), step(0.985, hash(vec2(cell.y, vSeed))) * step(0.3, r));
        vec3 wc = mix(vec3(1.0, 0.64, 0.32), vec3(0.78, 0.88, 1.0), step(0.93, r));
        c = mix(c, vec3(0.015, 0.02, 0.03), win * 0.8);
        c += win * lit * wc * (0.55 + 0.7 * hash(cell + 3.1)) * (0.85 + 0.15 * sin(uTime * 0.4 + r * 40.0));
        c += vec3(1.0, 0.56, 0.24) * 0.45 * (1.0 - smoothstep(0.0, 3.2, vRel)) * step(0.0, vRel) * step(0.5, hash(vec2(vSeed, 9.0)));
      } else {
        c = wall * 0.6 + vec3(0.02, 0.025, 0.035);
      }
      gl_FragColor = vec4(fog(c, vW), 1.0);
    }`,
  `attribute float aU, aRel, aSeed; uniform float uGrow; varying vec3 vW; varying vec3 vN; varying float vU, vRel, vSeed;
    void main(){ vec3 p = position; p.y -= aRel * (1.0 - uGrow) * step(0.0, aRel);
      vec4 w = modelMatrix * vec4(p, 1.0); vW = w.xyz; vN = normal; vU = aU; vRel = aRel; vSeed = aSeed;
      gl_Position = projectionMatrix * viewMatrix * w; }`,
  { uGrow: { value: 0 }, uWarm: { value: 1 } }, { side: THREE.DoubleSide });
  const mesh = new THREE.Mesh(g, m);
  mesh.frustumCulled = false;
  A.growMat = m;
  return mesh;
}

/* ---------- Water: real river outlines, moving waves, sky and lamp reflections ---------- */
function buildWater(A, polys) {
  const pos = [];
  const R = A.r * 1.6;
  const samples = [];
  for (const poly of polys) {
    const contour = poly[0].map(([x, z]) => new THREE.Vector2(x, z));
    if (contour.length < 3) continue;
    let near = false;
    contour.forEach((v) => { if (Math.abs(v.x) < R && Math.abs(v.y) < R) near = true; });
    if (!near) continue;
    const holes = poly.slice(1).map((r) => r.map(([x, z]) => new THREE.Vector2(x, z)));
    const all = contour.concat(...holes);
    THREE.ShapeUtils.triangulateShape(contour, holes).forEach((tri) => {
      tri.forEach((k) => pos.push(all[k].x, 0, all[k].y));
      const cx = (all[tri[0]].x + all[tri[1]].x + all[tri[2]].x) / 3, cz = (all[tri[0]].y + all[tri[1]].y + all[tri[2]].y) / 3;
      if (Math.abs(cx) < A.r && Math.abs(cz) < A.r) samples.push(A.elev(cx, cz));
    });
  }
  samples.sort((a, b) => a - b);
  A.water = (samples.length ? samples[Math.floor(samples.length * 0.3)] : -2) + 0.4;
  for (let i = 1; i < pos.length; i += 3) pos[i] = A.water;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  const m = mat(`
    uniform vec3 uHorizon, uZenith; varying vec3 vW;
    float waves(vec2 p, float k){
      float t = uTime;
      float h = 0.0;
      h += sin(dot(p, vec2(0.08, 0.03)) + t * 0.9) * 0.22;
      h += sin(dot(p, vec2(-0.05, 0.11)) + t * 1.1) * 0.16;
      h += sin(dot(p, vec2(0.19, -0.13)) + t * 1.7) * 0.07 * k;
      h += sin(dot(p, vec2(-0.27, -0.21)) + t * 2.3) * 0.045 * k;
      h += sin(dot(p, vec2(0.43, 0.31)) + t * 3.1) * 0.022 * k;
      h += sin(dot(p, vec2(-0.61, 0.52)) + t * 3.7) * 0.012 * k;
      return h;
    }
    void main(){
      float dist = length(uCam - vW);
      float k = 1.0 - smoothstep(150.0, 1400.0, dist);
      float e = 0.35 + dist * 0.002;
      vec2 p = vW.xz;
      float h0 = waves(p, k);
      vec3 n = normalize(vec3(-(waves(p + vec2(e, 0.0), k) - h0) / e, 1.0, -(waves(p + vec2(0.0, e), k) - h0) / e));
      n = normalize(mix(n, vec3(0.0, 1.0, 0.0), smoothstep(400.0, 2500.0, dist) * 0.7));
      vec3 v = normalize(uCam - vW);
      vec3 r = reflect(-v, n);
      float fres = 0.02 + 0.98 * pow(1.0 - max(dot(n, v), 0.0), 5.0);
      vec3 sky = mix(uHorizon, uZenith, smoothstep(-0.02, 0.45, r.y));
      vec3 deep = vec3(0.008, 0.02, 0.028);
      vec3 c = mix(deep, sky, fres);
      c += vec3(1.0, 0.55, 0.28) * pow(max(dot(r, uSunDir), 0.0), 180.0) * 2.5;
      c += vec3(0.02, 0.035, 0.05) * hash(floor(p * 0.5) + floor(uTime * 3.0)) * k * 0.4;
      gl_FragColor = vec4(fog(c, vW), 1.0);
    }`, `varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
  { uHorizon: { value: new THREE.Color(0.85, 0.47, 0.27) }, uZenith: { value: new THREE.Color(0.05, 0.09, 0.2) } },
  { side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
  const mesh = new THREE.Mesh(g, m);
  mesh.frustumCulled = false;
  mesh.renderOrder = -1;
  return mesh;
}

/* Reflections of lamps: each lamp's mirror image, placed where it would be seen on the water surface. */
function lampReflections(A, lamps, color) {
  const pts = glowPoints(lamps.length, { size: 2.6, color,
    extraVert: `uniform float uLevel;`,
    extraFrag: `
      vec3 L = w.xyz; vec3 M = vec3(L.x, 2.0 * uLevel - L.y, L.z);
      float t = (uCam.y - uLevel) / max(uCam.y - M.y, 0.001);
      w = vec4(uCam + (M - uCam) * t + vec3(0.0, 0.15, 0.0), 1.0); vW = w.xyz;
      vA = 0.45 * (0.6 + 0.4 * sin(uTime * 3.0 + aPhase * 30.0));` });
  pts.material.uniforms.uLevel = { value: A.water };
  pts.material.fragmentShader = pts.material.fragmentShader.replace('vec2 q = gl_PointCoord - 0.5;', 'vec2 q = (gl_PointCoord - 0.5) * vec2(2.6, 0.55);');
  const a = pts.geometry.attributes.position;
  lamps.forEach((p, i) => a.setXYZ(i, p.x, p.y, p.z));
  return pts;
}

/* ---------- Roads: cars, street lamps and traffic lights on the real network ---------- */
function buildRoads(A, roads, { leftHand = true } = {}) {
  const R = A.r;
  const lines = [];
  for (const rd of roads) {
    const pts = rd.pts.filter(([x, z]) => Math.abs(x) < R * 1.1 && Math.abs(z) < R * 1.1);
    if (pts.length < 2) continue;
    const ys = pts.map(([x, z]) => A.elev(x, z) + 0.3);
    if (rd.bridge) {          // decks: straight between the two banks, never down at the water
      const a = ys[0], b = ys[ys.length - 1];
      let tot = 0; const d = [0];
      for (let i = 1; i < pts.length; i++) d.push(tot += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
      for (let i = 0; i < ys.length; i++) ys[i] = A.deckAt?.(pts[i][0], pts[i][1]) ?? a + (b - a) * (d[i] / (tot || 1));
    }
    const P = pts.map(([x, z], i) => V(x, ys[i], z));
    const cum = [0];
    for (let i = 1; i < P.length; i++) cum.push(cum[i - 1] + P[i].distanceTo(P[i - 1]));
    if (cum[cum.length - 1] < 25) continue;
    lines.push({ P, cum, len: cum[cum.length - 1], w: rd.w });
  }
  const at = (L, d, out, dirOut) => {
    let i = 1;
    while (i < L.cum.length - 1 && L.cum[i] < d) i++;
    const t = (d - L.cum[i - 1]) / Math.max(L.cum[i] - L.cum[i - 1], 1e-3);
    out.lerpVectors(L.P[i - 1], L.P[i], clamp01(t));
    dirOut.subVectors(L.P[i], L.P[i - 1]).normalize();
  };

  /* Cars: bodies plus head and tail lights, driving on the left in India and the UK. */
  const cars = [];
  lines.forEach((L) => {
    const n = Math.floor((L.len / (A.india ? 34 : 52)) * L.w);
    for (let k = 0; k < n; k++) cars.push({ L, d: rnd() * L.len, v: (A.india ? 7 : 9) + rnd() * 6, dir: rnd() < 0.5 ? 1 : -1, lane: 1.9 + (rnd() < 0.3 ? 3.2 : 0) });
  });
  const max = small ? 220 : 520;
  cars.sort(() => rnd() - 0.5); cars.length = Math.min(cars.length, max);
  const PAINT = [0x101418, 0x2a2e36, 0x6d7380, 0xb9bdc4, 0x5a1414, 0x14284a, 0xd8d8d2, 0x1d3a2a, 0xc9a227];
  const body = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), mat(`varying vec3 vW; varying vec3 vN; varying vec3 vCol;
      void main(){ vec3 n = normalize(vN); vec3 c = vCol * (0.18 + 0.25 * max(n.y, 0.0)) + vec3(0.25, 0.12, 0.05) * max(dot(n, uSunDir), 0.0) * vCol;
        c += vec3(0.6, 0.45, 0.3) * pow(1.0 - abs(dot(n, normalize(uCam - vW))), 4.0) * 0.12;
        gl_FragColor = vec4(fog(c, vW), 1.0); }`,
    `varying vec3 vW; varying vec3 vN; varying vec3 vCol; void main(){ mat4 m = modelMatrix * instanceMatrix; vec4 w = m * vec4(position, 1.0); vW = w.xyz; vN = normalize(mat3(m) * normal); vCol = instanceColor; gl_Position = projectionMatrix * viewMatrix * w; }`), cars.length);
  cars.forEach((c, i) => body.setColorAt(i, new THREE.Color(PAINT[Math.floor(rnd() * PAINT.length)])));
  body.frustumCulled = false;
  const head = glowPoints(cars.length * 2, { size: 1.5, color: [1.6, 1.45, 1.15] });
  const tail = glowPoints(cars.length * 2, { size: 1.1, color: [1.5, 0.08, 0.05] });
  A.add(body); A.add(head); A.add(tail);
  const p = V(0, 0, 0), dir = V(0, 0, 0), side = V(0, 0, 0), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = V(1.8, 1.35, 4.4), Z = V(0, 0, 1);
  A.tickCars = (dt) => {
    const hp = head.geometry.attributes.position, tp = tail.geometry.attributes.position;
    cars.forEach((c, i) => {
      c.d = (c.d + c.v * c.dir * dt + c.L.len) % c.L.len;
      at(c.L, c.d, p, dir);
      if (c.dir < 0) dir.negate();
      side.set(dir.z, 0, -dir.x).multiplyScalar(leftHand ? c.lane : -c.lane);     // left of travel
      p.add(side);
      q.setFromUnitVectors(Z, dir);
      body.setMatrixAt(i, m4.compose(V(p.x, p.y + 0.75, p.z), q, sc));
      for (const s of [-0.7, 0.7]) {
        const k = i * 2 + (s > 0 ? 1 : 0);
        const ox = dir.z * s, oz = -dir.x * s;
        hp.setXYZ(k, p.x + dir.x * 2.25 + ox, p.y + 0.7, p.z + dir.z * 2.25 + oz);
        tp.setXYZ(k, p.x - dir.x * 2.25 + ox, p.y + 0.8, p.z - dir.z * 2.25 + oz);
      }
    });
    body.instanceMatrix.needsUpdate = true; hp.needsUpdate = true; tp.needsUpdate = true;
  };
  A.tickCars(0);

  /* Street lamps every ~32 m, with a pool of light on the road under each. */
  const lamps = [];
  lines.forEach((L) => {
    for (let d = 8, k = 0; d < L.len; d += 32, k++) {
      at(L, d, p, dir);
      const s = (k % 2 ? 1 : -1) * 7.5;
      lamps.push(V(p.x + dir.z * s, p.y, p.z - dir.x * s));
    }
  });
  if (lamps.length > (small ? 700 : 1600)) lamps.length = small ? 700 : 1600;
  const lampCol = A.india ? [1.5, 0.95, 0.45] : [1.3, 1.08, 0.8];
  const bulbs = glowPoints(lamps.length, { size: 1.6, color: lampCol });
  lamps.forEach((l, i) => bulbs.geometry.attributes.position.setXYZ(i, l.x, l.y + 8.5, l.z));
  const poolMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uCol: { value: new THREE.Color(...lampCol.map((v) => v * 0.16)) } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }`,
    fragmentShader: `uniform vec3 uCol; varying vec2 vUv; void main(){ float d = length(vUv - 0.5) * 2.0; gl_FragColor = vec4(uCol * pow(max(1.0 - d, 0.0), 2.0), 1.0); }`,
  });
  const pools = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), poolMat, lamps.length);
  const poles = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: 0x0b0e14 }), lamps.length);
  lamps.forEach((l, i) => {
    pools.setMatrixAt(i, m4.compose(V(l.x, l.y + 0.12, l.z), q.identity(), V(22, 1, 22)));
    poles.setMatrixAt(i, m4.compose(V(l.x, l.y + 4.25, l.z), q, V(0.22, 8.5, 0.22)));
  });
  pools.frustumCulled = poles.frustumCulled = false;
  A.add(pools); A.add(poles); A.add(bulbs);
  A.lamps = lamps.map((l) => V(l.x, l.y + 8.5, l.z));

  /* Traffic lights at real junctions: where three or more road ends meet. */
  const deg = new Map();
  lines.forEach((L, li) => [L.P[0], L.P[L.P.length - 1]].forEach((pt) => {
    const k = `${Math.round(pt.x)},${Math.round(pt.z)}`;
    const e = deg.get(k) || { pt, n: 0, ids: new Set() };
    e.n++; e.ids.add(li); deg.set(k, e);
  }));
  const junctions = [...deg.values()].filter((e) => e.n >= 3 && e.ids.size >= 3)
    .sort((a, b) => a.pt.lengthSq() - b.pt.lengthSq()).slice(0, small ? 30 : 70);
  const sig = glowPoints(junctions.length * 6, { size: 0.9, color: [0, 0, 0],
    extraVert: `attribute float aSlot;`,
    extraFrag: `
      float ph = fract(uTime / 24.0 + aPhase);
      float green = step(ph, 0.42), amber = step(0.42, ph) * step(ph, 0.5), red = step(0.5, ph);
      float s = aSlot;
      float on = s < 0.5 ? red : (s < 1.5 ? amber : green);
      vC = s < 0.5 ? vec3(2.0, 0.12, 0.06) : (s < 1.5 ? vec3(2.0, 1.1, 0.1) : vec3(0.1, 1.9, 0.75));
      vA = 0.12 + on * 1.4;` });
  const slot = new Float32Array(junctions.length * 6);
  const sp = sig.geometry.attributes.position, ph = sig.geometry.attributes.aPhase;
  const heads = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: 0x06080b }), junctions.length * 2);
  junctions.forEach((j, i) => {
    const base = A.elev(j.pt.x, j.pt.z);
    const r0 = rnd();
    for (let h = 0; h < 2; h++) {
      const ox = h ? -6.5 : 6.5, oz = h ? 6.5 : -6.5;
      heads.setMatrixAt(i * 2 + h, m4.compose(V(j.pt.x + ox, base + 4.6, j.pt.z + oz), q.identity(), V(0.45, 1.3, 0.45)));
      for (let s = 0; s < 3; s++) {
        const k = i * 6 + h * 3 + s;
        sp.setXYZ(k, j.pt.x + ox, base + 5.05 - s * 0.42, j.pt.z + oz);
        slot[k] = s; ph.setX(k, (r0 + h * 0.5) % 1);
      }
    }
  });
  sig.geometry.setAttribute('aSlot', new THREE.BufferAttribute(slot, 1));
  heads.frustumCulled = false;
  A.add(heads); A.add(sig);
  A.junctions = junctions.length;
}

/* ---------- Beams between two points (trusses, chains, hangers) ---------- */
function beams(list, material) {
  material.vertexShader = IVERT;
  const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), material, list.length);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), dir = V(0, 0, 0), mid = V(0, 0, 0);
  list.forEach(([a, b, t, t2], i) => {
    dir.subVectors(b, a); const len = dir.length();
    q.setFromUnitVectors(V(0, 0, 1), dir.normalize());
    mid.addVectors(a, b).multiplyScalar(0.5);
    mesh.setMatrixAt(i, m.compose(mid, q, V(t, t2 ?? t, len)));
  });
  mesh.frustumCulled = false;
  return mesh;
}
const steel = () => mat(`uniform float uDeck; varying vec3 vW; varying vec3 vN;
  void main(){ vec3 n = normalize(vN); vec3 v = normalize(uCam - vW);
    float rim = pow(1.0 - abs(dot(n, v)), 2.0);
    vec3 c = vec3(0.16, 0.17, 0.19) * (0.5 + 0.5 * max(n.y, 0.0)) + rim * vec3(0.12, 0.15, 0.2);
    c += vec3(0.35, 0.18, 0.08) * max(dot(n, uSunDir), 0.0);
    c += vec3(0.5, 0.42, 0.3) * 0.25 * (1.0 - smoothstep(0.0, 30.0, vW.y - uDeck));
    gl_FragColor = vec4(fog(c, vW), 1.0); }`, IVERT, { uDeck: { value: 0 } });

/* Orient a group so its +X runs along the bridge's real axis. */
function along(group, A, a, b) {
  const [ax, az] = A.llToLocal(a), [bx, bz] = A.llToLocal(b);
  group.rotation.y = Math.atan2(-(bz - az), bx - ax);
  return Math.hypot(bx - ax, bz - az);
}

/* ---------- Howrah Bridge: balanced cantilever, 457 m main span, towers about 82 m tall ---------- */
function buildHowrah(A) {
  const g = new THREE.Group();
  along(g, A, [88.34466, 22.58562], [88.34929, 22.58448]);
  const ends = [A.llToLocal([88.34466, 22.58562]), A.llToLocal([88.34929, 22.58448])];
  const deck = Math.max(A.elev(...ends[0]), A.elev(...ends[1]), A.water + 8) + 0.3;
  g.position.y = deck;
  A.deck = deck;
  A.deckAt = (x, z) => (Math.abs(z * Math.cos(g.rotation.y) + x * Math.sin(g.rotation.y)) < 20 && Math.hypot(x, z) < 330 ? deck + 0.3 : null);
  const T = 228.6, ANCH = 327.6, SUSP = 86, W = 11.6, TOP = 82;
  const top = (u) => {
    const a = Math.abs(u);
    if (a <= SUSP) return 24 + 7 * (1 - (a / SUSP) ** 2);
    if (a <= T) return 24 + (TOP - 24) * ((a - SUSP) / (T - SUSP)) ** 1.7;
    return TOP - (TOP - 9) * ((a - T) / (ANCH - T)) ** 0.75;
  };
  const list = [], PANEL = 14.3;
  const us = [];
  for (let u = -ANCH; u <= ANCH + 0.01; u += PANEL) us.push(Math.abs(u) < 1 ? 0 : u);
  [-W, W].forEach((w) => {
    for (let i = 0; i < us.length - 1; i++) {
      const a = us[i], b = us[i + 1];
      list.push([V(a, top(a), w), V(b, top(b), w), 1.5]);            // top chord
      list.push([V(a, -1.5, w), V(b, -1.5, w), 1.3]);                // bottom chord
      list.push([V(a, -1.5, w), V(a, top(a), w), 0.75]);             // verticals
      list.push(i % 2 ? [V(a, -1.5, w), V(b, top(b), w), 0.55] : [V(a, top(a), w), V(b, -1.5, w), 0.55]);
    }
    list.push([V(us[us.length - 1], -1.5, w), V(us[us.length - 1], top(us[us.length - 1]), w), 0.75]);
    [-T, T].forEach((u) => list.push([V(u, A.water - deck, w), V(u, TOP + 2, w), 3.2]));       // towers
  });
  us.forEach((u) => { if (top(u) > 16) list.push([V(u, top(u), -W), V(u, top(u), W), 0.6]); });  // overhead bracing
  for (let i = 0; i < us.length - 1; i++) if (top(us[i]) > 16 && top(us[i + 1]) > 16) list.push([V(us[i], top(us[i]), -W), V(us[i + 1], top(us[i + 1]), W), 0.35]);
  [-T, T].forEach((u) => {
    for (let y = 30; y <= TOP; y += 13) list.push([V(u, y, -W), V(u, y, W), 1.4]);
    list.push([V(u, 30, -W), V(u, TOP, W), 0.9], [V(u, 30, W), V(u, TOP, -W), 0.9]);
  });
  const sMat = steel(); sMat.uniforms.uDeck.value = deck;
  g.add(beams(list, sMat));
  const conc = new THREE.MeshBasicMaterial({ color: 0x15181d });
  [-T, T].forEach((u) => {
    const pier = new THREE.Mesh(new THREE.BoxGeometry(18, 8, 40), conc);
    pier.position.set(u, A.water - deck + 1, 0); g.add(pier);
  });
  const slab = new THREE.Mesh(new THREE.BoxGeometry(ANCH * 2, 1.2, W * 2 + 4), new THREE.MeshBasicMaterial({ color: 0x14161a }));
  slab.position.y = -0.7; g.add(slab);
  // Lights: along the top chords and the deck edges.
  const lamps = [];
  [-W, W].forEach((w) => { for (let u = -ANCH; u <= ANCH; u += 7) lamps.push(V(u, top(u) + 0.9, w)); for (let u = -ANCH; u <= ANCH; u += 24) lamps.push(V(u, 6, w * 0.92)); });
  const pts = glowPoints(lamps.length, { size: 2.1, color: [1.5, 1.2, 0.85] });
  lamps.forEach((l, i) => pts.geometry.attributes.position.setXYZ(i, l.x, l.y, l.z));
  g.add(pts);
  A.add(g);
  g.updateMatrixWorld(true);
  A.bridgeLamps = lamps.filter((_, i) => i % 3 === 0).map((l) => l.clone().applyMatrix4(g.matrixWorld));
  A.label = { howrah: V(0, deck + TOP + 10, 0) };
  return g;
}

/* ---------- Clifton Suspension Bridge: 214 m span, stone towers, the lit chains ---------- */
function buildClifton(A) {
  const g = new THREE.Group();
  const [ax, az] = A.llToLocal([-2.629122734069824, 51.45445484275652]), [bx, bz] = A.llToLocal([-2.6264941692352295, 51.455484402741035]);
  along(g, A, [-2.629122734069824, 51.45445484275652], [-2.6264941692352295, 51.455484402741035]);
  const cx = (ax + bx) / 2, cz = (az + bz) / 2;
  g.position.set(cx, 0, cz);
  const S = 107, W = 5.4;
  const deck = (A.elev(ax - (bx - ax) * 0.12, az - (bz - az) * 0.12) + A.elev(bx + (bx - ax) * 0.12, bz + (bz - az) * 0.12)) / 2 + 0.5;
  g.position.y = deck;
  A.cliftonDeck = deck;
  const rot = g.rotation.y;
  A.deckAt = (x, z) => { const dx = x - cx, dz = z - cz; const u = dx * Math.cos(rot) - dz * Math.sin(rot), w = dx * Math.sin(rot) + dz * Math.cos(rot); return Math.abs(u) < S + 30 && Math.abs(w) < 12 ? deck + 0.3 : null; };
  const stone = mat(`uniform float uDeck; varying vec3 vW; varying vec3 vN;
    void main(){ vec3 n = normalize(vN); float b = hash(floor(vW.xz * 1.3 + vW.y * 0.9));
      vec3 c = mix(vec3(0.2, 0.17, 0.13), vec3(0.26, 0.22, 0.17), b) * (0.45 + 0.55 * max(n.y, 0.2));
      c += vec3(0.55, 0.4, 0.22) * 0.55 * (1.0 - smoothstep(0.0, 34.0, abs(vW.y - uDeck)));   // floodlit from below
      c += vec3(0.3, 0.14, 0.06) * max(dot(n, uSunDir), 0.0);
      gl_FragColor = vec4(fog(c, vW), 1.0); }`, VERT, { uDeck: { value: deck } });
  const TH = 26;
  [-S, S].forEach((u, k) => {
    const legH = TH + (k === 0 ? 40 : 14);     // Leigh Woods tower stands on a tall abutment
    [-1, 1].forEach((sgn) => {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(8, legH, 3.6), stone);
      leg.position.set(u, TH - legH / 2, sgn * 6.2); g.add(leg);
    });
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(8.6, 6, 16.4), stone);
    lintel.position.set(u, TH - 3, 0); g.add(lintel);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(9.6, 1, 17.4), stone);
    cap.position.set(u, TH + 0.5, 0); g.add(cap);
  });
  const chainY = (u) => 3.2 + (TH - 3 - 3.2) * (u / S) ** 2;
  const list = [], lamps = [];
  [-W - 0.6, W + 0.6].forEach((w) => {
    for (let u = -S; u < S; u += 4) list.push([V(u, chainY(u), w), V(u + 4, chainY(u + 4), w), 0.9, 1.4]);
    for (let u = -S + 2.4; u < S; u += 2.4) list.push([V(u, chainY(u), w), V(u, 0.2, w), 0.12]);
    for (let u = -S; u <= S; u += 1.6) lamps.push(V(u, chainY(u) + 0.75, w));
    [-1, 1].forEach((sg) => { list.push([V(sg * S, TH - 3, w), V(sg * (S + 58), -22, w), 0.9, 1.4]); for (let t = 0; t < 1; t += 0.035) lamps.push(V(sg * (S + 58 * t), TH - 3 - (TH + 19) * t + 0.75, w)); });
  });
  list.push([V(-S, 0, -W), V(S, 0, -W), 0.5, 1.2], [V(-S, 0, W), V(S, 0, W), 0.5, 1.2]);
  g.add(beams(list, steel()));
  const slab = new THREE.Mesh(new THREE.BoxGeometry(S * 2, 1.4, W * 2), new THREE.MeshBasicMaterial({ color: 0x121418 }));
  slab.position.y = -0.7; g.add(slab);
  const pts = glowPoints(lamps.length, { size: 1.5, color: [1.6, 1.3, 0.85] });
  lamps.forEach((l, i) => pts.geometry.attributes.position.setXYZ(i, l.x, l.y, l.z));
  g.add(pts);
  A.add(g);
  g.updateMatrixWorld(true);
  A.bridgeLamps = (A.bridgeLamps || []).concat(lamps.filter((_, i) => i % 2 === 0).map((l) => l.clone().applyMatrix4(g.matrixWorld)));
  A.clifton = { centre: V(cx, deck, cz), top: V(cx, deck + TH + 12, cz) };
}

/* ---------- VIT Bhopal: the waveform ring above the campus (my electrical engineering years) ---------- */
function buildVIT(A) {
  const g = new THREE.Group();
  g.position.y = 70;
  const waves = [];
  for (let n = 0; n < 3; n++) {
    const N = 360, geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3));
    const l = new THREE.LineLoop(geo, new THREE.LineBasicMaterial({ color: new THREE.Color(1.0, 0.72 - n * 0.12, 0.42), transparent: true, blending: THREE.AdditiveBlending }));
    l.frustumCulled = false;
    waves.push(l); g.add(l);
  }
  A.add(g);
  A.tickVIT = (t, a) => waves.forEach((l, n) => {
    const pos = l.geometry.attributes.position, N = pos.count;
    for (let j = 0; j < N; j++) {
      const th = (j / N) * Math.PI * 2;
      const rad = 46 + n * 8 + Math.sin(th * (6 + n * 3) + t * (1.4 - n * 0.4)) * (6 - n * 1.6);
      pos.setXYZ(j, Math.cos(th) * rad, Math.sin(th * 3 + t) * 4, Math.sin(th) * rad);
    }
    pos.needsUpdate = true;
    l.rotation.set(0.35 + n * 0.3, t * (0.12 + n * 0.08), 0.15);
    l.material.opacity = a;
  });
}

/* ---------- Research, set in Queen Square, Bristol ---------- */
const STACKS = 12;
function buildResearch(A) {
  const [qx, qz] = A.llToLocal(LL.square);
  const y0 = A.elev(qx, qz);
  const O = V(qx, y0, qz);
  const at = (x, y, z) => V(qx + x, y0 + y, qz + z);
  const SITE = at(21, 0, 21), TOWER = at(42, 0, -42), LIB_Z = -22, LIB_X0 = -70, LIB_STEP = 4.3;
  const R = {};
  const box = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(9, 22, 9)), new THREE.LineBasicMaterial({ color: new THREE.Color(0.8, 2.4, 3.2), transparent: true, opacity: 0 }));
  box.position.set(SITE.x, SITE.y + 11, SITE.z);
  const pad = new THREE.Mesh(new THREE.PlaneGeometry(10, 10), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.15, 0.55, 0.8), transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
  pad.rotation.x = -Math.PI / 2; pad.position.set(SITE.x, SITE.y + 0.3, SITE.z);
  A.add(box); A.add(pad);
  R.site = { box, pad, label: V(SITE.x, SITE.y + 25, SITE.z) };

  const per = 22, n = STACKS * per, geo = new THREE.BoxGeometry(1, 1, 1);
  const hit = new Float32Array(n), stackIdx = new Float32Array(n);
  const libMat = mat(`uniform float uRetrieve; uniform float uFlash[${STACKS}]; varying vec3 vW; varying vec3 vN; varying float vHit; varying float vFlash;
      void main(){ vec3 n = normalize(vN);
        vec3 c = vec3(0.16, 0.18, 0.23) * (0.45 + 0.55 * max(n.y, 0.0)) + vec3(0.2, 0.09, 0.05) * max(dot(n, uSunDir), 0.0);
        c += vHit * uRetrieve * vec3(0.32, 1.15, 1.6); c += vFlash * vec3(0.22, 1.25, 0.6);
        gl_FragColor = vec4(fog(c, vW), 1.0); }`,
  `attribute float aHit; attribute float aStack; uniform float uFlash[${STACKS}]; varying vec3 vW; varying vec3 vN; varying float vHit; varying float vFlash;
      void main(){ mat4 m = modelMatrix * instanceMatrix; vec4 w = m * vec4(position, 1.0); vW = w.xyz; vN = normalize(mat3(m) * normal);
        vHit = aHit; vFlash = uFlash[int(aStack)]; gl_Position = projectionMatrix * viewMatrix * w; }`,
  { uRetrieve: { value: 0 }, uFlash: { value: new Array(STACKS).fill(0) } });
  const stacks = new THREE.InstancedMesh(geo, libMat, n);
  stacks.frustumCulled = false;
  const tops = [], m4 = new THREE.Matrix4();
  let k = 0;
  for (let s = 0; s < STACKS; s++) {
    const x = LIB_X0 + s * LIB_STEP, count = s === 0 ? per : 12 + Math.floor(rnd() * 10);
    const relevant = s === 0 || rnd() < 0.55;
    for (let p = 0; p < per; p++) {
      const on = p < count;
      const q = new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), (rnd() - 0.5) * 0.14);
      stacks.setMatrixAt(k, m4.compose(at(x + (rnd() - 0.5) * 0.3, 0.5 + p * 0.62, LIB_Z + (rnd() - 0.5) * 0.3), q, on ? V(3, 0.24, 4.4) : V(0, 0, 0)));
      hit[k] = on && relevant && rnd() < 0.16 ? 1 : 0; stackIdx[k] = s; k++;
    }
    tops.push(at(x, 0.5 + count * 0.62 + 0.6, LIB_Z));
  }
  geo.setAttribute('aHit', new THREE.InstancedBufferAttribute(hit, 1));
  geo.setAttribute('aStack', new THREE.InstancedBufferAttribute(stackIdx, 1));
  A.add(stacks);
  R.lib = { mat: libMat, tops, label: at(LIB_X0 + 5.5 * LIB_STEP, 16, LIB_Z) };

  const body = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 5.4, 62, 48, 1, true), mat(`uniform float uThink; varying vec3 vW; varying vec3 vN;
      void main(){ vec3 n = normalize(vN); vec3 v = normalize(uCam - vW); float rim = pow(1.0 - max(dot(n, v), 0.0), 3.0);
        vec3 c = vec3(0.02, 0.028, 0.05) + rim * vec3(0.15, 0.35, 0.55);
        float band = smoothstep(0.93, 1.0, fract(vW.y * 0.09 - uTime * 0.35));
        float seams = smoothstep(0.96, 1.0, abs(fract(atan(n.z, n.x) * 3.8197) - 0.5) * 2.0);
        c += (band * 1.6 + seams * 0.25) * vec3(0.45, 1.5, 2.2) * (0.12 + uThink);
        gl_FragColor = vec4(fog(c, vW), 1.0); }`, VERT, { uThink: { value: 0 } }));
  body.position.set(TOWER.x, TOWER.y + 31, TOWER.z);
  const crown = new THREE.Mesh(new THREE.SphereGeometry(2.2, 32, 16), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.5, 1.6, 2.3) }));
  crown.position.set(TOWER.x, TOWER.y + 64, TOWER.z);
  const rings = [];
  for (let i = 0; i < 5; i++) {
    const r = new THREE.Mesh(new THREE.TorusGeometry(7.5 + i * 0.6, 0.09, 8, 96), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.4, 1.3, 1.9), transparent: true, opacity: 0.2 }));
    r.rotation.x = Math.PI / 2; r.position.set(TOWER.x, TOWER.y + 14 + i * 10, TOWER.z); rings.push(r); A.add(r);
  }
  A.add(body); A.add(crown);
  R.tower = { mat: body.material, crown, rings, top: V(TOWER.x, TOWER.y + 64, TOWER.z), base: TOWER.y, label: V(TOWER.x, TOWER.y + 70, TOWER.z) };

  const libMid = at(LIB_X0 + 5.5 * LIB_STEP, 20, LIB_Z);
  const legs = [
    new THREE.CatmullRomCurve3([at(21, 1, 21), at(21, 9, 21), at(21, 19, 21)]),
    new THREE.CatmullRomCurve3([at(21, 19, 21), at(10, 26, 2), at(-15, 26, -10), libMid]),
    new THREE.CatmullRomCurve3([libMid, at(-20, 34, -28), at(15, 52, -44), R.tower.top.clone()]),
  ];
  const trailMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.45, 1.5, 2.2), transparent: true, opacity: 0.85 });
  const trails = legs.map((c) => { const t = new THREE.Mesh(new THREE.TubeGeometry(c, 160, 0.14, 6, false), trailMat); t.geometry.setDrawRange(0, 0); t.frustumCulled = false; A.add(t); return t; });
  const orb = new THREE.Mesh(new THREE.SphereGeometry(1.1, 24, 12), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 2.6, 3.2) }));
  A.add(orb);
  R.req = { legs, trails, orb };

  const supported = [0, 2, 3, 5, 6, 8, 9, 10, 11];
  R.claims = Array.from({ length: 13 }, (_, i) => {
    const ok = i < 9, stack = ok ? supported[i] : -1;
    const to = ok ? tops[stack].clone() : at(LIB_X0 + rnd() * STACKS * LIB_STEP, 8 + rnd() * 10, LIB_Z + 14 + rnd() * 10);
    const from = R.tower.top;
    const ctrl = from.clone().lerp(to, 0.5).add(V(0, 26 + rnd() * 10, (rnd() - 0.5) * 20));
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(0.7, 16, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.6, 1.8, 2.6), transparent: true }));
    mesh.visible = false; A.add(mesh);
    return { ok, stack, curve: new THREE.QuadraticBezierCurve3(from.clone(), ctrl, to), mesh, delay: i * 0.035 };
  });
  R.centre = O;
  R.at = at;
  A.research = R;
}

/* ============================================================
   Chapters: where the camera goes
   ============================================================ */
let map;
const CH = [];
export const STAGES = 7;
function chapters() {
  const B = areas.bristol, r = B.research;
  const rl = (v) => B.localToLL(v.x, v.z);
  return [
    { center: [42, 33], zoom: small ? 1.25 : 1.85, pitch: 0, bearing: 0 },                                    // 0 the globe
    { center: LL.vit, zoom: small ? 15.4 : 15.9, pitch: 62, bearing: -32 },                                    // 1 VIT Bhopal
    { center: [88.3474, 22.5847], zoom: small ? 15.9 : 16.45, pitch: 74, bearing: 230 },                       // 2 Kolkata: the Howrah Bridge from downstream
    { center: LL.clifton, zoom: small ? 16.1 : 16.75, pitch: 74, bearing: 150 },                              // 3 Bristol: Clifton from the gorge
    { center: rl(r.at(21, 0, 21)), zoom: 17.6, pitch: 58, bearing: -40 },                                     // 4 the question
    { center: rl(r.at(-46, 0, -22)), zoom: 17.7, pitch: 70, bearing: 20 },                                    // 5 retrieval
    { center: rl(r.at(10, 0, -20)), zoom: 16.9, pitch: 66, bearing: -30 },                                    // 6 the model
    { center: rl(r.at(-10, 0, -10)), zoom: 16.8, pitch: 40, bearing: -15 },                                   // 7 the audit
    { center: [-2.6, 51.4505], zoom: 15.1, pitch: 72, bearing: -78 },                                         // 8 rest: harbourside
  ];
}
// Which side the chapter card sits on: -1 left (frame the subject to the right), 1 right, 0 none.
let sides = [];
export function setSides(s) { sides = s; }
// Frame the subject beside the text card. MapLibre's globe mis-renders with padding, so shift with offset instead.
const NOPAD = { top: 0, bottom: 0, left: 0, right: 0 };
function offset(i) {
  const W = innerWidth, H = innerHeight, side = sides[i] ?? 0;
  if (W < 760) return [0, side ? -H * 0.21 : 0];
  if (i === 0) return [W * 0.21, 0];
  return [side < 0 ? W * 0.14 : side > 0 ? -W * 0.29 : 0, 0];
}

let current = 0, flying = false, flightEnd = 0;
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
export function flightTime(from, to) {
  if (reduce || !CH.length) return 0;
  const a = CH[Math.min(Math.max(Math.round(from) || 0, 0), 8)], b = CH[Math.min(Math.max(Math.round(to) || 0, 0), 8)];
  return dist(a.center, b.center) > 1 ? 4.2 : 1.6;
}
export function show(i, { instant = false } = {}) {
  if (!Number.isFinite(i)) return;
  i = Math.min(Math.max(Math.round(i), 0), 8);
  if (!map || !CH.length) { current = i; return; }
  const from = current; current = i;
  const cam = { ...CH[i], padding: NOPAD, offset: offset(i) };
  if (instant || reduce) { map.easeTo({ ...cam, duration: 0 }); return; }
  const t = flightTime(from, i);
  flying = true; flightEnd = performance.now() + t * 1000;
  map.flyTo({ ...cam, duration: t * 1000, curve: t > 2 ? 1.5 : 1.2, essential: true });
  // MapLibre's globe can finish a long flight without switching to its close-up projection; a tiny nudge settles it.
  map.once('moveend', () => map.jumpTo({ bearing: map.getBearing() + 1e-4 }));
}
export function resetView() { show(current); }
export function topView(on) {
  if (!map) return;
  const c = CH[current];
  map.easeTo({ center: c.center, offset: offset(current), pitch: on ? 0 : c.pitch, zoom: on ? c.zoom - 0.7 : c.zoom, bearing: on ? 0 : c.bearing, duration: reduce ? 0 : 1200 });
}
export function orbit(dBearing, dPitch) {
  if (!map) return;
  map.jumpTo({ bearing: map.getBearing() + dBearing, pitch: Math.min(Math.max(map.getPitch() + dPitch, 0), 80) });
}
export function zoomBy(d) { map?.easeTo({ zoom: map.getZoom() + d, duration: reduce ? 0 : 400 }); }
export function explore(on) {
  if (!map) return;
  ['dragPan', 'scrollZoom', 'dragRotate', 'touchZoomRotate', 'keyboard', 'doubleClickZoom'].forEach((h) => map[h][on ? 'enable' : 'disable']());
  if (!on) resetView();
}
export function flyToPlace(name) {
  const where = { vit: 1, bhopal: 1, kolkata: 2, howrah: 2, tcs: 2, bristol: 3, clifton: 3, research: 4, globe: 0, earth: 0 }[name];
  return where;
}

/* ============================================================
   Pins with real places and links
   ============================================================ */
const gmaps = (ll) => `https://www.google.com/maps/search/?api=1&query=${ll[1]},${ll[0]}`;
const street = (ll) => `https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${ll[1]},${ll[0]}`;
const PINS = [
  { stage: 1, ll: LL.vit, when: '2018 – 22', title: 'VIT Bhopal University', tz: 'Asia/Kolkata', city: 'Bhopal',
    text: 'Where I studied for my BTech in Electrical and Electronics Engineering.',
    links: [['University website', 'https://vitbhopal.ac.in/'], ['Wikipedia', 'https://en.wikipedia.org/wiki/VIT_Bhopal_University']] },
  { stage: 2, ll: LL.howrah, when: '2022 – 25', title: 'Kolkata', tz: 'Asia/Kolkata', city: 'Kolkata',
    text: 'Three years at Tata Consultancy Services: Java developer, then AI/ML engineer. In view: the Howrah Bridge over the Hooghly, opened in 1943.',
    links: [['TCS', 'https://www.tcs.com/'], ['Howrah Bridge on Wikipedia', 'https://en.wikipedia.org/wiki/Howrah_Bridge']] },
  { stage: 3, ll: LL.clifton, title: 'Clifton Suspension Bridge', tz: 'Europe/London', city: 'Bristol',
    text: 'Brunel’s bridge across the Avon Gorge, opened in 1864, about 75 m above the river.',
    links: [['Official site', 'https://www.cliftonbridge.org.uk/'], ['Wikipedia', 'https://en.wikipedia.org/wiki/Clifton_Suspension_Bridge']] },
  { stage: 3, ll: LL.wills, when: '2025 – now', title: 'University of Bristol', tz: 'Europe/London', city: 'Bristol',
    text: 'MSc Business Analytics, and part-time research assistant on GIS and LLM projects for urban planning.',
    links: [['University website', 'https://www.bristol.ac.uk/']] },
];
const pins = [];
function addPins() {
  PINS.forEach((p) => {
    const el = document.createElement('button');
    el.type = 'button'; el.className = 'pin';
    el.innerHTML = `${p.when ? `<b>${p.when}</b>` : ''}<span></span>`;
    el.querySelector('span').textContent = p.title;
    el.setAttribute('aria-label', `${p.title}: details and links`);
    const box = document.createElement('div');
    box.className = 'pop';
    const time = document.createElement('p'); time.className = 'pop-time';
    const h = document.createElement('h3'); h.textContent = p.title;
    const t = document.createElement('p'); t.textContent = p.text;
    const ul = document.createElement('ul');
    [...p.links, ['Google Maps', gmaps(p.ll)], ['Street View', street(p.ll)]].forEach(([label, href]) => {
      const li = document.createElement('li'); const a = document.createElement('a');
      a.href = href; a.target = '_blank'; a.rel = 'noopener'; a.textContent = label; li.append(a); ul.append(li);
    });
    box.append(time, h, t, ul);
    const popup = new ML.Popup({ offset: 18, maxWidth: '320px', className: 'pop-wrap', focusAfterOpen: false })
      .setDOMContent(box);
    popup.on('open', () => { time.textContent = `${new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: p.tz }).format(new Date())} now in ${p.city}`; });
    const marker = new ML.Marker({ element: el, anchor: 'bottom' }).setLngLat(p.ll).setPopup(popup);
    pins.push({ ...p, el, marker, added: false });
  });
}

/* ============================================================
   The map
   ============================================================ */
const ROADS_MAJOR = ['motorway', 'trunk', 'primary', 'secondary'];
const LIFE = [LL.vit, LL.howrah, LL.clifton];
function greatCircle(a, b, n) {
  const toV = ([lo, la]) => { const l = (lo * Math.PI) / 180, p = (la * Math.PI) / 180; return [Math.cos(p) * Math.cos(l), Math.cos(p) * Math.sin(l), Math.sin(p)]; };
  const A = toV(a), B = toV(b), d = Math.acos(Math.min(1, A[0] * B[0] + A[1] * B[1] + A[2] * B[2]));
  const out = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, s1 = Math.sin((1 - t) * d) / Math.sin(d), s2 = Math.sin(t * d) / Math.sin(d);
    const x = s1 * A[0] + s2 * B[0], y = s1 * A[1] + s2 * B[1], z = s1 * A[2] + s2 * B[2];
    out.push([(Math.atan2(y, x) * 180) / Math.PI, (Math.atan2(z, Math.hypot(x, y)) * 180) / Math.PI]);
  }
  return out;
}
const lifePath = [greatCircle(LIFE[0], LIFE[1], 80), greatCircle(LIFE[1], LIFE[2], 240)];
const line = (coords) => ({ type: 'FeatureCollection', features: coords.length > 1 ? [{ type: 'Feature', geometry: { type: 'LineString', coordinates: coords } }] : [] });

function circle(ll, r) {
  const out = [], dLat = r / 111320, dLon = r / (111320 * Math.cos((ll[1] * Math.PI) / 180));
  for (let i = 0; i <= 48; i++) { const a = (i / 48) * Math.PI * 2; out.push([ll[0] + Math.cos(a) * dLon, ll[1] + Math.sin(a) * dLat]); }
  return [out];
}

function style() {
  return {
    version: 8,
    glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf',
    projection: { type: 'globe' },
    sky: {
      'sky-color': '#0b1631', 'sky-horizon-blend': 0.7, 'horizon-color': '#d9875a', 'horizon-fog-blend': 0.55,
      'fog-color': '#131a2b', 'fog-ground-blend': 0.35,
      'atmosphere-blend': ['interpolate', ['linear'], ['zoom'], 0, 1, 5, 1, 8, 0],
    },
    light: { anchor: 'map', color: '#c9d4ff', intensity: 0.22, position: [1.5, 270, 25] },
    sources: {
      omt: { type: 'vector', url: 'https://tiles.openfreemap.org/planet' },
      sat: { type: 'raster', tiles: ['https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless-2024_3857/default/g/{z}/{y}/{x}.jpg'], tileSize: 256, maxzoom: 15,
        attribution: '<a href="https://s2maps.eu" target="_blank" rel="noopener">Sentinel-2 cloudless by EOX</a> (Copernicus Sentinel data 2024)' },
      dem: { type: 'raster-dem', tiles: [DEM_URL], tileSize: 512, encoding: 'terrarium', maxzoom: DEM_Z, attribution: '<a href="https://mapterhorn.com/attribution">© Mapterhorn</a>' },
      life: { type: 'geojson', data: line([]) },
      spots: { type: 'geojson', data: { type: 'FeatureCollection', features: LIFE.map((c) => ({ type: 'Feature', geometry: { type: 'Point', coordinates: c } })) } },
    },
    terrain: { source: 'dem', exaggeration: 1 },
    layers: [
      { id: 'bg', type: 'background', paint: { 'background-color': '#0d1420' } },
      // Real satellite ground everywhere, dimmed to dusk
      { id: 'sat', type: 'raster', source: 'sat', paint: { 'raster-brightness-max': ['interpolate', ['linear'], ['zoom'], 3, 0.7, 10, 0.45, 15, 0.32], 'raster-saturation': -0.2, 'raster-contrast': 0.08, 'raster-fade-duration': 200 } },
      { id: 'landcover', type: 'fill', source: 'omt', 'source-layer': 'landcover', paint: { 'fill-color': ['match', ['get', 'class'], 'wood', '#0e1b16', 'grass', '#111c18', 'farmland', '#141a15', 'sand', '#29251f', '#111a1b'], 'fill-opacity': ['interpolate', ['linear'], ['zoom'], 6, 0, 9, 0.35] } },
      { id: 'park', type: 'fill', source: 'omt', 'source-layer': 'park', paint: { 'fill-color': '#0f1d17', 'fill-opacity': 0.3 } },
      { id: 'landuse', type: 'fill', source: 'omt', 'source-layer': 'landuse', filter: ['in', ['get', 'class'], ['literal', ['residential', 'suburb', 'neighbourhood', 'commercial', 'retail', 'industrial']]], paint: { 'fill-color': '#121722', 'fill-opacity': ['interpolate', ['linear'], ['zoom'], 8, 0, 11, 0.45] } },
      { id: 'water', type: 'fill', source: 'omt', 'source-layer': 'water', paint: { 'fill-color': ['interpolate', ['linear'], ['zoom'], 3, '#0b2238', 10, '#06121d'] } },
      { id: 'waterway', type: 'line', source: 'omt', 'source-layer': 'waterway', paint: { 'line-color': '#0a1b2b', 'line-width': ['interpolate', ['linear'], ['zoom'], 10, 0.5, 16, 4] } },
      { id: 'roads-minor', type: 'line', source: 'omt', 'source-layer': 'transportation', minzoom: 12, filter: ['in', ['get', 'class'], ['literal', ['minor', 'service', 'tertiary']]], paint: { 'line-color': '#242b38', 'line-width': ['interpolate', ['exponential', 1.6], ['zoom'], 12, 0.4, 18, 10] } },
      { id: 'roads-glow', type: 'line', source: 'omt', 'source-layer': 'transportation', minzoom: 8, filter: ['in', ['get', 'class'], ['literal', ROADS_MAJOR]], paint: { 'line-color': '#ff9a4a', 'line-opacity': ['interpolate', ['linear'], ['zoom'], 8, 0.5, 13, 0.22, 16, 0.12], 'line-blur': ['interpolate', ['linear'], ['zoom'], 8, 2, 16, 14], 'line-width': ['interpolate', ['exponential', 1.6], ['zoom'], 8, 2, 18, 60] } },
      { id: 'roads-major', type: 'line', source: 'omt', 'source-layer': 'transportation', minzoom: 9, filter: ['in', ['get', 'class'], ['literal', ROADS_MAJOR]], paint: { 'line-color': '#2e3340', 'line-width': ['interpolate', ['exponential', 1.6], ['zoom'], 9, 0.6, 18, 22] } },
      { id: 'rail', type: 'line', source: 'omt', 'source-layer': 'transportation', minzoom: 12, filter: ['==', ['get', 'class'], 'rail'], paint: { 'line-color': '#2a3140', 'line-width': 1.2, 'line-dasharray': [3, 2] } },
      { id: 'buildings', type: 'fill-extrusion', source: 'omt', 'source-layer': 'building', minzoom: 13,
        filter: ['!', ['within', { type: 'MultiPolygon', coordinates: Object.values(AREAS).map((a) => circle(a.ll, a.r * 0.97)) }]],
        paint: { 'fill-extrusion-color': ['interpolate', ['linear'], ['get', 'render_height'], 0, '#161c27', 60, '#222a38'], 'fill-extrusion-height': ['get', 'render_height'], 'fill-extrusion-base': ['get', 'render_min_height'], 'fill-extrusion-opacity': ['interpolate', ['linear'], ['zoom'], 13, 0, 14, 0.92] } },
      { id: 'life-glow', type: 'line', source: 'life', layout: { 'line-cap': 'round' }, paint: { 'line-color': '#ffb769', 'line-width': 9, 'line-blur': 7, 'line-opacity': ['interpolate', ['linear'], ['zoom'], 7, 0.55, 10, 0] } },
      { id: 'life', type: 'line', source: 'life', layout: { 'line-cap': 'round' }, paint: { 'line-color': '#ffe7c8', 'line-width': 1.8, 'line-opacity': ['interpolate', ['linear'], ['zoom'], 7, 0.95, 10, 0] } },
      { id: 'spots-glow', type: 'circle', source: 'spots', paint: { 'circle-radius': 16, 'circle-color': '#ffb769', 'circle-blur': 1, 'circle-opacity': ['interpolate', ['linear'], ['zoom'], 6, 0.6, 9, 0] } },
      { id: 'spots', type: 'circle', source: 'spots', paint: { 'circle-radius': 3.5, 'circle-color': '#fff3e2', 'circle-opacity': ['interpolate', ['linear'], ['zoom'], 6, 1, 9, 0] } },
      { id: 'water-names', type: 'symbol', source: 'omt', 'source-layer': 'water_name', minzoom: 12, layout: { 'text-field': ['coalesce', ['get', 'name:en'], ['get', 'name']], 'text-font': ['Noto Sans Italic'], 'text-size': 13, 'symbol-placement': 'line', 'text-letter-spacing': 0.1 }, paint: { 'text-color': '#6f8fb3', 'text-halo-color': '#06121d', 'text-halo-width': 1.2 } },
      { id: 'places', type: 'symbol', source: 'omt', 'source-layer': 'place', minzoom: 2.6, maxzoom: 12, filter: ['in', ['get', 'class'], ['literal', ['city', 'country']]], layout: { 'text-field': ['coalesce', ['get', 'name:en'], ['get', 'name']], 'text-font': ['Noto Sans Regular'], 'text-size': ['match', ['get', 'class'], 'country', 11, 12], 'text-transform': ['match', ['get', 'class'], 'country', 'uppercase', 'none'], 'text-letter-spacing': ['match', ['get', 'class'], 'country', 0.2, 0] }, paint: { 'text-color': ['match', ['get', 'class'], 'country', '#53617a', '#9aa9c1'], 'text-halo-color': '#0b111b', 'text-halo-width': 1.2 } },
    ],
  };
}

/* The three.js layer drawn inside MapLibre's own WebGL context. */
let renderer;
const camera = new THREE.Camera();
const tmpM = new THREE.Matrix4(), inv = new THREE.Matrix4();
const FLIP = new THREE.Matrix4().makeScale(1, -1, 1).multiply(new THREE.Matrix4().makeRotationX(Math.PI / 2));
const layer = {
  id: 'world3d', type: 'custom', renderingMode: '3d',
  onAdd(m, gl) {
    renderer = new THREE.WebGLRenderer({ canvas: m.getCanvas(), context: gl, antialias: true });
    renderer.autoClear = false;
  },
  render(gl, args) {
    if (map.getZoom() < 11.5) return;
    const main = tmpM.fromArray(args.defaultProjectionData.mainMatrix);
    const tr = map.transform, cll = tr.getCameraLngLat(), c = map.getCenter();
    const mpp = (40075016.686 * Math.cos((c.lat * Math.PI) / 180)) / (512 * 2 ** map.getZoom());
    const calt = elevAt(mercX(c.lng), mercY(c.lat)) + tr.cameraToCenterDistance * mpp * Math.cos((map.getPitch() * Math.PI) / 180);
    for (const A of Object.values(areas)) {
      if (!A.ready) continue;
      A.matrix.fromArray(tr.getMatrixForModel(A.ll, A.alt));
      A.mvp.multiplyMatrices(main, A.matrix);
      const [cx, cz] = A.llToLocal([cll.lng, cll.lat]);
      A.cam.set(cx, calt - A.alt, cz);
      if (A.cam.lengthSq() > (A.r * 2.6) ** 2) continue;
      // pixels per metre at depth w, for glow points
      const px = ppm(A);
      A.mats.forEach((m) => { m.uniforms.uCam.value.copy(A.cam); if (m.uniforms.uPx) m.uniforms.uPx.value = px; });
      camera.projectionMatrix.copy(A.mvp);
      camera.projectionMatrixInverse.copy(inv.copy(A.mvp).invert());
      renderer.resetState();
      renderer.render(A.scene, camera);
    }
  },
};
const _a = new THREE.Vector4(), _b = new THREE.Vector4();
function ppm(A) {
  const c = map.getCenter(), [x, z] = A.llToLocal([c.lng, c.lat]);
  const dx0 = x - A.cam.x, dz0 = z - A.cam.z, l = Math.hypot(dx0, dz0) || 1;
  _a.set(x, 0, z, 1).applyMatrix4(A.mvp);
  _b.set(x + dz0 / l, 0, z - dx0 / l, 1).applyMatrix4(A.mvp);
  if (_a.w <= 0 || _b.w <= 0) return 1;
  const dx = (_b.x / _b.w - _a.x / _a.w) * innerWidth / 2, dy = (_b.y / _b.w - _a.y / _a.w) * innerHeight / 2;
  return Math.hypot(dx, dy) * _a.w;
}

// Project a point in an area's local frame to screen pixels (for labels). Returns null when behind the camera.
export function toScreen(areaKey, p) {
  const A = areas[areaKey];
  if (!A?.ready) return null;
  _a.set(p.x, p.y, p.z, 1).applyMatrix4(A.mvp);
  if (_a.w <= 0) return null;
  return [(_a.x / _a.w * 0.5 + 0.5) * innerWidth, (-_a.y / _a.w * 0.5 + 0.5) * innerHeight];
}

/* ============================================================
   Start
   ============================================================ */
export async function start(container, onProgress = () => {}) {
  map = new ML.Map({
    container, style: style(), attributionControl: { compact: true },
    center: [42, 33], zoom: 1.6, maxPitch: 82, interactive: true,
    canvasContextAttributes: { antialias: true }, fadeDuration: 0, renderWorldCopies: false,
  });
  map.on('error', (e) => console.warn('map:', e.error?.message || e.error));
  ['dragPan', 'scrollZoom', 'dragRotate', 'touchZoomRotate', 'keyboard', 'doubleClickZoom', 'boxZoom', 'touchPitch'].forEach((h) => map[h].disable());
  await new Promise((res) => map.once('load', res));
  onProgress(0.35, 'Mapping Kolkata, Bhopal and Bristol');
  map.addLayer(layer, 'life-glow');

  let done = 0;
  const keys = Object.keys(areas);
  await Promise.all(keys.map(async (k) => {
    const A = areas[k];
    const data = await loadArea(A);
    if (k === 'kolkata') A.add(buildWater(A, data.water)), buildHowrah(A);
    if (k === 'bristol') A.add(buildWater(A, data.water)), buildClifton(A), buildResearch(A);
    if (k === 'vit') { A.water = -50; buildVIT(A); }
    A.add(buildBuildings(A, data.buildings));
    buildRoads(A, data.roads);
    if (A.bridgeLamps) A.add(lampReflections(A, A.bridgeLamps.concat(A.lamps.filter((l) => Math.abs(l.y - A.water) < 14)), [1.3, 0.85, 0.5]));
    A.ready = true;
    onProgress(0.35 + (++done / keys.length) * 0.55, `Built ${A.key === 'vit' ? 'VIT Bhopal' : A.key === 'kolkata' ? 'Kolkata' : 'Bristol'}`);
  }));
  CH.push(...chapters());
  addPins();
  map.easeTo({ ...CH[current], padding: NOPAD, offset: offset(current), duration: 0 });
  return map;
}

/* Called every frame by the page with the smoothed chapter position s. */
let lastLife = -1;
export function update(s, time, dt) {
  if (!map || !CH.length) return {};
  U.uTime.value = reduce ? 0 : time;
  const r = s - 3;
  if (flying && performance.now() > flightEnd + 200) flying = false;
  // City grows when first visited
  let anyNear = false;
  Object.values(areas).forEach((A) => {
    if (!A.ready) return;
    const near = A.cam.lengthSq() < (A.r * 2.6) ** 2;
    if (near) A.grow = Math.min(1, A.grow + dt / (reduce ? 0.001 : 2.2));
    A.growMat.uniforms.uGrow.value = ease(A.grow);
    if (!reduce && near) A.tickCars?.(dt);
    if (!reduce && near && map.getZoom() >= 11.5) anyNear = true;
  });
  if (anyNear) map.triggerRepaint();   // water, cars and lights move every frame
  areas.vit.tickVIT?.(time, 0.35 + bell(s, 1, 0.9) * 0.65);

  // My path across the globe
  const p = s < 1 ? 0 : Math.min(s - 1, 2);
  const key = Math.round(p * 200);
  if (key !== lastLife) {
    lastLife = key;
    const a = lifePath[0], b = lifePath[1];
    const coords = p <= 1 ? a.slice(0, Math.max(1, Math.round(p * a.length))) : a.concat(b.slice(0, Math.max(1, Math.round((p - 1) * b.length))));
    map.getSource('life')?.setData(line(coords));
  }

  // Pins: only the chapter's own
  // Pins: the chapter's own, or any nearby while exploring. Markers far from the view are detached
  // (MapLibre cannot place a marker against terrain that is not loaded).
  const stage = Math.round(s), c = map.getCenter();
  pins.forEach((pin) => {
    const on = exploring ? Math.abs(pin.ll[0] - c.lng) < 1 && Math.abs(pin.ll[1] - c.lat) < 1 : stage === pin.stage && Math.abs(s - pin.stage) < 0.3 && !flying;
    if (on && !pin.added) { pin.marker.addTo(map); pin.added = true; }
    if (!on && pin.added) { pin.marker.remove(); pin.added = false; }
    pin.el.classList.toggle('is-on', on);
  });

  // Hero globe turns slowly
  if (stage === 0 && !flying && !reduce && !explorer()) map.setCenter([map.getCenter().lng + dt * 1.6, map.getCenter().lat]);

  /* Research choreography, in Queen Square */
  const R = areas.bristol.research;
  if (R) {
    const siteA = span(r, 0.45, 1) * (1 - span(r, 3.6, 4.6) * 0.7);
    R.site.box.material.opacity = siteA * (0.75 + 0.25 * Math.sin(time * 2));
    R.site.pad.material.opacity = siteA * 0.35;
    const legP = [span(r, 0.55, 1.05), span(r, 1.1, 2.0), span(r, 2.1, 3.0)];
    const { legs, trails, orb } = R.req;
    legP.forEach((pp, n) => trails[n].geometry.setDrawRange(0, Math.min(Math.floor(pp * 160) * 36, trails[n].geometry.index.count)));
    const rl = legP[2] > 0 ? 2 : legP[1] > 0 ? 1 : 0;
    legs[rl].getPointAt(ease(legP[rl]), orb.position);
    const orbA = span(r, 0.5, 0.7) * (1 - span(r, 3.0, 3.25));
    orb.scale.setScalar(Math.max(orbA, 0.001) * (1 + 0.12 * Math.sin(time * 4)));
    trails.forEach((t) => { t.material.opacity = 0.85 * (1 - span(r, 4.2, 5) * 0.75); });
    R.lib.mat.uniforms.uRetrieve.value = span(r, 1.6, 2.0) * (1 - span(r, 4.2, 5) * 0.6);
    const think = span(r, 2.5, 3.0) * (1 - span(r, 3.6, 4.4) * 0.7);
    R.tower.mat.uniforms.uThink.value = think;
    R.tower.rings.forEach((ring, n) => {
      ring.material.opacity = 0.15 + think * 0.85;
      ring.rotation.z = time * (0.1 + n * 0.03) * (n % 2 ? 1 : -1);
      ring.position.y = R.tower.base + 14 + n * 10 + Math.sin(time * 0.8 + n) * think * 1.5;
    });
    R.tower.crown.scale.setScalar(0.6 + think * 0.6 + legP[2] * 0.3);
    const audit = span(r, 3.05, 3.95), flash = new Array(STACKS).fill(0);
    R.claims.forEach((c) => {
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
    R.lib.mat.uniforms.uFlash.value = flash.map((v) => v * (1 - span(r, 4.4, 5) * 0.5));
    return { orb: orb.position, orbA, labels: { site: R.site.label, lib: R.lib.label, model: R.tower.label }, flying };
  }
  return { flying };
}

let exploring = false;
export const explorer = (v) => { if (v !== undefined) exploring = v; return exploring; };
export const getMap = () => map;
export const isFlying = () => flying;
export const centerScreen = () => { if (!map) return null; try { const p = map.project(map.getCenter()); return [p.x, p.y]; } catch { return null; } };
export const project = (ll) => { if (!map) return null; const c = map.getCenter(); if (Math.abs(ll[0] - c.lng) > 60 && map.getZoom() > 4) return null; try { const p = map.project(ll); return [p.x, p.y]; } catch { return null; } };
export const stats = () => Object.fromEntries(Object.entries(areas).map(([k, A]) => [k, { ready: A.ready, junctions: A.junctions, lamps: A.lamps?.length, water: A.water, alt: A.alt }]));

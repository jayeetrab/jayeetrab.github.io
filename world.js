/* The world: a real map at blue hour, drawn by MapLibre. OpenStreetMap data via OpenFreeMap (streets,
   buildings, names), Sentinel-2 cloudless imagery by EOX (the Earth), terrain by Mapterhorn. A three.js
   layer adds the TCS tower, the two bridges, the Wills Memorial tower and the research scene, plus the
   city at night (lit windows, street lights, traffic, signals and water) built from the same map data. */
import * as THREE from 'three';

const ML = window.maplibregl;
const small = innerWidth < 760 || matchMedia('(pointer: coarse)').matches;
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const clamp01 = (x) => Math.min(Math.max(x, 0), 1);
const span = (x, a, b) => clamp01((x - a) / (b - a));
const ease = (x) => x * x * (3 - 2 * x);
const easeIO = (x) => (x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2);
const V = (x, y, z) => new THREE.Vector3(x, y, z);
let seed = 7;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const hash = (a, b, c = 0) => { const s = Math.sin(a * 12.9898 + b * 78.233 + c * 37.719) * 43758.5453; return s - Math.floor(s); };

/* ---------- Real places ---------- */
// TCS Delta Park, Sector V, Salt Lake: the largest block on the campus (OSM way 194274877).
const TCS_FOOT = [[88.4366790,22.5710731],[88.4366173,22.5708824],[88.4365529,22.5707635],[88.4364671,22.5706595],[88.4365609,22.5705852],[88.4367460,22.5704985],[88.4368614,22.5704787],[88.4368748,22.5704985],[88.4369230,22.5706421],[88.4369901,22.5707709],[88.4370786,22.5708972],[88.4369874,22.5709616],[88.4369686,22.5709393],[88.4369016,22.5709641],[88.4369311,22.5710285],[88.4368962,22.5710483],[88.4368614,22.5709963],[88.4368050,22.5710137],[88.4368131,22.5710582],[88.4366790,22.5710731]];
// Wills Memorial Tower, University of Bristol (OSM way 175488941, 65.5 m).
const WILLS_FOOT = [[-2.6047431,51.4560978],[-2.6047398,51.4561040],[-2.6047157,51.4561491],[-2.6047279,51.4561516],[-2.6047042,51.4561959],[-2.6046267,51.4561798],[-2.6046292,51.4561751],[-2.6045441,51.4561575],[-2.6045416,51.4561621],[-2.6044640,51.4561460],[-2.6044877,51.4561018],[-2.6045032,51.4561050],[-2.6045306,51.4560537],[-2.6045151,51.4560505],[-2.6045407,51.4560026],[-2.6045795,51.4560107],[-2.6046183,51.4560187],[-2.6046164,51.4560223],[-2.6046276,51.4560302],[-2.6046561,51.4560361],[-2.6046847,51.4560420],[-2.6047015,51.4560399],[-2.6047033,51.4560364],[-2.6047809,51.4560525],[-2.6047553,51.4561003],[-2.6047431,51.4560978]];
const WMB_FOOT = [[-2.6041437,51.4566399],[-2.6041756,51.456581],[-2.6041498,51.4565756],[-2.6041556,51.4565649],[-2.6041814,51.4565703],[-2.604198,51.4565395],[-2.6041722,51.4565341],[-2.604178,51.4565234],[-2.6042038,51.4565288],[-2.6042215,51.4564961],[-2.6041958,51.4564907],[-2.6042016,51.45648],[-2.6042273,51.4564854],[-2.6042445,51.4564536],[-2.6042187,51.4564482],[-2.6042245,51.4564375],[-2.6042503,51.4564429],[-2.6042669,51.4564122],[-2.6042411,51.4564068],[-2.6042469,51.4563961],[-2.6042727,51.4564015],[-2.6042904,51.4563687],[-2.6042647,51.4563633],[-2.6042705,51.4563526],[-2.6042962,51.456358],[-2.6043187,51.4563164],[-2.6042561,51.4563032],[-2.6042331,51.4563237],[-2.6042437,51.4563315],[-2.6042349,51.4563361],[-2.6042244,51.4563284],[-2.6041884,51.4563395],[-2.6041921,51.4563496],[-2.6041809,51.4563512],[-2.6041772,51.4563412],[-2.6041339,51.4563401],[-2.604129,51.4563492],[-2.6041181,51.4563469],[-2.604123,51.4563378],[-2.6040874,51.4563224],[-2.6040748,51.4563289],[-2.6040674,51.4563234],[-2.6040802,51.4563168],[-2.6040623,51.4562944],[-2.6040465,51.4562966],[-2.604044,51.4562896],[-2.6040599,51.4562873],[-2.6040615,51.4562624],[-2.6039859,51.4562465],[-2.6038883,51.4564269],[-2.6037934,51.4564069],[-2.6037789,51.4564149],[-2.6037407,51.4564069],[-2.6037369,51.4563951],[-2.603689,51.456385],[-2.6037029,51.4563593],[-2.6032203,51.456258],[-2.6032302,51.4562397],[-2.6031732,51.4562277],[-2.6031862,51.4562037],[-2.6031764,51.4562017],[-2.6031653,51.4561877],[-2.6031738,51.4561719],[-2.6031963,51.4561649],[-2.6032061,51.456167],[-2.6032212,51.4561391],[-2.6032781,51.456151],[-2.6032873,51.4561341],[-2.6035603,51.4561915],[-2.6035851,51.4561455],[-2.6037211,51.4561741],[-2.6037325,51.456153],[-2.6037554,51.4561459],[-2.6037907,51.4561533],[-2.6037959,51.4561599],[-2.6038007,51.4561584],[-2.603811,51.4561393],[-2.6038007,51.4561371],[-2.6038035,51.4561319],[-2.6038139,51.4561341],[-2.6038296,51.456105],[-2.6038193,51.4561028],[-2.6038221,51.4560976],[-2.6038324,51.4560998],[-2.6038485,51.45607],[-2.6038382,51.4560679],[-2.603841,51.4560627],[-2.6038513,51.4560648],[-2.603865,51.4560395],[-2.6038547,51.4560373],[-2.6038575,51.4560321],[-2.6038678,51.4560343],[-2.6038815,51.456009],[-2.6038712,51.4560069],[-2.603874,51.4560017],[-2.6038843,51.4560038],[-2.6038999,51.4559751],[-2.6038896,51.4559729],[-2.6038924,51.4559677],[-2.6039027,51.4559699],[-2.6039169,51.4559437],[-2.6039066,51.4559415],[-2.6039094,51.4559363],[-2.6039197,51.4559385],[-2.6039288,51.4559215],[-2.6039203,51.4559197],[-2.6039081,51.4559038],[-2.6039175,51.4558872],[-2.603921,51.4558861],[-2.603943,51.4558796],[-2.6039697,51.4558854],[-2.6039819,51.4559013],[-2.603979,51.4559064],[-2.6039892,51.4559085],[-2.6040102,51.455897],[-2.604008,51.4558917],[-2.6040173,51.4558902],[-2.6040195,51.4558956],[-2.604049,51.4559018],[-2.6040559,51.4558985],[-2.6040617,51.4559033],[-2.6040551,51.4559064],[-2.6040606,51.4559235],[-2.6040729,51.4559261],[-2.6040753,51.4559218],[-2.6041008,51.4559142],[-2.6041274,51.45592],[-2.6041396,51.4559359],[-2.6041302,51.4559526],[-2.6041047,51.4559602],[-2.6040977,51.4559586],[-2.6040893,51.4559741],[-2.6040999,51.4559763],[-2.6040971,51.4559815],[-2.6040865,51.4559793],[-2.6040724,51.4560055],[-2.6040829,51.4560077],[-2.6040801,51.4560129],[-2.6040695,51.4560107],[-2.604054,51.4560394],[-2.6040645,51.4560417],[-2.6040617,51.4560469],[-2.6040512,51.4560447],[-2.6040375,51.4560699],[-2.604048,51.4560721],[-2.6040452,51.4560774],[-2.6040347,51.4560751],[-2.6040212,51.4561001],[-2.6040708,51.4561104],[-2.6040746,51.4561033],[-2.6040887,51.4561062],[-2.6040849,51.4561133],[-2.604133,51.4561233],[-2.6041368,51.4561162],[-2.6041506,51.456119],[-2.6041468,51.4561262],[-2.6041855,51.4561342],[-2.6041936,51.4561297],[-2.6042019,51.4561314],[-2.6042208,51.456121],[-2.6042226,51.45612],[-2.6042191,51.4561149],[-2.6042264,51.456113],[-2.6042307,51.4561191],[-2.6042596,51.4561251],[-2.6042686,51.4561219],[-2.6042726,51.4561261],[-2.6042653,51.4561287],[-2.6042658,51.4561303],[-2.6042709,51.4561458],[-2.6042801,51.4561477],[-2.6042823,51.4561543],[-2.6043201,51.4561621],[-2.6043239,51.4561549],[-2.6043381,51.4561579],[-2.6043343,51.4561651],[-2.6043823,51.456175],[-2.6043862,51.4561678],[-2.6043999,51.4561707],[-2.6043961,51.4561779],[-2.604437,51.4561864],[-2.6044469,51.4561679],[-2.6044512,51.4561598],[-2.6044684,51.4561576],[-2.6044721,51.4561506],[-2.6044626,51.4561486],[-2.604464,51.456146],[-2.6044877,51.4561018],[-2.6045032,51.456105],[-2.6045306,51.4560537],[-2.6045151,51.4560505],[-2.6045407,51.4560026],[-2.6045795,51.4560107],[-2.6046183,51.4560187],[-2.6046164,51.4560223],[-2.6046276,51.4560302],[-2.6046561,51.4560361],[-2.6046847,51.456042],[-2.6047015,51.4560399],[-2.6047033,51.4560364],[-2.6047809,51.4560525],[-2.6047553,51.4561003],[-2.6047431,51.4560978],[-2.6047398,51.456104],[-2.604784,51.4561131],[-2.6047856,51.4561102],[-2.6047973,51.4561126],[-2.6047957,51.4561156],[-2.6048338,51.4561235],[-2.6048529,51.4561129],[-2.6048967,51.456122],[-2.6049018,51.4561376],[-2.6049457,51.4561467],[-2.6048662,51.4562955],[-2.6048296,51.456364],[-2.6047717,51.4564723],[-2.6046913,51.4564556],[-2.604575,51.4566732],[-2.6046443,51.4566876],[-2.6046474,51.4566816],[-2.6046585,51.4566839],[-2.6046309,51.4567356],[-2.604628,51.456735],[-2.6045862,51.4568133],[-2.6045893,51.4568139],[-2.6045821,51.4568274],[-2.6044102,51.456791],[-2.6043001,51.4567679],[-2.6042953,51.4567768],[-2.6041419,51.4567446],[-2.6041455,51.456738],[-2.6040963,51.4567276],[-2.6041437,51.4566399]];
const open = (ring) => (ring.length > 1 && ring[0][0] === ring.at(-1)[0] && ring[0][1] === ring.at(-1)[1] ? ring.slice(0, -1) : ring);
const avg = (pts) => [pts.reduce((s, p) => s + p[0], 0) / pts.length, pts.reduce((s, p) => s + p[1], 0) / pts.length];
export const LL = {
  tcs: avg(open(TCS_FOOT)),
  campus: [88.4369362, 22.5713425],         // TCS Delta Park campus (OSM way 514533779)
  howrah: [88.346975, 22.58505],            // centre of the Howrah Bridge deck
  clifton: [-2.627805, 51.454965],          // centre of the Clifton Suspension Bridge span
  wills: avg(open(WILLS_FOOT)),
  square: [-2.59468, 51.45052],             // Queen Square, Bristol
};
// OpenFreeMap building ids (OSM way id × 10 + 2) that this layer models itself.
const CUSTOM_IDS = [1942748772, 1754889412, 1754889422];
const AREAS = {
  tcs: { ll: LL.tcs, r: small ? 1000 : 1400, lamp: '#ffb25c', lamp2: '#fff1d6' },
  howrah: { ll: LL.howrah, r: 800, lamp: '#ffb25c', lamp2: '#ffd9a0' },
  bristol: { ll: [-2.6105, 51.4532], r: small ? 1900 : 2400, lamp: '#ffc477', lamp2: '#f4f1ea' },
};
const TCS_BEARING = -30;
const LOBBY = 5.6, FLOOR = 4.2, FLOORS = 9;   // a lobby, one floor per project (8), and a plant floor

// Simple Icons "tcs" mark (CC0 path data); the logo itself belongs to Tata Consultancy Services.
const TCS_PATH = 'M24 16.262c0-1.305-.522-2.174-1.827-3.088l-1.785-1.24c-.033-.022-.06-.045-.092-.068-.629-.473-.91-.912-.91-1.43 0-.696.567-1.13 1.371-1.13 1.022 0 1.503.477 2.111.477.479 0 .805-.326.805-.804 0-.348-.174-.631-.631-.848-.718-.348-1.503-.48-2.35-.48-.892 0-1.676.262-2.241.697a.984.984 0 0 0 0-.001 3.64 3.64 0 0 0-.326.283l-.008.01c-.65.695-1.19 1.714-1.623 3.145l-.501 1.652c-.893 2.912-2.306 4.304-4.504 4.304-2.415 0-3.938-1.675-3.938-4.153v.026-.025c0-2.468 1.509-4.159 3.69-4.174l.03-.002a4.857 4.857 0 0 1 2.089.457c.282.13.522.174.74.174.1 0 .192-.017.279-.041.362-.103.592-.408.592-.83 0-.326-.196-.653-.653-.87-.827-.414-1.894-.653-3.046-.653-.86 0-1.653.152-2.359.436-2.117.851-3.452 2.886-3.452 5.545l.002-.024-.001.024c0 .931.169 1.783.479 2.536-.452.985-1.143 1.509-2.046 1.509-1.087 0-1.804-.63-1.806-2.06V9.477h2.546c.588 0 .979-.348.979-.848s-.39-.848-.98-.848H2.09V5.563c0-.653-.435-1.088-1.044-1.088C.435 4.475 0 4.911 0 5.563v10.285c0 2.393 1.37 3.655 3.7 3.655.486.001.97-.08 1.43-.24h.005a3.49 3.49 0 0 0 1.81-1.514c1.034 1.117 2.565 1.775 4.48 1.775.999 0 1.868-.195 2.65-.607h.003c1.588-.827 2.72-2.502 3.503-5.068l.457-1.5a2.984 2.984 0 0 1-.162-.234c.308.492.785.953 1.468 1.43l1.631 1.13c.244.17.463.34.668.51.289.322.378.67.378 1.078 0 .935-.74 1.566-1.807 1.566-1.022 0-1.893-.522-2.371-.522s-.806.325-.806.804c0 .348.174.63.632.848.631.304 1.653.566 2.567.566 1.153 0 2.111-.348 2.785-.957a1.59 1.59 0 0 0 .156-.161A3.104 3.104 0 0 0 24 16.262z';
export const TCS_SVG = `<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="${TCS_PATH}"/></svg>`;
const PLACE_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 2a7 7 0 0 0-7 7c0 5.25 7 13 7 13s7-7.75 7-13a7 7 0 0 0-7-7zm0 9.5A2.5 2.5 0 1 1 12 6.5a2.5 2.5 0 0 1 0 5z"/></svg>';

/* ---------- Mercator helpers ---------- */
const mercX = (lon) => (lon + 180) / 360;
const mercY = (lat) => (1 - Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360)) / Math.PI) / 2;
const lonOf = (mx) => mx * 360 - 180;
const latOf = (my) => (Math.atan(Math.sinh(Math.PI * (1 - 2 * my))) * 180) / Math.PI;

/* ---------- Terrain: decode the same terrarium tiles MapLibre drapes, so models sit on the ground ---------- */
const DEM_URL = 'https://tiles.mapterhorn.com/{z}/{x}/{y}.webp';
const DEM_Z = 12;
const demTiles = new Map(), demReady = new Map();
function demTile(x, y) {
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
const groundLL = ([lon, lat]) => elevAt(mercX(lon), mercY(lat));

/* ---------- One local frame per area: x east, y up, z south, in metres ---------- */
class Area {
  constructor(key, cfg) {
    Object.assign(this, cfg);
    this.key = key;
    this.mx = mercX(cfg.ll[0]); this.my = mercY(cfg.ll[1]);
    this.s = ML.MercatorCoordinate.fromLngLat(cfg.ll, 0).meterInMercatorCoordinateUnits();
    this.alt = 0;
    this.scene = new THREE.Scene();
    // Blue hour: cool sky light, a low moon, and the warm glow of the city from below.
    const moon = new THREE.DirectionalLight(0xc9d6ff, 0.9); moon.position.set(-0.3, 0.8, -0.5);
    const city = new THREE.DirectionalLight(0xffb07a, 0.45); city.position.set(0.4, 0.25, 0.6);
    this.scene.add(new THREE.HemisphereLight(0x8196c4, 0x24222c, 1.25), moon, city);
    this.matrix = new THREE.Matrix4();
    this.mvp = new THREE.Matrix4();
    this.cam = V(0, 0, 0);
    this.u = { uCam: { value: this.cam }, uScale: { value: 1200 }, uTime: { value: 0 }, uFogColor: { value: new THREE.Color('#1b2436') }, uFog: { value: new THREE.Vector2(900, 4200) } };
    this.ready = false;
  }
  toLocal(mx, my) { return [(mx - this.mx) / this.s, (my - this.my) / this.s]; }
  llToLocal([lon, lat]) { return this.toLocal(mercX(lon), mercY(lat)); }
  localToLL(x, z) { return [lonOf(this.mx + x * this.s), latOf(this.my + z * this.s)]; }
  elev(x, z) { return elevAt(this.mx + x * this.s, this.my + z * this.s) - this.alt; }
  add(o) { this.scene.add(o); return o; }
}
const areas = Object.fromEntries(Object.entries(AREAS).map(([k, v]) => [k, new Area(k, v)]));

async function loadArea(A) {
  const r = A.r * A.s, dn = 2 ** DEM_Z, jobs = [];
  for (let tx = Math.floor((A.mx - r) * dn); tx <= Math.floor((A.mx + r) * dn); tx++)
    for (let ty = Math.floor((A.my - r) * dn); ty <= Math.floor((A.my + r) * dn); ty++)
      jobs.push(demTile(tx, ty).then((t) => t && demReady.set(`${tx}/${ty}`, t)));
  await Promise.all(jobs);
  A.alt = elevAt(A.mx, A.my);
}

/* ---------- Geometry helpers ---------- */
function signedArea(r) { let a = 0; for (let i = 0; i < r.length; i++) { const p = r[i], q = r[(i + 1) % r.length]; a += p[0] * q[1] - q[0] * p[1]; } return a / 2; }
const centroid = (r) => avg(r);
// Walls around a footprint, with uv = (distance along the perimeter, height) in metres for the facade shaders.
function walls(ring, y0, y1, keep = () => true) {
  const n = ring.length, sg = signedArea(ring) > 0 ? 1 : -1, pos = [], nor = [], uv = [], idx = [];
  let u = 0;
  for (let i = 0; i < n; i++) {
    const [ax, az] = ring[i], [bx, bz] = ring[(i + 1) % n], dx = bx - ax, dz = bz - az, L = Math.hypot(dx, dz);
    if (L < 0.01) continue;
    if (!keep(i)) { u += L; continue; }
    const nx = (sg * dz) / L, nz = (-sg * dx) / L, k = pos.length / 3;
    pos.push(ax, y0, az, bx, y0, bz, bx, y1, bz, ax, y1, az);
    for (let j = 0; j < 4; j++) nor.push(nx, 0, nz);
    uv.push(u, y0, u + L, y0, u + L, y1, u, y1);
    idx.push(k, k + 1, k + 2, k, k + 2, k + 3);
    u += L;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}
function cap(ring, y) {
  const g = new THREE.ShapeGeometry(new THREE.Shape(ring.map(([x, z]) => new THREE.Vector2(x, -z))));
  g.rotateX(-Math.PI / 2); g.translate(0, y, 0);
  return g;
}
const regular = (n, r, rot = 0) => Array.from({ length: n }, (_, i) => [Math.cos(rot + (i / n) * Math.PI * 2) * r, Math.sin(rot + (i / n) * Math.PI * 2) * r]);
const rect = (w, d) => [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]];
const lambert = (color, extra = {}) => new THREE.MeshLambertMaterial({ color, ...extra });
const mesh = (g, m, parent) => { const o = new THREE.Mesh(g, m); o.frustumCulled = false; parent?.add(o); return o; };
function beams(list, material) {
  const m3 = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), material, list.length);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), dir = V(0, 0, 0), mid = V(0, 0, 0);
  list.forEach(([a, b, t, t2], i) => {
    dir.subVectors(b, a); const len = dir.length();
    q.setFromUnitVectors(V(0, 0, 1), dir.normalize());
    mid.addVectors(a, b).multiplyScalar(0.5);
    m3.setMatrixAt(i, m.compose(mid, q, V(t, t2 ?? t, len)));
  });
  m3.frustumCulled = false;
  return m3;
}
// A soft dark ellipse on the ground under an object: the map cannot cast real shadows from this layer.
let shadowTex;
function contactShadow(w, d, opacity = 0.32) {
  if (!shadowTex) {
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const g = c.getContext('2d'), gr = g.createRadialGradient(64, 64, 4, 64, 64, 64);
    gr.addColorStop(0, 'rgba(0,0,0,1)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
    shadowTex = new THREE.CanvasTexture(c);
  }
  return new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: 0x000000, alphaMap: shadowTex, transparent: true, opacity, depthWrite: false }));
}
function glowDecal(w, d, color, opacity) {
  contactShadow(1, 1);     // builds the shared radial texture
  return new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color, alphaMap: shadowTex, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending }));
}
function along(group, A, a, b) {
  const [ax, az] = A.llToLocal(a), [bx, bz] = A.llToLocal(b);
  group.rotation.y = Math.atan2(-(bz - az), bx - ax);
  return Math.hypot(bx - ax, bz - az);
}

/* ---------- Shaders ---------- */
const FOG = 'col = mix(col, uFogColor, smoothstep(uFog.x, uFog.y, length(uCam - vW)));';
const WORLD_VS = `varying vec2 vUv; varying vec3 vW; varying vec3 vN;
  void main() { vUv = uv; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * w; }`;
const H21 = 'float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }';

// Points of light (windows, lamps, cars, signals). Sized in metres, so they shrink with distance like real
// lights; nudged towards the camera so the terrain's level of detail never swallows them.
function lightsMaterial(A, { shape = 0, bias = 3, minPx = 1.3, maxPx = 18, far = 5200 } = {}) {
  return new THREE.ShaderMaterial({
    uniforms: { ...A.u, uBias: { value: bias }, uFar: { value: far }, uShape: { value: shape }, uGain: { value: 1 } },
    vertexShader: `attribute float aSize; attribute vec3 aColor;
      uniform vec3 uCam; uniform float uScale, uBias, uFar; varying vec3 vColor; varying float vA;
      void main() {
        vec3 w = (modelMatrix * vec4(position, 1.0)).xyz;
        vec3 toC = uCam - w; float d = max(length(toC), 1.0);
        w += toC / d * min(uBias + d * 0.004, d * 0.5);
        gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
        float px = aSize * uScale / d;
        gl_PointSize = clamp(px, ${minPx.toFixed(2)}, ${maxPx.toFixed(2)});
        vA = clamp(px / ${minPx.toFixed(2)}, 0.15, 1.0) * (1.0 - smoothstep(uFar * 0.5, uFar, d));
        vColor = aColor;
      }`,
    fragmentShader: `uniform float uShape, uGain; varying vec3 vColor; varying float vA;
      void main() {
        vec2 c = gl_PointCoord * 2.0 - 1.0;
        float a = uShape > 0.5 ? 1.0 - smoothstep(0.45, 1.0, max(abs(c.x), abs(c.y) * 0.8)) : exp(-dot(c, c) * 3.0);
        if (a < 0.02) discard;
        gl_FragColor = vec4(vColor * a * vA * uGain, 1.0);
      }`,
    blending: THREE.AdditiveBlending, depthWrite: false, depthTest: true, transparent: true,
  });
}
function points(pos, col, size, material) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aColor', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('aSize', new THREE.Float32BufferAttribute(size, 1));
  const p = new THREE.Points(g, material); p.frustumCulled = false;
  return p;
}

// Night water: waves, rain rings, the dusk sky and the city's lights reflected, fading into the haze.
function waterMaterial(A) {
  return new THREE.ShaderMaterial({
    uniforms: { ...A.u, uSkyTop: { value: new THREE.Color('#13254a') }, uSkyLow: { value: new THREE.Color('#d08a5e') }, uDeep: { value: new THREE.Color('#02070d') } },
    vertexShader: `uniform vec3 uCam; varying vec3 vW;
      void main() { vec3 w = (modelMatrix * vec4(position, 1.0)).xyz; vW = w; vec3 toC = uCam - w; float d = max(length(toC), 1.0);
        gl_Position = projectionMatrix * viewMatrix * vec4(w + toC / d * min(1.5 + d * 0.003, d * 0.5), 1.0); }`,
    fragmentShader: `uniform vec3 uCam, uSkyTop, uSkyLow, uDeep, uFogColor; uniform vec2 uFog; uniform float uTime; varying vec3 vW;
      ${H21}
      float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }
      float wave(vec2 p) { float t = uTime;
        return vn(p * 0.08 + vec2(t * 0.05, t * 0.02)) * 0.9 + vn(p * 0.21 - vec2(t * 0.08, -t * 0.05)) * 0.45 + vn(p * 0.57 + vec2(t * 0.15, t * 0.1)) * 0.2; }
      vec2 drops(vec2 p) {
        vec2 g = vec2(0.0);
        for (int k = 0; k < 2; k++) {
          float s = k == 0 ? 7.0 : 4.4; vec2 q = p / s + float(k) * 17.3, id = floor(q), f = fract(q) - 0.5;
          float r = h21(id + float(k) * 3.1); f -= (vec2(h21(id + 1.7), h21(id + 9.2)) - 0.5) * 0.5;
          float ph = fract(uTime * 0.42 + r), d = length(f) * s, rad = ph * 2.4;
          g += normalize(f + 1e-4) * sin((d - rad) * 7.0) * exp(-abs(d - rad) * 2.5) * (1.0 - ph) * step(0.4, r) * 0.4;
        }
        return g;
      }
      void main() {
        vec2 p = vW.xz; float e = 0.6, dist = length(uCam - vW), h0 = wave(p);
        vec2 g = vec2(wave(p + vec2(e, 0.0)) - h0, wave(p + vec2(0.0, e)) - h0) / e;
        g *= mix(1.0, 0.3, smoothstep(150.0, 1600.0, dist));
        g += drops(p) * (1.0 - smoothstep(60.0, 420.0, dist));
        vec3 N = normalize(vec3(-g.x * 0.9, 1.0, -g.y * 0.9)), Vv = normalize(uCam - vW);
        float fres = 0.02 + 0.98 * pow(1.0 - max(dot(N, Vv), 0.0), 5.0);
        vec3 R = reflect(-Vv, N);
        vec3 sky = mix(uSkyLow, uSkyTop, smoothstep(-0.02, 0.4, R.y));
        vec3 col = mix(uDeep, sky, fres);
        float streak = smoothstep(0.7, 1.0, vn(vec2(p.x * 0.06, p.y * 0.5) + uTime * 0.12)) * smoothstep(0.5, 0.95, vn(p * 0.018 + 3.0));
        col += vec3(1.0, 0.7, 0.4) * streak * (0.25 + 0.5 * fres);
        col += vec3(0.85, 0.9, 1.0) * pow(max(dot(R, normalize(vec3(-0.35, 0.22, -0.9))), 0.0), 260.0) * 1.6;
        ${FOG}
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
}

// The TCS tower's curtain wall: one shader draws mullions, floor slabs and the lit offices behind the glass.
function facadeMaterial(A) {
  return new THREE.ShaderMaterial({
    uniforms: { ...A.u, uActive: { value: -1 }, uDim: { value: 0 }, uLobby: { value: LOBBY }, uFloor: { value: FLOOR } },
    vertexShader: WORLD_VS,
    fragmentShader: `uniform vec3 uCam, uFogColor; uniform vec2 uFog; uniform float uTime, uActive, uDim, uLobby, uFloor;
      varying vec2 vUv; varying vec3 vW; varying vec3 vN;
      ${H21}
      void main() {
        float y = vUv.y, u = vUv.x;
        float f = y < uLobby ? 0.0 : 1.0 + floor((y - uLobby) / uFloor);
        float fy = y < uLobby ? y / uLobby : fract((y - uLobby) / uFloor);
        float pane = floor(u / 1.6), pu = fract(u / 1.6);
        float frame = clamp(1.0 - smoothstep(0.03, 0.07, pu) + smoothstep(0.93, 0.97, pu) + 1.0 - smoothstep(0.15, 0.19, fy), 0.0, 1.0);
        vec3 Vv = normalize(uCam - vW), N = normalize(vN);
        float fres = pow(1.0 - abs(dot(Vv, N)), 2.5);
        float h = h21(vec2(pane, f)), on = step(0.3, h);
        vec3 lamp = mix(vec3(1.0, 0.8, 0.52), vec3(0.84, 0.92, 1.0), step(0.6, h));
        float act = 1.0 - step(0.5, abs(f - uActive));
        float lvl = mix(0.6, 0.22, uDim) * on + act * (1.1 + 0.2 * on);
        vec3 room = lamp * lvl * (0.7 + 0.4 * smoothstep(0.2, 0.95, fy));
        vec3 sky = mix(vec3(0.05, 0.08, 0.16), vec3(0.6, 0.38, 0.28), fres);
        vec3 col = mix(room + sky * (0.25 + 0.6 * fres), vec3(0.08, 0.09, 0.12) + vec3(0.03, 0.05, 0.08) * fres, frame);
        col += vec3(0.35, 0.8, 1.0) * act * (1.0 - smoothstep(0.0, 0.2, fy)) * (0.8 + 0.2 * sin(uTime * 2.4));
        if (f < 0.5) col += vec3(1.0, 0.86, 0.62) * 0.22 * (1.0 - frame);
        if (f > 8.5) col *= 0.45;
        ${FOG}
        gl_FragColor = vec4(col, 1.0);
      }`,
    side: THREE.DoubleSide,
  });
}

// Floodlit sandstone with coursing and pointed lancet windows (the Wills Memorial tower).
function stoneMaterial(A, win = [-1, -1, 1, 0], glow = 0.12) {
  return new THREE.ShaderMaterial({
    uniforms: { ...A.u, uWin: { value: new THREE.Vector4(...win) }, uGlow: { value: glow } },
    vertexShader: WORLD_VS,
    fragmentShader: `uniform vec3 uCam, uFogColor; uniform vec2 uFog; uniform vec4 uWin; uniform float uGlow;
      varying vec2 vUv; varying vec3 vW; varying vec3 vN;
      void main() {
        vec3 N = normalize(vN);
        float key = max(dot(N, normalize(vec3(0.45, 0.35, 0.82))), 0.0) * 0.8 + max(dot(N, normalize(vec3(-0.6, 0.3, 0.4))), 0.0) * 0.35;
        float up = 1.0 - smoothstep(0.0, 70.0, vUv.y) * 0.4;
        float course = 1.0 - 0.13 * (1.0 - smoothstep(0.0, 0.05, fract(vUv.y / 0.62)));
        vec3 col = vec3(0.86, 0.71, 0.5) * (0.16 + 0.95 * key * up + 0.15 * max(N.y, 0.0)) * course;
        if (uWin.y > uWin.x && vUv.y > uWin.x) {
          float pu = abs(fract(vUv.x / uWin.z) - 0.5) * uWin.z, hw = uWin.w * 0.5;
          if (pu < hw && vUv.y < uWin.y - (pu / hw) * uWin.w * 0.8) col = mix(vec3(0.05, 0.04, 0.035), vec3(1.0, 0.7, 0.38), uGlow);
        }
        ${FOG}
        gl_FragColor = vec4(col, 1.0);
      }`,
    side: THREE.DoubleSide,
  });
}

/* ---------- Traffic: two lights per car moving along real roads, driving on the left ---------- */
function makePath(pts) {
  const cum = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][2] - pts[i - 1][2]));
  return { pts, cum, L: cum.at(-1) };
}
function sample(path, s, out) {
  const { pts, cum } = path;
  let lo = 0, hi = cum.length - 1;
  while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (cum[mid] <= s) lo = mid; else hi = mid; }
  const a = pts[lo], b = pts[hi], seg = cum[hi] - cum[lo] || 1, t = (s - cum[lo]) / seg;
  out[0] = a[0] + (b[0] - a[0]) * t; out[1] = a[1] + (b[1] - a[1]) * t; out[2] = a[2] + (b[2] - a[2]) * t;
  out[3] = (b[0] - a[0]) / seg; out[4] = (b[2] - a[2]) / seg;
}
class Cars {
  constructor(A, list) {
    this.list = list;
    const n = list.length * 2, size = new Float32Array(n);
    for (let i = 0; i < list.length; i++) { size[2 * i] = 1.6; size[2 * i + 1] = 1.15; }
    this.pos = new Float32Array(n * 3); this.col = new Float32Array(n * 3);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aColor', new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
    this.points = new THREE.Points(g, lightsMaterial(A, { bias: 3, maxPx: 14 }));
    this.points.frustumCulled = false;
    this.tmp = [0, 0, 0, 0, 0];
  }
  tick(t) {
    const P = this.pos, C = this.col, o = this.tmp;
    for (let i = 0; i < this.list.length; i++) {
      const c = this.list[i], L = c.path.L;
      let s = (c.s0 + c.v * t) % L;
      if (c.dir < 0) s = L - s;
      sample(c.path, s, o);
      const fade = Math.min(1, Math.min(s, L - s) / 14), fx = o[3] * c.dir, fz = o[4] * c.dir;
      const x = o[0] + fz * c.lane, z = o[2] - fx * c.lane, j = i * 6;
      P[j] = x + fx * 2; P[j + 1] = o[1]; P[j + 2] = z + fz * 2;
      P[j + 3] = x - fx * 2; P[j + 4] = o[1]; P[j + 5] = z - fz * 2;
      C[j] = fade; C[j + 1] = 0.93 * fade; C[j + 2] = 0.8 * fade;
      C[j + 3] = fade; C[j + 4] = 0.14 * fade; C[j + 5] = 0.08 * fade;
    }
    this.points.geometry.attributes.position.needsUpdate = true;
    this.points.geometry.attributes.aColor.needsUpdate = true;
  }
}

/* ---------- The city at night, from the map's own buildings, roads and water ---------- */
const ROAD_W = { motorway: 12, trunk: 11, primary: 10, secondary: 8, tertiary: 7, minor: 5.5 };
const CAR_GAP = { motorway: 36, trunk: 40, primary: 52, secondary: 72, tertiary: 105 };
const SIG_CLS = new Set(['trunk', 'primary', 'secondary', 'tertiary']);
const TZ = 2 ** 14;
// Buildings are cut at vector-tile edges; those cuts are not real walls, so they get no windows.
function clipEdge(a, b) {
  const ax = mercX(a[0]) * TZ, bx = mercX(b[0]) * TZ, ay = mercY(a[1]) * TZ, by = mercY(b[1]) * TZ;
  const nearInt = (v) => Math.abs(v - Math.round(v)) < 0.03;
  return (Math.abs(ax - bx) < 1e-6 && nearInt(ax)) || (Math.abs(ay - by) < 1e-6 && nearInt(ay));
}
function walk(loc, step, fn) {
  let carry = step / 2;
  for (let i = 1; i < loc.length; i++) {
    const [ax, az] = loc[i - 1], [bx, bz] = loc[i], L = Math.hypot(bx - ax, bz - az);
    if (L < 0.01) continue;
    const dx = (bx - ax) / L, dz = (bz - az) / L;
    for (let s = carry; s < L; s += step) fn(ax + dx * s, az + dz * s, dx, dz);
    carry = (carry - L) % step; if (carry < 0) carry += step;
  }
}
function densify(loc, maxSeg) {
  const out = [loc[0]];
  for (let i = 1; i < loc.length; i++) {
    const [ax, az] = loc[i - 1], [bx, bz] = loc[i], n = Math.ceil(Math.hypot(bx - ax, bz - az) / maxSeg);
    for (let k = 1; k <= n; k++) out.push([ax + ((bx - ax) * k) / n, az + ((bz - az) * k) / n]);
  }
  return out;
}
class Life {
  constructor(A) { this.A = A; this.seen = new Set(); this.bld = []; this.roads = []; this.water = []; this.group = A.add(new THREE.Group()); this.cars = null; this.sig = null; }
  collect(map, ll, R = 1000) {
    const A = this.A, [cx, cz] = A.llToLocal(ll), R2 = R * R;
    const near = ([x, z]) => (x - cx) ** 2 + (z - cz) ** 2 < R2;
    const polys = (g) => (g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : []);
    const lines = (g) => (g.type === 'LineString' ? [g.coordinates] : g.type === 'MultiLineString' ? g.coordinates : []);
    const best = new Map();
    for (const f of map.querySourceFeatures('omt', { sourceLayer: 'building' })) {
      const p = f.properties, h = p.render_height ?? 0;
      if (p.hide_3d || h < 7 || CUSTOM_IDS.includes(f.id)) continue;
      for (const poly of polys(f.geometry)) {
        const ring = open(poly[0]);
        if (ring.length < 3) continue;
        const loc = ring.map((c) => A.llToLocal(c)), c = centroid(loc);
        if (!near(c)) continue;
        const area = Math.abs(signedArea(loc)), key = `b${f.id ?? c.map(Math.round).join(',')}`;
        if (!best.has(key) || best.get(key).area < area) best.set(key, { ring, loc, c, area, h, b: p.render_min_height ?? 0 });
      }
    }
    for (const [key, b] of best) if (!this.seen.has(key)) { this.seen.add(key); this.bld.push(b); }
    for (const f of map.querySourceFeatures('omt', { sourceLayer: 'transportation' })) {
      const p = f.properties;
      if (!(p.class in ROAD_W) || p.brunnel === 'bridge' || p.brunnel === 'tunnel' || p.ramp === 1) continue;
      for (const line of lines(f.geometry)) {
        if (line.length < 2) continue;
        const loc = line.map((c) => A.llToLocal(c));
        if (!loc.some(near)) continue;
        const key = `r${p.class}${loc[0].map(Math.round)}${loc.at(-1).map(Math.round)}`;
        if (this.seen.has(key)) continue;
        this.seen.add(key);
        this.roads.push({ cls: p.class, loc, oneway: p.oneway === 1 || p.oneway === -1 ? p.oneway : 0, name: p.name });
      }
    }
    for (const f of map.querySourceFeatures('omt', { sourceLayer: 'water' })) {
      for (const poly of polys(f.geometry)) {
        const rings = poly.map((r) => open(r).map((c) => A.llToLocal(c)));
        if (rings[0].length < 3) continue;
        let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
        rings[0].forEach(([x, z]) => { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); });
        const dx = Math.max(x0 - cx, 0, cx - x1), dz = Math.max(z0 - cz, 0, cz - z1);
        if (dx * dx + dz * dz > R2) continue;
        const key = `w${f.id ?? ''}${rings[0][0].map(Math.round)}${rings[0].length}`;
        if (this.seen.has(key)) continue;
        this.seen.add(key);
        this.water.push(rings);
      }
    }
  }
  build() {
    const A = this.A;
    this.group.clear();
    /* Lit windows: one point per window bay and floor, about a third of them on. */
    const wp = [], wc = [], ws = [];
    const warm = new THREE.Color('#ffcf8c'), cool = new THREE.Color('#e2efff'), amber = new THREE.Color('#ffae62');
    let budget = small ? 70000 : 170000;
    const quiet = A.quiet || [];
    outer: for (const b of this.bld) {
      if (quiet.some(([x, z, r]) => (b.c[0] - x) ** 2 + (b.c[1] - z) ** 2 < r * r)) continue;
      const ground = A.elev(b.c[0], b.c[1]), lit = 0.1 + 0.42 * hash(b.c[0], b.c[1]);
      const n = b.loc.length, sg = signedArea(b.loc) > 0 ? 1 : -1;
      for (let i = 0; i < n; i++) {
        if (clipEdge(b.ring[i], b.ring[(i + 1) % n])) continue;
        const a = b.loc[i], c = b.loc[(i + 1) % n], dx = c[0] - a[0], dz = c[1] - a[1], L = Math.hypot(dx, dz), k = Math.floor(L / 3.2);
        if (k < 1) continue;
        const nx = ((sg * dz) / L) * 0.35, nz = ((-sg * dx) / L) * 0.35;
        for (let j = 0; j < k; j++) {
          const t = (j + 0.5) / k, x = a[0] + dx * t + nx, z = a[1] + dz * t + nz;
          for (let y = Math.max(b.b, 0) + 2.1; y < b.h - 0.9; y += 3.3) {
            const r = hash(x, z, y);
            if (r > lit) continue;
            const col = r < lit * 0.6 ? warm : r < lit * 0.86 ? cool : amber, dim = 0.5 + 0.5 * hash(z, y, x);
            wp.push(x, ground + y, z); wc.push(col.r * dim, col.g * dim, col.b * dim); ws.push(1.2 + 0.4 * hash(y, x, z));
            if (--budget <= 0) break outer;
          }
        }
      }
    }
    this.group.add(points(wp, wc, ws, lightsMaterial(A, { shape: 1, bias: 2.2, maxPx: 9, minPx: 1.1 })));

    /* Street lights on both sides of the road, staggered. */
    const lp = [], lc = [], ls = [];
    const sod = new THREE.Color(A.lamp), led = new THREE.Color(A.lamp2);
    for (const r of this.roads) {
      const off = ROAD_W[r.cls] / 2 + 1.3;
      let side = 1;
      walk(r.loc, r.cls === 'minor' ? 40 : 30, (x, z, dx, dz) => {
        const px = x + dz * off * side, pz = z - dx * off * side; side = -side;
        const col = hash(px, pz) < 0.72 ? sod : led;
        lp.push(px, A.elev(px, pz) + 7.5, pz); lc.push(col.r * 0.9, col.g * 0.9, col.b * 0.9); ls.push(1.8);
      });
    }
    this.group.add(points(lp, lc, ls, lightsMaterial(A, { bias: 4, maxPx: 16 })));

    /* Traffic */
    const list = [];
    for (const r of this.roads) {
      if (!CAR_GAP[r.cls]) continue;
      const path = makePath(densify(r.loc, 16).map(([x, z]) => [x, A.elev(x, z) + 1.0, z]));
      if (path.L < 40) continue;
      for (const d of r.oneway ? [r.oneway] : [1, -1]) {
        const n = Math.max(1, Math.round((path.L / CAR_GAP[r.cls]) * (0.6 + 0.8 * hash(path.L, d))));
        for (let i = 0; i < n; i++) list.push({ path, dir: d, s0: ((i + hash(i, path.L, d)) / n) * path.L, v: 7 + 7 * hash(d, i, path.L), lane: r.oneway ? 0.5 : 2.4 });
      }
    }
    this.cars = list.length ? new Cars(A, list.slice(0, small ? 900 : 2200)) : null;
    if (this.cars) this.group.add(this.cars.points);

    /* Traffic signals where two named main roads meet; the timings are made up. */
    const verts = new Map();
    this.roads.forEach((r, ri) => {
      if (!SIG_CLS.has(r.cls)) return;
      r.loc.forEach(([x, z], vi) => {
        const k = `${Math.round(x / 3)},${Math.round(z / 3)}`;
        if (!verts.has(k)) verts.set(k, new Map());
        verts.get(k).set(r.name || `#${ri}`, { x, z, r, vi });
      });
    });
    const sp = [], heads = [];
    for (const m of verts.values()) {
      if (m.size < 2) continue;
      const { x, z, r, vi } = m.values().next().value;
      const a = r.loc[Math.max(vi - 1, 0)], b = r.loc[Math.min(vi + 1, r.loc.length - 1)];
      const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, dx = (b[0] - a[0]) / L, dz = (b[1] - a[1]) / L, off = ROAD_W[r.cls] / 2 + 2;
      const phase = hash(x, z) * 28;
      [[dz, -dx, 0], [-dz, dx, 1]].forEach(([ox, oz, k]) => { sp.push(x + ox * off, A.elev(x, z) + 5, z + oz * off); heads.push({ phase, k }); });
      if (heads.length > 260) break;
    }
    if (heads.length) {
      this.sig = { p: points(sp, new Array(sp.length).fill(0), new Array(heads.length).fill(1.1), lightsMaterial(A, { bias: 4, maxPx: 10 })), heads };
      this.group.add(this.sig.p);
    }

    /* Water at its real level, with waves and rain rings. */
    const wpos = [], widx = [];
    for (const rings of this.water) {
      let tris;
      try { tris = THREE.ShapeUtils.triangulateShape(rings[0].map(([x, z]) => new THREE.Vector2(x, z)), rings.slice(1).map((h) => h.map(([x, z]) => new THREE.Vector2(x, z)))); } catch { continue; }
      if (!tris.length) continue;
      const all = rings.flat(), samples = [];
      for (let i = 0; i < tris.length; i += Math.max(1, Math.floor(tris.length / 40))) {
        const [p, q, s] = tris[i].map((k) => all[k]);
        samples.push(A.elev((p[0] + q[0] + s[0]) / 3, (p[1] + q[1] + s[1]) / 3));
      }
      samples.sort((a, b) => a - b);
      const level = samples[Math.floor(samples.length * 0.2)] + 0.4, base = wpos.length / 3;
      all.forEach(([x, z]) => wpos.push(x, level, z));
      tris.forEach(([p, q, s]) => widx.push(base + p, base + q, base + s));
    }
    if (widx.length) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(wpos, 3));
      g.setIndex(widx);
      this.group.add(mesh(g, waterMaterial(A)));
    }
    this.counts = { windows: wp.length / 3, lamps: lp.length / 3, cars: this.cars?.list.length ?? 0, signals: heads.length, water: this.water.length };
  }
  tick(t) {
    this.cars?.tick(t);
    if (this.sig) {
      const c = this.sig.p.geometry.attributes.aColor;
      this.sig.heads.forEach((h, i) => {
        const ph = (t + h.phase + (h.k ? 14 : 0)) % 28;
        const [r, g, b] = ph < 11 ? [0.15, 1, 0.55] : ph < 14 ? [1, 0.7, 0.12] : [1, 0.12, 0.08];
        c.setXYZ(i, r, g, b);
      });
      c.needsUpdate = true;
    }
  }
}

/* ---------- Howrah Bridge: balanced cantilever, 457 m main span, towers about 82 m tall ---------- */
function buildHowrah(A) {
  const g = new THREE.Group();
  along(g, A, [88.34466, 22.58562], [88.34929, 22.58448]);
  const ends = [A.llToLocal([88.34466, 22.58562]), A.llToLocal([88.34929, 22.58448])];
  A.water = A.elev(0, 0) + 0.4;
  const deck = Math.max(A.elev(...ends[0]), A.elev(...ends[1]), A.water + 8) + 0.3;
  g.position.y = deck;
  const T = 228.6, ANCH = 327.6, SUSP = 86, W = 11.6, TOP = 82;
  const top = (u) => {
    const a = Math.abs(u);
    if (a <= SUSP) return 24 + 7 * (1 - (a / SUSP) ** 2);
    if (a <= T) return 24 + (TOP - 24) * ((a - SUSP) / (T - SUSP)) ** 1.7;
    return TOP - (TOP - 9) * ((a - T) / (ANCH - T)) ** 0.75;
  };
  const list = [], PANEL = 14.3, us = [];
  for (let u = -ANCH; u <= ANCH + 0.01; u += PANEL) us.push(Math.abs(u) < 1 ? 0 : u);
  [-W, W].forEach((w) => {
    for (let i = 0; i < us.length - 1; i++) {
      const a = us[i], b = us[i + 1];
      list.push([V(a, top(a), w), V(b, top(b), w), 1.5]);
      list.push([V(a, -1.5, w), V(b, -1.5, w), 1.3]);
      list.push([V(a, -1.5, w), V(a, top(a), w), 0.75]);
      list.push(i % 2 ? [V(a, -1.5, w), V(b, top(b), w), 0.55] : [V(a, top(a), w), V(b, -1.5, w), 0.55]);
    }
    list.push([V(us[us.length - 1], -1.5, w), V(us[us.length - 1], top(us[us.length - 1]), w), 0.75]);
    [-T, T].forEach((u) => list.push([V(u, A.water - deck, w), V(u, TOP + 2, w), 3.2]));
  });
  us.forEach((u) => { if (top(u) > 16) list.push([V(u, top(u), -W), V(u, top(u), W), 0.6]); });
  for (let i = 0; i < us.length - 1; i++) if (top(us[i]) > 16 && top(us[i + 1]) > 16) list.push([V(us[i], top(us[i]), -W), V(us[i + 1], top(us[i + 1]), W), 0.35]);
  [-T, T].forEach((u) => {
    for (let y = 30; y <= TOP; y += 13) list.push([V(u, y, -W), V(u, y, W), 1.4]);
    list.push([V(u, 30, -W), V(u, TOP, W), 0.9], [V(u, 30, W), V(u, TOP, -W), 0.9]);
  });
  g.add(beams(list, lambert(0x9aa1a8, { emissive: 0x2a2a2e })));
  const conc = lambert(0x8f8a82);
  [-T, T].forEach((u) => { const pier = new THREE.Mesh(new THREE.BoxGeometry(18, 8, 40), conc); pier.position.set(u, A.water - deck + 1, 0); g.add(pier); });
  const slab = new THREE.Mesh(new THREE.BoxGeometry(ANCH * 2, 1.2, W * 2 + 4), lambert(0x3e4144));
  slab.position.y = -0.7; g.add(slab);
  // The bridge is outlined in lights at night, and the deck carries traffic both ways.
  const lp = [], lc = [], ls = [];
  [-W, W].forEach((w) => { for (let u = -ANCH; u <= ANCH; u += 6) { lp.push(u, top(u) + 0.9, w); lc.push(1, 0.84, 0.6); ls.push(1.3); } });
  g.add(points(lp, lc, ls, lightsMaterial(A, { bias: 2, maxPx: 12 })));
  const lane = makePath([[-ANCH - 40, 0.8, 0], [ANCH + 40, 0.8, 0]]);
  const cars = [];
  [1, -1].forEach((d) => { for (let i = 0; i < 26; i++) cars.push({ path: lane, dir: d, s0: (i / 26) * lane.L + hash(i, d) * 12, v: 6 + 4 * hash(d, i), lane: 3.4 }); });
  A.deckCars = new Cars(A, cars);
  g.add(A.deckCars.points);
  A.add(g);
}

/* ---------- Clifton Suspension Bridge: 214 m span between two stone towers ---------- */
function buildClifton(A) {
  const g = new THREE.Group();
  const a = [-2.629122734069824, 51.45445484275652], b = [-2.6264941692352295, 51.455484402741035];
  const [ax, az] = A.llToLocal(a), [bx, bz] = A.llToLocal(b);
  along(g, A, a, b);
  const cx = (ax + bx) / 2, cz = (az + bz) / 2;
  const S = 107, W = 5.4, TH = 26;
  const deck = (A.elev(ax - (bx - ax) * 0.12, az - (bz - az) * 0.12) + A.elev(bx + (bx - ax) * 0.12, bz + (bz - az) * 0.12)) / 2 + 0.5;
  g.position.set(cx, deck, cz);
  A.cliftonDeck = deck + A.alt;     // absolute height of the deck, for the camera
  const stone = lambert(0xc4b598, { emissive: 0x4a3a22 });     // floodlit towers
  [-S, S].forEach((u, k) => {
    const legH = TH + (k === 0 ? 40 : 14);
    [-1, 1].forEach((sgn) => { const leg = new THREE.Mesh(new THREE.BoxGeometry(8, legH, 3.6), stone); leg.position.set(u, TH - legH / 2, sgn * 6.2); g.add(leg); });
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(8.6, 6, 16.4), stone); lintel.position.set(u, TH - 3, 0); g.add(lintel);
    const capm = new THREE.Mesh(new THREE.BoxGeometry(9.6, 1, 17.4), stone); capm.position.set(u, TH + 0.5, 0); g.add(capm);
  });
  const chainY = (u) => 3.2 + (TH - 3 - 3.2) * (u / S) ** 2;
  const list = [];
  [-W - 0.6, W + 0.6].forEach((w) => {
    for (let u = -S; u < S; u += 4) list.push([V(u, chainY(u), w), V(u + 4, chainY(u + 4), w), 0.9, 1.4]);
    for (let u = -S + 2.4; u < S; u += 2.4) list.push([V(u, chainY(u), w), V(u, 0.2, w), 0.12]);
    [-1, 1].forEach((sg) => list.push([V(sg * S, TH - 3, w), V(sg * (S + 58), -22, w), 0.9, 1.4]));
  });
  list.push([V(-S, 0, -W), V(S, 0, -W), 0.5, 1.2], [V(-S, 0, W), V(S, 0, W), 0.5, 1.2]);
  g.add(beams(list, lambert(0x8a8f96, { emissive: 0x2c2f35 })));
  const slab = new THREE.Mesh(new THREE.BoxGeometry(S * 2, 1.4, W * 2), lambert(0x5a5e62));
  slab.position.y = -0.7; g.add(slab);
  // The famous necklace: white lights along both chains, and lamps on the deck.
  const lp = [], lc = [], ls = [];
  [-W - 0.6, W + 0.6].forEach((w) => {
    for (let u = -S; u <= S; u += 2.6) { lp.push(u, chainY(u) + 0.9, w); lc.push(1, 0.97, 0.9); ls.push(0.9); }
    [-1, 1].forEach((sg) => { for (let t = 0.05; t < 1; t += 0.08) { lp.push(sg * (S + 58 * t), TH - 3 + (-22 - TH + 3) * t + 0.8, w); lc.push(1, 0.97, 0.9); ls.push(0.9); } });
    for (let u = -S; u <= S; u += 18) { lp.push(u, 4, w * 0.8); lc.push(1, 0.78, 0.5); ls.push(1.4); }
  });
  g.add(points(lp, lc, ls, lightsMaterial(A, { bias: 1.5, maxPx: 10 })));
  A.add(g);
}

/* ---------- The Majestic Hotel, Broad Quay (former Bristol & West tower): its logo near the top ---------- */
const MAJ_FOOT = [[-2.5965114,51.4524455],[-2.5964221,51.452438],[-2.596394,51.4525692],[-2.5964746,51.4525759],[-2.596472,51.4525877],[-2.5967481,51.4526108],[-2.5967506,51.452599],[-2.5968324,51.4526058],[-2.5968506,51.4525213],[-2.5968606,51.4524746],[-2.5965114,51.4524455]];     // tower + west wing (OSM ways 684758602, 684758601)
const MAJ_M = 'M 13.6875 0 L 4.71875 0 L 4.71875 -46.0625 L 18.71875 -46.0625 L 27.09375 -9.84375 L 35.40625 -46.0625 L 49.25 -46.0625 L 49.25 0 L 40.28125 0 L 40.28125 -31.15625 C 40.28125 -32.050781 40.292969 -33.308594 40.3125 -34.921875 C 40.332031 -36.535156 40.34375 -37.78125 40.34375 -38.65625 L 31.625 0 L 22.28125 0 L 13.625 -38.65625 C 13.625 -37.78125 13.636719 -36.535156 13.65625 -34.921875 C 13.675781 -33.308594 13.6875 -32.050781 13.6875 -31.15625 Z';
const MAJ_SIGN = 57;     // top edge of the signs, just under the 59 m wing's roof (the tower rises to 66 m)
let majTex;
function majesticTexture() {
  if (majTex) return majTex;
  const c = document.createElement('canvas'); c.width = 1024; c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = g.strokeStyle = '#ffffff'; g.shadowColor = 'rgba(255,214,160,0.9)'; g.shadowBlur = 14;
  g.save(); g.translate(28, 28); g.scale(3.12, 3.12);     // the icon's 64-unit box, 200 px tall
  g.lineWidth = 3; g.strokeRect(8, 8, 48, 48);
  g.translate(12, 46); g.scale(0.72, 0.72); g.fill(new Path2D(MAJ_M));
  g.restore();
  // MAJESTIC HOTELS in wide-tracked capitals, as on the hotel's own site.
  const text = 'MAJESTIC HOTELS', track = 14, x0 = 262, room = c.width - x0 - 24;
  let fs = 84; g.font = `600 ${fs}px Georgia, 'Times New Roman', serif`;
  const w = (f) => { g.font = `600 ${f}px Georgia, 'Times New Roman', serif`; return [...text].reduce((a, ch) => a + g.measureText(ch).width + track, -track); };
  while (w(fs) > room) fs -= 2;
  g.textBaseline = 'middle';
  let x = x0; for (const ch of text) { g.fillText(ch, x, 130); x += g.measureText(ch).width + track; }
  majTex = new THREE.CanvasTexture(c); majTex.colorSpace = THREE.SRGBColorSpace; majTex.anisotropy = 4;
  return majTex;
}
function buildMajestic(A) {
  const ring = open(MAJ_FOOT).map((c) => A.llToLocal(c));
  const ground = Math.min(...ring.map(([x, z]) => A.elev(x, z))) - 0.4, R = minRect(ring);
  const g = new THREE.Group(); g.position.set(R.cx, ground, R.cz); g.rotation.y = -R.th; A.add(g);
  // Writes depth (alphaTest keeps the gaps clear) so the map's own extrusion of the tower, drawn later, can't paint over it.
  const mat = new THREE.MeshBasicMaterial({ map: majesticTexture(), alphaTest: 0.35, side: THREE.DoubleSide });
  // One sign on each face, just proud of the facade, below the roof line.
  [[0, R.d / 2 + 0.9, 0, R.w], [0, -R.d / 2 - 0.9, Math.PI, R.w], [R.w / 2 + 0.9, 0, Math.PI / 2, R.d], [-R.w / 2 - 0.9, 0, -Math.PI / 2, R.d]].forEach(([x, z, ry, face]) => {
    const w = Math.min(face * 0.92, 28), h = w / 4;
    const sign = mesh(new THREE.PlaneGeometry(w, h), mat, g);
    sign.position.set(x, MAJ_SIGN - h / 2, z); sign.rotation.y = ry;
  });
}

/* ---------- TCS Delta Park: the real footprint, one floor per project, the logo on the roof ---------- */
let tcsSignTex;
function signTexture() {
  if (tcsSignTex) return tcsSignTex;
  const c = document.createElement('canvas'); c.width = 1024; c.height = 384;
  const g = c.getContext('2d');
  g.fillStyle = '#ffffff';
  g.shadowColor = 'rgba(140,200,255,0.85)'; g.shadowBlur = 18;
  g.save(); g.translate(36, 36); g.scale(13, 13); g.fill(new Path2D(TCS_PATH)); g.restore();
  g.textBaseline = 'middle';
  let fs = 70; g.font = `700 ${fs}px Arial, Helvetica, sans-serif`;
  const room = c.width - 384 - 28, wide = g.measureText('TATA CONSULTANCY').width;
  if (wide > room) { fs = Math.floor((fs * room) / wide); g.font = `700 ${fs}px Arial, Helvetica, sans-serif`; }
  g.fillText('TATA CONSULTANCY', 384, 192 - fs * 0.62); g.fillText('SERVICES', 384, 192 + fs * 0.62);
  tcsSignTex = new THREE.CanvasTexture(c);
  tcsSignTex.colorSpace = THREE.SRGBColorSpace; tcsSignTex.anisotropy = 4;
  return tcsSignTex;
}
function buildTCS(A) {
  const ring = open(TCS_FOOT).map((c) => A.llToLocal(c));
  const c = centroid(ring), ground = Math.min(...ring.map(([x, z]) => A.elev(x, z))) - 0.4;
  const top = LOBBY + FLOOR * FLOORS;
  const g = new THREE.Group(); g.position.y = ground; A.add(g);
  const facade = facadeMaterial(A);
  mesh(walls(ring, 0, top), facade, g);
  mesh(cap(ring, top), lambert('#1a1f28'), g);
  mesh(walls(ring, top, top + 1.4), lambert('#2a313c', { side: THREE.DoubleSide }), g);
  // Plant rooms on the roof.
  [[-6, 4, 10, 4, 8], [7, -3, 7, 3.2, 6]].forEach(([x, z, w, h, d]) => { const m = mesh(new THREE.BoxGeometry(w, h, d), lambert('#2b323d'), g); m.position.set(c[0] + x, top + h / 2, c[1] + z); });
  // The sign faces the street the camera arrives from.
  const b = (TCS_BEARING * Math.PI) / 180, n = [-Math.sin(b), Math.cos(b)];
  const reach = Math.max(...ring.map(([x, z]) => (x - c[0]) * n[0] + (z - c[1]) * n[1]));
  const sign = mesh(new THREE.PlaneGeometry(24, 9), new THREE.MeshBasicMaterial({ map: signTexture(), transparent: true, side: THREE.DoubleSide, depthWrite: false }), g);
  sign.position.set(c[0] + n[0] * (reach - 4), top + 7.2, c[1] + n[1] * (reach - 4));
  sign.rotation.y = Math.atan2(n[0], n[1]);
  const frame = mesh(new THREE.BoxGeometry(24.6, 0.5, 0.5), lambert('#2a313c'), g);
  frame.position.set(sign.position.x, top + 2.4, sign.position.z); frame.rotation.y = sign.rotation.y;
  // Aircraft warning light.
  const beacon = points([c[0], top + 3.5, c[1]], [1, 0.1, 0.06], [2.2], lightsMaterial(A, { bias: 1, maxPx: 16 }));
  g.add(beacon);
  // A pool of light at the entrance, lying on the ground.
  const pool = glowDecal(26, 18, '#ffc27a', 0.55); g.add(pool);
  pool.position.set(c[0] + n[0] * (reach + 6), 0.6, c[1] + n[1] * (reach + 6)); pool.rotation.y = Math.atan2(n[0], n[1]);
  A.quiet = [[c[0], c[1], 80]];
  A.tower = { facade, beacon, c, n, reach, ground, top, floorY: (k) => ground + LOBBY + (k - 0.5) * FLOOR };
}

/* ---------- Wills Memorial Tower: real footprint and height, gothic stages modelled on top ---------- */
function minRect(ring) {
  let best = null;
  for (let i = 0; i < ring.length; i++) {
    const [ax, az] = ring[i], [bx, bz] = ring[(i + 1) % ring.length], th = Math.atan2(bz - az, bx - ax);
    const ux = Math.cos(th), uz = Math.sin(th);
    let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
    ring.forEach(([x, z]) => { const u = x * ux + z * uz, v = -x * uz + z * ux; u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); });
    const area = (u1 - u0) * (v1 - v0);
    if (!best || area < best.area) {
      const cu = (u0 + u1) / 2, cv = (v0 + v1) / 2;
      best = { area, th, w: u1 - u0, d: v1 - v0, cx: cu * ux - cv * uz, cz: cu * uz + cv * ux };
    }
  }
  return best;
}
// A pointed (equilateral) Gothic arch, w wide, springing at height h0.
function archShape(w, h0) {
  const s = new THREE.Shape();
  s.moveTo(-w / 2, 0); s.lineTo(-w / 2, h0);
  s.absarc(w / 2, h0, w, Math.PI, (2 * Math.PI) / 3, true);
  s.absarc(-w / 2, h0, w, Math.PI / 3, 0, true);
  s.lineTo(w / 2, 0); s.closePath();
  return s;
}
// Battlements: a merlon every `step` metres along a ring.
function merlons(ring, y, mat, keep = () => true, step = 1.7) {
  const list = [];
  for (let i = 0; i < ring.length; i++) {
    if (!keep(i)) continue;
    const [ax, az] = ring[i], [bx, bz] = ring[(i + 1) % ring.length], k = Math.floor(Math.hypot(bx - ax, bz - az) / step);
    for (let j = 0; j < k; j++) { const t = (j + 0.5) / k; list.push([ax + (bx - ax) * t, az + (bz - az) * t, Math.atan2(-(bz - az), bx - ax)]); }
  }
  const m = new THREE.InstancedMesh(new THREE.BoxGeometry(0.9, 1.1, 0.55), mat, list.length), M = new THREE.Matrix4(), q = new THREE.Quaternion();
  list.forEach(([x, z, r], i) => m.setMatrixAt(i, M.compose(V(x, y + 0.55, z), q.setFromAxisAngle(V(0, 1, 0), r), V(1, 1, 1))));
  m.frustumCulled = false;
  return m;
}
function buildWills(A) {
  const ring = open(WILLS_FOOT).map((c) => A.llToLocal(c));
  const ground = Math.min(...ring.map(([x, z]) => A.elev(x, z))) - 0.5, SH = 44;
  const g = new THREE.Group(); g.position.y = ground; A.add(g);
  const stone = stoneMaterial(A), trim = lambert('#cdb892', { emissive: '#4d3c24' });
  // The shaft stands on the real footprint, with tall lancets high up.
  mesh(walls(ring, 0, SH), stoneMaterial(A, [27, 41.5, 3.1, 1.05], 0.18), g);
  mesh(cap(ring, SH), stone, g);
  const R = minRect(ring), t = new THREE.Group();
  t.position.set(R.cx, 0, R.cz); t.rotation.y = -R.th; g.add(t);
  const W = R.w, D = R.d;
  [12, 24, 36, SH].forEach((y) => { mesh(new THREE.BoxGeometry(W + 0.5, 0.45, D + 0.5), trim, t).position.y = y; });     // string courses
  // Octagonal corner turrets run the full height and end in pinnacles above the belfry.
  [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([sx, sz]) => {
    const x = sx * (W / 2 - 0.5), z = sz * (D / 2 - 0.5), h = SH + 14;
    mesh(new THREE.CylinderGeometry(1.25, 1.45, h, 8), stone, t).position.set(x, h / 2, z);
    mesh(new THREE.CylinderGeometry(1.5, 1.5, 0.5, 8), trim, t).position.set(x, h, z);
    mesh(new THREE.CylinderGeometry(0, 1.15, 5.5, 8), trim, t).position.set(x, h + 2.75, z);
  });
  // The belfry: two tall lancets a face under battlements.
  const bel = rect(W - 2.6, D - 2.6);
  mesh(walls(bel, SH, SH + 10), stoneMaterial(A, [SH + 1, SH + 9.3, (W - 2.6) / 2, 2.3], 0.3), t);
  mesh(cap(bel, SH + 10), stone, t);
  t.add(merlons(bel, SH + 10, trim));
  // The octagonal lantern, lit from within, with a slender pinnacle at every angle.
  const rr = Math.min(W, D) * 0.34, oct = regular(8, rr, Math.PI / 8);
  mesh(walls(oct, SH + 10, SH + 18.3), stoneMaterial(A, [SH + 11, SH + 17.6, (2 * Math.PI * rr) / 8, 1.6], 0.95), t);
  oct.forEach(([x, z]) => {
    mesh(new THREE.CylinderGeometry(0.28, 0.32, 9.8, 6), trim, t).position.set(x * 1.05, SH + 15, z * 1.05);
    mesh(new THREE.CylinderGeometry(0, 0.34, 2.2, 6), trim, t).position.set(x * 1.05, SH + 21, z * 1.05);
  });
  t.add(merlons(oct, SH + 18.3, trim, () => true, 1.3));
  mesh(new THREE.CylinderGeometry(0.25, rr * 0.92, 3.2, 8).translate(0, SH + 19.9, 0), trim, t);
  // The great entrance arch faces down Park Street, lit from the hall inside.
  const [px, pz] = A.llToLocal([-2.6022, 51.4547]), dx = px - R.cx, dz = pz - R.cz;
  const lx = dx * Math.cos(R.th) + dz * Math.sin(R.th), lz = -dx * Math.sin(R.th) + dz * Math.cos(R.th);
  const onX = Math.abs(lx) > Math.abs(lz), sg = Math.sign(onX ? lx : lz) || 1, half = (onX ? W : D) / 2 + 0.08;
  const door = new THREE.Group(); t.add(door);
  door.position.set(onX ? sg * half : 0, 0, onX ? 0 : sg * half);
  door.rotation.y = onX ? (sg * Math.PI) / 2 : sg > 0 ? 0 : Math.PI;
  mesh(new THREE.ShapeGeometry(archShape(5.4, 7)), lambert('#d8c39b', { emissive: '#5a4528', side: THREE.DoubleSide }), door);
  mesh(new THREE.ShapeGeometry(archShape(4.2, 6.3)), new THREE.MeshBasicMaterial({ color: '#f0b46a', side: THREE.DoubleSide }), door).position.z = 0.06;
  const pool = glowDecal(16, 12, '#ffbf74', 0.5); door.add(pool); pool.position.set(0, 0.7, 6);
  A.quiet = [...(A.quiet || []), [R.cx, R.cz, 70]];
  A.wills = { c: [R.cx, R.cz], ground, top: 65.5 };
}
// The Wills Memorial Building around the tower: its real outline, battlemented, with tall Gothic windows.
function buildWMB(A) {
  const ll = open(WMB_FOOT), towerPts = new Set(open(WILLS_FOOT).map((q) => q.join())), n = ll.length;
  const keep = (i) => !(towerPts.has(ll[i].join()) && towerPts.has(ll[(i + 1) % n].join()));     // the tower draws its own walls
  const ring = ll.map((c) => A.llToLocal(c)), hs = ring.map(([x, z]) => A.elev(x, z));
  const ground = Math.min(...hs) - 0.5, top = Math.max(...hs) - ground + 13;
  const g = new THREE.Group(); g.position.y = ground; A.add(g);
  mesh(walls(ring, 0, top, keep), stoneMaterial(A, [top - 10.5, top - 2.2, 3.4, 1.2], 0.4), g);
  mesh(cap(ring, top), lambert('#3a3631'), g);
  g.add(merlons(ring, top, lambert('#cdb892', { emissive: '#4d3c24' }), keep, 2));
}

/* ---------- Research, set in Queen Square, Bristol ---------- */
const STACKS = 12;
const C = { paper: new THREE.Color('#f4f2ed'), paper2: new THREE.Color('#e4e0d8'), blue: new THREE.Color('#3d8bff'), green: new THREE.Color('#2fd07c'), coral: new THREE.Color('#ff6a4d') };
function buildResearch(A) {
  const [qx, qz] = A.llToLocal(LL.square);
  const y0 = A.elev(qx, qz);
  const at = (x, y, z) => V(qx + x, y0 + y, qz + z);
  const SITE = at(21, 0, 21), TOWER = at(42, 0, -42), LIB_Z = -22, LIB_X0 = -76, LIB_STEP = 6.2;
  const R = {};
  const put = (o, p) => { o.position.copy(p); A.add(o); return o; };
  // A warm work light over the square, so the scene reads at night.
  const lamp = new THREE.PointLight(0xffe2bf, 2.4, 260, 0); lamp.position.copy(at(-10, 90, -10)); A.add(lamp);

  const glass = lambert('#9ccbec', { transparent: true, opacity: 0, depthWrite: false, emissive: '#1d4f7a' });
  const box = put(new THREE.Mesh(new THREE.BoxGeometry(12, 24, 12), glass), at(21, 12, 21));
  const edges = put(new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(12, 24, 12)), new THREE.LineBasicMaterial({ color: '#8fd3ff', transparent: true, opacity: 0 })), at(21, 12, 21));
  const plot = put(new THREE.Mesh(new THREE.PlaneGeometry(16, 16).rotateX(-Math.PI / 2), lambert('#3d8bff', { transparent: true, opacity: 0, depthWrite: false, emissive: '#3d8bff' })), at(21, 0.2, 21));
  R.site = { glass, edges, plot, box, label: V(SITE.x, SITE.y + 28, SITE.z) };

  const per = 22, n = STACKS * per;
  const stacks = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), lambert('#ffffff', { emissive: '#2c3440' }), n);
  stacks.frustumCulled = false;
  const base = [], hit = new Uint8Array(n), stackOf = new Uint8Array(n), nearTop = new Uint8Array(n), tops = [], m4 = new THREE.Matrix4();
  let k = 0;
  for (let s = 0; s < STACKS; s++) {
    const x = LIB_X0 + s * LIB_STEP, count = s === 0 ? per : 12 + Math.floor(rnd() * 10);
    const relevant = s === 0 || rnd() < 0.55;
    for (let p = 0; p < per; p++) {
      const on = p < count;
      const q = new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), (rnd() - 0.5) * 0.12);
      stacks.setMatrixAt(k, m4.compose(at(x + (rnd() - 0.5) * 0.3, 0.4 + p * 0.62, LIB_Z + (rnd() - 0.5) * 0.3), q, on ? V(3.8, 0.5, 5.2) : V(0, 0, 0)));
      base.push(p % 2 ? C.paper2 : C.paper);
      hit[k] = on && relevant && rnd() < 0.18 ? 1 : 0; stackOf[k] = s; nearTop[k] = on && p >= count - 3 ? 1 : 0;
      stacks.setColorAt(k, base[k]); k++;
    }
    tops.push(at(x, 0.4 + count * 0.62 + 1.2, LIB_Z));
  }
  A.add(stacks);
  const libShadow = put(contactShadow(STACKS * LIB_STEP + 10, 14), at(LIB_X0 + 5.5 * LIB_STEP, 0.15, LIB_Z));
  R.lib = { stacks, base, hit, stackOf, nearTop, tops, key: '', label: at(LIB_X0 + 5.5 * LIB_STEP, 19, LIB_Z), shadow: libShadow };

  const body = put(new THREE.Mesh(new THREE.CylinderGeometry(5, 6.4, 62, 48), lambert('#2a3b4e', { emissive: '#0c1420' })), at(42, 31, -42));
  const crownMat = lambert('#f3f6f9', { emissive: '#3d8bff', emissiveIntensity: 0 });
  const crown = put(new THREE.Mesh(new THREE.SphereGeometry(3, 32, 16), crownMat), at(42, 64.5, -42));
  const ringMat = lambert('#e8edf1', { emissive: '#3d8bff', emissiveIntensity: 0 });
  const rings = [];
  for (let i = 0; i < 5; i++) {
    const r = put(new THREE.Mesh(new THREE.TorusGeometry(8.6 + i * 0.8, 0.34, 10, 96), ringMat), at(42, 14 + i * 10, -42));
    r.rotation.x = Math.PI / 2; rings.push(r);
  }
  put(contactShadow(24, 24, 0.4), at(42, 0.15, -42));
  R.tower = { crownMat, ringMat, crown, rings, body, top: V(TOWER.x, TOWER.y + 64.5, TOWER.z), base: TOWER.y, label: V(TOWER.x, TOWER.y + 72, TOWER.z) };

  const libMid = at(LIB_X0 + 5.5 * LIB_STEP, 22, LIB_Z);
  const legs = [
    new THREE.CatmullRomCurve3([at(21, 1, 21), at(21, 12, 21), at(21, 26, 21)]),
    new THREE.CatmullRomCurve3([at(21, 26, 21), at(8, 32, 4), at(-18, 32, -10), libMid]),
    new THREE.CatmullRomCurve3([libMid, at(-20, 40, -28), at(15, 56, -44), R.tower.top.clone()]),
  ];
  const trailMat = lambert('#3d8bff', { transparent: true, opacity: 0.9, emissive: '#3d8bff', emissiveIntensity: 0.8 });
  const trails = legs.map((c) => { const t = new THREE.Mesh(new THREE.TubeGeometry(c, 160, 0.32, 8, false), trailMat); t.geometry.setDrawRange(0, 0); t.frustumCulled = false; A.add(t); return t; });
  const orb = A.add(new THREE.Mesh(new THREE.SphereGeometry(1.7, 24, 16), lambert('#3d8bff', { emissive: '#3d8bff', emissiveIntensity: 1 })));
  R.req = { legs, trails, trailMat, orb };

  const supported = [0, 2, 3, 5, 6, 8, 9, 10, 11];
  R.claims = Array.from({ length: 13 }, (_, i) => {
    const ok = i < 9, stack = ok ? supported[i] : -1;
    const to = ok ? tops[stack].clone() : at(LIB_X0 + rnd() * STACKS * LIB_STEP, 10 + rnd() * 10, LIB_Z + 16 + rnd() * 10);
    const from = R.tower.top;
    const ctrl = from.clone().lerp(to, 0.5).add(V(0, 26 + rnd() * 10, (rnd() - 0.5) * 20));
    const m = A.add(new THREE.Mesh(new THREE.SphereGeometry(1.25, 20, 12), lambert('#3d8bff', { transparent: true, emissive: '#3d8bff', emissiveIntensity: 0.6 })));
    m.visible = false;
    return { ok, stack, curve: new THREE.QuadraticBezierCurve3(from.clone(), ctrl, to), mesh: m, delay: i * 0.035 };
  });
  R.at = at;
  A.research = R;
}

/* ============================================================
   Stages and the camera
   ============================================================ */
let map, ready = false;
let keys = ['hero'], sides = [0];
// The page names each stage's shot (from data-shot on its section) and which side its card sits on.
export function setStages(k, s) { keys = k; sides = s; }
const idx = (k) => keys.indexOf(k);
const last = () => keys.length - 1;
const clampStage = (i) => Math.min(Math.max(Math.round(i) || 0, 0), last());

function shot(key) {
  const B = areas.bristol, r = B.research;
  const rl = (v) => B.localToLL(v.x, v.z);
  const z = (d, m) => (small ? m : d);
  if (key === 'hero') return { globe: true, center: [80, 24], zoom: z(1.62, 0.9) };
  // One slow drift (amp, in degrees) runs through every chapter of a place, so the camera never stops.
  if (key === 'tcs') return { S: LL.tcs, lift: 24, zoom: z(18.75, 18.0), pitch: 66, bearing: TCS_BEARING, amp: 16 };
  const fl = /^floor-(\d)$/.exec(key);
  if (fl) return { S: LL.tcs, lift: LOBBY + (+fl[1] - 0.5) * FLOOR, zoom: z(19.3, 18.7), pitch: 76, bearing: TCS_BEARING - 10, amp: 16 };
  if (key === 'clifton') return { S: LL.clifton, lift: Math.max((B.cliftonDeck ?? 80) - groundLL(LL.clifton) - 14, 10), zoom: z(17.1, 16.6), pitch: 74, bearing: 145, amp: 18, padTop: 150 };
  if (key === 'uni') return { S: LL.wills, lift: 30, zoom: z(17.9, 17.3), pitch: 70, bearing: -40, amp: 16, padTop: 150 };
  if (key === 'r1') return { S: rl(r.at(21, 0, 21)), lift: 8, zoom: 17.7, pitch: 60, bearing: -40, amp: 6 };
  if (key === 'r2') return { S: rl(r.at(-46, 0, -22)), lift: 6, zoom: 17.7, pitch: 68, bearing: 20, amp: 6 };
  if (key === 'r3') return { S: rl(r.at(10, 0, -20)), lift: 18, zoom: 16.95, pitch: 66, bearing: -30, amp: 6 };
  if (key === 'r4') return { S: rl(r.at(-16, 0, -22)), lift: 8, zoom: 17.45, pitch: 58, bearing: -10, amp: 6 };
  return { S: [-2.5966, 51.4497], lift: 12, zoom: 16.3, pitch: 72, bearing: -8, amp: 10 };     // up the harbour to Broad Quay, behind the rest of the page
}
const NOPAD = { top: 0, bottom: 0, left: 0, right: 0 };
// Frame the subject beside the chapter card (and below a place title).
function pad(i, extraTop = 0) {
  const W = innerWidth, H = innerHeight, side = sides[i] ?? 0;
  if (W < 760) return { top: 64 + extraTop * 0.4, bottom: side ? H * 0.5 : 0, left: 0, right: 0 };
  const card = Math.min(600, W * 0.42);
  return { top: 70 + extraTop, bottom: 0, left: side < 0 ? card : 0, right: side > 0 ? card + (W > 1100 ? 210 : 0) : 0 };
}
function target(i) {
  const s = shot(keys[i] ?? 'rest');
  if (s.globe) return { globe: true, center: s.center, zoom: s.zoom, pitch: 0, bearing: 0, elev: 0, pad: NOPAD, amp: 0, gAmp: reduce ? 0 : 7 };
  return { center: s.S, zoom: s.zoom, pitch: s.pitch, bearing: s.bearing, elev: groundLL(s.S) + (s.lift || 0), pad: pad(i, s.padTop || 0), amp: reduce ? 0 : s.amp || 0, gAmp: 0 };
}
const km = (a, b) => {
  const r = Math.PI / 180, dLat = (b[1] - a[1]) * r, dLon = (b[0] - a[0]) * r;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a[1] * r) * Math.cos(b[1] * r) * Math.sin(dLon / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
};
const far = (a, b) => a.zoom < 9 || b.zoom < 9 || km(a.center, b.center) > 25;
const wrap = (d) => ((((d + 180) % 360) + 360) % 360) - 180;
function lerpCam(a, b, e) {
  const L = (x, y) => x + (y - x) * e;
  return {
    ...b, center: [L(a.center[0], b.center[0]), L(a.center[1], b.center[1])], zoom: L(a.zoom, b.zoom), pitch: L(a.pitch, b.pitch),
    bearing: a.bearing + wrap(b.bearing - a.bearing) * e, elev: L(a.elev, b.elev),
    pad: { top: L(a.pad.top, b.pad.top), bottom: L(a.pad.bottom, b.pad.bottom), left: L(a.pad.left, b.pad.left), right: L(a.pad.right, b.pad.right) },
    amp: L(a.amp || 0, b.amp || 0), gAmp: L(a.gAmp || 0, b.gAmp || 0),
  };
}
function mapCam() {
  const c = map.getCenter();
  return { center: [c.lng, c.lat], zoom: map.getZoom(), pitch: map.getPitch(), bearing: map.getBearing(), elev: map.getCenterElevation(), pad: map.getPadding(), amp: 0, gAmp: 0 };
}

let stage = 0, flying = false, flightId = 0, tween = null, cur = null, applied = null, arrived = 0, attractOn = false;
const user = { b: 0, p: 0, z: 0, bT: 0, pT: 0, zT: 0 };
const easeSine = (x) => (1 - Math.cos(Math.PI * x)) / 2;
export function flightTime(from, to) {
  if (reduce || !ready) return 0;
  const a = target(clampStage(from)), b = target(clampStage(to));
  return far(a, b) ? 4.4 : Math.abs(to - from) > 1 ? 2.2 : keys[clampStage(to)]?.startsWith('floor') ? 1.7 : 1.9;
}
export function show(i, { instant = false } = {}) {
  if (!Number.isFinite(i)) return;
  const prev = stage;
  stage = i = clampStage(i);
  if (!map || !ready || exploring || attractOn) return;
  const to = target(i), from = applied || mapCam(), id = ++flightId;
  Object.assign(user, { bT: 0, pT: 0, zT: 0 });
  map.stop(); tween = null;
  if (instant || reduce) { flying = false; cur = to; arrived = performance.now(); Object.assign(user, { b: 0, p: 0, z: 0 }); apply(); return; }
  if (far(from, to)) {
    // Long flights use MapLibre's own path; padding is unreliable while the globe is in view, so frame with an offset.
    flying = true; applied = null;
    map.flyTo({ center: to.center, zoom: to.zoom, pitch: to.pitch, bearing: to.bearing, offset: [(to.pad.left - to.pad.right) / 2, (to.pad.top - to.pad.bottom) / 2], padding: NOPAD, duration: 4400, curve: 1.42, essential: true });
    map.once('moveend', () => { if (id !== flightId) return; flying = false; Object.assign(user, { b: 0, p: 0, z: 0 }); startTween(mapCam(), to, 1300); });
    return;
  }
  flying = false;
  startTween(from, to, flightTime(prev, i) * 1000 || 1800);
}
function startTween(a, b, dur) { tween = { a, b, t0: performance.now(), dur: Math.max(dur, 1) }; }
// The drift is a function of the clock, not of arrival, so it carries on smoothly through every move.
function apply() {
  if (!cur) return;
  const t = clock, amp = cur.amp || 0;
  map.jumpTo({
    center: cur.gAmp ? [cur.center[0] + Math.sin(t * 0.05) * cur.gAmp, cur.center[1]] : cur.center,
    zoom: cur.zoom + user.z,
    pitch: Math.min(Math.max(cur.pitch + user.p + amp * 0.12 * Math.sin(t * 0.07), 0), 82),
    bearing: cur.bearing + amp * Math.sin(t * 0.11) + user.b,
    elevation: cur.elev, padding: cur.pad,
  });
  applied = cur;
}
function camStep(dt) {
  if (!ready || flying || exploring || attractOn) return;
  if (tween) {
    const k = clamp01((performance.now() - tween.t0) / tween.dur);
    cur = lerpCam(tween.a, tween.b, easeSine(k));
    if (k >= 1) { cur = tween.b; tween = null; arrived = performance.now(); }
  }
  const f = 1 - Math.exp(-dt * 7);
  user.b += (user.bT - user.b) * f; user.p += (user.pT - user.p) * f; user.z += (user.zT - user.z) * f;
  apply();
}
// Behind the loading screen: drift over Kolkata and Bristol at dusk until the visitor enters.
const ATTRACT = [
  { center: LL.tcs, zoom: 16.4, pitch: 68, bearing: -70 },
  { center: LL.clifton, zoom: 15.8, pitch: 72, bearing: 110 },
  { center: [-2.5985, 51.4505], zoom: 15.3, pitch: 70, bearing: -90 },
];
// smooth: start by flying to the nearest stop (behind the page's lower sections) instead of cutting to the first.
export async function attract(on, smooth = false) {
  if (!map || !ready || on === attractOn) return;
  attractOn = on;
  const id = ++flightId;
  map.stop();
  if (!on) { applied = null; return; }
  const c = map.getCenter(), near = ATTRACT.reduce((b, v, j) => (Math.hypot(v.center[0] - c.lng, v.center[1] - c.lat) < Math.hypot(ATTRACT[b].center[0] - c.lng, ATTRACT[b].center[1] - c.lat) ? j : b), 0);
  for (let i = smooth ? near : 0, first = true; attractOn && id === flightId; i++, first = false) {
    const v = ATTRACT[i % ATTRACT.length];
    if ((first && !smooth) || reduce) map.jumpTo({ ...v, elevation: groundLL(v.center), padding: NOPAD });
    else { map.flyTo({ ...v, padding: NOPAD, duration: 5200, curve: 1.42, essential: true }); await new Promise((r) => map.once('moveend', r)); }
    if (!attractOn || id !== flightId) return;
    if (!reduce) map.easeTo({ bearing: v.bearing + 45, duration: 10000, easing: (x) => x, essential: true });
    await new Promise((r) => setTimeout(r, 10000));
  }
}

export function resetView() { Object.assign(user, { bT: 0, pT: 0, zT: 0 }); }
export function topView(on) { if (cur) Object.assign(user, { pT: on ? -cur.pitch : 0, zT: on ? -0.8 : 0 }); }
export function orbit(dB, dP) {
  if (!cur) return;
  user.bT += dB; user.b += dB;
  user.pT = Math.min(Math.max(user.pT + dP, -cur.pitch), 82 - cur.pitch); user.p = user.pT;
}
export function zoomBy(d, instant = false) { setZoomOffset(user.zT + d, instant); }
export function setZoomOffset(z, instant = true) { user.zT = Math.min(Math.max(z, -4), 2.5); if (instant) user.z = user.zT; }
export const zoomOffset = () => user.zT;
export function explore(on) {
  if (!map) return;
  exploring = on;
  if (on) attractOn = false;
  ['dragPan', 'scrollZoom', 'dragRotate', 'touchZoomRotate', 'touchPitch', 'keyboard', 'doubleClickZoom'].forEach((h) => map[h][on ? 'enable' : 'disable']());
  map.setCenterClampedToGround(on);     // free exploring follows the ground; the story sets its own heights
  setLabels();
  if (on) { flightId++; tween = null; flying = false; }
  else { found?.remove(); found = null; inspect?.remove(); applied = null; show(stage); }
}

/* ============================================================
   Search any place (Photon, OpenStreetMap data) and fly there
   ============================================================ */
const gmaps = (ll) => `https://www.google.com/maps/search/?api=1&query=${ll[1]},${ll[0]}`;
const directions = (ll) => `https://www.google.com/maps/dir/?api=1&destination=${ll[1]},${ll[0]}`;
const street = (ll) => `https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${ll[1]},${ll[0]}`;
async function photon(q, limit) {
  // Search stays inside Bristol (and around it), nearest the centre first.
  const res = await fetch(`https://photon.komoot.io/api/?q=${encodeURIComponent(q)}&limit=${limit}&lang=en&lat=51.4545&lon=-2.5879&bbox=-2.73,51.38,-2.45,51.56`);
  if (!res.ok) throw new Error(`search failed (${res.status})`);
  return (await res.json()).features;
}
export async function search(q, limit = 6) {
  let found = await photon(q, limit);
  const singular = q.replace(/\b(\w{3,}?)(es|s)\b/gi, (w, stem, end) => (/(ss|us|is)$/i.test(w) ? w : end === 'es' && !/(ch|sh|x|ss)$/i.test(stem) ? stem + 'e' : stem));
  if (!found.length && singular !== q) found = await photon(singular, limit);     // "Majestic hotels" finds the Majestic Hotel
  return found.map((f) => {
    const p = f.properties;
    const name = p.name || [p.housenumber, p.street].filter(Boolean).join(' ') || q;
    const sub = [p.name && p.street ? p.street : null, p.district || p.locality, p.city || p.county, p.country].filter((v, i, a) => v && v !== name && a.indexOf(v) === i).join(', ');
    return { name, sub, kind: (p.osm_value || '').replace(/_/g, ' '), ll: f.geometry.coordinates };
  });
}
function card({ title, sub, text, when, links, time }) {
  const box = document.createElement('div'); box.className = 'pop';
  if (time) { const t = document.createElement('p'); t.className = 'pop-time'; box.append(t); box._time = t; }
  if (when) { const w = document.createElement('p'); w.className = 'pop-when'; w.textContent = when; box.append(w); }
  const h = document.createElement('h3'); h.textContent = title; box.append(h);
  if (sub) { const s = document.createElement('p'); s.className = 'pop-sub'; s.textContent = sub; box.append(s); }
  if (text) { const t = document.createElement('p'); t.textContent = text; box.append(t); }
  const ul = document.createElement('ul');
  links.forEach(([label, href]) => {
    const li = document.createElement('li'), a = document.createElement('a');
    a.href = href; a.target = '_blank'; a.rel = 'noopener'; a.textContent = label; li.append(a); ul.append(li);
  });
  box.append(ul);
  return box;
}
const placeLinks = (ll) => [['Google Maps', gmaps(ll)], ['Directions', directions(ll)], ['Street View', street(ll)]];
let found = null, inspect = null;
export function goToPlace(r) {
  if (!map) return;
  found?.remove();
  const el = pinEl({ title: r.name, icon: PLACE_SVG });
  el.classList.add('is-on');
  const popup = new ML.Popup({ offset: 22, maxWidth: '320px', className: 'pop-wrap', focusAfterOpen: false })
    .setDOMContent(card({ title: r.name, sub: [r.kind, r.sub].filter(Boolean).join(' · '), links: placeLinks(r.ll) }));
  found = new ML.Marker({ element: el, anchor: 'bottom' }).setLngLat(r.ll).setPopup(popup).addTo(map);
  map.flyTo({ center: r.ll, zoom: 17.2, pitch: 60, padding: NOPAD, elevation: groundLL(r.ll), duration: reduce ? 0 : 2600, essential: true });
  map.once('moveend', () => { if (found && !popup.isOpen()) found.togglePopup(); });
}

/* Map display options while exploring. */
const FILLS = ['bg', 'landcover', 'landuse', 'park', 'water'];
export function setSatellite(on) {
  if (!map) return;
  map.setLayerZoomRange('sat', 0, on ? 24 : 14);
  map.setPaintProperty('sat', 'raster-opacity', on ? 1 : SAT_FADE);
  map.setPaintProperty('sat', 'raster-brightness-max', on ? 0.85 : SAT_BRIGHT);
  FILLS.forEach((id) => map.setLayoutProperty(id, 'visibility', on ? 'none' : 'visible'));
}
export function setBuildings(on) { map?.setLayoutProperty('buildings', 'visibility', on ? 'visible' : 'none'); }
let labelsOn = true;
// Only the important names in the story; streets and places too while exploring.
export function setLabels(on = labelsOn) {
  labelsOn = on;
  if (!map) return;
  LABELS.forEach((id) => map.setLayoutProperty(id, 'visibility', on ? 'visible' : 'none'));
  ['pois', 'road-names-minor'].forEach((id) => map.setLayoutProperty(id, 'visibility', on && exploring ? 'visible' : 'none'));
}

/* ============================================================
   Pins with real places and links
   ============================================================ */
const PINS = [
  { stage: '', ll: LL.campus, when: '2022 – 25', title: 'TCS Delta Park', icon: TCS_SVG, logo: true, tz: 'Asia/Kolkata', city: 'Kolkata',
    text: 'Tata Consultancy Services, Sector V, Salt Lake. Where I worked as a Java developer, then an AI/ML engineer.',
    links: [['TCS', 'https://www.tcs.com/']] },
  { stage: '', ll: LL.howrah, title: 'Howrah Bridge', tz: 'Asia/Kolkata', city: 'Kolkata',
    text: 'The cantilever bridge over the Hooghly, opened in 1943.',
    links: [['Wikipedia', 'https://en.wikipedia.org/wiki/Howrah_Bridge']] },
  { stage: '', ll: LL.clifton, title: 'Clifton Suspension Bridge', tz: 'Europe/London', city: 'Bristol',
    text: 'Brunel’s bridge across the Avon Gorge, opened in 1864, about 75 m above the river.',
    links: [['Official site', 'https://www.cliftonbridge.org.uk/'], ['Wikipedia', 'https://en.wikipedia.org/wiki/Clifton_Suspension_Bridge']] },
  { stage: '', ll: [-2.60405, 51.45588], when: '2025 – now', title: 'University of Bristol', tz: 'Europe/London', city: 'Bristol',
    text: 'The Wills Memorial Building. MSc Business Analytics, and part-time research assistant on GIS and LLM projects for urban planning.',
    links: [['University website', 'https://www.bristol.ac.uk/'], ['Wills Memorial Building', 'https://en.wikipedia.org/wiki/Wills_Memorial_Building']] },
];
function pinEl({ title, when, icon = PLACE_SVG, logo }) {
  const el = document.createElement('button');
  el.type = 'button'; el.className = `pin${logo ? ' pin-logo' : ''}`;
  el.innerHTML = `<span class="pin-ic">${icon}</span><span class="pin-t"><span></span>${when ? `<b>${when}</b>` : ''}</span>`;
  el.querySelector('.pin-t span').textContent = title;
  el.setAttribute('aria-label', `${title}: details and links`);
  return el;
}
const pins = [];
let me = null;
function addPins() {
  PINS.forEach((p) => {
    const el = pinEl(p);
    const box = card({ title: p.title, when: p.when, text: p.text, time: true, links: [...p.links, ...placeLinks(p.ll)] });
    const popup = new ML.Popup({ offset: 22, maxWidth: '320px', className: 'pop-wrap', focusAfterOpen: false }).setDOMContent(box);
    popup.on('open', () => { box._time.textContent = `${new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: p.tz }).format(new Date())} now in ${p.city}`; });
    const marker = new ML.Marker({ element: el, anchor: 'bottom' }).setLngLat(p.ll).setPopup(popup);
    pins.push({ ...p, el, marker, added: false });
  });
  const el = document.createElement('div');
  el.className = 'me-pin';
  el.innerHTML = '<span class="me-av">JB</span><span class="me-tx">That’s me<small>Kolkata</small></span>';
  me = new ML.Marker({ element: el, anchor: 'bottom' }).setLngLat(LL.tcs).addTo(map);
}

/* ============================================================
   The map style: a real Earth from orbit, the city at blue hour up close
   ============================================================ */
const LIFE = [LL.tcs, LL.clifton];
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
const lifePath = greatCircle(LIFE[0], LIFE[1], 260);
const line = (coords) => ({ type: 'FeatureCollection', features: coords.length > 1 ? [{ type: 'Feature', geometry: { type: 'LineString', coordinates: coords } }] : [] });
// Important places only (coordinates from OpenStreetMap).
const MARKS = [
  ['Nicco Park', 88.421899, 22.570995], ['Webel More', 88.432287, 22.571976], ['Sector V metro', 88.429087, 22.580943],
  ['Eden Gardens', 88.343251, 22.564587], ['Victoria Memorial', 88.342558, 22.544808], ['Howrah Bridge', 88.346975, 22.58505],
  ['Queen Square', -2.59468, 51.45052], ['Bristol Cathedral', -2.600669, 51.451684], ['Cabot Tower', -2.606818, 51.454029],
  ['SS Great Britain', -2.608328, 51.449139], ['Cabot Circus', -2.585432, 51.458382], ['Temple Meads', -2.580403, 51.449099],
  ['M Shed', -2.598347, 51.447617], ['We The Curious', -2.600511, 51.450363], ['College Green', -2.600865, 51.452422],
  ['Bristol Museum', -2.605039, 51.456494], ['Clifton Village', -2.619339, 51.45528], ['Pero’s Bridge', -2.59821, 51.450192],
];

const SAT_FADE = ['interpolate', ['linear'], ['zoom'], 11.5, 1, 13.6, 0];
const SAT_BRIGHT = ['interpolate', ['linear'], ['zoom'], 3, 1, 9, 0.55, 12, 0.32];
const IN = (a = 11.5, b = 13.4) => ['interpolate', ['linear'], ['zoom'], a, 0, b, 1];
const NAME = ['coalesce', ['get', 'name:en'], ['get', 'name_en'], ['get', 'name']];
const REG = ['Noto Sans Regular'], BOLD = ['Noto Sans Bold'], ITAL = ['Noto Sans Italic'];
const LABELS = ['water-names', 'water-names-line', 'road-names', 'marks', 'mark-dots', 'place-local', 'places', 'countries'];
const MAJOR = ['motorway', 'trunk', 'primary', 'secondary'];
const NOT_MINE = ['!', ['in', ['id'], ['literal', CUSTOM_IDS]]];
function style() {
  const road = (id, classes, color, w, extra = {}) => ({ id, type: 'line', source: 'omt', 'source-layer': 'transportation', minzoom: 11,
    filter: ['all', ['in', ['get', 'class'], ['literal', classes]], ['!=', ['get', 'brunnel'], 'tunnel']],
    layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': color, 'line-width': w, 'line-opacity': IN(), ...extra } });
  const width = (big, mid, small2, z18) => ['interpolate', ['exponential', 1.6], ['zoom'], 12, ['match', ['get', 'class'], ['motorway', 'trunk', 'primary'], big, ['secondary', 'tertiary'], mid, small2], 18, z18];
  return {
    version: 8,
    glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf',
    projection: { type: 'globe' },
    sky: {
      'sky-color': '#0b1833', 'sky-horizon-blend': 0.7, 'horizon-color': '#d58a5c', 'horizon-fog-blend': 0.5,
      'fog-color': '#1b2436', 'fog-ground-blend': ['interpolate', ['linear'], ['zoom'], 10, 0.9, 16, 0.6],
      'atmosphere-blend': ['interpolate', ['linear'], ['zoom'], 0, 1, 6, 1, 9, 0],
    },
    light: { anchor: 'map', color: '#c3d1ee', intensity: 0.32, position: [1.2, 205, 38] },
    sources: {
      omt: { type: 'vector', url: 'https://tiles.openfreemap.org/planet' },
      sat: { type: 'raster', tiles: ['https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless-2024_3857/default/g/{z}/{y}/{x}.jpg'], tileSize: 256, maxzoom: 15,
        attribution: '<a href="https://s2maps.eu" target="_blank" rel="noopener">Sentinel-2 cloudless by EOX</a> (Copernicus Sentinel data 2024)' },
      dem: { type: 'raster-dem', tiles: [DEM_URL], tileSize: 512, encoding: 'terrarium', maxzoom: DEM_Z, attribution: '<a href="https://mapterhorn.com/attribution">© Mapterhorn</a>' },
      life: { type: 'geojson', data: line([]) },
      spots: { type: 'geojson', data: { type: 'FeatureCollection', features: LIFE.map((c) => ({ type: 'Feature', geometry: { type: 'Point', coordinates: c } })) } },
      marks: { type: 'geojson', data: { type: 'FeatureCollection', features: MARKS.map(([name, x, y]) => ({ type: 'Feature', properties: { name }, geometry: { type: 'Point', coordinates: [x, y] } })) } },
    },
    terrain: { source: 'dem', exaggeration: 1 },
    layers: [
      { id: 'bg', type: 'background', paint: { 'background-color': '#0e131b' } },
      { id: 'sat', type: 'raster', source: 'sat', maxzoom: 14, paint: { 'raster-opacity': SAT_FADE, 'raster-brightness-max': SAT_BRIGHT, 'raster-saturation': ['interpolate', ['linear'], ['zoom'], 4, 0.05, 10, -0.3], 'raster-contrast': 0.08, 'raster-fade-duration': 200 } },
      { id: 'landcover', type: 'fill', source: 'omt', 'source-layer': 'landcover', paint: { 'fill-color': ['match', ['get', 'class'], 'wood', '#0f1e18', 'grass', '#12201a', 'farmland', '#141a16', 'sand', '#1c1b16', 'wetland', '#0f1d1d', 'ice', '#1a2129', '#121a18'], 'fill-opacity': IN() } },
      { id: 'landuse', type: 'fill', source: 'omt', 'source-layer': 'landuse', paint: { 'fill-color': ['match', ['get', 'class'], ['residential', 'suburb', 'neighbourhood'], '#121821', ['commercial', 'retail'], '#151a26', 'industrial', '#13171e', ['school', 'university', 'college'], '#161b26', 'hospital', '#1a1922', ['cemetery', 'pitch', 'stadium'], '#11201a', 'railway', '#14181f', '#131922'], 'fill-opacity': IN() } },
      { id: 'park', type: 'fill', source: 'omt', 'source-layer': 'park', paint: { 'fill-color': '#0f1f19', 'fill-opacity': IN() } },
      { id: 'hillshade', type: 'hillshade', source: 'dem', minzoom: 10, paint: { 'hillshade-exaggeration': ['interpolate', ['linear'], ['zoom'], 11, 0, 13, 0.45], 'hillshade-shadow-color': '#03060a', 'hillshade-highlight-color': '#3a4659', 'hillshade-accent-color': '#1a222e' } },
      { id: 'water', type: 'fill', source: 'omt', 'source-layer': 'water', paint: { 'fill-color': '#06111d', 'fill-opacity': IN(11, 12.8) } },
      { id: 'waterway', type: 'line', source: 'omt', 'source-layer': 'waterway', minzoom: 11, paint: { 'line-color': '#0a1a2a', 'line-width': ['interpolate', ['linear'], ['zoom'], 11, 0.6, 17, 5], 'line-opacity': IN() } },
      road('path', ['path', 'track'], '#272d35', ['interpolate', ['exponential', 1.6], ['zoom'], 12, 0.4, 18, 2], { 'line-dasharray': [2, 1.5] }),
      road('roads-casing', ['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'minor', 'service'], '#080b11', width(2.6, 2, 1.2, ['match', ['get', 'class'], ['motorway', 'trunk', 'primary'], 30, ['secondary', 'tertiary'], 24, 'service', 9, 16])),
      road('roads-glow', MAJOR, '#ff9d45', width(8, 6, 3, ['match', ['get', 'class'], ['motorway', 'trunk', 'primary'], 70, 54]), { 'line-blur': ['interpolate', ['linear'], ['zoom'], 12, 4, 18, 28], 'line-opacity': ['interpolate', ['linear'], ['zoom'], 11.5, 0, 13.4, 0.16] }),
      road('roads', ['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'minor', 'service'],
        ['match', ['get', 'class'], ['motorway', 'trunk'], '#d39248', 'primary', '#c0873f', 'secondary', '#9b7443', 'tertiary', '#4f4a44', 'service', '#1e242d', '#2a313c'],
        width(1.8, 1.3, 0.6, ['match', ['get', 'class'], ['motorway', 'trunk', 'primary'], 26, ['secondary', 'tertiary'], 20, 'service', 7, 13])),
      road('rail', ['rail', 'transit'], '#353d48', ['interpolate', ['exponential', 1.6], ['zoom'], 12, 0.6, 18, 2.4], { 'line-dasharray': [3, 2] }),
      { id: 'buildings', type: 'fill-extrusion', source: 'omt', 'source-layer': 'building', minzoom: 13.2, filter: ['all', ['!=', ['get', 'hide_3d'], true], NOT_MINE],
        paint: { 'fill-extrusion-color': ['interpolate', ['linear'], ['coalesce', ['get', 'render_height'], 6], 0, '#1a212c', 40, '#222b39', 120, '#2c3647'],
          'fill-extrusion-height': ['coalesce', ['get', 'render_height'], 6], 'fill-extrusion-base': ['coalesce', ['get', 'render_min_height'], 0],
          'fill-extrusion-opacity': ['interpolate', ['linear'], ['zoom'], 13.2, 0, 14, 1], 'fill-extrusion-vertical-gradient': true } },
      { id: 'life-casing', type: 'line', source: 'life', layout: { 'line-cap': 'round' }, paint: { 'line-color': '#0b1220', 'line-width': 4, 'line-opacity': ['interpolate', ['linear'], ['zoom'], 7, 0.35, 10, 0] } },
      { id: 'life', type: 'line', source: 'life', layout: { 'line-cap': 'round' }, paint: { 'line-color': '#ffe3b8', 'line-width': 2, 'line-dasharray': [1.5, 1.5], 'line-opacity': ['interpolate', ['linear'], ['zoom'], 7, 1, 10, 0] } },
      { id: 'spots', type: 'circle', source: 'spots', paint: { 'circle-radius': 4.5, 'circle-color': '#ffffff', 'circle-stroke-color': '#0b1220', 'circle-stroke-width': 2, 'circle-opacity': ['interpolate', ['linear'], ['zoom'], 7, 1, 9, 0], 'circle-stroke-opacity': ['interpolate', ['linear'], ['zoom'], 7, 1, 9, 0] } },
      ...['line', 'point'].map((place) => ({ id: `water-names${place === 'line' ? '-line' : ''}`, type: 'symbol', source: 'omt', 'source-layer': 'water_name', minzoom: 11,
        filter: ['==', ['geometry-type'], place === 'line' ? 'LineString' : 'Point'],
        layout: { 'text-field': NAME, 'text-font': ITAL, 'text-size': 13, 'symbol-placement': place, 'text-letter-spacing': 0.08 },
        paint: { 'text-color': '#8db2d4', 'text-halo-color': 'rgba(3,7,12,0.9)', 'text-halo-width': 1.4 } })),
      { id: 'road-names', type: 'symbol', source: 'omt', 'source-layer': 'transportation_name', minzoom: 14.5, filter: ['in', ['get', 'class'], ['literal', MAJOR]],
        layout: { 'text-field': NAME, 'text-font': REG, 'text-size': ['interpolate', ['linear'], ['zoom'], 14.5, 11, 18, 14], 'symbol-placement': 'line', 'text-max-angle': 30, 'text-padding': 6 },
        paint: { 'text-color': '#d4dbe5', 'text-halo-color': '#070a10', 'text-halo-width': 1.6 } },
      { id: 'road-names-minor', type: 'symbol', source: 'omt', 'source-layer': 'transportation_name', minzoom: 15, layout: { visibility: 'none', 'text-field': NAME, 'text-font': REG, 'text-size': 11.5, 'symbol-placement': 'line', 'text-max-angle': 30, 'text-padding': 4 },
        filter: ['in', ['get', 'class'], ['literal', ['tertiary', 'minor', 'service', 'pedestrian']]], paint: { 'text-color': '#aab4c2', 'text-halo-color': '#070a10', 'text-halo-width': 1.4 } },
      { id: 'pois', type: 'symbol', source: 'omt', 'source-layer': 'poi', minzoom: 15.5, filter: ['all', ['has', 'name'], ['<=', ['get', 'rank'], 18]],
        layout: { visibility: 'none', 'text-field': NAME, 'text-font': REG, 'text-size': 11.5, 'text-max-width': 8 }, paint: { 'text-color': '#c9d1dc', 'text-halo-color': '#070a10', 'text-halo-width': 1.4 } },
      { id: 'mark-dots', type: 'circle', source: 'marks', minzoom: 12.5, paint: { 'circle-radius': 4, 'circle-color': '#ffd9a0', 'circle-stroke-color': '#0a0e14', 'circle-stroke-width': 1.5 } },
      { id: 'marks', type: 'symbol', source: 'marks', minzoom: 12.5,
        layout: { 'text-field': ['get', 'name'], 'text-font': BOLD, 'text-size': 13, 'text-anchor': 'top', 'text-offset': [0, 0.7], 'text-max-width': 9 },
        paint: { 'text-color': '#ffffff', 'text-halo-color': 'rgba(5,8,13,0.95)', 'text-halo-width': 1.8 } },
      { id: 'place-local', type: 'symbol', source: 'omt', 'source-layer': 'place', minzoom: 12, maxzoom: 15.5, filter: ['in', ['get', 'class'], ['literal', ['suburb', 'quarter']]],
        layout: { 'text-field': NAME, 'text-font': BOLD, 'text-size': ['interpolate', ['linear'], ['zoom'], 12, 11, 15, 13], 'text-transform': 'uppercase', 'text-letter-spacing': 0.12, 'text-max-width': 8 },
        paint: { 'text-color': '#a3aebd', 'text-halo-color': 'rgba(5,8,13,0.9)', 'text-halo-width': 1.4 } },
      { id: 'places', type: 'symbol', source: 'omt', 'source-layer': 'place', minzoom: 3.5, maxzoom: 13, filter: ['in', ['get', 'class'], ['literal', ['city', 'town']]],
        layout: { 'text-field': NAME, 'text-font': BOLD, 'text-size': ['interpolate', ['linear'], ['zoom'], 4, 11, 10, 15, 13, 18] },
        paint: { 'text-color': '#f4f7fb', 'text-halo-color': 'rgba(0,0,0,0.75)', 'text-halo-width': 1.4 } },
      { id: 'countries', type: 'symbol', source: 'omt', 'source-layer': 'place', minzoom: 2.6, maxzoom: 6, filter: ['==', ['get', 'class'], 'country'],
        layout: { 'text-field': NAME, 'text-font': BOLD, 'text-size': 11, 'text-transform': 'uppercase', 'text-letter-spacing': 0.2 },
        paint: { 'text-color': 'rgba(255,255,255,0.92)', 'text-halo-color': 'rgba(0,0,0,0.6)', 'text-halo-width': 1.2 } },
    ],
  };
}

/* The three.js layer drawn inside MapLibre's own WebGL context. */
let renderer;
const camera = new THREE.Camera();
const tmpM = new THREE.Matrix4(), inv = new THREE.Matrix4();
const _eye = new THREE.Vector4();
let clock = 0;
const layer = {
  id: 'world3d', type: 'custom', renderingMode: '3d',
  onAdd(m, gl) {
    renderer = new THREE.WebGLRenderer({ canvas: m.getCanvas(), context: gl, antialias: true });
    renderer.autoClear = false;
  },
  render(gl, args) {
    if (map.getZoom() < 12) return;
    const main = tmpM.fromArray(args.defaultProjectionData.mainMatrix);
    const tr = map.transform, cll = tr.getCameraLngLat(), scale = gl.drawingBufferHeight * 1.5;
    for (const A of Object.values(areas)) {
      if (!A.ready) continue;
      const [cx, cz] = A.llToLocal([cll.lng, cll.lat]);
      if (cx * cx + cz * cz > (A.r * 2.4) ** 2) continue;
      A.u.uScale.value = scale; A.u.uTime.value = clock;
      A.matrix.fromArray(tr.getMatrixForModel(A.ll, A.alt));
      A.mvp.multiplyMatrices(main, A.matrix);
      camera.projectionMatrix.copy(A.mvp);
      camera.projectionMatrixInverse.copy(inv.copy(A.mvp).invert());
      // The eye is the one point the projection sends to w = 0 (getCameraAltitude is NaN on the globe).
      _eye.set(0, 0, 1, 0).applyMatrix4(inv);
      A.cam.set(_eye.x / _eye.w, _eye.y / _eye.w, _eye.z / _eye.w);
      renderer.resetState();
      renderer.render(A.scene, camera);
    }
  },
};
const _a = new THREE.Vector4();
// Project a point in an area's local frame to screen pixels (for labels). Returns null when behind the camera.
export function toScreen(areaKey, p) {
  const A = areas[areaKey];
  if (!A?.ready) return null;
  _a.set(p.x, p.y, p.z, 1).applyMatrix4(A.mvp);
  if (_a.w <= 0) return null;
  return [(_a.x / _a.w * 0.5 + 0.5) * innerWidth, (-_a.y / _a.w * 0.5 + 0.5) * innerHeight];
}

/* ============================================================
   Start, and preload every chapter behind the loading screen
   ============================================================ */
const lives = {};
export async function start(container, onProgress = () => {}) {
  map = new ML.Map({
    container, style: style(), attributionControl: { compact: true },
    center: [80, 24], zoom: 1.5, maxPitch: 82, interactive: true, centerClampedToGround: false,
    pixelRatio: Math.min(devicePixelRatio || 1, innerWidth > 1600 ? 1.25 : 1.5), maxTileCacheSize: 1600,
    canvasContextAttributes: { antialias: true }, fadeDuration: 0, renderWorldCopies: false,
  });
  map.on('error', (e) => console.warn('map:', e.error?.message || e.error));
  ['dragPan', 'scrollZoom', 'dragRotate', 'touchZoomRotate', 'keyboard', 'doubleClickZoom', 'boxZoom', 'touchPitch'].forEach((h) => map[h].disable());
  await new Promise((res) => map.once('load', res));
  if (small) map.getContainer().querySelector('.maplibregl-ctrl-attrib')?.classList.remove('maplibregl-compact-show');   // credits stay one tap away
  // ponytail: MapLibre 5 throws "Out of range source coordinates for DEM" when a marker or popup sits where
  // terrain is not loaded yet, which kills the render loop; fall back to sea level there. Drop when fixed upstream.
  const T = map.terrain;
  if (T) { const f = T.getElevationForLngLatZoom.bind(T); T.getElevationForLngLatZoom = (...a) => { try { return f(...a); } catch { return 0; } }; }
  onProgress(0.08, 'Reading the terrain');
  map.addLayer(layer, 'life-casing');
  await Promise.all(Object.entries(areas).map(async ([k, A]) => {
    await loadArea(A);
    if (k === 'tcs') buildTCS(A);
    if (k === 'howrah') buildHowrah(A);
    if (k === 'bristol') { buildClifton(A); buildWills(A); buildWMB(A); buildMajestic(A); buildResearch(A); }
    lives[k] = new Life(A);
    A.ready = true;
  }));
  ready = true;
  addPins();
  // A slow connection may have skipped a city while loading: light it up once its tiles arrive.
  map.on('idle', () => {
    if (!warmDone || exploring || map.getZoom() < 14.5) return;
    const c = map.getCenter();
    for (const [k, A] of Object.entries(areas)) {
      const [x, z] = A.llToLocal([c.lng, c.lat]), L = lives[k];
      if (x * x + z * z > A.r * A.r || L.bld.length > 60 || (L.tries = (L.tries || 0) + 1) > 2) continue;
      L.collect(map, [c.lng, c.lat], A.r * 0.8); L.build();
    }
  });
  map.on('click', (e) => {
    if (!exploring) return;
    const f = map.queryRenderedFeatures(e.point, { layers: ['pois', 'marks', 'place-local', 'road-names', 'road-names-minor', 'buildings'] })
      .find((x) => x.properties.name || x.layer.id === 'buildings');
    if (!f) return;
    const p = f.properties, name = p['name:en'] || p.name_en || p.name;
    const kind = /road-names/.test(f.layer.id) ? 'Street' : f.layer.id === 'place-local' ? 'Area' : f.layer.id === 'marks' ? 'Landmark' : f.layer.id === 'buildings' ? `Building · about ${Math.round(p.render_height ?? 6)} m tall` : (p.subclass || p.class || 'Place').replace(/_/g, ' ');
    const ll = [e.lngLat.lng, e.lngLat.lat];
    inspect?.remove();
    inspect = new ML.Popup({ offset: 10, maxWidth: '300px', className: 'pop-wrap', focusAfterOpen: false })
      .setLngLat(e.lngLat).setDOMContent(card({ title: name || 'Building', sub: kind[0].toUpperCase() + kind.slice(1), links: placeLinks(ll) })).addTo(map);
  });
  return map;
}

let warmAbort = false, warmDone = false;
export const abortWarmup = () => { warmAbort = true; };
const nextFrame = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
async function settleTiles(ms) {
  await nextFrame();
  const t0 = performance.now();
  while (!map.areTilesLoaded() && performance.now() - t0 < ms) await new Promise((r) => setTimeout(r, 120));
}
// Visit every place the story goes, so its tiles and night lights are ready before the visitor arrives.
export async function warmup(onProgress = () => {}) {
  if (!ready) return;
  const view = (center, zoom, pitch = 0, bearing = 0) => ({ center, zoom, pitch, bearing, elev: groundLL(center), pad: NOPAD });
  const at = (key) => { const i = idx(key); return i >= 0 ? target(i) : null; };
  const stops = [
    ['The Earth', target(0)],
    ['India', view([86, 23], 5.5)],
    ['Kolkata', view(LL.tcs, 11.5)],
    ['TCS Delta Park', at('tcs'), 'tcs', LL.tcs, 1100],
    ['A floor of the tower', at('floor-4')],
    ['Howrah Bridge', view(LL.howrah, 16.3, 62, 20), 'howrah', LL.howrah, 700],
    ['Across the world', view([35, 40], 2.6)],
    ['The UK', view([-2.6, 51.45], 6)],
    ['Bristol', view([-2.6, 51.45], 11.5)],
    ['Clifton Suspension Bridge', at('clifton'), 'bristol', LL.clifton, 1000],
    ['University of Bristol', at('uni'), 'bristol', LL.wills, 900],
    ['Queen Square', at('r3'), 'bristol', LL.square, 900],
    ['The harbour', at('rest') || view([-2.6, 51.4505], 15.1, 70, -78), 'bristol', [-2.6, 51.4505], 900],
  ].filter((s) => s[1]);
  for (let i = 0; i < stops.length && !warmAbort; i++) {
    const [label, c, area, ll, R] = stops[i];
    onProgress(0.12 + (i / stops.length) * 0.8, label);
    map.jumpTo({ center: c.center, zoom: c.zoom, pitch: c.pitch, bearing: c.bearing, elevation: c.elev, padding: c.pad });
    await settleTiles(area ? 7000 : 4000);
    if (area) lives[area].collect(map, ll, R);
  }
  onProgress(0.95, 'Switching on the lights');
  await nextFrame();
  Object.values(lives).forEach((l) => l.build());
  window.__life = Object.fromEntries(Object.entries(lives).map(([k, l]) => [k, l.counts]));
  cur = null; applied = null; warmDone = true;
  show(stage, { instant: true });
  if (!warmAbort) await settleTiles(4000);
}

/* Called every frame by the page with the smoothed stage position s. */
let lastLife = -1, lastS = -1, lastT = 0, floorA = 0, floorK = -1, dimA = 0;
let horizonFill = '';
export function update(s, time) {
  const fill = map && ready && map.getZoom() > 8 ? '#c98a66' : '';
  if (fill !== horizonFill) { horizonFill = fill; map.getContainer().style.background = fill; }
  if (!map || !ready) return {};
  const dt = Math.min(Math.max(time - lastT, 0), 0.1); lastT = time; clock = time;
  camStep(dt, time);
  lastS = s;
  if (!reduce) map.triggerRepaint();

  // Night life ticks in the area the camera is in.
  const c = map.getCenter(), here = new Set();
  for (const [k, A] of Object.entries(areas)) {
    if (!A.ready || map.getZoom() < 12) continue;
    const [x, z] = A.llToLocal([c.lng, c.lat]);
    if (x * x + z * z > (A.r * 2.4) ** 2) continue;
    here.add(k);
    lives[k]?.tick(reduce ? 0 : time);
    A.deckCars?.tick(reduce ? 0 : time);
  }

  // My path from Kolkata to Bristol, drawn as the camera flies it.
  const fromI = Math.max(idx('floor-8'), idx('tcs'));
  const key = Math.round(clamp01(s - fromI) * 260);
  if (key !== lastLife) { lastLife = key; map.getSource('life')?.setData(line(lifePath.slice(0, Math.max(1, key + 1)))); }
  me?.getElement().classList.toggle('is-on', s < 0.45 && !exploring && !attractOn);

  // The tower: the floor in the story lights up; the rest dim while we ride the lift.
  const stageNow = Math.round(s), keyNow = keys[stageNow] || '', fl = /^floor-(\d)$/.exec(keyNow);
  const near = clamp01(1 - Math.abs(s - stageNow) * 2.2);
  const T = areas.tcs.tower;
  if (T) {
    if (fl) floorK = +fl[1];
    floorA = fl ? near : Math.max(0, floorA - dt * 2);
    dimA += ((fl ? 1 : 0) - dimA) * (1 - Math.exp(-dt * 3));
    T.facade.uniforms.uActive.value = floorA > 0.05 ? floorK : -1;
    T.facade.uniforms.uDim.value = dimA;
    T.beacon.material.uniforms.uGain.value = (Math.sin(time * 3.2) > 0.2 ? 1 : 0.08);
  }

  // Pins: the chapter's own, once the camera has arrived; any nearby while exploring.
  pins.forEach((pin) => {
    const on = exploring ? Math.abs(pin.ll[0] - c.lng) < 1 && Math.abs(pin.ll[1] - c.lat) < 1 : keyNow === pin.stage && near > 0.6 && !flying && !tween && performance.now() - arrived > 700;
    if (on && !pin.added) { pin.marker.addTo(map); pin.added = true; }
    if (!on && pin.added) { pin.marker.remove(); pin.added = false; }
    pin.el.classList.toggle('is-on', on);
  });

  const out = { flying };
  if (T && fl && here.has('tcs')) {
    const p = V(T.c[0] + T.n[0] * (T.reach + 2), T.floorY(floorK) + 1, T.c[1] + T.n[1] * (T.reach + 2));
    out.floor = { p, a: near, k: floorK };
  }

  /* Research choreography, in Queen Square */
  const R = areas.bristol.research, r = s - (idx('r1') - 1);
  if (!R || idx('r1') < 0) return out;
  const siteA = span(r, 0.45, 1) * (1 - span(r, 3.6, 4.6) * 0.6);
  R.site.glass.opacity = siteA * 0.45;
  R.site.edges.material.opacity = siteA;
  R.site.plot.material.opacity = siteA * 0.3;
  const legP = [span(r, 0.55, 1.05), span(r, 1.1, 2.0), span(r, 2.1, 3.0)];
  const { legs, trails, trailMat, orb } = R.req;
  legP.forEach((pp, n) => trails[n].geometry.setDrawRange(0, Math.min(Math.floor(pp * 160) * 48, trails[n].geometry.index.count)));
  const rl = legP[2] > 0 ? 2 : legP[1] > 0 ? 1 : 0;
  legs[rl].getPointAt(ease(legP[rl]), orb.position);
  const orbA = span(r, 0.5, 0.7) * (1 - span(r, 3.0, 3.25));
  orb.scale.setScalar(Math.max(orbA, 0.001));
  trailMat.opacity = 0.9 * (1 - span(r, 4.2, 5) * 0.7);
  const think = span(r, 2.5, 3.0) * (1 - span(r, 3.6, 4.4) * 0.7);
  R.tower.ringMat.emissiveIntensity = think * 1.2;
  R.tower.crownMat.emissiveIntensity = think * 1.1 + legP[2] * 0.3;
  R.tower.rings.forEach((ring, n) => {
    ring.rotation.z = (reduce ? 0 : time) * (0.1 + n * 0.03) * (n % 2 ? 1 : -1);
    ring.position.y = R.tower.base + 14 + n * 10 + (reduce ? 0 : Math.sin(time * 0.8 + n) * think * 1.5);
  });
  const retrieve = Math.round(span(r, 1.6, 2.0) * (1 - span(r, 4.2, 5) * 0.6) * 10) / 10;
  const audit = span(r, 3.05, 3.95), flash = new Array(STACKS).fill(0);
  R.claims.forEach((cl) => {
    const t = clamp01((audit - cl.delay) / 0.55);
    cl.mesh.visible = t > 0 && r < 4.9;
    if (!cl.mesh.visible) return;
    if (cl.ok) {
      cl.curve.getPoint(ease(t), cl.mesh.position);
      cl.mesh.material.color.lerpColors(C.blue, C.green, t); cl.mesh.material.emissive.copy(cl.mesh.material.color);
      cl.mesh.material.opacity = 1;
      if (t >= 1) flash[cl.stack] = 1;
    } else {
      cl.curve.getPoint(ease(Math.min(t, 0.62)), cl.mesh.position);
      cl.mesh.material.color.lerpColors(C.blue, C.coral, Math.min(t * 1.6, 1)); cl.mesh.material.emissive.copy(cl.mesh.material.color);
      cl.mesh.material.opacity = 1 - span(t, 0.8, 1) * 0.5;
      cl.mesh.position.y -= span(t, 0.62, 1) * 8;
    }
  });
  const green = r < 4.4 ? 1 : 0.5, lib = R.lib, key2 = `${retrieve}|${flash.join('')}|${green}`;
  if (key2 !== lib.key) {
    lib.key = key2;
    const col = new THREE.Color();
    for (let i = 0; i < lib.base.length; i++) {
      col.copy(lib.base[i]);
      if (lib.hit[i]) col.lerp(C.blue, retrieve * 0.85);
      if (flash[lib.stackOf[i]] && lib.nearTop[i]) col.lerp(C.green, 0.85 * green);
      lib.stacks.setColorAt(i, col);
    }
    lib.stacks.instanceColor.needsUpdate = true;
  }
  return { ...out, orb: orb.position, orbA, labels: { site: R.site.label, lib: R.lib.label, model: R.tower.label } };
}

let exploring = false;
export const explorer = (v) => { if (v !== undefined) exploring = v; return exploring; };
export const getMap = () => map;
export const isFlying = () => flying || !!tween;
export const stageCount = () => keys.length;

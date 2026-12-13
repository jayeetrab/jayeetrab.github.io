import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';
import { sound } from './audio.js';
import * as W from './world.js';

window.__ready = true;
gsap.registerPlugin(ScrollTrigger);
if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
scrollTo(0, 0);

const $ = (q) => document.querySelector(q);
const root = document.documentElement;
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const gate = $('.gate'), gateText = $('.gate-text'), gatePct = $('.gate-pct');
let loadP = 0;
const setLoad = (p, text) => {
  loadP = Math.max(loadP, p);
  gate.style.setProperty('--p', loadP.toFixed(3));     // "Scroll to begin" fills as the world loads
  gatePct.textContent = `${Math.round(loadP * 100)}%`;
  if (text) gateText.textContent = text;
};

/* Chapters: the hero, then every .step section in order, then the rest of the page. */
const steps = [...document.querySelectorAll('.step')];
const STAGES = steps.length;
const sections = [$('#top'), ...steps];
const keys = ['hero', ...steps.map((el) => el.dataset.shot), 'rest'];
W.setStages(keys, [0, ...steps.map((el) => (el.classList.contains('step-right') ? 1 : -1)), 0]);
const stageOf = (id) => sections.findIndex((el) => el.id === id);
const R1 = keys.indexOf('r1');

const state = { s: 0, target: 0 };
const clamp01 = (x) => Math.min(Math.max(x, 0), 1);
const span = (x, a, b) => clamp01((x - a) / (b - a));
const bell = (x, c, w) => clamp01(1 - Math.abs(x - c) / w);

const cards = steps.map((el) => el.querySelector('.caption'));
const heroCopy = [...document.querySelectorAll('.hero-copy, .scroll-hint, .hero-shade')];

// Guidance: every chapter ends with a button that names where it goes next.
sections.forEach((sec) => {
  const host = sec.querySelector('.caption, .hero-row');
  if (!host || !sec.dataset.cue) return;
  const p = document.createElement('p'); p.className = 'cue';
  const b = document.createElement('button'); b.type = 'button'; b.className = 'cue-next';
  b.innerHTML = '<span></span><i aria-hidden="true"></i>';
  b.firstChild.textContent = sec.dataset.cue;
  b.addEventListener('click', () => { sound.start(); step(1); });
  const hint = document.createElement('span'); hint.className = 'cue-hint'; hint.textContent = 'or scroll';
  p.append(b, hint);
  if (sec.dataset.shot === 'tcs' || sec.classList.contains('floor')) {
    const skip = document.createElement('button'); skip.type = 'button'; skip.className = 'skip'; skip.textContent = 'Skip to Bristol';
    skip.addEventListener('click', () => { sound.start(); goToStage('about-2'); });
    p.append(skip); hint.remove();
  }
  host.append(p);
});

// The lift buttons ride straight to a floor.
document.querySelectorAll('.lift [data-floor]').forEach((b) => b.addEventListener('click', () => goToStage(`floor-${b.dataset.floor}`)));



// Big place names for Bristol fade in with their chapter.
const places = [...document.querySelectorAll('.place')].map((el) => ({ el, key: el.dataset.place }));

const tags = {
  orb: $('.tag-orb'), orbText: $('.tag-orb .tag-text'), site: $('.tag-site'), lib: $('.tag-lib'), model: $('.tag-model'),
  floor: $('.tag-floor'), floorNo: $('.tag-floor b'), floorText: $('.tag-floor .tag-text'),
};
const lift = [...document.querySelectorAll('.lift li')].reverse();     // lift[0] is floor 1
function placeAt(el, xy, alpha, dy = -34) {
  const vis = xy && alpha > 0.01 && xy[0] > -50 && xy[0] < innerWidth + 50 && xy[1] > -50 && xy[1] < innerHeight + 50;
  el.style.opacity = vis ? alpha : 0;
  if (vis) el.style.transform = `translate(${Math.min(Math.max(xy[0], 90), innerWidth - 90).toFixed(1)}px, ${Math.max(xy[1] + dy, 120).toFixed(1)}px) translate(-50%, -100%)`;
}

/* ============================================================
   The world: start the map, then visit every chapter behind the loading screen
   ============================================================ */
let worldOK = false, warmed = false;
const worldStart = W.start($('#world'), setLoad)
  .then(() => { worldOK = true; return W.warmup(setLoad); })
  .then(() => { warmed = true; W.show(Math.round(state.target), { instant: true }); lastShown = Math.round(state.target); })
  .catch((err) => { console.warn('3D map unavailable:', err); root.classList.add('no-webgl'); });

let lastShown = 0, jumpTo = null;     // jumpTo: the chapter a long jump is heading for (others stay hidden on the way)
gsap.ticker.add((time, deltaMs) => {
  const dt = Math.min(deltaMs / 1000, 0.1);
  const k = reduce ? 1 : 1 - Math.exp(-dt * 3.2);
  state.s += (state.target - state.s) * k;
  const s = state.s, r = s - (R1 - 1);

  // A chapter reached any other way (scrollbar, anchors) flies the camera there too.
  const want = Math.min(Math.max(Math.round(state.target), 0), STAGES + 1);
  if (warmed && want !== lastShown && !animating && !W.explorer()) { W.show(want); lastShown = want; }

  cards.forEach((el, n) => {
    const d = s - (n + 1), a = jumpTo !== null && n + 1 !== jumpTo ? 0 : clamp01((0.46 - Math.abs(d)) / 0.2);   // a long jump skips the cards it passes
    if (el._a === a) return;
    el._a = a;
    el.style.opacity = a;
    el.style.visibility = a > 0.01 ? 'visible' : 'hidden';
    el.style.transform = reduce ? '' : `translateY(${(-d * 48).toFixed(1)}px)`;
  });
  const ha = 1 - span(s, 0.15, 0.6);
  if (heroCopy[0]._a !== ha) heroCopy.forEach((el) => { el._a = ha; el.style.opacity = ha; el.style.visibility = ha > 0.01 ? 'visible' : 'hidden'; });
  if (!warmed) return;

  // On the intro the globe sits to the right of my name; it glides back to centre as the story starts.
  const shift = 0;
  const worldEl = W.getMap().getCanvasContainer();     // canvas and markers move; the map credits stay put
  if (worldEl._shift !== shift) { worldEl._shift = shift; worldEl.style.transform = shift ? `translateX(${shift.toFixed(1)}px)` : ''; }

  const out = W.update(s, time, dt);
  places.forEach((p) => {
    const i = keys.indexOf(p.key), a = i < 0 || W.explorer() || W.isFlying() ? 0 : clamp01((0.42 - Math.abs(s - i)) / 0.18);
    if (p.el._a === a) return;
    p.el._a = a; p.el.style.opacity = a; p.el.style.visibility = a > 0.01 ? 'visible' : 'hidden';
    p.el.style.transform = reduce ? '' : `translateY(${((s - i) * -40).toFixed(1)}px)`;
  });

  /* The lift: which floor of the TCS tower we are on. */
  const fk = out.floor?.k ?? 0, inTower = keys[Math.round(s)] === 'tcs' || !!out.floor;
  lift.forEach((li, n) => { li.classList.toggle('is-on', n + 1 === fk); li.classList.toggle('is-past', n + 1 < fk); });
  $('.lift').classList.toggle('is-on', inTower && !W.explorer());
  if (out.floor) {
    if (tags.floorNo.textContent !== `Floor ${fk}`) { tags.floorNo.textContent = `Floor ${fk}`; tags.floorText.textContent = $(`#floor-${fk} h2`)?.textContent ?? ''; }
    placeAt(tags.floor, W.toScreen('tcs', out.floor.p), out.floor.a * (W.isFlying() ? 0 : 1), -8);
  } else tags.floor.style.opacity = 0;

  /* Research labels, attached to the scene in Queen Square. */
  if (out.labels && jumpTo === null) {
    const orbText = r < 1.1 ? 'a planning question' : r < 2.1 ? 'searching 12 documents' : 'drafting the answer';
    if (tags.orbText.textContent !== orbText) tags.orbText.textContent = orbText;
    placeAt(tags.orb, W.toScreen('bristol', out.orb), out.orbA * span(r, 1.3, 1.6) * (1 - span(r, 2.85, 3.0)), -26);
    placeAt(tags.site, W.toScreen('bristol', out.labels.site), bell(r, 1, 0.45));
    placeAt(tags.lib, W.toScreen('bristol', out.labels.lib), bell(r, 2, 0.45));
    placeAt(tags.model, W.toScreen('bristol', out.labels.model), bell(r, 3, 0.45));
  }
});

/* ============================================================
   Scroll: one gesture moves exactly one chapter
   ============================================================ */
let lenis;
if (!reduce) {
  lenis = new Lenis({ lerp: 0.1, anchors: false });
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

const entered = () => root.classList.contains('entered') && !document.querySelector('dialog[open]');     // a popup pauses the journey
let animating = false, blocked = false, lastWheel = 0, safety, goingTo = -1;
function goTo(y, stage) {
  animating = true; goingTo = stage;
  jumpTo = Math.abs(stage - state.s) > 1.2 ? stage : null;
  if (stage <= STAGES) setDeep(false);
  const dur = Math.max(1.4, W.flightTime(lastShown, stage));
  if (warmed) { W.show(stage); lastShown = stage; setTop(false); }
  clearTimeout(safety); safety = setTimeout(() => { animating = false; jumpTo = null; }, dur * 1000 + 400);
  const done = () => { animating = false; jumpTo = null; };
  if (lenis) lenis.scrollTo(y, { duration: dur, easing: (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2), lock: true, force: true, onComplete: done });
  else { scrollTo(0, y); done(); }
}
const workTop = () => $('#work').getBoundingClientRect().top + scrollY - 88;
const inZone = (dir) => { const y = scrollY, last = STAGES * chapterH(); return dir > 0 ? y < last + 4 : y > 2 && y <= last + 4; };
function step(dir) {
  if (animating) return;
  const h = chapterH(), y = scrollY;
  if (dir > 0 && y >= STAGES * h - 4) return goTo(workTop(), STAGES + 1);
  const n = Math.min(Math.max(dir > 0 ? Math.floor(y / h + 0.02) + 1 : Math.ceil(y / h - 0.02) - 1, 0), STAGES);
  goTo(n * h, n);
}
// The terminal, the route and in-page links fly the visitor to a chapter (by number or section id).
function goToStage(n) {
  const i = typeof n === 'string' ? stageOf(n) : n;
  if (i < 0 || i > STAGES) return false;
  if (W.explorer()) setExplore(false);
  goTo(i * chapterH(), i);
  return true;
}
window.__goToStage = goToStage;
document.addEventListener('click', (e) => {
  const a = e.target.closest?.('a[href^="#"]');
  if (!a || !entered()) return;
  const id = a.getAttribute('href').slice(1);
  if (stageOf(id) >= 0 && goToStage(id)) { e.preventDefault(); return; }
  const el = id && document.getElementById(id);
  if (!el) return;
  e.preventDefault();
  if (W.explorer()) setExplore(false);
  animating = false;
  jumpTo = lenis && state.s < STAGES + 0.5 ? STAGES + 1 : null;      // leaving the story: no chapter cards on the way down
  clearTimeout(safety); safety = setTimeout(() => { jumpTo = null; }, 2000);
  if (lenis) lenis.scrollTo(el, { offset: -88, duration: 1.6, force: true, onComplete: () => { jumpTo = null; } });
  else el.scrollIntoView();
});

addEventListener('wheel', (e) => {
  const now = performance.now(), gap = now - lastWheel;
  if (!root.classList.contains('entered')) {
    e.preventDefault(); lastWheel = now;
    if (e.deltaY > 2 && ready) { blocked = true; enter(); }
    return;
  }
  if (!entered() || W.explorer()) return;
  lastWheel = now;
  if (gap > 200) blocked = false;
  const look = state.target < STAGES + 0.6 && warmed;
  if (e.ctrlKey) { if (look) { e.preventDefault(); W.zoomBy(-e.deltaY * 0.012, true); } return; }   // trackpad pinch
  if (look && Math.abs(e.deltaX) > Math.abs(e.deltaY) * 1.2) { e.preventDefault(); e.stopImmediatePropagation(); W.orbit(-e.deltaX * 0.15, 0); return; }
  const dir = Math.sign(e.deltaY);
  if (!dir || !inZone(dir)) return;
  e.preventDefault(); e.stopImmediatePropagation();
  if (animating || blocked || Math.abs(e.deltaY) < 2) return;
  blocked = true; step(dir);
}, { passive: false, capture: true });

addEventListener('keydown', (e) => {
  const t = e.target instanceof Element ? e.target : document.body;
  if (!entered() || W.explorer() || t.closest('input, textarea, select, [contenteditable]')) return;
  const space = e.key === ' ' && !t.closest('button, a');
  const dir = ['ArrowDown', 'PageDown'].includes(e.key) || (space && !e.shiftKey) ? 1 : ['ArrowUp', 'PageUp'].includes(e.key) || (space && e.shiftKey) ? -1 : 0;
  if (!dir || !inZone(dir)) return;
  e.preventDefault();
  step(dir);
}, { capture: true });

// Scrollbar drags that stop between chapters settle on the nearest one.
let idle;
addEventListener('scroll', () => {
  clearTimeout(idle);
  idle = setTimeout(() => {
    const h = chapterH(), y = scrollY, n = Math.round(y / h);
    if (!animating && entered() && !W.explorer() && y < STAGES * h - 4 && Math.abs(y - n * h) > 3) goTo(n * h, n);
  }, 220);
}, { passive: true });

/* ---------- Look around: drag to orbit, pinch or buttons to zoom, swipe to step on touch ---------- */
const pointers = new Map();
let gesture = null;
const lookable = (t) => t instanceof Element && !t.closest('a, button, input, textarea, .caption, .rail, .sound-note, .idle-hint, .route, .look, .finder, .deck, .contact, .gate, .lift, .place, dialog, .guide-dock, .pin, .me-pin, .maplibregl-popup, .maplibregl-ctrl');
addEventListener('pointerdown', (e) => {
  if (!entered() || !warmed || W.explorer() || state.target > STAGES + 0.6 || !lookable(e.target) || (e.pointerType === 'mouse' && e.button !== 0)) return;
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY });
  if (pointers.size === 2) { const [a, b] = [...pointers.values()]; gesture = { mode: 'pinch', d: Math.max(Math.hypot(a.x - b.x, a.y - b.y), 1), z: W.zoomOffset() }; }
  else gesture = { mode: e.pointerType === 'mouse' ? 'orbit' : null };
});
addEventListener('pointermove', (e) => {
  const p = pointers.get(e.pointerId);
  if (!p || !gesture) return;
  const dx = e.clientX - p.x, dy = e.clientY - p.y;
  p.x = e.clientX; p.y = e.clientY;
  if (gesture.mode === 'pinch') {
    const [a, b] = [...pointers.values()];
    W.setZoomOffset(gesture.z + Math.log2(Math.max(Math.hypot(a.x - b.x, a.y - b.y), 1) / gesture.d));
    return;
  }
  if (!gesture.mode) {                     // touch: horizontal drags orbit, vertical swipes change chapter
    const tx = e.clientX - p.x0, ty = e.clientY - p.y0;
    if (Math.hypot(tx, ty) < 10) return;
    gesture.mode = Math.abs(tx) > Math.abs(ty) ? 'orbit' : 'swipe';
  }
  if (gesture.mode === 'orbit') {
    root.classList.add('is-dragging');
    W.orbit(-dx * 0.25, -dy * 0.18);
  }
});
const endPointer = (e) => {
  const p = pointers.get(e.pointerId);
  if (!p) return;
  pointers.delete(e.pointerId);
  if (gesture?.mode === 'swipe' && pointers.size === 0) {
    const ty = e.clientY - p.y0;
    if (Math.abs(ty) > 40) { const dir = ty < 0 ? 1 : -1; if (inZone(dir)) step(dir); }
  }
  if (pointers.size === 0) { gesture = null; root.classList.remove('is-dragging'); }
};
addEventListener('pointerup', endPointer);
addEventListener('pointercancel', endPointer);
addEventListener('dblclick', (e) => { if (lookable(e.target) && !W.explorer()) W.resetView(); });
let gestureZ = 0;   // Safari trackpad pinch
addEventListener('gesturestart', (e) => { e.preventDefault(); gestureZ = W.zoomOffset(); });
addEventListener('gesturechange', (e) => { e.preventDefault(); if (warmed && !W.explorer() && state.target < STAGES + 0.6) W.setZoomOffset(gestureZ + Math.log2(e.scale)); });

const look = $('.look');
let topOn = false;
function setTop(on) {
  topOn = on;
  look.querySelector('[data-view="top"]').setAttribute('aria-pressed', String(on));
}
look.addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b || !warmed) return;
  const v = b.dataset.view;
  if (v === 'in' || v === 'out') W.zoomBy(v === 'in' ? 0.6 : -0.6);
  if (v === 'top') { setTop(!topOn); W.topView(topOn); }
  if (v === 'reset') { setTop(false); W.resetView(); }
  if (v === 'explore') setExplore(!W.explorer());
});
function setExplore(on) {
  W.explorer(on); W.explore(on);
  root.classList.toggle('is-exploring', on);
  const b = look.querySelector('[data-view="explore"]');
  b.setAttribute('aria-pressed', String(on));
  b.querySelector('.look-explore-t').textContent = on ? 'Back to the story' : 'Search Bristol in 3D';
  b.classList.toggle('is-on', on);
  lenis?.[on ? 'stop' : 'start']();
  finder.hidden = !on;
  if (!on) setTop(false);
  else if (!matchMedia('(pointer: coarse)').matches) setTimeout(() => finderQ.focus({ preventScroll: true }), 300);
}

/* ---------- Explore: search any street or place, pick map layers ---------- */
const finder = $('.finder'), finderQ = $('#finder-q'), finderList = $('.finder-results');
let searchT, searchN = 0, results = [];
function renderResults(list, note) {
  results = list;
  finderList.replaceChildren(...list.map((r, i) => {
    const li = document.createElement('li'), b = document.createElement('button');
    b.type = 'button'; b.dataset.i = i; b.setAttribute('role', 'option');
    const t = document.createElement('b'); t.textContent = r.name;
    const sub = document.createElement('span'); sub.textContent = [r.kind, r.sub].filter(Boolean).join(', ');
    b.append(t, sub); li.append(b); return li;
  }));
  if (note) { const li = document.createElement('li'); li.className = 'finder-note'; li.textContent = note; finderList.append(li); }
}
finderQ.addEventListener('input', () => {
  clearTimeout(searchT);
  const q = finderQ.value.trim();
  if (q.length < 3) { renderResults([]); return; }
  searchT = setTimeout(async () => {
    const n = ++searchN;
    try { const list = await W.search(q); if (n === searchN) renderResults(list, list.length ? '' : 'Nothing in Bristol by that name. Try a street, shop or landmark.'); }
    catch { if (n === searchN) renderResults([], 'Search is unavailable right now. You can still drag and zoom the map.'); }
  }, 300);
});
$('.finder-form').addEventListener('submit', (e) => { e.preventDefault(); if (results[0]) pick(0); });
finderList.addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) pick(+b.dataset.i); });
function pick(i) { W.goToPlace(results[i]); finderQ.value = results[i].name; renderResults([]); }
finder.addEventListener('change', (e) => {
  const l = e.target.dataset.layer, on = e.target.checked;
  if (l === 'satellite') W.setSatellite(on);
  if (l === 'buildings') W.setBuildings(on);
  if (l === 'labels') W.setLabels(on);
});
window.__find = async (q) => { if (!W.explorer()) setExplore(true); const list = await W.search(q, 1); if (list[0]) { finderQ.value = list[0].name; W.goToPlace(list[0]); } return list[0]; };
window.__explore = setExplore;
async function flyToSearch(q) {
  if (!q || !warmed) return;
  sound.start();
  const r = await window.__find(q).catch(() => null);
  if (!r) { finderQ.value = q; finderQ.dispatchEvent(new Event('input')); }
}
document.querySelectorAll('[data-search]').forEach((b) => b.addEventListener('click', () => flyToSearch(b.dataset.search)));
$('.explore-form')?.addEventListener('submit', (e) => { e.preventDefault(); flyToSearch($('#explore-q').value.trim()); });
window.__world = W;
document.querySelectorAll('.tcs-logo').forEach((e) => { e.innerHTML = W.TCS_SVG; });
addEventListener('keydown', (e) => { if (e.key === 'Escape' && W.explorer() && !e.target.closest?.('input')) setExplore(false); });

/* ---------- The route rail ---------- */
const route = $('.route');
const routeLinks = [...route.querySelectorAll('a')].map((a) => {
  const from = stageOf(a.hash.slice(1));
  return { a, from, to: a.dataset.to ? stageOf(a.dataset.to) : from, floor: a.querySelector('.route-floor') };
});
let lastStage = 0;
gsap.ticker.add(() => {
  const s = state.target, stage = Math.round(s);
  route.classList.toggle('is-off', s < 0.5 || s > STAGES + 0.4 || W.explorer());
  look.classList.toggle('is-off', (s > STAGES + 0.4 && !W.explorer()) || !entered() || !warmed);
  routeLinks.forEach(({ a, from, to, floor }) => {
    a.classList.toggle('is-active', stage >= from && stage <= to);
    a.classList.toggle('is-done', stage > to);
    if (floor) { const f = /^floor-(\d)$/.exec(keys[stage] || ''); const t = f ? `floor ${f[1]} of 8` : ''; if (floor.textContent !== t) floor.textContent = t; }
  });
  if (stage !== lastStage && stage >= 1 && stage <= STAGES && entered()) sound.stage(stage);
  if (stage !== lastStage) dispatchEvent(new CustomEvent('chapter', { detail: keys[stage] ?? 'rest' }));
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
toggle.addEventListener('click', () => {
  sound.start(); setSound(!sound.on);
  if (sound.on) { sound.bloom?.(); quip('Ahh, much better.'); }
  else quip('Oh. You sure?', 'Fine, enjoy the quiet. I’ll be right here if you miss it.');
});

/* The note on the landing page: a handwritten nudge to turn the sound on, with an arrow to the button. */
const note = $('.sound-note');
let noteState = 0;          // 0 not shown yet, 1 showing, 2 done
function placeNote() {
  const r = toggle.getBoundingClientRect(), W = document.documentElement.clientWidth;   // fixed "right" is measured from inside the scrollbar
  if (innerWidth < 760) { note.style.top = `${r.bottom - 8}px`; note.style.right = `${W - r.left - r.width * 0.4}px`; }   // arrow tip under the speaker; the text keeps clear of the map search button
  else { const v = toggle.querySelector('.vol').getBoundingClientRect(), rem = parseFloat(getComputedStyle(root).fontSize); note.style.top = `${r.top + r.height / 2 - 6}px`; note.style.right = `${W - (r.right - v.width - 0.7 * rem) + 2}px`; }   // just short of the speaker as it sits in the closed rail (the button's right edge doesn't move when the rail opens)
}
function showNote() {
  if (noteState || sound.on || state.target > 0.5) return;
  noteState = 1; placeNote(); note.hidden = false;
  requestAnimationFrame(() => requestAnimationFrame(() => note.classList.add('is-on')));
  toggle.classList.add('is-beckon');
}
let noteT;
function hideNote() {
  if (noteState !== 1) return;
  noteState = 2; toggle.classList.remove('is-beckon');
  note.classList.remove('is-on');
  clearTimeout(noteT); noteT = setTimeout(() => { note.hidden = true; }, 700);
}
// A short handwritten reply beside the button whenever the sound is switched (no arrow; it fades by itself)
function quip(a, b = '') {
  noteState = 2; toggle.classList.remove('is-beckon');
  note.querySelector('.sn-1').textContent = a; note.querySelector('.sn-2').textContent = b;
  note.classList.add('is-thanks'); note.classList.remove('is-on');
  placeNote(); note.hidden = false;
  clearTimeout(noteT);
  requestAnimationFrame(() => requestAnimationFrame(() => note.classList.add('is-on')));
  noteT = setTimeout(() => { note.classList.remove('is-on'); noteT = setTimeout(() => { note.hidden = true; }, 700); }, b ? 3400 : 2200);
}
addEventListener('resize', () => { if (!note.hidden) placeNote(); });

const go = $('.gate-go');
if (matchMedia('(hover: none)').matches) go.querySelectorAll('.gw-ghost, .gw-fill, .sr-only').forEach((el) => { el.textContent = 'Swipe up to begin'; });   // touch screens
let ready = false;
const fontsReady = document.fonts ? document.fonts.ready : Promise.resolve();
// A slow network never locks anyone out: after 45 s the loader stops visiting places and lets you in.
const giveUp = new Promise((r) => setTimeout(r, 45000)).then(() => W.abortWarmup());
Promise.all([fontsReady, Promise.race([worldStart, giveUp])]).then(() => setTimeout(() => {
  setLoad(1, 'Ready');
  if (warmed) W.attract(true);
  ready = true;
  root.classList.add('is-ready');
  go.disabled = false;
  go.focus({ preventScroll: true });
}, reduce ? 0 : 300));

function enter() {
  if (!ready || root.classList.contains('entered')) return;
  setSound(false);
  root.classList.add('entered');
  if (warmed) { W.attract(false); W.show(Math.round(state.target), { instant: true }); lastShown = Math.round(state.target); }
  gsap.to(go, { y: reduce ? 0 : -80, autoAlpha: 0, duration: reduce ? 0 : 0.9, ease: 'power3.in' });
  gsap.to('.gate', {
    autoAlpha: 0, duration: reduce ? 0 : 1.3, delay: reduce ? 0 : 0.3, ease: 'power2.inOut',
    onComplete: () => { root.classList.remove('is-loading'); lenis?.start(); },
  });
  if (!reduce) {
    gsap.from('.hello', { y: 24, autoAlpha: 0, duration: 1.2, ease: 'power3.out', delay: 0.55 });
    gsap.from('.name span', { yPercent: 110, autoAlpha: 0, duration: 1.6, ease: 'expo.out', stagger: 0.12, delay: 0.7 });
    gsap.from('.lede, .guide, .hero-copy .cue, .scroll-hint', { y: 30, autoAlpha: 0, duration: 1.2, ease: 'power3.out', stagger: 0.12, delay: 1.1 });
  }
  setTimeout(showNote, reduce ? 400 : 2400);
  poke();
}
gate.addEventListener('click', enter);
let touchY = null;
gate.addEventListener('touchstart', (e) => { touchY = e.touches[0].clientY; }, { passive: true });
gate.addEventListener('touchmove', (e) => { if (touchY != null && touchY - e.touches[0].clientY > 24) { touchY = null; enter(); } }, { passive: true });
addEventListener('keydown', (e) => {
  if (root.classList.contains('entered') || !ready) return;
  if (['ArrowDown', 'PageDown', ' ', 'Enter'].includes(e.key)) { e.preventDefault(); enter(); }
}, { capture: true });

/* ============================================================
   The rail: section links on the right edge, open on hover, focus or tap
   ============================================================ */
const rail = $('.rail');
const touchUI = matchMedia('(hover: none)');
rail.addEventListener('click', (e) => {
  const a = e.target.closest('a'), small = innerWidth < 760;
  if (small && e.target.closest('.rail-logo')) { e.preventDefault(); e.stopPropagation(); rail.classList.toggle('is-open'); hideNote(); return; }
  if (a && touchUI.matches && !small && !rail.classList.contains('is-open')) { e.preventDefault(); e.stopPropagation(); rail.classList.add('is-open'); return; }
  if (a) rail.classList.remove('is-open');
}, true);
addEventListener('pointerdown', (e) => { if (!e.target.closest?.('.rail')) rail.classList.remove('is-open'); });
const railLinks = [...rail.querySelectorAll('.rail-list a')].map((a) => ({ a, el: document.getElementById(a.hash.slice(1)) }));
let railY = -1, railS = -1;
function railActive() {
  if (scrollY === railY && state.target === railS) return;
  railY = scrollY; railS = state.target;
  let cur = null;
  if (state.target >= 0.5 && state.target < STAGES + 0.5) cur = railLinks[0];
  else if (state.target >= STAGES + 0.5) railLinks.slice(1).forEach((l) => { if (l.el && l.el.getBoundingClientRect().top < innerHeight * 0.45) cur = l; });
  railLinks.forEach((l) => l.a.classList.toggle('is-active', l === cur));
}

/* ============================================================
   Below the story: the same blurred tour as the loader drifts behind the page
   ============================================================ */
let deep = false;
function setDeep(on) {
  if (on === deep) return;
  deep = on;
  root.classList.toggle('is-deep', on);
  if (!warmed) return;
  if (on) W.attract(true, true);
  else { W.attract(false); if (!W.explorer()) { W.show(Math.round(state.target)); lastShown = Math.round(state.target); } }
}

/* ============================================================
   Idle: no scrolling for a while in the story shows "Scroll to continue"
   ============================================================ */
const idleHint = $('.idle-hint');
if (touchUI.matches) idleHint.querySelector('.idle-t').textContent = 'Swipe up to continue';
let idleT;
function poke() {
  idleHint.classList.remove('is-on'); root.classList.remove('is-idle');
  clearTimeout(idleT);
  idleT = setTimeout(() => {
    if (entered() && !W.explorer() && !animating && state.target < STAGES + 0.5) { idleHint.classList.add('is-on'); root.classList.add('is-idle'); }
    else poke();
  }, 6500);
}
['wheel', 'keydown', 'pointerdown', 'touchstart'].forEach((t) => addEventListener(t, () => { if (root.classList.contains('entered')) poke(); }, { passive: true, capture: true }));
addEventListener('scroll', () => { if (root.classList.contains('entered')) poke(); }, { passive: true });

gsap.ticker.add(() => {
  railActive();
  if (noteState === 1 && state.target > 0.5) hideNote();
  setDeep(root.classList.contains('entered') && warmed && state.target > STAGES + 0.5 && !W.explorer() && !(animating && goingTo <= STAGES));
});

/* ============================================================
   Copy my email, with a small celebration
   ============================================================ */
const copyBtn = $('.copy-email'), copyLive = copyBtn?.parentElement.querySelector('[role="status"]');
let copyT;
copyBtn?.addEventListener('click', async () => {
  const text = copyBtn.dataset.copy;
  try { await navigator.clipboard.writeText(text); }
  catch {
    const t = document.createElement('textarea'); t.value = text; t.setAttribute('readonly', ''); t.style.position = 'fixed'; t.style.opacity = '0';
    document.body.append(t); t.select(); document.execCommand('copy'); t.remove();
  }
  copyBtn.classList.remove('is-copied'); void copyBtn.offsetWidth; copyBtn.classList.add('is-copied');
  copyBtn.parentElement.querySelector('.email').classList.add('is-flash');
  copyLive.textContent = 'Email address copied';
  sound.tick?.(1.2);
  clearTimeout(copyT);
  copyT = setTimeout(() => { copyBtn.classList.remove('is-copied'); copyBtn.parentElement.querySelector('.email').classList.remove('is-flash'); copyLive.textContent = ''; }, 2200);
});

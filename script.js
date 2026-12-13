import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';
import { sound } from './audio.js';
import * as W from './world.js';

window.__ready = true;
gsap.registerPlugin(ScrollTrigger);

const $ = (q) => document.querySelector(q);
const root = document.documentElement;
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const gateBar = $('.gate-bar i');
const gateText = $('.gate-text');
const setLoad = (p, text) => { gateBar.style.transform = `scaleX(${p})`; if (text) gateText.textContent = text; };

const STAGES = 7;
const state = { s: 0, target: 0 };
const clamp01 = (x) => Math.min(Math.max(x, 0), 1);
const span = (x, a, b) => clamp01((x - a) / (b - a));
const bell = (x, c, w) => clamp01(1 - Math.abs(x - c) / w);

const cards = [...document.querySelectorAll('.step .caption')];
const heroCopy = [...document.querySelectorAll('.hero-copy, .scroll-hint')];
W.setSides([0, ...[...document.querySelectorAll('.step')].map((el) => (el.classList.contains('step-right') ? 1 : -1)), 0]);

const tags = {
  me: $('.tag-me'), meText: $('.tag-me .tag-text'), meOrb: $('.me-orb'),
  orb: $('.tag-orb'), orbText: $('.tag-orb .tag-text'), site: $('.tag-site'), lib: $('.tag-lib'), model: $('.tag-model'),
};
function placeAt(el, xy, alpha, dy = -34) {
  const vis = xy && alpha > 0.01 && xy[0] > -50 && xy[0] < innerWidth + 50 && xy[1] > -50 && xy[1] < innerHeight + 50;
  el.style.opacity = vis ? alpha : 0;
  if (vis) el.style.transform = `translate(${Math.min(Math.max(xy[0], 90), innerWidth - 90).toFixed(1)}px, ${Math.max(xy[1] + dy, 120).toFixed(1)}px) translate(-50%, -100%)`;
}

/* ============================================================
   The world
   ============================================================ */
let worldOK = false;
const worldStart = W.start($('#world'), setLoad).then(() => { worldOK = true; W.show(Math.round(state.target), { instant: true }); })
  .catch((err) => { console.warn('3D map unavailable:', err); root.classList.add('no-webgl'); });

let lastShown = 0;
gsap.ticker.add((time, deltaMs) => {
  const dt = Math.min(deltaMs / 1000, 0.1);
  const k = reduce ? 1 : 1 - Math.exp(-dt * 3.2);
  state.s += (state.target - state.s) * k;
  const s = state.s, r = s - 3;

  // A chapter reached any other way (scrollbar, anchors) flies the camera there too.
  const want = Math.min(Math.max(Math.round(state.target), 0), STAGES + 1);
  if (worldOK && want !== lastShown && !animating && !W.explorer()) { W.show(want); lastShown = want; }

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
  if (!worldOK) return;

  const out = W.update(s, time, dt);

  /* My light: it waits on the globe at Bhopal, then leads the camera from place to place. */
  const start = s < 0.75 ? W.project(W.LL.vit) : null, centre = W.centerScreen();
  const t = span(s, 0.05, 0.7);
  const xy = centre ? (start ? [start[0] + (centre[0] - start[0]) * t, start[1] + (centre[1] - 90 - start[1]) * t] : [centre[0], centre[1] - 90]) : null;
  const meA = (1 - span(s, 3.3, 3.8)) * (W.explorer() ? 0 : 1);
  if (xy && !reduce) xy[1] += Math.sin(time * 1.4) * 5;
  placeAt(tags.meOrb, xy, meA, 14);
  const meText = s < 0.12 ? 'follow me' : s < 1.05 ? 'to Bhopal, India' : s < 2.05 ? 'to Kolkata' : 'to Bristol, UK';
  if (tags.meText.textContent !== meText) tags.meText.textContent = meText;
  placeAt(tags.me, xy, meA * (1 - bell(s, 1, 0.3)) * (1 - bell(s, 2, 0.3)) * (1 - span(s, 2.75, 2.95)), -22);

  /* Research labels, attached to the scene in Queen Square. */
  if (out.labels) {
    const orbText = r < 1.1 ? 'a planning question' : r < 2.1 ? 'searching 12 documents' : 'drafting the answer';
    if (tags.orbText.textContent !== orbText) tags.orbText.textContent = orbText;
    placeAt(tags.orb, W.toScreen('bristol', out.orb), out.orbA * (1 - span(r, 2.85, 3.0)), -26);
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
function goTo(y, stage) {
  animating = true;
  const dur = Math.max(1.5, W.flightTime(lastShown, stage));
  if (worldOK) { W.show(stage); lastShown = stage; setTop(false); }
  clearTimeout(safety); safety = setTimeout(() => { animating = false; }, dur * 1000 + 400);
  const done = () => { animating = false; };
  if (lenis) lenis.scrollTo(y, { duration: dur, easing: (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2), lock: true, force: true, onComplete: done });
  else { scrollTo(0, y); done(); }
}
const inZone = (dir) => { const y = scrollY, last = STAGES * chapterH(); return dir > 0 ? y < last + 4 : y > 2 && y <= last + 4; };
function step(dir) {
  const h = chapterH(), y = scrollY;
  if (dir > 0 && y >= STAGES * h - 4) return goTo($('#work').getBoundingClientRect().top + scrollY - 72, STAGES + 1);
  const n = Math.min(Math.max(dir > 0 ? Math.floor(y / h + 0.02) + 1 : Math.ceil(y / h - 0.02) - 1, 0), STAGES);
  goTo(n * h, n);
}
// The terminal can fly the visitor to a chapter.
window.__goToStage = (n) => { if (W.explorer()) setExplore(false); goTo(n * chapterH(), n); };

addEventListener('wheel', (e) => {
  if (!entered() || W.explorer()) return;
  const now = performance.now(), gap = now - lastWheel; lastWheel = now;
  if (gap > 200) blocked = false;
  const look = state.target < STAGES + 0.6 && worldOK;
  if (e.ctrlKey) { if (look) { e.preventDefault(); W.getMap().setZoom(W.getMap().getZoom() - e.deltaY * 0.012); } return; }   // trackpad pinch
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
  if (!animating) step(dir);
}, { capture: true });

// Scrollbar drags or anchor jumps that stop between chapters settle on the nearest one.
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
const lookable = (t) => t instanceof Element && !t.closest('a, button, input, textarea, .caption, .top, .route, .look, .deck, .contact, .gate, .pin, .maplibregl-popup, .maplibregl-ctrl');
addEventListener('pointerdown', (e) => {
  if (!entered() || !worldOK || W.explorer() || state.target > STAGES + 0.6 || !lookable(e.target) || (e.pointerType === 'mouse' && e.button !== 0)) return;
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY });
  if (pointers.size === 2) { const [a, b] = [...pointers.values()]; gesture = { mode: 'pinch', d: Math.max(Math.hypot(a.x - b.x, a.y - b.y), 1), z: W.getMap().getZoom() }; }
  else gesture = { mode: e.pointerType === 'mouse' ? 'orbit' : null };
});
addEventListener('pointermove', (e) => {
  const p = pointers.get(e.pointerId);
  if (!p || !gesture) return;
  const dx = e.clientX - p.x, dy = e.clientY - p.y;
  p.x = e.clientX; p.y = e.clientY;
  if (gesture.mode === 'pinch') {
    const [a, b] = [...pointers.values()];
    W.getMap().setZoom(gesture.z + Math.log2(Math.max(Math.hypot(a.x - b.x, a.y - b.y), 1) / gesture.d));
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
    if (Math.abs(ty) > 40 && !animating) { const dir = ty < 0 ? 1 : -1; if (inZone(dir)) step(dir); }
  }
  if (pointers.size === 0) { gesture = null; root.classList.remove('is-dragging'); }
};
addEventListener('pointerup', endPointer);
addEventListener('pointercancel', endPointer);
addEventListener('dblclick', (e) => { if (lookable(e.target) && !W.explorer()) W.resetView(); });
let gestureZ = 0;   // Safari trackpad pinch
addEventListener('gesturestart', (e) => { e.preventDefault(); gestureZ = W.getMap()?.getZoom() ?? 0; });
addEventListener('gesturechange', (e) => { e.preventDefault(); if (worldOK && !W.explorer() && state.target < STAGES + 0.6) W.getMap().setZoom(gestureZ + Math.log2(e.scale)); });

const look = $('.look');
let topOn = false;
function setTop(on) {
  topOn = on;
  look.querySelector('[data-view="top"]').setAttribute('aria-pressed', String(on));
}
look.addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b || !worldOK) return;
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
  b.textContent = on ? 'Back to the story' : 'Explore the map';
  lenis?.[on ? 'stop' : 'start']();
  if (!on) setTop(false);
}
window.__explore = setExplore;
window.__world = W;

const route = $('.route');
const routeLinks = [...route.querySelectorAll('a')];
let lastStage = 0;
gsap.ticker.add(() => {
  const s = state.target, stage = Math.round(s);
  route.classList.toggle('is-off', s < 0.5 || s > STAGES + 0.4 || W.explorer());
  look.classList.toggle('is-off', s > STAGES + 0.4 || !entered() || !worldOK);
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
const giveUp = new Promise((r) => setTimeout(r, 25000));      // a slow network never locks anyone out
Promise.all([fontsReady, Promise.race([worldStart, giveUp])]).then(() => setTimeout(() => {
  setLoad(1, 'Ready');
  actions.hidden = false;
  gsap.from(actions.children, { y: 16, autoAlpha: 0, stagger: 0.08, duration: reduce ? 0 : 0.8, ease: 'power3.out' });
  actions.querySelector('button').focus({ preventScroll: true });
}, reduce ? 0 : 300));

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

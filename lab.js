import { TASKS, SUMMARY } from './data.js';
import { sound } from './audio.js';

const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const CAT = {
  policy_compliance: 'Policy compliance',
  evidence_synthesis: 'Evidence synthesis',
  site_appraisal: 'Site appraisal',
  stakeholder_communication: 'Stakeholder communication',
};
const pct = (v) => `${Math.round(v * 100)}%`;
const el = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
};

/* =========================================================
   Research lab: dumbbell chart of the real 30 tasks
   ========================================================= */
const rowsEl = document.querySelector('.chart .rows');
const tip = document.querySelector('.chart .tip');
const tbody = document.querySelector('.table-view tbody');
const sorted = [...TASKS].sort((a, b) => (b[4] - b[2]) - (a[4] - a[2]));

function showTip(row, t) {
  tip.replaceChildren();
  tip.append(el('p', 'tip-title', `${t[0]} · ${CAT[t[1]]}`));
  const a = el('p', 'tip-row'); a.append(el('span', 'line-key base'), el('strong', null, pct(t[4 - 2])), ` plain model, ${t[3]} claims`);
  const b = el('p', 'tip-row'); b.append(el('span', 'line-key rag'), el('strong', null, pct(t[4])), ` with retrieval, ${t[5]} claims`);
  tip.append(b, a);
  tip.hidden = false;
  const c = row.closest('.chart').getBoundingClientRect(), r = row.getBoundingClientRect();
  tip.style.top = `${r.bottom - c.top + 6}px`;
  tip.style.left = `${Math.min(Math.max(((t[2] + t[4]) / 2) * 100, 18), 82)}%`;
}

sorted.forEach((t, i) => {
  const row = el('div', 'd-row');
  row.dataset.cat = t[1];
  row.tabIndex = 0;
  row.setAttribute('aria-label', `${t[0]}, ${CAT[t[1]]}: plain model ${pct(t[2])}, with retrieval ${pct(t[4])}`);
  const label = el('span', 'd-label', t[0]);
  const track = el('span', 'd-track');
  const lo = Math.min(t[2], t[4]), hi = Math.max(t[2], t[4]);
  const bar = el('span', 'd-bar');
  bar.style.left = `${lo * 100}%`; bar.style.width = `${(hi - lo) * 100}%`;
  const base = el('span', 'd-dot base'); base.style.left = `${t[2] * 100}%`;
  const rag = el('span', 'd-dot rag'); rag.style.left = `${t[4] * 100}%`;
  rag.style.setProperty('--from', `${(t[2] - t[4]) * 100}cqw`);
  rag.style.transitionDelay = bar.style.transitionDelay = `${i * 25}ms`;
  track.append(bar, base, rag);
  row.append(label, track);
  if (i < 2) row.append(el('span', 'd-val', `+${Math.round((t[4] - t[2]) * 100)} pts`));
  const enter = () => { showTip(row, t); sound.tick(1.1); };
  row.addEventListener('pointerenter', enter);
  row.addEventListener('focus', enter);
  row.addEventListener('pointerleave', () => { tip.hidden = true; });
  row.addEventListener('blur', () => { tip.hidden = true; });
  rowsEl.append(row);

  const tr = el('tr');
  tr.dataset.cat = t[1];
  [t[0], CAT[t[1]], `${pct(t[2])} of ${t[3]} claims`, `${pct(t[4])} of ${t[5]} claims`].forEach((v) => tr.append(el('td', null, v)));
  tbody.append(tr);
});

// Mean markers
['base', 'rag'].forEach((k) => {
  const m = el('span', `mean ${k}`);
  const v = k === 'base' ? SUMMARY.baseline_mean : SUMMARY.rag_mean;
  m.style.left = `${v * 100}%`;
  m.append(el('span', 'mean-label', `mean ${pct(v)}`));
  rowsEl.append(m);
});

// Animate the retrieval dots out from the baseline when the chart appears.
const chart = document.querySelector('.chart');
if (reduce) chart.classList.add('is-in');
else new IntersectionObserver((es, o) => {
  if (es[0].isIntersecting) { chart.classList.add('is-in'); o.disconnect(); }
}, { threshold: 0.25 }).observe(chart);

document.querySelectorAll('.filters .chip-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.filters .chip-btn').forEach((b) => b.setAttribute('aria-pressed', String(b === btn)));
    const c = btn.dataset.cat;
    document.querySelectorAll('.d-row, .table-view tr[data-cat]').forEach((r) => {
      r.hidden = c !== 'all' && r.dataset.cat !== c;
    });
    sound.tick(0.9);
  });
});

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

/* =========================================================
   Terminal
   ========================================================= */
const out = document.querySelector('.term-out');
const form = document.querySelector('.term-line');
const input = document.getElementById('term-input');
const history = [];
let hIdx = 0, busy = false;

const print = (text, cls) => { const p = el('p', cls, text); out.append(p); out.scrollTop = out.scrollHeight; return p; };
const sleep = (ms) => new Promise((r) => setTimeout(r, reduce ? 0 : ms));
const link = (text, href) => { const p = el('p'); const a = el('a', 'term-link', text); a.href = href; p.append(a); out.append(p); };

// Read projects from the page, so the terminal never drifts from the content.
const projects = () => [
  ...[...document.querySelectorAll('.feature')].map((f) => ({
    title: f.querySelector('h2').getAttribute('aria-label') || f.querySelector('h2').textContent,
    text: f.querySelector('.feature-text p').textContent.trim(),
    fig: f.querySelector('figcaption').textContent.trim(),
  })),
  ...[...document.querySelectorAll('.row')].map((r) => ({
    title: r.querySelector('h3').textContent,
    text: r.querySelector('p').textContent.trim(),
    fig: r.querySelector('.fig').firstChild.textContent.trim() + ' ' + r.querySelector('.fig small').textContent,
  })),
];

const COMMANDS = {
  help: 'list commands',
  whoami: 'who I am',
  projects: 'list all projects',
  'open <n>': 'details for project n',
  'run grounding': 'replay my grounding study on the real data',
  experience: 'where I have worked',
  skills: 'my toolkit',
  contact: 'how to reach me',
  cv: 'download my CV',
  'sound on|off': 'toggle sound',
  clear: 'clear the screen',
};

async function run(raw) {
  const cmd = raw.trim();
  const echo = el('p', 'echo');
  echo.append(el('span', 'p-user', 'visitor'), '@jayeetra ~ $ ', cmd);
  out.append(echo);
  if (!cmd) return;
  const [name, ...args] = cmd.toLowerCase().split(/\s+/);
  sound.tick(1.2);

  switch (name) {
    case 'help':
      Object.entries(COMMANDS).forEach(([k, v]) => {
        const p = el('p', 'help-row'); p.append(el('span', 'k', k.padEnd(16)), el('span', 'muted', v)); out.append(p);
      });
      break;
    case 'whoami':
      print('Jayeetra Bhattacharjee, AI/ML engineer in Bristol.');
      print('3+ years at Tata Consultancy Services building LLM, NLP and automation systems for global retail clients.', 'muted');
      print('Now: MSc Business Analytics at the University of Bristol, researching grounded retrieval for UK planning.', 'muted');
      break;
    case 'projects':
      projects().forEach((p, i) => {
        const r = el('p', 'help-row'); r.append(el('span', 'k', String(i + 1).padStart(2, ' ') + '  '), p.title); out.append(r);
      });
      print('Type "open 1" for details.', 'muted');
      break;
    case 'open': {
      const list = projects(), n = parseInt(args[0], 10);
      const p = list[n - 1];
      if (!p) { print(`No project ${args[0] ?? ''}. Try a number from 1 to ${list.length}.`, 'err'); break; }
      print(p.title, 'title');
      print(p.text);
      print(`→ ${p.fig}`, 'ok');
      break;
    }
    case 'run':
      if (args[0] !== 'grounding') { print('Usage: run grounding', 'err'); break; }
      await replay();
      break;
    case 'experience':
      document.querySelectorAll('.timeline li').forEach((li) => {
        const r = el('p', 'help-row');
        r.append(el('span', 'k', li.querySelector('.when').textContent.padEnd(14)), `${li.querySelector('h3').textContent}, ${li.querySelector('.org').textContent}`);
        out.append(r);
      });
      break;
    case 'skills':
      print([...document.querySelectorAll('.chips li')].map((l) => l.textContent).join(' · '));
      break;
    case 'contact':
      link('jayeetra.uk@gmail.com', 'mailto:jayeetra.uk@gmail.com');
      link('linkedin.com/in/jayeetrabhattacharjee', 'https://www.linkedin.com/in/jayeetrabhattacharjee/');
      link('github.com/jayeetrab', 'https://github.com/jayeetrab');
      break;
    case 'cv':
      link('Download Jayeetra-Bhattacharjee-CV.pdf', 'assets/Jayeetra-Bhattacharjee-CV.pdf');
      break;
    case 'sound':
      if (args[0] === 'on' || args[0] === 'off') {
        document.querySelector('.top .sound-toggle')?.getAttribute('aria-pressed') !== String(args[0] === 'on') && document.querySelector('.top .sound-toggle')?.click();
        print(`Sound ${args[0]}.`, 'ok');
      } else print('Usage: sound on | sound off', 'err');
      break;
    case 'clear':
      out.replaceChildren();
      break;
    case 'sudo':
      print('Permission granted. Opening a hiring conversation…', 'ok');
      link('jayeetra.uk@gmail.com', 'mailto:jayeetra.uk@gmail.com?subject=Let%27s%20talk');
      break;
    default:
      print(`command not found: ${name}. Type "help".`, 'err');
  }
}

async function replay() {
  print('$ python backend/cg_study.py --tasks 30', 'muted');
  print('Auditing each answer claim by claim against the retrieved policy text…', 'muted');
  const bar = print('', 'progress');
  let b = 0, r = 0;
  for (let i = 0; i < TASKS.length; i++) {
    const t = TASKS[i];
    b += t[2]; r += t[4];
    const filled = Math.round(((i + 1) / TASKS.length) * 24);
    bar.textContent = `[${'█'.repeat(filled)}${'░'.repeat(24 - filled)}] ${i + 1}/30  ${t[0].padEnd(6)} plain ${pct(t[2]).padStart(4)}  rag ${pct(t[4]).padStart(4)}`;
    out.scrollTop = out.scrollHeight;
    if (i % 3 === 0) sound.tick(0.8 + (i / TASKS.length) * 0.5);
    await sleep(70);
  }
  print(`mean grounded   plain ${pct(b / TASKS.length)}   with retrieval ${pct(r / TASKS.length)}`, 'ok');
  print(`mostly unsupported answers   plain ${pct(SUMMARY.baseline_majority_ungrounded)}   with retrieval ${pct(SUMMARY.rag_majority_ungrounded)}`, 'ok');
  print('Conclusion: retrieval roughly doubles how much of an answer you can check.', 'title');
}

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  if (busy) return;
  const v = input.value;
  input.value = '';
  if (v.trim()) { history.push(v); hIdx = history.length; }
  busy = true;
  await run(v);
  busy = false;
});

input.addEventListener('keydown', (e) => {
  if (e.key === 'ArrowUp' && history.length) { e.preventDefault(); hIdx = Math.max(0, hIdx - 1); input.value = history[hIdx]; }
  if (e.key === 'ArrowDown' && history.length) { e.preventDefault(); hIdx = Math.min(history.length, hIdx + 1); input.value = history[hIdx] ?? ''; }
  if (e.key === 'Tab' && input.value) {
    const m = Object.keys(COMMANDS).map((k) => k.split(' ')[0]).find((k) => k.startsWith(input.value.toLowerCase()));
    if (m) { e.preventDefault(); input.value = m + ' '; }
  }
});

document.querySelector('.term').addEventListener('click', (e) => { if (!e.target.closest('a')) input.focus({ preventScroll: true }); });

document.querySelectorAll('.suggest button').forEach((b) => b.addEventListener('click', async () => {
  if (busy) return;
  busy = true; await run(b.dataset.cmd); busy = false;
}));

// Greet once, when the terminal first scrolls into view.
print('Last login: from the internet. Welcome.', 'muted');
new IntersectionObserver(async (es, o) => {
  if (!es[0].isIntersecting) return;
  o.disconnect();
  busy = true;
  await sleep(400);
  await run('help');
  busy = false;
}, { threshold: 0.4 }).observe(document.querySelector('.term'));

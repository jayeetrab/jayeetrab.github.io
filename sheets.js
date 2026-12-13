// Explainer popups for every project and research step, and the "Ask me anything" panel.
// All content comes from my CVs and the dissertation repo.
import { rag, starters, byId } from './ask.js';
import { sound } from './audio.js';

const TCS = 'Tata Consultancy Services, Kolkata';
const REPO = 'https://github.com/jayeetrab/PlanningRag';
const D = {
  'floor-1': { org: TCS, when: 'Jul 2022 – Dec 2023', title: 'Java microservices for global retail', role: 'Java Developer',
    lead: 'My first role: the backbone that moves orders and payments for enterprise retail clients.',
    stats: [['100K+', 'transactions a day'], ['1M+', 'orders a year'], ['£2M+', 'secure payments a year'], ['25%', 'faster data retrieval']],
    parts: [
      ['What I built', 'Microservice platforms for large digital-transformation programmes. I integrated Hybris (commerce), Juspay (payments) and the order management system so orders and payments move through one lifecycle.'],
      ['What changed', 'I optimised APIs and SQL reporting, cutting data retrieval time by 25%, and delivered payment workflows worth over £2M a year with stronger authentication and encryption.'],
    ], stack: ['Java', 'Spring Boot', 'Microservices', 'REST APIs', 'SQL', 'Hybris', 'Juspay', 'OMS'] },
  'floor-2': { org: TCS, when: 'Jul – Aug 2024', title: 'POS automation and revenue protection', role: 'AI/ML Engineer',
    lead: 'An AI check on every discount rung through the till, for a jewellery brand.',
    stats: [['60 → 90%', 'validation accuracy'], ['£500K+', 'annual leakage prevented']],
    parts: [
      ['The problem', 'Discounts applied at the point of sale were checked by hand, which took effort and let revenue leak.'],
      ['What I built', 'An AI-powered system that audits and validates the discount on every POS transaction automatically, replacing the manual checks.'],
    ], stack: ['Python', 'LLMs', 'Rules engine', 'Transaction data'] },
  'floor-3': { org: TCS, when: '2024', title: 'AI-powered audit validation engine', role: 'AI/ML Engineer',
    lead: 'Python and LLMs that flag retail transactions breaking the client’s rules.',
    stats: [['60 → 90%', 'audit accuracy'], ['£500K+', 'annual revenue leakage prevented']],
    parts: [
      ['The problem', 'A retail client needed every transaction checked against its business rules, without auditing them by hand.'],
      ['What I built', 'A transaction validation engine in Python with LLMs that reads each transaction against the rules and flags the ones that fail.'],
    ], stack: ['Python', 'LLMs', 'Validation rules'] },
  'floor-4': { org: TCS, when: 'Jul – Aug 2024', title: 'AI compliance reporting engine', role: 'AI/ML Engineer',
    lead: 'Checks a fashion brand’s summarised audit reports against the original annexures.',
    stats: [['40 → 80%', 'reporting accuracy'], ['5,000+', 'transactions a month']],
    parts: [
      ['The problem', 'Summarised audit reports (PRRs) have to match the original audit annexures, and checking them by hand took a lot of effort.'],
      ['What I built', 'An AI plus rule-based system that automates the data checks, classification and anomaly detection, so every summary is validated against its source.'],
    ], stack: ['Python', 'LLMs', 'Classification', 'Anomaly detection', 'Rules'] },
  'floor-5': { org: TCS, when: 'Jan – Jun 2024', title: 'Dynamic product listing pages', role: 'AI/ML Engineer',
    lead: 'Product pages generated around the long-tail searches real shoppers make.',
    stats: [['+35%', 'product visibility'], ['+20%', 'conversions']],
    parts: [
      ['The problem', 'Products were hard to discover for shoppers searching with specific, long-tail phrases.'],
      ['What I built', 'AI-curated, dynamic product listing pages built from long-tail keywords, using semantic search and keyword ranking, plus a pipeline that enriches the catalogue with NLP, clustering and metadata optimisation.'],
    ], stack: ['Python', 'NLP', 'Semantic search', 'Clustering', 'Keyword ranking'] },
  'floor-6': { org: TCS, when: 'TCS', title: 'Text-to-SQL “Talk to Data”', role: 'AI/ML Engineer',
    lead: 'Ask a database a question in plain English and get the answer.',
    stats: [['English → SQL', 'no queries to write']],
    parts: [
      ['The problem', 'Non-technical teams couldn’t get answers from their databases without writing SQL.'],
      ['What I built', 'A FastAPI and LLM backend that turns natural-language questions into SQL, runs them, and returns the answer, so teams can explore their own data.'],
    ], stack: ['Python', 'FastAPI', 'LLMs', 'SQL'] },
  'floor-7': { org: TCS, when: 'Apr 2024 – Mar 2025', title: 'LLM insight-mining engine', role: 'AI/ML Engineer',
    lead: 'From raw business data to testable hypotheses, automatically.',
    stats: [['3 days → 6 h', 'analysis time']],
    parts: [
      ['The problem', 'Testing a business hypothesis took about three days of manual analysis.'],
      ['What I built', 'Unsupervised learning surfaces hidden patterns, then LLMs (GPT-4, Gemini, Claude and Hugging Face models) turn them into business hypotheses, each with a script to test it.'],
    ], stack: ['Python', 'Unsupervised learning', 'GPT-4', 'Gemini', 'Claude', 'Hugging Face'] },
  'floor-8': { org: TCS, when: 'Sep 2024 – Jun 2025', title: 'LLM ensemble on AWS SageMaker', role: 'AI/ML Engineer',
    lead: 'Several models answer; a ranker picks the best one. In production.',
    stats: [['90–95%', 'output accuracy']],
    parts: [
      ['The goal', 'Get the best possible output for every request, rather than relying on a single model.'],
      ['What I built', 'GPT-4o, Gemini Pro and Claude each answer every request, and LLM-Blender selects the strongest output. I deployed the Hugging Face PairRM pair-ranking model on AWS SageMaker so the whole pipeline runs end to end in production.'],
    ], stack: ['GPT-4o', 'Gemini Pro', 'Claude', 'LLM-Blender', 'PairRM', 'AWS SageMaker'] },
  'step-1': { org: 'MSc dissertation, University of Bristol', when: '2025 – 26', title: 'The question', role: 'Research',
    lead: 'How well do retrieval-augmented LLMs support urban planning decisions when grounded in real UK planning documents?',
    stats: [['120', 'planning tasks'], ['11', 'English authorities'], ['5', 'planning sub-domains']],
    parts: [
      ['The tasks', 'Policy compliance, evidence synthesis, site appraisal, stakeholder communication and strategic analysis.'],
      ['Where', 'A deep case study of Bristol (40 tasks) plus a breadth tier of ten other English cities (8 tasks each).'],
      ['The comparison', 'Every task is answered twice by the same model, gpt-4o-mini: once on its own, and once with retrieval over the real documents. That gives 240 answers to compare.'],
    ], stack: ['Python', 'FastAPI', 'ChromaDB', 'gpt-4o-mini', 'React'], links: [['See the code on GitHub', REPO]] },
  'step-2': { org: 'PlanningRAG', when: 'Retrieval', title: 'Retrieval', role: 'Research',
    lead: 'Before answering, the system reads the real policy.',
    stats: [['12', 'documents: NPPF + 11 local plans'], ['8', 'passages per question']],
    parts: [
      ['Indexing', 'The National Planning Policy Framework and eleven adopted local plans are split into 500-character chunks with 100 characters of overlap, embedded with text-embedding-3-small, and stored in ChromaDB.'],
      ['Searching', 'Each question retrieves the 8 most relevant passages. When it names a place, the system fetches more and re-ranks them by distance, so local policy comes first.'],
    ], stack: ['ChromaDB', 'text-embedding-3-small', 'Spatial re-ranking'], links: [['See the code on GitHub', REPO]] },
  'step-3': { org: 'PlanningRAG', when: 'Evaluation', title: 'The model answers', role: 'Research',
    lead: 'With retrieval the model is more accurate, and it stops inventing policy.',
    stats: [['76% → 18%', 'answers judged to hallucinate'], ['2.57 → 3.39', 'accuracy out of 5 (p < 0.001)'], ['0.59 → 1.21', 'source grounding out of 2'], ['5 → 0', 'fabricated policy codes']],
    parts: [
      ['How it’s judged', 'Three independent tracks: a gpt-4o judge at temperature 0 scores accuracy, completeness, usefulness, grounding and hallucination; RAGAS measures faithfulness and relevancy; and a deterministic check compares every cited policy code with a ground-truth index of 1,052 codes and 243 NPPF paragraphs.'],
    ], stack: ['gpt-4o judge', 'RAGAS', 'Citation checker'], links: [['See the code on GitHub', REPO]] },
  'step-4': { org: 'My contribution', when: 'Claim-level audit', title: 'Every claim is checked', role: 'Research',
    lead: 'Not just “is this answer good?” but “which sentences can I trust?”',
    stats: [['36% → 69%', 'claims grounded in a source'], ['80% → 10%', 'answers mostly unsupported']],
    parts: [
      ['The method', 'Each answer is split into single claims. A verifier model checks every claim against the passages that were retrieved, and marks it supported or not.'],
      ['Why it matters', 'A planner sees exactly which statements have evidence and which need checking, instead of trusting or rejecting a whole answer. Over 30 tasks, retrieval roughly doubled the share of an answer you can verify.'],
    ], stack: ['Claim splitting', 'gpt-4o verifier', 'Python'] },
  ra: { org: 'University of Bristol', when: 'Oct 2025 – now', title: 'Urban planning analytics and LLM support', role: 'Research Assistant, with Dr Qixiu Cheng',
    lead: 'Getting the GIS data right so LLM planning insights can be checked against the ground.',
    stats: [['GIS × LLM', 'ongoing research']],
    parts: [
      ['What I do', 'Gather and organise zoning, land-use and transport GIS layers; clean and preprocess them; refine prompts; and validate LLM-generated planning insights against ground data.'],
    ], stack: ['GIS', 'Python', 'LLMs', 'Prompt design'] },
  hypact: { org: 'University of Bristol', when: 'Oct – Nov 2025', title: 'HyPACT 2.0 maritime analytics', role: 'Research Support Assistant, with Dr Jie Zhang',
    lead: 'Machine learning for behavioural prediction in maritime research.',
    stats: [['XGBoost', 'behavioural prediction']],
    parts: [
      ['What I did', 'Supported Random Forest, XGBoost and ensemble models for behavioural prediction and performance analytics, plus preprocessing, simulation modelling, and dashboards and reports for decision support.'],
    ], stack: ['Random Forest', 'XGBoost', 'Ensembles', 'Dashboards'] },
};
// The work list on the page reuses the same explainers.
const BY_TITLE = {
  'LLM ensemble on AWS SageMaker': 'floor-8', 'LLM insight-mining engine': 'floor-7', 'AI-powered audit validation engine': 'floor-3',
  'POS automation and revenue protection': 'floor-2', 'AI compliance reporting engine': 'floor-4', 'Dynamic product listing pages': 'floor-5',
  'Text-to-SQL “Talk to Data”': 'floor-6', 'Urban planning analytics and LLM support': 'ra', 'HyPACT 2.0 maritime analytics': 'hypact',
};

const h = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

/* ---------- The explainer sheet ---------- */
const sheet = document.querySelector('.sheet');
const body = sheet.querySelector('.sheet-body');
let lastFocus = null;
export function openDetail(id, opener) {
  hideBubble?.();
  const d = D[id];
  if (!d) return;
  lastFocus = opener ?? document.activeElement;
  body.replaceChildren();
  const head = h('header', 'sheet-head');
  head.append(h('p', 'sheet-kicker', `${d.org} · ${d.when}`), h('h2', 'sheet-title', d.title), h('p', 'sheet-role', d.role), h('p', 'sheet-lead', d.lead));
  const stats = h('dl', 'sheet-stats');
  stats.style.gridTemplateColumns = `repeat(${d.stats.length === 3 ? 3 : Math.min(d.stats.length, 2)}, minmax(0, 1fr))`;
  d.stats.forEach(([v, l]) => { const s = h('div'); s.append(h('dt', '', v), h('dd', '', l)); stats.append(s); });
  body.append(head, stats);
  d.parts.forEach(([t, p]) => { const s = h('section', 'sheet-part'); s.append(h('h3', '', t), h('p', '', p)); body.append(s); });
  const st = h('ul', 'sheet-stack'); st.setAttribute('aria-label', 'Tools');
  d.stack.forEach((x) => st.append(h('li', '', x)));
  body.append(st);
  const act = h('p', 'sheet-actions');
  (d.links ?? []).forEach(([t, href]) => { const a = h('a', 'btn btn-light', t); a.href = href; a.target = '_blank'; a.rel = 'noopener'; act.append(a); });
  if (D[id] && /^(floor|step)-/.test(id) && !sheet.dataset.fromStory) {
    const b = h('button', 'btn btn-line', 'Show me on the map'); b.type = 'button';
    b.addEventListener('click', () => { sheet.close(); window.__goToStage?.(id); });
    act.append(b);
  }
  const ask = h('button', 'btn btn-line', 'Ask me about this'); ask.type = 'button';
  ask.addEventListener('click', () => { sheet.close(); openAsk(`Tell me about ${d.title}`); });
  act.append(ask);
  body.append(act);
  sound.tick?.(0.8);
  sheet.showModal();
  body.scrollTop = 0;
}
sheet.addEventListener('close', () => { delete sheet.dataset.fromStory; lastFocus?.focus?.({ preventScroll: true }); });
sheet.addEventListener('click', (e) => { if (e.target === sheet || e.target.closest('.sheet-close')) sheet.close(); });

// A "Read more" button on every story card that has an explainer.
document.querySelectorAll('.story .step').forEach((sec) => {
  if (!D[sec.id]) return;
  const b = h('button', 'more', sec.id.startsWith('floor') ? 'Read the full story' : 'How this works');
  b.type = 'button';
  b.addEventListener('click', () => { sheet.dataset.fromStory = '1'; openDetail(sec.id, b); });
  sec.querySelector('.caption h2').after(b);
});
// Work rows open the same explainers.
document.querySelectorAll('.work-list .row').forEach((row) => {
  const id = BY_TITLE[row.querySelector('h3').textContent.trim()];
  if (!id) return;
  const b = h('button', 'row-open', 'Read more'); b.type = 'button';
  b.setAttribute('aria-label', `Read more about ${row.querySelector('h3').textContent}`);
  b.addEventListener('click', () => openDetail(id, b));
  row.querySelector('div').append(b);
  row.classList.add('is-open-able');
  row.addEventListener('click', (e) => { if (!e.target.closest('a, button')) openDetail(id, b); });
});

/* ---------- Ask me anything ---------- */
const panel = document.querySelector('.ask');
const log = panel.querySelector('.ask-log');
const form = panel.querySelector('.ask-form');
const input = panel.querySelector('#ask-q');
const chips = panel.querySelector('.ask-chips');
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
let typing = 0;

function setChips(list) {
  chips.replaceChildren(...list.map((f) => { const b = h('button', 'chip', f.label); b.type = 'button'; b.addEventListener('click', () => ask(f.label)); return b; }));
}
// Answers cite facts like [2]. Citations become small superscripts, built as nodes (never as HTML), as the text types in.
async function typeRich(el, text, alive, scroller) {
  for (const part of text.split(/(\[\d+\])/)) {
    const m = /^\[(\d+)\]$/.exec(part);
    if (m) { el.append(h('sup', 'cite', m[1])); continue; }
    const node = document.createTextNode('');
    el.append(node);
    const words = part.split(/(\s+)/);
    for (let i = 0; i < words.length; i++) {
      if (reduce || !alive()) { node.data += words.slice(i).join(''); break; }
      node.data += words[i];
      if (i % 2 === 0) { if (scroller) scroller.scrollTop = scroller.scrollHeight; await new Promise((r) => setTimeout(r, 18)); }
    }
  }
}
const sourceLine = (r) => (r.engine === 'rag' ? r.sources.map((x) => `[${x.n}] ${x.label}`).join('   ') : r.src ? `Source: ${r.src}` : '');
function goButton(r, before) {
  const b = h('button', 'msg-go', 'Show me'); b.type = 'button';
  b.addEventListener('click', () => {
    before?.();
    if (!window.__goToStage?.(r.go)) document.getElementById(r.go)?.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth' });
  });
  return b;
}
async function ask(q) {
  q = q.trim();
  if (!q) return;
  const id = ++typing;
  log.append(h('p', 'msg msg-you', q));
  const msg = h('div', 'msg msg-me');
  const think = h('p', 'msg-think', 'Searching my CV and research');
  msg.append(think); log.append(msg); log.scrollTop = log.scrollHeight;
  sound.tick?.(1);
  const r = await rag(q);
  think.remove();
  if (!r.known) msg.classList.add('is-unknown');
  for (const para of r.text.split(/\n\n+/)) { const p = h('p'); msg.append(p); await typeRich(p, para, () => id === typing, log); }
  const line = sourceLine(r);
  if (line || r.go) {
    const foot = h('p', 'msg-foot');
    if (line) foot.append(h('span', 'msg-src', line));
    if (r.go) foot.append(goButton(r, () => panel.close()));
    msg.append(foot);
  }
  log.scrollTop = log.scrollHeight;
  setChips(r.next?.length ? r.next : starters);
}
form.addEventListener('submit', (e) => { e.preventDefault(); const q = input.value; input.value = ''; ask(q); });
export function openAsk(q) {
  hideBubble();
  if (!panel.open) { panel.showModal(); dock.classList.add('is-open'); }
  if (!log.children.length) {
    const hi = h('div', 'msg msg-me');
    hi.append(h('p', '', "Hi, I'm Jay. Ask me anything about my work, research or background."), h('p', 'msg-foot', 'Answers come only from my CV and dissertation. If something isn’t there, I’ll say so rather than guess.'));
    log.append(hi);
    setChips(starters);
  }
  if (q) ask(q); else input.focus();
}
panel.addEventListener('click', (e) => { if (e.target === panel || e.target.closest('.ask-close')) panel.close(); });
document.querySelectorAll('[data-ask]').forEach((b) => b.addEventListener('click', () => openAsk()));

/* ---------- The guide: a floating face that offers one question about whatever you're looking at ---------- */
const dock = document.querySelector('.guide-dock');
const bubble = dock.querySelector('.guide-bubble'), bubbleQ = dock.querySelector('.guide-q');
const PROMPT = {
  hero: 'who', tcs: 'tcs', 'floor-1': 'java', 'floor-2': 'pos', 'floor-3': 'audit', 'floor-4': 'compliance', 'floor-5': 'plp',
  'floor-6': 'sql', 'floor-7': 'insight', 'floor-8': 'ensemble', clifton: 'now', uni: 'education',
  r1: 'research', r2: 'how', r3: 'results', r4: 'grounding', rest: 'hire',
};
let bubbleT, bubbleFor = null;
const hideBubble = () => { clearTimeout(bubbleT); bubble.classList.remove('is-on'); bubbleT = setTimeout(() => { bubble.hidden = true; }, 400); };
addEventListener('chapter', (e) => {
  const f = byId(PROMPT[e.detail]);
  clearTimeout(bubbleT);
  if (!f || document.querySelector('dialog[open]') || document.documentElement.classList.contains('is-exploring')) return hideBubble();
  bubbleFor = f;
  bubbleT = setTimeout(() => {
    bubbleQ.textContent = f.label;
    bubble.hidden = false;
    requestAnimationFrame(() => bubble.classList.add('is-on'));
    bubbleT = setTimeout(hideBubble, 7000);
  }, reduce ? 0 : 1600);
});
bubble.addEventListener('click', () => { hideBubble(); if (bubbleFor) openAsk(bubbleFor.label); });
panel.addEventListener('close', () => dock.classList.remove('is-open'));
// "/" opens Ask from anywhere.
addEventListener('keydown', (e) => {
  if (e.key !== '/' || e.target.closest('input, textarea, dialog')) return;
  e.preventDefault(); openAsk();
});

/* ---------- Want to know about Jay? The same RAG, as a section of the page ---------- */
const ragForm = document.querySelector('.rag-form');
if (ragForm) {
  const out = document.querySelector('.rag-out'), ragQ = document.getElementById('rag-q');
  const stepsEl = [...out.querySelectorAll('.rag-steps li')];
  const ansEl = out.querySelector('.rag-answer'), srcBox = out.querySelector('.rag-sources'), srcList = srcBox.querySelector('ol'), meta = out.querySelector('.rag-meta');
  let run = 0;
  const mark = (k, state) => stepsEl.forEach((li) => { if (li.dataset.k === k) li.className = state; });
  async function askHere(q) {
    q = q.replace(/\s+/g, ' ').trim();
    if (!q) return;
    const id = ++run, alive = () => id === run;
    out.hidden = false;
    stepsEl.forEach((li) => { li.className = ''; });
    ansEl.replaceChildren(h('p', 'rag-you', q));
    srcBox.hidden = true; meta.textContent = '';
    sound.tick?.(1);
    // The request runs these steps in this order on the server; the chips follow along while it works.
    mark('embed', 'is-run');
    const timers = [setTimeout(() => { mark('embed', 'is-done'); mark('retrieve', 'is-run'); }, 450), setTimeout(() => { mark('retrieve', 'is-done'); mark('generate', 'is-run'); }, 1000)];
    const r = await rag(q);
    timers.forEach(clearTimeout);
    if (!alive()) return;
    const usedRag = r.engine === 'rag';
    ['embed', 'retrieve', 'generate'].forEach((k) => mark(k, usedRag || k === 'retrieve' ? 'is-done' : 'is-skip'));
    const p = h('p', r.known ? 'rag-text' : 'rag-text is-unknown');
    ansEl.append(p);
    for (const [i, para] of r.text.split(/\n\n+/).entries()) {
      const el = i ? h('p', 'rag-text') : p;
      if (i) ansEl.append(el);
      await typeRich(el, para, alive);
    }
    if (!alive()) return;
    mark('cite', r.sources?.length || r.src ? 'is-done' : 'is-skip');
    const list = usedRag ? r.sources : r.id ? [{ n: 1, id: r.id, label: byId(r.id)?.label, src: r.src }] : [];
    srcList.replaceChildren(...list.map((x) => {
      const li = h('li');
      li.append(h('b', 'rag-n', String(x.n)), h('span', 'rag-l', x.label));
      const right = h('span', 'rag-s', x.src || '');
      if (x.score != null) { const bar = h('i', 'rag-bar'); bar.style.setProperty('--s', Math.max(0, Math.min(1, (x.score - 0.3) / 0.6)).toFixed(2)); bar.title = `cosine similarity ${x.score}`; right.append(bar); }
      li.append(right);
      return li;
    }));
    srcBox.hidden = !list.length;
    meta.replaceChildren();
    meta.append(usedRag ? `Retrieved the ${r.retrieved ?? r.sources.length} closest of ${r.total} facts from the ChromaDB index (BGE-small embeddings fused with keyword search). ` +
        (r.sources.length ? `Written by ${r.model}, from those facts only.` : 'None of them covers this, so nothing is cited.')
      : r.engine === 'chat' ? '' : 'The AI service didn’t answer this time, so this is the closest fact from my CV, found by keyword search.');
    if (r.go) { meta.append(' '); meta.append(goButton(r)); }
  }
  ragForm.addEventListener('submit', (e) => { e.preventDefault(); askHere(ragQ.value); });
  document.querySelectorAll('.rag-chips [data-q]').forEach((b) => b.addEventListener('click', () => { ragQ.value = b.dataset.q; askHere(b.dataset.q); }));
}

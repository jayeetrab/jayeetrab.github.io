// Ask about Jay. The facts below are written from my CV and dissertation; they are the whole knowledge base.
// Live: rag() asks /api/ask (functions/api/ask.js), which retrieves from the ChromaDB index built from these facts
// (rag/build.py) and lets a language model answer only from what it retrieved, with citations.
// Offline or if that fails: answer() below picks the best fact by BM25 keyword search, so it still can't invent anything.

const EMAIL = 'jayeetra.uk@gmail.com';
const F = [
  { id: 'who', label: 'Who are you?', src: 'CV', go: 'top', next: ['tcs', 'research', 'contact'],
    q: 'who are you; who is jay; who is jayeetra; tell me about yourself; introduce yourself; about you; summary; what do you do; your profile; elevator pitch',
    a: "I'm Jayeetra Bhattacharjee, Jay for short. I'm an AI/ML engineer: I spent three years at Tata Consultancy Services in Kolkata building LLM, NLP and automation systems for global retail, fashion and electronics clients. Now I'm doing an MSc in Business Analytics at the University of Bristol, where I also work as a research assistant on AI for urban planning." },
  { id: 'origin', label: 'Where are you from?', src: 'CV', go: 'about-1', next: ['education', 'tcs'],
    q: 'where are you from; hometown; background; origin; country; india; indian; grew up; born; nationality; native',
    a: "Before Bristol I lived and worked in India. I studied engineering at VIT Bhopal, then worked for TCS in Kolkata. Bengali is my native language, and I'm fluent in English and Hindi too." },
  { id: 'now', label: 'Where are you now?', src: 'CV', go: 'about-2', next: ['education', 'ra'],
    q: 'where do you live; where are you based; current location; located; based in; live now; city; uk; bristol now; relocate',
    a: "I'm based in Bristol, UK. I'm studying at the University of Bristol and working part-time there as a research assistant." },
  { id: 'education', label: 'What did you study?', src: 'CV', go: 'about-3', next: ['research', 'origin'],
    q: 'education; study; studied; degree; university; college; masters; msc; btech; bachelor; qualifications; school; modules; course; cgpa; gpa; grades; marks; vit',
    a: "Two degrees. I'm doing an MSc in Business Analytics at the University of Bristol (Sep 2025 to Sep 2026), with modules in Data Analytics, Modelling Analytics and a Business Analytics Consulting Project. Before that I did a B.Tech in Electrical and Electronics Engineering at Vellore Institute of Technology, Bhopal (2018 to 2022), graduating with 7.95/10." },
  { id: 'experience', label: 'Your work history?', src: 'CV', go: 'about-1', next: ['tcs', 'java', 'ra'],
    q: 'experience; work history; career; jobs; roles; employment; worked; employers; companies; years of experience; how many years; timeline; resume',
    a: "Over three years in industry plus research. Summer trainee at Indian Oil Petronas, Haldia (2020). Java Developer at TCS, Kolkata (Jul 2022 to Dec 2023). AI/ML Engineer at TCS (Jan 2024 to Sep 2025). Since Oct 2025, research roles at the University of Bristol alongside my MSc." },
  { id: 'tcs', label: 'What did you build at TCS?', src: 'CV · TCS', go: 'about-1', next: ['ensemble', 'audit', 'java'],
    q: 'tcs; tata consultancy services; what did you build at tcs; ai ml engineer role; genai engineer; projects at tcs; kolkata job; delta park; clients; retail clients',
    a: "As an AI/ML engineer at TCS (Jan 2024 to Sep 2025) I built AI for global retail, fashion and electronics clients: an LLM ensemble on AWS SageMaker (90 to 95% accuracy), an insight-mining engine that cut analysis from 3 days to 6 hours, audit and POS validation that raised accuracy from 60% to 90% and prevents over £500K a year in revenue leakage, compliance reporting (40% to 80% accuracy), dynamic product listing pages (+35% visibility) and a Text-to-SQL tool. Overall my analytics work made decisions 25% faster and cut manual effort by 30%." },
  { id: 'java', label: 'Your Java developer role?', src: 'CV · TCS', go: 'floor-1', next: ['tcs', 'skills'],
    q: 'java developer; java; spring boot; microservices; backend; hybris; juspay; oms; payments; orders; first job; 2022; 2023; transactions a day',
    a: "My first role at TCS (Jul 2022 to Dec 2023) was Java developer. I engineered microservice platforms handling over 100K transactions a day, integrated Hybris, Juspay and an order management system for over 1M orders a year, made data retrieval 25% faster by optimising APIs and SQL reporting, and delivered secure payment workflows worth over £2M a year." },
  { id: 'pos', label: 'The POS project?', src: 'CV · TCS', go: 'floor-2', next: ['audit', 'compliance'],
    q: 'pos; point of sale; till; discounts; jewellery; jewelry; transaction validation; revenue protection; pos automation',
    a: "For a jewellery brand I built an AI system that audits every discount applied in point-of-sale transactions, replacing manual checks. Validation accuracy went from 60% to 90%, protecting over £500K a year in revenue (Jul to Aug 2024)." },
  { id: 'audit', label: 'The audit validation engine?', src: 'CV · TCS', go: 'floor-3', next: ['compliance', 'pos'],
    q: 'audit validation; audit engine; revenue leakage; 500k; transaction validation engine; retail client rules; fraud; anomaly',
    a: "A transaction validation engine for a retail client, built with Python and LLMs. It flags transactions that break the client's rules. Audit accuracy rose from 60% to 90%, preventing over £500K a year in revenue leakage." },
  { id: 'compliance', label: 'The compliance engine?', src: 'CV · TCS', go: 'floor-4', next: ['audit', 'tcs'],
    q: 'compliance; compliance reporting; prr; annexures; audit reports; fashion brand; rule based; classification; anomaly detection; 5000 transactions',
    a: "An AI plus rule-based engine that checks a fashion brand's summarised audit reports against the original annexures. It automates data checks, classification and anomaly detection across more than 5,000 transactions a month, and raised reporting accuracy from 40% to 80%." },
  { id: 'plp', label: 'Dynamic product pages?', src: 'CV · TCS', go: 'floor-5', next: ['tcs', 'skills'],
    q: 'plp; product listing pages; product listing; seo; long tail keywords; semantic search; catalogue; ecommerce; visibility; conversions; clustering',
    a: "AI-driven product listing pages built around long-tail search keywords, using NLP clustering, semantic search, keyword ranking and metadata optimisation (Jan to Jun 2024). Product visibility rose 35% and conversions 20%." },
  { id: 'sql', label: 'Talk to Data?', src: 'CV · TCS', go: 'floor-6', next: ['skills', 'tcs'],
    q: 'text to sql; talk to data; sql; natural language queries; fastapi; database questions; nl2sql',
    a: "Talk to Data is a FastAPI and LLM backend that turns plain-English questions into SQL, so non-technical teams can get answers from their databases without writing queries." },
  { id: 'insight', label: 'The insight-mining engine?', src: 'CV · TCS', go: 'floor-7', next: ['ensemble', 'tcs'],
    q: 'insight mining; hypotheses; hypothesis testing; unsupervised; patterns; analysis time; 3 days; 6 hours',
    a: "An AI system (Apr 2024 to Mar 2025) that uses unsupervised learning to surface hidden patterns in business data, then LLMs (GPT-4, Gemini, Claude and Hugging Face models) turn them into hypotheses with scripts to test each one. Analysis time fell from 3 days to 6 hours." },
  { id: 'ensemble', label: 'The LLM ensemble?', src: 'CV · TCS', go: 'floor-8', next: ['insight', 'cloud'],
    q: 'llm ensemble; ensemble; sagemaker; llm blender; pairrm; gpt-4o gemini claude; multiple llms; best output; ranking; production llm',
    a: "Several LLMs (GPT-4o, Gemini Pro and Claude) answer each request, and LLM-Blender picks the strongest output. I deployed the Hugging Face PairRM ranker on AWS SageMaker for production (Sep 2024 to Jun 2025). Output accuracy reached 90 to 95%." },
  { id: 'research', label: 'What is your research?', src: 'Dissertation', go: 'step-1', next: ['results', 'grounding', 'how'],
    q: 'research; dissertation; thesis; planningrag; planning rag; urban planning; what are you researching; msc project; rag planning; final project',
    a: "My dissertation asks how well retrieval-augmented LLMs support UK urban planning decisions when grounded in real planning documents. I built PlanningRAG and tested it on 120 planning tasks across 11 English authorities (a deep case study of Bristol plus ten other cities), comparing gpt-4o-mini on its own with the same model reading the NPPF and the 11 local plans." },
  { id: 'results', label: 'What did you find?', src: 'Dissertation', go: 'step-3', next: ['grounding', 'how'],
    q: 'results; findings; what did you find; hallucination; accuracy improvement; outcome; conclusion; does rag work; numbers',
    a: "Retrieval helped a lot. Across 240 answers, judged hallucination fell from 76% to 18%, accuracy rose from 2.57 to 3.39 out of 5 (p < 0.001), source grounding doubled from 0.59 to 1.21 out of 2, and fabricated policy codes dropped from 5 to 0 on a deterministic check against 1,052 real codes and 243 NPPF paragraphs." },
  { id: 'grounding', label: 'The claim-grounding audit?', src: 'Dissertation · cg_analysis.json', go: 'step-4', next: ['results', 'how'],
    q: 'claim grounding; grounded claims; claim check; verifier; audit claims; 69%; 36%; sentence level; trust; checkable',
    a: "I split every answer into individual claims and had a verifier check each one against the retrieved sources. Over 30 tasks, the share of grounded claims rose from 36% to 69% with retrieval, and answers that were mostly unsupported fell from 80% to 10%." },
  { id: 'how', label: 'How does PlanningRAG work?', src: 'Dissertation repo', go: 'step-2', next: ['results', 'skills'],
    q: 'how does it work; pipeline; retrieval; chromadb; embeddings; chunking; top k; spatial reranking; architecture; method; methodology; evaluation; judge; ragas',
    a: "The NPPF and 11 local plans are split into 500-character chunks (100 overlap), embedded with text-embedding-3-small and stored in ChromaDB. For each question I retrieve the top 8 passages, with spatial re-ranking when the question names a place, and gpt-4o-mini answers from them. Answers are scored three ways: a gpt-4o judge at temperature 0, RAGAS faithfulness and relevancy, and a deterministic citation check." },
  { id: 'ra', label: 'Your research assistant role?', src: 'CV · University of Bristol', go: 'about-3', next: ['research', 'hypact'],
    q: 'research assistant; supervisor; dr cheng; qixiu cheng; gis; geospatial; spatial data; urban planning research; part time job; university job',
    a: "Since Oct 2025 I've been a part-time research assistant to Dr Qixiu Cheng at the University of Bristol, on an urban planning project. I gather and clean GIS layers (zoning, land use, transport), refine prompts, and check LLM-generated planning insights against ground data." },
  { id: 'hypact', label: 'HyPACT maritime work?', src: 'CV · University of Bristol', go: 'background', next: ['ra', 'skills'],
    q: 'hypact; maritime; jie zhang; random forest; xgboost; behavioural prediction; ships; research support assistant',
    a: "From Oct to Nov 2025 I was a research support assistant to Dr Jie Zhang on HyPACT 2.0, a maritime analytics project: Random Forest, XGBoost and ensemble models for behavioural prediction, plus dashboards and reports for decision support." },
  { id: 'intern', label: 'Any internships?', src: 'CV', go: 'background', next: ['education', 'experience'],
    q: 'internship; intern; summer trainee; indian oil; petronas; haldia; 2020; trainee',
    a: "In summer 2020 I was a trainee at Indian Oil Petronas in Haldia, analysing financial data for cost-saving projects." },
  { id: 'skills', label: 'What are your skills?', src: 'CV', go: 'background', next: ['llm', 'cloud', 'languages'],
    q: 'skills; tech stack; toolkit; technologies; tools; programming languages; frameworks; what can you do; expertise; strengths technical',
    a: "Python (pandas, NumPy, scikit-learn), Java (Spring Boot, microservices), SQL and REST APIs. LLMs (OpenAI, Gemini, Claude, Hugging Face), NLP (spaCy, Transformers), RAG and ChromaDB, supervised and unsupervised learning, TensorFlow and PyTorch. AWS SageMaker, Docker, ETL pipelines and CI/CD basics. Analytics with Matplotlib, Seaborn and dashboards, plus GIS data for my research." },
  { id: 'llm', label: 'Experience with LLMs?', src: 'CV · Dissertation', go: 'floor-8', next: ['ensemble', 'research'],
    q: 'llm; large language models; generative ai; genai; gpt; openai; claude; gemini; prompt engineering; rag experience; nlp',
    a: "LLMs are the core of my work. At TCS I shipped an LLM ensemble on SageMaker, an LLM insight-mining engine, LLM audit validation and a Text-to-SQL backend. In my research I built a RAG system for planning and a claim-level grounding check that measures how much of an LLM answer can be traced to a source." },
  { id: 'cloud', label: 'Cloud and deployment?', src: 'CV', go: 'floor-8', next: ['skills', 'ensemble'],
    q: 'cloud; aws; sagemaker; deployment; mlops; docker; production; deploy models; ci cd',
    a: "I deploy on AWS, mainly SageMaker: the LLM ensemble and its PairRM ranker ran there in production. I also use Docker, ETL pipelines and basic CI/CD." },
  { id: 'python', label: 'How good is your Python?', src: 'CV', go: 'terminal', next: ['skills', 'llm'],
    q: 'python; pandas; numpy; scikit learn; coding; programming; code',
    a: "Python is my main language: pandas, NumPy and scikit-learn for data and ML, FastAPI for services, and the LLM and RAG stack. You can try a real Python interpreter in the terminal on this page: type python." },
  { id: 'languages', label: 'Which languages do you speak?', src: 'CV', next: ['origin', 'who'],
    q: 'languages do you speak; spoken languages; english; hindi; bengali; bangla; speak',
    a: "English, Hindi and Bengali. Bengali is my native language, and I'm fluent in English and Hindi." },
  { id: 'contact', label: 'How can I contact you?', src: 'CV', go: 'contact', next: ['hire', 'cv'],
    q: 'contact; email; reach you; get in touch; linkedin; message; talk; connect',
    a: `Email me at ${EMAIL}, or find me on LinkedIn at linkedin.com/in/jayeetrabhattacharjee. My code is on GitHub at github.com/jayeetrab.` },
  { id: 'hire', label: 'Are you open to roles?', src: 'CV', go: 'contact', next: ['contact', 'why'],
    q: 'hire; hiring; job; open to work; looking for; roles; position; opportunities; available; recruit; employ',
    a: `Yes. I'm looking for AI engineer and business analyst roles where AI has to be accurate and accountable. The best way to reach me is ${EMAIL}.` },
  { id: 'why', label: 'Why should we hire you?', src: 'CV · Dissertation', go: 'contact', next: ['tcs', 'results'],
    q: 'why hire you; why you; strengths; what makes you different; unique; value; best at; good fit',
    a: "I've shipped AI into production for real clients and measured what it did: 60% to 90% audit accuracy, over £500K a year protected, analysis cut from 3 days to 6 hours. And my research is about the hard part of AI, making answers checkable: hallucination down from 76% to 18%, and a method that checks every claim." },
  { id: 'cv', label: 'Can I see your CV?', src: 'Site', go: 'contact', next: ['contact', 'hire'],
    q: 'cv; resume; curriculum vitae; download cv; pdf',
    a: "Yes, you can download my CV from the contact section, or type cv in the terminal." },
  { id: 'github', label: 'Where is your code?', src: 'GitHub', go: 'work', next: ['research', 'contact'],
    q: 'github; code; repositories; repo; open source; source code; planningrag repo',
    a: "My GitHub is github.com/jayeetrab. PlanningRAG, the system from my dissertation, is public at github.com/jayeetrab/PlanningRag. My TCS work was for clients, so that code isn't public." },
  { id: 'site', label: 'How was this site built?', src: 'Site', go: 'top', next: ['research', 'skills'],
    q: 'this website; this site; how was this built; portfolio; three js; map; how does this ask work; are you an ai; chatbot; how do you answer; rag; chromadb; retrieval augmented generation; language model',
    a: "The site is a real 3D map (MapLibre with OpenStreetMap buildings and real terrain) with my own three.js models for the TCS tower, the bridges and the Wills Memorial Building. This Ask box is a small RAG system: my facts, written from my CV and dissertation, are embedded with BGE-small and stored in ChromaDB. Your question is embedded the same way, the closest facts are retrieved, and a Llama model on Cloudflare Workers AI answers only from them, citing each one." },
];

const SMALL = [
  { re: /\b(phone|mobile|number to call|home address|address|where do you stay|salary|pay|how old|age|birthday|date of birth|visa|married|religion)\b/i, known: false, a: `I keep personal details like that off this site. If it matters for a role, email me at ${EMAIL}.` },
  { re: /^(hi|hey|hello|hiya|yo|good (morning|afternoon|evening))\b[!. ]*$/i, a: "Hi! Ask me anything about my work, research or background. Try “What did you build at TCS?”" },
  { re: /^(thanks|thank you|cheers|ta|great|cool|nice|awesome)\b/i, a: "You're welcome. Anything else you'd like to know?" },
  { re: /^(bye|goodbye|see you)\b/i, a: `Thanks for visiting. If you'd like to talk, I'm at ${EMAIL}.` },
];

const STOP = new Set('a an and are as at be by can could did do does for from had has have how i in is it its me my of on or so that the this to was were what when where which who whom why will with would you your yours about tell please much many any some there their they us we our ever also just like jay jayeetra bhattacharjee'.split(' '));
const SYN = { worked: 'work', working: 'work', jobs: 'job', studied: 'study', studying: 'study', degrees: 'degree', projects: 'project', built: 'build', building: 'build', made: 'build', make: 'build', created: 'build', developed: 'build', llms: 'llm', models: 'model', programming: 'code', coding: 'code', live: 'based', living: 'based', hometown: 'origin', born: 'origin', email: 'contact', mail: 'contact', reach: 'contact', resume: 'cv', uni: 'university', masters: 'msc', bachelors: 'btech', dissertation: 'research', thesis: 'research', aws: 'cloud', speaks: 'speak', spoken: 'speak', hallucinations: 'hallucination', hallucinate: 'hallucination', grounded: 'grounding' };
const stem = (w) => SYN[w] ?? (w.length > 5 ? w.replace(/(ings|ing|ers|er|ed|es|s)$/, '') : w.replace(/s$/, ''));
// Questions made only of stop words need a nudge.
const REWRITE = [
  [/where (are|were) you from|where did you grow up|where('?s| is) home/i, 'origin'],
  [/where (do|are) you (live|living|based|now)|where are you now/i, 'based location'],
  [/how (does|do|did) (it|planningrag|planning rag|your research|your system|your dissertation) work/i, 'pipeline method retrieval'],
];
const toks = (t) => (REWRITE.reduce((s, [re, w]) => s.replace(re, w), t).toLowerCase().match(/[a-z0-9%£+]+/g) ?? []).filter((w) => !STOP.has(w)).map(stem);

const docs = F.map((f) => ({ f, t: [...toks(f.q), ...toks(f.q), ...toks(f.label), ...toks(f.a)] }));
const N = docs.length, avg = docs.reduce((s, d) => s + d.t.length, 0) / N;
const df = {};
docs.forEach((d) => new Set(d.t).forEach((w) => { df[w] = (df[w] || 0) + 1; }));

function score(q) {
  const qs = [...new Set(toks(q))];
  return docs.map((d) => {
    let s = 0;
    qs.forEach((w) => {
      const f = d.t.filter((x) => x === w).length;
      if (f) s += Math.log(1 + (N - df[w] + 0.5) / (df[w] + 0.5)) * (f * 2.2) / (f + 1.2 * (0.25 + 0.75 * d.t.length / avg));
    });
    return { f: d.f, s };
  }).sort((a, b) => b.s - a.s);
}

export const FACTS = F;
export const byId = (id) => F.find((f) => f.id === id);
export const search = (q) => score(q).map(({ f, s }) => ({ id: f.id, s }));     // BM25 ranking, used by the server's hybrid search
export function smallTalk(q) {
  const small = SMALL.find((s) => s.re.test(q.trim()));
  return small && { known: small.known ?? true, text: small.a, src: '', next: starters.slice(0, 3) };
}
export const starters = ['who', 'tcs', 'research', 'education', 'skills', 'hire'].map(byId);

// Returns { known, text, src, go, next } in my own words, or an honest "I don't know".
export function answer(q) {
  q = q.trim();
  const small = smallTalk(q);
  if (small) return small;
  const [top, second] = score(q);
  if (!top || top.s < 1.6) {
    return { known: false, text: `That isn't something I've written down here, so I won't guess. Ask me directly at ${EMAIL} and I'll answer it myself.`, src: '', next: starters.slice(0, 3) };
  }
  const both = second && second.s > top.s * 0.82 && second.s > 3;
  return {
    known: true,
    text: both ? `${top.f.a}\n\n${second.f.a}` : top.f.a,
    src: both ? `${top.f.src}; ${second.f.src}` : top.f.src,
    go: top.f.go,
    next: (top.f.next ?? []).map(byId).filter(Boolean),
    id: top.f.id,
  };
}

// RAG: retrieval and generation on the server; this file's keyword search answers if the server can't.
export async function rag(q) {
  q = q.trim();
  const small = smallTalk(q);
  if (small) return { ...small, engine: 'chat' };
  try {
    const res = await fetch('/api/ask', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ q }) });
    if (!res.ok) throw new Error(`ask failed (${res.status})`);
    const j = await res.json();
    if (!j.answer) throw new Error('no answer');
    const first = byId(j.sources?.[0]?.id);
    return { known: true, text: j.answer, sources: j.sources ?? [], retrieved: j.retrieved, model: j.model, total: j.total, engine: 'rag', go: first?.go, next: (first?.next ?? []).map(byId).filter(Boolean), id: first?.id };
  } catch {
    return { ...answer(q), engine: 'local' };
  }
}

// node ask.js runs the self-check.
if (typeof process !== 'undefined' && /ask\.m?js$/.test(process.argv?.[1] ?? '')) {
  const expect = {
    'what did you build at TCS?': 'tcs', 'where are you from': 'origin', 'what did you study?': 'education',
    'tell me about your dissertation': 'research', 'how much did hallucination drop': 'results', 'do you know AWS': 'cloud',
    'how can I email you': 'contact', 'which languages do you speak': 'languages', 'what is the LLM ensemble': 'ensemble',
    'who is your supervisor': 'ra', 'are you looking for a job': 'hire', 'what was your first job': 'java',
    'what tech stack do you use': 'skills', 'POS project': 'pos', 'how does planningrag work': 'how',
  };
  let bad = 0;
  for (const [q, id] of Object.entries(expect)) { const r = answer(q); if (r.id !== id) { bad++; console.log('MISS', q, '->', r.id, r.known); } }
  for (const q of ['what is your favourite food', 'do you have kids', 'what is your salary']) { if (answer(q).known) { bad++; console.log('SHOULD NOT KNOW', q, answer(q).id); } }
  console.log(bad ? `${bad} failed` : 'all ok');
}

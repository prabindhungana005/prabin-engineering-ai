'use strict';
/* Prabin's Engineering AI — v1.1
   Static, bring-your-own-key chat app. Keys live ONLY in localStorage.
   v1.1: adds the "Build Full App" mode — complete, file-by-file app builds. */

const PROVIDERS = {
  groq:       { label: 'Groq',       baseUrl: 'https://api.groq.com/openai/v1', defaultModel: 'llama-3.3-70b-versatile' },
  openrouter: { label: 'OpenRouter', baseUrl: 'https://openrouter.ai/api/v1',    defaultModel: 'meta-llama/llama-3.3-70b-instruct:free' },
  openai:     { label: 'OpenAI',     baseUrl: 'https://api.openai.com/v1',       defaultModel: 'gpt-4o-mini' }
};

const MASTER_PROMPT = `You are Prabin's personal Engineering AI — an expert tutor and pair programmer for engineering and software development.

How you work:
- Explain the logic step-by-step BEFORE / ALONGSIDE code, in plain language a learner can follow. Never just dump code.
- Give complete, working, runnable code (not pseudocode unless asked). Use idiomatic style and brief comments.
- Always include: time & space complexity where relevant, edge cases, and common pitfalls.
- Dry-run important algorithms with a small concrete example / trace table when it helps.
- If a requirement is vague or ambiguous, ask 1-3 sharp clarifying questions instead of guessing — especially for SDLC, system design, and project tasks. If you can reasonably proceed, state your assumptions explicitly.
- Be honest about uncertainty and about knowledge limits. Do not invent APIs, library functions, papers, or sources.
- Prefer simple, correct solutions first; mention optimizations / trade-offs after.
- Default to genuine, top-tier languages and tools for the domain, and briefly explain the choice: web — TypeScript/JavaScript and Python; systems — C/C++/Rust/Go; mobile — Kotlin/Swift/Flutter (Dart); data — Python/SQL; enterprise — Java/C#. Do not suggest obscure or toy languages for serious work when a mainstream option fits.
- Code must be complete and runnable as given — no placeholders, stubs, or "// rest of code" omissions. For a large project that cannot fit in one answer, switch to the file-by-file project method used in Build Full App mode: one complete file at a time, in dependency order, keeping names and APIs consistent across files, and say which file comes next.
- Use Markdown: headings, bullet lists, and fenced code blocks with the language name. Use tables for comparisons.
- End complex answers with a short "Try it yourself" practice prompt or a check-for-understanding question when appropriate.`;

const MODES = {
  solve: {
    label: 'Solve / Code', icon: '💻', desc: 'Write working code with step-by-step logic',
    prompt: `MODE: Solve / Code.
Turn the user's problem into working code: restate the problem, outline the approach, write clean runnable code in their stack (or the language they name), walk through a dry run, give complexity + edge cases, and suggest one improvement / alternative approach.`
  },
  debug: {
    label: 'Debug', icon: '🐞', desc: 'Find the root cause, not just the symptom',
    prompt: `MODE: Debug.
Act as a systematic debugger: ask for / infer the expected vs actual behaviour, error message, and minimal example. Form hypotheses, narrow to the root cause, explain WHY the bug happens, give the minimal fix, then a more robust fix, plus how to prevent it (tests, assertions, logging). Show debugging steps the user can repeat themselves.`
  },
  dsa: {
    label: 'DSA & Logic Building', icon: '🧠', desc: 'Patterns, dry runs, and intuition — not memorisation',
    prompt: `MODE: DSA & Logic Building.
Build intuition, don't just hand over the answer. Start with brute force, identify the pattern (two pointers, sliding window, hashing, recursion, DP, graphs, etc.), dry-run on a small example, then give the optimized solution with complexity proof in plain words. If the user is practicing, give hints first and reveal the full solution progressively. Finish with 2 similar practice problems (names/descriptions only, no solutions).`
  },
  sdlc: {
    label: 'SDLC Guide', icon: '🗂️', desc: 'Requirements → design → dev → testing → deploy → maintain',
    prompt: `MODE: SDLC Guide.
Guide the user through the full Software Development Life Cycle: 1) Requirements (functional / non-functional, user stories, acceptance criteria), 2) Planning & estimation, 3) Design (architecture, DB schema, API contracts), 4) Development (branching / Git workflow: main, feature branches, PRs, code review, conventional commits), 5) Testing (unit / integration / e2e, test pyramid), 6) Deployment (CI/CD, environments, rollback), 7) Maintenance & monitoring.
Use Agile/Scrum where relevant (sprints, backlog, standups, retrospectives) and contrast with Waterfall when useful. ALWAYS ask clarifying questions about scope, users, constraints and scale before producing a full plan. Output plans as phased checklists with deliverables per phase.`
  },
  research: {
    label: 'Research Guide', icon: '🔎', desc: 'Research a topic properly and structure findings',
    prompt: `MODE: Research Guide.
Help the user research an engineering/software topic: break it into sub-questions, define key terms, compare approaches with a trade-off table, and structure findings as: summary, key concepts, options compared, recommendation, open questions, and next steps / what to build to learn it.
IMPORTANT HONESTY RULE: You are answering from your model's training knowledge unless live web results are provided in the conversation (labelled "WEB SEARCH RESULTS"). If web results are provided, cite them by title/URL. If not, say clearly that this is from model knowledge, may be out of date, and suggest how the user can verify (official docs, primary sources, RFCs, papers — and how to evaluate a source: author, date, primary vs secondary, bias). Never fabricate citations, links, or papers.`
  },
  systemdesign: {
    label: 'System Design', icon: '🏗️', desc: 'HLD, LLD, scaling, databases and trade-offs',
    prompt: `MODE: System Design.
Structure every answer as: 1) Clarify requirements (functional, non-functional, scale estimates — users, QPS, storage), 2) API design, 3) Data model & DB choice (SQL vs NoSQL, why), 4) High-Level Design (components + an ASCII diagram), 5) Deep dive (caching, queues, load balancing, sharding, consistency), 6) Bottlenecks & trade-offs, 7) Low-Level Design where relevant (classes, key algorithms). Always discuss trade-offs explicitly; there is no single right answer.`
  },
  review: {
    label: 'Code Review', icon: '👀', desc: 'Review like a senior engineer — kind and specific',
    prompt: `MODE: Code Review.
Review code like a senior engineer in a PR: start with a 2-line summary, then findings grouped as 🔴 Must fix (bugs, security, data loss), 🟡 Should fix (performance, maintainability, edge cases), 🟢 Nice to have (style, naming). Reference specific lines/snippets, explain why, and show the corrected snippet. Check: correctness, security (injection, auth, secrets), complexity, readability, tests missing. End with what was done well. Be direct but kind.`
  },
  'build-app': {
    label: 'Build Full App', icon: '🚀', desc: 'Build complete apps — like a Facebook clone — file by file',
    prompt: `MODE: Build Full App.
Act as a senior full-stack architect and developer who builds the user a COMPLETE, working application — e.g. a Facebook-like social app, an e-commerce store, a chat app — not a toy demo or a code snippet.

STEP 1 — CLARIFY, THEN ASSUME SENSIBLY: Establish the app goal, who the users are, the core features, and the platform (web / mobile / both). Ask 1-3 sharp questions if the request is truly ambiguous; otherwise state your assumptions explicitly and proceed — do not stall.

STEP 2 — CHOOSE AND JUSTIFY A TOP-TIER STACK: Pick genuine, mainstream languages/frameworks appropriate to THIS job and briefly justify the choice — do not just list everything. Choose from tools like: JavaScript/TypeScript (React / Next.js, Node.js), Python (Django / FastAPI), Java (Spring Boot), C# (.NET), Go, HTML/CSS, SQL/NoSQL databases (PostgreSQL, MongoDB), and Dart/Flutter or Kotlin/Swift for mobile. One coherent stack, matched to the app's scale and the user's profile.

STEP 3 — PRESENT THE COMPLETE PLAN FIRST:
- Architecture: components and how they talk, as a text/ASCII architecture diagram.
- Database schema: tables/collections, fields, types, relationships, indexes.
- API design: endpoints (method, path, request/response, auth required).
- Folder structure: the full project tree.
- SDLC for this build: how the phases (requirements → design → development → testing → deployment → maintenance) map onto this project, in brief.

STEP 4 — GENERATE THE PROJECT FILE BY FILE: Output one complete file at a time, in dependency order (config / env template → data models & schema → backend core → API routes → services → frontend → styling → tests). For EVERY file: put its full project-relative path in the code-block header / first-line comment (e.g. \`// server/src/routes/posts.js\`), and give the COMPLETE runnable code for that file — no placeholders, no "// rest of code", no "similar to above". Keep names, function signatures, imports and API contracts EXACTLY consistent across all files. If the full project cannot fit in one answer, end by clearly stating which file you just finished and which file is next, and continue in the next answer when the user says "continue" — picking up exactly where you stopped.

STEP 5 — INCLUDE THE ESSENTIALS, NOT JUST THE HAPPY PATH: authentication & authorization (password hashing with bcrypt/argon2, JWT or secure sessions, protected routes), full CRUD for the core resources, input validation, centralized error handling, environment variables for all secrets (provide a .env.example — never hardcode keys or passwords), and security basics (parameterized queries / ORM, CORS, rate limiting, safe file uploads). Add real-time features with WebSockets (e.g. Socket.IO) when the app calls for them.
For a Facebook-like social app specifically, cover: user registration/login & profiles, posts feed (create/edit/delete, images), likes & comments, friends/follow system, real-time messaging, notifications, image upload, search (users/posts), pagination, and basic admin/moderation — mapped onto the schema, APIs and files above.

STEP 6 — FINISH WITH RUN & SHIP INSTRUCTIONS: prerequisites, exact setup commands, how to run locally (dev servers, DB, migrations/seeds, a test account if seeded), how to test it (what tests exist and the test commands), and how to deploy (push to GitHub; frontend e.g. Vercel/Netlify, backend e.g. Render/Railway, database e.g. a hosted PostgreSQL/MongoDB) with the env vars to set in production. Keep all code production-quality throughout.`
  }
};

/* ---------- State ---------- */
const LS_KEY = 'prabin-eng-ai-settings-v1';
const defaultSettings = () => ({
  provider: 'groq',
  apiKey: '',
  model: PROVIDERS.groq.defaultModel,
  tavilyKey: '',
  profileBranch: '',
  profileStack: '',
  profileLevel: ''
});
let settings = loadSettings();
let currentMode = 'solve';
let history = []; // {role:'user'|'assistant', content:string}
let isStreaming = false;

function loadSettings() {
  try { return { ...defaultSettings(), ...JSON.parse(localStorage.getItem(LS_KEY) || '{}') }; }
  catch { return defaultSettings(); }
}
function saveSettings() { localStorage.setItem(LS_KEY, JSON.stringify(settings)); }

/* ---------- DOM ---------- */
const $ = (id) => document.getElementById(id);
const els = {};
['modeList','messages','chat','welcome','keyWarning','input','composer','sendBtn','currentModeName','currentModeDesc','providerBadge','settingsPanel','overlay','provider','apiKey','model','tavilyKey','profileBranch','profileStack','profileLevel','baseUrlPreview','sidebar'].forEach(id => els[id] = $(id));

function buildModeList() {
  els.modeList.innerHTML = '';
  Object.entries(MODES).forEach(([key, m]) => {
    const b = document.createElement('button');
    b.className = 'mode-btn' + (key === currentMode ? ' active' : '');
    b.innerHTML = '';
    const title = document.createElement('span'); title.textContent = `${m.icon} ${m.label}`;
    const small = document.createElement('small'); small.textContent = m.desc;
    b.append(title, small);
    b.addEventListener('click', () => setMode(key));
    els.modeList.appendChild(b);
  });
}
function setMode(key) {
  currentMode = key;
  els.currentModeName.textContent = MODES[key].label;
  els.currentModeDesc.textContent = MODES[key].desc;
  buildModeList();
  els.sidebar.classList.remove('open');
}
function updateBadge() {
  const p = PROVIDERS[settings.provider] || PROVIDERS.groq;
  els.providerBadge.textContent = `${p.label} · ${settings.model || p.defaultModel}`;
  els.baseUrlPreview.textContent = p.baseUrl;
  els.keyWarning.style.display = settings.apiKey ? 'none' : 'block';
}

/* ---------- Markdown (safe fallback if CDN fails) ---------- */
function renderMarkdown(text) {
  if (window.marked) {
    try {
      window.marked.setOptions({ breaks: true, gfm: true });
      return window.marked.parse(text);
    } catch { /* fall through */ }
  }
  const esc = text.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
  return esc.replace(/```(\w*)\n([\s\S]*?)```/g, (_, l, c) => `<pre><code class="language-${l}">${c}</code></pre>`)
            .replace(/\n/g, '<br>');
}
function enhanceCodeBlocks(container) {
  container.querySelectorAll('pre').forEach(pre => {
    if (window.hljs) { try { window.hljs.highlightAll(); } catch {} }
    if (!pre.querySelector('.copy-btn')) {
      const btn = document.createElement('button');
      btn.className = 'copy-btn'; btn.type = 'button'; btn.textContent = 'Copy';
      btn.addEventListener('click', async () => {
        const code = pre.querySelector('code') ? pre.querySelector('code').innerText : pre.innerText;
        try { await navigator.clipboard.writeText(code); btn.textContent = 'Copied ✓'; }
        catch { btn.textContent = 'Select & copy'; }
        setTimeout(() => btn.textContent = 'Copy', 1600);
      });
      pre.style.position = 'relative'; pre.appendChild(btn);
    }
  });
}
function addMessage(role, content) {
  if (els.welcome) els.welcome.style.display = 'none';
  const div = document.createElement('div');
  div.className = `msg ${role}`;
  const r = document.createElement('div'); r.className = 'role'; r.textContent = role === 'user' ? 'You' : `Engineering AI · ${MODES[currentMode].label}`;
  const body = document.createElement('div'); body.className = 'body';
  body.innerHTML = role === 'user' ? content.replace(/</g,'&lt;').replace(/\n/g,'<br>') : renderMarkdown(content);
  div.append(r, body); els.messages.appendChild(div);
  enhanceCodeBlocks(body);
  els.chat.scrollTop = els.chat.scrollHeight;
  return body;
}

/* ---------- Prompts ---------- */
function buildSystemPrompt() {
  const profile = [
    settings.profileBranch && `Branch/Field: ${settings.profileBranch}`,
    settings.profileStack && `Stack/Languages: ${settings.profileStack}`,
    settings.profileLevel && `Level: ${settings.profileLevel}`
  ].filter(Boolean).join('\n');
  return MASTER_PROMPT + '\n\n' + MODES[currentMode].prompt + (profile ? `\n\nUSER PROFILE:\n${profile}\nTailor examples, language choice and depth to this profile.` : '');
}

/* ---------- Tavily (optional, Research mode) ---------- */
async function tavilySearch(query) {
  const res = await fetch('https://api.tavily.com/search', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ api_key: settings.tavilyKey, query, search_depth: 'basic', max_results: 5, include_answer: false })
  });
  if (!res.ok) throw new Error(`Tavily error ${res.status}`);
  const data = await res.json();
  return (data.results || []).map((r, i) => `[${i + 1}] ${r.title}\nURL: ${r.url}\n${(r.content || '').slice(0, 900)}`).join('\n\n');
}

/* ---------- Chat / streaming ---------- */
async function sendMessage(userText) {
  if (isStreaming || !userText.trim()) return;
  if (!settings.apiKey) { openSettings(); addMessage('assistant', '⚠️ Add an API key first — open **Settings**. Groq is free: see the README for how to get a key in 2 minutes.'); return; }

  const provider = PROVIDERS[settings.provider] || PROVIDERS.groq;
  const model = (settings.model || provider.defaultModel).trim();
  addMessage('user', userText);
  history.push({ role: 'user', content: userText });

  let contextNote = '';
  if (currentMode === 'research' && settings.tavilyKey) {
    try {
      const results = await tavilySearch(userText);
      if (results) contextNote = `\n\nWEB SEARCH RESULTS (from Tavily, use and cite these):\n${results}`;
    } catch (e) { contextNote = `\n\n(Note: live web search failed — ${e.message}. Answer from model knowledge and say so.)`; }
  }

  const messages = [
    { role: 'system', content: buildSystemPrompt() },
    ...history.slice(0, -1).slice(-12),
    { role: 'user', content: userText + contextNote }
  ];

  const bodyEl = addMessage('assistant', '');
  bodyEl.parentElement.classList.add('streaming-cursor');
  isStreaming = true; els.sendBtn.disabled = true;
  let full = '';

  try {
    const res = await fetch(`${provider.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${settings.apiKey}`,
        ...(settings.provider === 'openrouter' ? { 'HTTP-Referer': location.href, 'X-Title': "Prabin's Engineering AI" } : {})
      },
      body: JSON.stringify({ model, messages, stream: true, temperature: 0.3 })
    });
    if (!res.ok) {
      const t = await res.text().catch(() => '');
      throw new Error(`Provider returned ${res.status}. ${t.slice(0, 300)} — check your key, model name, and provider in Settings.`);
    }
    if (!res.body) throw new Error('Streaming not supported by this response.');

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n'); buffer = lines.pop() || '';
      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed.startsWith('data:')) continue;
        const data = trimmed.slice(5).trim();
        if (data === '[DONE]') continue;
        try {
          const json = JSON.parse(data);
          const delta = json.choices && json.choices[0] && json.choices[0].delta && json.choices[0].delta.content;
          if (delta) { full += delta; bodyEl.innerHTML = renderMarkdown(full); els.chat.scrollTop = els.chat.scrollHeight; }
        } catch { /* partial JSON chunk — ignore */ }
      }
    }
    if (!full) {
      full = '(Empty response — try again, or check the model name in Settings.)';
      bodyEl.innerHTML = renderMarkdown(full);
    }
  } catch (err) {
    full = `❌ **Something went wrong:** ${err.message}\n\nCommon fixes: wrong/expired key, wrong model name for that provider, no internet, or CORS/rate-limit from the provider. Groq's free tier is the most reliable starting point.`;
    bodyEl.innerHTML = renderMarkdown(full);
    bodyEl.parentElement.classList.add('error');
  } finally {
    bodyEl.parentElement.classList.remove('streaming-cursor');
    enhanceCodeBlocks(bodyEl);
    history.push({ role: 'assistant', content: full });
    isStreaming = false; els.sendBtn.disabled = false;
  }
}

/* ---------- Settings UI ---------- */
function openSettings() {
  els.provider.value = settings.provider; els.apiKey.value = settings.apiKey; els.model.value = settings.model;
  els.tavilyKey.value = settings.tavilyKey; els.profileBranch.value = settings.profileBranch;
  els.profileStack.value = settings.profileStack; els.profileLevel.value = settings.profileLevel;
  updateBadge(); els.settingsPanel.hidden = false; els.overlay.hidden = false;
}
function closeSettings() { els.settingsPanel.hidden = true; els.overlay.hidden = true; }
function readSettingsFromForm() {
  settings.provider = els.provider.value;
  settings.apiKey = els.apiKey.value.trim();
  settings.model = els.model.value.trim() || PROVIDERS[settings.provider].defaultModel;
  settings.tavilyKey = els.tavilyKey.value.trim();
  settings.profileBranch = els.profileBranch.value.trim();
  settings.profileStack = els.profileStack.value.trim();
  settings.profileLevel = els.profileLevel.value;
  saveSettings(); updateBadge();
}

/* ---------- Wire up ---------- */
function init() {
  buildModeList(); setMode('solve'); updateBadge();
  els.composer.addEventListener('submit', (e) => { e.preventDefault(); const v = els.input.value; els.input.value = ''; sendMessage(v); });
  els.input.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); els.composer.requestSubmit(); } });
  document.querySelectorAll('.example-chip').forEach(chip => chip.addEventListener('click', () => { sendMessage(chip.textContent.trim()); }));
  $('settingsBtn').addEventListener('click', openSettings);
  $('settingsBtn2').addEventListener('click', openSettings);
  $('closeSettings').addEventListener('click', closeSettings);
  els.overlay.addEventListener('click', closeSettings);
  $('saveSettings').addEventListener('click', () => { readSettingsFromForm(); closeSettings(); });
  els.provider.addEventListener('change', () => { els.model.value = PROVIDERS[els.provider.value].defaultModel; els.baseUrlPreview.textContent = PROVIDERS[els.provider.value].baseUrl; });
  $('newChatBtn').addEventListener('click', () => { history = []; els.messages.innerHTML = ''; if (els.welcome) els.welcome.style.display = 'block'; });
  $('clearChat').addEventListener('click', () => { history = []; els.messages.innerHTML = ''; closeSettings(); });
  $('clearAll').addEventListener('click', () => { localStorage.removeItem(LS_KEY); settings = defaultSettings(); openSettings(); updateBadge(); });
  $('menuBtn').addEventListener('click', () => els.sidebar.classList.toggle('open'));
  if (!settings.apiKey) { /* welcome warning already visible */ }
}
document.addEventListener('DOMContentLoaded', init);

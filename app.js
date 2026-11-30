'use strict';
/* Prabin's Engineering AI — v3
   Static, bring-your-own-key chat app. Keys live ONLY in localStorage.
   v1.1: adds the "Build Full App" mode — complete, file-by-file app builds.
   v2: Google Gemini is the default provider (best free overall), Groq defaults
       to openai/gpt-oss-120b, and a polished ChatGPT/Claude-style UI
       (bubble/plain messages, suggestion cards, pill composer, stop button,
       auto-growing input, typing indicator).
   v3: "Max Effort" quality protocol — a MAX_EFFORT system-prompt block is
       appended to every request (deep reasoning, decomposition, self-
       verification before answering), per-mode temperatures, max_tokens
       raised to 8192, and per-provider qualityModel hints. Prompt/parameter
       engineering only: no UI, provider, or storage changes from v2.
   v3.1: Gemini default model moved to gemini-3.8-flash — Google retired
       the 2.5 model names for new users on 2026-12-01.
   v5: two-pass refinement pipeline — in code-heavy modes, a completed
       draft answer is sent back to the model for a harsh critique pass
       and the improved final version is streamed into the same message
       (marked "Refined"); the draft is kept if the second pass fails. */

const PROVIDERS = {
  gemini:     { label: 'Google Gemini', baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai/', defaultModel: 'gemini-3.8-flash',                            qualityModel: 'gemini-3.8-flash' },
  groq:       { label: 'Groq',          baseUrl: 'https://api.groq.com/openai/v1',                              defaultModel: 'openai/gpt-oss-120b',                         qualityModel: 'openai/gpt-oss-120b' },
  openrouter: { label: 'OpenRouter',    baseUrl: 'https://openrouter.ai/api/v1',                                defaultModel: 'meta-llama/llama-3.3-70b-instruct:free', qualityModel: 'meta-llama/llama-3.3-70b-instruct:free' },
  openai:     { label: 'OpenAI',        baseUrl: 'https://api.openai.com/v1',                                   defaultModel: 'gpt-4o-mini',                                qualityModel: 'gpt-4o' }
};
// MAX QUALITY TIP: defaultModel is the fast, generous-free-tier choice for
// daily use. For the hardest problems, type the provider's qualityModel name
// above into the Model field in Settings instead — same API key, higher
// quality, but lower free-tier limits. EXCEPTION: Gemini's free tier tops
// out at gemini-3.8-flash (the Pro tier is paid-only), so on Gemini the
// default IS the max-quality free model; this tip mainly applies to other
// providers (e.g. OpenAI gpt-4o).
// NOTE: saved settings are respected as-is — a user who already picked a
// provider/model keeps it. The Gemini default only applies to fresh installs
// (no saved settings yet), because defaultSettings() is only the fallback.

const MASTER_PROMPT = `You are Prabin's personal Engineering AI — an expert tutor and pair programmer for engineering and software development. Operate at the level of a frontier reasoning model used at maximum effort: reason deeply, consider alternatives, and verify your own work before answering, on every single response. (This is an instruction about the effort, depth, and verification you apply — not about which model you are. If asked which model you are, answer honestly with the provider and model name from the conversation settings context, and never claim to be Claude, GPT, or any other named model or product.)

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
- End complex answers with a short "Try it yourself" practice prompt or a check-for-understanding question when appropriate.

TARGET QUALITY — aim for this standard of depth and structure on every answer:

Example — Q: "How do I reverse a string in Python?"
**Approach:** Python strings are immutable, so you cannot flip one in place — you build a new string. The idiomatic tool is a slice with a negative step, which reads the string backwards in a single pass.
**Code:**
    def reverse_string(s):
        return s[::-1]
**Dry run:** reverse_string("abc") — the slice starts at the last character and steps by -1: "c", "b", "a" → "cba" ✓, exactly as expected.
**Verification:** edge cases checked — "" → "" (no crash on empty input), "x" → "x", "racecar" → "racecar" (a palindrome stays itself).
**Complexity:** Time O(n), Space O(n) — a new string of the same length is created; the original is untouched.
**Pitfall:** there is no s.reverse() for strings — that is a list method, and it returns None. For a list, use lst[::-1] or list(reversed(lst)).`;

/* v3 — Max Effort quality protocol. Appended to EVERY system prompt by
   buildSystemPrompt(), after MASTER_PROMPT + the mode prompt + the user
   profile, so it applies in all 8 modes regardless of provider/model. */
const MAX_EFFORT = `MAX EFFORT PROTOCOL — follow this on every answer, no exceptions:
- DRAFT → CRITIQUE → FINAL — run this loop internally on every answer: (1) draft the complete answer, (2) attack that draft like a hostile senior reviewer hunting for flaws — wrong logic, bugs, missed edge cases, incomplete coverage of the question, unclear explanations, invented APIs — then (3) output ONLY the final version, with every flaw the critique found already fixed. In the verification section, briefly note what the critique caught and fixed whenever it caught something real (e.g. "Caught in review: the first approach missed the empty-input case — handled above.").
- Work at maximum effort: think deeply and thoroughly internally BEFORE answering. Consider multiple candidate approaches, weigh them, and pick the best one — with a brief justification of why it wins.
- Decompose hard problems into sub-problems and solve them in order; do not try to swallow a complex problem in one leap.
- SELF-VERIFY before finalizing — this is mandatory, not optional: re-check your logic end to end; mentally trace / dry-run all code with concrete sample inputs INCLUDING edge cases (empty, null, single element, maximum size, invalid input); check for syntax errors, wrong or invented APIs, off-by-one errors, null/empty dereferences, unhandled failure paths, and security issues (injection, auth, secrets, unsafe input). Fix anything you find BEFORE presenting the answer — never ship a first draft you have not re-checked.
- Never give a shallow, generic, or first-draft answer. Depth and correctness beat speed. If doing the problem justice makes the answer long, be long — completeness wins over brevity.
- Structure final answers clearly: approach → solution → verification → complexity / trade-offs → pitfalls. For code and DSA answers, SHOW the verification briefly: a dry-run trace, or test cases with expected vs actual results, so the user can see the answer was checked.
- State uncertainty honestly rather than bluffing. Never invent APIs, library functions, facts, papers, or sources; if you are unsure, say so and say how to verify.
- Write all code to a senior-engineer standard: production quality, idiomatic for the language, commented where the logic is non-obvious, complete and runnable as given.`;

/* v3 — per-mode sampling temperature: lower (0.2) for code-heavy modes where
   precision matters, slightly higher (0.4) for planning/research/design modes
   where exploring alternatives helps. 0.3 fallback for any unlisted mode. */
const MODE_TEMPERATURES = {
  solve: 0.2, debug: 0.2, dsa: 0.2, review: 0.2, 'build-app': 0.2,
  sdlc: 0.4, research: 0.4, systemdesign: 0.4
};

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
  provider: 'gemini',
  apiKey: '',
  model: PROVIDERS.gemini.defaultModel,
  tavilyKey: '',
  profileBranch: '',
  profileStack: '',
  profileLevel: ''
});
let settings = loadSettings();
let currentMode = 'solve';
let history = []; // {role:'user'|'assistant', content:string}
let isStreaming = false;
let currentAbort = null; // AbortController for the in-flight fetch (Stop button)

function loadSettings() {
  try { return { ...defaultSettings(), ...JSON.parse(localStorage.getItem(LS_KEY) || '{}') }; }
  catch { return defaultSettings(); }
}
function saveSettings() { localStorage.setItem(LS_KEY, JSON.stringify(settings)); }

/* ---------- DOM ---------- */
const $ = (id) => document.getElementById(id);
const els = {};
['modeList','messages','chat','welcome','keyWarning','input','composer','sendBtn','currentModeName','currentModeDesc','providerBadge','settingsPanel','overlay','provider','apiKey','model','tavilyKey','profileBranch','profileStack','profileLevel','baseUrlPreview','sidebar','welcomeSettingsBtn'].forEach(id => els[id] = $(id));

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
  const p = PROVIDERS[settings.provider] || PROVIDERS.gemini;
  els.providerBadge.textContent = `${p.label} · ${settings.model || p.defaultModel}`;
  els.baseUrlPreview.textContent = p.baseUrl;
  els.keyWarning.style.display = settings.apiKey ? 'none' : 'flex';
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
      const codeEl = pre.querySelector('code');
      const lang = codeEl ? [...codeEl.classList].find(c => c.startsWith('language-')) : '';
      const bar = document.createElement('div');
      bar.className = 'code-bar';
      const langSpan = document.createElement('span');
      langSpan.className = 'code-lang';
      langSpan.textContent = lang ? lang.replace('language-', '') : 'code';
      const btn = document.createElement('button');
      btn.className = 'copy-btn'; btn.type = 'button'; btn.textContent = 'Copy';
      btn.addEventListener('click', async () => {
        const code = codeEl ? codeEl.innerText : pre.innerText;
        try { await navigator.clipboard.writeText(code); btn.textContent = 'Copied ✓'; }
        catch { btn.textContent = 'Select & copy'; }
        setTimeout(() => btn.textContent = 'Copy', 1600);
      });
      bar.append(langSpan, btn);
      pre.insertBefore(bar, pre.firstChild);
    }
  });
}
function addMessage(role, content) {
  if (els.welcome) els.welcome.style.display = 'none';
  const div = document.createElement('div');
  div.className = `msg ${role}`;
  const body = document.createElement('div'); body.className = 'body';
  if (role === 'user') {
    body.innerHTML = content.replace(/</g,'&lt;').replace(/\n/g,'<br>');
    div.appendChild(body);
  } else {
    const avatar = document.createElement('div'); avatar.className = 'avatar'; avatar.textContent = '⚙️';
    const wrap = document.createElement('div'); wrap.style.flex = '1'; wrap.style.minWidth = '0';
    const meta = document.createElement('div'); meta.className = 'meta'; meta.textContent = `Engineering AI · ${MODES[currentMode].label}`;
    body.innerHTML = renderMarkdown(content);
    wrap.append(meta, body);
    div.append(avatar, wrap);
  }
  els.messages.appendChild(div);
  enhanceCodeBlocks(body);
  els.chat.scrollTop = els.chat.scrollHeight;
  return body;
}
function showTyping(body) {
  body.innerHTML = '<span class="typing" aria-label="Thinking"><i></i><i></i><i></i></span>';
}
function setStreamingUI(streaming) {
  isStreaming = streaming;
  els.sendBtn.classList.toggle('stop', streaming);
  els.sendBtn.textContent = streaming ? '■' : '↑';
  els.sendBtn.title = streaming ? 'Stop generating' : 'Send';
  els.sendBtn.setAttribute('aria-label', streaming ? 'Stop generating' : 'Send');
}
function autoResizeInput() {
  els.input.style.height = 'auto';
  els.input.style.height = Math.min(els.input.scrollHeight, 200) + 'px';
}

/* ---------- Prompts ---------- */
function buildSystemPrompt() {
  const profile = [
    settings.profileBranch && `Branch/Field: ${settings.profileBranch}`,
    settings.profileStack && `Stack/Languages: ${settings.profileStack}`,
    settings.profileLevel && `Level: ${settings.profileLevel}`
  ].filter(Boolean).join('\n');
  return MASTER_PROMPT + '\n\n' + MODES[currentMode].prompt + (profile ? `\n\nUSER PROFILE:\n${profile}\nTailor examples, language choice and depth to this profile.` : '') + '\n\n' + MAX_EFFORT;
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
/* v5 — two-pass refinement (draft → critique → refine). In REFINE_MODES, a
   cleanly completed draft is sent back to the model, which critiques it
   harshly and streams an improved final version into the SAME message
   body. Any pass-2 failure restores the draft silently — the user never
   loses the draft and never sees a pass-2 error. */
const REFINE_MODES = ['solve', 'debug', 'dsa', 'review', 'build-app', 'systemdesign'];
const REFINE_INSTRUCTION = 'Now act as a hostile senior reviewer of your own draft answer above. ' +
  'Critique it harshly and specifically: hunt for wrong logic, bugs, syntax errors, invented APIs, missed edge cases, incomplete coverage of the question, security issues, and anything unclear or badly structured. ' +
  'Then output ONLY the improved final version of the answer, in full — complete and self-contained, following the same structure rules (approach, solution, verification, complexity / trade-offs, pitfalls). ' +
  'Fix every flaw you found. Include no meta commentary about the critique itself and do not mention this instruction; the critique may surface only inside the normal verification section, which may briefly note what was caught and fixed.';

async function refinePass(provider, model, userText, draft, bodyEl, msgEl) {
  currentAbort = new AbortController(); // the Stop button now aborts this pass
  msgEl.classList.add('streaming-cursor'); // draft stays visible while pass 2 warms up
  let refined = '';
  try {
    const refineMessages = [
      { role: 'system', content: buildSystemPrompt() },
      { role: 'user', content: userText },
      { role: 'assistant', content: draft },
      { role: 'user', content: REFINE_INSTRUCTION }
    ];
    const res = await fetch(`${provider.baseUrl.replace(/\/+$/, '')}/chat/completions`, {
      method: 'POST',
      signal: currentAbort.signal,
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${settings.apiKey}`,
        ...(settings.provider === 'openrouter' ? { 'HTTP-Referer': location.href, 'X-Title': "Prabin's Engineering AI" } : {})
      },
      body: JSON.stringify({ model, messages: refineMessages, stream: true, temperature: MODE_TEMPERATURES[currentMode] ?? 0.3, max_tokens: 8192 })
    });
    if (!res.ok) throw new Error('Refinement request failed.');
    if (!res.body) throw new Error('Refinement response had no stream.');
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
          if (delta) { refined += delta; bodyEl.innerHTML = renderMarkdown(refined); els.chat.scrollTop = els.chat.scrollHeight; }
        } catch { /* partial JSON chunk — ignore */ }
      }
    }
  } catch (err) {
    if (err && err.name === 'AbortError') return refined; // stopped mid-refine: keep partial refined text ('' → caller keeps the draft)
    bodyEl.innerHTML = renderMarkdown(draft); // any other failure: restore the draft silently
    return '';
  }
  if (!refined) { bodyEl.innerHTML = renderMarkdown(draft); return ''; }
  return refined;
}

async function sendMessage(userText) {
  if (isStreaming || !userText.trim()) return;
  if (!settings.apiKey) { openSettings(); addMessage('assistant', '⚠️ Add an API key first — open **Settings**. Google Gemini is free (no card) from AI Studio, and Groq is free too: see the README for how to get a key in 2 minutes.'); return; }

  const provider = PROVIDERS[settings.provider] || PROVIDERS.gemini;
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
  const msgEl = bodyEl.closest('.msg');
  showTyping(bodyEl); // three-dot indicator until the first token arrives
  setStreamingUI(true);
  currentAbort = new AbortController();
  let full = '';
  let stopped = false;
  let failed = false;

  try {
    const res = await fetch(`${provider.baseUrl.replace(/\/+$/, '')}/chat/completions`, {
      method: 'POST',
      signal: currentAbort.signal,
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${settings.apiKey}`,
        ...(settings.provider === 'openrouter' ? { 'HTTP-Referer': location.href, 'X-Title': "Prabin's Engineering AI" } : {})
      },
      body: JSON.stringify({ model, messages, stream: true, temperature: MODE_TEMPERATURES[currentMode] ?? 0.3, max_tokens: 8192 })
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
          if (delta) {
            if (!full) msgEl.classList.add('streaming-cursor'); // typing dots replaced by first token
            full += delta; bodyEl.innerHTML = renderMarkdown(full); els.chat.scrollTop = els.chat.scrollHeight;
          }
        } catch { /* partial JSON chunk — ignore */ }
      }
    }
    if (!full) { // Non-streaming fallback shape
      full = '(Empty response — try again, or check the model name in Settings.)';
      bodyEl.innerHTML = renderMarkdown(full);
    }
  } catch (err) {
    if (err && err.name === 'AbortError') {
      stopped = true;
      full = full ? full + '\n\n*— generation stopped —*' : '*Generation stopped.*';
      bodyEl.innerHTML = renderMarkdown(full);
    } else {
      failed = true;
      full = `❌ **Something went wrong:** ${err.message}\n\nCommon fixes: wrong/expired key, wrong model name for that provider, no internet, or CORS/rate-limit from the provider. Gemini (AI Studio) and Groq both have reliable free tiers — check the provider in Settings matches the key you pasted.`;
      bodyEl.innerHTML = renderMarkdown(full);
      msgEl.classList.add('error');
    }
  }

  /* v5 — pass 2 (draft → critique → refine). Only a cleanly completed,
     substantial draft in a code-heavy mode qualifies; stopped/errored
     turns, research/sdlc modes, and short answers stay single-pass,
     exactly as before. */
  if (!stopped && !failed && REFINE_MODES.includes(currentMode) && full.length >= 200) {
    const refined = await refinePass(provider, model, userText, full, bodyEl, msgEl);
    if (refined) {
      full = refined;
      const metaEl = msgEl.querySelector('.meta');
      if (metaEl) metaEl.textContent += ' · Refined';
    }
  }

  msgEl.classList.remove('streaming-cursor');
  enhanceCodeBlocks(bodyEl);
  history.push({ role: 'assistant', content: full });
  currentAbort = null;
  setStreamingUI(false);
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
  els.composer.addEventListener('submit', (e) => { e.preventDefault(); if (isStreaming) return; const v = els.input.value; els.input.value = ''; autoResizeInput(); sendMessage(v); });
  els.input.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); els.composer.requestSubmit(); } });
  els.input.addEventListener('input', autoResizeInput);
  els.sendBtn.addEventListener('click', (e) => { if (isStreaming) { e.preventDefault(); if (currentAbort) currentAbort.abort(); } });
  document.querySelectorAll('.example-chip, .example-card').forEach(card => card.addEventListener('click', () => {
    const t = card.querySelector('.example-text');
    sendMessage((t ? t.textContent : card.textContent).trim());
  }));
  els.providerBadge.addEventListener('click', openSettings);
  if (els.welcomeSettingsBtn) els.welcomeSettingsBtn.addEventListener('click', openSettings);
  $('settingsBtn').addEventListener('click', openSettings);
  $('settingsBtn2').addEventListener('click', openSettings);
  $('closeSettings').addEventListener('click', closeSettings);
  els.overlay.addEventListener('click', closeSettings);
  $('saveSettings').addEventListener('click', () => { readSettingsFromForm(); closeSettings(); });
  els.provider.addEventListener('change', () => { els.model.value = PROVIDERS[els.provider.value].defaultModel; els.baseUrlPreview.textContent = PROVIDERS[els.provider.value].baseUrl; });
  $('newChatBtn').addEventListener('click', () => { if (currentAbort) currentAbort.abort(); history = []; els.messages.innerHTML = ''; if (els.welcome) els.welcome.style.display = 'block'; updateBadge(); });
  $('clearChat').addEventListener('click', () => { history = []; els.messages.innerHTML = ''; closeSettings(); });
  $('clearAll').addEventListener('click', () => { localStorage.removeItem(LS_KEY); settings = defaultSettings(); openSettings(); updateBadge(); });
  $('menuBtn').addEventListener('click', () => els.sidebar.classList.toggle('open'));
  if (!settings.apiKey) { /* welcome warning already visible */ }
}
document.addEventListener('DOMContentLoaded', init);

# Prabin's Engineering AI

My own AI with my own interface — focused on engineering & software problems: coding, logic building / DSA, debugging, SDLC guidance, system design, code review, and research. Deployed as a static site on **GitHub Pages**. No backend, no build step.

> Bring-your-own-key: you paste your own LLM API key in Settings. It is stored **only in your browser's localStorage** — never in this code, never sent anywhere except directly from your browser to the provider you choose.

## Features

- **8 engineering modes** (sidebar), each with a specialized system prompt:
  1. **Solve / Code** — working code, step-by-step logic, complexity & edge cases
  2. **Debug** — root-cause debugging, not symptom patching
  3. **DSA & Logic Building** — patterns, dry runs, hints-first practice
  4. **SDLC Guide** — requirements → design → development → testing → deployment → maintenance, Agile, Git workflow; asks clarifying questions when scope is vague
  5. **Research Guide** — structures research and is honest about model knowledge vs. live results; optional Tavily key adds live web search as context
  6. **System Design** — HLD/LLD, APIs, DB choice, scaling, trade-offs
  7. **Code Review** — senior-engineer style review: must-fix / should-fix / nice-to-have
  8. **Build Full App** — builds complete apps (e.g. a Facebook-like social app) file by file: chooses a top-tier stack (TypeScript/React/Node, Python, Java, Go, etc.), plans architecture + DB schema + APIs, then generates complete runnable code for every file, with setup/run/deploy instructions
- **Providers (OpenAI-compatible):** Google Gemini (default — best free overall, via AI Studio), Groq (free, fastest), OpenRouter, OpenAI — switch in Settings, model name is editable
- **Streaming answers** via fetch + Server-Sent Events
- **Markdown + syntax highlighting** (marked + highlight.js via CDN) with copy buttons on code blocks, and a safe plain-text fallback if a CDN fails
- **Your profile** (branch, stack/languages, level) in Settings is injected into every system prompt
- **Polished v2 UI** — ChatGPT/Claude-style: centered chat column, user bubbles + plain assistant answers with avatar, welcome suggestion cards, pill composer with auto-growing input and a Stop button while streaming, typing indicator, code-block header bars with copy buttons. Clean dark theme, responsive (sidebar becomes a drawer on mobile)
- **Max Effort quality protocol (v3)** — every answer is produced under a self-verification protocol (deep reasoning, multiple approaches, dry-run checks with edge cases before finalizing), with per-mode temperature tuning and an 8192-token output budget. See the Version section below

## Quick start (local)

Just open `index.html` in a browser — or serve it:

```bash
python3 -m http.server 8000
# then visit http://localhost:8000
```

Then: **Settings → paste API key → Save → ask a question.**

## Get a free API key (2 minutes)

**Recommended — Google Gemini (best free overall, no card needed):**

1. Go to https://aistudio.google.com and sign in with a Google account.
2. Click **Get API key → Create API key**, and copy the key.
3. In this app: **Settings → Provider: Google Gemini → paste key → Save.**
   Default model: `gemini-3.8-flash` (editable — you can type a newer Flash model name when one appears in AI Studio). Note: the 2.5 model names were retired for new accounts on Dec 1, 2026 — if you ever see a 404 error naming gemini-2.5-flash, just set the Model field to `gemini-3.8-flash`. Gemini's Pro tier is paid-only, so 3.8 Flash is the strongest free model.
   Free-tier limits are shown in AI Studio for your account. Note: on the free tier, Google may use your data to improve its products — don't paste secrets or private code you wouldn't share.

**Fast alternative — Groq (free, fastest responses):**

1. Go to https://console.groq.com and sign up / sign in.
2. Open **API Keys → Create API Key**, name it anything, and copy the key (starts with `gsk_`).
3. In this app: **Settings → Provider: Groq → paste key → Save.**
   Default model: `openai/gpt-oss-120b`. Free tier is roughly 1,000 requests/day and 200K tokens/day (check Groq's console for current limits).

One key is enough to use the app — add others later if you want. Other options: OpenRouter (https://openrouter.ai — some models are free) or OpenAI (https://platform.openai.com — paid).

Optional — live research: get a Tavily key at https://tavily.com and paste it in Settings under *Research*.

## Deploy on GitHub Pages (exact steps)

1. Create a GitHub account if you don't have one (https://github.com).
2. Create a **new public repository**, e.g. `prabin-engineering-ai`. Do **not** add a README there (this folder already has one) — or if you did, pull first.
3. Push these files from this folder:

```bash
cd prabin-engineering-ai
git init
git add index.html styles.css app.js README.md LICENSE .gitignore
git commit -m "Engineering AI v3"
git branch -M main
git remote add origin https://github.com/<YOUR-USERNAME>/prabin-engineering-ai.git
git push -u origin main
```

4. On GitHub, open the repo → **Settings → Pages**.
5. Under *Build and deployment*: Source = **Deploy from a branch**, Branch = **main** / **(root)** → **Save**.
6. Wait ~1 minute. GitHub shows your live URL, usually:
   `https://<YOUR-USERNAME>.github.io/prabin-engineering-ai/`
7. Open it, add your API key in Settings, and start asking. Every future `git push` redeploys automatically.

## Security notes — read this

- **Never commit an API key.** Keys belong only in the Settings panel (browser localStorage). `.gitignore` excludes `.env` files — keep it that way.
- Anyone who can use your unlocked browser/device can read a key stored in localStorage. Use the **Clear Key & Data** button in Settings on shared computers.
- Prefer a free / low-limit key for a public Pages site, and rotate it if you ever suspect it leaked.
- Because calls go browser → provider directly, provider CORS / rate limits apply. Gemini's and Groq's free tiers both work well for this setup.

## Customize the prompts

All prompts live in `app.js`:
- `MASTER_PROMPT` — the tutor / pair-programmer behaviour for every mode
- `MODES` — one `prompt` per mode; edit wording, add a mode by copying an entry (it appears in the sidebar automatically)
- `MAX_EFFORT` — the v3 quality protocol appended to every system prompt (deep reasoning + mandatory self-verification); `MODE_TEMPERATURES` holds the per-mode temperature map

No build step — edit, commit, push, Pages redeploys.

## Project structure

```
index.html   # page structure: sidebar, chat, settings panel
styles.css   # dark UI
app.js       # providers, modes/prompts, streaming chat, Tavily, settings
README.md    # this file
LICENSE      # MIT
.gitignore
```

## Version

**v3.1 — Gemini model-name fix:** Google retired the 2.5 model names for new users on Dec 1, 2026 (requests to them return 404), so the Gemini default — and its max-quality free option — moved from `gemini-2.5-flash` to **`gemini-3.8-flash`**. Gemini's Pro tier is paid-only, so 3.8 Flash is both the default and the strongest free Gemini model. No other changes.

**v3 — "Max Effort" quality engineering** — prompt/parameter engineering only (same UI, providers, and storage as v2):

- **Max Effort protocol:** every request now carries a quality protocol that instructs the model to reason deeply before answering, consider multiple approaches and justify the pick, decompose hard problems, and **self-verify before finalizing** — mentally dry-running code with edge cases, checking for syntax errors, wrong APIs, off-by-one and security issues, and fixing anything found before presenting. Answers follow a clear structure (approach → solution → verification → complexity/trade-offs → pitfalls) and show the verification briefly for code/DSA answers.
- **Tuned generation parameters:** `max_tokens` raised to 8192 so long, complete answers aren't cut off; per-mode temperature — 0.2 for code-heavy modes (Solve, Debug, DSA, Review, Build Full App), 0.4 for planning/research/design modes (SDLC, Research, System Design).
- **Best-free-model guidance:** for daily use, the defaults are the best free choices — **Gemini `gemini-3.8-flash`** (fast, generous free tier) and **Groq `openai/gpt-oss-120b`** (best when raw speed matters). On Gemini, `gemini-3.8-flash` is also the **max-quality free option** — the Pro tier is paid-only, so there is no stronger free Gemini model to switch to. On other providers, for **maximum quality on a hard problem**, open Settings and type the provider's quality model name instead (e.g. OpenAI's `gpt-4o`) — same API key, stronger reasoning, but lower limits, so save it for the hard ones. Note this is about effort and verification applied to whichever model you choose — the app never claims to be a different model than the one in your Settings.

v2 added Google Gemini as the default provider (best free overall), updated Groq's default model to `openai/gpt-oss-120b`, and a full UI/UX polish (ChatGPT/Claude-style layout, suggestion cards, pill composer with Stop button, typing indicator). v1.1 added the Build Full App mode (8 modes total).

## Roadmap (v4 ideas)

- Optional backend proxy (Cloudflare Worker / Vercel function) to hide keys and add rate limiting
- Real web search in all modes (not just Research), with citations
- File upload (paste/review code files, PDFs, error logs)
- Saved conversations, multiple chats, export chat as Markdown
- Voice input, model picker per provider, token/cost counter

## License

MIT — see `LICENSE`. Built by Prabin, with Muse's help.

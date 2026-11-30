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
- **Providers (OpenAI-compatible):** Groq (default, free tier), OpenRouter, OpenAI — switch in Settings, model name is editable
- **Streaming answers** via fetch + Server-Sent Events
- **Markdown + syntax highlighting** (marked + highlight.js via CDN) with copy buttons on code blocks, and a safe plain-text fallback if a CDN fails
- **Your profile** (branch, stack/languages, level) in Settings is injected into every system prompt
- Clean dark UI, responsive (sidebar collapses on mobile)

## Quick start (local)

Just open `index.html` in a browser — or serve it:

```bash
python3 -m http.server 8000
# then visit http://localhost:8000
```

Then: **Settings → paste API key → Save → ask a question.**

## Get a free Groq API key (2 minutes)

1. Go to https://console.groq.com and sign up / sign in.
2. Open **API Keys → Create API Key**, name it anything, and copy the key (starts with `gsk_`).
3. In this app: **Settings → Provider: Groq → paste key → Save.**
   Default model: `llama-3.3-70b-versatile`.

Alternatives: OpenRouter (https://openrouter.ai — some models are free) or OpenAI (https://platform.openai.com — paid).

Optional — live research: get a Tavily key at https://tavily.com and paste it in Settings under *Research*.

## Deploy on GitHub Pages (exact steps)

1. Create a GitHub account if you don't have one (https://github.com).
2. Create a **new public repository**, e.g. `prabin-engineering-ai`. Do **not** add a README there (this folder already has one) — or if you did, pull first.
3. Push these files from this folder:

```bash
cd prabin-engineering-ai
git init
git add index.html styles.css app.js README.md LICENSE .gitignore
git commit -m "Engineering AI v1"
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
- Because calls go browser → provider directly, provider CORS / rate limits apply. Groq's free tier works well for this setup.

## Customize the prompts

All prompts live in `app.js`:
- `MASTER_PROMPT` — the tutor / pair-programmer behaviour for every mode
- `MODES` — one `prompt` per mode; edit wording, add a mode by copying an entry (it appears in the sidebar automatically)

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

## Roadmap (v2 ideas)

- Optional backend proxy (Cloudflare Worker / Vercel function) to hide keys and add rate limiting
- Real web search in all modes (not just Research), with citations
- File upload (paste/review code files, PDFs, error logs)
- Saved conversations, multiple chats, export chat as Markdown
- Voice input, model picker per provider, token/cost counter

## License

MIT — see `LICENSE`. Built by Prabin, with Muse's help.

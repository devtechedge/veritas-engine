# Veritas Engine

Self-correcting multi-agent research console. Plan queries, retrieve in parallel, grade the evidence, loop until the critic passes, then synthesize a Markdown brief.

[![Live Demo](https://img.shields.io/badge/Live%20Demo-Vercel-black?logo=vercel)](https://veritas-engine-woad.vercel.app/)
[![CI](https://github.com/devtechedge/veritas-engine/actions/workflows/ci.yml/badge.svg)](https://github.com/devtechedge/veritas-engine/actions/workflows/ci.yml)
[![Next.js](https://img.shields.io/badge/Next.js-16-black?logo=next.js)](https://nextjs.org/)
[![LangGraph](https://img.shields.io/badge/LangGraph.js-1-1C3C3C)](https://js.langchain.com/docs/langgraph)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-blue?logo=typescript)](https://www.typescriptlang.org/)
[![License](https://img.shields.io/badge/License-MIT-green)](LICENSE)

## Live Demo

**https://veritas-engine-woad.vercel.app/**

> **Status:** The public site defaults to **Demo** mode (simulated retrieval and canned brief, clearly labelled in the brief and Source Matrix). Keys alone do not enable spend: set `LIVE_MODE=true` and `GEMINI_API_KEY` / `TAVILY_API_KEY` (optionally `PUBLIC_RUN_TOKEN`, sent as `x-run-token`). There is no login.

This is the only public repo for the project.

## Screenshots

<p align="center">
  <img src="docs/screenshots/social-preview.png" alt="Veritas Engine" width="800">
</p>

| Console | Cycle |
|---------|-------|
| ![Dark orchestration panel and graph](docs/screenshots/01-overview.png) | ![Live logstream and graph during a demo run](docs/screenshots/02-cycle-running.png) |

| Brief | Quality audit |
|-------|----------------|
| ![Synthesized Markdown brief](docs/screenshots/03-synthesized-brief.png) | ![Critic score ring and auditor notes](docs/screenshots/04-quality-audit.png) |

## Features

- LangGraph.js cycle: **Planner -> Retrieval -> Critic -> (loop or) Synthesizer**
- Critic scores 1-10 and reroutes below 8 until max iteration depth
- Parallel Tavily searches in Live mode; simulated queries in Demo mode with no fabricated source domains
- SSE stream of node updates into the logstream and graph visualizer, with a Stop control
- Custom zero-dependency Markdown renderer (headings, blockquotes, tables, lists, code)
- Copy brief or export `.md`
- Persisted dark / light console with a theme toggle visible on mobile; Demo / Live toggle

## Tech Stack

| Layer | Technology |
|-------|------------|
| Frontend | Next.js 16 App Router, React 19, TypeScript 5.9, Tailwind 3 |
| Agents | LangGraph.js + LangChain.js (`Annotation.Root`) |
| LLM (Live) | Gemini 2.5 Flash via `@langchain/google-genai` |
| Search (Live) | Tavily Search API |
| Streaming | Server-Sent Events from `POST /api/research` |
| Data on Vercel | Demo mode (simulated retrieval + illustrative brief) |
| Auth | None |
| Hosting | Vercel |
| CI | GitHub Actions - Vitest 5, `tsc`, production build, Playwright |

## Architecture

```
Start -> Planner -> Retrieval (parallel) -> Critic
                      ^                    |
                      └── score < 8 ───────┤
                                           v
                                    Synthesizer -> Markdown UI
```

## Quick Start

```bash
git clone https://github.com/devtechedge/veritas-engine.git
cd veritas-engine
npm ci
cp .env.example .env.local
npm run dev
```

Open **http://localhost:3000**. Demo mode runs without keys.

```bash
npm test
npm run typecheck
npm run build
npm audit
npx playwright install chromium
npm run test:e2e
```

## Security

No login. Demo is forced unless `LIVE_MODE=true` and keys are present; `PUBLIC_RUN_TOKEN` optionally gates live requests with `x-run-token`. Response CSP, HSTS, COOP, frame deny, same-origin checks, bounded rate limiting, request-size guard, and validated provider parsing are documented in **[SECURITY.md](SECURITY.md)**. Live keys stay on the server.

## License

MIT. See [LICENSE](LICENSE).

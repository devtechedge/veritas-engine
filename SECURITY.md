# Security Assessment - Veritas Engine

**Updated:** 2026-12-31
**Scope:** Auth, XSS, CORS/origin, secrets, LLM keys, SSE, rate limits, CSP
**Context:** Public demo on Vercel (veritas-engine-woad.vercel.app). Demo mode is the default. Real provider spend requires `LIVE_MODE=true` plus keys; `PUBLIC_RUN_TOKEN` optionally gates it with `x-run-token`.

## Summary

| Area | Risk | Notes |
|------|------|-------|
| Authentication | None (accepted) | No accounts. Anyone can launch a simulated brief. |
| Authorization | N/A | There is no HITL approval route. |
| XSS | Low | React text nodes + custom Markdown renderer (no `react-markdown`, no raw HTML injection). Static theme boot script interpolates no user input. CSP + frame deny. |
| Input | Low | Query capped at 1-500 chars, `maxIterations` 1-4, `Content-Length` capped at 16 KB, provider JSON validated and clamped. |
| Secrets | Low | `.env*` gitignored; `.env.example` has empty placeholders. |
| Tool egress | Accepted (demo) | Tavily fetch only when the live gate passes, with a 12-second timeout. |
| Origin | Mitigated | Expensive POST rejects cross-origin Origin/Referer. |
| Rate limit | Mitigated | Bounded in-memory ~10/min/IP on `POST /api/research`. |
| Live spend | Mitigated | Requires `LIVE_MODE=true` plus keys; optional `x-run-token` when `PUBLIC_RUN_TOKEN` is set. Client flags cannot force spend. |

Overall (public demo): defaults block casual abuse, framing, secret leaks via git, and open LLM burn. As a production multi-tenant product, auth and tenant isolation are absent.

## Live provider gate

| Condition | Behavior |
|-----------|----------|
| `LIVE_MODE` unset/false | Always simulated, even if Vercel has keys |
| `LIVE_MODE=true` + keys | Live providers allowed |
| `PUBLIC_RUN_TOKEN` set | Live only if `x-run-token` matches; otherwise simulated |

`AsyncLocalStorage` (`runWithLiveGateAsync`) scopes the live decision to one request so concurrent requests cannot inherit another request's live flag.

## HTTP headers

`src/lib/security/headers.ts` builds the response headers consumed by `next.config.ts`:

- `Content-Security-Policy`: `default-src 'self'`; `script-src 'self' 'unsafe-inline'` (plus `'unsafe-eval'` in development only); `style-src 'self' 'unsafe-inline'`; `img-src 'self' data: blob:`; `font-src 'self'`; `connect-src 'self'` (plus `ws: wss:` in development only); `frame-ancestors 'none'`; `object-src 'none'`; `base-uri 'self'`; `form-action 'self'`.
- `Strict-Transport-Security: max-age=63072000; includeSubDomains; preload`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Cross-Origin-Opener-Policy: same-origin`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy: camera=(), microphone=(), geolocation=()`, `X-DNS-Prefetch-Control: off`.
- Vercel/Next emits immutable `Cache-Control` on hashed `/_next/static` assets automatically.

## Request guards and secrets

`src/lib/security/http.ts` implements same-origin checks, a 10/min/IP sliding-window limiter with bounded key storage, `Content-Length` pre-check, and client IP resolution that prefers `x-real-ip` and otherwise takes the rightmost `x-forwarded-for` hop (the leftmost entry is client-supplied and spoofable).

Optional `GEMINI_API_KEY` / `GOOGLE_API_KEY` and `TAVILY_API_KEY` stay on the server. Stream errors are logged server-side by error name and returned to the client as a generic message; provider exception text and API keys are never sent to the browser. LLM plan output is validated by `parsePlan` (max 5 queries, 200 chars each) and critic output by `parseCritique` (score clamped to 1-10, feedback capped at 1,000 chars).

## Supply chain and residual risk

- Vitest 5.1.2, Playwright 1.62.1, Next 16.5.3, React 19.3.1; `npm audit` and `npm audit --omit=dev` report 0 vulnerabilities.
- In-memory rate limits are not shared across serverless instances; they block casual abuse, not distributed traffic.
- Live mode feeds retrieved text to the LLM. Production use needs auth, tenant isolation, and URL allow-lists for tool egress.

## Re-test

```bash
npm ci
npm test
npm run typecheck
npm run build
npm audit
npx playwright install chromium
npm run test:e2e
```

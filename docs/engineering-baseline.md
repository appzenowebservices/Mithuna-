# Engineering baseline — evidence

- Issue: MITA-4
- Branch: `chore/engineering-baseline` (base `61d95b6`)
- Owner: Founding Engineer (Ada)
- Date: 2026-12-01

## Why this branch starts at `61d95b6`

The primary workspace (`D:\Dev\agent-bellwether\Mithuna`) has a large set of
uncommitted product changes and new assets. Sweeping those into a "baseline"
commit would make the baseline unreviewable and could ship half-finished work.
This branch is cut from the last commit (`61d95b6`) and contains only
engineering scaffolding plus small, isolated app-shell changes. Merge it before
continuing product work; resolve the expected `package.json`/`readme.md`
conflicts in favour of the newer product changes while keeping the scripts and
quick-start from this branch.

## What changed

| Area | File(s) | Notes |
| --- | --- | --- |
| CI | `.github/workflows/ci.yml` | lint → secret scan → tests → build on every push/PR; uploads `dist` || Lint | `eslint.config.js` | ESLint 9 flat config; errors gate, legacy noise is warnings |
| Format | `.prettierrc.json`, `.prettierignore` | `npm run format`; `format:check` is a follow-up ratchet |
| Tests | `vitest.config.js`, `*.test.js` | 31 tests: intent resolver, logger/redaction, error handlers, secret scanner |
| Logging | `src/shared/logging/logger.js` | one JSON record per line, credential-field redaction, child contexts |
| Errors | `src/shared/errors/installErrorHandlers.js`, `src/ui/AppErrorBoundary.jsx` | uncaught errors/rejections are logged; render crashes show a reload panel |
| Security | `scripts/check-secrets.mjs` | blocks committed env files, keys, provider tokens, hard-coded secrets |
| Preview | `docker-compose.preview.yml`, `scripts/smoke-preview.mjs` | loopback-only nginx preview + HTTP smoke check |
| Docs | `docs/adr/0001-stack-and-delivery.md`, `docs/deployment.md` | decisions, deploy, rollback, incident checklist |
| Onboarding | `readme.md` | quick start, one-command verification, links to ADR/runbook |
| Runtime | `.nvmrc`, `.editorconfig` | Node 20, consistent editor defaults |

No production code behaviour changed beyond the app shell: `main.jsx` now
installs global error handlers and wraps `<App />` in the error boundary.

## Verification (local, Windows, Node 26)

| Check | Command | Result |
| --- | --- | --- |
| Clean install | `npm ci` | pass (208 packages) |
| Lint | `npm run lint` | exit 0 — 0 errors, 80 warnings (legacy unused vars/hooks) |
| Tests | `npm test` | exit 0 — 4 files, 31 tests passed |
| Secret scan | `npm run check:secrets` | exit 0 — no credential patterns in tracked files |
| Build | `npm run build` | exit 0 — `dist/` written, main JS 3.3 MB (1.12 MB gzip) |
| Negative test | add a failing test, `npm test` | exit 1 — visible failure, then removed |
| Preview | `npm run preview` + `smoke-preview.mjs` | HTTP 200 at `http://127.0.0.1:4173/`, `#root` present |

## CI

Workflow: `.github/workflows/ci.yml` on GitHub Actions. Status for the latest
commit on this branch is recorded in the issue thread and the run link below.

CI installs with `--ignore-scripts` because the app is browser-only and the
native `onnxruntime-node`/`sharp` postinstall downloads are flaky on hosted
runners; esbuild/rollup binaries come from platform optional packages. The first
attempt at this baseline exposed exactly that failure, which is why the flag and
a single retry are part of the workflow.

- Run: https://github.com/appzenowebservices/Mithuna-/actions

## Known gaps (deliberately out of scope)

1. No shared (internet-reachable) preview environment. Exposing one is public
   access and needs CEO approval plus credentials. The loopback preview and the
   CI `dist` artifact are the current evidence.
2. UI/browser behaviour is not tested yet. The first vertical slice should add a
   Playwright test for its critical path.
3. Formatting is not a CI gate yet; turning it on requires a mechanical Prettier
   commit so it does not bury real diffs.
4. Bundle size: the three.js/voice chunks are large. Split them only when real
   load data shows it matters.
5. Local verification ran on Node 26 while CI pins Node 20 (`.nvmrc`). CI is the
   authoritative environment.

## Rollback

See `docs/deployment.md` → Rollback. The fast path re-tags the previous image
and recreates the container; the slow path rebuilds from the previous commit.
This repository owns no durable data, so rollback is stateless.

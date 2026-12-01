# ADR 0001 — Stack, testing, and delivery baseline

- Status: Accepted
- Date: 2026-12-01
- Owners: Founding Engineer (Ada)
- Related: MITA-4, `docs/deployment.md`

## Context

Mithuna Engine is the display layer ("body and face") of the Mithuna agent
company. It is a browser application that renders control-plane state; it does
not own business logic or durable data. Before this change the repository had a
working Vite app and a production Dockerfile, but no tests, no lint gate, no CI,
and no written decision record. A new contributor could not tell what was
verified or how a bad deploy would be rolled back.

Constraints:

- One engineer must be able to install, run, test, and deploy without tribal
  knowledge.
- The stack must stay boring and small; no infrastructure the first vertical
  slice does not need.
- No production secrets in the client, no public production exposure in the
  first 30 days without CEO approval.
- The existing application (three.js, React, voice/AR experiments) must keep
  working. A rewrite is not justified.

## Decisions

### 1. Keep JavaScript + React 18 + Vite 5; do not migrate to TypeScript yet

The client is already React 18 on Vite 5 with three.js. Migrating to TypeScript
now would touch every file during the period of highest product uncertainty.
Instead:

- Correctness is covered by unit tests on pure logic (intent resolution, logger,
  secret scanning).
- JSDoc types are used on new shared modules.
- Revisit TypeScript when the domain model stabilises or the team grows beyond
  one engineer. That is a new ADR, not a drive-by refactor.

Alternatives rejected: TypeScript migration (large diff, no user value this
week); Next.js (no SSR requirement, adds a server we do not need).

### 2. Tests: Vitest, Node environment, pure functions first

Vitest reuses the Vite pipeline, so there is no second toolchain. The default
environment is `node`; DOM tests must opt in explicitly. This keeps CI fast and
forces business logic out of components.

`npm test` is the one-command test path and exits non-zero on failure. CI runs
the same command.

Alternatives rejected: Jest (extra transform config), Playwright now (no stable
user journey to protect yet; add it with the first vertical slice).

### 3. Lint gates CI; formatting is a ratchet

ESLint 9 (flat config) runs in CI and fails on errors. Rules that the legacy
codebase violates in bulk (`no-unused-vars`, hook dependency ordering) are
warnings, so the gate is useful immediately instead of being switched off.
Prettier is configured and available via `npm run format`, but `format:check`
is not yet a CI gate because reformatting the whole application would bury the
baseline commit. It becomes a gate in a separate mechanical commit.

### 4. CI: GitHub Actions

`.github/workflows/ci.yml` runs on every push and every pull request:
`npm ci` → lint → secret scan → unit tests → production build, and uploads the
`dist` artifact. Node version comes from `.nvmrc` (20, matching the Dockerfile).

CI installs with `--ignore-scripts`. The app is browser-only: `onnxruntime-node`
and `sharp` postinstall downloads are not part of the served artifact and were
failing intermittently on GitHub-hosted runners. The binaries the build actually
needs (esbuild, rollup) ship as platform-specific optional packages, so skipping
lifecycle scripts does not change the output. Install is retried once to absorb
registry hiccups; on failure the first npm error is surfaced as a check
annotation.

Alternatives rejected: self-hosted runner (nothing to gain at this scale);
deploying from CI now (preview deployment needs CEO approval and credentials).

### 5. Hosting: static bundle in nginx, multi-stage Docker, one VPS behind Caddy

The production artifact is a static `dist/` served by nginx, which also proxies
`/api` and `/hermes/` to sibling containers on the shared `web` network. This
matches the existing deployment and keeps the attack surface small (no Node
process serving traffic).

The Dockerfile builds with Node 20 and runs nginx:alpine. `/healthz` is a
cheap liveness endpoint used by the container healthcheck and the smoke script.

Local preview uses `docker-compose.preview.yml`, bound to `127.0.0.1:8080`, with
no `web` network and no Caddy. A shared preview URL is deliberately not created
until the CEO approves public access.

### 6. Data: none in this repository

The control plane (separate repository, Postgres) is the source of truth. This
client holds snapshots in memory and authenticates with a same-origin session
cookie through the `/api` proxy. There is no database, queue, or cache here, and
none should be added without a product requirement.

### 7. Security posture

- `.env` and `.env.*` are gitignored; only `.env.example` is tracked.
- Anything prefixed `VITE_` is public. Never put a credential there. The current
  README explicitly forbids `VITE_PAPERCLIP_API_KEY`; the session-cookie flow is
  the supported path.
- `npm run check:secrets` scans tracked files for private keys, provider tokens,
  committed env files, and hard-coded secret assignments. It sits in CI.
- Structured logs redact credential-looking fields (`token`, `secret`,
  `password`, `apiKey`, `authorization`, `cookie`) before they leave the app.

## Consequences

Positive:

- A new contributor can clone, `npm ci`, `npm test`, and `npm run build` with no
  backend, secrets, or local database.
- CI gives a single objective answer to "is this change safe to merge?".
- Failures are visible: the app shell logs uncaught errors as JSON and shows a
  reloadable error panel instead of a blank page.
- Rollback is a documented image/commit operation, not an improvisation.

Costs / risks:

- The bundle is large (~3.3 MB JS before gzip) because voice/3D dependencies are
  eagerly linked; code-splitting is a follow-up backed by real usage data.
- UI behaviour is not covered by tests yet; the first vertical slice should add
  a browser-level test for its critical path.
- A shared preview environment does not exist yet; it is gated on CEO approval.
- Client-side authentication currently relies on a session cookie proxied
  same-origin. A server-side proxy remains the long-term answer if the viewer is
  ever exposed to untrusted users.

## Follow-ups

1. Add a browser test (Playwright) around the first approved vertical slice.
2. Turn on `format:check` after a mechanical Prettier commit.
3. Split the three.js/voice bundles once real load data exists.
4. Create an approved shared preview environment when the CEO opens public
   access.

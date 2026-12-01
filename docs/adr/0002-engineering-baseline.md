# ADR 0002 — Engineering baseline: test harness, data source, hosting, rollback (CI deferred)

- **Status:** Accepted
- **Date:** 2026-12-01
- **Deciders:** Founding engineer (issues MITA-4, MITA-14)
- **Related:** [ADR 0001](0001-mvp-company-window.md), MITA-8 (build health), MITA-10 (release)

> **Revision note (MITA-14 scope cut).** [MITA-14](/MITA/issues/MITA-14) narrowed
> [MITA-4](/MITA/issues/MITA-4): the CI half is deferred until after the release
> (decision 3 below is retracted), and the test harness was extended to cover the
> store itself, not only its pure core (decision 2 updated). Stack, data source,
> hosting, and rollback are unchanged.
>
> **Revision note (MITA-16).** [MITA-16](/MITA/issues/MITA-16) reconciled `main`
> with the working tree and committed `.github/workflows/ci.yml`, which reverses
> the MITA-14 retraction: CI is active again (decision 3 updated). The workflow
> runs exactly the clean-clone gate `npm ci` -> `check:secrets` -> `test` -> `build`.

## Context

The Mithuna Engine repo builds and deploys, but until now it had no CI, no
wired test harness, and no written record of its key technical decisions. A new
contributor had to know by osmosis that `npm run dev`, `npm run build`, and the
Paperclip dependency existed. This ADR records the baseline so the build path is
trustable and reproducible by someone who has never touched the repo.

## Decisions

### 1. Stack — keep Vite + React + three.js (no migration)

- Vite 5 + React 18 + three.js 0.169 via `@react-three/fiber` / `drei` /
  `rapier`; Remotion (`@remotion/player`) drives the landing page; on-device
  STT/TTS use transformers.js + onnxruntime-web, kokoro-js, and vad-web.
- **Rationale:** the issue is baseline hardening, not a rewrite. The stack works
  and changing it would risk the shipped behaviour for no Phase One gain.

### 2. Test harness — Node's built-in runner, one high-value module

- `node:test` + `node:assert/strict`. No third-party runner or config.
- Focused on the **live-state store**: its pure core (`computeDomainSnapshot`
  in `src/simulation/intent/domainSnapshot.js`, the intent mapping in
  `src/simulation/intent/IntentResolver.js`) and, since MITA-14, the store's
  event-reduction rules (`reduceLiveEvent` in
  `src/networking/sync/liveEventReducer.js`, extracted from
  `paperclipStore.refetchByEvent`). All are pure (no React, no network, no
  WebSocket), so the suite is deterministic and runs in ~200 ms.
- **Rationale:** the live-state store is the highest-value, hardest-to-see
  module — it is the "truthful live state" computation the whole console
  renders. The event-reduction test pins the presence-merge fix so a regression
  that drops an agent's presence fails the suite. Broad shallow coverage of the
  renderer would be noise.

### 3. CI - active on push to main and on pull requests (reversed by MITA-16)

- `.github/workflows/ci.yml` runs on `push` to `main` and on `pull_request`:
  `npm ci` -> `npm run check:secrets` -> `npm test` -> `npm run build`, on the
  Node 20 image that matches the production Docker builder.
- ~~Deferred until after the release~~ - **reversed.** [MITA-16](/MITA/issues/MITA-16)
  committed the workflow alongside the Phase One code it guards. One cheap job
  buys the guarantee that a broken import, a failing store test, or a pasted
  credential fails on the remote instead of surfacing during a release.
- **Rationale:** `main` is now the reproducible-build source of truth (Phase One
  promise 4), so CI runs exactly the commands a clean clone needs. Shipping the
  code without the gate that verifies it was the weaker option.
- **Caveat:** the workflow is dormant until `main` is pushed to a remote; that
  push is release work tracked in [MITA-10](/MITA/issues/MITA-10).
- The local gate is unchanged: `npm run check` (`node --test` plus `npm run build`)
  and `npm run check:secrets`.

### 4. Data source — Paperclip REST + WebSocket, one-way

- Same-origin `/api` proxy for REST (`src/networking/api/paperclipClient.js`) and
  `/api/companies/:id/events/ws` for live events
  (`src/networking/websocket/paperclipEvents.js`).
- The flow is strictly one-way: `paperclip events/API → paperclipStore →
  IntentResolver → render`. Mithuna decides how to *show* work, never what work
  to do.
- **Rationale:** keeps the domain authority in Paperclip and the engine a pure
  visualisation, which is the architecture in `readme.md`.

### 5. Hosting — Docker multi-stage, nginx runner, Caddy edge

- `Dockerfile`: `node:20-alpine` builder → `nginx:alpine` runner serving `dist/`
  and proxying `/api` and `/hermes` to sibling containers.
- `docker-compose.yml`: service `appzeno-agent`, no published ports, on the
  shared `web` network; Caddy routes `agent.appzenowebservices.com` →
  `appzeno-agent:3000`. Healthcheck on `/healthz`.
- **Rationale:** this is the existing, working deployment (`docker-compose.yml`
  and `nginx.default.conf.template` are already in the repo); recording it here
  makes it legible rather than re-deciding it.

### 6. Rollback — rebuild from the previous git SHA

- Images are built on-host via `docker compose up -d --build`; there is no image
  registry or retained tag archive.
- **Decision:** rollback = redeploy the previous commit — on the host,
  `git checkout <previous-sha>` then `docker compose up -d --build`. Because
  images are not versioned, git history *is* the rollback surface.
- **Rationale / accepted limitation:** a versioned registry is out of Phase One
  scope. This records the constraint explicitly so the release runbook
  (MITA-10) documents the exact revert steps instead of rediscovering them.

### 7. Secrets - gitignored `.env`, tracked `.env.example`, commit-time scan

- Only `.env.example` is tracked. `.env` and `.env.*` are gitignored
  (`.gitignore:23`) and rejected by the scanner if they ever become tracked.
- `npm run check:secrets` (also a CI step) scans tracked files for private keys,
  GitHub/AWS/Slack tokens, NVIDIA NIM keys (`nvapi-`), quoted hard-coded secrets,
  and unquoted `KEY=value` credential lines pasted from a `.env`.
- **Rationale:** the class of mistake observed while reconciling `main`
  ([MITA-16](/MITA/issues/MITA-16)) was a real key living in a local `.env` that
  nothing in the client reads. Keeping the key out of git is the guarantee that
  matters; the scan makes the guarantee enforceable instead of aspirational.
- **Client rule:** anything `VITE_`-prefixed is public. Secrets belong to a
  backend route, never the bundle.

## Alternatives considered

| Option | Why not now |
| --- | --- |
| Vitest / Jest test runner | Unnecessary dependency; `node:test` already runs the pure store modules with zero setup. |
| CI now (GitHub Actions or self-hosted) | Deferred by [MITA-14](/MITA/issues/MITA-14), then reversed by [MITA-16](/MITA/issues/MITA-16): the gate is cheap and `main` is the reproducible-build source of truth. |
| Versioned image registry for rollback | Scope; the deploy is a single VPS. Git-SHA redeploy is sufficient until a second environment exists. |
| TypeScript migration | Not baseline hardening; the issue constrains to "keep the existing stack". |

## Consequences

**Positive:** a contributor can `npm ci && npm run check && npm run build` and
trust the result locally; the live-state store has a guardrail against silent
regression, including the presence-merge bug fixed in [MITA-14](/MITA/issues/MITA-14).

**Negative / accepted:** rollback depends on git history rather than an image
archive (see decision 6), and CI is dormant until `main` is pushed to a remote
(decision 3). The test harness covers the store's deterministic core and its
event-reduction
rules; the renderer and network clients are exercised by the build and manual
smoke, not by unit tests.

# Deploy runbook — Mithuna Engine (Phase One)

> One deploy path. One smoke checklist. No manual heroics.

- **Target:** `https://agent.appzenowebservices.com`
- **Release identifier:** package `version` + git `commit`, stamped into `dist/build-info.json` by the build.
- **Approval gate:** the CEO/board must record approval on [MITA-10](/MITA/issues/MITA-10) **before** any production deploy. The approval request carries the release commit and the smoke result.
- **Owner of the deploy:** Founding Engineer. **Approver:** Chief of staff (CEO) / board.

---

## Preconditions

| Where | What | Check |
|---|---|---|
| local | git, Node 20+ (see `engines`), npm, SSH to `origin` | `node -v` |
| host | Docker + compose plugin, membership in the `web` network, Caddy routing the domain | `docker compose version` |
| host | Sibling backends on the `web` network: `appzeno-agent-panel:3000` (Paperclip), `hermes-gateway:8765` | `docker ps` |

Server setup (SSH keys, Docker install, firewall, Caddy) is recorded in `devops.txt`.

---

## 0. Prepare the host (first deploy)

The production host has **no git checkout** of this repo (confirmed by
[MITA-21](/MITA/issues/MITA-21)). The deploy and rollback steps below assume one exists,
because git history is the rollback surface. Do this once:

```sh
ssh <host>
mkdir -p /home/devops/projects/mithuna-engine
cd /home/devops/projects/mithuna-engine
git clone git@github.com:appzenowebservices/Mithuna-.git .
git checkout <release-commit>
```

If the host already has a checkout, skip the clone and just `git fetch origin && git checkout <sha>`.

**Hermes upstream.** The running hermes container's Docker DNS name is `hermes-gateway`, not
`hermes`. `docker-compose.yml` sets `HERMES_UPSTREAM: "hermes-gateway:8765"` to match. If that
container is ever renamed, update this variable — `/hermes/*` (agent chat + live call) 502s
when the name is wrong; core console state (`/api` -> Paperclip) is unaffected.

---

## 1. Build (local)

```sh
git checkout main
git pull
npm ci                 # clean install from package-lock.json
npm run build          # vite build -> dist/ (runs copy-runtime-assets.mjs first)
```

The build writes `dist/build-info.json`:

```json
{
  "name": "mithuna-engine",
  "version": "0.1.0",
  "commit": "<full 40-char sha>",
  "builtAt": "<ISO-8601>"
}
```

## 2. Gate before you ship (local)

```sh
npm test                 # 39 unit tests, node:test, ~300ms
npm run check:secrets    # credential scan over tracked files
node -e "console.log(require('node:fs').readFileSync('dist/build-info.json','utf8'))"
```

Record the `commit` value from `build-info.json` — that is the **release commit**.

## 3. Version stamp / tag

```sh
git tag -a v0.1.0-$(git rev-parse --short HEAD) -m "Phase One release $(git rev-parse --short HEAD)"
git push origin main --tags
```

The tag is a convenience label; the commit hash in `build-info.json` is the source of truth.

## 4. Deploy (host)

On the production host, in the checkout created in step 0:

```sh
git fetch origin
git checkout <release-commit>          # exact sha from step 2
APP_COMMIT=$(git rev-parse HEAD) docker compose up -d --build   # rebuilds image mithuna, recreates appzeno-agent
docker compose ps
curl -fsS https://agent.appzenowebservices.com/healthz   # -> ok
```

`APP_COMMIT` is passed as a Docker build arg because `.dockerignore` keeps `.git` out of the
build context — the build-info plugin stamps it into `dist/build-info.json` instead of reading
git (see `vite.config.js`). If it is not set, the stamp is `unknown` and smoke #10 will fail loudly.

The nginx runner serves `dist/` and proxies `/api` -> Paperclip and `/hermes` -> hermes
(see `nginx.default.conf.template`). Caddy terminates TLS at the domain.

## 5. Smoke

Run the ten-point checklist in [`docs/smoke-checklist.md`](smoke-checklist.md) against the
deployed URL. All ten must pass, or each failure is recorded with severity and owner.

## 6. Verify the deployed commit

```sh
curl -fsS https://agent.appzenowebservices.com/build-info.json
```

The `commit` returned here **must equal** the release commit recorded in step 2. This is
smoke check #10. If it differs, the deploy did not take — roll back and redeploy.

## 7. Rollback

Images are built on-host and are **not** versioned; git history is the rollback surface
([ADR 0002](adr/0002-engineering-baseline.md) decision 6).

```sh
cd <repo-checkout-on-host>
git checkout <previous-commit>         # the last known-good sha
APP_COMMIT=$(git rev-parse HEAD) docker compose up -d --build
curl -fsS https://agent.appzenowebservices.com/build-info.json   # confirm previous commit is live
```

Rollback is tested once **before** the real deploy (see the dry-run section in
`smoke-checklist.md`), so the step above is a known quantity, not a rediscovery.

## 8. Record the deploy

- Post the deploy comment on [MITA-10](/MITA/issues/MITA-10): deployed commit, build-info
  output, smoke table, and the approval link.
- Publish release notes + known issues (see [`docs/release-notes.md`](release-notes.md)).

---

## Who approves

- **Deploy to production:** CEO/board, recorded on [MITA-10](/MITA/issues/MITA-10).
- **Rollback in an incident:** Founding Engineer may roll back immediately (it is a
  revert, not a change) and must comment on the issue within the hour naming the trigger.
- **New surface area (new scenes, AR modes, palette):** out of Phase One — CEO decision.

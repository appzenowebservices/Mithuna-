# Deployment, preview, and rollback

Owner: Founding Engineer. Production changes require CEO approval during the
first 30 days. This document is the runbook; keep it current when the path
changes.

## Environments

| Environment | URL | How it runs | Public? |
| --- | --- | --- | --- |
| Local dev | `http://localhost:3000` | `npm run dev` (Vite) | No |
| Local build preview | `http://127.0.0.1:4173` | `npm run build && npm run preview` | No |
| Container preview | `http://127.0.0.1:8080` | `docker compose -f docker-compose.preview.yml up -d --build` | No (loopback only) |
| Production | `https://agent.appzenowebservices.com` | Docker image `mithuna`, container `appzeno-agent`, Caddy reverse proxy | Yes |

Production is a static nginx image. Caddy terminates TLS and proxies to
`appzeno-agent:3000` over the shared external `web` network. nginx serves
`dist/`, falls back to `index.html` for client routes, and proxies `/api/` and
`/hermes/` to sibling containers.

## Prerequisites

- Docker Engine with the compose plugin on the target host.
- Access to the host (SSH) for production; no production secrets are needed in
  this repository.
- `.env` only for local development. Copy `.env.example`; never commit `.env`.

## Local verification (required before any deploy)

```sh
npm ci
npm run verify          # lint + tests + secret scan + production build
```

The build must succeed and `npm test` must be green. CI runs the same steps.

## Container preview

```sh
docker compose -f docker-compose.preview.yml up -d --build
npm run smoke:preview   # defaults to http://127.0.0.1:8080/healthz
docker compose -f docker-compose.preview.yml logs -f preview
docker compose -f docker-compose.preview.yml down
```

The preview binds to `127.0.0.1` only. It does not join the production `web`
network and cannot affect Caddy. API routes return 502 when no control plane is
running; the static shell still serves.

> A shared, internet-reachable preview URL is **not** created. Exposing one is
> public access and needs explicit CEO approval plus credentials. Until then,
> preview evidence is the loopback URL above or a CI `dist` artifact.

## Production deploy (after CEO approval)

```sh
# on the host, in the deployment checkout
git fetch origin
git checkout <approved-sha>
docker tag mithuna mithuna:rollback-$(date +%Y%m%d%H%M)   # keep the old image
docker compose up -d --build
docker compose ps
curl -fsS http://127.0.0.1:3000/healthz                   # expect: ok
curl -fsS -o /dev/null -w '%{http_code}\n' https://agent.appzenowebservices.com/simulation
```

Notes:

- `docker compose up -d --build` is the existing deployment convention; the
  service name `appzeno-agent` must not change or Caddy's DNS breaks.
- The container healthcheck polls `/healthz` every 30 s. `docker compose ps`
  should show `healthy`.
- Record the deployed SHA and the rollback tag in the issue/PR that approved it.

## Rollback

Fast path (previous image still on the host):

```sh
docker tag mithuna:rollback-YYYYMMDDHHMM mithuna
docker compose up -d --no-build --force-recreate
curl -fsS http://127.0.0.1:3000/healthz
```

Rebuild path (no tagged image available):

```sh
git checkout <previous-good-sha>
docker compose up -d --build
curl -fsS http://127.0.0.1:3000/healthz
```

Rollback is stateless: this repository owns no database or user data, and Caddy
configuration is unchanged. If a deploy changed Caddy or DNS, revert that
separately — it is outside this repository.

## Observability

- Container logs: `docker compose logs -f --tail=200 appzeno-agent`.
- Client errors are emitted as JSON lines (`src/shared/logging/logger.js`) and a
  render error shows a reloadable fallback instead of a blank page.
- `/healthz` is the liveness signal for Docker, the smoke script, and any
  uptime check added later.
- Log level can be raised with `VITE_LOG_LEVEL` at build time (`debug`, `info`,
  `warn`, `error`, `silent`). Default is `info`.

## Incident checklist

1. Confirm impact: `curl -fsS https://agent.appzenowebservices.com/healthz`.
2. Check container state and logs (`docker compose ps`, `docker compose logs`).
3. If the last deploy caused it, roll back with the fast path above.
4. Post the impact, cause, and rollback SHA in the issue thread.
5. Add a regression test or a CI check that would have caught it.

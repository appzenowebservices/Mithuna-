# Release notes — Mithuna Engine v0.1.0 (Phase One)

**Release commit:** recorded in `dist/build-info.json` at build time (see MITA-10 thread).
**Target:** `https://agent.appzenowebservices.com`
**Date:** 2026-12-02

Phase One ships the Mithuna Engine as a **console a board member can trust and use daily**:
a live 3D office that renders the Paperclip agent company, plus the landing showcase,
the standalone `/world`, and the `/ar-feature` lab.

## What is new / hardened for this release

- **Truthful live state.** Agent and issue status on screen tracks Paperclip within two
  seconds, with a three-state connection badge (`live` / `stale` / `disconnected`) so
  "all agents idle" is never confusable with "we lost the feed". Reconnect with backoff,
  no page reload required (MITA-9, [live-state](live-state.md)).
- **Reproducible build.** `npm ci && npm run check && npm run build` from a clean clone;
  CI runs the same gate on push. Builds are stamped with `dist/build-info.json`
  (version + commit) so the deployed commit is verifiable (MITA-8, MITA-10).
- **Auth-gated console.** `/simulation` signs in through the Paperclip board session
  (session cookie only; no client bearer key). SIGN OUT resets state and closes the socket.
- **Degradation by design.** A missing clip, avatar, or model falls back cleanly; the
  status ring and name bubble remain the source of truth.

## Known issues (accepted for Phase One)

| # | Issue | Severity | Owner / plan |
|---|---|---|---|
| 1 | Rollback is a git-SHA redeploy (no versioned image registry). | Low | Accepted in [ADR 0002](adr/0002-engineering-baseline.md); revisit when a second environment exists. |
| 2 | All agent cards show Hari's face; per-agent `adapterConfig.avatarUrl` is not wired. | Low | Deferred; cosmetic. |
| 3 | The player `player.glb` has only a `walk` clip and no morph targets, so non-walk states fall back to walk/idle and facial expressions are no-ops. | Low | By design (readme degradation contract). |
| 4 | Large first-load payload: ~2.35 MB main chunk + ~24 MB ONNX wasm (voice pipeline). | Medium | Perf pass (priority 5), not a Phase One blocker. |
| 5 | AR/voice (P2+) features ship in the bundle but are out of Phase One smoke scope. | Low | Explicitly out of scope until the ten-point smoke passes. |
| 6 | Agent `presence` (offline dimming) requires the hermes executor to be running with its telemetry env set; otherwise agents show their last known status. | Low | Documented in readme; hermes is a sibling service. |

## Out of scope (Phase One)

New scenes, AR expansion, brand palette changes, billing, and production secrets. Any of
these requires CEO sign-off per the Phase One bar.

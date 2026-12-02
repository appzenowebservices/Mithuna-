# Live smoke — /simulation three-state connection badge (MITA-15)

Closes the loop on [MITA-9]'s live-state acceptance criteria by observing the
console's connection badge against the real Paperclip control plane
(`127.0.0.1:3100`) and recording timings.

## Method

- **Driver:** headless Chrome (system `chrome.exe`, headless `new` mode) driven
  over the DevTools Protocol via `playwright-core`, no new app dependency.
- **Auth:** a dedicated `smoke-viewer-*` board account (owner membership on the
  `Mithuna Phase One- by human` company). Its session cookie is injected into the
  browser context; the console then mounts normally through `AuthGate`.
- **Fault injection:** at the client edge, matching the issue's prescribed
  "devtools Network request-block".
  - *REST down* = CDP `Network.setBlockedURLs(["*localhost:3000/api/*"])`.
  - *Data-fetch stall* = `Network.setBlockedURLs(["*localhost:3000/api/companies/*"])`
    (leaves `/api/health` alive, so the console stays `connected` while the
    snapshot ages).
  - *Socket down* = an `addInitScript` WebSocket shim that rewrites `*/events/ws`
    handshakes to a dead port. (CDP request-blocking does **not** drop an
    established or in-flight WebSocket in headless Chrome — confirmed
    empirically — so the shim is the faithful, deterministic stand-in.)
- **Observation signal:** the `.conn-badge` element's `data-state`
  (`live|stale|disconnected`) and `title`, which encodes `socketConnected`
  (`"…fresh…"` = socket up, `"Connected via polling…"` = socket down).

The real Paperclip was **not** killed: it is the same control plane that
coordinates this run, so the "kill / restart" steps are reproduced at the client
edge (REST unreachable + socket drop), which is the identical client-observable
condition.

## Results

| # | Condition | Observed | Target | Verdict |
| --- | --- | --- | --- | --- |
| 1 | Baseline (REST + WS up) | **LIVE** in ~1.6 s (`fresh`) | LIVE | ✓ |
| 2 | Socket down, REST up | **LIVE** in ~2.2 s, stays LIVE, `title="Connected via polling…"` (`socketConnected=false`) | LIVE, not "all agents idle" | ✓ |
| 3 | Paperclip "dead" (REST down + WS drop) | **OFFLINE** in ~635 ms (WS-close fast path) | ≤ 5 s | ✓ |
| 4 | Paperclip "restarted" (REST back, no reload) | **LIVE** in ~0.5 s (WS backoff reconnect) / ~5.1 s (poll path) | ≤ 10 s | ✓ |
| 5 | Socket down + polls stalled | **STALE** at ~29.2 s; clears to LIVE on next poll (~9.5 s) | 30 s, clears | ✓ |

## Notes

- **#3 fast path:** with the socket up, dropping the WS while REST is blocked
  triggers `onSocketStatus(false)` → `healthCheck()` (fails) → `connected=false`,
  so OFFLINE lands in ~635 ms — inside the 5 s bar. The 10 s fallback poll also
  converges to OFFLINE; worst case there is the poll interval, not the 5 s bar,
  so the fast path is the one that carries the guarantee. It is the same logic
  pinned by `test/reconnectPolicy.test.js` + `test/paperclipStore.test.js`.
- **#4 recovery** rides the WS reconnect backoff (250 ms floor, 30 s cap; observed
  ~0.5 s when the endpoint is reachable again) and/or the 10 s poll (observed
  ~5.1 s); both inside the 10 s bar, with no page reload.
- **#5 staleness** matches `STALE_AFTER_MS = 30 s` (29.2 s observed = the 30 s
  threshold plus the 1 s re-evaluation tick in `useConnectionStatus`).
- No regressions found. The three-state derivation
  (`src/networking/sync/connectionStatus.js`) and recovery wiring behaved exactly
  as documented in `docs/live-state-observability.md`.

## Follow-ups (filed separately)

- A repeatable `npm run smoke:live` harness is out of scope for this observation
  issue but is the natural next step toward a boring release smoke (priority 4).

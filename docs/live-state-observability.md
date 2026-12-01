# Live-state path: observability, error handling, degradation

The console's *live state* is its claim about agents and issues on screen. Its
chain is:

```
paperclipEvents (WS)   ─┐
                        ├─►  paperclipStore (snapshot)  ─►  IntentResolver (pure)  ─►  render
paperclipClient (REST) ─┘
```

The store is `src/networking/sync/paperclipStore.js`; it recomputes a
deterministic snapshot (`agentStatus`, `issueStatusByAgent`, `intents`) from the
fetched agent/issue lists via `src/simulation/intent/domainSnapshot.js`.

## Error handling (current, verified in code)

| Layer | Failure mode | Handling |
| --- | --- | --- |
| `paperclipClient.request` | hung backend | 10 s `AbortSignal.timeout` (see `timeoutSignal`) |
| `paperclipClient.request` | non-2xx | throws `PaperclipHttpError(status, body)` |
| `paperclipClient.healthCheck` | any error | returns `false` |
| `paperclipStore.connect` | health check fails | sets `connected: false`, returns — UI does not claim state |
| `paperclipStore.fetch*` | fetch throws | caught, keeps the existing snapshot (degradation by design) |
| `paperclipEvents.onmessage` | malformed JSON | ignored |
| `paperclipEvents.onclose` | connection drop | schedules reconnect with exponential backoff + full jitter, capped at 30 s (`scheduleReconnect` → `computeReconnectDelay`) |

The `connected` flag is the source of truth for "do we know the state." When it
is false, the UI must say it does not know, rather than render stale state as if
it were live.

## Degradation contract (restated)

- A failed fetch keeps the last known snapshot; it never wipes it.
- The status ring and name bubble render from `agentStatus` /
  `issueStatusByAgent` even when a clip, avatar, or model is missing.

## Structured logging (convention to adopt)

Logging is currently minimal by design — fetch failures are swallowed to keep
the console alive. Going forward, the live-state path should log through one
lightweight, greppable channel rather than ad-hoc `console` calls:

- Prefix every line with `[paperclip]`.
- `debug` (gated behind `import.meta.env.DEV`): event dispatch, snapshot recompute.
- `warn` / `error` (always on): connection open/close, reconnect attempts,
  health-check failure, fetch failure with the endpoint name.
- Never log tokens, cookies, or response bodies of sensitive endpoints.

The one transition a board member *will* notice is `connected` flapping during a
reconnect loop — that must be visible in logs (and, later, surfaced in the UI)
before anything else.

## Connection reliability (implemented, MITA-9)

The console now distinguishes three visible connection states instead of one
binary "linked/offline" flag. The pure derivation lives in
`src/networking/sync/connectionStatus.js`; the store fields that drive it are
`connected` (REST reachable), `socketConnected` (live stream open), and
`lastSyncAt` (epoch ms of the last confirmed refresh).

| State | Meaning | Badge |
| --- | --- | --- |
| `live` | `connected` and refreshed within `STALE_AFTER_MS` | LIVE (emerald) |
| `stale` | `connected` but no event or poll for `STALE_AFTER_MS` | STALE (amber) |
| `disconnected` | no working path to Paperclip | OFFLINE (coral) |

Timing choices (justified):

- **`STALE_AFTER_MS = 30 s` (N).** An order of magnitude above the 10 s fallback
  poll, so a single missed poll or a genuinely quiet company never trips a false
  "stale", while a feed that has truly gone silent is flagged well before a board
  member mistakes "all agents idle" for live state.
- **`POLL_INTERVAL_MS = 10 s`.** The fallback poll health-checks and re-syncs the
  snapshot over REST, so state converges even when the socket never returns.
- **Reconnect backoff: 250 ms floor, `1000·2^n` cap 30 s, full jitter.** A
  restarted control plane recovers within seconds; a long outage backs off.

Recovery wiring in `paperclipStore.js`:

- A live event bumps `lastSyncAt` (the feed is provably alive).
- Every successful fetch bumps `lastSyncAt` and sets `connected: true`.
- Socket close runs a quick `healthCheck()`: fail → `disconnected` (fast, on the
  order of the WS close + a refused connection, well under 5 s); pass → keep
  `connected` and let the poll keep data fresh (a transient WS blip does not flip
  the console to OFFLINE).
- Socket reopen sets `connected`/`socketConnected` and triggers a catch-up
  `syncNow()`, so events missed while the stream was down are re-fetched.
- When `connected` is false, `PaperclipBridge` retries `connect()` every 5 s, so
  a control plane that comes back reconnects without a page reload.

## Guardrails

- `npm run check` (`node --test`) fails if `computeDomainSnapshot`,
  `resolveAgentIntent`, the store's event-reduction rules
  (`reduceLiveEvent`, `src/networking/sync/liveEventReducer.js`), the
  three-state derivation (`computeConnectionStatus`), or the reconnect policy
  (`computeReconnectDelay`) regress — these are the deterministic parts safe to
  unit-test without a browser. The presence-merge test pins the fix for the
  shadowing bug that dropped every agent's presence except the last report.
- The reconnect policy (exponential backoff, 30 s cap) and the 10 s HTTP timeout
  are the recovery behaviour behind the Phase One "recovery without a reload"
  bar; changes to them should carry a test or a manual smoke note.

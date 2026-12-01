# Live-state path: error handling and logging

How the console's live state (agents, issues, presence, run progress) enters,
degrades, and — crucially — never lies about being fresh when it is not.

## The path

```
Paperclip REST (listCompanies/listAgents/listIssues/…)   +   /api/companies/:id/events/ws
   └─> paperclipStore  (src/networking/sync/paperclipStore.js)
         ├─ fetches -> state.{agents, issues, teams, projects, goals, company}
         ├─ recomputeSnapshot() -> agentStatus + issueStatusByAgent + intents
         └─ runProgress (heartbeat.run.* events, no fetch)
   └─> IntentResolver (src/simulation/intent/) — pure, deterministic
   └─> render (status ring, name bubble, agent movement)
```

## Error-handling contract (what the code guarantees today)

| Failure | Behaviour | File |
| --- | --- | --- |
| Paperclip unreachable at connect | `healthCheck()` fails -> `connected: false`, no crash | `paperclipStore.connect` |
| A fetch fails mid-session | caught, **keep existing** (last-known-good) | `paperclipStore.fetch*` |
| WebSocket drops | auto-reconnect with a 3 s backoff | `paperclipEvents.scheduleReconnect` |
| Malformed WS message | `JSON.parse` wrapped, ignored | `paperclipEvents.onmessage` |
| Unauthenticated | `AuthGate` intercepts before the console mounts | `src/ui/AuthGate.jsx` |
| Sign out | store `reset()` + socket `disconnect()` | `paperclipStore.reset` |

The invariant behind all of these: **a failure degrades to "keep the last good
state" or "show not-connected" — never to a crash or a half-applied state.**

## Truthfulness rule

`connected` is the single source of truth for whether the rendered snapshot is
live. When `connected` is false — or when the last successful fetch is older
than a threshold — the UI must say it does not know, rather than render a stale
snapshot as if it were current.

## Structured logging (current state + gap)

The live-state path has **no structured logging today**. Errors are swallowed by
`catch { /* keep existing */ }`, which protects the scene but hides the fact that
the console is silently stale. The gap against the Phase One "truthful live
state" promise is: there is no timestamped record of connect/disconnect/fetch
failures and no staleness surface in the UI.

Recommended (follow-up, not in MITA-4 scope):

- A tiny dependency-free logger (`src/networking/log.js`) emitting
  `[mithuna:store] connected|stale|fetch-failed|ws-reconnect` events with a
  monotonic timestamp, gated behind a `localStorage`/`?log=1` flag so it stays
  out of production noise.
- A `lastSyncAt` field set on every successful `recomputeSnapshot`, surfaced as
  "updated Ns ago / unknown" in the console header.

These are filed against the Phase One gap list (MITA-7) rather than implemented
here, to keep MITA-4 scoped to the baseline.

> **Update (MITA-9):** `lastSyncAt` is now implemented and drives the
> three-state connection badge (live / stale / disconnected). See
> `docs/live-state-observability.md` — "Connection reliability (implemented,
> MITA-9)" — for the wiring, the N = 30 s justification, and the fallback poll.
> The structured logger remains a follow-up.

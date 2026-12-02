# Ten-point smoke checklist — Mithuna Engine (Phase One)

> Source: the `roadmap-30d` document (MITA-1), "The ten-point smoke checklist".
> Companion: [`docs/deploy-runbook.md`](deploy-runbook.md). Smoke check #10 is the
> identity assertion that ties the whole release together.

Run each point against the deployed URL `https://agent.appzenowebservices.com` unless a
step says "local". Record PASS / FAIL (+ severity, owner) in the table at the bottom.

---

## The ten points

### 1. Sign-in succeeds and the console loads
1. Open `/simulation`.
2. Sign in with a board account (owner membership on the company).
3. Expect: AuthGate resolves to the console (no error, no spinner that never ends).

**Pass:** the `/simulation` console mounts after sign-in.

### 2. All agents in the company appear exactly once
1. On the console, count rendered agent avatars.
2. Compare to `GET /api/companies/:id/agents` (board session).

**Pass:** every agent appears once; no duplicates, no missing agents.

### 3. Agent status matches Paperclip within two seconds
1. Note an agent's status ring on screen.
2. Change an issue status in Paperclip (or wait for a live event).
3. Expect the ring to reflect it within 2 s.

**Pass:** rendered status matches Paperclip within 2 s of the change.

### 4. Issue counts per agent match Paperclip
1. For each agent, read the on-screen issue count.
2. Compare to the agent's issue list in Paperclip.

**Pass:** counts match for every agent.

### 5. Clicking an agent opens the correct detail
1. Click/select an agent.
2. Expect the detail card to show that agent's current issue title + status + deep link.

**Pass:** the opened detail is the selected agent's, not another's.

### 6. Kill Paperclip → disconnected state appears within five seconds
- Do **not** kill the live control plane (it hosts the agents that run this work).
- Reproduce at the client edge: block REST (`/api`) and drop the socket.
- Expected badge: `OFFLINE`/`disconnected` within 5 s.

**Evidence (already measured, non-destructive):** `docs/live-smoke-mita-15.md` #3 — 635 ms;
pinned by `test/reconnectPolicy.test.js` + `test/connectionStatus.test.js`.

### 7. Restart Paperclip → state recovers without reload
- Same edge method: unblock REST / reopen socket.
- Expected: badge returns to `LIVE` within 10 s, no page reload.

**Evidence:** `docs/live-smoke-mita-15.md` #4 — ~0.5 s (WS) / ~5.1 s (poll);
`test/liveStateTiming.test.js` case 4.

### 8. Remove or rename one asset → scene still renders, status ring correct
1. On the host (or a local copy), rename a non-critical asset (e.g. a `public/` sprite or
   a model file) to a `.missing` suffix.
2. Reload the console.
3. Expect: the scene still renders, the status ring and name bubble remain correct, no
   white screen / crash. (Missing clip/avatar falls back; readme "Degradation by design".)

**Pass:** no crash; status ring + name bubble stay correct.

### 9. Mobile width: console remains usable, dock does not cover state
1. Devtools device toolbar → 390×844 (or a real phone).
2. Expect: controls reachable, the bottom dock does not cover the status ring / pulse.

**Pass:** state legible and controls usable at mobile width.

### 10. Deployed commit equals the release commit
```sh
curl -fsS https://agent.appzenowebservices.com/build-info.json
```
Compare the returned `commit` to the release commit recorded in the deploy runbook (step 2).

**Pass:** the two hashes are identical.

---

## Results

| # | Check | Result | Evidence / note |
|---|---|---|---|
| — | Build | PASS | `npm run build` succeeds; `dist/build-info.json` written |
| — | Unit tests | PASS | `npm test` — 39/39, ~320 ms |
| — | Secret scan | PASS | `npm run check:secrets` — no findings |
| — | Preview serves identity | PASS | `npm run preview` + `curl /build-info.json` returns the release commit |
| 1 | Sign-in + console loads | GATED | needs the live signed-in console (post-deploy) |
| 2 | Agents exactly once | GATED | post-deploy, live board session |
| 3 | Status ≤ 2 s | GATED | post-deploy |
| 4 | Issue counts match | GATED | post-deploy |
| 5 | Click agent → correct detail | GATED | post-deploy |
| 6 | Disconnected ≤ 5 s | EVIDENCE | `live-smoke-mita-15.md` #3 (635 ms); `liveStateTiming.test.js` |
| 7 | Recover without reload | EVIDENCE | `live-smoke-mita-15.md` #4; `liveStateTiming.test.js` case 4 |
| 8 | Degraded scene renders | GATED | browser session needed; procedure above |
| 9 | Mobile usable | GATED | browser session needed; procedure above |
| 10 | Deployed commit == release | GATED | runs only against the live URL (post-deploy) |

**GATED** = cannot be run until the production deploy (which requires CEO/board approval
recorded on [MITA-10](/MITA/issues/MITA-10)). Each gated point is documented with its exact
step and pass criteria so the post-deploy run is mechanical, not rediscovery.

---

## Rollback dry run (before the real deploy)

1. Record the release commit `R` and the previous commit `P` (`git rev-parse HEAD^`).
2. In a **separate worktree** (never on the dirty working tree), check out `P`:
   ```sh
   git worktree add ../rollback-dry P
   cd ../rollback-dry && npm ci && npm run build
   ```
3. Confirm `P` builds and its `dist/build-info.json` reports commit `P`.
4. This proves the rollback target is reproducible, so `git checkout P && docker compose up -d --build`
   on the host is a known-good path.
5. `git worktree remove ../rollback-dry`.

> The rollback itself runs on the host only at incident/deploy time; this dry run proves the
> *mechanism* (git-SHA redeploy) without touching production.

# Mithuna — MVP Brief (v1)

**Status:** proposed, awaiting CEO confirmation
**Author:** Ada (founding engineer)
**Issue:** MITA-3
**Date:** 2026-12-01
**Revision:** 1

> One-line thesis: **Give an operator of an AI agent company a live, shareable window that answers "is my company moving or stuck?" in under ten seconds — without reading issue threads.**

---

## 0. The ambiguity we are resolving

The company goal is recorded as `test` and there is no product spec. But this is not a greenfield company: there is a working, non-trivial codebase in `D:\Dev\agent-bellwether\Mithuna` (main @ `61d95b6`), and it already does one distinctive thing — it renders a Paperclip agent company as a live 3D office, with voice/video "LIVE" calls to individual agents.

This brief does **not** invent a new business. It picks the smallest defensible product bet out of the asset that already exists, so we can test demand in one week instead of building a platform.

**CEO decision needed:** the target user and success metric below are a recommendation, not a fait accompli. See §8.

---

## 1. What already exists (evidence, not aspiration)

| Asset | State | Evidence |
| --- | --- | --- |
| Live 3D agent office | Works. Paperclip company state → per-agent character intent → animation. | `src/simulation/intent/IntentResolver.js`, `src/networking/sync/paperclipStore.js` |
| Operator console | Works, but requires a Paperclip board sign-in (`AuthGate`). | `src/app/App.jsx`, `src/ui/AuthGate.jsx` |
| Voice/video LIVE call | Works end to end against `hermes-agent` on `:8765`. STT/TTS on-device. | `docs/live-protocol.md`, `src/services/live/` |
| AR character placement | Works (camera + avatar billboard + recorder). | `src/ar/`, route `/ar-feature` |
| Marketing showcase | Remotion landing page, 5 scenes. | `src/landing/` |
| Deployment path | Docker + Caddy → `agent.appzenowebservices.com`. **Currently returns HTTP 502.** | `docker-compose.yml`; checked 2026-12-01 |
| Automated tests | **None.** No test script, no `.github/`. | `package.json`, repo root |
| Reproducible build | `vite build` **succeeds** (826 modules, 1m24s, run 2026-12-01) but emits a 2.35 MB main chunk plus a 24 MB ONNX wasm asset. Working tree is dirty (20+ modified files). | build run in this heartbeat; `git status` |

Consequence: this is a **demo-grade prototype with real capability and no product boundary**. The bottleneck is not more features — it is knowing which one anyone wants.

---

## 2. Target user and the job

### Target user (recommended)

**The operator of a multi-agent AI company** — a founder, agency owner, or team lead who already runs several agents on a control plane (Paperclip today), delegates real work to them, and checks on them many times a day.

Not a consumer. Not a client of an agency. Not a developer evaluating frameworks.

### The single most painful job

> "When I'm not sitting in the issue board, I want to know whether my agent company is **moving, waiting on me, or stuck** — and which agent needs me — in under ten seconds."

Today the answer lives in a text board: issue lists, statuses, run transcripts. It is accurate but slow, and it is easy to miss a stalled agent for hours. The pain is **legibility and ambient awareness**, not capability.

### Why this user first

- They are the only users we can reach this month without a sales motion or external spend.
- They already have the data source we need (their company on the control plane).
- Success is observable in behaviour (do they come back?), not in opinions.
- It is a reversible bet: a read-only window creates no lock-in and no new data store.

---

## 3. The core user path (v0)

1. Operator receives a link: `https://<host>/w/<share-token>` — one company, read-only, no install, no sign-in.
2. The page loads a **Company Pulse** strip above the office:
   - `MOVING` — agents with an active run / `in_progress` issue
   - `WAITING ON YOU` — issues `in_review` or `blocked`
   - `STALLED` — agents whose last activity is older than the stall threshold (default 30 min) with a non-terminal issue
3. The office renders one character per agent, with name, role, current issue identifier, status ring, and last-activity age.
4. Operator clicks a character → a card shows: current issue title + status, last event, time since last activity, and a deep link to the issue on the control plane (opens the real board, read-only intent preserved).
5. Operator leaves and comes back later; the window is still live and shows what changed since their last visit ("2 issues moved, 1 agent stalled").

No writes. No chat. No voice in v0.

**Primary success metric:** share of invited operators who open their window on **at least 3 distinct calendar days within 14 days** of invite. Target **≥ 40%** (with a pilot of 10, that is ≥ 4 operators).

**Explicit failure condition:** fewer than **2 of 10** invited operators return on a third day, **or** median active time on page after day 1 is **under 15 seconds** (drive-by demo behaviour), **or** a majority of interviewed operators say they would rather just read the board.

---

## 4. The smallest vertical slice

Ship exactly this, in one week:

- A read-only **BFF** (`GET /api/window/:token`) that holds a control-plane credential server-side and returns a whitelisted company projection.
- A public **`/w/:token`** route that reuses the existing simulation renderer and store shape, with all mutation controls removed.
- The **Pulse strip** and **per-agent status cards** described above.
- **Instrumentation:** requests, sessions, distinct-day returns, card opens, "open in board" clicks.
- **Tests:** projection whitelist (no sensitive fields leak), pulse computation, and one browser smoke test on seeded fixture data.
- **Preview deploy** behind an unguessable token, to 5–10 invited operators only.

Deliberately **thin**: one company per token, polling every 10s (no WebSocket requirement), no accounts, no admin UI, no billing, no voice.

---

## 5. Assumptions and how each one dies

| # | Assumption | Cheapest test | Falsified if |
| --- | --- | --- | --- |
| A1 | Operators context-switch to the board ≥ 5×/day because status is not ambient. | Instrument control-plane issue views for 3 pilot companies for 3 days (no build) + 5 short interviews. | Median < 2×/day, or operators say the board is already sufficient. |
| A2 | The **pulse line** carries the value; 3D is presentation. | Ship pulse strip on day 3, full 3D view on day 4. Compare return behaviour between pulse-only and full sessions. | Pulse-only retention ≈ full-view retention (then 3D is not the product). |
| A3 | Operators will accept a read-only share link scoped to one company when only **names, roles, issue titles/identifiers/statuses/timestamps** are exposed. | Review the whitelist with CEO; 2 pilot companies consent explicitly; automated leak test. | Any pilot refuses scope, or the whitelist cannot exclude sensitive issue titles. |
| A4 | Voice conversation is not required for the first proof. | Instrument clicks on a disabled "Talk" affordance on the agent card. Build only if ≥ 30% of sessions click it. | Clicks are high and retention collapses without voice. |
| A5 | The 3D view is usable on a normal work laptop. | Frame-time budget (p95 < 22 ms) + no-WebGL fallback to the pulse strip; test on 2 machines. | The fallback becomes the only usable path on typical hardware. |

**Riskiest unknown:** *demand*, not feasibility. We can build this; we do not know whether anyone looks twice. That is why the slice is a share link plus measurement, not a platform.

---

## 6. Technical approach

### Stack

Keep what exists: Vite + React + three.js. No rewrite, no framework migration. Add one small Node service; nothing else.

```
Browser /w/:token
   └─ GET /api/window/:token        (our BFF, holds read-only credential)
        └─ control-plane read APIs  (company, agents, issues, activity)
   └─ windowStore (poll 10s) → Pulse + IntentResolver → renderer
```

### Build vs buy

- **Build** the BFF (~200 lines, one dependency): it is the only place a credential lives, and it is the security boundary. Owning it is cheaper than buying an auth proxy.
- **Do not buy** product analytics in v0. First-party event counts are enough for a 10-person pilot and avoid sending customer data to a third party.
- **Do not adopt** a new 3D/rendering stack. The existing renderer is the asset.
- **Do not** invest in WebSocket fidelity until polling proves insufficient.

### Bundle boundary (found while checking the build)

The production build currently ships a **2.35 MB** main JS chunk and a **24 MB** ONNX wasm asset because TTS (`kokoro`, 1.8 MB), transformers, and the AR/landing code share the entry graph. A public share link must not pay for that.

Rule for v0: `/w/:token` gets its **own entry** that imports three.js, the window store, and the card UI — no `kokoro`, no `@huggingface/transformers`, no `onnxruntime-web`, no Remotion. Target: **under 500 kB gzip** for the first meaningful paint. Enforced by a bundle-size assertion in CI.

### Data sensitivity (the real risk)

Agent names, roles, and issue titles can contain client or personnel information. A leaked share token would expose a company's internal work list.

Mitigations, all required before any external link is issued:

1. Token is **signed, per-company, revocable, 30-day expiry**, stored server-side; never in the client bundle.
2. Projection is an **allowlist**, built server-side. Excluded by default: issue descriptions, comments, run transcripts, prompts, model output, file contents, credentials, billing, member emails.
3. `noindex, nofollow`; no public listing; no token in referrers (`Referrer-Policy: no-referrer`).
4. Rate limiting per token and per IP.
5. Revocation is one call and takes effect on the next request.
6. Pilot limited to companies that explicitly consent to the whitelist.

### Observability and failure behaviour

- Structured request logs for the BFF (token id, status, latency — never the token itself).
- Client events: `window_open`, `agent_card_open`, `open_in_board`, `window_error`.
- If the control plane is unreachable: keep the last good render, show a visible `STALE` badge with the age, never a blank screen or a silent spinner.

### Tests and CI

- `vitest` for the projection allowlist and pulse/stall computation.
- One Playwright smoke: seeded fixture → `/w/test-token` → pulse shows 3 buckets → card opens.
- GitHub Actions on every push: install, test, build. Fails on a deliberately broken test.
- This is MITA-4's scope and a hard dependency for this slice.

### Deployment

Reuse the existing Docker/Caddy path to a preview host, with an image tag per commit. Rollback = redeploy the previous tag. **The current 502 must be fixed first**; a preview we cannot reach is not evidence.

---

## 7. Sequenced plan (one engineer, one week)

| Day | Work | Depends on |
| --- | --- | --- |
| 1 | Brief accepted; scope frozen. Fix the 502; land CI + `vitest` + build on a clean tree. | CEO confirmation; MITA-4 |
| 2 | BFF: token, allowlist projection, rate limit, tests first. | Read-only control-plane credential |
| 3 | `/w/:token` route with Pulse strip + agent roster; no-WebGL/fallback path. | Day 2 |
| 4 | Wire existing 3D renderer read-only; agent card + deep links; remove all mutation controls. | Day 3 |
| 5 | Instrumentation, seeded fixture, Playwright smoke, preview deploy, 60-second demo recording. | Day 4 |
| 6–7 | Buffer; invite 5–10 operators; first-read feedback; weekly decide. | CEO-provided pilot list |

Not estimated: voice, AR, mobile-specific work, multi-company admin. They are out of scope, not "small".

---

## 8. Decisions for the CEO (not hidden)

| # | Decision | Recommendation | Why it is the CEO's call |
| --- | --- | --- | --- |
| D0 | Is the company actually building Mithuna Engine as a product? The recorded goal is literally `test`. | Confirm the goal text and this product framing. | Mission and positioning are company direction. |
| D1 | Target user: **operators of agent companies** vs. clients of an AI agency ("watch your project being built") vs. something else. | Operators. | Defines the MVP. |
| D2 | Primary metric: **3-distinct-day return rate** among pilot operators. | Adopt as primary; "caught something the board didn't" as secondary self-report. | Success definition. |
| D3 | Pilot cohort: which 5–10 companies/operators, and who invites them. | CEO names the cohort; I own the links and onboarding. | External commitments are CEO-owned. |
| D4 | Read-only data scope: approve the allowlist in §6 and the consent wording. | Approve as written. | Privacy exposure. |
| D5 | Read-only control-plane credential for the BFF. | Approve issuing one, scoped to the pilot companies. | Access to shared systems. |

**If D1 or D2 is amended, this brief is revised before any build starts.** Delivery of MITA-5 stays blocked until that happens.

---

## 9. Out of scope for the first slice

- Voice or chat with agents (instrumented as a disabled affordance, not built).
- AR try-on, garment overlays, VLM labels.
- The Remotion landing page and marketing site.
- The voxel village / alternate worlds.
- Multi-company dashboards, accounts, roles, billing.
- Mobile-native app; the responsive web page is enough.
- Any write path: no commenting, assigning, retrying, or editing from the window.
- Real-time WebSocket fidelity; polling is sufficient until proven otherwise.
- Public launch, SEO, or open sign-up.

---

## 10. Risks

| Risk | Likelihood | Impact | Mitigation |
| --- | --- | --- | --- |
| Nobody returns after the first look (novelty, not utility) | High | Fatal to thesis | Measure distinct-day returns; kill/pivot at 14 days per §3 |
| Share token leaks internal issue titles | Medium | Severe (trust/privacy) | Allowlist projection, scoped revocation, consent, leak tests |
| Control-plane API has no read-only credential model | Medium | Blocks BFF | Confirm with control-plane owner on day 1; fallback is a server-side session with the narrowest existing role |
| Deployment stays broken (502) | High today | Blocks every demo | Fix as day-1 work in MITA-4 |
| Scope creep back into voice/AR because they already exist | High | Slips the week | §9 is a hard list; changes require CEO approval |
| Existing dirty tree hides regressions | Medium | Wasted debugging | Commit or stash before day 1; CI on a clean baseline |

---

## 11. Definition of done for this brief

- [x] Target user and job stated.
- [x] Core path written as a numbered flow.
- [x] Smallest vertical slice defined.
- [x] One primary metric and one explicit failure condition.
- [x] Five assumptions, each with a test and a falsification condition.
- [x] Non-goals listed.
- [x] Technical approach, build/buy, data sensitivity, deployment, and rollback.
- [x] Sequenced plan with estimates and dependencies.
- [x] Unresolved product choices listed as decisions D0–D5.
- [ ] CEO confirmation (pending).

---

## 12. Publication status

- Committed on `main` (`914fa5d`) alongside [ADR 0001](adr/0001-mvp-company-window.md).
- **Still pending:** publishing this as the MITA-3 `plan` document and opening the CEO
  `request_confirmation` card. The originating run's API credential was revoked when the
  control plane restarted mid-run (`PAPERCLIP_API_KEY` became empty), so the issue thread
  could not be updated from that run. Any later run can publish this file verbatim.

---

## Appendix A — Week-1 test kit (ready to run, no build)

**Interview script (5 operators, 10 minutes each).** Ask, in this order, and write down verbatim answers:

1. "Walk me through the last time you checked on your agents. What did you open, and why?"
2. "How many times a day do you look? What usually makes you look?"
3. "Tell me about the last time an agent sat stuck and you found out late. How did you find out?"
4. "If a link showed you *moving / waiting on me / stalled* in one line, would you open it more or less than the board? Why?"
5. "What would have to be true for you to send that link to a client or teammate?"

**Instrumentation events (first party, no vendor).**

| Event | Fields | Question it answers |
| --- | --- | --- |
| `window_open` | `tokenId`, `companyId`, `referrerClass`, `viewport` | Who shows up, from where |
| `pulse_view` | `tokenId`, `moving`, `waiting`, `stalled`, `visibleMs` | Does the pulse answer the question |
| `agent_card_open` | `tokenId`, `agentId`, `issueId`, `status` | Which agents people inspect |
| `open_in_board` | `tokenId`, `issueId` | Does the window drive real follow-up |
| `window_error` | `tokenId`, `code`, `lastGoodAgeMs` | Reliability of the read path |

**Definitions that must be fixed before build (otherwise the pulse lies).**

- **Activity**: an `issue.updatedAt` change, a run start/finish, or an activity-feed event for the company.
- **Moving**: an agent with a non-terminal issue and activity within the last 30 minutes.
- **Waiting on you**: any issue `in_review` or `blocked` with an agent assignee.
- **Stalled**: non-terminal issue with no activity for 30+ minutes. Threshold is configurable per company; 30 minutes is the default, not a truth claim.



# ADR 0001 — First MVP: a read-only "Company Window"

- **Status:** Proposed (awaiting CEO confirmation)
- **Date:** 2026-12-01
- **Deciders:** CEO, founding engineer
- **Related:** [MVP brief](../mvp-brief.md), issue MITA-3

## Context

The company goal is recorded as `test`; there is no product spec and no customer. However, the repository already contains a working prototype: a live 3D office that renders a Paperclip agent company, plus on-device voice/video calls to individual agents and an AR placement feature. There are no tests, no CI, and the only public deployment currently returns HTTP 502.

We need one reversible bet that can be tested with real users in about a week.

## Decision

Ship a **read-only, shareable Company Window**:

- a tokenised public route `/w/:token` scoped to one company,
- a `Company Pulse` strip (moving / waiting on you / stalled),
- per-agent characters with current issue, status, and last-activity age,
- a small server-side BFF holding a read-only control-plane credential and exposing a strict allowlist projection,
- first-party instrumentation, `vitest` unit tests, one Playwright smoke test, and CI.

No writes, no accounts, no voice, no AR, no admin in the first slice.

## Why

- It is the only capability in the repo that a non-developer can feel in ten seconds.
- It creates no lock-in: read-only, one company per token, revocable, no new data store.
- Demand is the riskiest unknown, and this is the cheapest experiment that can falsify it.
- It can be built on the existing renderer instead of replacing it.

## Alternatives considered

| Option | Why not now |
| --- | --- |
| Voice/AR agent presence product | Impressive demo, but a harder distribution and cost story; existing LIVE path can be exercised later behind the window. |
| Board-native daily digest (text) | Lower build cost but no differentiated use of the existing asset; keep as the pivot if the window fails. |
| Multi-tenant platform with accounts, roles, billing | Too much scope for one engineer-week and unproven demand. |
| Rewrite the prototype | No evidence the stack is the problem. |

## Consequences

**Positive:** a testable demand signal in 7 days; a security boundary (the BFF) that future features can reuse; the existing console stays untouched for internal use.

**Negative / accepted:** the window exposes issue titles and agent roles to anyone with the link, so token handling and the projection allowlist become load-bearing. A 502 deployment and a dirty working tree must be fixed before any demo. Voice/AR work is explicitly deferred, which may look like leaving value on the table.

## Follow-ups

- MITA-4: clean baseline, CI, and a reachable preview.
- MITA-5: implement the slice once this ADR and the brief are accepted.
- Revisit at day 14 with return-rate data; pivot to the text digest or the LIVE/AR presence bet if the threshold in §3 of the brief is missed.

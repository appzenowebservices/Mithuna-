// test/domainSnapshot.test.js
//
// Unit tests for the live-state store's deterministic snapshot derivation:
// agents + issues -> agentStatus + issueStatusByAgent + intents. This is the
// "truthful live state" computation that the renderer visualises.

import { test } from "node:test";
import assert from "node:assert/strict";
import { computeDomainSnapshot } from "../src/simulation/intent/domainSnapshot.js";

test("computes agent status, active issue status, and intents", () => {
  const agents = [
    { id: "a1", status: "running" },
    { id: "a2", status: "idle" },
  ];
  const issues = [
    { id: "i1", assigneeAgentId: "a1", status: "in_progress" },
    { id: "i2", assigneeAgentId: "a1", status: "done" },
    { id: "i3", assigneeAgentId: "a2", status: "in_review" },
  ];

  const snap = computeDomainSnapshot(agents, issues);

  assert.deepEqual(snap.agentStatus, { a1: "running", a2: "idle" });
  // a1's in_progress outranks its done; a2's single issue is in_review.
  assert.deepEqual(snap.issueStatusByAgent, { a1: "in_progress", a2: "in_review" });
  assert.deepEqual(snap.intents, { a1: "GO_TO_DESK", a2: "GO_TO_BOARDROOM" });
});

test("defaults agent status to idle when missing", () => {
  const snap = computeDomainSnapshot([{ id: "a1" }], []);
  assert.deepEqual(snap.agentStatus, { a1: "idle" });
  assert.deepEqual(snap.intents, { a1: "IDLE" });
});

test("skips issues without an assignee or status", () => {
  const agents = [{ id: "a1" }];
  const issues = [
    { id: "x1", assigneeAgentId: null, status: "in_progress" },
    { id: "x2", assigneeAgentId: "a1", status: null },
    { id: "x3", assigneeAgentId: "a1", status: "blocked" },
  ];
  const snap = computeDomainSnapshot(agents, issues);
  assert.deepEqual(snap.issueStatusByAgent, { a1: "blocked" });
  assert.deepEqual(snap.intents, { a1: "HOLD" });
});

test("handles empty inputs without throwing", () => {
  assert.deepEqual(computeDomainSnapshot([], []), {
    agentStatus: {},
    issueStatusByAgent: {},
    intents: {},
  });
});

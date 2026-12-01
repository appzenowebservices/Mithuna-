// test/IntentResolver.test.js
//
// Unit tests for the deterministic intent resolver — the pure core that maps
// paperclip domain state (agent status + active issue status) to a character
// intent. No React, no network, no DOM.

import { test } from "node:test";
import assert from "node:assert/strict";
import {
  pickActiveIssueStatus,
  resolveAgentIntent,
  resolveIntents,
} from "../src/simulation/intent/IntentResolver.js";

test("pickActiveIssueStatus returns the highest-priority status", () => {
  assert.equal(pickActiveIssueStatus(["todo", "in_progress", "done"]), "in_progress");
  assert.equal(pickActiveIssueStatus(["done", "blocked"]), "blocked");
  assert.equal(pickActiveIssueStatus(["backlog", "todo"]), "todo");
  assert.equal(pickActiveIssueStatus(["cancelled"]), "cancelled");
});

test("pickActiveIssueStatus ignores unknown statuses and empty input", () => {
  assert.equal(pickActiveIssueStatus(["mystery"]), null);
  assert.equal(pickActiveIssueStatus([]), null);
  assert.equal(pickActiveIssueStatus(), null);
});

test("resolveAgentIntent maps agent terminal states first", () => {
  assert.equal(resolveAgentIntent("terminated", undefined), "REMOVED");
  assert.equal(resolveAgentIntent("error", undefined), "ERROR");
  assert.equal(resolveAgentIntent("pending_approval", undefined), "WAIT_BOARDROOM");
  assert.equal(resolveAgentIntent("paused", undefined), "PAUSED");
});

test("resolveAgentIntent maps issue status to intent", () => {
  assert.equal(resolveAgentIntent("idle", "in_review"), "GO_TO_BOARDROOM");
  assert.equal(resolveAgentIntent("idle", "in_progress"), "GO_TO_DESK");
  assert.equal(resolveAgentIntent("idle", "blocked"), "HOLD");
  assert.equal(resolveAgentIntent("idle", "done"), "RETURN_TO_SPAWN");
});

test("resolveAgentIntent falls back to running then idle", () => {
  assert.equal(resolveAgentIntent("running", undefined), "WORK_TALK");
  assert.equal(resolveAgentIntent("idle", undefined), "IDLE");
  assert.equal(resolveAgentIntent(undefined, undefined), "IDLE");
});

test("resolveIntents builds a per-agent intent map", () => {
  const agents = [{ id: "a1" }, { id: "a2" }];
  const snapshot = {
    agentStatus: { a1: "running", a2: "idle" },
    issueStatusByAgent: { a1: "in_progress", a2: "in_review" },
  };
  assert.deepEqual(resolveIntents(agents, snapshot), {
    a1: "GO_TO_DESK",
    a2: "GO_TO_BOARDROOM",
  });
});

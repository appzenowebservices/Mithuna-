// test/paperclipStore.test.js
//
// Tests for the live-state store's event-reduction rules. The store itself
// (`src/networking/sync/paperclipStore.js`) is wired to React, the REST client,
// and the WebSocket, so its pure state-transition logic is extracted into
// `src/networking/sync/liveEventReducer.js`. This file tests that reducer — the
// part of the store that decides how one Paperclip live event changes the
// snapshot the console renders (presence, agent status, run progress).

import { test } from "node:test";
import assert from "node:assert/strict";
import { reduceLiveEvent } from "../src/networking/sync/liveEventReducer.js";

const baseState = () => ({
  agents: [],
  issues: [],
  agentStatus: {},
  issueStatusByAgent: {},
  intents: {},
  presence: {},
  runProgress: {},
});

test("agent.presence merges across agents instead of dropping the previous one", () => {
  let state = baseState();
  state = {
    ...state,
    ...reduceLiveEvent(state, {
      type: "agent.presence",
      data: { agentId: "a1", state: "online" },
    }),
  };
  const patch = reduceLiveEvent(state, {
    type: "agent.presence",
    data: { agentId: "a2", state: "offline" },
  });
  assert.deepEqual(patch.presence, { a1: "online", a2: "offline" });
});

test("agent.presence ignores events without agentId or presence state", () => {
  const patch = reduceLiveEvent(baseState(), { type: "agent.presence", data: {} });
  assert.deepEqual(patch, {});
});

test("agent.status merges status, resolves intents, and clears finished run progress", () => {
  const state = {
    ...baseState(),
    agents: [{ id: "a1" }, { id: "a2" }],
    runProgress: { a1: { runId: "r1" } },
  };
  const patch = reduceLiveEvent(state, {
    type: "agent.status",
    data: { agentId: "a1", status: "idle" },
  });
  assert.deepEqual(patch.agentStatus, { a1: "idle" });
  assert.equal(patch.intents.a1, "IDLE");
  // a non-running status clears any in-flight run progress for that agent.
  assert.deepEqual(patch.runProgress, {});
});

test("heartbeat.run.progress records progress; terminal status removes it", () => {
  const progress = reduceLiveEvent(baseState(), {
    type: "heartbeat.run.progress",
    data: {
      agentId: "a1",
      runId: "r1",
      issueId: "i1",
      phase: "work",
      message: "thinking",
    },
  });
  assert.deepEqual(progress.runProgress.a1, {
    runId: "r1",
    issueId: "i1",
    phase: "work",
    message: "thinking",
    updatedAt: null,
  });

  const state = { ...baseState(), runProgress: progress.runProgress };
  const terminal = reduceLiveEvent(state, {
    type: "heartbeat.run.status",
    data: { agentId: "a1", status: "completed" },
  });
  assert.deepEqual(terminal.runProgress, {});
});

test("unrecognised event types produce no state change", () => {
  for (const type of [
    "issue.updated",
    "agent.created",
    "activity.logged",
    "heartbeat.run.mystery",
  ]) {
    assert.deepEqual(
      reduceLiveEvent(baseState(), { type, data: { agentId: "a1" } }),
      {}
    );
  }
});

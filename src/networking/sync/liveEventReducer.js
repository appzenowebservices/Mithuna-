// src/networking/sync/liveEventReducer.js
//
// Pure event -> state-patch reducer for the live-state store. Extracted from
// `paperclipStore.refetchByEvent` so the store's state-transition rules —
// presence, agent status, and run progress — can be unit-tested without React,
// the network, or a WebSocket. No side effects, no module state.

import { resolveIntents } from "../../simulation/intent/IntentResolver.js";

const TERMINAL_RUN_STATUSES = new Set([
  "completed",
  "failed",
  "cancelled",
  "skipped",
  "timeout",
]);

/**
 * Fold one live event into the current store state, returning only the keys
 * that change (or an empty object). The caller applies the patch and owns any
 * refetch side effects.
 *
 * @param {object} state current store state
 * @param {{type:string, data?:object, payload?:object}} event
 * @returns {object} partial state patch
 */
export function reduceLiveEvent(state, event) {
  const type = event?.type;
  const payload = event?.data ?? event?.payload ?? {};
  const patch = {};

  if (type === "agent.presence") {
    // Do not shadow the outer `state` with the payload field of the same name:
    // the presence map must merge across agents, not be replaced by the most
    // recent agent's report.
    const { agentId, state: presence } = payload;
    if (agentId && presence) {
      patch.presence = { ...state.presence, [agentId]: presence };
    }
  } else if (type === "agent.status") {
    const { agentId, status } = payload;
    if (agentId && status) {
      const agentStatus = { ...state.agentStatus, [agentId]: status };
      patch.agentStatus = agentStatus;
      patch.intents = resolveIntents(state.agents, {
        agentStatus,
        issueStatusByAgent: state.issueStatusByAgent,
      });
      if (status !== "running" && state.runProgress[agentId]) {
        patch.runProgress = { ...state.runProgress };
        delete patch.runProgress[agentId];
      }
    }
  } else if (
    type === "heartbeat.run.progress" ||
    type === "heartbeat.run.status"
  ) {
    const next = reduceRunEvent(state.runProgress, type, payload);
    if (next) patch.runProgress = next;
  }

  return patch;
}

function reduceRunEvent(runProgress, type, payload) {
  if (!payload?.agentId) return null;
  const next = { ...runProgress };

  if (type === "heartbeat.run.progress") {
    next[payload.agentId] = {
      runId: payload.runId,
      issueId: payload.issueId ?? null,
      phase: payload.phase ?? null,
      message: payload.message ?? null,
      updatedAt: payload.updatedAt ?? null,
    };
  } else if (type === "heartbeat.run.status") {
    if (payload.status === "running") {
      next[payload.agentId] = {
        runId: payload.runId,
        issueId: null,
        phase: null,
        message: null,
        updatedAt: payload.startedAt ?? null,
      };
    } else if (TERMINAL_RUN_STATUSES.has(payload.status)) {
      delete next[payload.agentId];
    }
  }

  return next;
}

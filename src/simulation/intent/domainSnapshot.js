// src/simulation/intent/domainSnapshot.js
//
// Pure, deterministic derivation of the domain snapshot the live-state store
// (`paperclipStore`) renders. Extracted from `paperclipStore.recomputeSnapshot`
// so the "truthful live state" logic can be unit-tested without React, the
// network, or a WebSocket.
//
// agents  + issues  ->  { agentStatus, issueStatusByAgent, intents }

import { resolveIntents, pickActiveIssueStatus } from "./IntentResolver.js";

/**
 * Rebuild the per-agent status map, the active-issue-status map, and the
 * character intents from the raw agent and issue lists. Pure: no side effects,
 * no module state.
 *
 * @param {Array<{id:string, status?:string}>} agents
 * @param {Array<{assigneeAgentId?:string, status?:string}>} issues
 * @returns {{agentStatus:Object, issueStatusByAgent:Object, intents:Object}}
 */
export function computeDomainSnapshot(agents = [], issues = []) {
  const agentStatus = {};
  for (const a of agents) {
    if (a?.id) agentStatus[a.id] = a.status ?? "idle";
  }

  const statusesByAgent = {};
  for (const issue of issues) {
    const assignee = issue.assigneeAgentId;
    if (!assignee || !issue.status) continue;
    (statusesByAgent[assignee] ??= []).push(issue.status);
  }

  const issueStatusByAgent = {};
  for (const id in statusesByAgent) {
    issueStatusByAgent[id] = pickActiveIssueStatus(statusesByAgent[id]);
  }

  const intents = resolveIntents(agents, { agentStatus, issueStatusByAgent });

  return { agentStatus, issueStatusByAgent, intents };
}

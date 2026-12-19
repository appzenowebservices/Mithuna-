// src/networking/agentChat.js
//
// Per-agent text chat routed through Paperclip (not the local Hermes socket).
// Each conversation is a small issue assigned to the agent; the board posts a
// comment on it and wakes the agent, and the agent's comments become the
// replies in the Comms panel.

import { paperclipClient } from "./api/paperclipClient";

const issueCache = new Map();

function cacheKey(companyId, agentId) {
  return `${companyId}:${agentId}`;
}

function chatTitle(agent) {
  return `Chat with ${agent.name}`;
}

/**
 * Find (or optionally create) the standing chat issue for an agent.
 * Returns null when the conversation has never started and create=false.
 */
export async function resolveChatIssue(companyId, agent, { create = false } = {}) {
  if (!companyId || !agent?.id) return null;
  const key = cacheKey(companyId, agent.id);
  const cached = issueCache.get(key);
  if (cached !== undefined && !(create && cached === null)) {
    return cached;
  }

  const issues = await paperclipClient.listIssues(companyId);
  const title = chatTitle(agent);
  const existing = (issues ?? []).find(
    (issue) =>
      issue.title === title &&
      issue.assigneeAgentId === agent.id &&
      issue.status !== "cancelled"
  );

  if (existing) {
    issueCache.set(key, existing);
    return existing;
  }

  if (!create) {
    issueCache.set(key, null);
    return null;
  }

  const created = await paperclipClient.createIssue(companyId, {
    title,
    description: "Direct conversation between the board and this agent, started from the Mithuna console.",
    assigneeAgentId: agent.id,
    status: "todo",
    priority: "low",
    billingCode: "agent_chat",
  });
  issueCache.set(key, created);
  return created;
}

/** Load the Paperclip comments that make up the conversation. */
export async function loadChatMessages(issueId, agentId) {
  if (!issueId) return [];
  const comments = await paperclipClient.listIssueComments(issueId, { order: "asc" });
  return (comments ?? [])
    .filter((comment) => {
      if (comment.authorAgentId) return comment.authorAgentId === agentId;
      return Boolean(comment.authorUserId);
    })
    .map((comment) => ({
      id: comment.id,
      role: comment.authorAgentId ? "agent" : "user",
      text: comment.body ?? "",
      createdAt: comment.createdAt,
    }));
}

/** Post a board message, then wake the agent so Paperclip dispatches it. */
export async function sendChatMessage({ companyId, agent, text }) {
  const issue = await resolveChatIssue(companyId, agent, { create: true });
  const comment = await paperclipClient.postIssueComment(issue.id, text, { suppressWake: true });

  // Don't block the UI on the wake round-trip; report its outcome when it lands.
  const wakePromise = paperclipClient
    .wakeAgent(agent.id, `Mithuna chat: ${agent.name}`, {
      issueId: issue.id,
      commentId: comment?.id ?? null,
      modelProfile: "cheap",
    })
    .then((wake) => ({ wake, wakeError: null }))
    .catch((wakeError) => {
      // Paperclip rejects wakes for paused agents with a JSON body; surface a
      // human message instead of the raw payload.
      let parsed = null;
      try {
        parsed = JSON.parse(wakeError?.message ?? "");
      } catch {
        parsed = null;
      }
      if (parsed?.details?.status === "paused" || parsed?.details?.agentStatus === "paused") {
        return {
          wake: {
            status: "skipped",
            message: `${agent.name} is paused in Paperclip — the message is saved.`,
          },
          wakeError: null,
        };
      }
      return { wake: null, wakeError };
    });

  return { issue, comment, wakePromise };
}

// src/ui/Panels/InboxPanel.jsx
//
// The Paperclip work inbox: every issue that has touched the signed-in board
// member, grouped the way the control panel's Inbox presents them.
// Approvals / agent questions live in BoardChannelPanel; this panel is the
// issue work list.

import { useEffect, useMemo, useState } from "react";
import { usePaperclipStore } from "../../networking/sync/paperclipStore";
import { paperclipClient } from "../../networking/api/paperclipClient";
import { IssueArtifacts, STATUS_BADGE } from "./IssuesPanel";

const WAITING = new Set(["blocked", "in_review"]);
const ACTIVE = new Set(["todo", "in_progress"]);
const POLL_MS = 30000;

function whenLabel(iso) {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString([], { month: "short", day: "numeric" });
}

function panelIssueUrl(company, issue) {
  const prefix =
    company?.issuePrefix ?? String(issue.identifier ?? "").split("-")[0] ?? "";
  return `http://127.0.0.1:3100/${prefix}/issues/${issue.identifier}`;
}

export function InboxPanel() {
  const connected = usePaperclipStore((s) => s.connected);
  const company = usePaperclipStore((s) => s.company);
  const agents = usePaperclipStore((s) => s.agents);
  const [issues, setIssues] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!connected || !company) return undefined;
    let alive = true;

    const load = async () => {
      try {
        const list = await paperclipClient.listInboxIssues(company.id);
        if (!alive) return;
        setIssues(Array.isArray(list) ? list : []);
        setError("");
      } catch (err) {
        if (alive) setError(err.message || "Could not load the inbox.");
      } finally {
        if (alive) setLoading(false);
      }
    };

    setLoading(true);
    void load();
    const timer = setInterval(load, POLL_MS);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, [connected, company?.id]);

  const agentName = useMemo(() => {
    const map = new Map(agents.map((agent) => [agent.id, agent.name]));
    return (id) => (id ? map.get(id) ?? null : null);
  }, [agents]);

  const groups = useMemo(() => {
    const sorted = [...issues].sort(
      (a, b) => new Date(b.updatedAt ?? 0) - new Date(a.updatedAt ?? 0)
    );
    return [
      {
        key: "waiting",
        label: "Waiting on you",
        items: sorted.filter((issue) => WAITING.has(issue.status)),
      },
      {
        key: "active",
        label: "In flight",
        items: sorted.filter((issue) => ACTIVE.has(issue.status)),
      },
      {
        key: "done",
        label: "Closed",
        items: sorted.filter(
          (issue) => !WAITING.has(issue.status) && !ACTIVE.has(issue.status)
        ),
      },
    ].filter((group) => group.items.length > 0);
  }, [issues]);

  return (
    <section className="panel inbox-panel">
      <div className="panel-title">
        <span>Paperclip // Inbox</span>
        <span className="title-dot">{issues.length}</span>
      </div>
      <div className="inbox-sub">
        {company?.name ?? "Paperclip"}
        <span>work items touching you</span>
      </div>

      {loading && issues.length === 0 && (
        <div className="panel-empty">opening your inbox…</div>
      )}
      {error && <div className="board-chat-error">{error}</div>}
      {!loading && !error && issues.length === 0 && (
        <div className="panel-empty">inbox clear</div>
      )}

      {groups.map((group) => (
        <div className="inbox-group" key={group.key}>
          <div className="inbox-group-head">
            <span>{group.label}</span>
            <span className="inbox-group-count">{group.items.length}</span>
          </div>

          {group.items.map((issue, index) => {
            const assignee = agentName(issue.assigneeAgentId);
            const badge = STATUS_BADGE[issue.status] || STATUS_BADGE.backlog;
            return (
              <div
                className="inbox-item"
                key={issue.id}
                style={{ borderLeftColor: badge }}
              >
                <div className="inbox-item-top">
                  <span className="inbox-item-key">{issue.identifier}</span>
                  <span
                    className="status-badge"
                    style={{ background: badge }}
                  >
                    {issue.status.replaceAll("_", " ")}
                  </span>
                </div>
                <a
                  className="inbox-item-title"
                  href={panelIssueUrl(company, issue)}
                  target="_blank"
                  rel="noreferrer"
                  title={issue.title}
                >
                  {issue.title}
                </a>
                <div className="inbox-item-meta">
                  <span>{assignee ? `Assigned to ${assignee}` : "Unassigned"}</span>
                  <span>{whenLabel(issue.updatedAt)}</span>
                </div>
                <IssueArtifacts issue={issue} index={index} />
              </div>
            );
          })}
        </div>
      ))}
    </section>
  );
}

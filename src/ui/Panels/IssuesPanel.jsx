// src/ui/Panels/IssuesPanel.jsx
//
// The boss board: create tasks, steer statuses, sign off reviews.
// Every action hits the real Paperclip API through paperclipStore.

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { usePaperclipStore } from "../../networking/sync/paperclipStore";
import { paperclipClient } from "../../networking/api/paperclipClient";
import { Markdown } from "../Markdown";
import {
  IconCheck,
  IconChevronDown,
  IconPaperclip,
  IconPlay,
  IconUndo,
  IconUnlock,
  IconX,
} from "../icons";
import { useUiActionStore, uiActionStore } from "./uiActionStore";
import { useConnectionStatus } from "../../networking/sync/useConnectionStatus";

export const STATUS_BADGE = {
  backlog: "#6d6079",
  todo: "#3f7fb5",
  in_progress: "#a97610",
  in_review: "#8b6bbf",
  blocked: "#c94f5b",
  done: "#2f8f63",
  cancelled: "#998da4",
};

const PRIORITIES = ["low", "medium", "high", "urgent"];

const artifactCache = new Map();

export function IssueArtifacts({ issue, index = 0 }) {
  const [data, setData] = useState(() => artifactCache.get(issue.id) ?? null);
  const [open, setOpen] = useState(false);
  const [doc, setDoc] = useState(null);

  useEffect(() => {
    if (artifactCache.has(issue.id)) {
      setData(artifactCache.get(issue.id));
      return undefined;
    }

    let alive = true;
    // Stagger the per-issue artifact reads so a long issue list doesn't fire
    // dozens of REST calls in the same tick.
    const timer = setTimeout(async () => {
      const [wp, docs, atts] = await Promise.allSettled([
        paperclipClient.listIssueWorkProducts(issue.id),
        paperclipClient.listIssueDocuments(issue.id),
        paperclipClient.listIssueAttachments(issue.id),
      ]);
      const payload = {
        wp: wp.status === "fulfilled" && Array.isArray(wp.value) ? wp.value : [],
        docs:
          docs.status === "fulfilled" && Array.isArray(docs.value)
            ? docs.value
            : [],
        atts:
          atts.status === "fulfilled" && Array.isArray(atts.value)
            ? atts.value
            : [],
      };
      artifactCache.set(issue.id, payload);
      if (alive) setData(payload);
    }, Math.min(index, 12) * 90);

    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [issue.id, index]);

  if (!data) return null;
  const total = data.wp.length + data.docs.length + data.atts.length;

  const openDoc = async (meta) => {
    if (doc?.key === meta.key) {
      setDoc(null);
      return;
    }
    try {
      const full = await paperclipClient.getIssueDocument(issue.id, meta.key);
      setDoc({
        key: meta.key,
        kind: "DOCUMENT",
        title: full?.title ?? meta.title,
        body: String(full?.body ?? ""),
      });
    } catch {
      setDoc({
        key: meta.key,
        kind: "DOCUMENT",
        title: meta.title,
        body: "Could not load this document.",
      });
    }
  };

  const openWorkProduct = (entry) => {
    setDoc({
      key: entry.type ?? "work-product",
      kind: "WORK PRODUCT",
      title: entry.title || "Work product",
      body:
        entry.summary ||
        (entry.metadata
          ? "```json\n" + JSON.stringify(entry.metadata, null, 2) + "\n```"
          : "No details attached."),
    });
  };

  return (
    <>
    <div className="issue-artifacts-block">
      <button
        type="button"
        className={`issue-artifacts-toggle${total === 0 ? " empty" : ""}${open ? " open" : ""}`}
        onClick={() => total > 0 && setOpen((v) => !v)}
        disabled={total === 0}
        title={`${total} artifact${total === 1 ? "" : "s"}`}
        aria-label={`${total} artifact${total === 1 ? "" : "s"}`}
      >
        <IconPaperclip />
        {total}
        {total > 0 && <IconChevronDown className="artifact-caret" />}
      </button>

      {open && (
        <div className="issue-artifacts">
          {data.docs.map((entry) => (
            <div className="artifact-item" key={`doc-${entry.key}`}>
              <button
                type="button"
                className="artifact-doc"
                onClick={() => void openDoc(entry)}
              >
                <span className="artifact-kind">DOC</span>
                <span className="artifact-name">{entry.title || entry.key}</span>
                <span className="artifact-meta">{entry.key}</span>
              </button>
            </div>
          ))}

          {data.wp.map((entry) => (
            <div className="artifact-item" key={`wp-${entry.id}`}>
              <button
                type="button"
                className="artifact-doc"
                onClick={() => openWorkProduct(entry)}
              >
                <span className="artifact-kind">
                  {String(entry.type ?? "work").toUpperCase()}
                </span>
                <span className="artifact-name">{entry.title || "Work product"}</span>
                <span className="artifact-meta">
                  {entry.status}
                  {entry.reviewState ? ` · ${entry.reviewState}` : ""}
                </span>
              </button>
              {entry.url ? (
                <a className="artifact-link" href={entry.url} target="_blank" rel="noreferrer">
                  open
                </a>
              ) : null}
            </div>
          ))}

          {data.atts.map((entry) => (
            <div className="artifact-item" key={`att-${entry.id}`}>
              <span className="artifact-kind">FILE</span>
              <span className="artifact-name">
                {entry.filename ?? entry.title ?? entry.name ?? "Attachment"}
              </span>
              {entry.url ? (
                <a className="artifact-link" href={entry.url} target="_blank" rel="noreferrer">
                  open
                </a>
              ) : null}
            </div>
          ))}
        </div>
      )}
    </div>

    {doc &&
      createPortal(
        <div
          className="artifact-modal-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setDoc(null);
          }}
        >
          <div className="artifact-modal" role="dialog" aria-modal="true">
            <div className="artifact-modal-head">
              <div>
                <span className="artifact-modal-kicker">
                  {doc.kind || "DOCUMENT"} · {doc.key}
                </span>
                <h3>{doc.title}</h3>
              </div>
              <div className="artifact-modal-actions">
                {issue.identifier ? (
                  <a
                    href={`http://127.0.0.1:3100/${issue.identifier.split("-")[0]}/issues/${issue.identifier}#document-${encodeURIComponent(doc.key)}`}
                    target="_blank"
                    rel="noreferrer"
                  >
                    OPEN IN PAPERCLIP
                  </a>
                ) : null}
                <button type="button" onClick={() => setDoc(null)}>
                  ✕
                </button>
              </div>
            </div>
            <div className="artifact-modal-body">
              <Markdown source={doc.body} />
            </div>
          </div>
        </div>,
        document.body
      )}
    </>
  );
}

function IssueRow({ issue, index }) {
  const agents = usePaperclipStore((s) => s.agents);
  const updateIssueStatus = usePaperclipStore((s) => s.updateIssueStatus);
  const deleteIssue = usePaperclipStore((s) => s.deleteIssue);
  const assignee = issue.assigneeAgentId
    ? agents.find((a) => a.id === issue.assigneeAgentId)?.name
    : null;
  const badge = STATUS_BADGE[issue.status] || STATUS_BADGE.backlog;
  const [busy, setBusy] = useState(false);

  const move = async (status) => {
    setBusy(true);
    try {
      await updateIssueStatus(issue.id, status);
    } finally {
      setBusy(false);
    }
  };

  const terminal = issue.status === "done" || issue.status === "cancelled";

  return (
    <div className="issue-row" style={{ borderLeftColor: badge }}>
      <div className="issue-head">
        <span className="issue-title" title={issue.description || issue.title}>
          {issue.title}
        </span>
        <span className="status-badge" style={{ background: badge }}>
          {issue.status}
        </span>
      </div>

      <div className="issue-meta">
        <span className="issue-assignee">
          {assignee ? `Assigned to ${assignee}` : "Unassigned"}
        </span>
        <span className="issue-actions">
          {!terminal && issue.status !== "in_review" && (
            <button
              type="button"
              className="issue-action start"
              disabled={busy}
              title="Start issue"
              aria-label="Start issue"
              onClick={() => void move("in_progress")}
            >
              <IconPlay />
            </button>
          )}
          {issue.status === "in_review" && (
            <>
              <button
                type="button"
                className="issue-action ship"
                disabled={busy}
                title="Approve and mark done"
                aria-label="Approve and mark done"
                onClick={() => void move("done")}
              >
                <IconCheck />
              </button>
              <button
                type="button"
                className="issue-action revise"
                disabled={busy}
                title="Request changes"
                aria-label="Request changes"
                onClick={() => void move("in_progress")}
              >
                <IconUndo />
              </button>
            </>
          )}
          {issue.status === "blocked" && (
            <button
              type="button"
              className="issue-action unblock"
              disabled={busy}
              title="Unblock"
              aria-label="Unblock"
              onClick={() => void move("todo")}
            >
              <IconUnlock />
            </button>
          )}
          {!terminal && (
            <button
              type="button"
              className="issue-action cancel"
              disabled={busy}
              title="Cancel issue"
              aria-label="Cancel issue"
              onClick={() => void move("cancelled")}
            >
              <IconX />
            </button>
          )}
        </span>
      </div>

      <IssueArtifacts issue={issue} index={index} />
    </div>
  );
}

function NewTaskForm({ initialAssignee, onDone }) {
  const agents = usePaperclipStore((s) => s.agents);
  const createIssue = usePaperclipStore((s) => s.createIssue);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [assigneeAgentId, setAssigneeAgentId] = useState(initialAssignee?.id ?? "");
  const [priority, setPriority] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    if (!title.trim() || busy) return;
    setBusy(true);
    try {
      await createIssue(
        title.trim(),
        description.trim(),
        assigneeAgentId || null,
        priority || null
      );
      onDone();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="new-task-form">
      <input
        className="nt-title"
        placeholder="what needs to happen?"
        value={title}
        autoFocus
        onChange={(e) => setTitle(e.target.value)}
        onKeyDown={(e) => e.key === "Enter" && void submit()}
      />
      <textarea
        className="nt-desc"
        placeholder="context / acceptance criteria (optional)"
        rows={2}
        value={description}
        onChange={(e) => setDescription(e.target.value)}
      />
      <div className="nt-row">
        <select
          className="nt-select"
          value={assigneeAgentId}
          onChange={(e) => setAssigneeAgentId(e.target.value)}
        >
          <option value="">auto-assign (team lead)</option>
          {agents.map((a) => (
            <option key={a.id} value={a.id}>
              {a.name} · {a.role}
            </option>
          ))}
        </select>
        <select
          className="nt-select nt-priority"
          value={priority}
          onChange={(e) => setPriority(e.target.value)}
        >
          <option value="">priority…</option>
          {PRIORITIES.map((p) => (
            <option key={p} value={p}>
              {p}
            </option>
          ))}
        </select>
      </div>
      <div className="nt-row">
        <button type="button" className="chat-send" onClick={() => void submit()} disabled={busy || !title.trim()}>
          ASSIGN
        </button>
        <button type="button" className="bc-btn" onClick={onDone}>
          CANCEL
        </button>
      </div>
    </div>
  );
}

export function IssuesPanel() {
  const connected = usePaperclipStore((s) => s.connected);
  const issues = usePaperclipStore((s) => s.issues);
  const assignRequest = useUiActionStore((s) => s.assignToAgent);
  const { status } = useConnectionStatus();
  const [creating, setCreating] = useState(false);
  const [initialAssignee, setInitialAssignee] = useState(null);

  useEffect(() => {
    if (assignRequest) {
      setInitialAssignee(uiActionStore.consumeAssignTask());
      setCreating(true);
    }
  }, [assignRequest]);

  return (
    <section className="panel">
      <div className="panel-title">
        <span>Issues // Board</span>
        <span className="title-dot">
          {creating ? (
            "NEW"
          ) : (
            <button type="button" className="bc-btn bc-send" onClick={() => setCreating(true)}>
              + TASK
            </button>
          )}
        </span>
      </div>

      {creating && (
        <NewTaskForm
          initialAssignee={initialAssignee}
          onDone={() => {
            setCreating(false);
            setInitialAssignee(null);
          }}
        />
      )}

      <div className="issue-list">
        {!connected && <div className="panel-empty">paperclip offline</div>}
        {connected && status === "stale" && (
          <div className="panel-empty">data may be stale — reconnecting…</div>
        )}
        {connected && issues.length === 0 && !creating && (
          <div className="panel-empty">no issues</div>
        )}
        {issues.map((issue, index) => (
          <IssueRow key={issue.id} issue={issue} index={index} />
        ))}
      </div>
    </section>
  );
}



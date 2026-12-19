// src/ui/Panels/BoardChatPanel.jsx
//
// The Paperclip board / conference-room chat, embedded in the console's CHAT
// tab. It reads the company's "Board Operations" decision-log issue — the same
// thread the control panel's Conference Room shows — so every agent's messages
// appear in one place. The console posts into the same thread.

import { useEffect, useMemo, useRef, useState } from "react";
import { usePaperclipStore } from "../../networking/sync/paperclipStore";
import { paperclipClient } from "../../networking/api/paperclipClient";
import { agentAvatarUrl } from "../../entities/NPC/agentAvatar";

const POLL_MS = 4000;

function timeLabel(iso) {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

export function BoardChatPanel() {
  const connected = usePaperclipStore((s) => s.connected);
  const company = usePaperclipStore((s) => s.company);
  const agents = usePaperclipStore((s) => s.agents);
  const teams = usePaperclipStore((s) => s.teams);

  const [issueId, setIssueId] = useState(null);
  const [comments, setComments] = useState([]);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [loaded, setLoaded] = useState(false);

  const listRef = useRef(null);
  const issueRef = useRef(null);

  useEffect(() => {
    issueRef.current = issueId;
  }, [issueId]);

  const agentById = useMemo(
    () => new Map(agents.map((agent) => [agent.id, agent])),
    [agents]
  );
  const teamById = useMemo(
    () => new Map(teams.map((team) => [team.id, team])),
    [teams]
  );

  const sorted = useMemo(
    () =>
      [...comments].sort(
        (a, b) => new Date(a.createdAt ?? 0) - new Date(b.createdAt ?? 0)
      ),
    [comments]
  );

  // Resolve the board decision-log thread for this company.
  useEffect(() => {
    if (!connected || !company) return undefined;
    let cancelled = false;
    setLoaded(false);
    setError("");

    (async () => {
      try {
        const issues = await paperclipClient.listIssues(company.id);
        const openIssues = (issues ?? []).filter(
          (issue) => issue.status !== "done" && issue.status !== "cancelled"
        );
        const board =
          openIssues.find((issue) => /^Board Operations/i.test(issue.title)) ??
          openIssues.find((issue) => /board/i.test(issue.title)) ??
          null;
        if (cancelled) return;
        setIssueId(board?.id ?? null);
        if (!board) setComments([]);
      } catch (err) {
        if (!cancelled) setError(err.message);
      } finally {
        if (!cancelled) setLoaded(true);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [connected, company?.id]);

  // Poll the thread (same cadence as the control panel).
  useEffect(() => {
    if (!issueId) return undefined;
    let cancelled = false;

    const load = async () => {
      try {
        const list = await paperclipClient.listIssueComments(issueId);
        if (!cancelled && Array.isArray(list)) {
          setComments(list);
          setError("");
        }
      } catch {
        /* keep the last good thread */
      }
    };

    void load();
    const timer = setInterval(load, POLL_MS);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [issueId]);

  useEffect(() => {
    if (listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight;
    }
  }, [sorted.length, sending]);

  const send = async () => {
    const text = draft.trim();
    if (!text || sending || !company) return;
    if (!issueRef.current) {
      setError("The board decision-log thread isn’t available yet.");
      return;
    }

    setSending(true);
    setError("");
    setNotice("");
    setDraft("");

    const localId = `local-${Date.now()}`;
    setComments((prev) => [
      ...prev,
      {
        id: localId,
        body: text,
        createdAt: new Date().toISOString(),
        local: true,
      },
    ]);

    try {
      await paperclipClient.postIssueComment(issueRef.current, text);
      setNotice("Posted to the board decision log.");
      const list = await paperclipClient.listIssueComments(issueRef.current);
      if (Array.isArray(list)) setComments(list);
    } catch (err) {
      setError(err.message || "Could not post to the board decision log.");
    } finally {
      setSending(false);
      setComments((prev) => prev.filter((c) => c.id !== localId));
    }
  };

  return (
    <section className="panel chat-panel board-chat-panel">
      <div className="panel-title">
        <span>Conference Room // Board</span>
        <span className="board-chat-count">{agents.length} AGENTS</span>
      </div>
      <div className="board-chat-sub">
        {company?.name ?? "Paperclip"}
        <span>decision log · one thread</span>
      </div>

      <div className="chat-log board-chat-log" ref={listRef}>
        {!loaded && <div className="chat-empty">opening the conference room…</div>}
        {loaded && sorted.length === 0 && (
          <div className="chat-empty">
            The room is quiet. Say hello to the board.
          </div>
        )}

        {sorted.map((comment) => {
          const isLocal = comment.local;
          const authorAgent = comment.authorAgentId
            ? agentById.get(comment.authorAgentId)
            : null;
          const team = authorAgent ? teamById.get(authorAgent.teamId) : null;
          const isConcierge = comment.authorUserId === "board-concierge";
          const isUser =
            isLocal ||
            (!comment.authorAgentId && !isConcierge && comment.authorUserId);

          if (isUser) {
            return (
              <div
                key={comment.id}
                className="chat-line chat-user board-chat-line"
              >
                <span className="chat-role">
                  YOU
                  <em className="board-chat-time">
                    {timeLabel(comment.createdAt)}
                  </em>
                </span>
                <span className="chat-text">{comment.body}</span>
              </div>
            );
          }

          const name =
            authorAgent?.name ?? (isConcierge ? "Board Concierge" : "Agent");
          const color = team?.color ?? "#c9b8ff";
          const avatar = authorAgent ? agentAvatarUrl(authorAgent) : null;

          return (
            <div
              key={comment.id}
              className="chat-line chat-agent board-chat-line"
              style={{ borderLeftColor: color }}
            >
              <span className="chat-role">
                {avatar ? (
                  <img className="board-chat-avatar" src={avatar} alt="" />
                ) : null}
                {name}
                {team ? <em className="board-chat-team"> · {team.name}</em> : null}
                <em className="board-chat-time">
                  {timeLabel(comment.createdAt)}
                </em>
              </span>
              <span className="chat-text">{comment.body}</span>
            </div>
          );
        })}

        {sending && (
          <div className="board-chat-status">
            <span className="board-chat-dot" />
            posting to the board…
          </div>
        )}

        {error && <div className="board-chat-error">{error}</div>}
        {notice && <div className="board-chat-status">{notice}</div>}
      </div>

      <div className="chat-input ui-interactive">
        <input
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") void send();
          }}
          placeholder={sending ? "posting…" : "message the board…"}
          disabled={sending || !company}
        />
        <button
          type="button"
          className="chat-send"
          onClick={() => void send()}
          disabled={sending || !company}
        >
          {sending ? "…" : "SEND"}
        </button>
      </div>
    </section>
  );
}

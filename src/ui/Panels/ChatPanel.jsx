// src/ui/Panels/ChatPanel.jsx
//
// Right-side Comms panel. Text chat is routed through Paperclip: each agent
// conversation is a standing issue assigned to that agent, the board message
// is posted as a comment, the agent is woken, and its comments become replies
// here. LIVE call turns still use the shared chat store.

import { useEffect, useRef, useState } from "react";
import { chatStore, useChatStore } from "./chatStore";
import { useLiveStore } from "../../services/live/liveStore";
import { usePaperclipStore } from "../../networking/sync/paperclipStore";
import {
  loadChatMessages,
  resolveChatIssue,
  sendChatMessage,
} from "../../networking/agentChat";
import { IconUndo, IconX } from "../icons";
import { BoardChatPanel } from "./BoardChatPanel";
import {
  estimateSpeechMs,
  triggerCharacterTalk,
} from "../../shared/characterTalk";

export function ChatPanel() {
  const { activeAgentId, activeAgentName, conversations } = useChatStore((s) => s);
  const company = usePaperclipStore((s) => s.company);
  const agents = usePaperclipStore((s) => s.agents);
  const inLive = useLiveStore((s) => s.active && s.agentId === activeAgentId);

  const [messages, setMessages] = useState([]);
  const [draft, setDraft] = useState("");
  const [pending, setPending] = useState(null);
  const [sending, setSending] = useState(false);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [refreshTick, setRefreshTick] = useState(0);
  const listRef = useRef(null);
  const replyTracker = useRef({ agentId: null, latestKey: null });

  const activeAgent = activeAgentId
    ? agents.find((agent) => agent.id === activeAgentId) ?? null
    : null;

  useEffect(() => {
    if (!activeAgentId || !company || !activeAgent) {
      setMessages([]);
      return undefined;
    }

    let alive = true;
    const load = async () => {
      try {
        const issue = await resolveChatIssue(company.id, activeAgent);
        if (!alive) return;
        if (!issue) {
          setMessages([]);
          setLoading(false);
          return;
        }
        const list = await loadChatMessages(issue.id, activeAgent.id);
        if (!alive) return;
        setMessages(list);
        setError("");

        // When a new Paperclip reply lands, make the agent's mouth talk it out.
        const latestAgent = [...list].reverse().find((m) => m.role === "agent");
        const latestKey = latestAgent
          ? `${latestAgent.id ?? latestAgent.createdAt ?? ""}:${latestAgent.text ?? ""}`
          : null;
        const tracker = replyTracker.current;
        if (tracker.agentId !== activeAgent.id) {
          tracker.agentId = activeAgent.id;
          tracker.latestKey = latestKey;
        } else if (latestKey && latestKey !== tracker.latestKey) {
          tracker.latestKey = latestKey;
          triggerCharacterTalk(
            activeAgent.id,
            estimateSpeechMs(latestAgent.text)
          );
        }
      } catch (err) {
        if (alive) setError(err.message || "Could not load the conversation.");
      } finally {
        if (alive) setLoading(false);
      }
    };

    setLoading(true);
    void load();
    const timer = setInterval(load, 4000);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, [activeAgentId, company?.id, activeAgent, refreshTick]);

  useEffect(() => {
    if (listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight;
    }
  }, [messages.length, pending, inLive]);

  if (!activeAgentId) return <BoardChatPanel />;

  const liveThread = conversations[activeAgentId] ?? [];
  const textThread = pending
    ? [...messages, { id: "pending", role: "user", text: pending }]
    : messages;
  const thread = inLive ? liveThread : textThread;

  const send = async () => {
    const text = draft.trim();
    if (!text || sending || !company || !activeAgent) return;

    setPending(text);
    setDraft("");
    setSending(true);
    setStatus("");
    setError("");
    triggerCharacterTalk(
      "player",
      estimateSpeechMs(text, { base: 650, perChar: 38, min: 1000, max: 4200 })
    );

    try {
      const result = await sendChatMessage({
        companyId: company.id,
        agent: activeAgent,
        text,
      });

      const list = await loadChatMessages(result.issue.id, activeAgent.id);
      setMessages(list);
      setStatus(
        `Sent to ${activeAgent.name} via Paperclip — waiting for a reply…`
      );

      result.wakePromise
        .then(({ wake, wakeError }) => {
          if (wakeError) {
            setStatus(
              `Saved to Paperclip, but the wake request failed: ${wakeError.message}`
            );
          } else if (wake?.status === "skipped") {
            setStatus(
              wake.message ||
                `${activeAgent.name} is paused in Paperclip — the message is saved.`
            );
          }
        })
        .catch(() => {});
    } catch (err) {
      setError(err.message || "Could not send the message through Paperclip.");
    } finally {
      setPending(null);
      setSending(false);
    }
  };

  return (
    <section className="panel chat-panel">
      <div className="panel-title">
        <span>Comms // {activeAgentName}</span>
        <span className="chat-actions">
          <button
            type="button"
            className="chat-action"
            title="Refresh conversation"
            onClick={() => setRefreshTick((v) => v + 1)}
          >
            <IconUndo size={12} />
          </button>
          <button
            type="button"
            className="chat-action"
            title="Close"
            onClick={() => chatStore.closeChat()}
          >
            <IconX size={12} />
          </button>
        </span>
      </div>

      <div className="chat-log" ref={listRef}>
        {loading && thread.length === 0 && (
          <div className="chat-empty">opening the Paperclip conversation…</div>
        )}
        {!loading && thread.length === 0 && (
          <div className="chat-empty">
            start a conversation with {activeAgentName} — messages are delivered
            through Paperclip
          </div>
        )}

        {thread.map((message, index) => (
          <div
            key={message.id ?? `${message.role}-${index}`}
            className={`chat-line chat-${message.role} ${message.kind === "live" ? "chat-live" : ""} ${message.streaming ? "chat-streaming" : ""}`}
          >
            <span className="chat-role">
              {message.role === "user" ? "YOU" : activeAgentName}
              {message.kind === "live" && <em className="chat-live-tag">LIVE</em>}
            </span>
            <span className="chat-text">
              {message.text}
              {message.streaming && <span className="chat-caret" />}
            </span>
          </div>
        ))}

        {status && !inLive && <div className="chat-status">{status}</div>}
        {error && <div className="chat-status chat-status-error">{error}</div>}
      </div>

      {inLive ? (
        <div className="chat-input chat-input-live">
          <span>
            ● LIVE LINK — {activeAgentName} is on the line. The full-screen
            dialer is controlling the call.
          </span>
        </div>
      ) : (
        <div className="chat-input ui-interactive">
          <input
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") void send();
            }}
            placeholder={
              sending
                ? `${activeAgentName} is thinking…`
                : `message ${activeAgentName} via Paperclip…`
            }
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
      )}
    </section>
  );
}

import { useState } from "react";
import { usePaperclipStore } from "../../networking/sync/paperclipStore";
import { paperclipClient } from "../../networking/api/paperclipClient";
import { ConnectionBadge } from "../ConnectionBadge";

const STATUS_DOT = {
  idle: "#2f8f63",
  paused: "#a97610",
  error: "#c94f5b",
  terminated: "#6d6079",
  pending_approval: "#3f7fb5",
};

function readableText(hex) {
  if (typeof hex !== "string" || !/^#[0-9a-f]{6}$/i.test(hex)) return "#fff8f2";
  const n = parseInt(hex.slice(1), 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return lum > 0.62 ? "#352a40" : "#fff8f2";
}

function MemoryDrawer({ state }) {
  if (!state) return null;

  if (state.loading) {
    return (
      <div className="agent-memory">
        <div className="agent-memory-head">
          <span className="agent-memory-title">
            <span className="agent-memory-dot" />
            buddhi // hindsight
          </span>
          <span className="agent-memory-state">recalling</span>
        </div>
        <div className="agent-memory-empty">
          <div className="agent-memory-empty-title">Recalling memories…</div>
          <div className="agent-memory-empty-copy">Checking this agent’s Hindsight bank.</div>
        </div>
      </div>
    );
  }

  if (state.error) {
    return (
      <div className="agent-memory is-error">
        <div className="agent-memory-head">
          <span className="agent-memory-title">
            <span className="agent-memory-dot" />
            buddhi // hindsight
          </span>
          <span className="agent-memory-state">offline</span>
        </div>
        <div className="agent-memory-empty" title={state.error}>
          <div className="agent-memory-empty-title">Hindsight isn’t reachable</div>
          <div className="agent-memory-empty-copy">
            The memory service didn’t answer. The agent can still work; retry when it’s back.
          </div>
        </div>
      </div>
    );
  }

  const { stats, memories } = state.data ?? {};
  const items = memories?.items ?? [];
  const bank = state.data?.bank ?? "";
  const shortBank =
    bank.length > 34 ? `${bank.slice(0, 20)}…${bank.slice(-8)}` : bank;

  return (
    <div className="agent-memory">
      <div className="agent-memory-head">
        <span className="agent-memory-title">
          <span className="agent-memory-dot" />
          buddhi // hindsight
        </span>
        <span className="agent-memory-state">linked</span>
      </div>

      {bank ? (
        <div className="agent-memory-bank" title={bank}>
          <span>bank</span> {shortBank}
        </div>
      ) : null}

      <div className="agent-memory-stats">
        <div className="agent-memory-stat">
          <span>nodes</span>
          <b>{stats?.total_nodes ?? 0}</b>
        </div>
        <div className="agent-memory-stat">
          <span>obs</span>
          <b>{stats?.total_observations ?? 0}</b>
        </div>
        <div className="agent-memory-stat">
          <span>pending</span>
          <b>{stats?.pending_operations ?? 0}</b>
        </div>
      </div>

      {items.slice(0, 5).map((item) => (
        <div className="agent-memory-item" key={item.id ?? item.text}>
          <span className="agent-memory-type">{item.type ?? "memory"}</span>
          <span>{item.text}</span>
        </div>
      ))}

      {items.length === 0 ? (
        <div className="agent-memory-empty">
          <div className="agent-memory-empty-title">No retained memories yet</div>
          <div className="agent-memory-empty-copy">
            This agent hasn’t written to its Hindsight bank.
          </div>
        </div>
      ) : null}
    </div>
  );
}

function AgentRow({ agent, expanded, memory, onToggle }) {
  const color =
    typeof agent.adapterConfig?.color === "string"
      ? agent.adapterConfig.color
      : "#c9b8ff";
  const dot = STATUS_DOT[agent.status] || STATUS_DOT.idle;
  const face =
    agent.adapterConfig?.avatarUrl ??
    agent.adapterConfig?.metadata?.avatarUrl ??
    agent.metadata?.avatarUrl ??
    "/avatar/hari/face.png";
  const [faceFailed, setFaceFailed] = useState(false);
  const initial = agent.name.charAt(0).toUpperCase();

  return (
    <>
      <div
        className={`agent-row${expanded ? " expanded" : ""}`}
        onClick={onToggle}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            onToggle();
          }
        }}
      >
        <span
          className="agent-avatar"
          style={{ "--agent-color": color }}
          title={agent.name}
        >
          {faceFailed ? (
            <span className="agent-avatar-initial" style={{ color: readableText(color) }}>
              {initial}
            </span>
          ) : (
            <img
              className="agent-avatar-img"
              src={face}
              alt=""
              onError={() => setFaceFailed(true)}
            />
          )}
        </span>
        <div className="agent-meta">
          <span className="agent-name">{agent.name}</span>
          <span className="agent-role">
            {agent.role} · {agent.title}
          </span>
        </div>
        <span className="agent-status" style={{ color: dot }} title={agent.status}>
          ●
        </span>
      </div>
      {expanded && <MemoryDrawer state={memory} />}
    </>
  );
}

export function AgentsPanel() {
  const connected = usePaperclipStore((s) => s.connected);
  const company = usePaperclipStore((s) => s.company);
  const agents = usePaperclipStore((s) => s.agents);
  const project = usePaperclipStore((s) => s.project);
  const issues = usePaperclipStore((s) => s.issues);
  const [openAgentId, setOpenAgentId] = useState(null);
  const [memoryByAgent, setMemoryByAgent] = useState({});

  const toggleAgent = async (agentId) => {
    if (openAgentId === agentId) {
      setOpenAgentId(null);
      return;
    }
    setOpenAgentId(agentId);
    if (memoryByAgent[agentId]?.data || memoryByAgent[agentId]?.loading) return;
    setMemoryByAgent((prev) => ({ ...prev, [agentId]: { loading: true } }));
    try {
      const data = await paperclipClient.getAgentMemory(agentId);
      setMemoryByAgent((prev) => ({ ...prev, [agentId]: { data } }));
    } catch (err) {
      setMemoryByAgent((prev) => ({ ...prev, [agentId]: { error: err.message } }));
    }
  };

  return (
    <section className="panel">
      <div className="panel-title">
        <span>Paperclip // Agents</span>
        <ConnectionBadge />
      </div>

      <div className="vital">
        <span>COMPANY</span>
        <b className={connected ? "ok" : ""}>{company ? company.name : "—"}</b>
      </div>
      <div className="vital">
        <span>PROJECT</span>
        <b>{project ? project.name : "—"}</b>
      </div>
      <div className="vital">
        <span>AGENTS</span>
        <b>{agents.length}</b>
      </div>
      <div className="vital">
        <span>ISSUES</span>
        <b>{issues.length}</b>
      </div>

      <div className="agent-list">
        {agents.length === 0 && (
          <div className="panel-empty">no agents linked</div>
        )}
        {agents.map((agent) => (
          <AgentRow
            key={agent.id}
            agent={agent}
            expanded={openAgentId === agent.id}
            memory={memoryByAgent[agent.id]}
            onToggle={() => toggleAgent(agent.id)}
          />
        ))}
      </div>
    </section>
  );
}

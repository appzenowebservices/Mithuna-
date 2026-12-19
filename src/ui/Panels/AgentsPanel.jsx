import { useEffect, useMemo, useState } from "react";
import { usePaperclipStore } from "../../networking/sync/paperclipStore";
import { paperclipClient } from "../../networking/api/paperclipClient";
import { ConnectionBadge } from "../ConnectionBadge";
import { agentAvatarUrl } from "../../entities/NPC/agentAvatar";
import { IconBrain, IconChat } from "../icons";
import { chatStore } from "./chatStore";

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
          <div className="agent-memory-empty-title">Recalling memories...</div>
          <div className="agent-memory-empty-copy">Checking this agent's Hindsight bank.</div>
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
          <div className="agent-memory-empty-title">Hindsight isn't reachable</div>
          <div className="agent-memory-empty-copy">
            The memory service didn't answer. The agent can still work; retry when it's back.
          </div>
        </div>
      </div>
    );
  }

  const { stats, memories } = state.data ?? {};
  const items = memories?.items ?? [];
  const bank = state.data?.bank ?? "";
  const shortBank =
    bank.length > 34 ? `${bank.slice(0, 20)}...${bank.slice(-8)}` : bank;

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
            This agent hasn't written to its Hindsight bank.
          </div>
        </div>
      ) : null}
    </div>
  );
}

function AgentRow({ agent, expanded, memory, onToggleMemory, onOpenChat }) {
  const color =
    typeof agent.adapterConfig?.color === "string"
      ? agent.adapterConfig.color
      : "#c9b8ff";
  const dot = STATUS_DOT[agent.status] || STATUS_DOT.idle;
  const face = agentAvatarUrl(agent) ?? "/avatar/hari/face.png";
  const [faceFailed, setFaceFailed] = useState(false);
  const initial = agent.name.charAt(0).toUpperCase();

  return (
    <>
      <div
        className={`agent-row${expanded ? " expanded" : ""}`}
        onClick={onOpenChat}
        role="button"
        tabIndex={0}
        title={`Chat with ${agent.name}`}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            onOpenChat();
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
        <button
          type="button"
          className="agent-chat-trigger"
          title={`Chat with ${agent.name}`}
          aria-label={`Chat with ${agent.name}`}
          onClick={(event) => {
            event.stopPropagation();
            onOpenChat();
          }}
        >
          <IconChat size={13} />
        </button>
        <button
          type="button"
          className={`agent-memory-trigger${expanded ? " on" : ""}`}
          title="Buddhi // hindsight memory"
          aria-label={`Show ${agent.name} memory`}
          onClick={(event) => {
            event.stopPropagation();
            onToggleMemory();
          }}
        >
          <IconBrain size={13} />
        </button>
        <span className="agent-status" style={{ background: dot }} title={agent.status} />
      </div>
      {expanded && <MemoryDrawer state={memory} />}
    </>
  );
}

export function AgentsPanel() {
  const connected = usePaperclipStore((s) => s.connected);
  const company = usePaperclipStore((s) => s.company);
  const agents = usePaperclipStore((s) => s.agents);
  const teams = usePaperclipStore((s) => s.teams);
  const project = usePaperclipStore((s) => s.project);
  const issues = usePaperclipStore((s) => s.issues);
  const fetchTeams = usePaperclipStore((s) => s.fetchTeams);
  const [openAgentId, setOpenAgentId] = useState(null);
  const [memoryByAgent, setMemoryByAgent] = useState({});

  // A company switch can race the REST sync; retry the team list once so the
  // directory never falls back to "Unassigned" for a company that has teams.
  useEffect(() => {
    if (!connected || agents.length === 0 || teams.length > 0) return undefined;
    const timer = setTimeout(() => {
      void fetchTeams();
    }, 1200);
    return () => clearTimeout(timer);
  }, [connected, agents.length, teams.length, fetchTeams]);

  // Group agents by Paperclip team. Empty teams are kept so the panel mirrors
  // the company structure instead of silently hiding them.
  const groups = useMemo(() => {
    const byTeamId = new Map(teams.map((team) => [team.id, team]));
    const buckets = new Map();

    for (const agent of agents) {
      const key = agent.teamId ?? "unassigned";
      if (!buckets.has(key)) {
        buckets.set(key, {
          key,
          team: byTeamId.get(key) ?? null,
          agents: [],
        });
      }
      buckets.get(key).agents.push(agent);
    }

    const ordered = teams.map(
      (team) =>
        buckets.get(team.id) ?? { key: team.id, team, agents: [] }
    );
    for (const bucket of buckets.values()) {
      if (!bucket.team) ordered.push(bucket);
    }
    return ordered;
  }, [agents, teams]);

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
        <span>Paperclip // Floor Directory</span>
        <ConnectionBadge />
      </div>

      <div className="vital">
        <span>COMPANY</span>
        <b className={connected ? "ok" : ""}>{company ? company.name : "-"}</b>
      </div>
      <div className="vital">
        <span>PROJECT</span>
        <b>{project ? project.name : "-"}</b>
      </div>
      <div className="vital">
        <span>SUITES</span>
        <b>{teams.length}</b>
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
        {groups.map(({ key, team, agents: teamAgents }) => (
          <div className="agent-team-group" key={key}>
            <div className="agent-team-head">
              <span
                className="agent-team-swatch"
                style={{ background: team?.color ?? "#c9b8ff" }}
              />
              <span className="agent-team-name">
                {team?.name ?? (key === "unassigned" ? "Unassigned" : "Team")}
              </span>
              <span className="agent-team-count">{teamAgents.length}</span>
            </div>
            {teamAgents.length === 0 ? (
              <div className="panel-empty">no agents</div>
            ) : (
              teamAgents.map((agent) => (
                <AgentRow
                  key={agent.id}
                  agent={agent}
                  expanded={openAgentId === agent.id}
                  memory={memoryByAgent[agent.id]}
                  onToggleMemory={() => toggleAgent(agent.id)}
                  onOpenChat={() => chatStore.openChat(agent.id, agent.name)}
                />
              ))
            )}
          </div>
        ))}
      </div>
    </section>
  );
}


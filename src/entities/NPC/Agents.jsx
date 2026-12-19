import { useEffect, useMemo, useRef, useState } from "react";
import { useFrame } from "@react-three/fiber";
import { usePaperclipStore } from "../../networking/sync/paperclipStore";
import { DEFAULT_COLOR } from "../../data/agentic";
import { getTeamDeskPosition } from "../../world/layout/poiLayout";
import { playerState } from "../Player/playerState";
import { useChatStore } from "../../ui/Panels/chatStore";
import { agentAvatarUrl } from "./agentAvatar";
import { Agent } from "./Agent";

// Performance budget for the floor: only the nearest agents are mounted and
// only the nearest few keep their HTML name plates. The sidebar still lists
// the whole company.
const MAX_VISIBLE_AGENTS = 16;
const VISIBLE_RADIUS = 30;
const MAX_TAGS = 6;
const TAG_RADIUS = 14;
const CULL_INTERVAL = 0.4;

// Every agent in the company becomes an NPC. Agents are grouped/sorted by their
// Paperclip team so each team's members stand together at the office desks and
// share a team colour on their tag.
export function Agents() {
  const connected = usePaperclipStore((s) => s.connected);
  const agents = usePaperclipStore((s) => s.agents);
  const teams = usePaperclipStore((s) => s.teams);
  const project = usePaperclipStore((s) => s.project);
  const company = usePaperclipStore((s) => s.company);
  const chatAgentId = useChatStore((s) => s.activeAgentId);

  const nodes = useMemo(() => {
    if (!connected || agents.length === 0) return [];

    const teamById = new Map(teams.map((team) => [team.id, team]));
    const teamOrder = new Map(teams.map((team, i) => [team.id, i]));

    const ordered = [...agents].sort((a, b) => {
      const ta = teamOrder.get(a.teamId) ?? Number.MAX_SAFE_INTEGER;
      const tb = teamOrder.get(b.teamId) ?? Number.MAX_SAFE_INTEGER;
      if (ta !== tb) return ta - tb;
      return String(a.name).localeCompare(String(b.name));
    });

    return ordered.map((agent, index) => {
      const team = teamById.get(agent.teamId) ?? null;
      const deskIndex = index % 4;
      const spot = getTeamDeskPosition(0, deskIndex, team?.name ?? null);
      return {
        id: agent.id,
        index,
        // Keep everyone in the front desk cluster (in front of the player)
        // instead of sitting beside the camera.
        deskIndex,
        // All teams share the authored office desks (zone_0); the team itself
        // still drives the colour and label.
        placeIndex: 0,
        spawn: spot ?? { x: 0, z: 0 },
        name: agent.name,
        description: `${agent.role} • ${agent.title}`,
        color: team?.color ?? agent.adapterConfig?.color ?? DEFAULT_COLOR,
        avatarUrl: agentAvatarUrl(agent),
        status: agent.status,
        teamIndex: team ? teamOrder.get(team.id) : null,
        teamName: team?.name ?? null,
        teamColor: team?.color ?? null,
        companyName: company?.name ?? null,
        companyLogo: company?.logoUrl ?? null,
      };
    });
  }, [connected, agents, teams, project, company]);

  const [visibility, setVisibility] = useState(() => ({
    visible: new Set(nodes.map((node) => node.id)),
    tagged: new Set(nodes.slice(0, MAX_TAGS).map((node) => node.id)),
  }));
  const lastKey = useRef("");
  const elapsed = useRef(0);

  useEffect(() => {
    lastKey.current = "";
    setVisibility({
      visible: new Set(nodes.map((node) => node.id)),
      tagged: new Set(nodes.slice(0, MAX_TAGS).map((node) => node.id)),
    });
  }, [nodes]);

  useFrame((_, delta) => {
    elapsed.current += delta;
    if (elapsed.current < CULL_INTERVAL) return;
    elapsed.current = 0;

    const body = playerState.bodyRef;
    if (!body) return;
    const p = body.translation();

    const ranked = nodes
      .map((node) => ({
        node,
        distance: Math.hypot(node.spawn.x - p.x, node.spawn.z - p.z),
      }))
      .sort((a, b) => a.distance - b.distance);

    const visible = ranked
      .filter((entry) => entry.distance <= VISIBLE_RADIUS)
      .slice(0, MAX_VISIBLE_AGENTS)
      .map((entry) => entry.node.id);

    const tagged = ranked
      .filter((entry) => entry.distance <= TAG_RADIUS)
      .slice(0, MAX_TAGS)
      .map((entry) => entry.node.id);

    // Never hide the tag of the agent the player is talking to.
    if (
      chatAgentId &&
      visible.includes(chatAgentId) &&
      !tagged.includes(chatAgentId)
    ) {
      tagged.push(chatAgentId);
    }

    const key = `${visible.join(",")}|${tagged.join(",")}`;
    if (key !== lastKey.current) {
      lastKey.current = key;
      setVisibility({
        visible: new Set(visible),
        tagged: new Set(tagged),
      });
    }
  });

  if (nodes.length === 0) return null;

  return (
    <>
      {nodes.map((node) =>
        visibility.visible.has(node.id) ? (
          <Agent
            key={node.id}
            node={node}
            showTag={visibility.tagged.has(node.id)}
          />
        ) : null
      )}
    </>
  );
}

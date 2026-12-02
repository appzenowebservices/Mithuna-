import { useEffect, useReducer } from "react";
import { paperclipClient as defaultClient } from "../api/paperclipClient.js";
import { paperclipEvents as defaultEvents } from "../websocket/paperclipEvents.js";
import { computeDomainSnapshot } from "../../simulation/intent/domainSnapshot.js";
import { reduceLiveEvent } from "./liveEventReducer.js";
import { POLL_INTERVAL_MS } from "./connectionStatus.js";
import {
  setBoardChannelCompany as defaultSetBoardChannelCompany,
  scheduleBoardChannelRefresh as defaultScheduleBoardChannelRefresh,
} from "./boardChannelStore.js";

// ── Injectable seams ────────────────────────────────────────────────
//
// The store is a singleton wired directly to the real REST client, WebSocket,
// wall clock, and timers. `configurePaperclipStore` swaps those bindings so a
// test can drive the same code against fakes (controllable socket, REST
// success/failure, an injectable `now`, and manually-stepped timers) without
// touching the network or sleeping. Each seam defaults to the real singleton,
// and nothing is configured in production, so runtime behaviour is unchanged.
let paperclipClient = defaultClient;
let paperclipEvents = defaultEvents;
let now = () => Date.now();
let setIntervalFn = setInterval;
let clearIntervalFn = clearInterval;
let setBoardChannelCompany = defaultSetBoardChannelCompany;
let scheduleBoardChannelRefresh = defaultScheduleBoardChannelRefresh;

export function configurePaperclipStore(deps = {}) {
  if (deps.client !== undefined) paperclipClient = deps.client;
  if (deps.events !== undefined) paperclipEvents = deps.events;
  if (deps.now !== undefined) now = deps.now;
  if (deps.setInterval !== undefined) setIntervalFn = deps.setInterval;
  if (deps.clearInterval !== undefined) clearIntervalFn = deps.clearInterval;
  if (deps.setBoardChannelCompany !== undefined)
    setBoardChannelCompany = deps.setBoardChannelCompany;
  if (deps.scheduleBoardChannelRefresh !== undefined)
    scheduleBoardChannelRefresh = deps.scheduleBoardChannelRefresh;
}

const initialState = {
  connected: false,
  socketConnected: false,
  lastSyncAt: null,
  companies: [],
  company: null,
  agents: [],
  teamAgents: [],
  projects: [],
  goals: [],
  teams: [],
  project: null,
  currentProjectId: null,
  issues: [],
  agentStatus: {},
  issueStatusByAgent: {},
  intents: {},
  presence: {},
  runProgress: {},
};

let state = { ...initialState };

const listeners = new Set();

function emit() {
  for (const listener of listeners) listener();
}

function setState(partial) {
  state = { ...state, ...partial };
  emit();
}

/**
 * Rebuild the deterministic domain snapshot (per-agent status + active issue
 * status) from the fetched lists, then resolve character intents from it.
 */
function recomputeSnapshot() {
  const { agentStatus, issueStatusByAgent, intents } = computeDomainSnapshot(
    state.agents,
    state.issues
  );
  setState({ agentStatus, issueStatusByAgent, intents });
}

/**
 * Record that the snapshot was just confirmed against Paperclip. This is the
 * clock that drives the fresh/stale distinction: every successful fetch or live
 * event bumps it, and the UI derives "stale" once it falls N seconds behind.
 */
function markSynced() {
  setState({ lastSyncAt: now() });
}

let pollTimer = null;
let polling = false;

/**
 * One full REST convergence pass. Runs on the fallback interval and on socket
 * reopen so state never silently diverges when the live-event stream is down.
 * Each fetch already swallows its own failure and marks `lastSyncAt` on success,
 * so a partial failure degrades instead of throwing.
 */
async function syncNow() {
  const { company } = state;
  if (!company) return;
  await Promise.all([
    fetchTeams(),
    fetchProjects(),
    fetchAgents(),
    fetchGoals(),
  ]);
}

function startPolling() {
  if (pollTimer) return;
  pollTimer = setIntervalFn(async () => {
    if (!state.connected || polling) return;
    polling = true;
    try {
      const ok = await paperclipClient.healthCheck();
      if (!ok) {
        // No working path to the control plane — be honest about it rather than
        // leaving a stale "connected" badge up.
        setState({ connected: false, socketConnected: false });
        return;
      }
      setState({ connected: true });
      await syncNow();
    } finally {
      polling = false;
    }
  }, POLL_INTERVAL_MS);
}

function stopPolling() {
  if (pollTimer) clearIntervalFn(pollTimer);
  pollTimer = null;
}

async function fetchAgents() {
  const { company } = state;
  if (!company) return;
  try {
    const agents = await paperclipClient.listAgents(company.id);
    setState({ agents });
    recomputeSnapshot();
    markSynced();
  } catch {
    // keep existing
  }
}

async function fetchTeamAgents(teamId) {
  const { company } = state;
  if (!company) return;
  try {
    const teamAgents = await paperclipClient.listAgentsByTeam(company.id, teamId);
    setState({ teamAgents });
    markSynced();
  } catch {
    // keep existing
  }
}

async function fetchTeams() {
  const { company } = state;
  if (!company) return;
  try {
    const teams = await paperclipClient.listTeams(company.id);
    setState({ teams });
    markSynced();
  } catch {
    // keep existing
  }
}

async function fetchProjects() {
  const { company, currentProjectId } = state;
  if (!company) return;
  try {
    const projects = await paperclipClient.listProjects(company.id);
    const nextProjectId =
      currentProjectId && projects.some((p) => p.id === currentProjectId)
        ? currentProjectId
        : projects[0]?.id ?? null;
    const activeProject = nextProjectId
      ? projects.find((p) => p.id === nextProjectId) ?? projects[0] ?? null
      : null;
    setState({ projects, project: activeProject, currentProjectId: nextProjectId });
    markSynced();
    if (activeProject) await fetchIssues();
  } catch {
    // keep existing
  }
}

async function fetchGoals() {
  const { company } = state;
  if (!company) return;
  try {
    const goals = await paperclipClient.listGoals(company.id);
    setState({ goals });
    markSynced();
  } catch {
    // keep existing
  }
}

async function fetchIssues() {
  const { company, project } = state;
  if (!company) return;
  try {
    const issues = await paperclipClient.listIssues(company.id, project?.id);
    setState({ issues });
    recomputeSnapshot();
    markSynced();
  } catch {
    // keep existing
  }
}

async function connect(companyName) {
  try {
    const ok = await paperclipClient.healthCheck();
    if (!ok) {
      setState({ connected: false });
      return;
    }

    const companies = await paperclipClient.listCompanies();
    let company =
      companies.find((c) => c.name === companyName) ?? companies[0] ?? null;

    if (!company) {
      company = await paperclipClient.createCompany(companyName ?? "Mithuna");
    }

    paperclipClient.setCompanyId(company.id);
    setState({ companies, company, connected: true });

    paperclipEvents.connect(company.id);
    setBoardChannelCompany(company.id);
    await Promise.all([fetchTeams(), fetchProjects(), fetchAgents(), fetchGoals()]);
  } catch {
    setState({ connected: false });
  }
}

async function fetchCompanies() {
  try {
    const companies = await paperclipClient.listCompanies();
    const current = state.company;
    const next =
      current && companies.some((c) => c.id === current.id)
        ? current
        : companies[0] ?? null;
    setState({ companies, company: next });
    if (next && next.id !== current?.id) {
      paperclipClient.setCompanyId(next.id);
      setBoardChannelCompany(next.id);
      await Promise.all([fetchAgents(), fetchProjects(), fetchGoals(), fetchIssues(), fetchTeams()]);
    }
  } catch {
    setState({ companies: [] });
  }
}

async function setActiveCompany(companyId) {
  const { companies } = state;
  const company = companies.find((c) => c.id === companyId) ?? null;
  if (!company) return;

  paperclipClient.setCompanyId(company.id);
  setState({
    company,
    project: null,
    currentProjectId: null,
    agents: [],
    projects: [],
    goals: [],
    issues: [],
    teams: [],
    agentStatus: {},
    issueStatusByAgent: {},
    intents: {},
    presence: {},
    runProgress: {},
  });
  paperclipEvents.connect(company.id);
  setBoardChannelCompany(company.id);
  await Promise.all([fetchAgents(), fetchProjects(), fetchGoals(), fetchIssues(), fetchTeams()]);
}

async function setActiveProject(projectId) {
  const { projects } = state;
  const project = projects.find((p) => p.id === projectId) ?? null;
  if (!project) return;
  setState({ project, currentProjectId: project.id });
  await fetchIssues();
}

async function createIssue(title, description, assigneeAgentId, priority) {
  const { company, project } = state;
  if (!company) return null;
  try {
    const issue = await paperclipClient.createIssue(company.id, {
      title,
      description: description ?? "",
      projectId: project?.id ?? null,
      assigneeAgentId: assigneeAgentId ?? null,
      status: "todo",
      ...(priority ? { priority } : {}),
    });
    await fetchIssues();
    scheduleBoardChannelRefresh();
    return issue;
  } catch {
    return null;
  }
}

async function updateIssueStatus(issueId, status) {
  const { company } = state;
  if (!company) return;
  try {
    await paperclipClient.updateIssueStatus(company.id, issueId, status);
    await fetchIssues();
    scheduleBoardChannelRefresh();
  } catch {
    // keep existing
  }
}

async function deleteIssue(issueId) {
  const { company } = state;
  if (!company) return;
  try {
    await paperclipClient.deleteIssue(company.id, issueId);
    await fetchIssues();
  } catch {
    // keep existing
  }
}

async function startProject(name) {
  const { company } = state;
  if (!company) return;
  try {
    const project = await paperclipClient.createProject(company.id, {
      name,
      metadata: {
        color: "#c9b8ff",
        outputType: "text",
        positions: {},
      },
    });

    const leadAgent = await paperclipClient.hireAgent(company.id, {
      name: `${name} Lead`,
      role: "lead",
      title: "Lead Agent",
      adapterType: "hermes_http",
      adapterConfig: { color: "#c9b8ff", index: 1 },
    });

    const updatedProject = await paperclipClient.updateProject(company.id, project.id, {
      leadAgentId: leadAgent.id,
      metadata: { color: "#c9b8ff", positions: { [leadAgent.id]: { x: 0, y: 130 } } },
    });

    setState({
      project: updatedProject,
      currentProjectId: updatedProject.id,
      projects: [updatedProject, ...state.projects.filter((p) => p.id !== updatedProject.id)],
    });
    await Promise.all([fetchAgents(), fetchProjects(), fetchIssues()]);
  } catch {
    // keep existing
  }
}

function onSocketStatus(open) {
  setState({ socketConnected: open });
  if (open) {
    // The socket reopened — we may have missed events while it was down, so
    // re-sync the snapshot and confirm the control plane is reachable.
    setState({ connected: true });
    void syncNow();
  } else {
    // The live stream dropped. Confirm whether the control plane itself is still
    // up before declaring the console disconnected: a transient WS blip must not
    // flip the whole console to OFFLINE when REST is still healthy.
    void paperclipClient.healthCheck().then((ok) => {
      if (!ok) setState({ connected: false, socketConnected: false });
    });
  }
}

function subscribeToEvents() {
  const { company } = state;
  if (!company) return () => {};

  const refetchByEvent = (event) => {
    const type = event.type;

    // Any live event proves the feed is alive — bump the freshness clock before
    // applying the state transition.
    markSynced();

    // Pure state transition first (presence, agent status, run progress).
    const patch = reduceLiveEvent(state, event);
    if (Object.keys(patch).length > 0) {
      setState(patch);
    }

    // Side effects: refetch the lists the event type invalidates. `agent.presence`
    // is push-only (no refetch); `agent.status` only refreshes the agent list.
    if (type === "agent.presence") {
      return;
    }
    if (type === "agent.status") {
      fetchAgents();
    } else if (type.startsWith("issue.") || type === "activity.logged") {
      fetchIssues();
      scheduleBoardChannelRefresh();
    } else if (type.startsWith("agent.")) {
      fetchAgents();
      scheduleBoardChannelRefresh();
    } else if (type.startsWith("heartbeat.run.")) {
      fetchAgents();
      fetchIssues();
      scheduleBoardChannelRefresh();
    }
  };

  const offStatus = paperclipEvents.onStatusChange(onSocketStatus);
  const offEvent = paperclipEvents.on("*", refetchByEvent);
  // Catch the case where the socket opened before this listener was registered.
  if (paperclipEvents.isOpen()) setState({ socketConnected: true });
  startPolling();

  return () => {
    offStatus();
    offEvent();
    stopPolling();
  };
}

function reset() {
  stopPolling();
  setState({ ...initialState });
}

const actions = {
  connect,
  fetchCompanies,
  setActiveCompany,
  setActiveProject,
  fetchAgents,
  fetchTeamAgents,
  fetchTeams,
  fetchProjects,
  fetchGoals,
  fetchIssues,
  createIssue,
  updateIssueStatus,
  deleteIssue,
  startProject,
  subscribeToEvents,
  reset,
};

export const paperclipStore = {
  getState: () => ({ ...state, ...actions }),
  subscribe: (listener) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
  ...actions,
};

export function usePaperclipStore(selector) {
  const [, force] = useReducer((c) => c + 1, 0);
  useEffect(() => paperclipStore.subscribe(force), []);
  return selector(paperclipStore.getState());
}

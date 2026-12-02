// test/liveStateTiming.test.js
//
// Non-destructive verification harness for the live-state timing contract in
// `/simulation`. It drives the *real* store code (`src/networking/sync/
// paperclipStore.js`) and the *real* three-state derivation
// (`connectionStatus.js`) against controllable fakes — a fake event socket, a
// fake REST layer, and an injectable clock — so nothing touches the network and
// nothing sleeps for seconds. This replaces the manual "kill and restart the
// live Paperclip instance" smoke that was unsafe and non-repeatable inside a
// heartbeat (see MITA-15 / MITA-18).
//
// The seams are injected through `configurePaperclipStore`; runtime behaviour
// is unchanged because every seam defaults to the real singleton.

import { test } from "node:test";
import assert from "node:assert/strict";
import {
  paperclipStore,
  configurePaperclipStore,
} from "../src/networking/sync/paperclipStore.js";
import {
  computeConnectionStatus,
  POLL_INTERVAL_MS,
  STALE_AFTER_MS,
} from "../src/networking/sync/connectionStatus.js";

// ── Fakes ──────────────────────────────────────────────────────────

// A manually-stepped wall clock + timers. `advance(ms)` fires due timers in
// order and moves the clock forward, so a 10 s poll or a 30 s staleness window
// is exercised in microseconds of wall time.
function createFakeClock(start = 0) {
  let time = start;
  let nextId = 1;
  const timers = new Map(); // id -> { fn, ms, nextAt, interval }

  const schedule = (fn, ms, interval) => {
    const id = nextId++;
    timers.set(id, { fn, ms, nextAt: time + ms, interval });
    return id;
  };

  const setInterval = (fn, ms) => schedule(fn, ms, true);
  const clearInterval = (id) => timers.delete(id);
  const setTimeout = (fn, ms) => schedule(fn, ms, false);
  const clearTimeout = (id) => timers.delete(id);

  const advance = async (ms) => {
    const target = time + ms;
    for (;;) {
      let dueId = null;
      let due = null;
      for (const [id, t] of timers) {
        if (t.nextAt <= target && (due === null || t.nextAt < due.nextAt)) {
          dueId = id;
          due = t;
        }
      }
      if (!due) break;
      time = due.nextAt;
      const { fn, ms: intervalMs, interval } = due;
      timers.delete(dueId);
      await fn();
      if (interval) {
        timers.set(dueId, { fn, ms: intervalMs, nextAt: time + intervalMs, interval });
      }
    }
    time = target;
  };

  return {
    now: () => time,
    setInterval,
    clearInterval,
    setTimeout,
    clearTimeout,
    advance,
  };
}

// Controllable REST layer. `healthy` governs healthCheck(); `failDataFetches`
// makes every data list throw while the health endpoint still succeeds — the
// "health up, data silent" condition that produces `stale`.
class FakeClient {
  constructor() {
    this.healthy = true;
    this.failDataFetches = false;
    this.companyId = null;
    this.companies = [{ id: "c1", name: "Mithuna" }];
    this.agents = [];
    this.teams = [];
    this.projects = [];
    this.goals = [];
    this.issues = [];
    this.listAgentsCalls = 0;
    this.listIssuesCalls = 0;
  }

  setCompanyId(id) {
    this.companyId = id;
  }

  async healthCheck() {
    return this.healthy;
  }

  async listCompanies() {
    return this.companies;
  }

  async createCompany(name) {
    const company = { id: "c2", name };
    this.companies.push(company);
    return company;
  }

  _maybeFail() {
    if (this.failDataFetches) throw new Error("data plane down");
  }

  async listAgents() {
    this.listAgentsCalls += 1;
    this._maybeFail();
    return this.agents;
  }

  async listAgentsByTeam() {
    this._maybeFail();
    return [];
  }

  async listTeams() {
    this._maybeFail();
    return this.teams;
  }

  async listProjects() {
    this._maybeFail();
    return this.projects;
  }

  async listGoals() {
    this._maybeFail();
    return this.goals;
  }

  async listIssues() {
    this.listIssuesCalls += 1;
    this._maybeFail();
    return this.issues;
  }

  async createIssue() {
    return null;
  }
  async updateIssueStatus() {}
  async deleteIssue() {}
  async createProject() {
    return { id: "p1", metadata: {} };
  }
  async hireAgent() {
    return { id: "lead" };
  }
  async updateProject() {
    return {};
  }
}

// Controllable event socket. `connect()` marks the socket open without firing a
// status callback (mirroring the real subscriber, which registers its listeners
// after the store connects); `close()`/`reopen()` drive the open/close
// transitions the store observes; `emit()` delivers a live event.
class FakeEvents {
  constructor() {
    this.open = false;
    this.connectedCompanyId = null;
    this.statusListeners = new Set();
    this.listeners = new Map();
  }

  connect(companyId) {
    this.connectedCompanyId = companyId;
    this.open = true;
  }

  isOpen() {
    return this.open;
  }

  onStatusChange(cb) {
    this.statusListeners.add(cb);
    return () => this.statusListeners.delete(cb);
  }

  on(type, cb) {
    if (!this.listeners.has(type)) this.listeners.set(type, new Set());
    this.listeners.get(type).add(cb);
    return () => this.listeners.get(type)?.delete(cb);
  }

  _fireStatus(open) {
    for (const cb of [...this.statusListeners]) cb(open);
  }

  close() {
    this.open = false;
    this._fireStatus(false);
  }

  reopen() {
    this.open = true;
    this._fireStatus(true);
  }

  emit(event) {
    for (const cb of [...(this.listeners.get(event.type) ?? [])]) cb(event);
    for (const cb of [...(this.listeners.get("*") ?? [])]) cb(event);
  }
}

// Flush pending microtasks so fire-and-forget async (`onSocketStatus`'s
// healthCheck, `syncNow`, poll callbacks) settles before asserting.
const flush = () => new Promise((resolve) => setImmediate(resolve));

function setup(options = {}) {
  paperclipStore.reset();
  const clock = createFakeClock(options.start ?? 0);
  const client = new FakeClient();
  client.healthy = options.healthy ?? true;
  client.agents = options.agents ?? [];
  client.projects = options.projects ?? [];
  client.issues = options.issues ?? [];
  const events = new FakeEvents();
  configurePaperclipStore({
    client,
    events,
    now: clock.now,
    setInterval: clock.setInterval,
    clearInterval: clock.clearInterval,
    // The board channel's own REST + timers are out of scope here.
    setBoardChannelCompany: () => {},
    scheduleBoardChannelRefresh: () => {},
  });
  return { clock, client, events };
}

// ── Cases ──────────────────────────────────────────────────────────

test("1. healthy: open socket + successful poll keeps the console live", async () => {
  const { clock } = setup({ agents: [{ id: "a1", status: "idle" }] });
  await paperclipStore.connect("Mithuna");
  paperclipStore.subscribeToEvents();

  let s = paperclipStore.getState();
  assert.equal(s.connected, true);
  assert.equal(s.socketConnected, true);
  assert.equal(computeConnectionStatus(s, clock.now()), "live");

  // A later successful poll re-confirms and bumps the sync clock.
  await clock.advance(POLL_INTERVAL_MS);
  await flush();
  s = paperclipStore.getState();
  assert.equal(s.connected, true);
  assert.ok(s.lastSyncAt >= clock.now() - 1, "poll should refresh lastSyncAt");
  assert.equal(computeConnectionStatus(s, clock.now()), "live");
});

test("2. control plane down: closed socket + failing REST => disconnected fast", async () => {
  const { clock, client, events } = setup({ agents: [{ id: "a1", status: "idle" }] });
  await paperclipStore.connect("Mithuna");
  paperclipStore.subscribeToEvents();

  client.healthy = false;
  events.close();
  await flush();

  // Disconnection must register on the health-check failure, not on the next
  // 10 s poll. Assert immediately, then again at 1 s and 5 s.
  assert.equal(paperclipStore.getState().connected, false);
  assert.equal(computeConnectionStatus(paperclipStore.getState(), clock.now()), "disconnected");

  await clock.advance(1000);
  assert.equal(computeConnectionStatus(paperclipStore.getState(), clock.now()), "disconnected");
  await clock.advance(4000);
  const s = paperclipStore.getState();
  assert.equal(s.connected, false);
  assert.equal(s.socketConnected, false);
  assert.equal(computeConnectionStatus(s, clock.now()), "disconnected");
});

test("3. socket-only outage: REST healthy => stays live, sync advances on poll", async () => {
  const { clock, events } = setup({ agents: [{ id: "a1", status: "idle" }] });
  await paperclipStore.connect("Mithuna");
  paperclipStore.subscribeToEvents();
  const before = paperclipStore.getState().lastSyncAt;

  events.close();
  await flush();

  let s = paperclipStore.getState();
  assert.equal(s.socketConnected, false);
  assert.equal(s.connected, true);
  assert.equal(computeConnectionStatus(s, clock.now()), "live");

  // The fallback REST poll re-syncs within one interval (<= 10 s).
  await clock.advance(POLL_INTERVAL_MS);
  await flush();
  s = paperclipStore.getState();
  assert.equal(s.connected, true);
  assert.equal(s.socketConnected, false);
  assert.ok(s.lastSyncAt >= before + POLL_INTERVAL_MS - 1, "lastSyncAt should advance on poll");
  assert.equal(computeConnectionStatus(s, clock.now()), "live");
});

test("4. recovery: socket reopens and missed state is refetched without a reload", async () => {
  const { clock, client, events } = setup({ agents: [{ id: "a1", status: "idle" }] });
  await paperclipStore.connect("Mithuna");
  paperclipStore.subscribeToEvents();

  client.healthy = false;
  events.close();
  await flush();
  assert.equal(paperclipStore.getState().connected, false);

  // Control plane returns: REST healthy, socket reopens on its own.
  client.healthy = true;
  const agentsBefore = client.listAgentsCalls;
  events.reopen();
  await flush();

  const s = paperclipStore.getState();
  assert.equal(s.connected, true);
  assert.equal(s.socketConnected, true);
  assert.ok(client.listAgentsCalls > agentsBefore, "reopen should refetch missed state");
  assert.equal(s.companies.length, 1, "no reload: company state is retained");
  assert.equal(computeConnectionStatus(s, clock.now()), "live");
});

test("5. stale: no successful sync for 30 s => stale; next poll recovers instantly", async () => {
  const { clock, client } = setup({ agents: [{ id: "a1", status: "idle" }] });
  await paperclipStore.connect("Mithuna");
  paperclipStore.subscribeToEvents();
  const start = paperclipStore.getState().lastSyncAt;

  // Health stays up (so `connected` holds) but every data fetch fails, so no
  // successful sync bumps lastSyncAt across the whole window.
  client.failDataFetches = true;
  await clock.advance(STALE_AFTER_MS + 1);
  await flush();

  let s = paperclipStore.getState();
  assert.equal(s.connected, true);
  assert.equal(s.lastSyncAt, start);
  assert.equal(computeConnectionStatus(s, clock.now()), "stale");

  // A successful fallback poll clears staleness immediately.
  client.failDataFetches = false;
  await clock.advance(POLL_INTERVAL_MS);
  await flush();
  s = paperclipStore.getState();
  assert.ok(s.lastSyncAt >= clock.now() - 1, "recovered poll should refresh lastSyncAt");
  assert.equal(computeConnectionStatus(s, clock.now()), "live");
});

test("6. regression: a normal live event updates the snapshot and stays live", async () => {
  const { clock, events } = setup({ agents: [{ id: "a1", status: "idle" }] });
  await paperclipStore.connect("Mithuna");
  paperclipStore.subscribeToEvents();

  // agent.presence is push-only: it folds into the snapshot with no refetch.
  events.emit({ type: "agent.presence", data: { agentId: "a1", state: "online" } });
  await flush();

  const s = paperclipStore.getState();
  assert.equal(s.presence.a1, "online");
  assert.equal(s.socketConnected, true);
  assert.equal(computeConnectionStatus(s, clock.now()), "live");
});

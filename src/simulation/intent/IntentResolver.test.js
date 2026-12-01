import { describe, expect, it } from "vitest";
import { pickActiveIssueStatus, resolveAgentIntent, resolveIntents } from "./IntentResolver.js";

describe("resolveAgentIntent", () => {
  it("lets agent lifecycle states win over issue states", () => {
    expect(resolveAgentIntent("terminated", "in_progress")).toBe("REMOVED");
    expect(resolveAgentIntent("error", "in_progress")).toBe("ERROR");
    expect(resolveAgentIntent("pending_approval", "in_progress")).toBe("WAIT_BOARDROOM");
    expect(resolveAgentIntent("paused", "in_progress")).toBe("PAUSED");
  });

  it("maps issue states deterministically when the agent is healthy", () => {
    expect(resolveAgentIntent("idle", "in_review")).toBe("GO_TO_BOARDROOM");
    expect(resolveAgentIntent("idle", "in_progress")).toBe("GO_TO_DESK");
    expect(resolveAgentIntent("idle", "blocked")).toBe("HOLD");
    expect(resolveAgentIntent("idle", "done")).toBe("RETURN_TO_SPAWN");
  });

  it("falls back to WORK_TALK for a running agent, then IDLE", () => {
    expect(resolveAgentIntent("running", null)).toBe("WORK_TALK");
    expect(resolveAgentIntent("idle", null)).toBe("IDLE");
    expect(resolveAgentIntent(undefined, undefined)).toBe("IDLE");
  });
});

describe("pickActiveIssueStatus", () => {
  it("picks the highest-priority status and ignores unknown values", () => {
    expect(pickActiveIssueStatus(["todo", "in_progress", "unknown"])).toBe("in_progress");
    expect(pickActiveIssueStatus(["done", "in_review"])).toBe("in_review");
    expect(pickActiveIssueStatus(["nonsense"])).toBeNull();
    expect(pickActiveIssueStatus()).toBeNull();
  });
});

describe("resolveIntents", () => {
  it("returns one intent per agent", () => {
    const agents = [{ id: "a1" }, { id: "a2" }, { id: "a3" }];
    const snapshot = {
      agentStatus: { a1: "running", a2: "idle", a3: "error" },
      issueStatusByAgent: { a1: "in_progress", a2: "in_review", a3: "in_progress" },
    };
    expect(resolveIntents(agents, snapshot)).toEqual({
      a1: "GO_TO_DESK",
      a2: "GO_TO_BOARDROOM",
      a3: "ERROR",
    });
  });
});

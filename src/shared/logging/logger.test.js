import { describe, expect, it } from "vitest";
import {
  createLogger,
  isSecretKey,
  LOG_LEVELS,
  redact,
  REDACTED,
} from "./logger.js";

function capture(level = "debug") {
  const lines = [];
  const sink = {
    log: (line) => lines.push(line),
    warn: (line) => lines.push(line),
    error: (line) => lines.push(line),
  };
  const log = createLogger({
    name: "test",
    level,
    sink,
    now: () => "2026-01-01T00:00:00.000Z",
    context: { requestId: "req-1" },
  });
  return { log, lines, record: () => JSON.parse(lines.at(-1)) };
}

describe("redact", () => {
  it("redacts credential-looking keys at any depth", () => {
    const input = {
      headers: { authorization: "Bearer abc", cookie: "session=1" },
      nested: [{ apiKey: "xyz", password: "hunter2" }],
      safe: "visible",
    };
    const output = redact(input);
    expect(output.headers.authorization).toBe(REDACTED);
    expect(output.headers.cookie).toBe(REDACTED);
    expect(output.nested[0].apiKey).toBe(REDACTED);
    expect(output.nested[0].password).toBe(REDACTED);
    expect(output.safe).toBe("visible");
    // input is not mutated
    expect(input.headers.authorization).toBe("Bearer abc");
  });

  it("does not recurse forever on circular structures", () => {
    const value = { name: "loop" };
    value.self = value;
    expect(redact(value).self).toBe("[circular]");
  });

  it("serializes Error instances", () => {
    const output = redact(new Error("boom"));
    expect(output).toMatchObject({ name: "Error", message: "boom" });
    expect(output.stack).toContain("boom");
  });
});

describe("isSecretKey", () => {
  it.each(["apiKey", "API_KEY", "access-token", "Authorization", "password", "cookie"])(
    "flags %s",
    (key) => expect(isSecretKey(key)).toBe(true)
  );

  it.each(["message", "agentId", "count", "expiresAt"])(
    "does not flag %s",
    (key) => expect(isSecretKey(key)).toBe(false)
  );
});

describe("createLogger", () => {
  it("emits one JSON record with timestamp, level, logger and context", () => {
    const { log, record } = capture("debug");
    log.info("hello", { agentId: "a-1" });
    expect(record()).toEqual({
      ts: "2026-01-01T00:00:00.000Z",
      level: "info",
      logger: "test",
      msg: "hello",
      requestId: "req-1",
      agentId: "a-1",
    });
  });

  it("drops records below the configured level", () => {
    const { log, lines } = capture("warn");
    log.debug("nope");
    log.info("nope");
    log.warn("yes");
    log.error("also");
    expect(lines).toHaveLength(2);
    expect(lines.map((line) => JSON.parse(line).level)).toEqual(["warn", "error"]);
  });

  it("merges child context and keeps redaction", () => {
    const { log, record } = capture();
    log.child({ sessionToken: "abc" }).error("failed", { reason: "x" });
    expect(record()).toMatchObject({
      level: "error",
      sessionToken: REDACTED,
      reason: "x",
    });
  });

  it("falls back to info for an unknown level", () => {
    const log = createLogger({ level: "verbose", sink: { log() {} }, now: () => "t" });
    expect(log.level).toBe("info");
    expect(LOG_LEVELS.info).toBe(20);
  });

  it("survives a BigInt field", () => {
    const { log, lines } = capture();
    log.info("big", { count: 10n });
    expect(lines).toHaveLength(1);
    expect(JSON.parse(lines[0]).count).toBe("10");
  });
});

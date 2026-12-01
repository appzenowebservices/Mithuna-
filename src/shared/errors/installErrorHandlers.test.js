import { describe, expect, it, vi } from "vitest";
import { installErrorHandlers } from "./installErrorHandlers.js";

describe("installErrorHandlers", () => {
  it("logs uncaught errors with source details", () => {
    const target = new EventTarget();
    const log = { error: vi.fn() };
    const dispose = installErrorHandlers(target, log);

    const event = new Event("error");
    event.message = "boom";
    event.filename = "app.js";
    event.lineno = 12;
    event.colno = 3;
    target.dispatchEvent(event);

    expect(log.error).toHaveBeenCalledWith("uncaught_error", {
      message: "boom",
      source: "app.js",
      line: 12,
      column: 3,
      error: undefined,
    });
    dispose();
  });

  it("logs unhandled rejections and disposes cleanly", () => {
    const target = new EventTarget();
    const log = { error: vi.fn() };
    const dispose = installErrorHandlers(target, log);

    const event = new Event("unhandledrejection");
    event.reason = new Error("rejected");
    target.dispatchEvent(event);
    expect(log.error).toHaveBeenCalledWith("unhandled_rejection", {
      reason: expect.any(Error),
    });

    dispose();
    target.dispatchEvent(event);
    expect(log.error).toHaveBeenCalledTimes(1);
  });

  it("rejects a target without addEventListener", () => {
    expect(() => installErrorHandlers(null, { error() {} })).toThrow(TypeError);
  });
});

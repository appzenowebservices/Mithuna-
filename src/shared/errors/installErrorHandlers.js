// Global error capture for the browser entry point.
//
// React render errors are caught by AppErrorBoundary; this covers everything
// else (async throws, failed dynamic imports) so failures are at least logged
// in the same structured format. Returns a disposer for tests and HMR.

import { logger as defaultLogger } from "../logging/logger.js";

export function installErrorHandlers(target, log = defaultLogger) {
  if (!target || typeof target.addEventListener !== "function") {
    throw new TypeError("installErrorHandlers requires an EventTarget-like object");
  }

  const onError = (event) => {
    log.error("uncaught_error", {
      message: event?.message,
      source: event?.filename,
      line: event?.lineno,
      column: event?.colno,
      error: event?.error,
    });
  };

  const onUnhandledRejection = (event) => {
    log.error("unhandled_rejection", { reason: event?.reason });
  };

  target.addEventListener("error", onError);
  target.addEventListener("unhandledrejection", onUnhandledRejection);

  return () => {
    target.removeEventListener("error", onError);
    target.removeEventListener("unhandledrejection", onUnhandledRejection);
  };
}

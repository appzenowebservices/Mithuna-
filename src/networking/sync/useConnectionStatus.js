// src/networking/sync/useConnectionStatus.js
//
// React hook that maps the live-state store's raw connection fields into the
// three visible connection states (live / stale / disconnected) and re-evaluates
// once a second so "stale" appears on schedule even when no event or poll has
// fired. The pure derivation lives in `connectionStatus.js` for unit-testing.

import { useEffect, useReducer } from "react";
import { usePaperclipStore } from "./paperclipStore.js";
import { computeConnectionStatus } from "./connectionStatus.js";

export function useConnectionStatus() {
  const connected = usePaperclipStore((s) => s.connected);
  const socketConnected = usePaperclipStore((s) => s.socketConnected);
  const lastSyncAt = usePaperclipStore((s) => s.lastSyncAt);

  const [, force] = useReducer((c) => c + 1, 0);
  useEffect(() => {
    const id = setInterval(force, 1000);
    return () => clearInterval(id);
  }, []);

  const status = computeConnectionStatus({ connected, lastSyncAt });
  return { status, connected, socketConnected, lastSyncAt };
}

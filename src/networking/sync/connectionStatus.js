// src/networking/sync/connectionStatus.js
//
// Pure derivation of the console's three-state connection health from the
// live-state store's raw fields. No React, no network, no timers — safe to
// unit-test. This is the "truthful live state" rule made executable: the UI
// must never present a stale snapshot as live, nor "all agents idle" as a
// stand-in for "we lost the feed".

// Fallback poll interval: how often the store re-checks health and re-syncs the
// snapshot over REST while connected. Chosen at 10 s so a dead socket converges
// well within the 30 s staleness threshold, without spamming the control plane.
export const POLL_INTERVAL_MS = 10_000;

// Staleness threshold (the "N seconds" from the issue): after this long without
// either a live event or a successful poll, the snapshot is declared stale.
// Justification for N = 30 s: an order of magnitude above the 10 s poll, so a
// single missed poll or a genuinely quiet company never trips a false "stale",
// while a feed that has truly gone silent is flagged long before a board member
// mistakes "all agents idle" for live state.
export const STALE_AFTER_MS = 30_000;

export const CONNECTION_LIVE = "live";
export const CONNECTION_STALE = "stale";
export const CONNECTION_DISCONNECTED = "disconnected";

/**
 * Fold the store's raw connection fields into one of three visible states.
 *
 * - "disconnected": no working path to Paperclip (REST unreachable).
 * - "stale": a path exists, but we have not confirmed the snapshot recently.
 * - "live": the snapshot was confirmed within the staleness threshold.
 *
 * @param {{connected:boolean, lastSyncAt:number|null}} state
 * @param {number} [now] epoch ms, injectable for tests
 * @returns {"live"|"stale"|"disconnected"}
 */
export function computeConnectionStatus({ connected, lastSyncAt }, now = Date.now()) {
  if (!connected) return CONNECTION_DISCONNECTED;
  if (lastSyncAt == null || now - lastSyncAt > STALE_AFTER_MS) return CONNECTION_STALE;
  return CONNECTION_LIVE;
}

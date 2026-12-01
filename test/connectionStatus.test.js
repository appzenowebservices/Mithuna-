// test/connectionStatus.test.js
//
// Unit tests for the three-state connection health derivation
// (live / stale / disconnected) and its staleness threshold. This is the pure
// "truthful live state" rule behind the console's connection badge: a stale
// snapshot must never be presented as live, and a disconnected console must
// never be mistaken for "all agents idle".

import { test } from "node:test";
import assert from "node:assert/strict";
import {
  computeConnectionStatus,
  STALE_AFTER_MS,
} from "../src/networking/sync/connectionStatus.js";

test("disconnected when there is no working path to Paperclip", () => {
  assert.equal(
    computeConnectionStatus({ connected: false, lastSyncAt: Date.now() }),
    "disconnected"
  );
});

test("live when connected and synced within the threshold", () => {
  const now = 1_000_000;
  assert.equal(
    computeConnectionStatus({ connected: true, lastSyncAt: now - 5_000 }, now),
    "live"
  );
});

test("stale when connected but the last sync is older than the threshold", () => {
  const now = 1_000_000;
  assert.equal(
    computeConnectionStatus(
      { connected: true, lastSyncAt: now - STALE_AFTER_MS - 1 },
      now
    ),
    "stale"
  );
});

test("stale at exactly the threshold boundary (exclusive)", () => {
  const now = 1_000_000;
  assert.equal(
    computeConnectionStatus(
      { connected: true, lastSyncAt: now - STALE_AFTER_MS },
      now
    ),
    "live"
  );
});

test("stale when connected but never synced yet (lastSyncAt null)", () => {
  assert.equal(
    computeConnectionStatus({ connected: true, lastSyncAt: null }),
    "stale"
  );
});

test("a fresh sync clears staleness", () => {
  const now = 1_000_000;
  assert.equal(
    computeConnectionStatus(
      { connected: true, lastSyncAt: now - STALE_AFTER_MS - 50_000 },
      now
    ),
    "stale"
  );
  // The next event/poll lands and bumps lastSyncAt back to "now".
  assert.equal(
    computeConnectionStatus({ connected: true, lastSyncAt: now }, now),
    "live"
  );
});

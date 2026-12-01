// test/reconnectPolicy.test.js
//
// Guards the reconnect backoff policy behind the Phase One "recovery without a
// reload" bar. The policy is exponential with full jitter, capped at 30 s, with
// a 250 ms floor: the first retry must be fast enough to recover a restarted
// control plane within seconds, and repeated failures must back off instead of
// hammering the server.

import { test } from "node:test";
import assert from "node:assert/strict";
import { computeReconnectDelay } from "../src/networking/websocket/paperclipEvents.js";

test("first retry is fast enough for near-immediate recovery", () => {
  const delay = computeReconnectDelay(0);
  assert.ok(delay >= 250, `delay ${delay} below 250 ms floor`);
  assert.ok(delay <= 1000, `delay ${delay} above the 1 s first-attempt cap`);
});

test("delay grows exponentially as attempts accumulate", () => {
  // Sample each attempt several times and compare the maxima: the ceiling of
  // attempt 1 must exceed the ceiling of attempt 0, etc.
  const ceiling = (attempt) => {
    let max = 0;
    for (let i = 0; i < 200; i++) {
      max = Math.max(max, computeReconnectDelay(attempt));
    }
    return max;
  };
  const c0 = ceiling(0);
  const c1 = ceiling(1);
  const c2 = ceiling(2);
  assert.ok(c1 > c0, `attempt 1 ceiling ${c1} not > attempt 0 ceiling ${c0}`);
  assert.ok(c2 > c1, `attempt 2 ceiling ${c2} not > attempt 1 ceiling ${c1}`);
});

test("delay is capped at 30 s even after many attempts", () => {
  for (let i = 0; i < 200; i++) {
    const delay = computeReconnectDelay(20);
    assert.ok(delay <= 30_000, `delay ${delay} exceeded the 30 s cap`);
    assert.ok(delay >= 250, `delay ${delay} below the floor`);
  }
});

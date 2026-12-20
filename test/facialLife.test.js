import test from "node:test";
import assert from "node:assert/strict";

import {
  META_VISEMES,
  createBlinkScheduler,
  createMouthTalkAnimator,
  createSeededRandom,
  eyeStateForBlink,
  hashSeed,
} from "../src/shared/facialLife.js";
import {
  clearCharacterTalk,
  estimateSpeechMs,
  getCharacterTalkRemaining,
  isCharacterTalking,
  stopCharacterTalk,
  triggerCharacterTalk,
} from "../src/shared/characterTalk.js";

function blinkPeakStarts(scheduler, fromMs, toMs, stepMs = 5) {
  const starts = [];
  let prevClosed = false;
  let maxValue = 0;
  for (let t = fromMs; t <= toMs; t += stepMs) {
    const value = scheduler.sample(t);
    maxValue = Math.max(maxValue, value);
    const closed = value >= 0.6;
    if (closed && !prevClosed) starts.push(t);
    prevClosed = closed;
  }
  return { starts, maxValue };
}

test("blink scheduler produces a realistic double blink, then rests", () => {
  const scheduler = createBlinkScheduler({
    seed: 7,
    firstDelayMs: 100,
    minIntervalMs: 6000,
    maxIntervalMs: 6000,
    doubleChance: 0,
    forceFirstDouble: true,
  });

  assert.equal(scheduler.sample(0), 0);
  assert.equal(scheduler.sample(95), 0);

  const { starts, maxValue } = blinkPeakStarts(scheduler, 100, 1900);
  assert.equal(starts.length, 2, "first blink should be a double blink");
  assert.ok(maxValue >= 0.99, "eyelids fully close at the blink peak");

  const gap = starts[1] - starts[0];
  assert.ok(gap >= 250 && gap <= 800, `double-blink spacing was ${gap}ms`);

  // After the double blink finishes, eyes stay open until the next interval.
  let rested = true;
  for (let t = 2000; t <= 3000; t += 10) {
    if (scheduler.sample(t) !== 0) rested = false;
  }
  assert.ok(rested, "eyes reopen and rest between blinks");
});

test("blink scheduler can produce single blinks and is seed-deterministic", () => {
  const single = createBlinkScheduler({
    seed: 11,
    firstDelayMs: 100,
    minIntervalMs: 6000,
    maxIntervalMs: 6000,
    doubleChance: 0,
    forceFirstDouble: false,
  });
  const { starts } = blinkPeakStarts(single, 100, 1500);
  assert.equal(starts.length, 1, "single blink has one closed peak");

  const a = createBlinkScheduler({ seed: "agent-a", firstDelayMs: 300 });
  const b = createBlinkScheduler({ seed: "agent-a", firstDelayMs: 300 });
  const c = createBlinkScheduler({ seed: "agent-b", firstDelayMs: 300 });
  const samplesA = [];
  const samplesB = [];
  const samplesC = [];
  for (let t = 0; t <= 12000; t += 25) {
    samplesA.push(a.sample(t));
    samplesB.push(b.sample(t));
    samplesC.push(c.sample(t));
  }
  assert.deepEqual(samplesA, samplesB);
  assert.notDeepEqual(samplesA, samplesC);
  assert.ok(createSeededRandom(hashSeed("x"))() !== createSeededRandom(hashSeed("y"))());
});

test("eye state thresholds map blink values to open/half/closed", () => {
  assert.equal(eyeStateForBlink(0), "open");
  assert.equal(eyeStateForBlink(0.11), "open");
  assert.equal(eyeStateForBlink(0.12), "half");
  assert.equal(eyeStateForBlink(0.59), "half");
  assert.equal(eyeStateForBlink(0.6), "closed");
  assert.equal(eyeStateForBlink(1), "closed");
});

test("speech mouth animator talks with changing visemes and closes at rest", () => {
  const animator = createMouthTalkAnimator({ seed: 42 });

  for (let i = 0; i < 20; i += 1) animator.update(16.67, false);
  const idle = animator.update(16.67, false);
  for (const name of META_VISEMES) {
    assert.ok(idle.weights[name] < 0.001, `idle ${name} should rest at 0`);
  }
  assert.ok(idle.jawOpen < 0.001);

  let maxOpenShape = 0;
  let maxJaw = 0;
  const seenShapes = new Set();
  let lastDominant = null;
  let dominantChanges = 0;

  for (let i = 0; i < 240; i += 1) {
    const frame = animator.update(16.67, true);
    let openShape = 0;
    let dominant = "viseme_sil";
    let dominantValue = -1;
    for (const name of META_VISEMES) {
      const value = frame.weights[name];
      if (name !== "viseme_sil") openShape += value;
      if (value > dominantValue) {
        dominantValue = value;
        dominant = name;
      }
    }
    maxOpenShape = Math.max(maxOpenShape, openShape);
    maxJaw = Math.max(maxJaw, frame.jawOpen);
    seenShapes.add(dominant);
    if (dominant !== lastDominant) {
      dominantChanges += 1;
      lastDominant = dominant;
    }
  }

  assert.ok(maxOpenShape > 0.5, "mouth opens into speech visemes");
  assert.ok(maxJaw > 0.015, "jaw opens on vowel shapes");
  assert.ok(seenShapes.size >= 4, "talking cycles through multiple shapes");
  assert.ok(dominantChanges >= 4, "mouth keeps moving while speaking");

  for (let i = 0; i < 150; i += 1) animator.update(16.67, false);
  const stopped = animator.update(16.67, false);
  for (const name of META_VISEMES) {
    assert.ok(stopped.weights[name] < 0.02, `${name} relaxes when speech ends`);
  }
  assert.ok(stopped.jawOpen < 0.005);
});

test("character talk triggers extend, expire, and estimate speech length", () => {
  clearCharacterTalk();
  assert.equal(isCharacterTalking("player"), false);

  triggerCharacterTalk("player", 500);
  assert.equal(isCharacterTalking("player"), true);
  const now = performance.now();
  assert.ok(getCharacterTalkRemaining("player", now) > 0);
  assert.equal(isCharacterTalking("player", now + 10000), false);

  triggerCharacterTalk("player", 1200);
  assert.ok(getCharacterTalkRemaining("player", now) > 500);

  stopCharacterTalk("player");
  assert.equal(isCharacterTalking("player"), false);

  assert.ok(estimateSpeechMs("hello") >= 1100);
  assert.ok(estimateSpeechMs("a".repeat(50)) > estimateSpeechMs("hello"));
  assert.equal(estimateSpeechMs("x".repeat(10000)), 6500);
  assert.equal(
    estimateSpeechMs("", { min: 100, max: 200, base: 50, perChar: 1 }),
    100
  );
});

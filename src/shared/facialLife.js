// src/shared/facialLife.js
//
// Frame-driven facial life shared by the 3D player and the 2D Hari agents:
// natural double-blinks (single or double, with realistic lid timing) and a
// procedural speech mouth for the Indian male's viseme morph targets.

export function createSeededRandom(seed = 1) {
  let a = (Number.isFinite(seed) ? seed : 1) >>> 0;
  if (a === 0) a = 0x9e3779b9;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hashSeed(value) {
  const text = String(value ?? "mithuna");
  let h = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function randomSeed(seed) {
  return typeof seed === "string" ? hashSeed(seed) : seed;
}

function rand(random, min, max) {
  return min + (max - min) * random();
}

function randInt(random, min, max) {
  return Math.floor(random() * (max - min + 1)) + min;
}

// ---------------------------------------------------------------- blinking

// Continuous lid closure value (0 open → 1 closed) mapped to the 3-state Hari
// eye textures. Kept low enough that the quick half-lid passes read clearly.
export const EYE_BLINK_HALF = 0.12;
export const EYE_BLINK_CLOSED = 0.6;

export function eyeStateForBlink(value) {
  if (value >= EYE_BLINK_CLOSED) return "closed";
  if (value >= EYE_BLINK_HALF) return "half";
  return "open";
}

/**
 * Realistic blink scheduler. Most blinks are quick double-blinks (two blinks
 * ~0.5 s apart); the rest are single blinks. All timings are in milliseconds
 * and driven by sample(nowMs) so no timers are needed per character.
 */
export function createBlinkScheduler({
  seed = 1,
  firstDelayMs = null,
  minIntervalMs = 2300,
  maxIntervalMs = 5400,
  doubleChance = 0.55,
  forceFirstDouble = true,
} = {}) {
  const random = createSeededRandom(randomSeed(seed));
  let nextStartAt = null;
  let sequence = null;
  let firstDone = false;

  const buildSequence = (start) => {
    const isDouble =
      (forceFirstDouble && !firstDone) || random() < doubleChance;
    firstDone = true;

    const events = [];
    const appendBlink = (blinkStart, isFirst) => {
      let t = blinkStart;
      const close = rand(random, isFirst ? 55 : 50, isFirst ? 72 : 66);
      const hold = rand(random, 52, 80);
      const open = rand(random, isFirst ? 118 : 128, isFirst ? 152 : 172);
      events.push({ t, v: 0 });
      t += close;
      events.push({ t, v: 1 });
      t += hold;
      events.push({ t, v: 1 });
      t += open;
      events.push({ t, v: 0 });
      return t;
    };

    let end = appendBlink(start, true);
    if (isDouble) {
      const gap = rand(random, 95, 150);
      end = appendBlink(end + gap, false);
    }
    return { start, end, events, isDouble };
  };

  const sample = (nowMs) => {
    if (nextStartAt === null) {
      nextStartAt =
        nowMs + (firstDelayMs ?? rand(random, 1100, 2500));
    }
    if (!sequence) {
      if (nowMs < nextStartAt) return 0;
      sequence = buildSequence(nowMs);
      nextStartAt =
        sequence.end + rand(random, minIntervalMs, maxIntervalMs);
    }
    if (nowMs >= sequence.end) {
      sequence = null;
      return 0;
    }

    const { events } = sequence;
    for (let i = 0; i < events.length - 1; i += 1) {
      const a = events[i];
      const b = events[i + 1];
      if (nowMs <= b.t) {
        if (b.t === a.t) return b.v;
        const u = (nowMs - a.t) / (b.t - a.t);
        return a.v + (b.v - a.v) * u;
      }
    }
    return events[events.length - 1].v;
  };

  return { sample };
}

// ------------------------------------------------------------ speech mouth

export const META_VISEMES = [
  "viseme_aa",
  "viseme_CH",
  "viseme_DD",
  "viseme_E",
  "viseme_FF",
  "viseme_I",
  "viseme_kk",
  "viseme_nn",
  "viseme_O",
  "viseme_PP",
  "viseme_RR",
  "viseme_sil",
  "viseme_SS",
  "viseme_TH",
  "viseme_U",
];

// Weighted mouth-shape pool approximating conversational syllables.
const SPEECH_PROFILES = [
  { name: "viseme_aa", weight: 5, jaw: 1.0, dur: [105, 160] },
  { name: "viseme_E", weight: 3, jaw: 0.55, dur: [95, 140] },
  { name: "viseme_O", weight: 2, jaw: 0.8, dur: [100, 150] },
  { name: "viseme_I", weight: 2, jaw: 0.32, dur: [90, 135] },
  { name: "viseme_U", weight: 2, jaw: 0.5, dur: [95, 145] },
  { name: "viseme_PP", weight: 2, jaw: 0.04, dur: [65, 105] },
  { name: "viseme_FF", weight: 2, jaw: 0.05, dur: [65, 100] },
  { name: "viseme_DD", weight: 2, jaw: 0.22, dur: [65, 105] },
  { name: "viseme_RR", weight: 1, jaw: 0.12, dur: [75, 115] },
  { name: "viseme_SS", weight: 2, jaw: 0.08, dur: [70, 110] },
  { name: "viseme_TH", weight: 1, jaw: 0.08, dur: [70, 105] },
  { name: "viseme_nn", weight: 2, jaw: 0.14, dur: [65, 100] },
  { name: "viseme_kk", weight: 1, jaw: 0.14, dur: [65, 100] },
  { name: "viseme_CH", weight: 1, jaw: 0.12, dur: [70, 110] },
];

const PROFILE_WEIGHT_TOTAL = SPEECH_PROFILES.reduce(
  (sum, profile) => sum + profile.weight,
  0
);

/**
 * Procedural speech mouth. update(deltaMs, speaking) returns the current
 * viseme weights and jaw-open amount; values ease toward zero/silence when
 * speaking turns off. The returned weights object is mutated in place.
 */
export function createMouthTalkAnimator({
  seed = 1,
  transitionMs = 30,
} = {}) {
  const random = createSeededRandom(randomSeed(seed));
  const weights = {};
  for (const name of META_VISEMES) weights[name] = 0;
  let jawOpen = 0;

  const target = { name: "viseme_sil", level: 1, jaw: 0, duration: 0 };
  let wasSpeaking = false;
  let inPause = true;
  let leftInPhrase = 0;
  let tokenRemaining = 0;

  const setTarget = (name, level, jaw, duration) => {
    target.name = name;
    target.level = level;
    target.jaw = jaw;
    target.duration = duration;
  };

  const pickSpeechTarget = () => {
    let roll = random() * PROFILE_WEIGHT_TOTAL;
    let profile = SPEECH_PROFILES[0];
    for (const candidate of SPEECH_PROFILES) {
      roll -= candidate.weight;
      if (roll <= 0) {
        profile = candidate;
        break;
      }
    }
    const level = rand(random, 0.76, 0.92);
    setTarget(
      profile.name,
      level,
      profile.jaw * level * 0.09,
      rand(random, profile.dur[0], profile.dur[1])
    );
  };

  const update = (deltaMs, speaking) => {
    const dt = Math.max(
      0,
      Math.min(Number.isFinite(deltaMs) ? deltaMs : 0, 200)
    );

    if (speaking && !wasSpeaking) {
      wasSpeaking = true;
      inPause = false;
      leftInPhrase = randInt(random, 2, 6);
      tokenRemaining = 0;
      setTarget("viseme_sil", 1, 0, 0);
    } else if (!speaking && wasSpeaking) {
      wasSpeaking = false;
      inPause = true;
      leftInPhrase = 0;
      tokenRemaining = 0;
    }

    if (speaking) {
      tokenRemaining -= dt;
      if (tokenRemaining <= 0) {
        if (!inPause) {
          if (leftInPhrase <= 0) {
            setTarget("viseme_sil", 1, 0, rand(random, 130, 250));
            inPause = true;
          } else {
            pickSpeechTarget();
            leftInPhrase -= 1;
          }
        } else {
          inPause = false;
          leftInPhrase = randInt(random, 2, 5);
          pickSpeechTarget();
        }
        tokenRemaining = target.duration;
      }
    }

    const k =
      transitionMs > 0 && dt > 0 ? 1 - Math.exp(-dt / transitionMs) : 0;
    for (const name of META_VISEMES) {
      const goal =
        speaking && target.name === name ? target.level : 0;
      weights[name] += (goal - weights[name]) * k;
    }
    const jawGoal = speaking ? target.jaw : 0;
    jawOpen += (jawGoal - jawOpen) * k;

    return { weights, jawOpen };
  };

  return { update };
}

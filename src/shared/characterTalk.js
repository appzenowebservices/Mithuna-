// src/shared/characterTalk.js
//
// Short-lived visual "talking" triggers for characters whose speech is not
// driven by the in-world TTS audio (player chat turns, Paperclip replies,
// ambient chatter). Purely visual: drives mouths, not audio playback.

const talkingUntil = new Map();

export function estimateSpeechMs(
  text = "",
  { base = 750, perChar = 42, min = 1100, max = 6500 } = {}
) {
  const length = String(text ?? "").trim().length;
  return Math.max(min, Math.min(max, base + length * perChar));
}

export function triggerCharacterTalk(id, durationMs = 1600) {
  if (!id) return;
  const ms = Number.isFinite(durationMs)
    ? Math.max(250, durationMs)
    : 1600;
  const until = performance.now() + ms;
  const current = talkingUntil.get(id) ?? 0;
  if (until > current) talkingUntil.set(id, until);
}

export function stopCharacterTalk(id) {
  if (!id) return;
  talkingUntil.delete(id);
}

export function isCharacterTalking(id, now = performance.now()) {
  if (!id) return false;
  const until = talkingUntil.get(id);
  return typeof until === "number" && now < until;
}

export function getCharacterTalkRemaining(id, now = performance.now()) {
  if (!id) return 0;
  const until = talkingUntil.get(id);
  return typeof until === "number" ? Math.max(0, until - now) : 0;
}

export function clearCharacterTalk() {
  talkingUntil.clear();
}

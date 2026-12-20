// src/entities/Player/PlayerModel.jsx
// Main player character: CHR_indian_male v006 (MPFB rig, 9 body clips, ARKit +
// viseme morph targets). The GLB carries its own animations, so there is no
// runtime retargeting here. NPCs keep the Hari 2D cutout.

import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { useGLTF, useAnimations } from "@react-three/drei";
import * as THREE from "three";

import { playerState } from "./playerState";
import {
  createBlinkScheduler,
  createMouthTalkAnimator,
  hashSeed,
  META_VISEMES,
} from "../../shared/facialLife";
import {
  isCharacterTalking,
  triggerCharacterTalk,
} from "../../shared/characterTalk";
import { liveStore } from "../../services/live/liveStore";

const MODEL_PATH =
  "/models/characters/indian_male/CHR_indian_male_character_v006.glb";
const PLAYER_TALK_ID = "player";

// Clip names inside CHR_indian_male_character_v006.glb.
const CLIPS = {
  idle: "Idle",
  lookAround: "Looking Around",
  walk: "Walking",
  run: "Fast Run",
  jump: "Jump",
  talk: "Talking",
  sit: "Sitting",
  standToSit: "Stand To Sit",
  sitToStand: "Sit To Stand",
};

const FADE = 0.2;
const LOOK_DELAY_MS = 12000;
const LOOK_COOLDOWN_MS = 16000;
const IDLE_CHATTER_DELAY_MS = 4200;
const IDLE_CHATTER_MIN_MS = 7500;
const IDLE_CHATTER_RANGE_MS = 8000;

function isLiveUserSpeaking() {
  const live = liveStore.getState();
  return !!(live.active && live.phase === "listening");
}

function isPlayerSpeaking(now = performance.now()) {
  return isCharacterTalking(PLAYER_TALK_ID, now) || isLiveUserSpeaking();
}

export function PlayerModel({ onRef }) {
  const group = useRef();
  const { scene, animations } = useGLTF(MODEL_PATH);
  const { actions, mixer } = useAnimations(animations, scene);

  const blinkScheduler = useMemo(
    () =>
      createBlinkScheduler({
        seed: hashSeed("player-indian-male"),
        doubleChance: 0.55,
        forceFirstDouble: true,
      }),
    []
  );
  const mouthAnimator = useMemo(
    () => createMouthTalkAnimator({ seed: hashSeed("player-voice") }),
    []
  );
  const bodyMeshRef = useRef(null);
  const morphIndexRef = useRef(null);

  const current = useRef(null);
  const lockUntil = useRef(0);
  const lastSitting = useRef(false);
  const transitionUntil = useRef(0);
  const jumpUntil = useRef(0);
  const jumpArmed = useRef(true);
  const lookUntil = useRef(0);
  const nextLookAt = useRef(0);
  const nextChatterAt = useRef(0);

  useEffect(() => {
    if (onRef) onRef(group.current);
  }, [onRef]);

  useEffect(() => {
    bodyMeshRef.current = null;
    morphIndexRef.current = null;
    scene.traverse((o) => {
      if (!o.isMesh) return;
      o.frustumCulled = false;

      // The clothing texture is fully opaque, but Blender exports the material
      // as alphaMode=BLEND. Render it opaque so it depth-sorts with the body.
      const materials = Array.isArray(o.material) ? o.material : [o.material];
      for (const material of materials) {
        if (material?.name === "Human.male_casualsuit05") {
          material.transparent = false;
          material.depthWrite = true;
          material.opacity = 1;
          material.needsUpdate = true;
        }
      }

      // The Indian male body carries the facial morph rig (baked Idle/Talking
      // tracks include single blinks, which the face pass below overrides).
      if (
        !bodyMeshRef.current &&
        o.morphTargetDictionary &&
        o.morphTargetInfluences &&
        o.morphTargetDictionary.eyeBlinkLeft !== undefined
      ) {
        const dict = o.morphTargetDictionary;
        bodyMeshRef.current = o;
        morphIndexRef.current = {
          eyeBlinkLeft: dict.eyeBlinkLeft ?? -1,
          eyeBlinkRight: dict.eyeBlinkRight ?? -1,
          eyeSquintLeft: dict.eyeSquintLeft ?? -1,
          eyeSquintRight: dict.eyeSquintRight ?? -1,
          jawOpen: dict.jawOpen ?? -1,
          visemes: META_VISEMES.map((name) => [name, dict[name] ?? -1]).filter(
            ([, index]) => index >= 0
          ),
        };
      }
    });
  }, [scene]);

  useEffect(() => {
    if (!actions || !mixer) return undefined;

    // Idle carries its own auto-blink / faint-smile morph track.
    const idle = actions[CLIPS.idle];
    if (idle) {
      idle.reset().setEffectiveTimeScale(1).play();
      current.current = idle;
    }
    lastSitting.current = !!playerState.isSitting;
    playerState.animationLock = false;
    lockUntil.current = 0;
    transitionUntil.current = 0;
    jumpUntil.current = 0;
    jumpArmed.current = true;
    lookUntil.current = 0;
    const now = performance.now();
    nextLookAt.current = now + LOOK_DELAY_MS;
    nextChatterAt.current =
      now + IDLE_CHATTER_DELAY_MS + Math.random() * 2600;
    return () => {
      mixer.stopAllAction();
      current.current = null;
      playerState.animationLock = false;
    };
  }, [actions, mixer]);

  useFrame(() => {
    if (!actions || !mixer) return;
    const now = performance.now();
    const state = playerState.animationState || "idle";
    const sitting = !!playerState.isSitting;
    const speaking = isPlayerSpeaking(now);

    const play = (name, { once = false, fade = FADE, restart = false } = {}) => {
      const next = actions[name];
      if (!next) return null;
      if (current.current === next && !restart) return null;

      next.reset();
      next.enabled = true;
      next.setEffectiveWeight(1);
      next.setEffectiveTimeScale(1);
      next.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat, once ? 1 : Infinity);
      next.clampWhenFinished = once;
      next.fadeIn(fade).play();
      if (current.current && current.current !== next) {
        current.current.fadeOut(fade);
      }
      current.current = next;
      return next;
    };

    // Stand <-> sit transitions hold movement until the clip finishes.
    if (sitting !== lastSitting.current) {
      const clipName = sitting ? CLIPS.standToSit : CLIPS.sitToStand;
      const clip = play(clipName, { once: true, fade: 0.15, restart: true });
      const duration = clip ? clip.getClip().duration * 1000 : 800;
      lockUntil.current = now + duration;
      transitionUntil.current = now + duration;
      playerState.animationLock = true;
      lastSitting.current = sitting;
      jumpUntil.current = 0;
      lookUntil.current = 0;
    }

    if (transitionUntil.current) {
      if (now < lockUntil.current) {
        return;
      }
      transitionUntil.current = 0;
      lockUntil.current = 0;
      playerState.animationLock = false;
    }

    const isJumpState = !sitting && (state === "jump" || state === "fall");

    // Jump/fall play the full crouch -> airborne -> land clip once; movement
    // stays responsive because physics is not locked while it runs.
    if (jumpUntil.current) {
      if (now < jumpUntil.current) {
        return;
      }
      jumpUntil.current = 0;
    }
    if (!isJumpState) {
      jumpArmed.current = true;
    }

    const horizontalSpeed = Math.hypot(
      playerState.moveDirection?.x ?? 0,
      playerState.moveDirection?.z ?? 0
    );
    const syncSpeed = (name, reference) => {
      const action = actions[name];
      if (action) {
        action.setEffectiveTimeScale(
          THREE.MathUtils.clamp(horizontalSpeed / reference, 0.6, 1.6)
        );
      }
    };

    if (sitting) {
      lookUntil.current = 0;
      nextChatterAt.current = Math.max(nextChatterAt.current, now + 3000);
      play(CLIPS.sit);
    } else if (isJumpState && jumpArmed.current) {
      jumpArmed.current = false;
      lookUntil.current = 0;
      nextChatterAt.current = Math.max(nextChatterAt.current, now + 3000);
      const clip = play(CLIPS.jump, { once: true, fade: 0.12, restart: true });
      jumpUntil.current = now + (clip ? clip.getClip().duration * 1000 : 600);
      return;
    } else if (isJumpState) {
      // Jump clip finished while jump/fall is still held; keep the current
      // action until the state changes instead of restarting every frame.
    } else if (state === "run") {
      lookUntil.current = 0;
      nextChatterAt.current = Math.max(nextChatterAt.current, now + 2800);
      play(CLIPS.run);
      syncSpeed(CLIPS.run, 4.0);
    } else if (state === "walk") {
      lookUntil.current = 0;
      nextChatterAt.current = Math.max(nextChatterAt.current, now + 2800);
      play(CLIPS.walk);
      syncSpeed(CLIPS.walk, 1.35);
    } else if (speaking) {
      // User chat / LIVE speech or a short idle chatter: talking gestures plus
      // the procedural viseme mouth driven in the face pass below.
      lookUntil.current = 0;
      play(CLIPS.talk);
      nextLookAt.current = Math.max(nextLookAt.current, now + 2800);
      nextChatterAt.current = Math.max(nextChatterAt.current, now + 6500);
    } else if (lookUntil.current) {
      if (now >= lookUntil.current) {
        lookUntil.current = 0;
        nextLookAt.current = now + LOOK_COOLDOWN_MS;
        play(CLIPS.idle);
      }
    } else if (now >= nextChatterAt.current) {
      const duration = 1300 + Math.random() * 1500;
      triggerCharacterTalk(PLAYER_TALK_ID, duration);
      nextChatterAt.current =
        now + duration + IDLE_CHATTER_MIN_MS + Math.random() * IDLE_CHATTER_RANGE_MS;
      nextLookAt.current = Math.max(nextLookAt.current, now + duration + 2800);
      play(CLIPS.talk);
    } else if (now >= nextLookAt.current) {
      const clip = play(CLIPS.lookAround, { once: true });
      if (clip) {
        const duration = clip.getClip().duration * 1000;
        lookUntil.current = now + duration;
        nextLookAt.current = now + duration + LOOK_COOLDOWN_MS;
      } else {
        nextLookAt.current = now + LOOK_COOLDOWN_MS;
        play(CLIPS.idle);
      }
    } else {
      play(CLIPS.idle);
    }
  });

  // Face pass: runs after useAnimations' mixer.update and the body action pass,
  // overriding the baked single-blink / viseme tracks with our double-blink and
  // procedural speech mouth.
  useFrame((_, delta) => {
    const mesh = bodyMeshRef.current;
    const idx = morphIndexRef.current;
    if (!mesh || !idx || !mesh.morphTargetInfluences) return;

    const influences = mesh.morphTargetInfluences;
    const now = performance.now();
    const blink = blinkScheduler.sample(now);
    if (idx.eyeBlinkLeft >= 0) influences[idx.eyeBlinkLeft] = blink;
    if (idx.eyeBlinkRight >= 0) influences[idx.eyeBlinkRight] = blink;
    const squint = 0.02 + 0.065 * blink;
    if (idx.eyeSquintLeft >= 0) influences[idx.eyeSquintLeft] = squint;
    if (idx.eyeSquintRight >= 0) influences[idx.eyeSquintRight] = squint;

    const mouth = mouthAnimator.update(delta * 1000, isPlayerSpeaking(now));
    if (idx.jawOpen >= 0) influences[idx.jawOpen] = mouth.jawOpen;
    for (const [name, index] of idx.visemes) {
      influences[index] = mouth.weights[name];
    }
  });

  return (
    <group ref={group}>
      <primitive object={scene} />
    </group>
  );
}

useGLTF.preload(MODEL_PATH);

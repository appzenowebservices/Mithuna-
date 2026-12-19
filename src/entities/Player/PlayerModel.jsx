// src/entities/Player/PlayerModel.jsx
// Tripo player character; NPCs keep the Hari 2D cutout.
// Animation state machine: idle / look-around / walk / run / jump /
// stand-to-sit / sit / sit-to-stand.

import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { useGLTF, useAnimations } from "@react-three/drei";
import * as THREE from "three";
import { SkeletonUtils } from "three-stdlib";

import { playerState } from "./playerState";
import { retargetClips } from "./retargetClips";

const MODEL_PATH = "/models/agents/player_tripo.glb";
const ANIM_PATH = "/models/agents/xbot_player.glb";

export function PlayerModel({ onRef }) {
  const group = useRef();
  const { scene } = useGLTF(MODEL_PATH);
  const { scene: animScene, animations } = useGLTF(ANIM_PATH);
  const clonedScene = useMemo(() => SkeletonUtils.clone(scene), [scene]);

  // Bake the X Bot clips onto the Tripo skeleton once (rest-relative, world
  // space) so the shared mixamorig bone names actually deform this mesh.
  const clips = useMemo(() => {
    const source = SkeletonUtils.clone(animScene);
    return retargetClips({
      sourceScene: source,
      sourceClips: animations,
      targetScene: clonedScene,
      stripTwist: false,
    });
  }, [animScene, animations, clonedScene]);

  const { actions, mixer } = useAnimations(clips, clonedScene);

  const current = useRef(null);
  const lockUntil = useRef(0);
  const lastSitting = useRef(false);
  const nextLook = useRef(0);

  useEffect(() => {
    if (onRef) onRef(group.current);
  }, [onRef]);

  useEffect(() => {
    clonedScene.traverse((o) => {
      if (o.isMesh && o.material) {
        o.material.side = THREE.DoubleSide;
        o.material.needsUpdate = true;
        o.frustumCulled = false;
      }
    });
  }, [clonedScene]);

  useEffect(() => {
    if (!mixer) return undefined;
    const idle = actions["XBot_Idle"];
    if (idle) {
      idle.reset().play();
      current.current = idle;
    }
    nextLook.current = performance.now() + 10000;
    return () => mixer.stopAllAction();
  }, [actions, mixer]);

  useFrame(() => {
    if (!actions || !mixer) return;
    const now = performance.now();
    const state = playerState.animationState || "idle";
    const sitting = !!playerState.isSitting;

    const play = (name, { once = false, fade = 0.22 } = {}) => {
      const next = actions[name];
      if (!next) return null;
      if (current.current === next) return null;
      next.reset();
      next.enabled = true;
      next.setEffectiveWeight(1);
      next.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat, once ? 1 : Infinity);
      next.clampWhenFinished = once;
      next.fadeIn(fade).play();
      current.current?.fadeOut(fade);
      current.current = next;
      return next;
    };

    // sitting / standing transitions
    if (sitting !== lastSitting.current) {
      const clipName = sitting ? "XBot_StandToSit" : "XBot_SitToStand";
      const clip = play(clipName, { once: true });
      lockUntil.current = now + (clip ? clip.getClip().duration * 1000 : 800);
      playerState.animationLock = true;
      lastSitting.current = sitting;
    }

    if (now < lockUntil.current) {
      return;
    }
    playerState.animationLock = false;

    const horizontalSpeed = Math.hypot(
      playerState.moveDirection?.x ?? 0,
      playerState.moveDirection?.z ?? 0
    );
    const syncSpeed = (name, reference) => {
      const action = actions[name];
      if (action) {
        action.setEffectiveTimeScale(
          THREE.MathUtils.clamp(horizontalSpeed / reference, 0.55, 1.8)
        );
      }
    };

    if (sitting) {
      play("XBot_Sit");
    } else if (state === "jump" || state === "fall") {
      const clip = play("XBot_Jump", { once: true });
      if (clip) {
        clip.setEffectiveTimeScale(1);
        lockUntil.current = now + clip.getClip().duration * 1000;
      }
    } else if (state === "run") {
      play("XBot_Run");
      syncSpeed("XBot_Run", 4.0);
      nextLook.current = Math.max(nextLook.current, now + 4000);
    } else if (state === "walk") {
      play("XBot_Walk");
      syncSpeed("XBot_Walk", 1.35);
      nextLook.current = Math.max(nextLook.current, now + 4000);
    } else {
      // idle: occasional look-around
      if (now >= nextLook.current) {
        const clip = play("XBot_LookAround", { once: true });
        lockUntil.current = now + (clip ? clip.getClip().duration * 1000 : 4000);
        nextLook.current = lockUntil.current + 14000;
      } else {
        play("XBot_Idle");
      }
    }
  });

  return (
    <group ref={group}>
      <primitive object={clonedScene} scale={1.8} />
    </group>
  );
}

useGLTF.preload(MODEL_PATH);
useGLTF.preload(ANIM_PATH);

// src/entities/NPC/XBotAgent.jsx
//
// Mixamo X Bot NPC: cloned skinned mesh + animation mixer.
// Idle / walk / walk+wave clips exported from Blender.

import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { useAnimations, useGLTF } from "@react-three/drei";
import { SkeletonUtils } from "three-stdlib";

const MODEL = "/models/agents/xbot.glb";
const CLIPS = {
  idle: "XBot_Idle",
  walk: "XBot_Walk",
  wave: "XBot_Walk_Wave",
};

useGLTF.preload(MODEL);

export function XBotAgent({ runtime, tint = "#d9a08f" }) {
  const { scene, animations } = useGLTF(MODEL);
  const clone = useMemo(() => SkeletonUtils.clone(scene), [scene]);
  const { actions, mixer } = useAnimations(animations, clone);
  const current = useRef(null);

  useEffect(() => {
    clone.traverse((o) => {
      if (o.isMesh && o.material) {
        o.material = o.material.clone();
        o.material.color.set(tint);
        o.material.needsUpdate = true;
        o.castShadow = true;
      }
    });
    const idle = actions[CLIPS.idle];
    if (idle) {
      idle.reset().play();
      current.current = CLIPS.idle;
    }
    return () => {
      mixer.stopAllAction();
    };
  }, [actions, clone, mixer, tint]);

  useFrame((_, delta) => {
    const rt = runtime;
    const moving =
      rt && !rt.chatFocus && !rt.arrived && rt.targetX != null && rt.targetZ != null;
    const desired = rt?.chatFocus
      ? CLIPS.wave
      : moving
        ? CLIPS.walk
        : CLIPS.idle;

    if (desired !== current.current) {
      const prev = actions[current.current];
      const next = actions[desired];
      if (prev) prev.fadeOut(0.25);
      if (next) next.reset().fadeIn(0.25).play();
      current.current = desired;
    }
    mixer.update(delta);
  });

  return <primitive object={clone} rotation={[0, Math.PI, 0]} />;
}

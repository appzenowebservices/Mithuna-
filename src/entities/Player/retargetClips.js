// src/entities/Player/retargetClips.js
//
// Re-target Mixamo-style clips onto the Tripo player skeleton.
//
// The two rigs share Mixamo bone names but not bone rolls or root axis
// conventions, so a per-bone local rotation copy (or a naive world copy)
// twists the limbs. Instead we sample the source pose in world space, rotate
// it by a single hips-alignment quaternion so the source rest skeleton lines
// up with the target rest skeleton, then convert the result back to each
// target bone's local space. Translation tracks are dropped: the target keeps
// its own bone lengths and the game moves the body itself.

import * as THREE from "three";

const FPS = 30;

export function retargetClips({ sourceScene, sourceClips, targetScene, stripTwist = false }) {
  sourceScene.updateMatrixWorld(true);
  targetScene.updateMatrixWorld(true);

  const srcBones = new Map();
  sourceScene.traverse((o) => {
    if (o.isBone) srcBones.set(o.name, o);
  });

  const tgtBones = [];
  targetScene.traverse((o) => {
    if (o.isBone) tgtBones.push(o);
  });
  if (!tgtBones.length) return [];

  const tgtRestWorld = new Map();
  const tgtRestLocal = new Map();
  const tgtParentName = new Map();
  for (const bone of tgtBones) {
    tgtRestWorld.set(bone.name, bone.getWorldQuaternion(new THREE.Quaternion()));
    tgtRestLocal.set(bone.name, bone.quaternion.clone());
    tgtParentName.set(bone.name, bone.parent?.isBone ? bone.parent.name : null);
  }

  const srcRestWorld = new Map();
  for (const [name, bone] of srcBones) {
    srcRestWorld.set(name, bone.getWorldQuaternion(new THREE.Quaternion()));
  }

  // Align the source rest skeleton to the target rest skeleton using the hips.
  const hipsName = tgtBones.find((b) => /Hips/i.test(b.name))?.name;
  const align = new THREE.Quaternion();
  if (hipsName && srcRestWorld.has(hipsName)) {
    align.copy(tgtRestWorld.get(hipsName)).multiply(srcRestWorld.get(hipsName).clone().invert());
  }

  const identity = new THREE.Quaternion();
  const worldQ = new THREE.Quaternion();
  const localQ = new THREE.Quaternion();
  const twistQ = new THREE.Quaternion();
  const newWorld = new Map(tgtBones.map((b) => [b.name, new THREE.Quaternion()]));
  const values = new Map();

  const result = [];

  for (const clip of sourceClips) {
    if (!clip.tracks.some((t) => t.name.endsWith(".quaternion"))) continue;

    const duration = clip.duration || 1;
    const frames = Math.max(2, Math.ceil(duration * FPS));
    const times = new Float32Array(frames + 1);
    for (const bone of tgtBones) {
      values.set(bone.name, new Float32Array((frames + 1) * 4));
    }

    const mixer = new THREE.AnimationMixer(sourceScene);
    const action = mixer.clipAction(clip, sourceScene);
    action.play();

    for (let f = 0; f <= frames; f += 1) {
      const t = (f / frames) * duration;
      times[f] = t;

      action.time = t;
      mixer.update(0);
      sourceScene.updateMatrixWorld(true);

      for (const bone of tgtBones) {
        const srcBone = srcBones.get(bone.name);
        if (srcBone) {
          srcBone.getWorldQuaternion(worldQ);
        } else {
          worldQ.copy(srcRestWorld.get(bone.name) ?? identity);
        }
        newWorld.get(bone.name).copy(align).multiply(worldQ);
      }

      for (const bone of tgtBones) {
        const parentName = tgtParentName.get(bone.name);
        const parentWorld = parentName ? newWorld.get(parentName) : identity;
        localQ.copy(parentWorld).invert().multiply(newWorld.get(bone.name));
        if (stripTwist) {
          const rest = tgtRestLocal.get(bone.name);
          twistQ.copy(rest).invert().multiply(localQ);
          twistQ.y = 0;
          twistQ.normalize();
          localQ.copy(rest).multiply(twistQ);
        }

        const arr = values.get(bone.name);
        const i = f * 4;
        arr[i] = localQ.x;
        arr[i + 1] = localQ.y;
        arr[i + 2] = localQ.z;
        arr[i + 3] = localQ.w;
      }
    }

    mixer.stopAllAction();
    mixer.uncacheRoot(sourceScene);

    const tracks = tgtBones.map(
      (bone) =>
        new THREE.QuaternionKeyframeTrack(
          `${bone.name}.quaternion`,
          times,
          values.get(bone.name)
        )
    );

    result.push(new THREE.AnimationClip(clip.name, duration, tracks));
  }

  return result;
}


// src/systems/Camera/CameraSystem.js
//
// Open-world third-person chase camera: orbit yaw/pitch, collision-aware
// boom, exponential follow smoothing and auto-centre behind movement.

import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useRef } from "react";
import * as THREE from "three";

import { playerState } from "../../entities/Player/playerState";
import { initializeMouseLook } from "./MouseLook";
import { cameraState } from "./cameraState";
import { cameraStore, CameraMode } from "./cameraStore";
import { resolveCameraCollision } from "./ThirdPersonCamera";

initializeMouseLook();

const _desired = new THREE.Vector3();
const _offset = new THREE.Vector3();
const _target = new THREE.Vector3();
const _smoothed = new THREE.Vector3();
const _look = new THREE.Vector3();
const _vel = new THREE.Vector3();
const _velSmooth = new THREE.Vector3();

export function CameraSystem() {
  const camera = useThree((state) => state.camera);
  const initialized = useRef(false);
  const prevPos = useRef(new THREE.Vector3());

  useEffect(() => {
    const body = playerState.bodyRef;
    if (body) {
      const p = body.translation();
      _smoothed.set(p.x, p.y, p.z);
      prevPos.current.set(p.x, p.y, p.z);
    }
  }, []);

  useFrame((_, rawDelta) => {
    if (!camera) return;
    const delta = Math.min(rawDelta, 0.05);
    const mode = cameraStore.getState().mode;

    if (mode === CameraMode.MONITOR) {
      const mon = cameraStore.getActiveMonitor();
      if (mon) {
        const targetPos = new THREE.Vector3().fromArray(mon.position);
        const targetQuat = new THREE.Quaternion().fromArray(mon.quaternion);
        const t = 1 - Math.pow(0.001, delta * 2.2);
        camera.position.lerp(targetPos, t);
        camera.quaternion.slerp(targetQuat, t);
        return;
      }
    }

    if (mode === CameraMode.FIRST_PERSON) {
      const body = playerState.bodyRef;
      if (!body) return;
      const p = body.translation();
      const head = new THREE.Vector3(p.x, p.y + 0.65, p.z);
      const yaw = cameraState.yaw;
      const pitch = THREE.MathUtils.clamp(
        cameraState.pitch,
        cameraState.minPitch,
        cameraState.maxPitch
      );
      const lookDir = new THREE.Vector3(
        -Math.sin(yaw) * Math.cos(pitch),
        Math.sin(pitch),
        -Math.cos(yaw) * Math.cos(pitch)
      );
      camera.position.copy(head);
      camera.lookAt(head.clone().add(lookDir));
      return;
    }

    const body = playerState.bodyRef;
    if (!body) {
      camera.lookAt(0, 0, 0);
      return;
    }

    const p = body.translation();
    // Rapier capsule centre is 0.9 m above the feet.
    const feetY = p.y - 0.9;
    _target.set(p.x, feetY + 1.45, p.z);

    const yaw = cameraState.yaw;
    const pitch = THREE.MathUtils.clamp(
      cameraState.pitch,
      cameraState.minPitch,
      cameraState.maxPitch
    );
    const dist = cameraState.distance;

    _offset.set(
      Math.sin(yaw) * Math.cos(pitch) * dist,
      Math.sin(pitch) * dist + 0.15,
      Math.cos(yaw) * Math.cos(pitch) * dist
    );
    _desired.copy(_target).add(_offset);

    // Collision-aware boom.
    const hit = resolveCameraCollision(
      { world: playerState.rapierWorld, rapier: playerState.rapier },
      _target,
      _desired,
      cameraState,
      body
    );
    if (hit) _desired.copy(hit);

    if (_desired.y < feetY + cameraState.groundClearance) {
      _desired.y = feetY + cameraState.groundClearance;
    }

    if (!initialized.current) {
      initialized.current = true;
      _smoothed.copy(_desired);
      _look.copy(_target);
    }

    // Velocity-based auto-centre behind movement.
    const lv = body.linvel();
    _vel.set(lv.x, 0, lv.z);
    _velSmooth.lerp(_vel, 0.12);
    const speed = _velSmooth.length();
    const idleMs = performance.now() - (cameraState.lastMouseMove || 0);
    if (idleMs > cameraState.autoCenterDelay && speed > 1.2) {
      const desiredYaw = Math.atan2(-_velSmooth.x, -_velSmooth.z);
      let diff = desiredYaw - cameraState.yaw;
      diff = Math.atan2(Math.sin(diff), Math.cos(diff));
      cameraState.yaw += diff * cameraState.autoCenterSpeed * delta * 60;
    }

    // Exponential follow â€” framerate independent, no floaty lag.
    const follow = 1 - Math.exp(-12 * delta);
    _smoothed.lerp(_desired, follow);

    // Hard cap on lag so the player never leaves the frame.
    const lag = _smoothed.distanceTo(_desired);
    if (lag > cameraState.maxFollowLag) {
      _smoothed.copy(_desired);
    }

    camera.position.copy(_smoothed);
    const look = 1 - Math.exp(-18 * delta);
    _look.lerp(_target, look);
    camera.lookAt(_look);
  });

  return null;
}



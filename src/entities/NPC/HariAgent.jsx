// Hari as an in-world AI agent: a camera-facing layered avatar with blink and
// viseme states, plus the shared blob shadow. Textures, geometry and materials
// are shared by every agent, and blink/viseme animation is frame-driven (no
// per-agent timers or React state churn).

import { useEffect, useMemo, useRef, useState } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { HARI } from "../../ar/assets/hari";
import { BlobShadow } from "../../ar/character/BlobShadow";
import {
  createBlinkScheduler,
  eyeStateForBlink,
  hashSeed,
} from "../../shared/facialLife";

const AVATAR_HEIGHT = 1.6;
const AVATAR_WIDTH =
  AVATAR_HEIGHT * (HARI.canvas.width / HARI.canvas.height);
const TALK_INTERVAL = 0.11;

const _position = new THREE.Vector3();
const _quaternion = new THREE.Quaternion();
const _euler = new THREE.Euler();

let helper = null;

// One plane for every layer on every agent.
const PLANE = new THREE.PlaneGeometry(AVATAR_WIDTH, AVATAR_HEIGHT);

// Materials are a pure function of the layer texture, so all agents share them.
const materialCache = new Map();
function materialFor(texture) {
  if (!texture) return null;
  const key = texture.uuid;
  let material = materialCache.get(key);
  if (!material) {
    material = new THREE.MeshBasicMaterial({
      map: texture,
      transparent: true,
      opacity: 1,
      depthWrite: false,
      alphaTest: 0.01,
      side: THREE.DoubleSide,
      toneMapped: false,
    });
    materialCache.set(key, material);
  }
  return material;
}

function loadHariTextures() {
  if (helper) return helper;
  const loader = new THREE.TextureLoader();
  const urls = HARI.layers
    .flatMap((layer) => [layer.url, ...Object.values(layer.states ?? {})])
    .filter(Boolean);

  helper = Promise.all(
    urls.map(
      (url) =>
        new Promise((resolve) => {
          loader.load(
            url,
            (texture) => {
              texture.colorSpace = THREE.SRGBColorSpace;
              texture.wrapS = THREE.ClampToEdgeWrapping;
              texture.wrapT = THREE.ClampToEdgeWrapping;
              texture.magFilter = THREE.LinearFilter;
              texture.minFilter = THREE.LinearMipmapLinearFilter;
              resolve([url, texture]);
            },
            undefined,
            () => resolve([url, null])
          );
        })
    )
  ).then((entries) => new Map(entries.filter(([, texture]) => texture)));

  return helper;
}

function useHariTextures() {
  const [textures, setTextures] = useState(null);
  useEffect(() => {
    let alive = true;
    loadHariTextures().then((map) => {
      if (alive) setTextures(map);
    });
    return () => {
      alive = false;
    };
  }, []);
  return textures;
}

const EYE_LAYER = HARI.layers.find((layer) => layer.id === "eyes") ?? null;
const MOUTH_LAYER = HARI.layers.find((layer) => layer.id === "mouth") ?? null;
const DEFAULT_MOUTH = HARI.defaultMouth ?? "smile";
const TALK_MOUTHS = HARI.talkMouths?.length
  ? HARI.talkMouths
  : ["ai", "e", "o", "smile", "rest"];

export function HariAgent({ talking = false, seed = "hari" }) {
  const textures = useHariTextures();
  const blinkScheduler = useMemo(
    () =>
      createBlinkScheduler({
        seed: hashSeed(seed),
        doubleChance: 0.55,
        forceFirstDouble: true,
      }),
    [seed]
  );
  const groupRef = useRef();
  const rotorRef = useRef();
  const shadowRef = useRef();
  const shadowMaterialRef = useRef();
  const eyeRef = useRef();
  const mouthRef = useRef();
  const phase = useRef(Math.random() * 100);
  const lastState = useRef({ eye: null, mouth: null });
  const camera = useThree((state) => state.camera);
  const height = AVATAR_HEIGHT;

  useFrame((state) => {
    const group = groupRef.current;
    if (!group) return;

    const t = state.clock.elapsedTime + phase.current;

    // Idle bob + billboard the layered avatar at the camera.
    group.position.y = Math.sin(t * 1.7) * 0.018;
    if (rotorRef.current) {
      group.updateWorldMatrix(true, false);
      group.getWorldPosition(_position);
      group.getWorldQuaternion(_quaternion);
      const parentYaw = _euler.setFromQuaternion(_quaternion, "YXZ").y;
      const worldYaw = Math.atan2(
        camera.position.x - _position.x,
        camera.position.z - _position.z
      );
      rotorRef.current.rotation.y = worldYaw - parentYaw;
    }

    if (!textures) return;

    // Natural double-blink schedule (single or double, per-agent seed).
    const eye = eyeStateForBlink(blinkScheduler.sample(performance.now()));
    if (eyeRef.current && lastState.current.eye !== eye) {
      const url = EYE_LAYER?.states?.[eye] ?? EYE_LAYER?.url;
      const texture = url ? textures.get(url) : null;
      if (texture) {
        eyeRef.current.material = materialFor(texture);
        lastState.current.eye = eye;
      }
    }

    // Talk: cycle the mouth textures at ~9 fps while speaking.
    const mouth = talking
      ? TALK_MOUTHS[Math.floor(t / TALK_INTERVAL) % TALK_MOUTHS.length]
      : DEFAULT_MOUTH;
    if (mouthRef.current && lastState.current.mouth !== mouth) {
      const url = MOUTH_LAYER?.states?.[mouth] ?? MOUTH_LAYER?.url;
      const texture = url ? textures.get(url) : null;
      if (texture) {
        mouthRef.current.material = materialFor(texture);
        lastState.current.mouth = mouth;
      }
    }
  });

  return (
    <>
      <group ref={groupRef}>
        <group ref={rotorRef}>
          {HARI.layers.map((layer, index) => {
            const state =
              layer.id === "eyes"
                ? lastState.current.eye ?? "open"
                : layer.id === "mouth"
                  ? lastState.current.mouth ?? DEFAULT_MOUTH
                  : null;
            const stateUrl = state ? layer.states?.[state] : null;
            const texture =
              textures?.get(stateUrl ?? layer.url) ?? textures?.get(layer.url);
            if (!texture) return null;

            const isEye = layer.id === "eyes";
            const isMouth = layer.id === "mouth";

            return (
              <mesh
                key={layer.id}
                ref={isEye ? eyeRef : isMouth ? mouthRef : undefined}
                geometry={PLANE}
                material={materialFor(texture)}
                position={[0, height / 2, index * 0.001]}
                renderOrder={index}
              />
            );
          })}
        </group>
      </group>
      <BlobShadow
        shadowRef={shadowRef}
        materialRef={shadowMaterialRef}
        size={0.72}
      />
    </>
  );
}


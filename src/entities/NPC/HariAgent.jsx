// Hari as an in-world AI agent: a camera-facing layered avatar with blink and
// viseme states, plus the shared blob shadow. Textures are loaded once and
// shared by every agent on the page.

import { useEffect, useRef, useState } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { HARI } from "../../ar/assets/hari";
import { BlobShadow } from "../../ar/character/BlobShadow";

const AVATAR_HEIGHT = 1.32;
const TALK_INTERVAL = 110;
const _position = new THREE.Vector3();
const _quaternion = new THREE.Quaternion();
const _euler = new THREE.Euler();

let helper = null;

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

export function HariAgent({ talking = false }) {
  const textures = useHariTextures();
  const [eyeState, setEyeState] = useState("open");
  const [mouthState, setMouthState] = useState(HARI.defaultMouth ?? "smile");
  const groupRef = useRef();
  const rotorRef = useRef();
  const shadowRef = useRef();
  const shadowMaterialRef = useRef();
  const phase = useRef(Math.random() * Math.PI * 2);
  const camera = useThree((state) => state.camera);
  const height = AVATAR_HEIGHT;
  const width = height * (HARI.canvas.width / HARI.canvas.height);

  // Independent blink cycle per agent, so the crowd doesn't synchronise.
  useEffect(() => {
    let alive = true;
    const timers = [];
    const later = (fn, ms) => {
      const id = setTimeout(fn, ms);
      timers.push(id);
    };
    const schedule = () => {
      later(() => {
        if (!alive) return;
        setEyeState("half");
        later(() => setEyeState("closed"), 45);
        later(() => setEyeState("half"), 120);
        later(() => setEyeState("open"), 175);
        schedule();
      }, 2800 + Math.random() * 2800);
    };
    schedule();
    return () => {
      alive = false;
      for (const id of timers) clearTimeout(id);
    };
  }, []);

  useEffect(() => {
    if (!talking) {
      setMouthState(HARI.defaultMouth ?? "smile");
      return undefined;
    }
    const cycle = HARI.talkMouths?.length
      ? HARI.talkMouths
      : ["ai", "e", "o", "smile", "rest"];
    let index = 0;
    setMouthState(cycle[0]);
    const id = setInterval(() => {
      index = (index + 1) % cycle.length;
      setMouthState(cycle[index]);
    }, TALK_INTERVAL);
    return () => clearInterval(id);
  }, [talking]);

  useFrame((state) => {
    const group = groupRef.current;
    if (!group) return;

    group.position.y = Math.sin(state.clock.elapsedTime * 1.7 + phase.current) * 0.018;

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
  });

  return (
    <>
      <group ref={groupRef}>
        <group ref={rotorRef}>
          {HARI.layers.map((layer, index) => {
            const state =
              layer.id === "eyes"
                ? eyeState
                : layer.id === "mouth"
                  ? mouthState
                  : null;
            const url = state ? layer.states?.[state] : layer.url;
            const texture = textures?.get(url);
            if (!texture) return null;
            return (
              <mesh
                key={layer.id}
                position={[0, height / 2, index * 0.001]}
                renderOrder={index}
              >
                <planeGeometry args={[width, height]} />
                <meshBasicMaterial
                  map={texture}
                  transparent
                  opacity={1}
                  depthWrite={false}
                  alphaTest={0.01}
                  side={THREE.DoubleSide}
                  toneMapped={false}
                />
              </mesh>
            );
          })}
        </group>
      </group>
      <BlobShadow
        shadowRef={shadowRef}
        materialRef={shadowMaterialRef}
        size={0.9}
      />
    </>
  );
}

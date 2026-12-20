// Scene layer: Hari, the layered avatar. Every layer from avatar.json is a
// transparent plane on the same 566x724 billboard; the shared rig handles
// placement, scale easing, camera-facing yaw, and the blob shadow.

import { useEffect, useRef, useState } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { BlobShadow } from "./BlobShadow";
import { useCharacterRig } from "./useCharacterRig";

const TALK_INTERVAL = 110;

function configureTexture(texture) {
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.needsUpdate = true;
  return texture;
}

function stateFor(layer, eyeState, mouthState) {
  if (layer.id === "eyes") return eyeState;
  if (layer.id === "mouth") return mouthState;
  return null;
}

export function AvatarBillboard({
  avatar,
  animation = "idle",
  scale = 1,
  shadow = true,
  targetRef,
  epoch = 0,
}) {
  const height = avatar.height ?? 1.25;
  const width = height * (avatar.canvas.width / avatar.canvas.height);
  const rig = useCharacterRig({
    targetRef,
    scale,
    epoch,
    shadow,
    characterHeight: height,
    shadowScale: 0.7,
  });

  const [textures, setTextures] = useState(null);
  const [eyeState, setEyeState] = useState("open");
  const [mouthState, setMouthState] = useState(avatar.defaultMouth ?? "smile");
  const stackRef = useRef();

  useEffect(() => {
    let cancelled = false;
    const loader = new THREE.TextureLoader();
    const urls = avatar.layers.flatMap((layer) => [
      layer.url,
      ...Object.values(layer.states ?? {}),
    ]).filter(Boolean);
    const loaded = new Map();
    let remaining = urls.length;

    for (const url of urls) {
      loader.load(
        url,
        (texture) => {
          configureTexture(texture);
          loaded.set(url, texture);
          remaining -= 1;
          if (remaining === 0 && !cancelled) setTextures(loaded);
        },
        undefined,
        () => {
          remaining -= 1;
          if (remaining === 0 && !cancelled) setTextures(loaded);
        }
      );
    }

    return () => {
      cancelled = true;
      for (const texture of loaded.values()) texture.dispose();
      setTextures(null);
    };
  }, [avatar]);

  // Blink: natural single / double blinks (open → half → closed → half → open).
  useEffect(() => {
    let alive = true;
    const timers = [];
    const later = (fn, ms) => {
      const id = setTimeout(fn, ms);
      timers.push(id);
    };
    const [min, max] = avatar.blink?.interval ?? [2300, 5400];
    const doubleChance = avatar.blink?.doubleChance ?? 0.55;
    const half = avatar.blink?.half ?? 42;
    const closed = avatar.blink?.closed ?? 70;
    let first = true;

    const runBlink = (done) => {
      const step = (fn, ms) =>
        later(() => {
          if (alive) fn();
        }, ms);
      step(() => setEyeState("half"), 0);
      step(() => setEyeState("closed"), half);
      step(() => setEyeState("half"), half + closed);
      step(() => setEyeState("open"), half * 2 + closed);
      later(() => {
        if (alive) done();
      }, half * 2 + closed + 1);
    };

    const schedule = () => {
      const wait = min + Math.random() * Math.max(0, max - min);
      later(() => {
        if (!alive) return;
        const double = first || Math.random() < doubleChance;
        first = false;
        runBlink(() => {
          if (!double) {
            schedule();
            return;
          }
          later(() => {
            if (!alive) return;
            runBlink(() => schedule());
          }, 105 + Math.random() * 55);
        });
      }, wait);
    };

    schedule();
    return () => {
      alive = false;
      for (const id of timers) clearTimeout(id);
    };
  }, [avatar]);

  // Talk: cycle a handful of mouth shapes; idle uses the gentle default.
  useEffect(() => {
    const cycle =
      animation === "talk"
        ? avatar.talkMouths?.length
          ? avatar.talkMouths
          : ["ai", "e", "o", "smile", "rest"]
        : [avatar.defaultMouth ?? "smile"];

    let index = 0;
    setMouthState(cycle[0]);
    if (cycle.length === 1) return undefined;
    const id = setInterval(() => {
      index = (index + 1) % cycle.length;
      setMouthState(cycle[index]);
    }, TALK_INTERVAL);
    return () => clearInterval(id);
  }, [animation, avatar]);

  useFrame(() => {
    const opacity = 0.15 + 0.85 * rig.easeRef.current;
    stackRef.current?.traverse((child) => {
      if (child.material) child.material.opacity = opacity;
    });
  });

  return (
    <>
      <group ref={rig.groupRef} position={[0, 0, 0]}>
        <group ref={rig.rotorRef}>
          <group ref={stackRef}>
            {avatar.layers.map((layer, index) => {
              const state = stateFor(layer, eyeState, mouthState);
              const url = state ? layer.states?.[state] : layer.url;
              const texture = url ? textures?.get(url) : null;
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
                    opacity={0}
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
      </group>
      <BlobShadow shadowRef={rig.shadowRef} materialRef={rig.shadowMaterialRef} />
    </>
  );
}

// src/world/props/OfficeLights.jsx
//
// Cinematic office rig: cool ceiling canopy fixtures + warm desk practicals.
// No HDRI, no shadow maps; built for a static web scene.

import { useEffect, useMemo } from "react";
import { useGLTF } from "@react-three/drei";
import * as THREE from "three";
import { getActiveWorld } from "../registry";

// Cool ceiling fixtures (x, y, z) — key light.
const CEILING = [
  [-8.1, 2.92, 1.6],
  [-6.3, 2.92, 1.8],
  [-2.2, 2.92, 1.8],
  [-4.6, 2.92, 4.7],
  [-5.5, 2.92, 4.9],
  [0.2, 2.92, 4.9],
  [4.4, 2.92, 0.5],
  [12.2, 2.92, 3.0],
];

// Warm practicals on desks/counters — accent light.
const PRACTICALS = [
  [-8.1, 1.32, 1.6], // reception counter
  [-5.5, 1.28, 4.9], // Michael desk
  [0.2, 1.24, 4.9], // conference table
  [4.4, 1.12, 0.5], // kitchen counter
  [12.2, 1.2, 3.0], // right wing
];

export function OfficeLights() {
  const world = getActiveWorld();
  const { scene } = useGLTF(world.glb);

  useEffect(() => {
    scene.traverse((o) => {
      if (o.isMesh && o.material) {
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        mats.forEach((m) => {
          m.side = THREE.DoubleSide;
          m.needsUpdate = true;
        });
      }
    });
  }, [scene]);

  const rig = useMemo(
    () => (
      <group>
        {/* glowing ceiling panels */}
        {CEILING.map(([x, y, z], i) => (
          <mesh key={`panel-${i}`} position={[x, y + 0.14, z]} rotation={[Math.PI / 2, 0, 0]}>
            <planeGeometry args={[1.55, 0.34]} />
            <meshStandardMaterial
              color="#0a0b0d"
              emissive="#fff0da"
              emissiveIntensity={2.4}
              side={THREE.DoubleSide}
            />
          </mesh>
        ))}

        {/* cool canopy light */}
        {CEILING.map(([x, y, z], i) => (
          <pointLight
            key={`ceil-${i}`}
            position={[x, y - 0.12, z]}
            color="#f3e9d7"
            intensity={9.5}
            distance={10}
            decay={2}
          />
        ))}

        {/* warm practicals with visible bulb */}
        {PRACTICALS.map(([x, y, z], i) => (
          <group key={`prac-${i}`} position={[x, y, z]}>
            <pointLight color="#ffa85c" intensity={7.4} distance={4.4} decay={2} />
            <mesh>
              <sphereGeometry args={[0.045, 12, 10]} />
              <meshStandardMaterial
                color="#2a1a0e"
                emissive="#ffa85c"
                emissiveIntensity={3.2}
                toneMapped={false}
              />
            </mesh>
          </group>
        ))}
      </group>
    ),
    []
  );

  if (world.id !== "lko_openworld") return null;

  return rig;
}

useGLTF.preload("/models/worlds/office.glb?v=20261216b");



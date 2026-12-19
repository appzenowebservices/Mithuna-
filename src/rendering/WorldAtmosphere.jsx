// src/rendering/WorldAtmosphere.jsx
//
// Office atmosphere: BlenderKit studio-panel interior HDRI used for both
// soft reflections and a blurred background; warm lights do the shaping.

import { Environment } from "@react-three/drei";
import { THEMES } from "../world/registry";

export function WorldAtmosphere({ themeKey = "sunset_bazaar", baked = false }) {
  const t = THEMES[themeKey] ?? THEMES.sunset_bazaar;
  return (
    <>
      <color attach="background" args={[t.background]} />
      <fog attach="fog" args={[t.fog?.[0] ?? t.background, 45, 160]} />
      <Environment
        files="/hdri/office_waiting_1k.exr"
        background={true}
        environmentIntensity={baked ? 0.35 : 0.55}
        backgroundBlurriness={0.75}
        backgroundIntensity={0.55}
        resolution={128}
        frames={1}
      />
      <ambientLight intensity={baked ? 0.08 : 0.12} color="#ffe7cf" />
      <hemisphereLight args={["#ffe9d2", "#2a1f1a", baked ? 0.05 : 0.12]} />
      <directionalLight
        position={[-12, 7, 5]}
        intensity={0.22}
        color="#ffd9b0"
        castShadow={false}
      />
    </>
  );
}



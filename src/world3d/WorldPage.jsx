// /world — the voxel street and the Nischal sprite together in a real 3D view
// (orbit camera, no camera feed). Same scene modules as /ar-feature, so the
// character and world stay identical across both pages.

import { useCallback, useRef, useState } from "react";
import { Canvas } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import { VoxelStreet } from "../ar/world/VoxelStreet";
import { SpriteBillboard } from "../ar/character/SpriteBillboard";
import { SPRITE_CHARACTER_KEYS, animationsOf, resolveCharacter } from "../ar/assets/characters";
import "./world3d.css";

export function WorldPage() {
  const [characterKey, setCharacterKey] = useState(SPRITE_CHARACTER_KEYS[0]);
  const [animation, setAnimation] = useState("idle");
  const targetRef = useRef({ x: 0.35, z: -1.4 });

  const sheet = resolveCharacter(characterKey);
  const animations = animationsOf(sheet);

  const handleCharacter = useCallback((key) => {
    setCharacterKey(key);
    const next = resolveCharacter(key);
    const available = animationsOf(next);
    setAnimation((current) => (available.includes(current) ? current : "idle"));
  }, []);

  return (
    <div className="world-root">
      <Canvas
        dpr={[1, 2]}
        shadows={false}
        camera={{ position: [2.9, 1.9, 2.4], fov: 55 }}
        gl={{ antialias: true }}
      >
        <color attach="background" args={["#181521"]} />
        <fog attach="fog" args={["#181521", 14, 30]} />

        <hemisphereLight args={["#dfe9ff", "#2b2637", 0.85]} />
        <directionalLight position={[3.2, 5, 2.2]} intensity={1.7} />
        <pointLight position={[-2.6, 2.6, 1.6]} intensity={5} distance={10} color="#8fd0ff" />

        <VoxelStreet />

        <SpriteBillboard
          sheet={sheet}
          animation={animation}
          scale={1}
          shadow
          targetRef={targetRef}
          epoch={0}
        />

        <OrbitControls
          target={[0.2, 0.9, -1.2]}
          enableDamping
          dampingFactor={0.08}
          minDistance={1.6}
          maxDistance={14}
          maxPolarAngle={Math.PI / 2.05}
        />
      </Canvas>

      <div className="world-hud">
        <div className="world-title">
          <span className="world-kicker">MITHUNA · VOXEL WORLD</span>
          <b>{sheet.name} in the market lane</b>
        </div>
        <div className="world-actions">
          {SPRITE_CHARACTER_KEYS.map((key) => (
            <button
              key={key}
              className={`world-btn${characterKey === key ? " on" : ""}`}
              onClick={() => handleCharacter(key)}
            >
              {key}
            </button>
          ))}
          <span className="world-sep" />
          {animations.map((name) => (
            <button
              key={name}
              className={`world-btn${animation === name ? " on" : ""}`}
              onClick={() => setAnimation(name)}
            >
              {name}
            </button>
          ))}
        </div>
        <div className="world-links">
          <a href="/">Landing</a>
          <a href="/ar-feature">AR feature</a>
          <a href="/simulation">Console</a>
        </div>
        <div className="world-hint">drag to orbit · scroll to zoom</div>
      </div>
    </div>
  );
}

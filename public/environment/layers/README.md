# Space → Ground layers

Two transparent plates to sit between your scroll sky and the avatar/UI.

| Layer | File | Use |
|---|---|---|
| **Earth (mid)** | `earth_layer.webp` (80 KB) | planet limb appearing as you leave deep space |
| **Ground (base)** | `ground_layer.webp` (165 KB) | layered hill silhouettes at the base of the scene |
| fallback PNGs | `.png` | Safari/older engines |

All are 2560×1440 with alpha; `-1920.webp` variants (55–57 KB) are for cheaper loads.

## Stacking

```
sky (scroll)  →  earth (mid)  →  ground (base)  →  avatar / UI
```

## Three.js (planes)

```js
const loader = new THREE.TextureLoader();

const earth = new THREE.Mesh(
  new THREE.PlaneGeometry(40, 22.5),
  new THREE.MeshBasicMaterial({
    map: loader.load("/environment/layers/earth_layer.webp"),
    transparent: true,
    depthWrite: false,
  })
);
earth.position.set(0, -6, -10);

const ground = new THREE.Mesh(
  new THREE.PlaneGeometry(48, 27),
  new THREE.MeshBasicMaterial({
    map: loader.load("/environment/layers/ground_layer.webp"),
    transparent: true,
    depthWrite: false,
  })
);
ground.position.set(0, -13, -5);

scene.add(earth, ground);
```

Parallax tip: move `earth` at ~0.3× the camera/scroll delta and `ground` at ~1.1× to fake depth.

## CSS fallback

```css
.earth  { background: url("/environment/layers/earth_layer.webp") bottom center / contain no-repeat; }
.ground { background: url("/environment/layers/ground_layer.webp") bottom center / 100% auto no-repeat; }
```

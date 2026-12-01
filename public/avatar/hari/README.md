# Hari — Avatar Package

Static 2D cut-out avatar for Mithuna. Driven by TTS visemes + blink; rendered by swapping sprites.

## Contents

```
avatar/hari/
├─ avatar.json            # manifest: canvas, anchor, layer stack (z-order), states, phoneme map
├─ timeline.schema.json   # JSON schema for timed state events
├─ timeline.sample.json   # example speech + blink timeline
├─ sprites/               # transparent PNGs, all 2560×1440, same anchor
│  ├─ back_hair.png
│  ├─ torso.png
│  ├─ scarf.png
│  ├─ head.png
│  ├─ eyes_open|half|closed.png
│  ├─ brows.png
│  ├─ mouth_rest|smile|mbp|ai|e|o|u|fv|l.png
│  ├─ front_hair.png
│  └─ headphones.png
└─ previews/
   ├─ hari_talk.mp4 / .gif
   └─ hari_blink.gif
```

## Rendering

1. Draw `avatar.json.layers` in array order (bottom → top):
   `back_hair → torso → scarf → head → eyes → brows → mouth → front_hair → headphones`
2. Static layers use `file`; animated layers (`eyes`, `mouth`) pick a state from `states`.
3. All sprites share the same 2560×1440 canvas — same destination rect, no offsets.
4. Swap **hard** (no cross-fade).
5. Scale the whole canvas to the viewport, preserving aspect.

## Driving it

Consume `timeline.sample.json`-shaped data:

```js
events.forEach(e => scheduleAt(e.t, () => setState(e.track, e.value)));
```

- `t` in **seconds from clip start**, `track`: `mouth` | `eyes`.
- Minimum useful mouth hold ≈ **60 ms**.

### From TTS

Map phonemes with `avatar.json.phonemeMap`; if the TTS emits viseme ids, map them onto:
`rest, smile, mbp, ai, e, o, u, fv, l`.

### Blink

4 frames @ 24 fps (`open → half → closed → half → open`, ~166 ms); trigger every 3–6 s, randomly.

## Notes

- Alpha required; PNGs use straight alpha.
- 2K sprites are fine for 1080p output; close-ups beyond 1:1 need the Krita masters.
- Blender project and Krita master live outside this repo; this folder is the runtime contract.

## Runtime bundle

`runtime/` contains the same layers cropped to the 566×724 content frame for the WebGL billboard. `face.png` is a 384×384 head-and-shoulders crop used by the simulation's agent cards. Regenerate them after changing the sprites:

```sh
python scripts/prepare-hari-layers.py
```


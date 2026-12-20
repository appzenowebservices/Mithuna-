# Indian Male — 3D Character (`CHR_indian_male`, current: **v006**)

Rigged MPFB base character with a tutorial-style skin shader, **9 retargeted body animation clips**
from `03-animation/library/clips`, and (new in v006) a working **facial-expression / viseme
solution** on `Indian_Male_Body`. Packaged as a standalone character asset.

- **v001** — first retarget pass (raw world-space orientation copy). Superseded.
- **v002** — added per-bone rest-roll/twist correction + delta feet; fixed twisted shoulders/sleeves
  and torn jacket collar. Superseded.
- **v003** — v002 plus jacket/inner-shirt chest tailoring baked into the rest mesh of
  `Indian_Male_Clothes`. Superseded.
- **v004** — v003 plus torso/spine/neck/shoulder-girdle rest-relative delta retargeting, removing
  the chest-pushed-out/arched-back posture. Superseded: the delta-driven shoulder girdle made the
  shoulders slope/lean inward in arms-down poses.
- **v005** — keeps v004’s torso, spine, neck and head delta fix and v003’s tailored clothes, but
  returns **`clavicle.L/R` and `shoulder01.L/R`** to the absolute-source + rest-roll twist-correction
  mapping. Result: upright torso **and** open, level, broader shoulders without inward collapse.
- **v006 (current)** — v005 body, 137-bone rig, clothes, shader and 9 body clips **untouched**, plus
  the **MPFB facial shape-key solution**: 89 facial keys on `Indian_Male_Body` (52 ARKit face units,
  22 Microsoft visemes, 15 Meta visemes), a `Face_Controls` object with 21 sliders + 45 drivers,
  7 `Face_*` expression/viseme actions, and a re-exported GLB with 89 morph targets + facial morph
  tracks. See **Facial expressions (v006)** below.

`v001`–`v005` files are kept alongside for comparison and are superseded by `v006`.

## Files (current version = v006)

| File | What it is |
|---|---|
| `CHR_indian_male_character_v006.blend` | Source Blender scene — packed textures, 30 fps, skin shader, presentation camera/lights, 9 body actions + muted NLA tracks on `Indian_Male_Rig`, plus `Face_Controls` (collection `Facial_Controls`) with 7 `Face_*` actions and 45 shape-key drivers. Includes text block `README_Face_v006`. Opens on **Idle** frame 1 (rig `Idle`, Face_Controls `Face_Idle`). |
| `CHR_indian_male_character_v006.glb` | Skinned character + rig + **89 morph targets** on the body + **16 embedded glTF animations** (the 9 body clips, with `Idle` and `Talking` carrying a morph `weights` track, plus 7 morph-only `Face_*` animations). |
| `animations/CHR_indian_male_anim_<clip>_v005.fbx` | Rig-only retargeted clip exports (one per library clip) on `Indian_Male_Rig`. **Unchanged since v005** and valid for v006 — the rig and all 9 clips are identical; FBX carries rig animation only (no facial keys). |
| `previews/` | `CHR_indian_male_face_sheet_v006.jpg` (8 expressions: Neutral, Blink, Smile, Angry, Sad, Surprise, Talk_AA, Talk_O rendered through the driver pipeline), plus v005 portrait/fullbody/animation contact sheets and legacy v001–v005 previews. |
| `textures/` | Generated 2048² skin maps (diffuse, normal, roughness, spec/occlusion) — also packed in the `.blend` and `.glb`. |
| `_manifest.json` | Current v006 file list, hashes, facial setup, GLB morph/animation data, clip table, retarget/tailoring notes and version history. |

## Character

- **Base:** MPFB universal young-male phenotype, 1.73 m to hair top, rigged with MPFB
  `default_no_toes` (**137 bones**, A-pose rest, octahedral display, In Front enabled) — the facial
  bones and helper chains are kept intact.
- **Meshes (9, all skinned to `Indian_Male_Rig`):** `Indian_Male_Body`, `_Eyes` (brown, glossy
  cornea coat), `_Eyebrows` (`eyebrow004`, softened), `_Eyelashes` (`eyelashes01`, softened),
  `_Teeth`, `_Tongue`, `_Hair` (`short02` hair), `_Clothes` (`male_casualsuit05` shirt + field
  jacket + jeans), `_Shoes` (`shoes04`).
- **Clothes tailoring (from v003, baked into `Indian_Male_Clothes` rest vertices, UVs/weights
  unchanged):** jacket torso narrowed **7%** in X (smoothly fading along sleeve roots) and
  compressed **15.5%** in Y depth through the chest; inner shirt body compressed **6.5%** in X and
  **15.5%** in Y through the chest. In rest the frontmost jacket chest moves back **2.78 cm**
  (Y −0.1842 → −0.1564) and inner shirt **2.41 cm** (−0.1603 → −0.1362); the separate collar band
  around the neck is left untouched.
- **v004/v005 torso retarget fix:** the 5-bone MPFB spine plus `neck01–03` and `head` receive
  **source bend deltas** `D = Q_source_pose × Q_source_rest⁻¹` applied to their own rest
  orientation (`Q_target_desired = D × Q_target_rest`), instead of copying raw X-Bot world
  orientations. MPFB’s rest spine leans slightly back; X-Bot’s rest spine is straighter, so v003’s
  absolute copy straightened the target spine and pushed the chest/ribcage forward. Delta mapping
  preserves the target’s rest S-curve and adds only the animation’s real spine bends.
- **v005 shoulder-girdle fix:** `clavicle.L/R` and `shoulder01.L/R` use the absolute-source
  orientation with the constant rest-roll/twist correction (same handling as v003 limbs) instead
  of v004’s delta mapping. Delta-driving the shoulder girdle narrowed/sloped the shoulders inward
  in arms-down Idle; absolute+C keeps the shoulders open, level and broader while the v004 spine
  fix keeps the chest upright. Arms, fingers and legs keep v002’s twist correction; feet keep
  delta mapping.
- **Skin shader (`Indian_Male_Skin`, 6 labelled node frames in Shading workspace):**
  1. Diffuse — MPFB skin albedo graded to a warm medium-brown Indian tone (6% desaturation)
  2. Normal — tangent-space pores/micro-relief map, strength **0.15**
  3. Roughness — generated map remapped **0.52–0.72** for a matte finish
  4. Spec / Occlusion — pore map → `Specular IOR Level` **0.14–0.36**
  5. Subsurface — diffuse **Blue** channel → **reversed EASE Color Ramp** (0.06→0.20, 0.48→0.02)
     → `Subsurface Weight`; radius `(1.0, 0.50, 0.32)`, scale `0.006`
  6. Principled BSDF — coat 0, sheen 0.025
- **Collections in the `.blend`:** `Indian_Male_Character` (the asset — 9 meshes + rig),
  `Presentation_Portrait` (slate backdrop, studio floor, 5 lights, `Camera_Portrait`,
  `Camera_FullBody`), and **`Facial_Controls`** (`Face_Controls` empty only — kept out of
  `Indian_Male_Character` so exports don’t pick it up).
- **Render setup saved in file:** Cycles CPU, 64 samples + denoise, 1200×1500, AgX Medium High
  Contrast, 30 fps.
- Hero preview PNGs show the clean A-pose rest (model/clothes unchanged from v003); animation
  contact sheets show the v005 deforming poses; the v006 face sheet shows the 8 rendered expressions.

## Facial expressions (v006)

Macro + viseme facial animation driven by **shape keys on `Indian_Male_Body`**; the rig and all
body clips are unchanged, so facial and body animation play together at 30 fps.

### Shape keys (94 on `Indian_Male_Body`)

- **5 original MPFB keys — preserved, never zero/delete:** `Basis` + 4 `$md-*` target keys
  (`$md-$as-$ma-$yn`, `$md-$ca-$ma-$yn`, `$md-$af-$ma-$yn` = **0.3268**,
  `$md-universal-$ma-$yn-$av$mu-$av$wg` = **0.9902**). These hold the character’s face/eye fit.
- **89 new facial keys** loaded with `bpy.ops.mpfb.load_face_shape_keys()` from MPFB community target
  packs installed via `mpfb.load_pack` (`faceunits01`, `visemes01`, `visemes02`):
  - **52 ARKit face units** — `browDownLeft/Right`, `browInnerUp`, `browOuterUpLeft/Right`,
    `cheekPuff`, `cheekSquintLeft/Right`, `eyeBlinkLeft/Right`, `eyeLookDown/In/Out/Up Left/Right`,
    `eyeSquintLeft/Right`, `eyeWideLeft/Right`, `jawForward/Left/Open/Right`,
    `mouthClose`, `mouthDimpleLeft/Right`, `mouthFrownLeft/Right`, `mouthFunnel`, `mouthLeft/Right`,
    `mouthLowerDownLeft/Right`, `mouthPressLeft/Right`, `mouthPucker`, `mouthRollLower/Upper`,
    `mouthShrugLower/Upper`, `mouthSmileLeft/Right`, `mouthStretchLeft/Right`,
    `mouthUpperUpLeft/Right`, `noseSneerLeft/Right`, `tongueOut`.
  - **22 Microsoft-style viseme keys** — `aa_02`, `aa_ah_ax_01`, `ao_03`, `aw_09`, `ay_11`,
    `d_t_n_19`, `er_05`, `ey_eh_uh_04`, `f_v_18`, `h_12`, `k_g_ng_20`, `l_14`, `ow_08`, `oy_10`,
    `p_b_m_21`, `r_13`, `sh_ch_jh_zh_16`, `sil_00`, `s_z_15`, `th_dh_17`, `w_uw_07`,
    `y_iy_ih_ix_06` (at rest by default — available for viseme-level lip sync).
  - **15 Meta-style viseme keys** — `viseme_aa`, `viseme_CH`, `viseme_DD`, `viseme_E`, `viseme_FF`,
    `viseme_I`, `viseme_kk`, `viseme_nn`, `viseme_O`, `viseme_PP`, `viseme_RR`, `viseme_sil`,
    `viseme_SS`, `viseme_TH`, `viseme_U` (wired 1:1 to `Face_Controls` sliders).
- Packs are installed globally in the user MPFB data folder
  (`…\Blender\5.2\extensions\.user\user_default\mpfb\data\packs\` and `targets\faceunits\`,
  `targets\visemes\`); to reload on a fresh copy, enable the scene props `MPFB_FAOP_visemes01`,
  `MPFB_FAOP_visemes02`, `MPFB_FAOP_faceunits01` and run `mpfb.load_face_shape_keys()`.

### `Face_Controls` (collection `Facial_Controls`, at face height, hidden from render)

- **21 custom-property sliders (0–1):** `Smile`, `Angry`, `Sad`, `Surprise`, `Blink`, `Jaw_Open`
  + 15 `viseme_*` sliders. Select `Face_Controls` → **Object Properties → Custom Properties**.
- **45 drivers** map sliders → shape keys: 30 ARKit keys receive additive macro contributions
  (e.g. `Smile`: mouthSmile 0.82, dimple 0.25, cheekSquint 0.45, eyeSquint 0.25, mouthUpperUp 0.16;
  `Angry`: browDown 0.85, browInnerUp 0.18, noseSneer 0.35, mouthPress 0.45, mouthFrown 0.25,
  jawForward 0.10, eyeSquint 0.20; `Sad`: browInnerUp 0.85, browOuterUp 0.35, mouthFrown 0.65,
  mouthLowerDown 0.18, eyeSquint 0.15, jawOpen 0.04; `Surprise`: browInnerUp 0.75, browOuterUp 0.88,
  eyeWide 0.82, jawOpen 0.55, mouthFunnel 0.18, mouthUpperUp 0.18; `Blink`: eyeBlink 1.0,
  eyeSquint 0.08; `Jaw_Open`: jawOpen 1.0) and 15 Meta viseme keys are driven 1:1 by `viseme_*`.
- **Because `Face_Idle` is the active action on `Face_Controls` by default, clear its action
  (Action Editor → unlink / New) before hand-animating the sliders**, otherwise keyframes override
  the property values on frame change.

### `Face_*` actions (30 fps, stored on `Face_Controls`, fake-user + in GLB)

| Action | Frames | Type | What it drives |
|---|---|---|---|
| `Face_Idle` | 1–251 | loop (8.37 s) | Auto-blink ×3 (blink peaks frames 40–43, 116–119, 230–233) + faint smile 0.04–0.06; neutral otherwise |
| `Face_Blink` | 1–24 | loop (0.80 s) | Single blink, eyeBlink 1.0 at frames 12–15 |
| `Face_Smile` | 1–48 | hold (1.6 s) | Smile = 1.0 (mouthSmile 0.82, dimple 0.25, cheekSquint 0.45, eyeSquint 0.25, upper lip 0.16) |
| `Face_Angry` | 1–48 | hold | Angry = 1.0 (browDown 0.85, noseSneer 0.35, mouthPress 0.45, mouthFrown 0.25, jawForward 0.10, eyeSquint 0.20, browInnerUp 0.18) |
| `Face_Sad` | 1–48 | hold | Sad = 1.0 (browInnerUp 0.85, browOuterUp 0.35, mouthFrown 0.65, mouthLowerDown 0.18, eyeSquint 0.15, jawOpen 0.04) |
| `Face_Surprise` | 1–48 | hold | Surprise = 1.0 (browInnerUp 0.75, browOuterUp 0.88, eyeWide 0.82, jawOpen 0.55, mouthFunnel 0.18, upper lip 0.18) |
| `Face_Talk` | 1–48 | loop (1.6 s) | Viseme sequence: sil → PP 0.9 → aa 0.9 (+Jaw_Open 0.08) → O 0.85 → E 0.85 → aa 0.85 (+Jaw 0.06) → I 0.85 → U 0.85 → FF 0.85 → DD 0.85 → aa 0.8 (+Jaw 0.05) → sil |

**How to use:**

1. **Sliders (live):** open `CHR_indian_male_character_v006.blend`, select `Face_Controls`, clear the
   active action (or leave `Face_Idle` for auto-blink), set `Smile` / `Angry` / `Sad` / `Surprise` /
   `Blink` / `Jaw_Open` / `viseme_*` in Object Properties → Custom Properties. Keyframe the sliders
   for custom acting.
2. **Ready actions:** with `Face_Controls` selected, pick an action in **Dope Sheet → Action Editor**.
   Actions play in parallel with whatever body action `Indian_Male_Rig` is playing (they are on
   separate objects). Sync `Face_Idle` with body `Idle` (251f loop) and `Face_Talk` with body
   `Talking` (48f viseme loop repeated over 119f); `Face_Blink` / `Face_Smile` / `Face_Angry` /
   `Face_Sad` / `Face_Surprise` are 24–48f loops/holds — set keyframe extrapolation to hold or
   extrapolate constant as needed.
3. **Lip sync:** animate the 15 `viseme_*` sliders (or copy/retime `Face_Talk`) to audio timing and
   add `Jaw_Open` on wide vowels. A dedicated lip-sync add-on is **not** installed: the
   `iocgpoly_lip_sync` v2.3.2 extension was tried, but its Windows build only supports Python
   3.10/3.11 (Blender 5.2 runs Python 3.13), so it was removed. Manual / Rhubarb-style viseme
   timing on `Face_Controls` is the supported workflow.
4. **Do not** run “Apply All Shape Keys”, reorder keys, or zero the `$md-*` target keys in the
   `.blend` — the 89 facial keys assume the existing target-key values.

### GLB v006 (morph export)

> **Mithuna runtime copy:** the GLB served at `public/models/characters/indian_male/CHR_indian_male_character_v006.glb` was re-exported from this v006 `.blend` with the body's three MASK modifiers baked out (`Hide helpers`, `Delete.male_casualsuit05`, `Delete.shoes04`) so the hidden MPFB helper / interior geometry no longer ships (body 21,833 -> 8,660 vertices after splits; the source export ignored MASK modifiers because `export_apply=False`). The 4 constant `$md-*` keys are baked into the base mesh. The 137-joint rig, 9 meshes, 89 morph targets and 16 animations match v006; `Idle`, `Talking` and `Face_*` morph-weight tracks match the original GLB. Only the GLB ships under `public/`; the source `.blend`, `textures/` and FBX clips remain in `D:\3D\Projects\Games\Kaalvanta-MMO\02-art\characters\indian_male`, and `docs/characters/indian_male/` keeps this README, manifest and key previews.

- `Indian_Male_Body` carries **89 morph targets** with target names preserved (52 ARKit units,
  22 Microsoft visemes, 15 Meta visemes). The 4 constant `$md-*` target keys are **baked into the
  GLB base mesh** (Blender’s glTF exporter never writes default shape-key weights, so this keeps
  the GLB default face identical to the `.blend` — verified after re-import: 0.68 mm max deviation
  across the 7,992-vertex reference body). Default morph weights = 0 = neutral v006 face.
- **16 glTF animations:**
  - 9 body clips (`Fast Run`, `Idle`, `Jump`, `Looking Around`, `Sit To Stand`, `Sitting`,
    `Stand To Sit`, `Talking`, `Walking`) — 137-bone rig channels as in v005.
  - `Idle` and `Talking` each also carry a **morph `weights` channel** (412 channels total): `Idle`
    embeds the `Face_Idle` auto-blink/faint-smile loop; `Talking` embeds the `Face_Talk` viseme loop
    repeated across the 119 frames.
  - 7 **morph-only** animations `Face_Idle`, `Face_Blink`, `Face_Smile`, `Face_Angry`, `Face_Sad`,
    `Face_Surprise`, `Face_Talk` (1 channel each, `weights`), for facial layering in the engine.
- `Face_Controls` is an authoring UI only and is **not** exported to the GLB (same 147 nodes as
  v005). FBX exports remain rig-only and unchanged from v005.

## Animations

All clips were retargeted in Blender from the Mixamo X-Bot FBX files in
`03-animation/library/clips` onto `Indian_Male_Rig` at **30 fps**. In the `.blend` each clip is an
Action (fake-user saved) plus a muted NLA track of the same name; **Idle** is the active action.
Unmute an NLA track (and clear the active action) to preview it from NLA, or pick the Action in the
Dope Sheet → Action Editor.

| Clip (action / GLB animation) | FBX export (rig-only, unchanged since v005) | Frames | Seconds @30 | Facial (v006) | Notes |
|---|---|---|---|---|---|
| `Idle` | `CHR_indian_male_anim_idle_v005.fbx` | 1–251 | 8.33 | `Face_Idle` auto-blink + faint smile, **baked into GLB `Idle` weights** | In-place breathing/weight-shift loop; upright torso (v005) |
| `Walking` | `CHR_indian_male_anim_walking_v005.fbx` | 1–32 | 1.03 | — | In-place locomotion loop |
| `Fast Run` | `CHR_indian_male_anim_fast_run_v005.fbx` | 1–17 | 0.53 | — | In-place run loop (flight phases) |
| `Jump` | `CHR_indian_male_anim_jump_v005.fbx` | 1–79 | 2.60 | — | Crouch → airborne → land; vertical root motion |
| `Looking Around` | `CHR_indian_male_anim_looking_around_v005.fbx` | 1–191 | 6.33 | — | Standing turn/look, in-place |
| `Talking` | `CHR_indian_male_anim_talking_v005.fbx` | 1–119 | 3.93 | `Face_Talk` viseme loop, **baked into GLB `Talking` weights** | Standing talking gestures, in-place; visemes are generic, not audio-synced |
| `Sitting` | `CHR_indian_male_anim_sitting_v005.fbx` | 1–36 | 1.17 | — | Seated loop; hips offset behind rest (no chair mesh included) |
| `Stand To Sit` | `CHR_indian_male_anim_stand_to_sit_v005.fbx` | 1–68 | 2.27 | — | Stand → seated; root moves backward (+Y) |
| `Sit To Stand` | `CHR_indian_male_anim_sit_to_stand_v005.fbx` | 1–69 | 2.27 | — | Seated → stand; root moves forward (−Y) |

### Retarget method / notes (v005 retarget, carried into v006 unchanged)

- **Limbs (arms, fingers, legs):** `Q_desired = Q_source_pose × C`, where
  `C = Q_source_rest⁻¹ × Q_target_rest × S` and `S` is the minimal swing aligning the target’s rest
  local Y axis to the source’s rest bone direction. Cancels the constant T-pose-vs-A-pose roll twist
  that ballooned sleeves and tore the jacket collar in v001.
- **Torso / neck / head:** rest-relative delta mapping. Torso bones receive a piecewise quaternion
  slerp of source bend deltas through `Hips / Spine / Spine1 / Spine2` by target spine height,
  applied to the target’s own rest orientation. Neck/head likewise use
  `D = Q_source_pose × Q_source_rest⁻¹` applied to their target rest. This keeps MPFB’s natural
  rest spine curve and removes the chest-forward / arched-back posture while preserving the source
  head/torso motion. `clavicle.L/R` and `shoulder01.L/R` use absolute source orientation + rest-roll
  twist correction C (v005) so the shoulders stay open and level.
- **Feet & toes:** rest-relative delta mapping preserves the target’s own flat-foot rest shape;
  standing/sitting soles stay near the studio floor across sampled frames.
- **Root / pelvis:** lives on the `root` bone and follows source `Hips` rotation plus scaled
  translation (**0.891×**). `Walking`, `Fast Run`, `Idle`, `Looking Around`, `Talking` and `Jump`
  stay in place horizontally; the sitting/standing transitions keep authored forward/back root
  travel and are not loop-matched to each other.
- **No IK or floor constraints** are applied after baking; poses are baked FK on every frame.
  Mixamo clips carry no facial animation — in v006 the facial motion in the GLB comes only from the
  added shape-key morph tracks (`Idle`, `Talking`, `Face_*`), not from the source clips.
- **GLB:** imports as 9 skinned mesh nodes + armature under one skin, with 16 animations: the 9 body
  clips named `Fast Run`, `Idle`, `Jump`, `Looking Around`, `Sit To Stand`, `Sitting`,
  `Stand To Sit`, `Talking`, `Walking`, plus morph-only `Face_Angry`, `Face_Blink`, `Face_Idle`,
  `Face_Sad`, `Face_Smile`, `Face_Surprise`, `Face_Talk`.

## Version history

- **v001** — raw world-space orientation retarget; twisted shoulders/sleeves, torn jacket collar.
- **v002** — rest-roll/twist correction + delta feet; clean shoulders/collar, but padded jacket
  chest still looked puffed in arms-down poses.
- **v003** — jacket/inner-shirt chest tailoring (slimmer X width & Y depth) baked into rest mesh.
- **v004** — spine/neck/head/clavicle/shoulder01 delta mapping; fixed chest-out posture but made
  shoulders lean inward in arms-down poses.
- **v005** — torso/spine/neck/head delta mapping + absolute+C shoulder girdle: upright torso with
  open, level, broader shoulders in Idle, Talking, Walking, Fast Run, Jump, Sitting, Stand To Sit and
  Looking Around; verified in side and 3/4 close-up renders.
- **v006 (current)** — v005 body/rig/clips unchanged + facial solution: MPFB face shape-key packs
  loaded (52 ARKit face units, 22 Microsoft visemes, 15 Meta visemes; 4 original `$md-*` target keys
  preserved), `Face_Controls` empty with 21 sliders and 45 drivers, 7 `Face_*` actions (auto-blink
  idle, blink, smile, angry, sad, surprise, talk viseme loop), GLB re-exported with 89 morph targets
  and facial morph animations, expression sheet `previews/CHR_indian_male_face_sheet_v006.jpg`.

## Source / licence caveat

Animation source files: `03-animation/library/clips/*.fbx` (Mixamo X-Bot style, from
`D:/3D/Projects/Mithuna-Kaalvanta/02-art/characters/Hari/Models/`). Per
`03-animation/library/_Sources.md`, the licence of these Mixamo clips is **not recorded in the repo
yet — verify before shipping outside the slice**. MakeHuman System Assets (CC0) were used for the
MPFB skin/eyes/hair/clothes meshes. Facial target packs (`faceunits01`, `visemes01`, `visemes02`)
come from the MPFB pack repository — verify their pack licence before shipping.

# Simulation

The simulation owns the world.

Rendering serves only as a visualization layer — it does not drive simulation logic.

Entities exist as independent units of state.

Systems evolve entities by processing their components over time.

The Engine orchestrates all subsystems, mediating interactions and maintaining the simulation lifecycle.

---------------------------------------
Everything in Mithuna belongs to one of five categories.    

Simulation
The brain.

Systems
How the world evolves.

Entities
What exists.

Rendering
How the world is visualized.

Infrastructure
How data enters and leaves the simulation.


---------------------------------------
The mineral world, after billions of years, eventually learned to think through biology, and biology is now teaching minerals to think directly through silicon.
---------------------------------------
Reality
↓
Signal
↓
Data
↓
Information
↓
Knowledge
↓
Archetype
↓
Decision
↓
Action
↓
Reality
---------------------------------------

## Architecture

Mithuna Engine is the **visual reflex** of a three-part agent company:

| Pillar | Role | Location |
| --- | --- | --- |
| hermes-agent | Executor / brain. Runs the HTTP server on `:8765` (`hermes_server.py`). | `../hermes-agent` |
| paperclip | Control plane. Authoritative domain FSM (agents, issues, runs) on `:3100`. | `../paperclip` |
| **Mithuna Engine** | **Body and face.** Renders agents and reflects paperclip state. Decides how to *show* work, never what work to do. | this repo |

Mithuna subscribes to paperclip's company live-event stream (`/api/companies/:id/events/ws`) and to its REST API. Domain state flows **one way**:

```
paperclip events/API
   → paperclipStore  (snapshot: agentStatus, issueStatusByAgent, presence)
   → IntentResolver  (deterministic: status+issue ⇒ intent)
   → CharacterStateMachine + Animation/Expression drivers
   → rendered agent movement / pose / ring / label
```

Intent resolution is deterministic and pure (`src/simulation/intent/IntentResolver.js`): e.g. `in_progress` ⇒ `GO_TO_DESK`, `in_review` ⇒ `GO_TO_BOARDROOM`, `done` ⇒ `RETURN_TO_SPAWN`, `blocked` ⇒ `HOLD`, `running` ⇒ `WORK_TALK`. Directed intents cancel free wander; `IDLE` leaves the agent to NpcAgentDriver-style autonomy (wander, sit, wave/happy/look_around reactions).

### Degradation by design

Capabilities are probed from the loaded model (`capabilities.js`). The current `player.glb` has only a `walk` clip and no morph targets, so every non-walk state falls back to `walk`/`idle` and facial expressions become no-ops — the status ring + name bubble remain the source of truth. Nothing breaks when a clip or a face is missing.

### Running locally

```sh
# 1. paperclip (control plane) — its own repo, port 3100
cd ../paperclip && pnpm dev

# 2. hermes (executor) — HTTP server, port 8765
cd ../hermes-agent && env/Scripts/python.exe hermes_server.py
#   optional presence telemetry (reports agent.presence live events):
#   set PAPERCLIP_COMPANY_ID + PAPERCLIP_AGENT_ID (and optionally
#   PAPERCLIP_AGENT_API_KEY / PAPERCLIP_BASE_URL) before starting.

# 3. Mithuna Engine (client) — Vite dev server (default port 3000)
npm run dev
```

### Build & verify

```sh
npm ci            # install from package-lock.json (clean checkout)
npm run check     # fast guard: unit tests + production build
npm run build     # production build → dist/
npm run preview   # serve the built bundle locally
```

`npm run check` runs `node --test && npm run build`, so it fails the moment the production build (or the unit tests) breaks. Ports: paperclip `3100`, hermes `8765`, Mithuna dev `3000`.

The Vite server proxies `/api` and the live-event socket to paperclip. Open `/simulation`, pick a company with agents/issues, and watch the Hari agent avatars walk to desks, boardrooms, and spawn points as issue statuses change. `agent.presence` (reported by hermes) dims agents that go offline. Your own player character stays on the Nischal sprite (`?character=virgo` swaps it; `?model=glb` uses the rigged model). The AGENTS sidebar shows Hari's face in each agent card; a future per-agent face can be supplied as `agent.adapterConfig.avatarUrl` (or `adapterConfig.metadata.avatarUrl` / `agent.metadata.avatarUrl`).

### Routes

| Route | What it is |
| --- | --- |
| `/` | Landing page — a **Remotion** showcase (`@remotion/player`) with five animated scenes: kinetic intro, telemetry infographics, the hermes→paperclip→mithuna pipeline, an AR demo with Hari's layered avatar, and the CTA. Scene jumps, accent switching, scrubbing and keyboard control are wired straight into the player. |
| `/world` | Standalone 3D view — the code-built voxel market street with the Nischal sprite standing in it, orbit camera, idle/walk/dance switcher. Same scene modules as `/ar-feature`, no camera feed. |
| `/simulation` | The console (three.js world, Hari agent avatars, live events). Requires a Paperclip board sign-in; the player remains Nischal unless `?character=virgo` or `?model=glb`. |
| `/ar-feature` | Camera passthrough AR feature — place Hari's layered avatar or a sprite character in the real world. Opens on the holographic stage; the `WORLD` button cycles `off → stage → all → village`. |

### Simulation auth

Paperclip runs in authenticated mode, so `/simulation` opens an AuthGate instead of the console until a board session exists. The gate posts to `/api/auth/sign-in/email` through the same-origin `/api` proxy. The Vite proxy rewrites the upstream `Origin` to Paperclip’s origin and strips cookie `Domain`/`Secure` flags, so Better Auth issues a host-only session cookie for Mithuna’s own origin (`localhost:3000`). Subsequent company/agent/WebSocket requests then carry that cookie. The topbar and mobile dock have **SIGN OUT**, which also resets the Paperclip store and closes the live-event socket.

Do **not** set `VITE_PAPERCLIP_API_KEY` in the client env: a bearer token takes priority over the session in Paperclip’s actor middleware, so a stale/revoked board key turns every company request into 403. Mithuna now authenticates with the session cookie only.

For a production reverse proxy, keep `/api` same-origin and mirror those two headers:

```nginx
location /api/ {
  proxy_pass http://127.0.0.1:3100;
  proxy_set_header Host 127.0.0.1:3100;
  proxy_set_header Origin http://127.0.0.1:3100;
  proxy_set_header Cookie $http_cookie;
}
```

Better Auth’s `Set-Cookie` should be returned without a `Domain` attribute so the browser scopes it to the Mithuna host.

### Brand palette (locked)

Single source of truth: **`src/ui/tokens.css`** — imported by `simhud.css` (console + AR) and directly by the landing and `/world` styles. Opaque surfaces only: no colour gradients, no neon.

| Token | Value | Role |
| --- | --- | --- |
| `--brand-primary` | `#FFB39B` | peach — fills and accents |
| `--brand-secondary` | `#E9DCF7` | lilac tint — soft blocks |
| `--brand-accent` | `#C74B74` | raspberry — CTAs, kickers |
| `--brand-support` | `#3F7FB5` | calm sky — secondary accent |
| `--brand-lilac` | `#8B6BBF` | soft violet — tertiary accent |
| `--bg` | `#FDF7F2` | warm cream page |
| `--surface` / `--surface-2` / `--surface-3` | `#FFFFFF` / `#F8EEF6` / `#F0E6F9` | cards, controls, raised |
| `--border` / `--border-strong` | `#ECDBE4` / `#D9C3D2` | dividers, outlines |
| `--text` / `--text-muted` / `--text-dim` | `#352A40` / `#6D6079` / `#7F738C` | type |
| `--success` / `--warning` / `--danger` / `--info` | `#2F8F63` / `#A97610` / `#C94F5B` / `#3F7FB5` | status (emerald / amber / coral / blue) |

Rules: a bright pastel shell around dark 3D/video viewports, solid fills only, no neon, no colour gradients, borders from the border tokens. Shared motion lives in the same file (`mithuna-rise`, `mithuna-float`, `mithuna-breathe`, `mithuna-pulse`, `mithuna-drift`) and respects `prefers-reduced-motion`. The Remotion showcase keeps its own dark screen palette (`C` in `src/landing/showcase/bits.jsx`) so the video pops against the cream page. Legacy names (`--primary`, `--secondary`, `--accent`, `--accent-2`, `--accent-gradient`) alias the new values so older components keep working — new code should use the brand/semantic tokens.

### Typography

Google Fonts loaded in `index.html`, exposed as tokens in `src/ui/tokens.css`:

| Token | Family | Used for |
| --- | --- | --- |
| `--font-display` | **Shantell Sans** | hero, section headings, buttons, console tabs |
| `--font-hand` | **Caveat** | kickers, card numbers, hero accent script |
| `--font-body` | **Nunito** | body copy, console text, controls |
| `--font-mono` | **Space Mono** | telemetry, timestamps, technical labels |



The showcase lives in `src/landing/` — `showcase/MithunaShowcase.jsx` is the composition (scenes as React components; `inputProps` like `accent` re-render it live), `showcase/bits.jsx` holds the shared visual bits (backdrop, counters, charts, Hari's layered avatar, and a fully CSS-built voxel character). Because it is one composition, the same file renders to MP4 server-side with `@remotion/renderer` (headless Chrome) — install it and run `npx remotion render` style tooling when you need exported video rather than the in-browser player.


### AR feature (`/ar-feature`)

A separate mobile-first page that composites a three.js character into the live camera feed.

- Open `http://localhost:3000/ar-feature` (dev) or `https://<host>/ar-feature` (prod; nginx SPA fallback serves it).
- **Permission flow**: the gate asks for camera on tap (iOS requires the gesture). Denied/unavailable → use **DEMO MODE** (solid pastel studio backdrop, no camera).
- **Place/anchor**: tap the floor to place, drag anywhere to grab and move. Position is damped (no jitter) and the character lands with an ease-out drop; a soft blob shadow keeps it grounded.
- **Characters**: registered in `src/ar/assets/characters.js`:
  - **Hari** — layered 2D avatar from `public/avatar/hari/` (back hair, torso, scarf, head, eyes, brows, mouth, front hair, headphones). Blinks every 3–6 s and has an **IDLE / TALK** viseme loop. Default character; opens on the `stage` world.
  - **Nischal** — sprite sheets from `public/sprite/`: idle (5×5, 24f @8), walk (5×5, 22f @12), dance (5×5, 25f @12)
  - **Virgo** — the green hooded bean, idle (5×5, 25f @10, expression loop)

  The HUD has a character picker and only lists the animations a character actually has (the billboard falls back to `idle` for missing ones). Sprite frames are UV-cropped to the character's content box (measured from the alpha channel) so the feet land exactly on the ground plane; Hari stacks the original avatar layers on one billboard in `avatar.json` order. The simulation player uses the same sprites — `/simulation?character=virgo` swaps the player.
- **Adding sheets**: `node scripts/measure-sprite.mjs public/sprite/<sheet>.png [cols] [rows]` prints frames + crop to paste into `src/ar/assets/nischal.js`. If a sheet was exported on an opaque flat background (black or white), run `node scripts/key-bg.mjs <in.png> [out.png] [tolerance]` first — it auto-detects the background colour and flood-fills from the border, so enclosed whites (eyes, glasses) and dark hair survive. The exact generation prompt for new sheets lives in `public/sprite/PROMPT.md`. Hari's runtime layers are cropped from the originals by `python scripts/prepare-hari-layers.py` (requires Pillow) into `public/avatar/hari/runtime/`.
- **World**: the `WORLD` button cycles `off → stage → all → village`. Stage is a holographic pedestal (glow disc, amber ring, counter-rotating arcs, aqua pulse) that tracks the character; `all` adds a fade-out ground grid and floating embers; `village` swaps in a code-built voxel market street — cobbled lane, orange house with balcony, blue chai-shop building with canvas-text signs, fruit-mart stall with crates of produce, tree, auto-rickshaw and overhead cables (all boxes merged into one vertex-colored mesh). World, character, camera feed and HUD all composite into one WebGL canvas, so `REC` captures the whole scene.
- **Record**: `REC` composites the video + WebGL canvas through `MediaRecorder` and auto-downloads a `.webm`/`.mp4` (browser-dependent).

Supported browsers: Android Chrome (best), iOS Safari 16.4+, desktop Chrome/Edge/Safari with a webcam. Camera requires HTTPS (or `localhost`). All inference/rendering is local; the feed never leaves the device.

Module boundaries:

| Layer | Location |
| --- | --- |
| camera | `src/ar/camera/useCamera.js` |
| tracking | `src/ar/tracking/` (screen→ground raycast; WebXR/vision providers plug in here) |
| scene | `src/ar/scene/ArScene.jsx` (camera canvas + lighting) |
| character | `src/ar/character/SpriteBillboard.jsx` (sprite sheet billboard) · `AvatarBillboard.jsx` (Hari layered portrait) · `useCharacterRig.js` (damping/landing/yaw/shadow) |
| assets | `src/ar/assets/characters.js` (registry) · `hari.js` / `nischal.js` / `virgo.js` (layers, grids, frames, fps, content crop) |
| world | `src/ar/world/ArWorld.jsx` (pedestal, grid, embers) · `VoxelStreet.jsx` (market) |
| overlay | `src/ar/ui/ArHud.jsx` |
| export | `src/ar/export/useRecorder.js` |

Phases: **P1** camera + character placement (done) → **P2** MediaPipe pose/face/hands anchoring to a detected person → **P3** garment overlays + VLM labels through a rate-limited backend route → **P4** WebXR hit-test (ARCore) + server-side render. Non-goals for v1: cloth simulation, multi-user sync.


---------------------------------------

Reality
↓
Signal
↓
Data
↓
Information
↓
Knowledge
↓
Archetype
↓
Decision
↓
Action
↓
Reality
---------------------------------------

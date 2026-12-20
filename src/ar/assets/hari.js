// Hari — layered 2D avatar (public/avatar/hari/).
// The layer stack mirrors avatar.json and is rendered bottom → top on one
// billboard. Runtime files are the original 2560×1440 sprites cropped to the
// shared 566×724 content frame by scripts/prepare-hari-layers.py.

const RUNTIME = "/avatar/hari/runtime";

const eyeStates = {
  open: `${RUNTIME}/eyes_open.png`,
  half: `${RUNTIME}/eyes_half.png`,
  closed: `${RUNTIME}/eyes_closed.png`,
};

const mouthStates = {
  rest: `${RUNTIME}/mouth_rest.png`,
  smile: `${RUNTIME}/mouth_smile.png`,
  mbp: `${RUNTIME}/mouth_mbp.png`,
  ai: `${RUNTIME}/mouth_ai.png`,
  e: `${RUNTIME}/mouth_e.png`,
  o: `${RUNTIME}/mouth_o.png`,
  u: `${RUNTIME}/mouth_u.png`,
  fv: `${RUNTIME}/mouth_fv.png`,
  l: `${RUNTIME}/mouth_l.png`,
};

export const HARI = {
  name: "Hari",
  source: "avatar",
  kind: "avatar",
  canvas: { width: 566, height: 724 },
  height: 1.25,
  animations: ["idle", "talk"],
  defaultMouth: "smile",
  layers: [
    { id: "back_hair", url: `${RUNTIME}/back_hair.png` },
    { id: "torso", url: `${RUNTIME}/torso.png` },
    { id: "scarf", url: `${RUNTIME}/scarf.png` },
    { id: "head", url: `${RUNTIME}/head.png` },
    { id: "eyes", states: eyeStates, default: "open" },
    { id: "brows", url: `${RUNTIME}/brows.png` },
    { id: "mouth", states: mouthStates, default: "smile" },
    { id: "front_hair", url: `${RUNTIME}/front_hair.png` },
    { id: "headphones", url: `${RUNTIME}/headphones.png` },
  ],
  // A readable, looping mouth cycle for the HUD's TALK state.
  talkMouths: ["ai", "e", "o", "u", "mbp", "fv", "l", "smile", "rest"],
  blink: {
    interval: [2300, 5400],
    half: 42,
    closed: 70,
    doubleChance: 0.55,
  },
};

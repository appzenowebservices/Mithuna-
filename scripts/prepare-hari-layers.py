"""Crop Hari's original 2560x1440 layers to the shared runtime frame.

Reads public/avatar/hari/avatar.json (the authoritative layer stack) and writes
public/avatar/hari/runtime/*.png at 566x724.  Every layer keeps the same crop,
so the WebGL billboard can stack them without per-layer offsets.

Run from the repo root:
    python scripts/prepare-hari-layers.py
"""
import json
import pathlib

from PIL import Image

ROOT = pathlib.Path(__file__).resolve().parent.parent
AVATAR = ROOT / "public/avatar/hari"
SPRITES = AVATAR / "sprites"
RUNTIME = AVATAR / "runtime"
CROP = (980, 47, 1546, 771)  # 566 x 724, 12 px padding around the union bbox
FACE_ORDER = [
    "back_hair",
    "torso",
    "scarf",
    "head",
    "eyes_open",
    "brows",
    "mouth_smile",
    "front_hair",
    "headphones",
]


def build_face() -> None:
    """384x384 head-and-shoulders thumbnail for the agents sidebar."""
    canvas = Image.new("RGBA", (566, 724), (0, 0, 0, 0))
    for name in FACE_ORDER:
        canvas.alpha_composite(Image.open(RUNTIME / f"{name}.png").convert("RGBA"))
    face = canvas.crop((0, 0, 566, 566)).resize((384, 384), Image.LANCZOS)
    face.save(AVATAR / "face.png", optimize=True)


def crop_layer(relative_path: str, out_name: str) -> None:
    source = AVATAR / relative_path
    if not source.exists():
        raise FileNotFoundError(source)
    image = Image.open(source).convert("RGBA")
    image.crop(CROP).save(RUNTIME / out_name, optimize=True)


def main() -> None:
    manifest = json.loads((AVATAR / "avatar.json").read_text(encoding="utf-8"))
    RUNTIME.mkdir(exist_ok=True)

    count = 0
    for layer in manifest["layers"]:
        layer_id = layer["id"]
        if "file" in layer:
            crop_layer(layer["file"], f"{layer_id}.png")
            count += 1
        for state, relative_path in layer.get("states", {}).items():
            crop_layer(relative_path, f"{layer_id}_{state}.png")
            count += 1

    print(f"wrote {count} runtime layers to {RUNTIME}")
    build_face()
    print("wrote", AVATAR / "face.png")


if __name__ == "__main__":
    main()

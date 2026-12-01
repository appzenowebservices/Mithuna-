# Scroll Sky — web assets

Vertical narrative backdrop: **deep space (top) → atmosphere → blue sky with clouds (bottom)**.
Use it as a scroll-linked background, or use the 16:9 crops for reels/hero sections.

## Files

| File | Use |
|---|---|
| `scrollsky-1600.webp` (110 KB) | primary portrait background (1600×6400) |
| `scrollsky-800.webp` (45 KB) | mobile portrait |
| `scrollsky-1600.jpg` / `-800.jpg` | fallback |
| `scrollsky-space.webp` | 1920×1080 deep-space hero / reel |
| `scrollsky-mid.webp` | 1920×1080 transition hero |
| `scrollsky-atmosphere.webp` | 1920×1080 sky hero |
| `scrollsky-lqip.webp` | 332-byte inline placeholder |
| `sky.json` | manifest with paths + scroll map |

## Static cover

```css
.sky {
  background-image: url("/environment/sky/scrollsky-1600.webp");
  background-size: cover;
  background-position: center bottom; /* start in the sky */
}
```

## Scroll-driven (space → sky)

```js
const sky = document.querySelector(".sky");
const max = document.body.scrollHeight - innerHeight;

addEventListener("scroll", () => {
  const p = max > 0 ? scrollY / max : 0;
  // 0% = top (space) … 100% = bottom (sky)
  sky.style.backgroundPositionY = `${p * 100}%`;
}, { passive: true });
```

`background-position-y: 0%` shows deep space, `100%` shows the cloudy sky.

## Reels / Shorts

Use the 16:9 crops directly as a background layer, then place the character/UI on top:

- `scrollsky-space.webp` — opening / title card
- `scrollsky-mid.webp` — transition beat
- `scrollsky-atmosphere.webp` — grounded scene

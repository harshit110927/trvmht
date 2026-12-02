# Traveler Mohit — website

Three pages, in six languages (English, हिन्दी, मराठी, বাংলা, తెలుగు, தமிழ்), written in my own voice:

| Page | What's on it |
|---|---|
| `index.html` | 3D hero, why I travel, Bharat Darshan in numbers, the three journeys, latest episodes, about, write to me |
| `journeys.html` | The scroll-drawn map: a line becomes India, then each journey is drawn stop by stop |
| `episodes.html` | All 33 episodes, filter by subject, search by place or title, play in place |

No build step and no frameworks. Plain HTML, CSS and JavaScript.

## Colours

Two primaries and one complementary secondary, roughly 60-30-10:

| Role | Colour | Used for |
|---|---|---|
| Primary | Cream `#F5EEE2` | Page background |
| Primary | Terracotta `#C4552F` | "INDIA", headlines, buttons (`#B44A26`), map routes |
| Secondary | Sage `#A3B48E` / `#3E5444` | Disc behind the portrait, place strip, map land, contact band |

Text is a deep sage-black (`#1F2B24`), so no fourth hue. All tokens are at the top of `assets/css/site.css`. Body text pairs pass WCAG AA; plain terracotta is used only for large type and shapes.

## Run it locally

The 3D portrait uses WebGL, which browsers only allow from a web server (not from `file://`). From this folder:

```bash
python3 -m http.server 8000
```

Then open http://localhost:8000. Opened straight from disk, the site still works and the hero shows a still photo instead.

## Files

```
assets/css/fonts.css   font files and their scripts (Anek, Eczar, Mukta, Noto)
assets/css/site.css    all styles; colour tokens at the top
assets/js/site.js      language switch, intro, page transitions, reveals, filters, player
assets/js/hero3d.js    the WebGL portrait (depth parallax, cursor light, map "lens")
assets/js/journeys.js  the map on the Journeys page
assets/img/            hero cut-out + depth map, about photo, share image
```

## Changing the hero photo

1. Cut the person out of the background and save it as a transparent WebP or PNG, cropped at the waist, as `assets/img/mohit-hero.webp`.
2. Optional: save a depth map of the same photo (white = near, black = far) as `assets/img/mohit-hero-depth.png`. Tools like Depth Anything make one. Without it, depth is estimated from the outline.
3. Update `width`/`height` on the `<img>` inside `.hero-figure` in `index.html`.

The headline column and the photo never overlap, so the country's name always stands clear.

## Editing text

Every phrase is in the page six times, once per language:

```html
<span data-l="en" lang="en">Latest stop</span><span data-l="hi" lang="hi">ताज़ा पड़ाव</span>…
```

Change all six together. The visitor's choice is remembered on their device.

## Credits

Photos from my Instagram (@travelermohit). Episode images from my YouTube channel. India outline: Natural Earth 10m, India point of view; state outlines: Natural Earth admin-1.

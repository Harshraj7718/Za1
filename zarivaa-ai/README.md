# Zarivaa AI — website

Founder personal branding studio site. A hybrid of two directions:

- **Cinematic night world** (hero): a 3D landscape whose ridges are carved from the Zarivaa "ri" ligature, nine glowing portals (one per discipline), a signal travelling along the thread, fireflies, a cursor-driven air trail, bloom and grain. Drag to explore; hover a light to see the discipline; click it to jump to that card.
- **Paper & ink illustration** (philosophy): a toon-shaded "audience tower" that builds floor by floor as you scroll (Identity → Audience → Authority → Legacy → Business → Life), rendered in three inks: cream, lime and charcoal.
- **3D footer mark**: the ligature as a glossy lime thread with the orange dot over a pulsing grid.

Everything is made in code: no stock images, video or audio files.

- 3D: Three.js (procedural geometry + custom GLSL shaders)
- Motion: GSAP + ScrollTrigger, Lenis smooth scroll
- Sound: synthesized live with the Web Audio API (ambient pad, UI blips tuned to the same scale, portal chimes; music muffles when the reel opens)
- Reel: a generated kinetic-type piece on a 2D canvas
- Build: Vite

## Run it

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # production files in dist/
npm run preview  # serve the built site
```

Deploy `dist/` to Netlify, Vercel, Cloudflare Pages or any static host.

## How the site is organised

The home page is the 3D world (plus the reel). Every other section is its own page, and each page is a portal out in the world: click one and the camera dives into it. Pages: `/about/`, `/play/`, `/formats/`, `/branding/`, `/philosophy/`, `/problem/`, `/roadmap/`, `/vision/`, `/cases/`, `/built-in-public/`, `/stories/`, `/contact/`.

## Where things live

| What | File |
|---|---|
| List of places (names, order, numbers) | `src/sections.js` |
| Page content | `src/pages/<slug>.html`, then run `npm run pages` (also runs on `npm run build`) |
| Generated page files | `<slug>/index.html` (don't edit by hand) |
| Home (gate, world, reel) | `index.html`, `src/home.js` |
| Nav, footer, page transition | `src/core/layout.js` |
| Shared scroll, reveals, cursor, sound wiring | `src/core/common.js` |
| Page features (network, case ring, form) | `src/features/`, wired in `src/page.js` |
| Colours, type, layout | `src/styles.css` (tokens at the top) |
| Logo (SVG wordmark + ligature path shared by the 3D) | `src/brand/logo.js` |
| 3D world | `src/world/World.js` |
| Philosophy tower | `src/tower/Tower.js` |
| Footer 3D mark | `src/world/FooterMark.js` |
| Sound design | `src/audio/Sound.js` |
| Reel | `src/ui/reel.js` |

## Before going live

1. **Logo**: the wordmark in `src/brand/logo.js` is a vector recreation of `public/brand/logo-reference.png`. If you have the original SVG, replace `logoSVG()` with it (keep `LIGATURE_PATH`, the 3D uses it).
2. **Forms**: the "Start a project" and newsletter forms validate and show a thank-you, but don't send anywhere yet. Connect them in `src/features/forms.js` and `src/core/common.js` (search `TODO`) to Netlify Forms, Formspree or your CRM.
3. **Reel**: to use a real video instead of the generated reel, swap the canvas in the `#reel` section for a `<video>`.
4. **Fonts**: Outfit, Instrument Serif, Caveat and JetBrains Mono load from Google Fonts (free licences).

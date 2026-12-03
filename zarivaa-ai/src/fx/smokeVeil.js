// The smoke from the 3D world, carried down the page.
// Every section rises out of a bank of smoke along its top edge: hot lime/orange
// near the edge, cooling into the colour of the section as it climbs, the same
// life cycle as the portal smoke in World.js. When a section is revealed its
// smoke flares up (like a portal on hover) and then settles back to a slow drift.
import { $$, gsap, lenis, reduced } from '../core/common.js';

const LIME = [121, 217, 0], ORANGE = [255, 145, 0], PALE = [158, 174, 158];
const fract = (v) => v - Math.floor(v);
const smooth = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

// tiny seeded noise, so every puff has its own ragged outline
function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
function valueNoise(rand, n) {
  const g = Array.from({ length: (n + 1) * (n + 1) }, rand);
  return (x, y) => {
    const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
    const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    const at = (i, j) => g[((j % n) * (n + 1)) + (i % n)];
    return (at(xi, yi) * (1 - u) + at(xi + 1, yi) * u) * (1 - v) + (at(xi, yi + 1) * (1 - u) + at(xi + 1, yi + 1) * u) * v;
  };
}

/** White, soft, ragged puff sprites made in code (no image files). */
function makePuffs(count = 4, size = 96) {
  return Array.from({ length: count }, (_, k) => {
    const c = document.createElement('canvas');
    c.width = c.height = size;
    const ctx = c.getContext('2d');
    const img = ctx.createImageData(size, size);
    const rand = rng(911 + k * 77);
    const n1 = valueNoise(rand, 8), n2 = valueNoise(rand, 16);
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const qx = x / size - 0.5, qy = y / size - 0.5;
        const r = Math.hypot(qx, qy);
        const n = n1((qx + 0.5) * 5, (qy + 0.5) * 5) * 0.6 + n2((qx + 0.5) * 11, (qy + 0.5) * 11) * 0.4;
        const a = smooth(0.5, 0.0, r + (n - 0.5) * 0.35);
        const i = (y * size + x) * 4;
        img.data[i] = img.data[i + 1] = img.data[i + 2] = 255;
        img.data[i + 3] = Math.round(a * a * 255);
      }
    }
    ctx.putImageData(img, 0, 0);
    return c;
  });
}

/** One tinted copy of every puff per colour, cached. */
function tinter(puffs) {
  const cache = new Map();
  return (rgb, k) => {
    const key = rgb.join(',') + '|' + k;
    let c = cache.get(key);
    if (!c) {
      c = document.createElement('canvas');
      c.width = puffs[k].width; c.height = puffs[k].height;
      const ctx = c.getContext('2d');
      ctx.drawImage(puffs[k], 0, 0);
      ctx.globalCompositeOperation = 'source-in';
      ctx.fillStyle = `rgb(${rgb})`;
      ctx.fillRect(0, 0, c.width, c.height);
      cache.set(key, c);
    }
    return c;
  };
}

const parseRGB = (s) => (s.match(/\d+(\.\d+)?/g) || []).slice(0, 4).map(Number);

export function initSmokeVeil({ selector = 'main > section, main > .crumb, footer' } = {}) {
  if (reduced) return null;
  const blocks = $$(selector);
  if (blocks.length < 2) return null;

  const canvas = document.createElement('canvas');
  canvas.className = 'smoke-veil';
  canvas.setAttribute('aria-hidden', 'true');
  document.body.appendChild(canvas);
  const ctx = canvas.getContext('2d');
  const mobile = matchMedia('(max-width: 760px)').matches;
  const puffs = makePuffs();
  const tint = tinter(puffs);

  // one smoke bank per edge between two blocks
  const rand = rng(313);
  const per = mobile ? 34 : 60;
  const edges = blocks.slice(1).map((el, i) => {
    const prev = blocks[i];
    const bg = parseRGB(getComputedStyle(el).backgroundColor);
    const prevBg = parseRGB(getComputedStyle(prev).backgroundColor);
    const body = bg.length && (bg[3] === undefined || bg[3] > 0) ? bg.slice(0, 3) : [14, 15, 12];
    const above = prevBg.length && (prevBg[3] === undefined || prevBg[3] > 0) ? prevBg.slice(0, 3) : [14, 15, 12];
    const light = (c) => c[0] + c[1] + c[2] > 420;
    const puffsOf = Array.from({ length: per }, () => ({
      x: rand(), seed: rand(), k: Math.floor(rand() * puffs.length),
      ember: rand() < 0.16 ? ORANGE : LIME,
    }));
    return {
      el, body, above, puffs: puffsOf,
      // smoke cools toward the new section's colour; over a light section it cools to pale ash
      cool: light(body) ? body : light(above) ? PALE : body.map((v, j) => Math.round(v * 0.55 + PALE[j] * 0.45)),
      lightBody: light(body),
      pow: 0, revealed: false,
    };
  });

  let w = 0, h = 0;
  const resize = () => {
    w = innerWidth; h = innerHeight;
    canvas.width = Math.round(w * (mobile ? 0.6 : 0.75)); // soft by nature: render below 1x
    canvas.height = Math.round(h * (mobile ? 0.6 : 0.75));
    ctx.setTransform(canvas.width / w, 0, 0, canvas.height / h, 0, 0);
  };
  resize();
  addEventListener('resize', resize);

  let velocity = 0;
  lenis.on('scroll', (e) => { velocity = Math.min(1, Math.abs(e.velocity || 0) / 60); });

  const draw = (time) => {
    if (document.hidden) return;
    ctx.clearRect(0, 0, w, h);
    const t = time;
    for (const e of edges) {
      const top = e.el.getBoundingClientRect().top;
      if (top < -h * 0.1 || top > h * 1.25) continue; // off screen
      // the reveal: when an edge climbs into the lower part of the screen, its smoke flares
      if (!e.revealed && top < h * 0.82) { e.revealed = true; gsap.fromTo(e, { pow: 1 }, { pow: 0, duration: 3.2, ease: 'power2.out' }); }
      const pw = Math.min(1, e.pow + velocity * 0.35);
      const rise = h * (0.16 + pw * 0.2);
      const base = (mobile ? 70 : 90) * (1 + pw * 0.45);
      // a low bank that drifts along the edge and swallows the hard line between the two colours
      if (e.body.join() !== e.above.join()) {
        ctx.globalCompositeOperation = 'source-over';
        const step = mobile ? 34 : 44, bs = step * 3.4;
        // a short fade under the puffs so no dark gaps show right at the line
        const g = ctx.createLinearGradient(0, top - 46, 0, top + 2);
        g.addColorStop(0, `rgba(${e.body},0)`); g.addColorStop(1, `rgba(${e.body},1)`);
        ctx.globalAlpha = 1; ctx.fillStyle = g; ctx.fillRect(0, top - 46, w, 48);
        for (let bx = -bs * 0.5, j = 0; bx < w + bs * 0.5; bx += step, j++) {
          const drift = Math.sin(t * 0.3 + j * 1.7) * 18;
          const k = j % puffs.length;
          // a dense row right on the edge, and a looser, ragged row above it
          ctx.globalAlpha = 1;
          ctx.drawImage(tint(e.body, k), bx + drift - bs / 2, top - bs * 0.3, bs, bs * 0.6);
          ctx.globalAlpha = 0.55 + Math.sin(t * 0.5 + j) * 0.2;
          ctx.drawImage(tint(e.body, (k + 1) % puffs.length), bx + step / 2 - drift - bs / 2, top - bs * 0.55, bs, bs * 0.6);
        }
      }
      for (let i = 0; i < e.puffs.length; i++) {
        const p = e.puffs[i];
        const speed = 0.11 + p.seed * 0.05 + pw * 0.08;
        const life = fract(t * speed + p.seed * 7.31);
        const tw = t * 0.4 + p.seed * 6.28;
        const spread = (0.15 + life * 1.6) * 34;
        const x = p.x * (w + 160) - 80 + Math.sin(tw + life * 3) * spread + Math.sin(t * 0.21 + i) * life * 40;
        const y = top + 18 - Math.pow(life, 0.8) * rise;
        const size = base * (0.7 + life * 2.2);
        const fade = smooth(0, 0.08, life) * Math.pow(1 - life, 1.6);
        // the cooling body of the smoke, in the new section's colour
        ctx.globalCompositeOperation = 'source-over';
        ctx.globalAlpha = fade * (0.62 + pw * 0.3);
        ctx.drawImage(tint(e.cool, p.k), x - size / 2, y - size / 2, size, size);
        // the hot core near the edge, like the light at a portal
        const hot = (1 - smooth(0.02, 0.32, life)) * fade * (0.35 + pw * 0.65);
        if (hot > 0.01) {
          ctx.globalCompositeOperation = e.lightBody ? 'source-over' : 'lighter';
          ctx.globalAlpha = hot * (e.lightBody ? 0.22 : 0.32);
          const s = size * 1.25; // wide and faint: a glow inside the smoke, not a dot
          ctx.drawImage(tint(p.ember, p.k), x - s / 2, y - s * 0.62, s, s * 0.75);
        }
      }
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    velocity *= 0.92;
  };
  gsap.ticker.add(draw);
  return { canvas, edges };
}

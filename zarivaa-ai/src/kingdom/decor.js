// Kingdom dressing for the sections below the hero: torn banners hanging from iron rods,
// wall torches, battlements where one section meets the next, a heraldic shield behind each
// chapter number and a light snowfall. All of it is drawn here in code; the emblem on the
// banners is the Zarivaa mark itself (the ligature and its dot).
import { reduced } from '../core/common.js';
import { LIGATURE_PATH, LIGATURE_STUB, LIGATURE_WIDTH, DOT, MARK_VIEWBOX } from '../brand/logo.js';
import './decor.css';
import './realm.css';

// small seeded random so every banner is torn the same way on every visit
const rng = (seed) => () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;

const PALETTES = {
  green: { cloth: '#0f3a12', fold: '#082608', hem: '#79D900', mark: '#79D900' },
  ember: { cloth: '#1d1f1b', fold: '#101210', hem: '#FF9100', mark: '#FF9100' },
  wine: { cloth: '#4a1312', fold: '#2c0a09', hem: '#c9a45c', mark: '#e9dcc0' },
};

// a hanging banner: rod with finials and snow, cloth with folds, a torn ragged bottom,
// a couple of moth holes and the mark in the middle
function bannerSVG(seed, pal, shape) {
  const R = rng(seed * 7919 + 13);
  const W = 100, top = 18, len = 250 + R() * 60, P = PALETTES[pal];
  // the torn hem: a jagged line, deeper where the cloth has ripped
  const hem = [];
  const steps = 14;
  for (let i = 0; i <= steps; i++) {
    const x = 8 + (i / steps) * (W - 16);
    let y = len;
    if (shape === 'swallow') y = len - Math.abs((i / steps) - 0.5) * -60 - 30; // two tails
    if (shape === 'point') y = len - Math.abs((i / steps) - 0.5) * 70;
    y -= R() * 26 + (R() < 0.25 ? R() * 40 : 0);
    hem.push([x, y]);
  }
  const d = `M8 ${top + 6} L${W - 8} ${top + 6} ` + hem.reverse().map(([x, y]) => `L${x.toFixed(1)} ${y.toFixed(1)}`).join(' ') + ' Z';
  // holes worn through the cloth
  const holes = Array.from({ length: 2 + Math.floor(R() * 2) }, () => {
    const cx = 18 + R() * (W - 36), cy = top + 140 + R() * (len - 220), r = 3 + R() * 5;
    let h = '';
    for (let k = 0; k < 7; k++) { const a = (k / 7) * Math.PI * 2, rr = r * (0.6 + R() * 0.6); h += `${k ? 'L' : 'M'}${(cx + Math.cos(a) * rr).toFixed(1)} ${(cy + Math.sin(a) * rr).toFixed(1)} `; }
    return h + 'Z';
  }).join(' ');
  const [mx, my, mw, mh] = MARK_VIEWBOX;
  const s = 46 / mh, ex = W / 2 - (mw * s) / 2, ey = top + 54;
  const id = `kb${seed}`;
  return `<svg viewBox="0 0 ${W} ${len + 10}" aria-hidden="true">
    <defs>
      <linearGradient id="${id}f" x1="0" x2="1">
        <stop offset="0" stop-color="${P.fold}"/><stop offset=".22" stop-color="${P.cloth}"/>
        <stop offset=".4" stop-color="${P.fold}"/><stop offset=".62" stop-color="${P.cloth}"/>
        <stop offset=".8" stop-color="${P.fold}"/><stop offset="1" stop-color="${P.cloth}"/>
      </linearGradient>
      <linearGradient id="${id}s" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".45"/>
      </linearGradient>
      <mask id="${id}m"><rect width="${W}" height="${len + 10}" fill="#fff"/><path d="${holes}" fill="#000"/></mask>
    </defs>
    <g class="k-cloth" mask="url(#${id}m)">
      <path d="${d}" fill="url(#${id}f)"/>
      <path d="${d}" fill="url(#${id}s)"/>
      <path d="M14 ${top + 18} H${W - 14}" stroke="${P.hem}" stroke-width="2" opacity=".7"/>
      <path d="M14 ${top + 24} H${W - 14}" stroke="${P.hem}" stroke-width="1" opacity=".45"/>
      <g transform="translate(${ex} ${ey}) scale(${s}) translate(${-mx} ${-my})" fill="none" stroke="${P.mark}" stroke-linecap="round" stroke-width="${LIGATURE_WIDTH}" opacity=".9">
        <path d="${LIGATURE_PATH}"/><path d="${LIGATURE_STUB}"/>
        <circle cx="${DOT.x}" cy="${DOT.y}" r="${DOT.r}" fill="${P.mark}" stroke="none"/>
      </g>
      <path d="M${W / 2 - 22} ${ey + 62} L${W / 2} ${ey + 74} L${W / 2 + 22} ${ey + 62}" fill="none" stroke="${P.hem}" stroke-width="1.6" opacity=".55"/>
    </g>
    <g class="k-rod">
      <rect x="0" y="${top}" width="${W}" height="7" rx="3.5" fill="#2a2c2e"/>
      <rect x="0" y="${top}" width="${W}" height="2.4" rx="1.2" fill="#55595d"/>
      <circle cx="3" cy="${top + 3.5}" r="6" fill="#3a3d40"/><circle cx="${W - 3}" cy="${top + 3.5}" r="6" fill="#3a3d40"/>
      <path d="M2 ${top} C 20 ${top - 7}, 40 ${top - 3}, 55 ${top - 6} S 85 ${top - 4}, 98 ${top}" fill="#eef3f8" opacity=".92"/>
      <path d="M${W / 2} 0 V${top}" stroke="#3a3d40" stroke-width="2.4"/>
    </g>
  </svg>`;
}

// a wall torch: iron sconce, flickering flame and a warm glow on the wall behind it
function torchHTML() {
  return `<span class="k-glow"></span>
  <svg class="k-sconce" viewBox="0 0 40 90" aria-hidden="true">
    <path class="k-flame k-flame--o" d="M20 4 C 30 18, 31 28, 26 36 C 24 40, 16 40, 14 36 C 9 28, 12 18, 20 4 Z" fill="#ff8a1c"/>
    <path class="k-flame k-flame--i" d="M20 14 C 25 22, 26 29, 23 34 C 21.5 37, 18.5 37, 17 34 C 14 29, 15 22, 20 14 Z" fill="#ffd46a"/>
    <path d="M10 38 H30 L27 46 H13 Z" fill="#2e3033"/>
    <path d="M11 38 H29" stroke="#5a5e62" stroke-width="1.4"/>
    <path d="M16 46 L18 76 H22 L24 46 Z" fill="#26282a"/>
    <path d="M20 60 L34 54 V86 H28 V62 Z" fill="#202224"/>
    <rect x="28" y="50" width="10" height="38" rx="1.5" fill="#2b2d30"/>
    <circle cx="33" cy="56" r="1.4" fill="#6b6f73"/><circle cx="33" cy="82" r="1.4" fill="#6b6f73"/>
  </svg>`;
}

// where each kind of section hangs its dressing
const PLAN = [
  { sel: '.legacy .intro', banners: [['r', 'green', 'point']], torches: [] },
  { sel: "#play", banners: [["l", "wine", "swallow"], ["r", "wine", "swallow"]], torches: [] },
  { sel: '#work', banners: [['l', 'wine', 'torn'], ['r', 'green', 'point']], torches: [] },
  { sel: '.legacy .statement', banners: [['l', 'green', 'swallow'], ['r', 'green', 'swallow']], torches: ['l', 'r'] },
  { sel: '#branding', banners: [['r', 'wine', 'point']], torches: ['l'] },
  { sel: '#audience', banners: [['r', 'green', 'torn']], torches: [] },
  { sel: '#one-life', banners: [['r', 'ember', 'torn']], torches: ['l'] },
  { sel: '#roadmap', banners: [['r', 'wine', 'swallow']], torches: [] },
  { sel: '#vision', banners: [['l', 'green', 'point']], torches: [] },
  { sel: '#cases', banners: [['r', 'green', 'swallow']], torches: ['l'] },
  { sel: '#ours', banners: [['r', 'wine', 'torn']], torches: [] },
  { sel: '#journey', banners: [['r', 'ember', 'point']], torches: [] },
  { sel: '#stories', banners: [['l', 'green', 'torn'], ['r', 'wine', 'point']], torches: [] },
  { sel: '#apply', banners: [['l', 'green', 'swallow'], ['r', 'green', 'swallow']], torches: [] },
];

const bgOf = (el) => {
  for (let e = el; e && e !== document.body; e = e.parentElement) {
    const c = getComputedStyle(e).backgroundColor;
    if (c && c !== 'transparent' && !/rgba\(.*,\s*0\)$/.test(c)) return c;
  }
  return 'rgb(3, 21, 3)';
};

export function initKingdomDecor() {
  let seed = 1;
  PLAN.forEach(({ sel, banners, torches }) => {
    const sec = document.querySelector(sel);
    if (!sec || sec.querySelector('.k-decor')) return;
    sec.classList.add('k-host');
    const layer = document.createElement('div');
    layer.className = 'k-decor';
    layer.setAttribute('aria-hidden', 'true');
    banners.forEach(([side, pal, shape], i) => {
      const b = document.createElement('div');
      b.className = `k-banner k-banner--${side}`;
      b.style.setProperty('--sway', `${5.5 + ((seed * 1.7) % 3)}s`);
      b.style.setProperty('--delay', `${-(seed * 0.9) % 4}s`);
      b.innerHTML = bannerSVG(seed++, pal, shape);
      layer.appendChild(b);
    });
    torches.forEach((side) => {
      const t = document.createElement('div');
      t.className = `k-torch k-torch--${side}`;
      t.style.setProperty('--fl', `${(seed++ * 0.13) % 0.4}s`);
      t.innerHTML = torchHTML();
      layer.appendChild(t);
    });
    // philosophy has its own photo layer: hang the dressing just above it
    const bg = sec.querySelector(':scope > .bg');
    if (bg) { bg.after(layer); layer.classList.add('k-decor--over'); } else sec.prepend(layer);

    // battlements: where the colour changes, this section's wall rises into the one above
    // as a row of merlons, so every section reads as a stretch of castle wall
    const prev = sec.previousElementSibling;
    if (prev) {
      const a = bgOf(prev), b = bgOf(sec);
      if (a !== b) {
        const c = document.createElement('div');
        c.className = 'k-crenel';
        c.setAttribute('aria-hidden', 'true');
        c.style.setProperty('--c', b);
        prev.classList.add('k-wallhost');
        prev.appendChild(c);
      }
    }
  });

  // a heraldic shield behind each chapter number
  document.querySelectorAll('.legacy .num').forEach((n) => n.classList.add('k-shield'));

  // the footer becomes the outer wall of the kingdom
  const foot = document.querySelector('.legacy--foot');
  if (foot && !foot.querySelector('.k-crenel')) {
    const c = document.createElement('div');
    c.className = 'k-crenel k-crenel--foot';
    c.setAttribute('aria-hidden', 'true');
    const above = foot.previousElementSibling;
    if (above) { c.style.setProperty('--c', bgOf(foot)); above.classList.add('k-wallhost'); above.appendChild(c); }
  }

  if (!reduced) snowfall();
}

// light snow drifting over the sections; it only runs while they are on screen
function snowfall() {
  const legacy = document.querySelector('#legacy');
  if (!legacy) return;
  const cv = document.createElement('canvas');
  cv.className = 'k-snow';
  cv.setAttribute('aria-hidden', 'true');
  document.body.appendChild(cv);
  const ctx = cv.getContext('2d');
  const mobile = matchMedia('(max-width: 760px)').matches;
  const N = mobile ? 34 : 80;
  let w = 0, h = 0, dpr = 1, on = false, raf = 0, last = 0;
  const flakes = Array.from({ length: N }, () => ({ x: Math.random(), y: Math.random(), r: 0.6 + Math.random() * 1.9, v: 0.012 + Math.random() * 0.03, p: Math.random() * 6.28 }));
  const size = () => { dpr = Math.min(devicePixelRatio, 1.5); w = innerWidth; h = innerHeight; cv.width = w * dpr; cv.height = h * dpr; };
  size(); addEventListener('resize', size);
  const tick = (t) => {
    raf = on ? requestAnimationFrame(tick) : 0;
    const dt = Math.min(0.05, (t - last) / 1000 || 0.016); last = t;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#f4f8fc';
    for (const f of flakes) {
      f.y += f.v * dt * (0.6 + f.r * 0.4);
      f.p += dt * 0.8;
      if (f.y > 1.02) { f.y = -0.02; f.x = Math.random(); }
      const x = (f.x + Math.sin(f.p) * 0.01) * w, y = f.y * h;
      ctx.globalAlpha = 0.25 + f.r * 0.18;
      ctx.beginPath(); ctx.arc(x, y, f.r, 0, 6.283); ctx.fill();
    }
  };
  new IntersectionObserver(([e]) => {
    on = e.isIntersecting;
    cv.classList.toggle('is-on', on);
    if (on && !raf) { last = performance.now(); raf = requestAnimationFrame(tick); }
  }).observe(legacy);
}

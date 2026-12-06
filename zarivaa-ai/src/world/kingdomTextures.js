// Canvas-drawn textures for the Zarivaa kingdom: stone, slate roofs, timber, cobbles,
// wood doors, striped awnings, cloud puffs, the shop signboards and the kingdom banners.
// Everything is drawn here in code; nothing is loaded.
import * as THREE from 'three';
import { LOGO_PATHS, LOGO_VIEWBOX, DOT, COLORS, MARK_VIEWBOX } from '../brand/logo.js';
import { rng } from './noise.js';

const canvas = (w, h = w) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const tex = (c, { repeat = true, srgb = true, aniso = 4 } = {}) => {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = aniso;
  return t;
};
const speckle = (g, w, h, n, r, alpha, R) => {
  for (let i = 0; i < n; i++) {
    const v = R() < 0.5 ? 0 : 255;
    g.fillStyle = `rgba(${v},${v},${v},${R() * alpha})`;
    g.fillRect(R() * w, R() * h, 1 + R() * r, 1 + R() * r);
  }
};

/** Light ashlar blocks (tinted per building by vertex colour). One tile = 4 m. */
export function stoneTexture() {
  const S = 512, c = canvas(S), g = c.getContext('2d'), R = rng(11);
  g.fillStyle = '#cfc6b6'; g.fillRect(0, 0, S, S);
  const rows = 8, rh = S / rows;
  for (let r = 0; r < rows; r++) {
    let x = r % 2 ? -rh * 0.7 : 0;
    while (x < S) {
      const w = rh * (1.3 + R() * 1.2);
      const l = 188 + R() * 40;
      g.fillStyle = `rgb(${l},${l - 6 - R() * 8},${l - 18 - R() * 10})`;
      g.fillRect(x + 2, r * rh + 2, w - 4, rh - 4);
      // worn edge: lighter top, darker bottom
      g.fillStyle = 'rgba(255,250,235,.18)'; g.fillRect(x + 2, r * rh + 2, w - 4, 3);
      g.fillStyle = 'rgba(40,30,20,.16)'; g.fillRect(x + 2, r * rh + rh - 6, w - 4, 4);
      x += w;
    }
  }
  speckle(g, S, S, 9000, 2, 0.12, R);
  g.strokeStyle = 'rgba(70,58,44,.55)'; g.lineWidth = 3;
  for (let r = 0; r <= rows; r++) { g.beginPath(); g.moveTo(0, r * rh); g.lineTo(S, r * rh); g.stroke(); }
  return tex(c);
}

/** Overlapping slate shingles, near-white so the vertex colour gives the roof its hue. 1 tile = 3 m. */
export function roofTexture() {
  const S = 256, c = canvas(S), g = c.getContext('2d'), R = rng(23);
  g.fillStyle = '#d9dde4'; g.fillRect(0, 0, S, S);
  const rows = 10, rh = S / rows, cw = S / 8;
  for (let r = 0; r < rows; r++) {
    for (let k = -1; k < 9; k++) {
      const x = k * cw + (r % 2 ? cw / 2 : 0), y = r * rh;
      const l = 200 + R() * 55;
      g.fillStyle = `rgb(${l},${l},${Math.min(255, l + 8)})`;
      g.beginPath();
      g.moveTo(x + 1, y); g.lineTo(x + cw - 1, y); g.lineTo(x + cw - 1, y + rh * 0.75);
      g.quadraticCurveTo(x + cw / 2, y + rh * 1.08, x + 1, y + rh * 0.75); g.closePath(); g.fill();
      g.fillStyle = 'rgba(20,24,40,.35)'; g.fillRect(x, y + rh - 3, cw, 3);
    }
  }
  speckle(g, S, S, 2500, 1.5, 0.1, R);
  return tex(c);
}

/** Plaster between dark timber beams, for the upper floors of the shops. 1 tile = 4 m. */
export function timberTexture() {
  const S = 256, c = canvas(S), g = c.getContext('2d'), R = rng(5);
  g.fillStyle = '#efe6d2'; g.fillRect(0, 0, S, S);
  speckle(g, S, S, 3000, 2, 0.08, R);
  g.fillStyle = '#4a3324';
  const b = 10;
  g.fillRect(0, 0, S, b); g.fillRect(0, S - b, S, b); g.fillRect(0, 0, b, S); g.fillRect(S / 2 - b / 2, 0, b, S);
  g.lineWidth = b; g.strokeStyle = '#4a3324';
  [[0, 0, S / 2, S], [S / 2, S, S, 0]].forEach(([a, b1, c1, d]) => { g.beginPath(); g.moveTo(a, b1); g.lineTo(c1, d); g.stroke(); });
  return tex(c);
}

/** Cobbles for the street and the courtyard. 1 tile = 3 m. */
export function cobbleTexture() {
  const S = 512, c = canvas(S), g = c.getContext('2d'), R = rng(41);
  g.fillStyle = '#5d564c'; g.fillRect(0, 0, S, S);
  const n = 14, cs = S / n;
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const x = i * cs + (j % 2 ? cs / 2 : 0) + (R() - 0.5) * 5, y = j * cs + (R() - 0.5) * 5;
    const l = 140 + R() * 60;
    g.fillStyle = `rgb(${l},${l - 8},${l - 20})`;
    g.beginPath(); g.ellipse(x, y, cs * 0.44, cs * 0.4, R() * 3, 0, Math.PI * 2); g.fill();
    if (x + cs > S) { g.beginPath(); g.ellipse(x - S, y, cs * 0.44, cs * 0.4, 0, 0, Math.PI * 2); g.fill(); }
  }
  speckle(g, S, S, 5000, 2, 0.1, R);
  return tex(c);
}

/** Grass/earth detail multiplied over the island's vertex colours. 1 tile = 10 m. */
export function grassTexture() {
  const S = 256, c = canvas(S), g = c.getContext('2d'), R = rng(77);
  g.fillStyle = '#d8d8d8'; g.fillRect(0, 0, S, S);
  for (let i = 0; i < 2600; i++) {
    const l = 150 + R() * 105;
    g.strokeStyle = `rgba(${l},${l},${l},.7)`; g.lineWidth = 1;
    const x = R() * S, y = R() * S;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + (R() - 0.5) * 3, y - 2 - R() * 5); g.stroke();
  }
  return tex(c);
}

/** Rough rock for the island's underside. 1 tile = 14 m. */
export function rockTexture() {
  const S = 512, c = canvas(S), g = c.getContext('2d'), R = rng(91);
  g.fillStyle = '#bdb3a6'; g.fillRect(0, 0, S, S);
  for (let i = 0; i < 260; i++) {
    const l = 120 + R() * 120, x = R() * S, y = R() * S, w = 10 + R() * 60, h = 4 + R() * 14;
    g.fillStyle = `rgba(${l},${l - 6},${l - 14},.55)`;
    g.beginPath(); g.ellipse(x, y, w, h, (R() - 0.5) * 0.4, 0, Math.PI * 2); g.fill();
  }
  // strata: horizontal cracks
  for (let i = 0; i < 40; i++) {
    g.strokeStyle = `rgba(50,40,35,${0.2 + R() * 0.3})`; g.lineWidth = 1 + R() * 2;
    let x = R() * S, y = R() * S; g.beginPath(); g.moveTo(x, y);
    for (let k = 0; k < 6; k++) { x += 10 + R() * 30; y += (R() - 0.5) * 8; g.lineTo(x, y); }
    g.stroke();
  }
  speckle(g, S, S, 9000, 2, 0.12, R);
  return tex(c);
}

/** The gate's doors: vertical planks, iron bands and studs. u 0..1 across a leaf, v 0..1 up it. */
export function doorTexture() {
  const W = 256, H = 512, c = canvas(W, H), g = c.getContext('2d'), R = rng(3);
  const n = 5, pw = W / n;
  for (let i = 0; i < n; i++) {
    const l = 92 + R() * 26;
    g.fillStyle = `rgb(${l},${l * 0.62 | 0},${l * 0.38 | 0})`; g.fillRect(i * pw, 0, pw, H);
    for (let k = 0; k < 40; k++) { g.fillStyle = `rgba(30,15,5,${R() * 0.25})`; g.fillRect(i * pw + R() * pw, R() * H, 1, 20 + R() * 80); }
    g.fillStyle = 'rgba(20,10,4,.8)'; g.fillRect(i * pw, 0, 2, H);
  }
  [0.12, 0.42, 0.72].forEach((v) => {
    const y = H - v * H;
    g.fillStyle = '#2b2a2c'; g.fillRect(0, y - 14, W, 28);
    g.fillStyle = 'rgba(255,255,255,.12)'; g.fillRect(0, y - 14, W, 3);
    for (let x = 14; x < W; x += 34) { g.fillStyle = '#545257'; g.beginPath(); g.arc(x, y, 5, 0, Math.PI * 2); g.fill(); }
  });
  return tex(c, { repeat: false });
}

/** Striped canvas for the shop awnings, in the brand's lime or orange. */
export function awningTexture(color) {
  const W = 256, H = 128, c = canvas(W, H), g = c.getContext('2d');
  const n = 8;
  for (let i = 0; i < n; i++) { g.fillStyle = i % 2 ? '#f3ecd9' : color; g.fillRect((i * W) / n, 0, W / n, H); }
  // scalloped hem
  g.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < n * 2; i++) { g.beginPath(); g.arc(((i + 0.5) * W) / (n * 2), H + 4, W / (n * 4) * 0.9, 0, Math.PI * 2); g.fill(); }
  g.globalCompositeOperation = 'source-over';
  g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(0, 0, W, 10);
  return tex(c, { repeat: false });
}

/** Soft cloud puff: a cluster of radial blobs, white with alpha. */
export function puffTexture() {
  const S = 256, c = canvas(S), g = c.getContext('2d'), R = rng(8);
  for (let i = 0; i < 22; i++) {
    const a = R() * Math.PI * 2, d = R() * S * 0.2;
    const x = S / 2 + Math.cos(a) * d, y = S / 2 + Math.sin(a) * d * 0.6 + S * 0.04;
    const r = S * (0.12 + R() * 0.16);
    const grd = g.createRadialGradient(x, y, 0, x, y, r);
    grd.addColorStop(0, 'rgba(255,255,255,.55)'); grd.addColorStop(0.6, 'rgba(255,255,255,.25)'); grd.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grd; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
  }
  return tex(c, { repeat: false });
}

const wrapText = (g, text, x, y, maxW, lh) => {
  const words = text.split(' '); let line = ''; const lines = [];
  for (const w of words) { const t = line ? line + ' ' + w : w; if (g.measureText(t).width > maxW && line) { lines.push(line); line = w; } else line = t; }
  lines.push(line);
  lines.forEach((l, i) => g.fillText(l, x, y + i * lh));
  return lines.length;
};

/** A shop's hanging signboard: number, glyph, the shop's name and the section it opens. */
export function drawSign(c, { n, glyph, shop, section, orange }) {
  const W = c.width, H = c.height, g = c.getContext('2d'), R = rng(n.charCodeAt(0) * 31 + 7);
  const acc = orange ? COLORS.orange : COLORS.lime;
  g.clearRect(0, 0, W, H);
  // board
  g.fillStyle = '#1d1712'; g.fillRect(0, 0, W, H);
  for (let i = 0; i < 60; i++) { g.fillStyle = `rgba(${90 + R() * 40},${60 + R() * 20},30,${R() * 0.18})`; g.fillRect(0, R() * H, W, 1 + R() * 2); }
  g.strokeStyle = acc; g.lineWidth = 8; g.strokeRect(10, 10, W - 20, H - 20);
  g.strokeStyle = 'rgba(241,241,233,.25)'; g.lineWidth = 2; g.strokeRect(24, 24, W - 48, H - 48);
  // glyph medallion
  const cx = 104, cy = H / 2;
  g.fillStyle = acc; g.beginPath(); g.arc(cx, cy, 62, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#1d1712'; g.beginPath(); g.arc(cx, cy, 54, 0, Math.PI * 2); g.fill();
  g.fillStyle = acc; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = '64px "Segoe UI Symbol", "Noto Sans Symbols 2", "Apple Symbols", serif';
  g.fillText(glyph, cx, cy + 3);
  // text
  g.textAlign = 'left'; g.textBaseline = 'alphabetic';
  g.fillStyle = acc; g.font = '500 22px "JetBrains Mono", ui-monospace, monospace';
  g.fillText(`NO. ${n}`, 196, 66);
  g.fillStyle = '#f1f1e9'; g.font = 'italic 58px "Instrument Serif", Georgia, serif';
  const lines = wrapText(g, shop, 194, 122, W - 230, 52);
  g.fillStyle = 'rgba(241,241,233,.72)'; g.font = '500 20px "JetBrains Mono", ui-monospace, monospace';
  g.fillText(section.toUpperCase(), 196, Math.min(H - 40, 122 + lines * 52 + 4));
}

/** The kingdom's banner over the gate: the full Zarivaa wordmark on dark cloth. */
export function gateBanner() {
  const W = 1024, H = 360, c = canvas(W, H), g = c.getContext('2d');
  g.fillStyle = '#15160f'; g.fillRect(0, 0, W, H);
  const grd = g.createLinearGradient(0, 0, 0, H); grd.addColorStop(0, 'rgba(255,255,255,.05)'); grd.addColorStop(1, 'rgba(0,0,0,.3)');
  g.fillStyle = grd; g.fillRect(0, 0, W, H);
  g.strokeStyle = COLORS.lime; g.lineWidth = 6; g.strokeRect(16, 16, W - 32, H - 32);
  const [vx, vy, vw, vh] = LOGO_VIEWBOX, s = Math.min((W - 160) / vw, (H - 110) / vh);
  g.save(); g.translate((W - vw * s) / 2 - vx * s, (H - vh * s) / 2 - vy * s); g.scale(s, s);
  g.fillStyle = COLORS.white; g.fill(new Path2D(LOGO_PATHS.white), 'evenodd');
  g.fillStyle = COLORS.lime; g.fill(new Path2D(LOGO_PATHS.lime), 'evenodd');
  g.fillStyle = COLORS.orange; g.beginPath(); g.arc(DOT.x, DOT.y, DOT.r, 0, Math.PI * 2); g.fill();
  g.fill(new Path2D(LOGO_PATHS.ai), 'evenodd');
  g.restore();
  return tex(c, { repeat: false, aniso: 8 });
}

/** A tall banner for the keep: the Zarivaa mark (ligature and dot) on dark cloth with a swallowtail. */
export function keepBanner() {
  const W = 256, H = 640, c = canvas(W, H), g = c.getContext('2d');
  g.beginPath(); g.moveTo(0, 0); g.lineTo(W, 0); g.lineTo(W, H); g.lineTo(W / 2, H - 70); g.lineTo(0, H); g.closePath();
  g.fillStyle = '#15160f'; g.fill();
  g.save(); g.clip();
  g.strokeStyle = COLORS.lime; g.lineWidth = 10; g.stroke();
  g.restore();
  const [vx, vy, vw, vh] = MARK_VIEWBOX, s = (W - 70) / vw;
  g.save(); g.translate(35 - vx * s, 110 - vy * s); g.scale(s, s);
  g.fillStyle = COLORS.lime; g.fill(new Path2D(LOGO_PATHS.lime), 'evenodd');
  g.fillStyle = COLORS.orange; g.beginPath(); g.arc(DOT.x, DOT.y, DOT.r, 0, Math.PI * 2); g.fill();
  g.restore();
  g.fillStyle = COLORS.white; g.textAlign = 'center'; g.font = '600 30px Outfit, system-ui, sans-serif';
  g.fillText('ZARIVAA', W / 2, 470);
  return tex(c, { repeat: false });
}

/* ---------- realistic surface sets: colour + relief (normal map) ---------- */
/** turns a greyscale height canvas into a tangent-space normal map */
function normalFrom(hc, strength = 2) {
  const W = hc.width, H = hc.height, src = hc.getContext('2d').getImageData(0, 0, W, H).data;
  const out = canvas(W, H), g = out.getContext('2d'), img = g.createImageData(W, H), d = img.data;
  const h = (x, y) => src[(((y + H) % H) * W + ((x + W) % W)) * 4] / 255;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const dx = (h(x + 1, y) - h(x - 1, y)) * strength, dy = (h(x, y + 1) - h(x, y - 1)) * strength;
    const l = Math.hypot(dx, dy, 1), i = (y * W + x) * 4;
    d[i] = (-dx / l * 0.5 + 0.5) * 255; d[i + 1] = (dy / l * 0.5 + 0.5) * 255; d[i + 2] = (1 / l * 0.5 + 0.5) * 255; d[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  return tex(out, { srgb: false });
}
const blur = (g, c, px) => { g.filter = `blur(${px}px)`; g.drawImage(c, 0, 0); g.filter = 'none'; };

/** dressed limestone ashlar: varied blocks, chipped arrises, rain streaks and soot. One tile = 4 m. */
export function stoneSet() {
  const S = 512, c = canvas(S), g = c.getContext('2d'), hc = canvas(S), hg = hc.getContext('2d'), R = rng(12);
  g.fillStyle = '#8f877b'; g.fillRect(0, 0, S, S);
  hg.fillStyle = '#303030'; hg.fillRect(0, 0, S, S);
  const rows = 10, rh = S / rows;
  for (let r = 0; r < rows; r++) {
    let x = -R() * rh * 2;
    while (x < S) {
      const w = rh * (1.6 + R() * 1.6), y = r * rh;
      const l = 178 + R() * 46, warm = R() * 10;
      g.fillStyle = `rgb(${l + warm | 0},${l - 3 | 0},${l - 12 - warm | 0})`;
      g.fillRect(x + 1.5, y + 1.5, w - 3, rh - 3);
      // block face: slightly domed, chipped corners
      const grd = hg.createLinearGradient(0, y, 0, y + rh); grd.addColorStop(0, '#b8b8b8'); grd.addColorStop(0.5, '#d2d2d2'); grd.addColorStop(1, '#a8a8a8');
      hg.fillStyle = grd; hg.fillRect(x + 2, y + 2, w - 4, rh - 4);
      hg.fillStyle = '#303030';
      for (let k = 0; k < 3; k++) { const cx = x + (R() < 0.5 ? 2 : w - 2), cy = y + (R() < 0.5 ? 2 : rh - 2); hg.beginPath(); hg.arc(cx, cy, 2 + R() * 4, 0, 7); hg.fill(); }
      for (let k = 0; k < 40; k++) { const v = 150 + R() * 80; hg.fillStyle = `rgba(${v},${v},${v},.5)`; hg.fillRect(x + R() * w, y + R() * rh, 1 + R() * 3, 1 + R() * 3); }
      x += w;
    }
  }
  // tooling and pitting
  for (let i = 0; i < 16000; i++) { const v = R() < 0.5 ? 0 : 255; g.fillStyle = `rgba(${v},${v},${v},${R() * 0.07})`; g.fillRect(R() * S, R() * S, 1 + R() * 2, 1 + R() * 2); }
  // rain streaks and soot running down from the joints
  for (let i = 0; i < 70; i++) {
    const x = R() * S, y = R() * S, len = 30 + R() * 160, w = 2 + R() * 10;
    const grd = g.createLinearGradient(0, y, 0, y + len); grd.addColorStop(0, `rgba(40,34,28,${0.08 + R() * 0.14})`); grd.addColorStop(1, 'rgba(40,34,28,0)');
    g.fillStyle = grd; g.fillRect(x, y, w, len);
  }
  // patches of lichen
  for (let i = 0; i < 26; i++) { g.fillStyle = `rgba(${110 + R() * 40},${115 + R() * 30},70,${0.05 + R() * 0.08})`; g.beginPath(); g.arc(R() * S, R() * S, 6 + R() * 26, 0, 7); g.fill(); }
  blur(hg, hc, 0.6);
  return { map: tex(c, { aniso: 8 }), normalMap: normalFrom(hc, 3.2) };
}

/** dark natural slate: small overlapping tiles with a sheen. One tile = 3 m. */
export function slateSet() {
  const S = 512, c = canvas(S), g = c.getContext('2d'), hc = canvas(S), hg = hc.getContext('2d'), R = rng(24);
  g.fillStyle = '#4a4e55'; g.fillRect(0, 0, S, S);
  hg.fillStyle = '#000'; hg.fillRect(0, 0, S, S);
  const rows = 22, rh = S / rows, cw = S / 14;
  for (let r = 0; r < rows; r++) for (let k = -1; k < 15; k++) {
    const x = k * cw + (r % 2 ? cw / 2 : 0) + (R() - 0.5) * 2, y = r * rh;
    const l = 120 + R() * 70;
    g.fillStyle = `rgb(${l - 6 | 0},${l | 0},${l + 8 | 0})`; g.fillRect(x + 1, y, cw - 2, rh - 1);
    const grd = hg.createLinearGradient(0, y, 0, y + rh); grd.addColorStop(0, '#202020'); grd.addColorStop(0.9, '#e0e0e0'); grd.addColorStop(1, '#202020');
    hg.fillStyle = grd; hg.fillRect(x + 1, y, cw - 2, rh);
    if (R() < 0.08) { g.fillStyle = 'rgba(160,170,120,.25)'; g.fillRect(x + 1, y, cw - 2, rh - 1); } // a little moss
  }
  for (let i = 0; i < 9000; i++) { const v = R() < 0.5 ? 0 : 255; g.fillStyle = `rgba(${v},${v},${v},${R() * 0.06})`; g.fillRect(R() * S, R() * S, 1, 1 + R() * 3); }
  return { map: tex(c, { aniso: 8 }), normalMap: normalFrom(hc, 2.2) };
}

/** layered sedimentary rock for the island's underside. One tile = 14 m. */
export function rockSet() {
  const S = 512, c = canvas(S), g = c.getContext('2d'), hc = canvas(S), hg = hc.getContext('2d'), R = rng(92);
  g.fillStyle = '#9b8f82'; g.fillRect(0, 0, S, S);
  hg.fillStyle = '#808080'; hg.fillRect(0, 0, S, S);
  // strata bands
  let y = 0;
  while (y < S) {
    const h = 6 + R() * 26, l = 120 + R() * 70;
    g.fillStyle = `rgba(${l + 8 | 0},${l | 0},${l - 10 | 0},.7)`; g.fillRect(0, y, S, h);
    const v = 90 + R() * 120; hg.fillStyle = `rgb(${v | 0},${v | 0},${v | 0})`; hg.fillRect(0, y, S, h);
    hg.fillStyle = '#202020'; hg.fillRect(0, y + h - 1.5, S, 1.5);
    y += h;
  }
  // blocky fractures
  for (let i = 0; i < 140; i++) {
    const x = R() * S, yy = R() * S, w = 8 + R() * 50, h = 6 + R() * 30;
    hg.fillStyle = `rgba(${R() < 0.5 ? 20 : 230},${R() < 0.5 ? 20 : 230},${R() < 0.5 ? 20 : 230},.25)`; hg.fillRect(x, yy, w, h);
    g.fillStyle = `rgba(60,50,45,${R() * 0.15})`; g.fillRect(x, yy, w, h);
  }
  for (let i = 0; i < 14000; i++) { const v = R() < 0.5 ? 0 : 255; g.fillStyle = `rgba(${v},${v},${v},${R() * 0.08})`; g.fillRect(R() * S, R() * S, 1 + R() * 2, 1 + R() * 2); }
  blur(hg, hc, 1);
  return { map: tex(c), normalMap: normalFrom(hc, 2.5) };
}

/** fine meadow grass and clover, multiplied over the island's colours. One tile = 10 m. */
export function meadowTexture() {
  const S = 512, c = canvas(S), g = c.getContext('2d'), R = rng(78);
  g.fillStyle = '#9a9a9a'; g.fillRect(0, 0, S, S);
  for (let i = 0; i < 26; i++) { g.fillStyle = `rgba(${R() < 0.5 ? 60 : 200},${R() < 0.5 ? 60 : 200},${R() < 0.5 ? 60 : 200},.08)`; g.beginPath(); g.arc(R() * S, R() * S, 20 + R() * 60, 0, 7); g.fill(); }
  for (let i = 0; i < 16000; i++) {
    const l = 110 + R() * 145, x = R() * S, y = R() * S;
    g.strokeStyle = `rgba(${l},${l},${l * 0.95},.55)`; g.lineWidth = 1;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + (R() - 0.5) * 3, y - 2 - R() * 6); g.stroke();
  }
  return tex(c, { aniso: 8 });
}

/** heavy canvas in dark charcoal with a fine brand-colour pinstripe */
export function canvasAwning(color) {
  const W = 256, H = 128, c = canvas(W, H), g = c.getContext('2d'), R = rng(4);
  g.fillStyle = '#2a2a28'; g.fillRect(0, 0, W, H);
  for (let i = 0; i < 3000; i++) { g.fillStyle = `rgba(255,255,255,${R() * 0.04})`; g.fillRect(R() * W, R() * H, 2, 1); }
  for (let x = 16; x < W; x += 32) { g.fillStyle = color; g.globalAlpha = 0.75; g.fillRect(x, 0, 2, H); g.globalAlpha = 1; }
  g.fillStyle = color; g.fillRect(0, H - 8, W, 3);
  return tex(c, { repeat: false });
}

/** The Zarivaa logo cut into stone: a dark recess with a lit lower edge, plus a relief map so the chisel marks catch the light.
 *  `word` is the full wordmark, otherwise just the mark (ligature and dot). Returns { map, normalMap, aspect }. */
export function engravedLogo(word = true) {
  const [vx, vy, vw, vh] = word ? LOGO_VIEWBOX : MARK_VIEWBOX;
  const W = word ? 1536 : 768, H = Math.round(W * (vh / vw) * (word ? 1.0 : 1.0)), s = W / vw;
  const shapes = (g, fill) => {
    g.save(); g.translate(-vx * s, -vy * s); g.scale(s, s); g.fillStyle = fill;
    g.fill(new Path2D(LOGO_PATHS.lime), 'evenodd');
    if (word) { g.fill(new Path2D(LOGO_PATHS.white), 'evenodd'); g.fill(new Path2D(LOGO_PATHS.ai), 'evenodd'); }
    g.beginPath(); g.arc(DOT.x, DOT.y, DOT.r, 0, Math.PI * 2); g.fill();
    g.restore();
  };
  // colour: a pale lit lower rim, then the recess, then the paint of the logo inlaid in it
  const c = canvas(W, H), g = c.getContext('2d');
  g.save(); g.translate(W * 0.004, W * 0.004); shapes(g, 'rgba(240, 232, 210, .55)'); g.restore();
  shapes(g, 'rgba(6, 6, 5, .9)');
  const inlay = (path, col, rule = 'evenodd') => {
    g.save(); g.translate(-vx * s, -vy * s); g.scale(s, s);
    const p = new Path2D(path);
    g.fillStyle = col; g.fill(p, rule);
    g.lineWidth = 1.7; g.strokeStyle = 'rgba(8, 7, 5, .55)'; g.stroke(p);
    g.restore();
  };
  inlay(LOGO_PATHS.lime, COLORS.lime);
  if (word) { inlay(LOGO_PATHS.white, '#ece7da'); inlay(LOGO_PATHS.ai, COLORS.orange); }
  g.save(); g.translate(-vx * s, -vy * s); g.scale(s, s); g.fillStyle = COLORS.orange; g.beginPath(); g.arc(DOT.x, DOT.y, DOT.r, 0, Math.PI * 2); g.fill(); g.restore();
  g.globalCompositeOperation = 'source-atop';
  const gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, 'rgba(0,0,0,.3)'); gr.addColorStop(1, 'rgba(0,0,0,.05)');
  g.fillStyle = gr; g.fillRect(0, 0, W, H);
  // relief: stone is high, the carving low, softened into bevelled walls
  const hc = canvas(W, H), hg = hc.getContext('2d');
  hg.fillStyle = '#c8c8c8'; hg.fillRect(0, 0, W, H);
  shapes(hg, '#000');
  const sm = canvas(W, H), sg = sm.getContext('2d');
  blur(sg, hc, Math.max(2, W / 500));
  return { map: tex(c, { repeat: false, aniso: 8 }), normalMap: normalFrom(sm, 10), aspect: W / H };
}

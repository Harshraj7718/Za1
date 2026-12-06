// The original Zarivaa site's sections (everything below the 3D hero), ported as is from the
// old single-file site: its vanilla behaviour first, then its GSAP motion layer.
// Only changes: asset paths (/legacy/...), no old header/loader/cursor (the 3D hero has its own),
// GSAP/SplitText come from npm, and "back to top" goes through Lenis.
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { SplitText } from 'gsap/SplitText';
import { lenis } from '../core/common.js';
import './legacy.css';

export function initLegacy() {
  if (!document.getElementById('legacy')) return;
  const $ = (s, c = document) => c.querySelector(s);
  const $$ = (s, c = document) => [...c.querySelectorAll(s)];
  $$('.yr').forEach(el => el.textContent = new Date().getFullYear());

  // marquees
  const fill = (el, items) => {
    const html = items.map(t => `<span>${t}<em>·</em></span>`).join('');
    el.innerHTML = html.repeat(4);
  };
  fill($('#mq1'), ['Founders', 'Identity', 'Authority', 'Audience', 'Content', 'AI systems', 'Commerce']);
  fill($('#mq2'), ['Built in public', 'Identity', 'Strategy', 'Creativity', 'Technology', 'Expansion', 'Practise what we preach']);

  // reveal
  const io = new IntersectionObserver(es => es.forEach(e => {
    if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); }
  }), { rootMargin: '0px 0px -10% 0px' });
  $$('.reveal').forEach(el => io.observe(el));

  // diagonal text reveal: words brighten top-left → bottom-right as the heading scrolls through
  const stmt = $('#stmt');
  const words = [];
  const wrapWords = node => {
    [...node.childNodes].forEach(n => {
      if (n.nodeType === 3) {
        const frag = document.createDocumentFragment();
        n.textContent.split(/\s+/).filter(Boolean).forEach(t => {
          const s = document.createElement('span');
          s.className = 'w'; s.textContent = t;
          s.dataset.on = node.classList?.contains('lime') ? '121,217,0' : '241,241,233';
          frag.appendChild(s); words.push(s);
        });
        n.replaceWith(frag);
      } else if (n.nodeType === 1 && n.tagName !== 'BR') wrapWords(n);
    });
  };
  wrapWords(stmt);
  const DIM = [44, 58, 44], SPREAD = .3, DIR = .5;
  let diag = [];
  const measure = () => {
    const c = stmt.getBoundingClientRect();
    diag = words.map(w => {
      const r = w.getBoundingClientRect();
      const cx = (r.left - c.left + r.width / 2) / (c.width || 1);
      const cy = (r.top - c.top + r.height / 2) / (c.height || 1);
      return (1 - DIR) * cx + DIR * cy;
    });
  };
  const paintStmt = () => {
    const r = stmt.getBoundingClientRect(), vh = innerHeight;
    // 0 when the top hits 85% of the viewport, 1 when the bottom reaches 40%
    const p = Math.min(1, Math.max(0, (vh * .85 - r.top) / (vh * .45 + r.height)));
    words.forEach((w, i) => {
      const start = diag[i] * (1 - SPREAD);
      const t = Math.min(1, Math.max(0, (p - start) / SPREAD));
      const on = w.dataset.on.split(',').map(Number);
      w.style.opacity = .15 + .85 * t;
      w.style.color = `rgb(${on.map((v, k) => Math.round(DIM[k] + (v - DIM[k]) * t))})`;
    });
  };
  measure();
  new ResizeObserver(() => { measure(); paintStmt(); }).observe(stmt);
  document.fonts?.ready.then(() => { measure(); paintStmt(); });
  addEventListener('scroll', paintStmt, { passive: true });
  paintStmt();

  // scroll-lit lists (lit when passing the centre band of the viewport)
  const lit = $$('.line, #stack div, #rules p, #diff .row');
  const film = $('#filmVid');
  // film: scroll-expansion — media grows from a 300×400 card to full screen while the title splits apart
  const xp = $('#filmXp'), xpMedia = $('#film'), xpBg = $('#xpBg'), xpShade = $('#xpShade');
  const xpL = $('#xpL'), xpR = $('#xpR'), xpSL = $('#xpSL'), xpSR = $('#xpSR');
  const expand = vh => {
    const r = xp.getBoundingClientRect();
    if (r.bottom < 0 || r.top > vh) return;
    const p = Math.min(1, Math.max(0, -r.top / ((r.height - vh) * .7)));
    const vw = document.documentElement.clientWidth, mob = vw < 768;
    const w0 = Math.min(300, vw * .62), h0 = Math.min(400, vh * .5);
    xpMedia.style.width = `${w0 + (vw - w0) * p}px`;
    xpMedia.style.height = `${h0 + (vh - h0) * p}px`;
    xpBg.style.opacity = 1 - p;
    xpShade.style.opacity = .5 - p * .3;
    const tx = p * (mob ? 180 : 150);
    xpL.style.transform = xpSL.style.transform = `translateX(-${tx}vw)`;
    xpR.style.transform = xpSR.style.transform = `translateX(${tx}vw)`;
  };
  const hdr = $('#hdr'), prog = $('#progress'), mcta = $('#mcta');
  let lastY = 0;
  const onScroll = () => {
    const y = scrollY, vh = innerHeight;
    const max = document.documentElement.scrollHeight - vh;
    if (prog) prog.style.width = (y / max * 100) + '%';
    hdr?.classList.toggle('scrolled', y > 40);
    hdr?.classList.toggle('hide', y > lastY && y > vh * .8);
    mcta?.classList.toggle('show', y > vh * .9 && y < max - vh * 1.2);
    lastY = y;
    for (const el of lit) {
      const r = el.getBoundingClientRect();
      el.classList.toggle('on', r.top < vh * .72);
    }
    expand(vh);
  };
  addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  // film: plays when visible, click toggles
  let userPaused = false;
  new IntersectionObserver(([e]) => {
    if (e.isIntersecting && !userPaused) film.play().catch(() => {}); else film.pause();
  }, { threshold: .35 }).observe(film);
  const toggleFilm = () => {
    if (film.paused) { userPaused = false; film.play(); } else { userPaused = true; film.pause(); }
  };
  $('#film').addEventListener('click', toggleFilm);
  $('#film').addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggleFilm(); } });
  film.addEventListener('play', () => $('#xpPlay').style.opacity = 0);
  film.addEventListener('pause', () => $('#xpPlay').style.opacity = 1);
  addEventListener('resize', () => expand(innerHeight));

  // reel videos play only while on screen
  const vio = new IntersectionObserver(es => es.forEach(e => {
    e.isIntersecting ? e.target.play().catch(() => {}) : e.target.pause();
  }), { threshold: .25 });
  $$('video[data-auto]').forEach(v => vio.observe(v));
  // their posters wait until the strip is a screen away, so they don't compete with the hero
  const pio = new IntersectionObserver(es => es.forEach(e => {
    if (!e.isIntersecting) return;
    $$('video[data-poster]', e.target).forEach(v => { v.poster = v.dataset.poster; v.removeAttribute('data-poster'); });
    pio.unobserve(e.target);
  }), { rootMargin: '100% 0px' });
  pio.observe($('#strip'));

  // reel strip: dots + drag to scroll
  const strip = $('#strip'), dots = $('#dots');
  const clips = $$('.clip', strip);
  dots.innerHTML = clips.map(() => '<i></i>').join('');
  const syncDots = () => {
    const i = Math.round(strip.scrollLeft / (strip.scrollWidth - strip.clientWidth || 1) * (clips.length - 1));
    $$('i', dots).forEach((d, k) => d.classList.toggle('on', k === i));
  };
  strip.addEventListener('scroll', syncDots, { passive: true }); syncDots();
  [strip, $('#wall')].forEach(el => {
    let down = false, sx = 0, sl = 0;
    el.addEventListener('pointerdown', e => { if (e.pointerType !== 'mouse') return; down = true; sx = e.clientX; sl = el.scrollLeft; el.style.scrollSnapType = 'none'; el.style.cursor = 'grabbing'; });
    addEventListener('pointerup', () => { if (!down) return; down = false; el.style.scrollSnapType = ''; el.style.cursor = ''; });
    addEventListener('pointermove', e => { if (down) el.scrollLeft = sl - (e.clientX - sx); });
  });



  // final CTA: logo particle field (vanilla port of Framer "Logo Particle Field")
  (() => {
    const sec = $('#apply'), cv = $('#lpf');
    if (!sec || !cv) return;
    const ctx = cv.getContext('2d');
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const PAL = ['#002400', '#FF9100', '#031503'];
    const rgba = (hex, a) => `rgba(${parseInt(hex.slice(1,3),16)},${parseInt(hex.slice(3,5),16)},${parseInt(hex.slice(5,7),16)},${a})`;
    const LOGO_A = .42, REACH = 120, FIELD = 90, TRAIL = 1.5;
    let w = 1, h = 1, dpr = 1, pr = 1.6, pts = [], bg = [], img = null, vis = false, raf = 0, last = 0, t = 0;
    const ptr = { x: 0, y: 0, vx: 0, vy: 0, speed: 0, t: 0, inside: false, moved: -99 };
    const fol = { x: 0, y: 0, vx: 0, vy: 0, inf: 0 };
    let trail = [];

    function build() {
      const r = sec.getBoundingClientRect();
      w = Math.max(1, r.width); h = Math.max(1, r.height);
      dpr = Math.min(devicePixelRatio || 1, 2);
      cv.width = w * dpr | 0; cv.height = h * dpr | 0;
      const mob = w < 700, sp = mob ? 4 : 5;
      pr = mob ? 1.2 : 1.7;
      pts = [];
      if (img) {
        const off = document.createElement('canvas'); off.width = w | 0; off.height = h | 0;
        const o = off.getContext('2d', { willReadFrequently: true });
        const ratio = img.width / img.height;
        const dh = Math.min(h * .8, w * (mob ? 1.05 : .6) / ratio), dw = dh * ratio;
        o.drawImage(img, (w - dw) / 2, (h - dh) / 2, dw, dh);
        const d = o.getImageData(0, 0, off.width, off.height).data;
        for (let y = 0; y < off.height; y += sp) for (let x = 0; x < off.width; x += sp) {
          const i = (y * off.width + x) * 4;
          if (d[i + 3] > 120) pts.push(d[i + 1] > d[i] ? { ox: x, oy: y, r: 0, g: 36, b: 0 } : { ox: x, oy: y, r: d[i], g: d[i + 1], b: d[i + 2] });
        }
      }
      bg = [];
      for (let y = 10; y < h; y += 22) for (let x = 10; x < w; x += 22)
        bg.push({ x, y, c: rgba(PAL[(x + y) % 3], .1), r: .8 + x * y % 1e3 / 1e3 });
    }

    function draw(now) {
      const dt = Math.min(.033, Math.max(.001, (now - (last || now)) / 1e3)); last = now; t += dt;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, w, h);
      fol.vx += (ptr.x - fol.x) * .1; fol.vy += (ptr.y - fol.y) * .1;
      fol.vx *= .86; fol.vy *= .86; fol.x += fol.vx; fol.y += fol.vy;
      fol.inf += ((ptr.inside || now / 1e3 - ptr.moved < 1.2 ? 1 : 0) - fol.inf) * .04;
      const inf = fol.inf, stretch = Math.min(1.5, ptr.speed / 800);
      const ang = Math.atan2(ptr.vy, ptr.vx || 1);

      for (const b of bg) {
        const dx = fol.x - b.x, dy = fol.y - b.y, dist = Math.max(1, Math.hypot(dx, dy));
        const n = Math.max(0, 1 - dist / (REACH * 1.15)) * inf;
        ctx.fillStyle = b.c; ctx.beginPath();
        ctx.arc(b.x + dx / dist * n * 3.24, b.y + dy / dist * n * 2.16, b.r * (1 + n * 1.1), 0, Math.PI * 2); ctx.fill();
      }
      if (inf > .01) {
        const g = ctx.createRadialGradient(fol.x, fol.y, FIELD * .2, fol.x, fol.y, FIELD);
        g.addColorStop(0, rgba(PAL[1], .1 * inf)); g.addColorStop(.55, rgba(PAL[0], .06 * inf)); g.addColorStop(1, rgba(PAL[2], 0));
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(fol.x, fol.y, FIELD, 0, Math.PI * 2); ctx.fill();
      }
      for (const p of pts) {
        const f1 = Math.sin(p.ox * .023 - p.oy * .011 + t * 1.35), f2 = Math.sin(p.ox * -.014 + p.oy * .027 - t * 1.05), f3 = Math.cos(p.ox * .008 + p.oy * .02 + t * 1.7);
        let x = p.ox + 3.2 * (f1 * .5 + f2 * .33 + f3 * .27), y = p.oy + 3.2 * (f1 * -.24 + f2 * .58 + f3 * .3);
        const dx = fol.x - x, dy = fol.y - y, dist = Math.hypot(dx, dy);
        const n = Math.max(0, 1 - dist / REACH) * inf, core = Math.max(0, 1 - dist / 60) * inf;
        if (n > 0) { const pull = (n * 8.8 + core * 5.2) * 1.48; x += dx / Math.max(1, dist) * pull; y += dy / Math.max(1, dist) * pull; }
        const k = 1;
        ctx.fillStyle = `rgba(${Math.min(255, p.r * k) | 0},${Math.min(255, p.g * k) | 0},${Math.min(255, p.b * k) | 0},${Math.min(1, LOGO_A * (.8 + n * .9 + core * .4))})`;
        ctx.beginPath(); ctx.arc(x, y, Math.max(.2, pr * (1 + .15 * Math.sin(t * 2 + p.oy * .03) + n * .95 + core * .35)), 0, Math.PI * 2); ctx.fill();
      }
      if (inf > .01) {
        const size = 38 * inf, N = 32;
        for (let i = 0; i < N; i++) {
          const a = i / (N - 1) * Math.PI * 2, ring = .25 + i * 17 % 100 / 100;
          const ex = Math.cos(a) * size * (.35 + ring) * (1 + stretch * .8), ey = Math.sin(a) * size * (.35 + ring) * (1 - stretch * .35);
          ctx.fillStyle = rgba(PAL[i % 3], (.05 + .18 * (1 - ring)) * inf); ctx.beginPath();
          ctx.arc(fol.x + ex * Math.cos(ang) - ey * Math.sin(ang), fol.y + ex * Math.sin(ang) + ey * Math.cos(ang), 1 + (3.8 * (1 - ring) + .55) * inf, 0, Math.PI * 2); ctx.fill();
        }
      }
      const tn = now / 1e3;
      trail = trail.filter(p => tn - p.t <= TRAIL);
      trail.forEach((p, i) => {
        const k = Math.max(0, 1 - (tn - p.t) / TRAIL) * inf;
        if (k <= .001) return;
        const base = (2 + 11 * k) * 1.18;
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(ang);
        ctx.fillStyle = rgba(PAL[i % 3], .4 * k); ctx.beginPath();
        ctx.ellipse(0, 0, base * (1 + stretch * k * 1.8), base * .75, 0, 0, Math.PI * 2); ctx.fill(); ctx.restore();
      });
    }

    const loop = now => { draw(now); raf = (vis && !document.hidden) ? requestAnimationFrame(loop) : 0; };
    const kick = () => { if (!reduce && vis && !raf && !document.hidden) raf = requestAnimationFrame(loop); };
    const redraw = () => { build(); draw(performance.now()); };

    sec.addEventListener('pointermove', e => {
      if (reduce) return;
      const r = sec.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top, now = performance.now();
      const dt = Math.max(.001, (now - (ptr.t || now)) / 1e3);
      if (!ptr.inside && fol.inf < .02) { fol.x = ptr.x = x; fol.y = ptr.y = y; fol.vx = fol.vy = 0; }
      ptr.vx = (x - ptr.x) / dt; ptr.vy = (y - ptr.y) / dt; ptr.speed = Math.hypot(ptr.vx, ptr.vy);
      ptr.x = x; ptr.y = y; ptr.t = now; ptr.inside = true; ptr.moved = now / 1e3;
      trail.push({ x, y, t: now / 1e3 }); if (trail.length > 80) trail.shift();
    });
    sec.addEventListener('pointerleave', () => { ptr.inside = false; });
    new IntersectionObserver(([en]) => { vis = en.isIntersecting; kick(); }).observe(sec);
    document.addEventListener('visibilitychange', kick);
    new ResizeObserver(redraw).observe(sec);
    const im = new Image();
    im.onload = () => { img = im; redraw(); };
    im.src = '/legacy/img/icon.png';
  })();

  // globe: rotating dotted Earth (vanilla port of "Wireframe Dotted Globe"), drawn in the site's greens
  (() => {
    const fig = $('#globe');
    if (!fig) return;
    const cv = $('canvas', fig), ctx = cv.getContext('2d');
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const RAD = Math.PI / 180;
    let dots = null, rings = [], size = 0, dpr = 1, lon0 = 78, lat0 = 18, vis = false, drag = null, last = 0;

    // orthographic projection centred on (lon0, lat0); returns [x, y, depth] — depth > 0 is the visible side
    const sp0 = () => [Math.sin(lat0 * RAD), Math.cos(lat0 * RAD)];
    const proj = (lng, lat, R, c, s0, c0) => {
      const l = (lng - lon0) * RAD, p = lat * RAD, cp = Math.cos(p), sp = Math.sin(p), cl = Math.cos(l);
      return [c + R * cp * Math.sin(l), c - R * (c0 * sp - s0 * cp * cl), s0 * sp + c0 * cp * cl];
    };
    // polyline of [lng, lat, lng, lat, …], broken wherever it passes behind the globe
    const line = (pts, R, c, s0, c0) => {
      let pen = false;
      for (let i = 0; i < pts.length; i += 2) {
        const [x, y, z] = proj(pts[i], pts[i + 1], R, c, s0, c0);
        if (z > 0) { pen ? ctx.lineTo(x, y) : ctx.moveTo(x, y); pen = true; } else pen = false;
      }
    };
    const grat = [];
    for (let lng = -180; lng < 180; lng += 15) { const m = []; for (let lat = -90; lat <= 90; lat += 3) m.push(lng, lat); grat.push(m); }
    for (let lat = -75; lat <= 75; lat += 15) { const m = []; for (let lng = -180; lng <= 180; lng += 3) m.push(lng, lat); grat.push(m); }

    function render() {
      if (!size) return;
      const c = size / 2, R = size / 2 - 2, [s0, c0] = sp0(), k = size / 360;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, size, size);
      ctx.beginPath(); ctx.arc(c, c, R, 0, Math.PI * 2);
      ctx.fillStyle = '#062006'; ctx.fill();
      ctx.lineWidth = 1.5; ctx.strokeStyle = 'rgba(121,217,0,.55)'; ctx.stroke();
      ctx.beginPath(); grat.forEach(g => line(g, R, c, s0, c0));
      ctx.lineWidth = .8; ctx.strokeStyle = 'rgba(241,241,233,.09)'; ctx.stroke();
      if (!dots) return;
      ctx.beginPath(); rings.forEach(r => line(r, R, c, s0, c0));
      ctx.lineWidth = .9; ctx.strokeStyle = 'rgba(121,217,0,.5)'; ctx.stroke();
      const r = Math.max(.7, 1.1 * k);
      ctx.beginPath();
      for (let i = 0; i < dots.length; i += 2) {
        const [x, y, z] = proj(dots[i], dots[i + 1], R, c, s0, c0);
        if (z > .02) { ctx.moveTo(x + r, y); ctx.arc(x, y, r, 0, Math.PI * 2); }
      }
      ctx.fillStyle = 'rgba(121,217,0,.82)'; ctx.fill();
    }

    function fit() {
      size = Math.round(cv.clientWidth); dpr = Math.min(devicePixelRatio || 1, 2);
      cv.width = cv.height = size * dpr;
      render();
    }
    function tick(now) {
      const dt = Math.min(.05, (now - (last || now)) / 1e3); last = now;
      if (!drag) lon0 -= 10 * dt;
      render();
      if (vis && !still) requestAnimationFrame(tick); else last = 0;
    }

    cv.addEventListener('pointerdown', e => {
      drag = { x: e.clientX, y: e.clientY, lon: lon0, lat: lat0 };
      cv.setPointerCapture(e.pointerId); fig.classList.add('grab');
    });
    cv.addEventListener('pointermove', e => {
      if (!drag) return;
      lon0 = drag.lon - (e.clientX - drag.x) * .4;
      lat0 = Math.max(-80, Math.min(80, drag.lat + (e.clientY - drag.y) * .4));
      if (still || !vis) render();
    });
    const end = () => { drag = null; fig.classList.remove('grab'); };
    cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', end);

    new ResizeObserver(fit).observe(cv);
    new IntersectionObserver(([en]) => {
      const was = vis; vis = en.isIntersecting;
      if (vis && !was && !still) requestAnimationFrame(tick);
    }).observe(fig);
    fetch('/legacy/data/globe.json').then(r => r.json()).then(d => { dots = d.dots; rings = d.rings; render(); })
      .catch(() => fig.classList.add('nodata'));
  })();


  // application: one question per step
  const steps = [
    { id: 'start', label: 'Start', type: 'choice', q: 'How soon are you looking to start?',
      opts: ['This week', 'In the next two weeks', 'This month', 'Next month or later'] },
    { id: 'need', label: 'Need', type: 'choice', q: 'What do you want Zarivaa to do for you?',
      opts: ['Build my founder personal brand', 'Brand strategy & infrastructure', 'Content, social & campaigns', 'AI & next-generation business systems', 'Commerce strategy & expansion', 'Consulting & workshops'] },
    { id: 'stage', label: 'Stage', type: 'choice', q: 'Where is your business today?',
      sub: 'Roughly is fine — it only helps us come to the call with the right plan.',
      opts: ['Just an idea', 'Launching in the next few months', 'Selling and ready to grow', 'Established and ready to expand'] },
    { id: 'name', label: 'Name', type: 'text', q: "What's your name?", ph: 'Jane Doe', ac: 'name' },
    { id: 'email', label: 'Email', type: 'email', q: "What's your email?", ph: 'you@company.com', ac: 'email' },
    { id: 'phone', label: 'Phone', type: 'phone', q: "What's your phone number?",
      sub: "We'll only use this to reach you about your project.", ph: '00000 00000' },
    { id: 'what', label: 'Work', type: 'text', q: 'What do you do?',
      sub: "Your business, your product, or what you're creating.", ph: 'Founder, fintech startup' },
    { id: 'social', label: 'Instagram', type: 'text', q: 'Where can we find you?',
      sub: "Instagram handle. Skip it if you'd rather not.", ph: '@yourhandle', optional: true },
  ];
  const codes = [['IN', '+91'], ['AE', '+971'], ['US', '+1'], ['GB', '+44'], ['SG', '+65'], ['AU', '+61'], ['CA', '+1']];
  const answers = {};
  let cur = 0;
  const app = $('#app'), body = $('#appBody'), up = $('#appUp'), go = $('#appGo'), back = $('#appBack'), skip = $('#appSkip');
  const esc = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const pad = n => String(n).padStart(2, '0');
  $('#appT').textContent = pad(steps.length);

  const valid = s => {
    const v = (answers[s.id] || '').trim();
    if (s.optional) return true;
    if (s.type === 'email') return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
    if (s.type === 'phone') return v.replace(/\D/g, '').length >= 7;
    return v.length > 0;
  };
  const sync = () => go.classList.toggle('idle', !valid(steps[cur]));

  const render = () => {
    const s = steps[cur];
    $('#appN').textContent = pad(cur + 1);
    let html = `<h4 class="app-q">${s.q}</h4>${s.sub ? `<p class="app-sub">${s.sub}</p>` : ''}`;
    if (s.type === 'choice') {
      html += '<div class="app-opts">' + s.opts.map((o, i) =>
        `<button type="button" class="app-opt${answers[s.id] === o ? ' on' : ''}" data-v="${esc(o)}"><small>${pad(i + 1)}</small><span>${esc(o)}</span><i></i></button>`).join('') +
        '</div><span class="app-hint">Pick one to continue</span>';
    } else {
      const val = esc(s.type === 'phone' ? (answers[s.id] || '').replace(/^\+\d+\s*/, '') : answers[s.id] || '');
      html += '<label class="app-field">' +
        (s.type === 'phone' ? `<select aria-label="Country code">${codes.map(([c, d]) => `<option value="${d}"${(answers.code || '+91') === d && c === (answers.cc || 'IN') ? ' selected' : ''} data-c="${c}">${c} ${d}</option>`).join('')}</select>` : '') +
        `<input type="${s.type === 'phone' ? 'tel' : s.type}" placeholder="${s.ph}" value="${val}"${s.ac ? ` autocomplete="${s.ac}"` : ''} aria-label="${esc(s.q)}"></label>` +
        '<span class="app-hint">Press enter to continue</span>';
    }
    body.innerHTML = html;
    body.style.animation = 'none'; body.offsetHeight; body.style.animation = '';
    up.innerHTML = steps.slice(cur + 1, cur + 3).map(n => `<div>${n.q}</div>`).join('');
    back.textContent = cur ? '← Back' : 'Close application';
    skip.hidden = !s.optional;
    go.textContent = cur === steps.length - 1 ? 'Submit application' : 'Next →';
    sync();

    $$('.app-opt', body).forEach(b => b.addEventListener('click', () => {
      answers[s.id] = b.dataset.v;
      $$('.app-opt', body).forEach(x => x.classList.toggle('on', x === b));
      sync();
      setTimeout(next, 280);
    }));
    const inp = $('input', body);
    if (inp) {
      const sel = $('select', body);
      const store = () => {
        if (sel) {
          answers.code = sel.value; answers.cc = sel.selectedOptions[0].dataset.c;
          answers[s.id] = inp.value.trim() ? `${sel.value} ${inp.value.trim()}` : '';
        } else answers[s.id] = inp.value;
        sync();
      };
      inp.addEventListener('input', store);
      sel && sel.addEventListener('change', store);
      inp.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); next(); } });
      setTimeout(() => inp.focus({ preventScroll: true }), 60);
    }
  };

  const next = () => {
    const s = steps[cur];
    if (!valid(s)) {
      const h = $('.app-hint', body);
      h.classList.add('err');
      h.textContent = s.type === 'email' ? 'Enter a valid email to continue' : s.type === 'phone' ? 'Enter a valid number to continue' : s.type === 'choice' ? 'Pick one to continue' : 'Fill this in to continue';
      return;
    }
    if (cur < steps.length - 1) { cur++; render(); } else submit();
  };

  // Hook for delivering applications (email service / CRM) goes here.
  const submit = () => {
    const data = {};
    steps.forEach(s => data[s.label] = answers[s.id] || '—');
    window.zarivaApplication = data;
    $('.app-card').innerHTML = `<div class="app-done app-body">
      <div class="app-top"><span class="eyebrow">Application</span><span class="app-count"><b>${pad(steps.length)}</b> / ${pad(steps.length)}</span></div>
      <h4 class="app-q">Application received.</h4>
      <p>Thank you, ${esc((answers.name || '').trim().split(' ')[0])}. A strategist will look at where you are and what you want to create, and get back to you with a clear next step.</p>
      <div class="app-sum">${Object.entries(data).map(([k, v]) => `<div><small>${k}</small><span>${esc(v)}</span></div>`).join('')}</div>
    </div>`;
  };

  const openApp = () => {
    if (!app.hidden) return;
    $('#appIntro').hidden = true; app.hidden = false; cur = 0; render();
  };
  $('#appOpen').addEventListener('click', openApp);
  go.addEventListener('click', next);
  skip.addEventListener('click', () => { answers[steps[cur].id] = ''; cur < steps.length - 1 ? (cur++, render()) : submit(); });
  back.addEventListener('click', () => {
    if (cur) { cur--; render(); return; }
    app.hidden = true; $('#appIntro').hidden = false;
  });
  // every "apply" link on the page lands on the open application
  $$('a[href="#apply"]').forEach(a => a.addEventListener('click', openApp));
  // number keys pick options
  addEventListener('keydown', e => {
    if (app.hidden || steps[cur]?.type !== 'choice' || !/^[1-9]$/.test(e.key) || e.target.matches('input,select,textarea')) return;
    const b = $$('.app-opt', body)[+e.key - 1];
    b && b.click();
  });

  // ---- GSAP motion layer ----
  {
  gsap.registerPlugin(ScrollTrigger, SplitText);
  const $$ = (s, c = document) => [...c.querySelectorAll(s)];
  const root = document.documentElement;
  const mm = gsap.matchMedia();

  mm.add({ motion: '(prefers-reduced-motion: no-preference)', fine: '(pointer: fine)' }, ctx => {
    const { motion, fine } = ctx.conditions;
    if (!motion) return;
    root.classList.add('gs');

    // headings: each line rises out of a mask
    {
      document.fonts.ready.then(() => {
        $$('.legacy h2.reveal').filter(h => !h.closest('.note')).forEach(h => {
          h.classList.remove('reveal');
          SplitText.create(h, {
            type: 'lines', mask: 'lines', autoSplit: true,
            onSplit: self => gsap.from(self.lines, {
              yPercent: 110, duration: 1.1, ease: 'expo.out', stagger: .09,
              scrollTrigger: { trigger: h, start: 'top 88%', once: true }
            })
          });
        });
        ScrollTrigger.refresh();
      });
    }

    // hero content drifts up and fades as you scroll past it

    // counters: 5 / 1 / 0 count into place (0 counts down — no more agencies)
    $$('.stat strong, .kpis strong').forEach(el => {
      const end = +el.textContent.trim();
      if (Number.isNaN(end)) return;
      const o = { v: end === 0 ? 5 : 0 };
      gsap.to(o, { v: end, duration: 1.6, ease: 'power3.out', onUpdate: () => { el.textContent = Math.round(o.v); },
        scrollTrigger: { trigger: el, start: 'top 90%', once: true } });
    });

    // section numbers swing in
    $$('.num').forEach(n => gsap.from(n, { yPercent: 60, rotate: -6, opacity: 0, duration: 1.2, ease: 'expo.out',
      scrollTrigger: { trigger: n, start: 'top 90%', once: true } }));

    // reels and journey cards deal in from the right / drop onto the wall
    gsap.from('#strip .clip', { x: 160, opacity: 0, duration: 1.2, ease: 'expo.out', stagger: .07,
      scrollTrigger: { trigger: '#strip', start: 'top 85%', once: true } });
    const cards = $$('#wall .card');
    gsap.set(cards, { transition: 'none' });
    gsap.from(cards, { y: -90, rotation: i => (i % 2 ? 10 : -10), opacity: 0, duration: 1, ease: 'back.out(1.5)', stagger: .07,
      scrollTrigger: { trigger: '#wall', start: 'top 85%', once: true },
      onComplete: () => gsap.set(cards, { clearProps: 'transform,opacity,transition' }) });

    // engine: chips pop in one after another inside each pillar
    $$('.stage').forEach(st => gsap.from($$('.chips span', st), { y: 14, opacity: 0, duration: .6, ease: 'power3.out', stagger: .05,
      scrollTrigger: { trigger: st, start: 'top 80%', once: true } }));

    // parallax: gallery photos, the philosophy backdrop and the big background mark
    $$('.gallery figure').forEach(f => gsap.fromTo(f.querySelector('img'), { '--py': '-6%' }, { '--py': '6%', ease: 'none',
      scrollTrigger: { trigger: f, start: 'top bottom', end: 'bottom top', scrub: true } }));
    gsap.fromTo('.philo .bg', { '--py': '-8%' }, { '--py': '8%', ease: 'none',
      scrollTrigger: { trigger: '.philo', start: 'top bottom', end: 'bottom top', scrub: true } });
    gsap.to('.chap .deco', { rotate: 40, yPercent: -20, ease: 'none',
      scrollTrigger: { trigger: '.chap .deco', start: 'top bottom', end: 'bottom top', scrub: true } });

    // offer: figures and list rows stagger in
    gsap.from('.offer-grid > div', { y: 30, opacity: 0, duration: .9, ease: 'expo.out', stagger: .08,
      scrollTrigger: { trigger: '.offer-grid', start: 'top 85%', once: true } });
    gsap.from('.offer-list > div', { x: -24, opacity: 0, duration: .8, ease: 'expo.out', stagger: .06,
      scrollTrigger: { trigger: '.offer-list', start: 'top 85%', once: true } });

    // marquees speed up (and reverse) with scroll velocity, then ease back to cruising speed
    const anims = $$('.marquee .track').map(t => t.getAnimations()[0]).filter(Boolean);
    if (anims.length) {
      let boost = 1;
      ScrollTrigger.create({ onUpdate: self => {
        const v = self.getVelocity() / 250;
        boost = gsap.utils.clamp(-8, 8, Math.abs(v) > Math.abs(boost) ? v : boost);
      } });
      const tick = () => {
        boost += ((boost < 0 ? -1 : 1) - boost) * .06;
        anims.forEach(a => { a.playbackRate = boost; });
      };
      gsap.ticker.add(tick);
      ctx.add(() => () => { gsap.ticker.remove(tick); anims.forEach(a => { a.playbackRate = 1; }); });
    }

    // magnetic buttons (mouse only)
    if (fine) $$('.legacy .btn, .legacy .app-open').forEach(b => {
      b.style.transition = 'background .3s, color .45s';
      const xTo = gsap.quickTo(b, 'x', { duration: .5, ease: 'power3' }), yTo = gsap.quickTo(b, 'y', { duration: .5, ease: 'power3' });
      const move = e => { const r = b.getBoundingClientRect(); xTo((e.clientX - r.left - r.width / 2) * .25); yTo((e.clientY - r.top - r.height / 2) * .35); };
      const leave = () => gsap.to(b, { x: 0, y: 0, duration: .9, ease: 'elastic.out(1,.4)' });
      b.addEventListener('pointermove', move); b.addEventListener('pointerleave', leave);
      ctx.add(() => () => { b.removeEventListener('pointermove', move); b.removeEventListener('pointerleave', leave); b.style.transition = ''; });
    });

    return () => root.classList.remove('gs');
  });

  // layout shifts after the loader, fonts and images settle
  addEventListener('load', () => ScrollTrigger.refresh());
  new MutationObserver(() => ScrollTrigger.refresh()).observe(root, { attributes: true, attributeFilter: ['class'] });
  }
}

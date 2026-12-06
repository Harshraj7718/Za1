// Footer: the edge of the world. Links and the newsletter up top; below them a night
// horizon of drawn ridges, the Zarivaa wordmark rising behind them as you arrive (the same
// sign that rises in the 3D hero) and the twelve place-lights resting along the ridge.
// Everything is drawn in code: ridges from layered sine noise, the logo from the traced paths.
import { gsap, lenis, reduced } from '../core/common.js';
import { logoSVG } from '../brand/logo.js';
import { PAGES, pageUrl } from '../sections.js';
import './footer.css';

const W = 1440, H = 420;
// a ridge line: a few octaves of sine noise, lifted at both ends like the rim of the world
const ridge = (seed, base, amp) => (x) => {
  const t = x / W;
  let y = 0, a = 1, f = 1;
  for (let o = 0; o < 5; o++) { y += Math.sin(t * Math.PI * 2 * f * 1.7 + seed * (o + 1.3)) * a; a *= 0.52; f *= 2.13; }
  const rim = Math.pow(Math.abs(t - 0.5) * 2, 3) * 0.6;
  return base - (y * 0.5 + 0.5 + rim) * amp;
};
const pathOf = (fn) => {
  let d = `M0 ${H} L0 ${fn(0).toFixed(1)}`;
  for (let x = 8; x <= W; x += 8) d += ` L${x} ${fn(x).toFixed(1)}`;
  return d + ` L${W} ${H} Z`;
};

// the castle on the horizon: curtain wall with merlons, round towers with spires, a great keep over the gate
const WALL_Y = 302, GROUND = 396;
function castle() {
  const out = [];
  const rect = (x, y, w, h, fill = '#0c1116') => out.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}"/>`);
  const lit = (x, y, w = 5, h = 11) => out.push(`<path d="M${x} ${y + h} V${y + 4} Q${x + w / 2} ${y - 3} ${x + w} ${y + 4} V${y + h} Z" fill="#ffb55a" opacity=".95"/>`);
  // curtain wall
  rect(40, WALL_Y, W - 80, GROUND - WALL_Y + 4);
  for (let x = 40; x < W - 60; x += 26) rect(x, WALL_Y - 12, 15, 12);
  for (let x = 90; x < W - 80; x += 70) out.push(`<rect x="${x}" y="${WALL_Y + 26}" width="3" height="14" fill="#1b2229"/>`);
  // towers: [x, width, height above the wall, spire height]
  [[58, 58, 56, 62], [214, 62, 76, 74], [392, 58, 62, 64], [1048, 58, 62, 64], [1226, 62, 76, 74], [1382, 58, 56, 62], [520, 52, 40, 48], [920, 52, 40, 48]].forEach(([cx, w, h, sp], i) => {
    const x = cx - w / 2, top = WALL_Y - h;
    rect(x - 5, top, w + 10, 9);
    for (let m = x - 5; m < x + w + 3; m += 14) rect(m, top - 8, 8, 8);
    rect(x, top + 9, w, h + 3);
    out.push(`<path d="M${x - 7} ${top - 8} L${cx} ${top - 8 - sp} L${x + w + 7} ${top - 8} Z" fill="#10161c"/>`);
    out.push(`<path d="M${cx} ${top - 8 - sp} V${top - 8 - sp - 16}" stroke="#1b2229" stroke-width="2"/>`);
    lit(cx - 3, top + 20); if (i % 2 === 0) lit(cx - 3, top + 44);
  });
  // gatehouse and the great keep behind it
  rect(640, 118, 160, 190); rect(632, 110, 176, 10);
  for (let m = 632; m < 808; m += 24) rect(m, 102, 13, 8);
  out.push('<path d="M620 118 L720 18 L820 118 Z" fill="#10161c"/><path d="M720 18 V-8" stroke="#1b2229" stroke-width="3"/>');
  rect(676, 196, 88, GROUND - 196 + 4, '#0a0e12');
  out.push('<path d="M676 396 V318 Q720 262 764 318 V396 Z" fill="#ffb55a" opacity=".16"/>');
  out.push('<path d="M684 396 V322 Q720 276 756 322 V396 Z" fill="#05080b"/>');
  lit(700, 150, 8, 22); lit(740, 150, 8, 22); lit(716, 205, 8, 22);
  for (let k = 0; k < 6; k++) out.push(`<rect x="${690 + k * 12}" y="322" width="2" height="74" fill="#2a3138"/>`);
  rect(560, 210, 80, 100); rect(800, 210, 80, 100);
  for (let m = 560; m < 640; m += 20) { rect(m, 202, 11, 8); rect(m + 240, 202, 11, 8); }
  [[590, 250], [610, 250], [830, 250], [850, 250]].forEach(([x, y]) => lit(x, y, 6, 14));
  return out.join('');
}
const ICON = {
  arrow: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h13M13 6.5 18.5 12 13 17.5"/></svg>',
  up: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19V6M6.5 11.5 12 6l5.5 5.5"/></svg>',
  ig: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3.5" y="3.5" width="17" height="17" rx="5"/><circle cx="12" cy="12" r="3.8"/><circle cx="17.1" cy="6.9" r=".6" fill="currentColor"/></svg>',
  li: '<svg viewBox="0 0 24 24" fill="currentColor"><path fill-rule="evenodd" d="M7 3.5h10A3.5 3.5 0 0 1 20.5 7v10a3.5 3.5 0 0 1-3.5 3.5H7A3.5 3.5 0 0 1 3.5 17V7A3.5 3.5 0 0 1 7 3.5zm.2 6.6v7h2.2v-7zm1.1-3.4a1.3 1.3 0 1 0 0 2.6 1.3 1.3 0 0 0 0-2.6zm2.6 3.4v7h2.2v-3.7c0-1 .4-1.6 1.2-1.6s1.1.6 1.1 1.6v3.7h2.2v-4.3c0-2-1-2.9-2.5-2.9-.9 0-1.6.4-2 1v-.8z"/></svg>',
};
const link = (slug) => { const p = PAGES.find((q) => q.slug === slug); return `<a href="${pageUrl(p)}">${p.name}</a>`; };

export function buildFooter(after) {
  const back = ridge(1.1, 262, 110), mid = ridge(2.7, 330, 60), front = ridge(4.2, 410, 36);
  // the twelve lights sit on the middle ridge, spread across the width
  const lights = PAGES.map((p, i) => {
    const x = W * (0.07 + (i / (PAGES.length - 1)) * 0.86);
    const y = WALL_Y - 24;
    return `<a class="ft-light${p.orange ? ' is-orange' : ''}" href="${pageUrl(p)}" style="left:${(x / W) * 100}%;top:${(y / H) * 100}%;--d:${(i * 0.37) % 2.4}s" data-sfx="hover"><i></i><span><b>${p.n}</b>${p.name}</span></a>`;
  }).join('');
  const embers = Array.from({ length: 18 }, (_, i) => `<i style="left:${(i * 53.7) % 100}%;--t:${6 + (i * 1.7) % 6}s;--d:${-(i * 0.9) % 8}s;--s:${2 + (i % 3)}px"${i % 4 === 0 ? ' class="is-orange"' : ''}></i>`).join('');

  const html = `<footer class="ft" id="footer">
    <div class="ft__top">
      <div class="ft__crest" aria-hidden="true"><i></i><b></b><i></i></div>
      <h2 class="ft__title">Every founder deserves<br/>to be <em>known.</em></h2>
      <div class="ft__ctas">
        <a href="#apply" class="btn btn--lime" data-sfx="hover">Start a project</a>
        <a href="#roadmap" class="btn btn--ghost" data-sfx="hover">Get the free roadmap</a>
      </div>
    </div>

    <div class="ft__grid">
      <form class="ft__news" id="ftNews" novalidate>
        <label class="mono" for="ftEmail">brand &amp; growth notes · once a month</label>
        <div class="ft__pill">
          <input id="ftEmail" type="email" placeholder="you@company.com" autocomplete="email" />
          <button type="submit" aria-label="Subscribe" data-sfx="hover">${ICON.arrow}</button>
        </div>
        <p class="ft__msg mono" id="ftMsg" aria-live="polite"></p>
      </form>
      <nav class="ft__col" aria-label="Studio"><p class="mono">Studio</p>${link('branding')}${link('philosophy')}${link('vision')}${link('built-in-public')}</nav>
      <nav class="ft__col" aria-label="Services"><p class="mono">Services</p>${link('play')}${link('formats')}${link('cases')}${link('stories')}</nav>
      <div class="ft__col">
        <p class="mono">Connect</p>
        <a href="#apply" class="ft__live"><i></i>taking new projects</a>
        <span class="ft__social">
          <a href="#" aria-label="Instagram" data-sfx="hover">${ICON.ig}</a>
          <a href="#" aria-label="LinkedIn" data-sfx="hover">${ICON.li}</a>
        </span>
      </div>
    </div>

    <div class="ft__horizon" aria-label="The world: every light is a section">
      <div class="ft__glow" aria-hidden="true"></div><div class="ft__fog" aria-hidden="true"></div>
      <div class="ft__sign" aria-hidden="true">${logoSVG({ className: 'ft__logo' })}</div>
      <svg class="ft__ridges" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true">
        <defs>
          <linearGradient id="ftBack" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#34414f"/><stop offset=".6" stop-color="#151c24"/></linearGradient>
          <linearGradient id="ftMid" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1e2730"/><stop offset=".6" stop-color="#0e1319"/></linearGradient>
        </defs>
        <path d="${pathOf(back)}" fill="url(#ftBack)"/>
        <path d="${pathOf(mid)}" fill="url(#ftMid)"/>
        <g>${castle()}</g>
        <path d="${pathOf(front)}" fill="#0a0e12"/>
        <path d="${pathOf(front)}" fill="none" stroke="rgba(205,220,235,.28)" stroke-width="1.4"/>
      </svg>
      <div class="ft__embers" aria-hidden="true">${embers}</div>
      <div class="ft__lights">${lights}</div>
    </div>

    <div class="ft__bar mono">
      <span>© <span class="ft-yr"></span> Zarivaa AI Studio</span>
      <span>India · <b id="ftClock">IST --:--</b></span>
      <span class="ft__tag">we build founder personal brands</span>
      <button type="button" class="ft__up" id="ftUp" data-sfx="hover">Back to the world ${ICON.up}</button>
    </div>
  </footer>`;
  after.insertAdjacentHTML('afterend', html);
  const ft = document.getElementById('footer');
  const $ = (s) => ft.querySelector(s);

  new IntersectionObserver(([e]) => document.body.classList.toggle('ft-bar-on', e.isIntersecting)).observe($('.ft__bar'));
  $('.ft-yr').textContent = new Date().getFullYear();
  const fmt = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: 'Asia/Kolkata' });
  const tick = () => { $('#ftClock').textContent = `IST ${fmt.format(new Date())}`; };
  tick(); setInterval(tick, 15000);

  $('#ftUp').addEventListener('click', () => lenis.scrollTo(0, reduced ? { immediate: true } : { duration: 2.4 }));

  // newsletter (not wired to a mailing list yet)
  $('#ftNews').addEventListener('submit', (e) => {
    e.preventDefault();
    const input = $('#ftEmail'), msg = $('#ftMsg');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.value.trim())) { msg.textContent = 'check that email'; msg.classList.add('is-err'); return; }
    msg.textContent = "✓ you're on the list"; msg.classList.remove('is-err');
    input.disabled = true; $('.ft__pill button').disabled = true;
  });

  if (reduced) { ft.classList.add('is-risen'); return ft; }
  // the sign rises from behind the ridges as the horizon scrolls into view, the lights come on one by one
  gsap.fromTo($('.ft__sign'), { yPercent: 70, opacity: 0.2 }, {
    yPercent: 0, opacity: 1, ease: 'none',
    scrollTrigger: { trigger: $('.ft__horizon'), start: 'top 95%', end: 'bottom bottom', scrub: 0.8 },
  });
  gsap.fromTo($('.ft__glow'), { opacity: 0, scale: 0.6 }, {
    opacity: 1, scale: 1, ease: 'none',
    scrollTrigger: { trigger: $('.ft__horizon'), start: 'top 90%', end: 'bottom bottom', scrub: 0.8 },
  });
  gsap.from(ft.querySelectorAll('.ft-light'), {
    scale: 0, opacity: 0, duration: 0.8, ease: 'back.out(2)', stagger: 0.06,
    scrollTrigger: { trigger: $('.ft__horizon'), start: 'top 70%', once: true },
  });
  gsap.from(ft.querySelectorAll('.ft__title, .ft__ctas, .ft__grid > *'), {
    y: 40, opacity: 0, filter: 'blur(8px)', duration: 1.2, ease: 'expo.out', stagger: 0.08, clearProps: 'filter',
    scrollTrigger: { trigger: ft, start: 'top 80%', once: true },
  });
  return ft;
}

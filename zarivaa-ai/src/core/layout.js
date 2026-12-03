// Shared chrome for every page: nav, footer, the "back to the world" button
// and the dark wipe used when travelling between places.
import { logoSVG } from '../brand/logo.js';
import { PAGES, pageUrl, pageBySlug } from '../sections.js';

const slug = document.body.dataset.page || 'home';
export const isHome = slug === 'home';
export const current = pageBySlug(slug) || null;

const url = (s) => pageUrl(pageBySlug(s));

function navHTML() {
  const pill = isHome
    ? `<a href="${url('roadmap')}" class="nav__pill" data-sfx="hover"><em>Free</em> Your founder brand roadmap <span aria-hidden="true">→</span></a>`
    : `<a href="/" class="nav__pill nav__pill--world" data-sfx="hover"><i aria-hidden="true"></i>Back to the world <span>· ${current.n} ${current.name}</span></a>`;
  return `<header class="nav" id="nav">
    <a href="/" class="nav__logo" data-sfx="hover" aria-label="Zarivaa AI, back to the world"></a>
    ${pill}
    <div class="nav__right">
      <button class="sound-toggle" id="soundToggle" aria-label="Toggle sound" aria-pressed="false" data-sfx="hover"><i></i><i></i><i></i><i></i><i></i></button>
      <a href="${url('contact')}" class="btn btn--lime btn--sm" data-sfx="hover">Start a project</a>
    </div>
  </header>`;
}

function footerHTML() {
  const places = PAGES.map((p) => `<a href="${pageUrl(p)}"${p.slug === slug ? ' aria-current="page"' : ''}><b>${p.n}</b>${p.name}</a>`).join('');
  return `<footer class="footer dark">
    <div class="footer__scene" id="footer3d" aria-hidden="true"></div>
    <div class="wrap footer__grid">
      <div class="footer__news">
        <p class="mono">brand &amp; growth notes, once a month</p>
        <form class="news" id="newsForm"><input type="email" placeholder="you@company.com" aria-label="Email for newsletter" required /><button data-sfx="hover" aria-label="Subscribe">→</button></form>
      </div>
      <nav class="footer__col"><p class="mono">studio</p><a href="${url('branding')}">Founder branding</a><a href="${url('philosophy')}">Our philosophy</a><a href="${url('vision')}">Our vision</a><a href="${url('play')}" class="big">play.</a></nav>
      <nav class="footer__col"><p class="mono">services</p><a href="${url('play')}">Where we play</a><a href="${url('cases')}">Case studies</a><a href="${url('stories')}">Founder stories</a><a href="${url('contact')}" class="big">talk.</a></nav>
      <div class="footer__col"><p class="mono">Zarivaa AI Studio</p><a href="${url('contact')}">start a project</a><a href="${url('roadmap')}">free roadmap</a><a href="/">the world</a></div>
    </div>
    <nav class="wrap footer__places" aria-label="All places"><p class="mono">every place in the world</p><div>${places}</div></nav>
    <div class="footer__word"><a href="/" class="footer__logo" aria-label="Back to the world">${logoSVG({ mono: 'currentColor' })}</a></div>
    <div class="wrap footer__bar mono">
      <span>© 2026 Zarivaa AI Studio</span>
      <span>Zarivaa / 2026 · IST <b id="clock">--:--</b> · <a href="${url('contact')}" class="live"><i></i>taking new projects</a></span>
      <span>we build founder personal brands · <a href="${url('roadmap')}">free roadmap →</a></span>
    </div>
  </footer>`;
}

/* ---------- inject ---------- */
document.body.insertAdjacentHTML('afterbegin', navHTML());
document.querySelector('.nav__logo').innerHTML = logoSVG();
document.querySelector('main').insertAdjacentHTML('afterend', footerHTML());
document.body.insertAdjacentHTML('beforeend', `
  <a class="map-btn mono${isHome ? '' : ' is-on'}" id="mapBtn" href="/" data-sfx="hover" aria-label="Back to the world map"><i></i>World map</a>
  <div class="wipe" id="wipe" aria-hidden="true"><p class="wipe__label mono"><b></b><span></span></p></div>`);

/* ---------- travelling between places ---------- */
const wipe = document.getElementById('wipe');
const labelFor = (href) => {
  const path = new URL(href, location.href).pathname;
  if (path === '/' || path === '/index.html') return ['↺', 'The world'];
  const p = PAGES.find((q) => pageUrl(q) === path || `/${q.slug}` === path);
  return p ? [p.n, p.name] : ['', ''];
};

let leaving = false;
/** Fade to night, then load the next place. */
export function go(href, { delay = 0 } = {}) {
  if (leaving) return;
  leaving = true;
  const [n, name] = labelFor(href);
  wipe.querySelector('b').textContent = n;
  wipe.querySelector('span').textContent = name;
  setTimeout(() => wipe.classList.add('is-on'), delay);
  try { sessionStorage.setItem('zrv-wipe', '1'); } catch { /* ignore */ }
  setTimeout(() => { location.href = href; }, delay + 520);
}

/** Should this click travel to another place with the wipe? */
export function isPlaceLink(a, e) {
  if (!a || a.target === '_blank' || a.hasAttribute('download')) return false;
  if (e && (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0)) return false;
  const u = new URL(a.href, location.href);
  if (u.origin !== location.origin) return false;
  return u.pathname !== location.pathname;
}

document.addEventListener('click', (e) => {
  if (e.defaultPrevented) return;
  const a = e.target.closest('a[href]');
  if (!isPlaceLink(a, e)) return;
  e.preventDefault();
  go(a.href);
});

// arriving: fade the page in from night
const arrive = () => {
  leaving = false;
  wipe.classList.remove('is-on');
  requestAnimationFrame(() => document.documentElement.classList.remove('is-arriving'));
};
try { sessionStorage.removeItem('zrv-wipe'); } catch { /* ignore */ }
arrive();
addEventListener('pageshow', (e) => { if (e.persisted) arrive(); });

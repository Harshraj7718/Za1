// Shared chrome: the nav, the "back to the world map" button
// and the dark wipe used when travelling between places.
import { logoSVG } from '../brand/logo.js';
import { PAGES, pageUrl, pageBySlug } from '../sections.js';

const slug = document.body.dataset.page || 'home';
export const isHome = slug === 'home';
export const current = pageBySlug(slug) || null;

function navHTML() {
  const pill = `<a href="#roadmap" class="nav__pill" data-sfx="hover"><em>Free</em> Your founder brand roadmap <span aria-hidden="true">→</span></a>`;
  return `<header class="nav" id="nav">
    <a href="/" class="nav__logo" data-sfx="hover" aria-label="Zarivaa AI, back to the world"></a>
    ${pill}
    <div class="nav__right">
      <button class="sound-toggle" id="soundToggle" aria-label="Toggle sound" aria-pressed="false" data-sfx="hover"><i></i><i></i><i></i><i></i><i></i></button>
      <a href="#apply" class="btn btn--lime btn--sm" data-sfx="hover">Start a project</a>
      <button class="index-btn" id="indexOpen" aria-expanded="false" aria-controls="indexPanel" aria-label="Open the index of all 12 places" data-sfx="hover">
        <span class="index-btn__ico" aria-hidden="true"><i></i><i></i><i></i></span>
      </button>
    </div>
  </header>`;
}


/* ---------- inject ---------- */
document.body.insertAdjacentHTML('afterbegin', navHTML());
document.querySelector('.nav__logo').innerHTML = logoSVG();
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

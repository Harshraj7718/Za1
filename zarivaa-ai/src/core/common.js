// Behaviour shared by every page: smooth scroll, text reveals, counters,
// nav, cursor, sound wiring, lazy 3D scenes and the footer clock.
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';
import { sound } from '../audio/Sound.js';

gsap.registerPlugin(ScrollTrigger);
export { gsap, ScrollTrigger, sound };

export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
export const finePointer = matchMedia('(hover: hover) and (pointer: fine)').matches;
if (reduced) document.documentElement.classList.add('reduced');

export const storage = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch { /* private mode */ } },
};
export const session = {
  get(k) { try { return sessionStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { sessionStorage.setItem(k, v); } catch { /* private mode */ } },
};

/* ---------------- smooth scroll ---------------- */
export const lenis = new Lenis({ lerp: 0.09, smoothWheel: !reduced });
window.__lenis = lenis; // handy for debugging in the console
lenis.on('scroll', ScrollTrigger.update);
gsap.ticker.add((time) => lenis.raf(time * 1000));
gsap.ticker.lagSmoothing(0);

// same-page anchors scroll smoothly
document.addEventListener('click', (e) => {
  const a = e.target.closest('a[href^="#"]');
  if (!a) return;
  const id = a.getAttribute('href');
  const target = id === '#top' || id === '#' ? 0 : $(id);
  if (target === null) return;
  e.preventDefault();
  lenis.scrollTo(target, { duration: 1.6 });
});

/* ---------------- text splitting + reveals ---------------- */
function splitWords(el) {
  const walk = (node) => {
    [...node.childNodes].forEach((n) => {
      if (n.nodeType === 3) {
        const frag = document.createDocumentFragment();
        n.textContent.split(/(\s+)/).forEach((part) => {
          if (!part) return;
          if (/^\s+$/.test(part)) { frag.appendChild(document.createTextNode(' ')); return; }
          const outer = document.createElement('span');
          outer.className = 'split-word';
          const inner = document.createElement('span');
          inner.textContent = part;
          outer.appendChild(inner);
          frag.appendChild(outer);
        });
        n.replaceWith(frag);
      } else if (n.nodeType === 1 && n.tagName !== 'BR') walk(n);
    });
  };
  walk(el);
  return $$('.split-word > span', el);
}

/** Words inside .hero are held back and returned, so the page can reveal them itself. */
export const heroWords = [];
$$('[data-split], [data-split-lines]').forEach((el) => {
  const words = splitWords(el);
  if (reduced) return;
  if (el.closest('.hero')) { gsap.set(words, { yPercent: 115, rotate: 4 }); heroWords.push(...words); return; }
  // outside the hero, words condense out of the smoke: blurred, faint and drifting up, then sharp
  el.classList.add('is-smoke');
  gsap.set(words, { yPercent: 45, opacity: 0, filter: 'blur(14px)' });
  ScrollTrigger.create({
    trigger: el, start: 'top 90%', once: true,
    onEnter: () => gsap.to(words, {
      yPercent: 0, opacity: 1, filter: 'blur(0px)', duration: 1.6, ease: 'power3.out',
      stagger: el.hasAttribute('data-split-lines') ? 0.014 : 0.06, clearProps: 'filter',
    }),
  });
});

if (!reduced) {
  ScrollTrigger.batch('[data-reveal]', {
    start: 'top 92%', once: true,
    onEnter: (els) => gsap.fromTo(els, { filter: 'blur(10px)' }, { opacity: 1, y: 0, filter: 'blur(0px)', duration: 1.4, ease: 'power3.out', stagger: 0.09, overwrite: true, clearProps: 'filter' }),
  });
} else {
  gsap.set('[data-reveal]', { opacity: 1, y: 0 });
}

// words light up as you scroll
$$('[data-scrub-words]').forEach((el) => {
  const words = el.textContent.trim().split(/\s+/);
  el.innerHTML = words.map((w) => `<span class="w">${w}</span>`).join(' ');
  const spans = $$('.w', el);
  ScrollTrigger.create({
    trigger: el, start: 'top 85%', end: 'bottom 45%', scrub: true,
    onUpdate: (st) => spans.forEach((s, i) => { s.style.opacity = st.progress * spans.length > i ? 1 : 0.12; }),
  });
});

// counters
$$('[data-count]').forEach((el) => {
  const to = +el.dataset.count;
  ScrollTrigger.create({
    trigger: el, start: 'top 92%', once: true,
    onEnter: () => gsap.to({ v: 0 }, { v: to, duration: 1.6, ease: 'power3.out', onUpdate() { el.textContent = Math.round(this.targets()[0].v); } }),
  });
});

// one-shot class toggles for hand-drawn strokes
$$('.scribble, .letter, .story').forEach((el) => ScrollTrigger.create({ trigger: el, start: 'top 85%', once: true, onEnter: () => el.classList.add('is-in') }));

// typewriter
$$('[data-type]').forEach((el) => {
  const text = el.dataset.type;
  let i = 0, dir = 1;
  setInterval(() => {
    i += dir;
    if (i > text.length + 18) dir = -1;
    if (i <= 0) dir = 1;
    el.textContent = text.slice(0, Math.max(0, Math.min(i, text.length)));
  }, 70);
});

/* ---------------- nav ---------------- */
const nav = $('#nav');
let lastY = 0;
const paperSections = $$('.paper');
const navState = (scroll) => {
  nav.classList.toggle('is-hidden', scroll > lastY && scroll > 300);
  lastY = scroll;
  const onPaper = paperSections.some((s) => { const r = s.getBoundingClientRect(); return r.top <= 40 && r.bottom >= 40; });
  nav.classList.toggle('on-paper', onPaper);
};
lenis.on('scroll', ({ scroll }) => navState(scroll));
navState(0);

/* ---------------- cursor ---------------- */
if (finePointer && !reduced) {
  const cur = $('#cursor');
  const pos = { x: innerWidth / 2, y: innerHeight / 2 }, tgt = { ...pos };
  addEventListener('pointermove', (e) => { tgt.x = e.clientX; tgt.y = e.clientY; }, { passive: true });
  gsap.ticker.add(() => {
    pos.x += (tgt.x - pos.x) * 0.25; pos.y += (tgt.y - pos.y) * 0.25;
    cur.style.transform = `translate(${pos.x}px, ${pos.y}px)`;
  });
  document.addEventListener('pointerover', (e) => cur.classList.toggle('is-hover', !!e.target.closest('a, button, [data-sfx], label')));
}

/* ---------------- sound wiring ---------------- */
const toggle = $('#soundToggle');
export const setSoundUI = (on) => toggle.setAttribute('aria-pressed', String(on));
setSoundUI(storage.get('zrv-sound') === '1');
toggle.addEventListener('click', () => {
  const on = !(sound.enabled);
  if (on) sound.start();
  sound.setEnabled(on);
  storage.set('zrv-sound', on ? '1' : '0');
  setSoundUI(on);
  if (on) sound.click();
});
let lastHoverEl = null;
document.addEventListener('pointerover', (e) => {
  const el = e.target.closest('a, button, [data-sfx]');
  if (el && el !== lastHoverEl) sound.hover();
  lastHoverEl = el;
});
document.addEventListener('click', (e) => { if (e.target.closest('a, button')) sound.click(); });

/**
 * Browsers only allow audio after a gesture, so on arrival at a new page the
 * music resumes on the first click/tap/key if the visitor had sound on.
 */
export function resumeSoundOnGesture() {
  if (storage.get('zrv-sound') !== '1') return;
  const go = () => {
    if (!sound.enabled) { sound.start(); sound.setEnabled(true); setSoundUI(true); }
    removeEventListener('pointerdown', go, true);
    removeEventListener('keydown', go, true);
  };
  addEventListener('pointerdown', go, true);
  addEventListener('keydown', go, true);
}

/* ---------------- lazy 3D scenes ---------------- */
export const scenes = {};
window.__scenes = scenes; // debugging aid
export const watch = (el, key) => new IntersectionObserver(([en]) => scenes[key] && scenes[key].setVisible(en.isIntersecting), { rootMargin: '100px' }).observe(el);
gsap.ticker.add((time) => {
  if (document.hidden) return;
  Object.values(scenes).forEach((s) => s && s.visible && s.update(time));
});

export const webglOK = (() => { try { return !!document.createElement('canvas').getContext('webgl2'); } catch { return false; } })();

export async function buildFooter() {
  if (!webglOK) return;
  const { FooterMark } = await import('../world/FooterMark.js');
  scenes.footer = new FooterMark($('#footer3d'));
  watch($('.footer'), 'footer');
}

/* ---------------- newsletter + clock ---------------- */
$('#newsForm').addEventListener('submit', (e) => {
  e.preventDefault();
  // TODO: connect to your newsletter provider.
  const btn = $('button', e.currentTarget);
  btn.textContent = '✓';
  e.currentTarget.reset();
});
const clock = $('#clock');
const tick = () => { clock.textContent = new Date().toLocaleTimeString('en-GB', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit' }); };
tick(); setInterval(tick, 20000);

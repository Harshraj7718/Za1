// Home: the entry gate, the 3D world (every page is a place in it) and the reel.
import './styles.css';
import { go } from './core/layout.js';
import {
  $, gsap, ScrollTrigger, lenis, sound, storage, session, heroWords, reduced,
  scenes, watch, webglOK, buildFooter, setSoundUI, resumeSoundOnGesture,
} from './core/common.js';
import { LIGATURE_PATH, LIGATURE_STUB, LIGATURE_WIDTH, LOGO_PATHS, COLORS, DOT } from './brand/logo.js';
import { PAGES, pageUrl } from './sections.js';
import { createReel } from './ui/reel.js';
import { initSections } from './features/sections.js';
import { initSmokeVeil } from './fx/smokeVeil.js';

/* ---------------- travelling into a place ---------------- */
const enterPlace = (i) => {
  const p = PAGES[i];
  if (!p) return;
  sound.activate(); sound.whoosh();
  if (scenes.world && !reduced) scenes.world.dive(i, () => go(pageUrl(p)));
  else go(pageUrl(p));
};
const toReel = () => { sound.activate(); lenis.scrollTo('#reel', { duration: 2 }); };

/* ---------------- the index drawer (works without WebGL too) ---------------- */
const indexBtn = $('#indexOpen'), indexPanel = $('#indexPanel');
function openIndex() {
  indexPanel.classList.add('is-open');
  indexPanel.setAttribute('aria-hidden', 'false');
  indexBtn.setAttribute('aria-expanded', 'true');
  indexPanel.querySelectorAll('a').forEach((a) => a.removeAttribute('tabindex'));
  sound.whoosh();
  setTimeout(() => $('#indexClose').focus({ preventScroll: true }), 350);
}
function closeIndex(refocus = true) {
  if (!indexPanel.classList.contains('is-open')) return;
  indexPanel.classList.remove('is-open');
  indexPanel.setAttribute('aria-hidden', 'true');
  indexBtn.setAttribute('aria-expanded', 'false');
  indexPanel.querySelectorAll('a').forEach((a) => a.setAttribute('tabindex', '-1'));
  if (scenes.world) scenes.world.focus(-1);
  if (refocus) indexBtn.focus({ preventScroll: true });
}
indexBtn.addEventListener('click', () => (indexPanel.classList.contains('is-open') ? closeIndex() : openIndex()));
$('#indexClose').addEventListener('click', () => closeIndex());
addEventListener('keydown', (e) => { if (e.key === 'Escape') closeIndex(); });

const mapList = $('#worldMap');
const mapItems = PAGES.map((p, i) => {
  const li = document.createElement('li');
  li.innerHTML = `<a href="${pageUrl(p)}" data-sfx="hover" class="${p.orange ? 'is-orange' : ''}" tabindex="-1"><b>${p.n}</b><span><strong>${p.name}</strong><small>${p.sub}</small></span><i aria-hidden="true">→</i></a>`;
  const a = li.firstChild;
  a.addEventListener('click', (e) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey) return;
    e.preventDefault();
    closeIndex(false);
    enterPlace(i);
  });
  a.addEventListener('pointerenter', () => { scenes.world && scenes.world.focus(i); sound.portal(i); });
  a.addEventListener('focus', () => scenes.world && scenes.world.focus(i));
  a.addEventListener('pointerleave', () => scenes.world && scenes.world.focus(-1));
  a.addEventListener('blur', () => scenes.world && scenes.world.focus(-1));
  mapList.appendChild(li);
  return a;
});

/* ---------------- the world ---------------- */
async function buildWorld() {
  const { World } = await import('./world/World.js');
  const layer = $('#worldLabels');
  const labels = PAGES.map((p) => {
    const d = document.createElement('div');
    d.className = 'portal-label' + (p.orange ? ' is-orange' : '');
    d.innerHTML = `<div class="portal-label__card"><p class="portal-label__top"><b>${p.n}</b><em class="portal-label__dist"></em></p><span class="portal-label__name">${p.name}</span><small>${p.sub}</small><span class="portal-label__go">Click to enter <i>→</i></span></div>`;
    layer.appendChild(d);
    return d;
  });
  const reelLabel = document.createElement('div');
  reelLabel.className = 'portal-label is-orange is-landmark';
  reelLabel.innerHTML = '<div class="portal-label__card"><p class="portal-label__top"><b>▶</b><em class="portal-label__dist"></em></p><span class="portal-label__name">This is Zarivaa</span><small>The monolith</small><span class="portal-label__go">Watch the reel <i>→</i></span></div>';
  layer.appendChild(reelLabel);

  scenes.world = new World($('#world'), {
    labels,
    landmarkLabel: reelLabel,
    onPortalHover: (i) => {
      mapItems.forEach((a, k) => a.classList.toggle('is-active', k === i));
      if (i >= 0) sound.portal(i);
    },
    onPortalClick: enterPlace,
    onLandmarkClick: toReel,
  });
  scenes.world.onDragStart = () => $('#dragHint').classList.add('is-gone');
  watch($('#hero'), 'world');
  // scrolling through the pinned hero flies the camera in a little
  ScrollTrigger.create({
    trigger: '#hero', start: 'top top', end: 'bottom bottom', scrub: true,
    onUpdate: (st) => scenes.world.setZoom(st.progress),
  });
  scenes.world.update(); // compile shaders before the reveal
}

/* ---------------- gate ---------------- */
document.body.classList.add('is-locked');
lenis.stop();
const skipGate = session.get('zrv-entered') === '1';
const gateProgress = $('#gateProgress');
const prog = { v: 0 };
let progTween = null;
if (!skipGate) {
  // the ligature draws itself along its centreline, clipped to the exact logo outline,
  // so what appears is the real glyph; then the dot lands on it
  $('#gateMark').innerHTML = `<svg viewBox="172 -8 236 240" aria-hidden="true">
    <defs><clipPath id="gateClip"><path d="${LOGO_PATHS.lime}" clip-rule="evenodd"/></clipPath></defs>
    <circle class="draw" pathLength="1" cx="290" cy="112" r="114" stroke="rgba(241,241,233,.25)"/>
    <circle class="draw" pathLength="1" cx="290" cy="112" r="94" stroke="rgba(241,241,233,.12)"/>
    <g clip-path="url(#gateClip)" style="stroke-width:${LIGATURE_WIDTH + 8};stroke-linecap:round;stroke-linejoin:round">
      <path class="draw gate-stroke" pathLength="1" d="${LIGATURE_STUB}" stroke="${COLORS.lime}" style="stroke-width:inherit;stroke-linecap:butt"/>
      <path class="draw gate-stroke" pathLength="1" d="${LIGATURE_PATH}" stroke="${COLORS.lime}" style="stroke-width:inherit"/>
    </g>
    <path id="gateFill" d="${LOGO_PATHS.lime}" fill="${COLORS.lime}" fill-rule="evenodd" opacity="0"/>
    <circle id="gateDot" cx="${DOT.x}" cy="${DOT.y}" r="0" fill="${COLORS.orange}"/>
  </svg>`;
  gsap.to('#gateMark .draw', { strokeDashoffset: 0, duration: 2.2, ease: 'power2.inOut', stagger: 0.25 });
  gsap.to('#gateFill', { opacity: 1, duration: 0.3, delay: 2.6 }); // seal any hairline gaps with the exact shape
  gsap.to('#gateDot', { attr: { r: DOT.r }, duration: 0.8, ease: 'back.out(3)', delay: 1.8 });
  progTween = gsap.to(prog, { v: 82, duration: 2.4, ease: 'power1.out', onUpdate: () => { gateProgress.textContent = Math.round(prog.v); } });
} else {
  $('#gate').classList.add('is-quick');
}

let worldOK = webglOK;
const ready = Promise.all([
  document.fonts ? document.fonts.ready : Promise.resolve(),
  worldOK ? buildWorld().catch((e) => { console.error(e); worldOK = false; }) : null,
]);

ready.then(() => {
  if (skipGate) { enter(false, true); return; }
  progTween.kill();
  gsap.to(prog, { v: 100, duration: 0.5, onUpdate: () => { gateProgress.textContent = Math.round(prog.v); } });
  $('#enterSound').disabled = false;
  $('#enterSilent').disabled = false;
  if (storage.get('zrv-sound') === '0') $('#enterSilent').focus(); else $('#enterSound').focus();
});

function enter(withSound, quick = false) {
  if (withSound) { sound.start(); sound.setEnabled(true); sound.enter(); }
  if (!quick) { setSoundUI(withSound); storage.set('zrv-sound', withSound ? '1' : '0'); }
  else resumeSoundOnGesture();
  session.set('zrv-entered', '1');
  $('#gate').classList.add('is-done');
  document.body.classList.remove('is-locked');
  lenis.start();
  if (scenes.world) scenes.world.start(quick);
  const d = quick ? 0.3 : 0.9;
  if (heroWords.length) gsap.to(heroWords, { yPercent: 0, rotate: 0, duration: 1.4, ease: 'expo.out', stagger: 0.06, delay: d });
  gsap.fromTo('.nav', { y: -40, opacity: 0 }, { y: 0, opacity: 1, duration: 1.2, ease: 'expo.out', delay: d + 0.3, clearProps: 'transform' });
  buildFooter();
  if (!sectionsReady) { sectionsReady = true; initSections(); initSmokeVeil(); }
  ScrollTrigger.refresh();
}
let sectionsReady = false;
$('#enterSound').addEventListener('click', () => enter(true));
$('#enterSilent').addEventListener('click', () => enter(false));

// floating "back to the map" button once you scroll past the world
const mapBtn = $('#mapBtn');
mapBtn.addEventListener('click', (e) => { e.preventDefault(); lenis.scrollTo(0, { duration: 2 }); });
lenis.on('scroll', ({ scroll }) => mapBtn.classList.toggle('is-on', scroll > $('#hero').offsetHeight - innerHeight * 0.1));

// the headline steps aside as you fly in
if (!reduced) {
  gsap.to('.hero__content, #dragHint', {
    opacity: 0, y: -30, ease: 'none',
    scrollTrigger: { trigger: '#hero', start: '35% top', end: '75% top', scrub: true },
  });
}

// coming back with the browser's back button restores the world
addEventListener('pageshow', (e) => { if (e.persisted && scenes.world) scenes.world.resetDive(); });

/* ---------------- reel ---------------- */
const reel = createReel($('#reelCanvas'));
const frame = $('#reelFrame');
new IntersectionObserver(([e]) => (e.isIntersecting ? reel.play() : reel.pause())).observe(frame);
if (!reduced) {
  frame.style.aspectRatio = 'auto';
  const startW = () => (innerWidth < 760 ? innerWidth * 0.78 : innerWidth * 0.34);
  gsap.fromTo(frame,
    { width: startW, height: () => startW() * 9 / 16, borderRadius: 18 },
    { width: () => innerWidth, height: () => innerHeight, borderRadius: 0, ease: 'none',
      scrollTrigger: { trigger: '#reel', start: 'top top', end: 'bottom bottom', scrub: true, invalidateOnRefresh: true } });
  gsap.to('.reel__label, .reel__scroll', { opacity: 0, scrollTrigger: { trigger: '#reel', start: 'top top', end: '30% top', scrub: true } });
}
const modal = $('#reelModal');
let modalReel = null;
const openModal = () => {
  modal.hidden = false;
  modalReel = modalReel || createReel($('#reelModalCanvas'), { full: true });
  modalReel.restart(); modalReel.play();
  sound.muffle(true); sound.whoosh();
  lenis.stop();
  $('#reelClose').focus();
};
const closeModal = () => {
  modal.hidden = true;
  modalReel && modalReel.pause();
  sound.muffle(false);
  lenis.start();
  $('#reelPlay').focus();
};
$('#reelPlay').addEventListener('click', openModal);
$('#reelClose').addEventListener('click', closeModal);
addEventListener('keydown', (e) => { if (e.key === 'Escape' && !modal.hidden) closeModal(); });

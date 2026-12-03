// Case studies: a CSS 3D ring of cards you can drag or swipe.
import { $$, gsap, reduced, sound } from '../core/common.js';

export function initRing(stage, ring) {
  const cards = $$('.ring__card', ring);
  const step = 360 / cards.length;
  let R = 0, rot = 0, vel = 0, drag = false, lastX = 0;
  const layout = () => {
    R = innerWidth < 760 ? 300 : 430;
    cards.forEach((c, i) => { c.style.transform = `rotateY(${i * step}deg) translateZ(${R}px)`; });
  };
  layout(); addEventListener('resize', layout);
  stage.addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch') return; drag = true; lastX = e.clientX; stage.classList.add('is-dragging'); stage.setPointerCapture(e.pointerId); });
  stage.addEventListener('pointermove', (e) => { if (!drag) return; vel = (e.clientX - lastX) * 0.25; lastX = e.clientX; });
  const end = () => { drag = false; stage.classList.remove('is-dragging'); };
  stage.addEventListener('pointerup', end); stage.addEventListener('pointercancel', end);
  let tx = null;
  stage.addEventListener('touchstart', (e) => { tx = e.touches[0].clientX; }, { passive: true });
  stage.addEventListener('touchmove', (e) => { if (tx === null) return; vel = (e.touches[0].clientX - tx) * 0.3; tx = e.touches[0].clientX; }, { passive: true });
  stage.addEventListener('touchend', () => { tx = null; });
  let lastSnap = 0;
  gsap.ticker.add(() => {
    if (!drag) vel = vel * 0.94 + (reduced ? 0 : -0.06) * 0.06;
    rot += vel;
    ring.style.transform = `translateZ(${-R}px) rotateX(-6deg) rotateY(${rot}deg)`;
    const snap = Math.round(rot / step);
    if (snap !== lastSnap && Math.abs(vel) > 0.4) { lastSnap = snap; sound.hover(); }
    cards.forEach((c, i) => {
      const a = ((i * step + rot) % 360 + 540) % 360 - 180;
      c.style.opacity = String(Math.max(0.25, 1 - Math.abs(a) / 160));
    });
  });
}

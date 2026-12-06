// The hero title glitters: small cross-shaped flares twinkle on the letters and a few thin
// vertical streaks of light cross the title, like the glint on engraved metal.
import { reduced } from '../core/common.js';

export function initShine() {
  const head = document.querySelector('.hero__head');
  if (!head) return;
  let seed = 7;
  const R = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  // flares: a few on every word of the title, kept inside the letters' height
  const spots = [['.t-small', 2, [0.08, 0.95], [0.1, 0.8]], ['.t-big', 7, [0.02, 0.98], [0.05, 0.95]], ['.t-mid', 5, [0.02, 0.98], [0.1, 0.9]]];
  spots.forEach(([sel, n, [x0, x1], [y0, y1]]) => {
    const host = head.querySelector(sel);
    if (!host) return;
    for (let i = 0; i < n; i++) {
      const s = document.createElement('span');
      s.className = 'shine';
      s.style.left = `${(x0 + R() * (x1 - x0)) * 100}%`;
      s.style.top = `${(y0 + R() * (y1 - y0)) * 100}%`;
      s.style.setProperty('--len', `${(sel === '.t-big' ? 30 + R() * 30 : 16 + R() * 14).toFixed(0)}px`);
      s.style.setProperty('--tw', `${(2.6 + R() * 3).toFixed(2)}s`);
      s.style.setProperty('--dl', `${(-R() * 5).toFixed(2)}s`);
      s.innerHTML = '<i></i>';
      host.appendChild(s);
    }
  });
  if (reduced) return;
  for (let i = 0; i < 3; i++) {
    const l = document.createElement('span');
    l.className = 'streak';
    l.style.left = `${8 + i * 19 + R() * 6}%`;
    l.style.setProperty('--dl', `${(-R() * 4).toFixed(2)}s`);
    head.appendChild(l);
  }
}

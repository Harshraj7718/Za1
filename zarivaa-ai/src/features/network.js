// Founder branding: "your network today" lights up as you scroll.
import { $, ScrollTrigger } from '../core/common.js';

export function initNetwork(svg) {
  const gl = $('.network__lines', svg), gn = $('.network__nodes', svg);
  const ns = 'http://www.w3.org/2000/svg';
  const cx = 200, cy = 160;
  const nodes = [{ x: cx, y: cy, r: 12, you: true }];
  for (let ring = 0; ring < 3; ring++) {
    const n = 6 + ring * 6;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + ring * 0.4;
      const rad = 60 + ring * 48;
      nodes.push({ x: cx + Math.cos(a) * rad * 1.2, y: cy + Math.sin(a) * rad * 0.8, r: 6 - ring, ring });
    }
  }
  const lines = nodes.slice(1).map((n, i) => {
    const l = document.createElementNS(ns, 'line');
    const from = n.ring === 0 ? nodes[0] : nodes[1 + ((i * 7) % (6 + (n.ring - 1) * 6)) + (n.ring > 1 ? 6 : 0)];
    l.setAttribute('x1', from.x); l.setAttribute('y1', from.y); l.setAttribute('x2', n.x); l.setAttribute('y2', n.y);
    l.style.opacity = 0;
    gl.appendChild(l);
    return l;
  });
  const circles = nodes.map((n) => {
    const c = document.createElementNS(ns, 'circle');
    c.setAttribute('cx', n.x); c.setAttribute('cy', n.y); c.setAttribute('r', n.r);
    if (n.you) c.classList.add('you');
    gn.appendChild(c);
    return c;
  });
  ScrollTrigger.create({
    trigger: svg.closest('section'), start: 'top 60%', end: 'bottom 60%', scrub: true,
    onUpdate: (st) => {
      const lit = Math.round(4 + st.progress * (nodes.length - 4));
      circles.forEach((c, i) => i && c.classList.toggle('lit', i < lit));
      lines.forEach((l, i) => { l.style.opacity = i + 1 < lit ? 1 : 0.15; });
    },
  });
}

// "This is Zarivaa" reel: a generated motion piece drawn on a 2D canvas
// (kinetic type over a living gradient), so the site ships with no video.
const WORDS = ['Founders', 'Identity', 'Authority', 'Audience', 'Content', 'AI systems', 'Commerce', 'Legacy'];
const LINES = [
  'You built the business.',
  'Now build the name behind it.',
  'Strategy. Content. Platforms.',
  'AI. Commerce.',
  'One team. One system.',
  'Become impossible to overlook.',
];

export function createReel(canvas, { full = false } = {}) {
  const ctx = canvas.getContext('2d');
  let w = 0, h = 0, raf = 0, running = false, start = performance.now();
  const dpr = Math.min(window.devicePixelRatio, 2);

  const resize = () => {
    const r = canvas.getBoundingClientRect();
    w = Math.max(1, r.width); h = Math.max(1, r.height);
    canvas.width = w * dpr; canvas.height = h * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };

  const draw = (now) => {
    const t = (now - start) / 1000;
    // background: drifting lime/orange light blobs over near-black
    ctx.fillStyle = '#0b0c09';
    ctx.fillRect(0, 0, w, h);
    const blobs = [
      ['rgba(121,217,0,', 0.55, 0.3 + Math.sin(t * 0.3) * 0.2, 0.4 + Math.cos(t * 0.27) * 0.2],
      ['rgba(255,145,0,', 0.4, 0.75 + Math.cos(t * 0.21) * 0.15, 0.65 + Math.sin(t * 0.33) * 0.2],
      ['rgba(121,217,0,', 0.25, 0.6 + Math.sin(t * 0.17) * 0.3, 0.15 + Math.sin(t * 0.4) * 0.1],
    ];
    ctx.globalCompositeOperation = 'lighter';
    blobs.forEach(([c, a, x, y]) => {
      const g = ctx.createRadialGradient(x * w, y * h, 0, x * w, y * h, Math.max(w, h) * 0.55);
      g.addColorStop(0, c + a * 0.6 + ')');
      g.addColorStop(1, c + '0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    });
    ctx.globalCompositeOperation = 'source-over';

    // scan lines + grid
    ctx.strokeStyle = 'rgba(242,241,235,0.05)';
    ctx.lineWidth = 1;
    const step = Math.max(24, w / 24);
    for (let x = (t * 12) % step; x < w; x += step) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke(); }

    // big rotating word
    const i = Math.floor(t / 1.1) % WORDS.length;
    const local = (t / 1.1) % 1;
    const ease = 1 - Math.pow(1 - Math.min(local * 2.2, 1), 4);
    const size = Math.min(w / 5.6, h / 2.4);
    ctx.font = `700 ${size}px Outfit, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.save();
    ctx.globalAlpha = local > 0.85 ? (1 - local) / 0.15 : 1;
    ctx.translate(w / 2, h / 2 + (1 - ease) * size * 0.4);
    ctx.fillStyle = i % 3 === 2 ? '#ff9100' : '#f2f1eb';
    ctx.fillText(WORDS[i], 0, 0);
    ctx.restore();

    // subtitle line
    if (full || w > 500) {
      const li = Math.floor(t / 3.3) % LINES.length;
      const lt = (t / 3.3) % 1;
      ctx.globalAlpha = Math.min(1, lt * 4, (1 - lt) * 4);
      ctx.font = `400 ${Math.max(12, size * 0.16)}px "JetBrains Mono", monospace`;
      ctx.fillStyle = '#79d900';
      ctx.fillText(LINES[li].toUpperCase(), w / 2, h - Math.max(28, h * 0.12));
      ctx.globalAlpha = 1;
    }

    // timecode + rec dot
    ctx.font = `400 ${Math.max(10, size * 0.11)}px "JetBrains Mono", monospace`;
    ctx.textAlign = 'left';
    ctx.fillStyle = 'rgba(242,241,235,0.6)';
    const tc = new Date(t * 1000).toISOString().substr(14, 8).replace('.', ':');
    ctx.fillText(`ZRV · ${tc}`, 16, 22);
    ctx.fillStyle = Math.sin(t * 6) > 0 ? '#ff9100' : 'rgba(255,145,0,.2)';
    ctx.beginPath(); ctx.arc(w - 22, 20, 5, 0, Math.PI * 2); ctx.fill();

    // letterbox
    ctx.fillStyle = '#000';
    const lb = full ? h * 0.06 : 0;
    if (lb) { ctx.fillRect(0, 0, w, lb); ctx.fillRect(0, h - lb, w, lb); }

    if (running) raf = requestAnimationFrame(draw);
  };

  const ro = new ResizeObserver(resize);
  ro.observe(canvas);
  resize();

  return {
    play() { if (running) return; running = true; raf = requestAnimationFrame(draw); },
    pause() { running = false; cancelAnimationFrame(raf); },
    restart() { start = performance.now(); },
  };
}

// Renders the reel to MP4 (needs the Vite dev server running: npm run dev).
//   node tools/reel/render.mjs beats   -> one frame per beat + a contact sheet, for checking
//   node tools/reel/render.mjs full    -> 60 fps, 3 subframes per frame blended with tmix, + soundtrack
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const mode = process.argv[2] || 'beats';
const base = process.env.REEL_URL || 'http://localhost:5173/tools/reel/render.html';
const out = path.resolve('tools/reel/out');
const chrome = process.env.CHROME || path.join(process.env.LOCALAPPDATA || '', 'ms-playwright/chromium-1234/chrome-win64/chrome.exe');
fs.mkdirSync(out, { recursive: true });

const browser = await chromium.launch({ executablePath: chrome, args: ['--disable-gpu-vsync'] });
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
await page.goto(base);
await page.waitForFunction(() => window.reelReady === true, null, { timeout: 30000 });
const clip = { x: 0, y: 0, width: 1920, height: 1080 };
const shot = async (t, file) => { await page.evaluate((tt) => window.seek(tt), t); await page.screenshot({ path: file, clip, type: 'png' }); };

if (mode === 'beats') {
  const dir = path.join(out, 'beats'); fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir);
  for (let b = 0; b < 20; b++) await shot(b * 0.5 + Number(process.env.BEAT_OFFSET || 0.3), path.join(dir, `b${String(b).padStart(2, '0')}.png`));
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', path.join(dir, 'b%02d.png'), '-vf', 'scale=480:-1,tile=4x5:padding=6:color=0x444444', '-frames:v', '1', path.join(out, 'contact-sheet.png')]);
  console.log('contact sheet:', path.join(out, 'contact-sheet.png'));
} else {
  const FPS = 60, SUB = 3, dur = await page.evaluate(() => window.DURATION);
  const dir = path.join(out, 'frames'); fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir);
  const total = dur * FPS * SUB;
  for (let n = 0; n < total; n++) {
    await shot(n / (FPS * SUB), path.join(dir, `f${String(n).padStart(5, '0')}.png`));
    if (n % 180 === 0) console.log(`frame ${n}/${total}`);
  }
  const wav = path.join(out, 'zarivaa-reel.wav');
  fs.writeFileSync(wav, Buffer.from(await page.evaluate(() => window.renderAudio()), 'base64'));
  const silent = path.join(out, 'video.mp4');
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', String(FPS * SUB), '-i', path.join(dir, 'f%05d.png'),
    '-vf', `tmix=frames=${SUB},select='not(mod(n\,${SUB}))',setpts=N/(${FPS}*TB)`, '-r', String(FPS),
    '-c:v', 'libx264', '-preset', 'slow', '-crf', '16', '-pix_fmt', 'yuv420p', silent]);
  const final = path.resolve('public/reel/zarivaa-reel.mp4');
  fs.mkdirSync(path.dirname(final), { recursive: true });
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', silent, '-i', wav, '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-shortest', '-movflags', '+faststart', final]);
  // a poster from the end title, for the modal before it plays
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', path.join(dir, `f${String(9 * FPS * SUB).padStart(5, '0')}.png`), '-q:v', '3', path.resolve('public/reel/zarivaa-reel-poster.jpg')]);
  console.log('done:', final);
}
await browser.close();

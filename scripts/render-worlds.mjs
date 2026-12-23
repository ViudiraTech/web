#!/usr/bin/env node
// Renders the still pictures of the kernel worlds used on cards and as the
// no-WebGL fallback (public/assets/worlds). Run it after changing
// src/strictabi/worlds*.js:
//
//   npm i --no-save playwright && node scripts/render-worlds.mjs [id …]
//
// Set PLAYWRIGHT_BROWSERS_PATH if the browser lives in a custom location.

import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const { chromium } = createRequire(import.meta.url)('playwright');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = path.join(root, 'public', 'assets', 'worlds');
fs.mkdirSync(out, { recursive: true });

const server = await createServer({ root, logLevel: 'error', server: { port: 0, host: '127.0.0.1' } });
await server.listen();
const origin = `http://127.0.0.1:${server.httpServer.address().port}`;
const browser = await chromium.launch({ args: ['--use-gl=angle', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });

const wanted = process.argv.slice(2);
const ids = ['uinxed-kernel', 'spaceos-9', 'linux-baseline'].filter((id) => !wanted.length || wanted.includes(id));
await Promise.all(ids.map(async (id) => {
  const page = await browser.newPage({ viewport: { width: 700, height: 700 }, deviceScaleFactor: 2 });
  await page.route('**/still.html', (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html><body style="margin:0"><canvas id="c" style="width:700px;height:700px;display:block"></canvas>' }));
  await page.goto(`${origin}/still.html`);
  const files = await page.evaluate(async ({ id, origin }) => {
    const { worldsWebGL } = await import(`${origin}/src/strictabi/worlds.js`);
    const canvas = document.getElementById('c');
    worldsWebGL(canvas, document.body, { mode: `still-${id}`, still: true });
    const encode = (size) => {
      const c = document.createElement('canvas');
      c.width = c.height = size;
      const g = c.getContext('2d');
      g.imageSmoothingQuality = 'high';
      g.drawImage(canvas, 0, 0, size, size);
      return c.toDataURL('image/webp', 0.86).split(',')[1];
    };
    return { 1400: encode(1400), 640: encode(640) };
  }, { id, origin });
  for (const [size, data] of Object.entries(files)) fs.writeFileSync(path.join(out, `${id}-${size}.webp`), Buffer.from(data, 'base64'));
}));

await browser.close();
await server.close();

// Smoke test: node tools/smoke.mjs <floor> <seconds>. Needs `npm run preview` on :4173.
import puppeteer from 'puppeteer-core';
const [floor = '1', secs = '14', tx, ty] = process.argv.slice(2);
const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--window-size=960,540'] });
const p = await b.newPage();
await p.setViewport({ width: 960, height: 540 });
p.on('console', (m) => { const t = m.text(); if (t.startsWith('BOT') || m.type() === 'error') console.log(t); });
p.on('pageerror', (e) => console.log('PAGEERROR ' + e.message));
await p.goto(`http://localhost:4173/?floor=${floor}&bot=1`);
if (tx) { await new Promise((r) => setTimeout(r, 1500)); await p.evaluate((x, y) => window.__vav.scene.getScene('game').player.body.reset(x, y), Number(tx), Number(ty)); }
await new Promise((r) => setTimeout(r, Number(secs) * 1000));
await p.screenshot({ path: `shots/b${floor}.png` });
await b.close();

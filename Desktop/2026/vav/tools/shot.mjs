// node tools/shot.mjs <out-prefix> <w>x<h> <url> [url...]  : screenshots after window.__ready
import puppeteer from 'puppeteer-core';
const [prefix, size, ...urls] = process.argv.slice(2);
const [w, h] = size.split('x').map(Number);
const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--enable-unsafe-swiftshader'] });
const p = await b.newPage();
await p.setViewport({ width: w, height: h });
p.on('pageerror', (e) => console.log('PAGEERROR ' + e.message));
p.on('console', (m) => { if (m.type() === 'error' && !m.text().includes('404')) console.log('ERR ' + m.text()); });
let i = 0;
for (const u of urls) {
  await p.goto('http://localhost:5173/' + u);
  await p.waitForFunction('window.__ready', { timeout: 25000 });
  await new Promise((r) => setTimeout(r, 1300));
  await p.screenshot({ path: `shots/${prefix}${i++}.jpg`, type: 'jpeg', quality: 82 });
}
await b.close();

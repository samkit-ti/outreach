import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--window-size=1280,720', '--enable-unsafe-swiftshader'] });
const p = await b.newPage();
await p.setViewport({ width: 1280, height: 720 });
p.on('pageerror', (e) => console.log('PAGEERROR ' + e.message));
for (const q of process.argv.slice(2)) {
  await p.goto('http://localhost:5173/sample-real.html?' + q);
  await p.waitForFunction('window.__ready', { timeout: 20000 });
  await new Promise((r) => setTimeout(r, 1200));
  await p.screenshot({ path: `shots/real-${q.replace(/[^a-z0-9.]/gi, '_')}.jpg`, type: 'jpeg', quality: 80 });
}
await b.close();

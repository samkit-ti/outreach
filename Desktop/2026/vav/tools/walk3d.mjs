import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--enable-unsafe-swiftshader'] });
const p = await b.newPage();
await p.setViewport({ width: 640, height: 360 });
p.on('pageerror', (e) => console.log('PAGEERROR ' + e.message));
await p.goto('http://localhost:5173/vav3d.html');
await p.waitForFunction('window.__ready', { timeout: 25000 });
await p.keyboard.down('KeyW');
for (let i = 0; i < 9; i++) {
  await new Promise((r) => setTimeout(r, 2000));
  console.log(await p.evaluate(() => { const q = window.__s3.pos; return `pos ${q.x.toFixed(1)} ${q.y.toFixed(1)} ${q.z.toFixed(1)} | ${document.getElementById('storey').textContent}`; }));
}
await p.screenshot({ path: 'shots/walk-end.jpg', type: 'jpeg', quality: 80 });
await b.close();

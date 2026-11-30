import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--window-size=1280,720', '--enable-unsafe-swiftshader'] });
const p = await b.newPage();
await p.setViewport({ width: 1280, height: 720 });
p.on('pageerror', (e) => console.log('PAGEERROR ' + e.message));
p.on('console', (m) => { if (m.type() === 'error') console.log('ERR ' + m.text()); });
await p.goto('http://localhost:5173/sample3d.html');
await new Promise((r) => setTimeout(r, 1500));
await p.screenshot({ path: 'shots/3d-a.png' });
await p.keyboard.down('KeyW');
for (let i = 0; i < 9; i++) {
  await new Promise((r) => setTimeout(r, 800));
  if (i === 3 || i === 4 || i === 5) { await p.keyboard.down('Space'); await new Promise((r) => setTimeout(r, 60)); await p.keyboard.up('Space'); }
  console.log(await p.evaluate(() => { const q = window.__s3.pos; return `pos ${q.x.toFixed(1)} ${q.y.toFixed(2)} ${q.z.toFixed(1)}`; }));
}
await p.screenshot({ path: 'shots/3d-b.png' });
await b.close();

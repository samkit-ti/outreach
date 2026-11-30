// Scripted checks of the 3D game. node tools/play3d.mjs
import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--enable-unsafe-swiftshader'] });
const p = await b.newPage();
await p.setViewport({ width: 960, height: 540 });
p.on('pageerror', (e) => console.log('PAGEERROR ' + e.message));
p.on('console', (m) => { if (m.type() === 'error' && !m.text().includes('404')) console.log('ERR ' + m.text()); });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const st = () => p.evaluate(() => { const s = window.__s3, q = s.pos; return `pos ${q.x.toFixed(1)} ${q.y.toFixed(1)} ${q.z.toFixed(1)} mode:${s.P.mode} hp:${s.P.hp} storey:${s.storey} en:${s.enemies.map((e) => e.state + e.hp).join(',')}`; });
const go = async (q) => { await p.goto('http://localhost:5173/vav3d.html?skip=1&' + q); await p.waitForFunction('window.__ready', { timeout: 40000 }); await wait(600); };
const tap = async (k, ms = 70) => { await p.keyboard.down(k); await wait(ms); await p.keyboard.up(k); };
const shot = (n) => p.screenshot({ path: `shots/g-${n}.jpg`, type: 'jpeg', quality: 80 });

console.log('--- 1 run from the top: loose slab, pit');
await go(''); await p.keyboard.down('KeyW');
for (let i = 0; i < 3; i++) { await wait(700); console.log(await st()); }
await p.keyboard.up('KeyW'); await shot('pit');

console.log('--- 2 climb wall on landing 1');
await go('z=-9&y=-4'); await p.keyboard.down('KeyW'); await wait(250); await tap('Space');
for (let i = 0; i < 4; i++) { await wait(450); console.log(await st()); }
await p.keyboard.up('KeyW'); await shot('wall');

console.log('--- 3 spikes then duel on storey 2');
await go('z=-32.6&y=-8'); await wait(1200); console.log(await st()); await shot('duel');
for (let i = 0; i < 16; i++) { await tap('KeyJ'); await wait(380); }
console.log(await st()); await shot('duel2');

console.log('--- 4 dark floor');
await go('z=-45&y=-12&god=1'); await p.keyboard.down('KeyW'); await wait(900); await shot('dark'); await wait(1500); console.log(await st()); await p.keyboard.up('KeyW');

console.log('--- 5 cistern');
await go('z=-53.6&y=-12'); await p.keyboard.down('KeyW');
for (let i = 0; i < 4; i++) { await wait(900); console.log(await st()); }
await shot('cistern');
for (let i = 0; i < 5; i++) { await tap('Space'); await wait(1300); console.log(await st()); }
await p.keyboard.up('KeyW');

console.log('--- 6 boss');
await go('z=-82&y=-20&god=1'); await p.keyboard.down('KeyW'); await wait(900); await p.keyboard.up('KeyW');
for (let i = 0; i < 40; i++) { await tap('KeyJ'); await wait(330); }
console.log(await st()); await wait(6500); await shot('win');
console.log('won:', await p.evaluate(() => window.__s3.won));
await b.close();

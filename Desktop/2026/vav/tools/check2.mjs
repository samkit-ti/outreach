import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--enable-unsafe-swiftshader'] });
const p = await b.newPage(); await p.setViewport({ width: 960, height: 540 });
p.on('pageerror', (e) => console.log('PAGEERROR ' + e.message));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const tap = async (k) => { await p.keyboard.down(k); await wait(70); await p.keyboard.up(k); };
const go = async (q) => { await p.goto('http://localhost:5173/vav3d.html?skip=1&' + q); await p.waitForFunction('window.__ready', { timeout: 40000 }); await wait(600); };
const txt = (id) => p.evaluate((i) => document.getElementById(i).textContent, id);
console.log('-- statue 1 at start'); await go('z=3&x=1'); await wait(500); console.log('hint:', await txt('hint')); await p.screenshot({ path: 'shots/c-statue.jpg', type: 'jpeg', quality: 80 });
await tap('KeyE'); await wait(300); console.log('riddle:', await txt('dq')); await p.screenshot({ path: 'shots/c-riddle.jpg', type: 'jpeg', quality: 80 }); await tap('Digit1'); await wait(400); console.log('result:', await txt('dfoot'));
console.log('-- statue 2 (end of landing 1)'); await go('z=-15.5&y=-4&x=1'); await wait(400); console.log('hint:', await txt('hint')); await tap('KeyE'); await wait(300); console.log('riddle:', await txt('dq'));
console.log('-- duel feedback'); await go('z=-32.6&y=-8'); await wait(1500);
for (let i = 0; i < 12; i++) { await tap('KeyJ'); await wait(200); const t = await txt('toast'); await wait(250); console.log(' ', t, '|', await p.evaluate(() => window.__s3.enemies[0].state + window.__s3.enemies[0].hp)); if (i === 2) await p.screenshot({ path: 'shots/c-duel.jpg', type: 'jpeg', quality: 80 }); }
await b.close();

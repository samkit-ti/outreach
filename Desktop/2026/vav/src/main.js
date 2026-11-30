import Phaser from 'phaser';
import { TitleScene } from './TitleScene.js';
import { GameScene } from './GameScene.js';

const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  width: 960,
  height: 540,
  backgroundColor: '#120c07',
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
  physics: { default: 'arcade', arcade: { gravity: { y: 1200 } } },
  render: { roundPixels: true },
  scene: [TitleScene, GameScene],
});

// ?bot=1: a crude autoplayer used for smoke tests. Holds right, taps jump and strike, logs state.
if (new URLSearchParams(window.location.search).get('bot')) {
  window.__vav = game;
  window.addEventListener('error', (e) => console.log('BOTERR ' + e.message));
  const key = (type, code, keyCode) => window.dispatchEvent(new KeyboardEvent(type, { code, keyCode, which: keyCode, bubbles: true }));
  const tap = (code, kc) => { key('keydown', code, kc); setTimeout(() => key('keyup', code, kc), 80); };
  setTimeout(() => key('keydown', 'ArrowRight', 39), 500);
  setInterval(() => tap('ArrowUp', 38), 700);
  setInterval(() => tap('KeyX', 88), 450);
  setInterval(() => {
    const s = game.scene.getScene('game');
    if (s && s.player) console.log(`BOT f${s.floor} x${Math.round(s.player.x)} y${Math.round(s.player.y)} ${s.pstate} hp${s.hp} en:${s.enemies.map((e) => e.state + e.hp).join(',')}`);
  }, 1000);
}

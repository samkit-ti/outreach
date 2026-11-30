import Phaser from 'phaser';
import { makeArt, makeBg } from './art.js';
import { LEVELS } from './levels.js';

const FONT = 'Georgia, "Times New Roman", serif';

export class TitleScene extends Phaser.Scene {
  constructor() { super('title'); }

  create() {
    // ?floor=3 jumps straight to a floor (1-5). Handy for rehearsing a demo.
    const q = new URLSearchParams(window.location.search).get('floor');
    if (q) {
      const f = Phaser.Math.Clamp(parseInt(q, 10) - 1, 0, LEVELS.length - 1);
      this.scene.start('game', { floor: f });
      return;
    }
    makeArt(this);
    makeBg(this, 'bg_title', 960, 540, ['#e9c88f', '#7a5530'], { sky: true, dim: 0.5 });
    this.add.image(0, 0, 'bg_title').setOrigin(0);
    this.add.image(480, 270, 'mask_soft').setScale(1.4);

    this.add.text(480, 96, 'VAV', { fontFamily: FONT, fontSize: '110px', color: '#f6d58a', stroke: '#3a2208', strokeThickness: 8 }).setOrigin(0.5);
    this.add.text(480, 172, 'Adalaj stepwell · five storeys down', { fontFamily: FONT, fontSize: '22px', color: '#e8cfa0', fontStyle: 'italic' }).setOrigin(0.5);
    this.add.text(480, 262,
      'You are a jal-rakshak, a guardian of water.\nOvernight, the vav ran dry.\nReach the kund at the bottom before your diya burns out.',
      { fontFamily: FONT, fontSize: '21px', color: '#fff3d6', align: 'center', lineSpacing: 8 }).setOrigin(0.5);
    this.add.text(480, 392,
      '← →  run      ↑ / Space  jump, climb      ↓  hang, drop\nShift  careful step      X  strike      Z  block      E  speak to statues',
      { fontFamily: FONT, fontSize: '17px', color: '#d9bd8a', align: 'center', lineSpacing: 8 }).setOrigin(0.5);

    const go = this.add.text(480, 478, 'Press SPACE to descend', { fontFamily: FONT, fontSize: '26px', color: '#ffd27a' }).setOrigin(0.5);
    this.tweens.add({ targets: go, alpha: 0.35, duration: 700, yoyo: true, repeat: -1 });
    const fl = this.add.image(480, 330, 'flame').setScale(0.7);
    this.tweens.add({ targets: fl, scaleY: 0.82, duration: 260, yoyo: true, repeat: -1 });

    this.input.keyboard.once('keydown-SPACE', () => this.scene.start('game', { floor: 0 }));
  }
}

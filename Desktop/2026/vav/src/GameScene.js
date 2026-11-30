import Phaser from 'phaser';
import { LEVELS, TILE } from './levels.js';
import { RIDDLES } from './riddles.js';
import { makeArt, makeBg } from './art.js';
import { sfx } from './sfx.js';

export const TOTAL_MS = 8 * 60 * 1000;
const IDX = { '#': 0, '~': 1, G: 2, X: 3, e: 4 };
const FONT = 'Georgia, "Times New Roman", serif';
const HURT_FALL = 165;   // px: falling further than this costs one diya
const DEATH_FALL = 270;  // px: falling further than this kills
const JD = Phaser.Input.Keyboard.JustDown;

export class GameScene extends Phaser.Scene {
  constructor() { super('game'); }

  init(data) {
    this.floor = data.floor ?? 0;
    this.timeLeft = data.timeLeft ?? TOTAL_MS;
    this.hp = data.hp ?? 3;
  }

  // ---------------------------------------------------------------- setup
  create() {
    makeArt(this);
    const L = this.L = LEVELS[this.floor];
    const g = L.grid;
    const rows = g.length, cols = g[0].length;
    this.LW = cols * TILE; this.LH = rows * TILE;
    makeBg(this, 'bg' + this.floor, this.LW, this.LH, L.pal, L);
    this.add.image(0, 0, 'bg' + this.floor).setOrigin(0).setDepth(-10);

    const data = [], ents = [];
    this.gateCells = [];
    for (let r = 0; r < rows; r++) {
      const row = [];
      for (let c = 0; c < cols; c++) {
        const ch = g[r][c];
        const idx = IDX[ch] ?? -1;
        row.push(idx);
        if (idx < 0 && ch !== ' ') ents.push({ ch, c, r });
        if (ch === 'G') this.gateCells.push({ c, r });
      }
      data.push(row);
    }
    const map = this.make.tilemap({ data, tileWidth: TILE, tileHeight: TILE });
    const ts = map.addTilesetImage('tiles', 'tiles', TILE, TILE, 0, 0);
    this.layer = map.createLayer(0, ts, 0, 0).setDepth(0);
    this.layer.setCollisionByExclusion([-1]);
    this.physics.world.setBounds(0, 0, this.LW, this.LH);
    this.cameras.main.setBounds(0, 0, this.LW, this.LH);

    // state
    this.pstate = 'normal';
    this.facing = 1; this.airMax = 190; this.fallPeak = null;
    this.invuln = 0; this.grabCd = 0; this.stun = 0; this.strikeT = 0; this.struck = true;
    this.animT = 0; this.blocking = false; this.careful = false; this.drownT = 0;
    this.enemies = []; this.spikes = []; this.blades = []; this.plates = []; this.pickups = [];
    this.statue = null; this.exit = null; this.boss = null;
    this.looseT = new Map(); this.gateT = 0; this.gateOpen = false;
    this.dialog = null; this.over = false; this.won = false; this.leaving = false;

    const pe = ents.find((e) => e.ch === 'P');
    this.player = this.physics.add.sprite(pe.c * TILE + 15, (pe.r + 1) * TILE - 24, 'hero_idle').setDepth(4);
    this.player.body.setSize(16, 40).setOffset(16, 8);
    this.player.body.setMaxVelocity(420, 900);
    this.player.setCollideWorldBounds(true);
    this.physics.add.collider(this.player, this.layer);
    for (const e of ents) if (e.ch !== 'P') this.spawn(e);

    for (const t of L.texts) {
      this.add.text(t.c * TILE, t.r * TILE, t.t, {
        fontFamily: FONT, fontSize: '15px', color: '#fff0c9', fontStyle: 'italic', align: 'center',
        stroke: '#2a1705', strokeThickness: 4,
      }).setOrigin(0.5).setDepth(8);
    }

    if (L.water) {
      this.waterY = this.LH - 70;
      this.waterSpeed = L.water.speed;
      this.waterDelay = L.water.delay;
      this.water = this.add.rectangle(0, this.waterY, this.LW, this.LH + 400, 0x2a86c4, 0.5).setOrigin(0, 0).setDepth(6);
      this.waterTop = this.add.rectangle(0, this.waterY, this.LW, 3, 0xbfe6ff, 0.8).setOrigin(0, 0).setDepth(6);
    }

    // light
    this.glow = this.add.image(0, 0, 'glow').setBlendMode(Phaser.BlendModes.ADD).setDepth(7).setAlpha(0.6);
    this.mask = this.add.image(0, 0, L.dark ? 'mask_dark' : 'mask_soft').setScale(2.3).setDepth(50);

    this.cameras.main.startFollow(this.player, true, 0.12, 0.12);
    this.cameras.main.fadeIn(350, 10, 6, 2);

    this.cursors = this.input.keyboard.createCursorKeys();
    this.keys = this.input.keyboard.addKeys('X,Z,E,R,N,ONE,TWO,THREE,ESC,SHIFT');

    this.buildHud();
    this.banner(`${L.num} · ${L.name}`, L.sub, 2600);
  }

  spawn({ ch, c, r }) {
    const x = c * TILE + 15, yb = (r + 1) * TILE;
    switch (ch) {
      case 'S':
        this.statue = { x, y: yb, used: false, s: this.add.image(x, yb, 'statue').setOrigin(0.5, 1).setDepth(1) };
        this.statue.hint = this.add.text(x, yb - 76, 'E', {
          fontFamily: FONT, fontSize: '18px', color: '#2a1705', backgroundColor: '#f6d58a', padding: { x: 7, y: 2 },
        }).setOrigin(0.5).setDepth(8).setVisible(false);
        break;
      case 'E':
        this.exit = { x, y: yb };
        this.add.image(x, yb, 'exit').setOrigin(0.5, 1).setDepth(1);
        break;
      case '^':
        this.spikes.push({ x, y: yb, up: 0, s: this.add.image(x, yb, 'spike').setOrigin(0.5, 1).setDepth(1).setScale(1, 0.12) });
        break;
      case '|':
        this.blades.push({ x, y: r * TILE, len: 104, phase: c, s: this.add.image(x, r * TILE, 'bladearm').setOrigin(0.5, 0.035).setDepth(3) });
        break;
      case '_':
        this.plates.push({ x, y: yb, s: this.add.image(x, yb, 'plate').setOrigin(0.5, 1).setDepth(1) });
        break;
      case 'd': {
        const s = this.add.image(x, yb - 4, 'diya').setOrigin(0.5, 1).setDepth(2);
        this.tweens.add({ targets: s, y: yb - 9, duration: 700, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
        this.pickups.push({ x, y: yb - 14, s });
        break;
      }
      case 'D': case 'B': this.spawnEnemy(x, yb, ch === 'B'); break;
      default: break;
    }
  }

  spawnEnemy(x, yb, boss) {
    const scale = boss ? 1.32 : 1;
    const s = this.physics.add.sprite(x, yb - 32 * scale, 'dw_dormant').setDepth(3).setScale(scale);
    s.body.setSize(22, 52).setOffset(15, 12);
    s.body.setImmovable(true);
    s.setCollideWorldBounds(true);
    this.physics.add.collider(s, this.layer);
    this.physics.add.collider(this.player, s);
    const e = {
      s, boss, state: 'dormant', t: 0, dir: -1, cool: 400, flash: 0, blockShow: 0, combo: false,
      hp: boss ? 7 : 3, maxHp: boss ? 7 : 3,
      speed: boss ? 96 : 70, tele: boss ? 400 : 520, blockChance: boss ? 0.78 : 0.68,
    };
    this.enemies.push(e);
    if (boss) this.boss = e;
  }

  // ---------------------------------------------------------------- hud
  buildHud() {
    const hud = (o) => o.setScrollFactor(0).setDepth(100);
    this.hpIcons = [];
    for (let i = 0; i < 5; i++) this.hpIcons.push(hud(this.add.image(28 + i * 28, 30, 'diya')));
    hud(this.add.text(480, 12, `${this.L.num} · ${this.L.name}`, { fontFamily: FONT, fontSize: '18px', color: '#f1d9a6', stroke: '#1c1006', strokeThickness: 4 }).setOrigin(0.5, 0));
    this.timeText = hud(this.add.text(884, 14, '', { fontFamily: FONT, fontSize: '24px', color: '#ffe2a0', stroke: '#1c1006', strokeThickness: 4 }).setOrigin(1, 0));
    hud(this.add.image(918, 40, 'bigbowl'));
    this.timeFlame = hud(this.add.image(918, 38, 'flame').setOrigin(0.5, 1));
    hud(this.add.text(480, 526, '← → run   ↑ jump / climb   ↓ hang / drop   Shift careful   X strike   Z block   E statue',
      { fontFamily: FONT, fontSize: '13px', color: '#cdb283' }).setOrigin(0.5).setAlpha(0.75));
    if (this.boss) {
      this.bossBack = hud(this.add.rectangle(480, 46, 304, 12, 0x1c1006, 0.85)).setVisible(false);
      this.bossBar = hud(this.add.rectangle(330, 46, 300, 8, 0xd0492c)).setOrigin(0, 0.5).setVisible(false);
    }
  }

  updateHud(time) {
    this.hpIcons.forEach((ic, i) => {
      ic.setTexture(i < this.hp ? 'diya' : 'diya_off').setVisible(i < Math.max(3, this.hp));
    });
    const ms = Math.max(0, this.timeLeft);
    const s = Math.ceil(ms / 1000);
    this.timeText.setText(`${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`);
    this.timeText.setColor(s <= 60 && Math.floor(time / 300) % 2 ? '#ff6a4a' : '#ffe2a0');
    const frac = ms / TOTAL_MS;
    this.timeFlame.setScale(0.35 + 0.65 * frac, (0.35 + 0.65 * frac) * (1 + 0.08 * Math.sin(time / 90)));
    if (this.boss) {
      const show = this.boss.state !== 'dormant' && this.boss.state !== 'dead';
      this.bossBack.setVisible(show); this.bossBar.setVisible(show);
      this.bossBar.width = 300 * Math.max(0, this.boss.hp / this.boss.maxHp);
    }
    const p = this.player;
    this.glow.setPosition(p.x, p.y - 4);
    this.mask.setPosition(p.x, p.y).setScale(2.3 + 0.03 * Math.sin(time / 110));
  }

  banner(title, sub, hold = 2200) {
    const a = this.add.text(480, 220, title, { fontFamily: FONT, fontSize: '44px', color: '#f6d58a', stroke: '#1c1006', strokeThickness: 7 }).setOrigin(0.5).setScrollFactor(0).setDepth(150);
    const b = this.add.text(480, 272, sub || '', { fontFamily: FONT, fontSize: '20px', color: '#fff0c9', fontStyle: 'italic', stroke: '#1c1006', strokeThickness: 5, align: 'center', wordWrap: { width: 760 } }).setOrigin(0.5, 0).setScrollFactor(0).setDepth(150);
    this.tweens.add({ targets: [a, b], alpha: 0, delay: hold, duration: 700, onComplete: () => { a.destroy(); b.destroy(); } });
  }

  // ---------------------------------------------------------------- helpers
  solid(c, r) {
    const t = this.layer.getTileAt(c, r);
    return !!t && t.index >= 0;
  }

  setPose(p) { this.player.setTexture('hero_' + p).setFlipX(this.facing < 0); }

  spark(x, y, tint = 0xffffff) {
    const s = this.add.image(x, y, 'spark').setDepth(9).setTint(tint).setScale(0.5);
    this.tweens.add({ targets: s, scale: 1.5, alpha: 0, angle: 60, duration: 220, onComplete: () => s.destroy() });
  }

  dust(x, y, n = 8, tint = 0xcaa56c) {
    for (let i = 0; i < n; i++) {
      const d = this.add.image(x, y, 'dot').setDepth(9).setTint(tint).setScale(Phaser.Math.FloatBetween(0.6, 1.6));
      this.tweens.add({
        targets: d, x: x + Phaser.Math.Between(-40, 40), y: y + Phaser.Math.Between(-30, 46), alpha: 0,
        duration: Phaser.Math.Between(350, 700), onComplete: () => d.destroy(),
      });
    }
  }

  removeTile(c, r, fall = true) {
    if (!this.solid(c, r)) return;
    this.layer.removeTileAt(c, r, true, true);
    const x = c * TILE + 15, y = r * TILE + 15;
    this.dust(x, y, 6);
    if (fall) {
      const b = this.add.rectangle(x, y, 28, 28, 0xb89260).setDepth(2);
      this.tweens.add({ targets: b, y: y + 260, angle: 70, alpha: 0, duration: 650, ease: 'Quad.in', onComplete: () => b.destroy() });
    }
  }

  // ---------------------------------------------------------------- main loop
  update(time, delta) {
    const dt = Math.min(delta, 40);
    const K = this.keys;
    if (JD(K.R)) return this.onRestartKey();
    if (JD(K.N) && !this.over && !this.won && this.floor < LEVELS.length - 1) return this.goFloor(this.floor + 1);
    if (this.dialog) return this.updateDialog();
    if (this.over) return undefined;
    if (!this.won && this.pstate !== 'dead') {
      this.timeLeft -= dt;
      if (this.timeLeft <= 0) return this.gameOver();
    }
    this.updatePlayer(dt);
    this.updateEnemies(dt);
    this.updateHazards(dt, time);
    this.updateHud(time);
    return undefined;
  }

  onRestartKey() {
    if (this.over || this.won) this.scene.restart({ floor: 0 });
    else this.scene.restart({ floor: this.floor, timeLeft: this.timeLeft, hp: 3 });
  }

  goFloor(f) {
    if (this.leaving) return;
    this.leaving = true;
    this.cameras.main.fadeOut(350, 10, 6, 2);
    this.time.delayedCall(380, () => this.scene.restart({ floor: f, timeLeft: this.timeLeft, hp: Math.max(this.hp, 3) }));
  }

  // ---------------------------------------------------------------- player
  updatePlayer(dt) {
    const p = this.player, b = p.body, C = this.cursors, K = this.keys;
    if (this.pstate === 'dead' || this.pstate === 'climb') return;
    const upJ = JD(C.up) || JD(C.space);
    const downJ = JD(C.down);
    const strikeJ = JD(K.X);
    this.invuln = Math.max(0, this.invuln - dt);
    this.grabCd = Math.max(0, this.grabCd - dt);
    this.stun = Math.max(0, this.stun - dt);
    p.setAlpha(this.invuln > 0 && Math.floor(this.invuln / 80) % 2 ? 0.4 : 1);

    if (this.pstate === 'hang') {
      if (upJ) this.climbUp();
      else if (downJ) this.releaseHang();
      return;
    }

    const onGround = b.blocked.down || b.touching.down;

    // fall damage
    if (onGround) {
      if (this.fallPeak !== null) {
        const dist = b.bottom - this.fallPeak;
        const wet = this.L.water && b.bottom > this.waterY;
        this.fallPeak = null;
        if (!wet && dist > DEATH_FALL) return this.die('The fall was too great.');
        if (!wet && dist > HURT_FALL) { this.cameras.main.shake(120, 0.008); this.hurt(1, p.x, true); }
      }
      this.airMax = 190;
    } else {
      this.fallPeak = this.fallPeak === null ? b.bottom : Math.min(this.fallPeak, b.bottom);
    }

    if (this.stun > 0) { this.setPose(onGround ? 'idle' : 'jump'); return; }

    const dir = (C.right.isDown ? 1 : 0) - (C.left.isDown ? 1 : 0);
    this.careful = K.SHIFT.isDown && onGround;
    this.blocking = false;

    if (this.strikeT > 0) {
      this.strikeT -= dt;
      if (onGround) b.setVelocityX(0);
      if (!this.struck && this.strikeT < 180) { this.struck = true; this.strikeHit(); }
      this.setPose('strike');
      return;
    }
    if (dir) this.facing = dir;

    if (strikeJ && onGround) {
      this.strikeT = 300; this.struck = false; sfx('swing');
      b.setVelocityX(0); this.setPose('strike');
      return;
    }
    if (K.Z.isDown && onGround) {
      this.blocking = true; b.setVelocityX(0); this.setPose('block');
      return;
    }

    if (onGround) {
      let vx = dir * (this.careful ? 70 : 190);
      if (this.careful && dir && !this.groundAhead(dir)) vx = 0;
      b.setVelocityX(vx);
      if (downJ && this.tryHangDrop()) return;
      if (upJ) {
        b.setVelocityY(-430);
        this.airMax = Math.abs(vx) > 150 ? 235 : 120;
        sfx('jump');
      }
      if (vx !== 0) {
        this.animT += dt * (this.careful ? 0.5 : 1);
        this.setPose(Math.floor(this.animT / 110) % 2 ? 'run1' : 'run0');
      } else this.setPose('idle');
    } else {
      const target = dir * this.airMax;
      let vx = b.velocity.x;
      if (dir) vx += Math.sign(target - vx) * Math.min(Math.abs(target - vx), 1100 * dt / 1000);
      else vx *= 0.985;
      b.setVelocityX(vx);
      this.setPose('jump');
      if (!C.down.isDown) this.tryGrab(dir);
    }
  }

  groundAhead(dir) {
    const b = this.player.body;
    return this.solid(Math.floor((b.center.x + dir * 14) / TILE), Math.floor((b.bottom + 4) / TILE));
  }

  tryGrab(dir) {
    const b = this.player.body;
    if (this.grabCd > 0 || b.velocity.y < -150) return;
    const d = dir || this.facing;
    const c = Math.floor((b.center.x + d * (b.halfWidth + 5)) / TILE);
    const r = Math.floor((b.top + 8) / TILE);
    const pc = Math.floor(b.center.x / TILE);
    if (c === pc) return;
    if (this.solid(c, r) && !this.solid(c, r - 1) && !this.solid(c, r - 2) && !this.solid(pc, r - 1)) {
      this.enterHang(c, r, d);
    }
  }

  tryHangDrop() {
    const b = this.player.body;
    const rr = Math.floor((b.bottom + 4) / TILE);
    for (const d of [this.facing, -this.facing]) {
      const ahead = Math.floor((b.center.x + d * 16) / TILE);
      if (this.solid(ahead, rr)) continue;
      let lc = Math.floor(b.center.x / TILE);
      if (!this.solid(lc, rr)) lc -= d;
      if (!this.solid(lc, rr) || ahead === lc) continue;
      if (this.solid(lc + d, rr) || this.solid(lc + d, rr + 1) || this.solid(lc + d, rr - 1)) continue;
      this.enterHang(lc, rr, -d);
      return true;
    }
    return false;
  }

  enterHang(c, r, d) {
    const p = this.player;
    const face = d > 0 ? c * TILE : (c + 1) * TILE;
    this.pstate = 'hang';
    this.hang = { c, r, d };
    this.facing = d;
    p.body.reset(face - d * 9, r * TILE + 18);
    p.body.setAllowGravity(false);
    this.fallPeak = null;
    this.setPose('hang');
    sfx('grab');
  }

  releaseHang() {
    const p = this.player;
    this.pstate = 'normal';
    p.body.setAllowGravity(true);
    this.grabCd = 380;
    this.fallPeak = p.body.bottom;
  }

  climbUp() {
    const p = this.player, { c, r } = this.hang;
    this.pstate = 'climb';
    p.body.enable = false;
    const tx = c * TILE + 15, ty = r * TILE - 24;
    this.tweens.add({
      targets: p, x: tx, y: ty, duration: 230, ease: 'Quad.out',
      onUpdate: () => this.setPose('jump'),
      onComplete: () => {
        p.body.enable = true;
        p.body.reset(tx, ty);
        p.body.setAllowGravity(true);
        if (this.pstate === 'climb') this.pstate = 'normal';
        this.fallPeak = null;
      },
    });
  }

  strikeHit() {
    const p = this.player;
    for (const e of this.enemies) {
      if (e.state === 'dead' || e.state === 'dormant' || e.state === 'waking') continue;
      const s = e.s;
      const rel = (s.x - p.x) * this.facing;
      const gap = Math.abs(s.x - p.x) - s.body.halfWidth - p.body.halfWidth;
      if (rel > -4 && gap < 34 && Math.abs(p.body.bottom - s.body.bottom) < 70) this.hitEnemy(e);
    }
  }

  hurt(n, fromX, noKnock = false) {
    if (this.invuln > 0 || this.pstate === 'dead' || this.won) return;
    const p = this.player;
    if (this.pstate === 'hang') this.releaseHang();
    this.hp -= n;
    this.invuln = 900;
    sfx('hurt');
    this.cameras.main.shake(100, 0.006);
    if (!noKnock) {
      this.stun = 260;
      p.body.setVelocity((p.x >= fromX ? 1 : -1) * 210, -210);
    }
    if (this.hp <= 0) this.die('Your last diya has gone out.');
  }

  die(msg) {
    if (this.pstate === 'dead') return;
    const p = this.player;
    if (this.pstate === 'hang') p.body.setAllowGravity(true);
    this.pstate = 'dead';
    this.hp = 0;
    p.setTint(0x884433).setAngle(90 * this.facing);
    p.body.setVelocityX(0);
    sfx('die');
    this.banner(msg, 'The vav lets you try again.', 700);
    this.time.delayedCall(1500, () => {
      if (!this.over) this.scene.restart({ floor: this.floor, timeLeft: this.timeLeft, hp: 3 });
    });
  }

  gameOver() {
    this.over = true;
    this.timeLeft = 0;
    this.physics.world.pause();
    sfx('die');
    this.updateHud(0);
    this.endCard('The diya has burnt out.', 'The vav stays dry tonight.\n\nPress R to begin again');
  }

  endCard(title, body) {
    const add = (o) => o.setScrollFactor(0).setDepth(300);
    add(this.add.rectangle(480, 270, 960, 540, 0x0a0603, 0.72));
    add(this.add.text(480, 200, title, { fontFamily: FONT, fontSize: '46px', color: '#f6d58a', stroke: '#1c1006', strokeThickness: 7 }).setOrigin(0.5));
    add(this.add.text(480, 250, body, { fontFamily: FONT, fontSize: '22px', color: '#fff0c9', align: 'center', lineSpacing: 8 }).setOrigin(0.5, 0));
  }

  // ---------------------------------------------------------------- enemies
  updateEnemies(dt) {
    const p = this.player;
    for (const e of this.enemies) {
      if (e.state === 'dead') continue;
      const s = e.s, b = s.body;
      const dx = p.x - s.x, adx = Math.abs(dx);
      const dy = Math.abs(p.body.bottom - b.bottom);
      const gap = adx - b.halfWidth - p.body.halfWidth;
      const alive = this.pstate !== 'dead' && !this.won;
      e.flash = Math.max(0, e.flash - dt);
      e.blockShow = Math.max(0, e.blockShow - dt);
      e.cool = Math.max(0, e.cool - dt);
      if (e.state === 'ready' || e.state === 'recover' || e.state === 'stagger') e.dir = dx >= 0 ? 1 : -1;
      let vx = 0, pose = 'ready';

      switch (e.state) {
        case 'dormant':
          pose = 'dormant';
          if (alive && adx < 170 && dy < 90) {
            e.state = 'waking'; e.t = 650; sfx('wake');
            this.cameras.main.shake(250, 0.004);
            this.dust(s.x, b.bottom - 10, 12);
          }
          break;
        case 'waking':
          pose = Math.floor(e.t / 90) % 2 ? 'dormant' : 'ready';
          e.dir = dx >= 0 ? 1 : -1;
          e.t -= dt; if (e.t <= 0) e.state = 'ready';
          break;
        case 'ready':
          if (alive && dy < 80 && adx < 360) {
            if (gap > 14) {
              const ax = s.x + e.dir * (b.halfWidth + 6);
              const col = Math.floor(ax / TILE), row = Math.floor((b.bottom + 4) / TILE);
              if (this.solid(col, row) || this.solid(col, row + 1) || this.solid(col, row + 2)) vx = e.dir * e.speed;
              if ((b.blocked.left || b.blocked.right) && b.blocked.down) b.setVelocityY(-340);
            } else if (e.cool <= 0) { e.state = 'tele'; e.t = e.tele; }
          }
          break;
        case 'tele':
          pose = 'tele';
          e.t -= dt;
          if (e.t <= 0) {
            e.state = 'strike'; e.t = 170; sfx('swing');
            const inFront = dx * e.dir > -6;
            if (alive && inFront && gap < 32 && dy < 70) {
              if (this.blocking && this.facing === -e.dir) {
                sfx('clang'); this.spark(p.x + this.facing * 16, p.y - 6, 0xfff0a0);
                e.state = 'stagger'; e.t = 800;
              } else this.hurt(1, s.x);
            }
          }
          break;
        case 'strike':
          pose = 'strike';
          e.t -= dt;
          if (e.t <= 0) {
            if (e.boss && !e.combo && Math.random() < 0.4) { e.combo = true; e.state = 'tele'; e.t = 270; }
            else { e.combo = false; e.state = 'recover'; e.t = e.boss ? 380 : 480; }
          }
          break;
        case 'recover':
          e.t -= dt;
          if (e.t <= 0) { e.state = 'ready'; e.cool = (e.boss ? 280 : 450) + Math.random() * 450; }
          break;
        case 'stagger':
          e.t -= dt;
          if (e.t <= 0) { e.state = 'ready'; e.cool = 300; }
          break;
        default: break;
      }
      b.setVelocityX(vx);
      s.setTexture('dw_' + (e.blockShow > 0 ? 'block' : pose)).setFlipX(e.dir < 0);
      if (e.flash > 0) s.setTintFill(0xffffff);
      else if (e.state === 'stagger') s.setTint(0xff9a7a);
      else if (e.state === 'tele') s.setTint(0xffd98a);
      else s.clearTint();
    }
  }

  hitEnemy(e) {
    const s = e.s;
    const sx = s.x + (this.player.x < s.x ? -s.body.halfWidth : s.body.halfWidth);
    if (e.state === 'ready' && Math.random() < e.blockChance) {
      e.blockShow = 230; sfx('clang'); this.spark(sx, s.y - 6, 0xfff0a0);
      return;
    }
    e.hp -= 1; e.flash = 110; sfx('hit');
    this.spark(sx, s.y - 4, 0xffb060);
    this.dust(sx, s.y, 4, 0xa08a66);
    if (e.hp <= 0) this.killEnemy(e);
  }

  killEnemy(e) {
    e.state = 'dead';
    const s = e.s;
    s.body.enable = false;
    s.clearTint();
    sfx('crumble');
    this.cameras.main.shake(200, 0.008);
    this.dust(s.x, s.y, 22, 0xa08a66);
    this.tweens.add({ targets: s, scaleY: 0.15, y: s.y + 26 * s.scaleX, alpha: 0, duration: 600, onComplete: () => s.setVisible(false) });
    if (e.boss) this.time.delayedCall(900, () => this.victory());
  }

  // ---------------------------------------------------------------- hazards and objects
  updateHazards(dt, time) {
    const p = this.player, b = p.body;
    const alive = this.pstate !== 'dead';
    const onGround = b.blocked.down;

    // spikes: rise when you come near; careful steps pass through
    for (const sp of this.spikes) {
      const near = alive && Math.abs(p.x - sp.x) < 56 && b.bottom > sp.y - 80 && b.bottom < sp.y + 40;
      sp.up = Phaser.Math.Clamp(sp.up + (near ? dt / 110 : -dt / 600), 0, 1);
      sp.s.setScale(1, 0.12 + 0.88 * sp.up);
      if (alive && sp.up > 0.6 && Math.abs(p.x - sp.x) < 20 && b.bottom > sp.y - 22 && b.bottom <= sp.y + 4) {
        const safe = this.careful && onGround && Math.abs(b.velocity.x) <= 80;
        if (!safe) this.hurt(1, sp.x + this.facing * 12);
      }
    }

    // swinging blades
    for (const bl of this.blades) {
      const a = Math.sin(time / 520 + bl.phase) * 1.15;
      bl.s.setRotation(a);
      const lx = (k) => bl.x - Math.sin(a) * bl.len * k, ly = (k) => bl.y + Math.cos(a) * bl.len * k;
      const seg = new Phaser.Geom.Line(lx(0.6), ly(0.6), lx(1), ly(1));
      const rect = new Phaser.Geom.Rectangle(b.x, b.y, b.width, b.height);
      if (alive && Phaser.Geom.Intersects.LineToRectangle(seg, rect)) this.hurt(1, lx(1));
    }

    // pressure plates open the gates for a short while
    for (const pl of this.plates) {
      const on = alive && onGround && Math.abs(p.x - pl.x) < 17 && Math.abs(b.bottom - pl.y) < 8;
      pl.s.setScale(1, on ? 0.4 : 1);
      if (on) {
        if (!this.gateOpen) {
          this.gateOpen = true; sfx('gate');
          this.gateCells.forEach(({ c, r }) => this.removeTile(c, r, false));
        }
        this.gateT = 5000;
      }
    }
    if (this.gateOpen && !this.plates.some((pl) => pl.s.scaleY < 1)) {
      const before = Math.ceil(this.gateT / 1000);
      this.gateT -= dt;
      if (Math.ceil(this.gateT / 1000) < before) sfx('tick');
      if (this.gateT <= 0) {
        const pc = Math.floor(b.center.x / TILE);
        if (this.gateCells.some(({ c }) => c === pc)) this.gateT = 200;
        else {
          this.gateOpen = false; sfx('gate');
          this.gateCells.forEach(({ c, r }) => {
            const t = this.layer.putTileAt(2, c, r, true);
            t.setCollision(true);
            this.layer.calculateFacesAt(c, r);
          });
        }
      }
    }

    // loose tiles
    if (alive && onGround) {
      const c = Math.floor(b.center.x / TILE), r = Math.floor((b.bottom + 4) / TILE);
      const t = this.layer.getTileAt(c, r);
      const key = `${c},${r}`;
      if (t && t.index === 1 && !this.looseT.has(key)) { this.looseT.set(key, 380); this.dust(c * TILE + 15, r * TILE + 2, 3); }
    }
    for (const [key, left] of this.looseT) {
      if (left === null) continue;
      const n = left - dt;
      if (n <= 0) {
        const [c, r] = key.split(',').map(Number);
        this.removeTile(c, r); sfx('crumble');
        this.looseT.set(key, null);
      } else this.looseT.set(key, n);
    }

    // diya pickups
    for (const pk of this.pickups) {
      if (pk.taken || !alive) continue;
      if (Math.abs(p.x - pk.x) < 20 && Math.abs(p.y - pk.y) < 30) {
        pk.taken = true; pk.s.destroy();
        this.hp = Math.min(5, this.hp + 1); sfx('pickup');
        this.spark(pk.x, pk.y, 0xffd27a);
      }
    }

    // riddle statue
    if (this.statue) {
      const st = this.statue;
      const near = alive && !st.used && Math.abs(p.x - st.x) < 44 && Math.abs(b.bottom - st.y) < 50;
      st.hint.setVisible(near);
      if (near && JD(this.keys.E)) this.openRiddle();
    }

    // exit
    if (this.exit && alive && onGround && Math.abs(p.x - this.exit.x) < 16 && Math.abs(b.bottom - this.exit.y) < 10) {
      if (this.enemies.some((e) => e.state !== 'dead')) {
        if (!this.sealMsg || time - this.sealMsg > 2500) {
          this.sealMsg = time; sfx('bad');
          this.banner('The way is sealed', 'The dwarpal still stands.', 900);
        }
      } else {
        sfx('ok');
        this.goFloor(this.floor + 1);
      }
    }

    // rising water
    if (this.L.water) {
      if (this.waterDelay > 0) this.waterDelay -= dt;
      else if (alive) this.waterY -= this.waterSpeed * dt / 1000;
      this.water.y = this.waterY; this.waterTop.y = this.waterY + Math.sin(time / 300) * 1.5;
      if (alive && b.top + 12 > this.waterY) {
        this.drownT += dt;
        if (this.drownT > 1300) this.die('The water took you.');
      } else this.drownT = 0;
    }
  }

  // ---------------------------------------------------------------- riddles
  openRiddle() {
    const R = RIDDLES[this.floor];
    const add = (o) => { o.setScrollFactor(0).setDepth(200); return o; };
    const objs = [];
    objs.push(add(this.add.rectangle(480, 270, 960, 540, 0x0a0603, 0.6)));
    objs.push(add(this.add.rectangle(480, 262, 700, 330, 0x21160b, 0.96).setStrokeStyle(3, 0xd6a64a)));
    objs.push(add(this.add.image(180, 130, 'statue').setScale(1.3)));
    objs.push(add(this.add.text(480, 122, 'The statue speaks', { fontFamily: FONT, fontSize: '20px', color: '#d6a64a', fontStyle: 'italic' }).setOrigin(0.5)));
    objs.push(add(this.add.text(480, 148, R.q, { fontFamily: FONT, fontSize: '23px', color: '#fff0c9', align: 'center', wordWrap: { width: 620 }, lineSpacing: 6 }).setOrigin(0.5, 0)));
    const opts = R.options.map((o, i) => add(this.add.text(480, 292 + i * 36, `${i + 1}   ${o}`, { fontFamily: FONT, fontSize: '24px', color: '#ffd27a' }).setOrigin(0.5)));
    objs.push(...opts);
    const foot = add(this.add.text(480, 408, 'Press 1, 2 or 3      Esc to walk away', { fontFamily: FONT, fontSize: '15px', color: '#b79b6b' }).setOrigin(0.5));
    objs.push(foot);
    this.dialog = { R, objs, opts, foot, done: false };
    this.statue.hint.setVisible(false);
    this.physics.world.pause();
  }

  updateDialog() {
    const K = this.keys, d = this.dialog;
    if (d.done) return;
    if (JD(K.ESC)) return this.closeDialog();
    const pick = JD(K.ONE) ? 0 : JD(K.TWO) ? 1 : JD(K.THREE) ? 2 : -1;
    if (pick < 0) return;
    d.done = true;
    this.statue.used = true;
    const ok = pick === d.R.answer;
    d.opts.forEach((t, i) => t.setColor(i === d.R.answer ? '#9be28a' : i === pick ? '#ff7a5c' : '#6d5a3a'));
    d.foot.setText(ok ? this.L.boon : 'Wrong. The stone keeps its secret.').setFontSize(20).setColor(ok ? '#9be28a' : '#ff9a7a');
    sfx(ok ? 'ok' : 'bad');
    this.time.delayedCall(1700, () => { this.closeDialog(); if (ok) this.grantBoon(); });
  }

  closeDialog() {
    this.dialog.objs.forEach((o) => o.destroy());
    this.dialog = null;
    this.physics.world.resume();
  }

  grantBoon() {
    this.statue.s.setTint(0xffe7a8);
    this.cameras.main.shake(300, 0.006);
    sfx('crumble');
    this.layer.forEachTile((t) => { if (t.index === 3) this.removeTile(t.x, t.y); });
    if (this.L.water) this.waterSpeed *= 0.5;
  }

  // ---------------------------------------------------------------- ending
  victory() {
    if (this.won) return;
    this.won = true;
    sfx('win');
    const k = this.L.kund;
    const x0 = k.c0 * TILE, w = (k.c1 - k.c0 + 1) * TILE, yb = (k.r + 1) * TILE;
    const water = this.add.rectangle(x0, yb, w, TILE - 3, 0x2f95d8, 0.78).setOrigin(0, 1).setDepth(6).setScale(1, 0.02);
    this.tweens.add({ targets: water, scaleY: 1, duration: 3200, ease: 'Sine.out' });
    this.tweens.add({ targets: this.mask, alpha: 0.2, duration: 3000 });
    this.time.addEvent({
      delay: 90, repeat: 60, callback: () => {
        const x = x0 + Math.random() * w;
        const d = this.add.image(x, yb - 4, 'dot').setTint(0xbfe6ff).setDepth(9);
        this.tweens.add({ targets: d, y: yb - 60 - Math.random() * 120, alpha: 0, duration: 1100, onComplete: () => d.destroy() });
      },
    });
    const s = Math.ceil(this.timeLeft / 1000);
    this.time.delayedCall(3400, () => this.endCard('The water returns to the vav.',
      `Diya left: ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}\n\nPress R to descend again`));
  }
}

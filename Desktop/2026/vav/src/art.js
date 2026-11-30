// All art is drawn in code onto canvas textures. No image files.
const T = 30;

function rng(seed) {
  let s = seed >>> 0;
  return () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296;
}

function canvas(scene, key, w, h, draw) {
  if (scene.textures.exists(key)) return;
  const t = scene.textures.createCanvas(key, w, h);
  draw(t.context, w, h);
  t.refresh();
}

const line = (ctx, x1, y1, x2, y2, w, col) => {
  ctx.strokeStyle = col; ctx.lineWidth = w; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
};
const circle = (ctx, x, y, r, col) => {
  ctx.fillStyle = col; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
};

function stone(ctx, ox, r, base = '#c9a36b') {
  ctx.fillStyle = base; ctx.fillRect(ox, 0, T, T);
  for (let i = 0; i < 26; i++) {
    ctx.fillStyle = r() < 0.5 ? 'rgba(255,240,200,.12)' : 'rgba(70,40,10,.12)';
    ctx.fillRect(ox + r() * 28, r() * 28, 2, 2);
  }
  ctx.fillStyle = 'rgba(255,236,190,.4)'; ctx.fillRect(ox, 0, T, 3);
  ctx.fillStyle = 'rgba(60,35,10,.35)'; ctx.fillRect(ox, 27, T, 3); ctx.fillRect(ox + 29, 0, 1, T);
  ctx.strokeStyle = 'rgba(90,55,20,.3)'; ctx.lineWidth = 1; ctx.strokeRect(ox + 4.5, 7.5, 21, 15);
}

function drawTiles(ctx) {
  const r = rng(11);
  // 0 stone
  stone(ctx, 0, r);
  // 1 loose: cracked
  stone(ctx, 30, r, '#c39c66');
  line(ctx, 36, 2, 44, 14, 1.2, 'rgba(50,25,5,.7)'); line(ctx, 44, 14, 40, 28, 1.2, 'rgba(50,25,5,.7)');
  line(ctx, 44, 14, 55, 19, 1.2, 'rgba(50,25,5,.7)');
  // 2 gate: bronze bars
  for (let i = 0; i < 4; i++) {
    const x = 60 + 4 + i * 7.3;
    ctx.fillStyle = '#5c3d17'; ctx.fillRect(x, 0, 4, T);
    ctx.fillStyle = '#b98a3a'; ctx.fillRect(x, 0, 1.5, T);
  }
  ctx.fillStyle = '#7a5220'; ctx.fillRect(60, 12, T, 4);
  // 3 shortcut wall: carved lotus
  stone(ctx, 90, r, '#c08f5c');
  ctx.strokeStyle = 'rgba(80,35,10,.75)'; ctx.lineWidth = 1.2;
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    ctx.beginPath(); ctx.ellipse(105 + Math.cos(a) * 6, 15 + Math.sin(a) * 6, 5, 2.4, a, 0, Math.PI * 2); ctx.stroke();
  }
  circle(ctx, 105, 15, 2.5, '#e9b949');
  // 4 elephant ledge
  stone(ctx, 120, r, '#d2ad76');
  ctx.fillStyle = 'rgba(95,58,22,.6)';
  ctx.beginPath(); ctx.ellipse(134, 15, 8, 7, 0, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(127, 13, 4, 6, -0.2, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(95,58,22,.75)'; ctx.lineWidth = 3; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(140, 17); ctx.quadraticCurveTo(145, 24, 141, 27); ctx.stroke();
  line(ctx, 139, 20, 143, 21, 1.5, 'rgba(255,240,210,.8)');
  circle(ctx, 136, 13, 1, 'rgba(255,240,210,.9)');
}

function drawHero(ctx, pose) {
  const skin = '#b9773f', kurta = '#f3ead6', dhoti = '#e3c88e', sash = '#b3261e', turban = '#e8862a';
  const P = {
    idle: { legs: [[21, 47], [27, 47]], arms: [[19, 30], [29, 30]] },
    run0: { legs: [[15, 45], [32, 43]], arms: [[31, 25], [17, 27]] },
    run1: { legs: [[25, 47], [21, 42]], arms: [[20, 28], [28, 28]] },
    jump: { legs: [[16, 42], [31, 40]], arms: [[15, 13], [33, 15]] },
    hang: { legs: [[22, 47], [26, 47]], arms: [[29, 3], [33, 3]] },
    strike: { legs: [[17, 47], [32, 47]], arms: [[19, 29], [36, 21]], sword: [36, 21, 47, 17] },
    block: { legs: [[19, 47], [29, 47]], arms: [[19, 29], [33, 22]], sword: [33, 28, 35, 5] },
  }[pose];
  line(ctx, 24, 19, P.arms[0][0], P.arms[0][1], 4, '#9c6233');
  if (!P.sword) line(ctx, 21, 31, 15, 41, 2.5, '#5a3a1c');
  P.legs.forEach(([x, y]) => { line(ctx, 24, 33, x, y, 5, dhoti); line(ctx, x - 1, y, x + 3, y, 3, '#5a3a1c'); });
  ctx.fillStyle = kurta; ctx.fillRect(18, 15, 12, 20);
  ctx.fillStyle = 'rgba(120,90,50,.25)'; ctx.fillRect(18, 15, 3, 20);
  ctx.fillStyle = sash; ctx.fillRect(18, 28, 12, 3);
  circle(ctx, 24, 10, 5, skin);
  ctx.fillStyle = turban;
  ctx.beginPath(); ctx.arc(24, 8, 6.2, Math.PI, 0); ctx.fill();
  ctx.fillRect(17.8, 6.5, 12.4, 3);
  circle(ctx, 19, 5, 2.6, turban);
  circle(ctx, 27, 10, 0.9, '#2a1708');
  line(ctx, 24, 19, P.arms[1][0], P.arms[1][1], 4, skin);
  if (P.sword) {
    const [x1, y1, x2, y2] = P.sword;
    line(ctx, x1, y1, x2, y2, 3.4, '#5b6066');
    line(ctx, x1, y1, x2, y2, 2, '#e6eaee');
    circle(ctx, x1, y1, 2.2, '#e9b949');
  }
}

function drawDwarpal(ctx, pose) {
  const st = '#a08a66', dk = '#6b573a', lt = '#c9b48c';
  const awake = pose !== 'dormant';
  const A = {
    dormant: null,
    ready: { hand: [41, 36], w: [41, 36, 50, 22] },
    tele: { hand: [40, 14], w: [40, 14, 44, 1] },
    strike: { hand: [43, 30], w: [43, 30, 52, 31] },
    block: { hand: [41, 34], w: [42, 42, 42, 9] },
  }[pose];
  if (awake) line(ctx, 15, 25, 13, 38, 6, dk);
  ctx.fillStyle = st; ctx.fillRect(17, 46, 8, 18); ctx.fillRect(27, 46, 8, 18);
  ctx.fillStyle = dk; ctx.fillRect(15, 61, 12, 3); ctx.fillRect(26, 61, 12, 3);
  ctx.fillRect(15, 42, 22, 6);
  ctx.fillStyle = st;
  ctx.beginPath(); ctx.moveTo(13, 22); ctx.lineTo(39, 22); ctx.lineTo(36, 43); ctx.lineTo(16, 43); ctx.closePath(); ctx.fill();
  ctx.fillStyle = lt; ctx.fillRect(15, 22, 22, 3);
  ctx.fillStyle = 'rgba(50,35,15,.3)'; ctx.fillRect(13, 22, 5, 21);
  ctx.fillStyle = st; ctx.fillRect(19, 9, 14, 13);
  ctx.fillStyle = dk;
  ctx.beginPath(); ctx.moveTo(17, 10); ctx.lineTo(35, 10); ctx.lineTo(26, 0); ctx.closePath(); ctx.fill();
  ctx.fillStyle = lt; ctx.fillRect(18, 9, 16, 2);
  ctx.fillStyle = awake ? '#ffb347' : '#3a2c18';
  ctx.fillRect(22, 14, 3, 2); ctx.fillRect(28, 14, 3, 2);
  ctx.fillStyle = dk; ctx.fillRect(23, 18, 6, 1.5);
  if (!awake) {
    line(ctx, 14, 27, 34, 36, 5, dk); line(ctx, 38, 27, 18, 36, 5, dk);
  } else {
    line(ctx, 37, 25, A.hand[0], A.hand[1], 6, st);
    const [x1, y1, x2, y2] = A.w;
    line(ctx, x1, y1, x2, y2, 5.5, '#4d4a44');
    line(ctx, x1, y1, x2, y2, 3.5, '#d8d2c4');
    circle(ctx, x1, y1, 3, '#b98a3a');
  }
}

function flame(ctx, x, y, s) {
  const g = ctx.createRadialGradient(x, y - 4 * s, 1, x, y - 5 * s, 9 * s);
  g.addColorStop(0, '#fff6c8'); g.addColorStop(0.45, '#ffb23e'); g.addColorStop(1, 'rgba(230,80,20,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(x, y - 14 * s);
  ctx.bezierCurveTo(x + 6 * s, y - 6 * s, x + 4 * s, y, x, y);
  ctx.bezierCurveTo(x - 4 * s, y, x - 6 * s, y - 6 * s, x, y - 14 * s);
  ctx.fill();
}

function bowl(ctx, x, y, w) {
  ctx.fillStyle = '#b5532a';
  ctx.beginPath(); ctx.ellipse(x, y, w, w * 0.55, 0, 0, Math.PI); ctx.fill();
  ctx.fillStyle = '#7d3518'; ctx.fillRect(x - w, y - 1, w * 2, 2);
  ctx.fillStyle = '#d9763f'; ctx.fillRect(x - w + 2, y + 1, w * 0.6, 1.5);
}

function mask(scene, key, r0, r1, col, a) {
  canvas(scene, key, 960, 540, (ctx) => {
    const g = ctx.createRadialGradient(480, 270, r0, 480, 270, r1);
    g.addColorStop(0, `rgba(${col},0)`);
    g.addColorStop(1, `rgba(${col},${a})`);
    ctx.fillStyle = g; ctx.fillRect(0, 0, 960, 540);
  });
}

export function makeArt(scene) {
  canvas(scene, 'tiles', 180, 30, drawTiles);
  ['idle', 'run0', 'run1', 'jump', 'hang', 'strike', 'block'].forEach((p) =>
    canvas(scene, 'hero_' + p, 48, 48, (ctx) => drawHero(ctx, p)));
  ['dormant', 'ready', 'tele', 'strike', 'block'].forEach((p) =>
    canvas(scene, 'dw_' + p, 52, 64, (ctx) => drawDwarpal(ctx, p)));

  canvas(scene, 'spike', 30, 30, (ctx) => {
    for (let i = 0; i < 4; i++) {
      const x = 2 + i * 7;
      ctx.fillStyle = '#8d9499';
      ctx.beginPath(); ctx.moveTo(x, 30); ctx.lineTo(x + 3, 2); ctx.lineTo(x + 6, 30); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#e4e8ea';
      ctx.beginPath(); ctx.moveTo(x, 30); ctx.lineTo(x + 3, 2); ctx.lineTo(x + 3, 30); ctx.closePath(); ctx.fill();
    }
  });
  canvas(scene, 'bladearm', 44, 116, (ctx) => {
    ctx.fillStyle = '#4a3a22'; ctx.fillRect(20, 0, 4, 92);
    circle(ctx, 22, 4, 5, '#7a5220');
    ctx.fillStyle = '#dfe4e8';
    ctx.beginPath(); ctx.arc(22, 88, 21, 0.15, Math.PI - 0.15); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#8d9499';
    ctx.beginPath(); ctx.arc(22, 88, 12, 0.15, Math.PI - 0.15); ctx.closePath(); ctx.fill();
  });
  canvas(scene, 'plate', 30, 6, (ctx) => {
    ctx.fillStyle = '#7a5220'; ctx.fillRect(2, 1, 26, 5);
    ctx.fillStyle = '#d6a64a'; ctx.fillRect(2, 1, 26, 2);
  });
  canvas(scene, 'diya', 24, 28, (ctx) => { flame(ctx, 12, 19, 1); bowl(ctx, 12, 19, 9); });
  canvas(scene, 'diya_off', 24, 28, (ctx) => { ctx.globalAlpha = 0.45; bowl(ctx, 12, 19, 9); });
  canvas(scene, 'bigbowl', 44, 22, (ctx) => bowl(ctx, 22, 6, 18));
  canvas(scene, 'flame', 40, 48, (ctx) => flame(ctx, 20, 46, 2.6));
  canvas(scene, 'glow', 160, 160, (ctx) => {
    const g = ctx.createRadialGradient(80, 80, 4, 80, 80, 80);
    g.addColorStop(0, 'rgba(255,190,90,.55)'); g.addColorStop(1, 'rgba(255,150,40,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, 160, 160);
  });
  canvas(scene, 'dot', 6, 6, (ctx) => circle(ctx, 3, 3, 3, '#ffffff'));
  canvas(scene, 'spark', 28, 28, (ctx) => {
    ctx.strokeStyle = '#fff3b0'; ctx.lineWidth = 2;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      ctx.beginPath(); ctx.moveTo(14 + Math.cos(a) * 3, 14 + Math.sin(a) * 3);
      ctx.lineTo(14 + Math.cos(a) * 13, 14 + Math.sin(a) * 13); ctx.stroke();
    }
  });
  canvas(scene, 'statue', 36, 62, (ctx) => {
    ctx.fillStyle = '#3d2a14';
    ctx.beginPath(); ctx.moveTo(2, 62); ctx.lineTo(2, 20); ctx.quadraticCurveTo(18, -8, 34, 20); ctx.lineTo(34, 62); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#dcbb84';
    ctx.beginPath(); ctx.ellipse(18, 56, 13, 5, 0, 0, Math.PI * 2); ctx.fill();   // lotus base
    ctx.beginPath(); ctx.moveTo(8, 54); ctx.lineTo(28, 54); ctx.lineTo(24, 30); ctx.lineTo(12, 30); ctx.closePath(); ctx.fill();
    circle(ctx, 18, 24, 6, '#dcbb84');
    ctx.fillStyle = '#b8935a';
    ctx.beginPath(); ctx.moveTo(12, 20); ctx.lineTo(24, 20); ctx.lineTo(18, 10); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#3d2a14'; ctx.fillRect(15, 23, 2, 1.5); ctx.fillRect(19, 23, 2, 1.5);
    line(ctx, 11, 44, 25, 44, 3, '#b8935a');
  });
  canvas(scene, 'exit', 44, 62, (ctx) => {
    ctx.fillStyle = '#e0b565';
    ctx.beginPath(); ctx.moveTo(0, 62); ctx.lineTo(0, 22); ctx.quadraticCurveTo(22, -10, 44, 22); ctx.lineTo(44, 62); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#120b05';
    ctx.beginPath(); ctx.moveTo(5, 62); ctx.lineTo(5, 24); ctx.quadraticCurveTo(22, -2, 39, 24); ctx.lineTo(39, 62); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#5c4424';
    for (let i = 0; i < 4; i++) ctx.fillRect(7 + i * 5, 58 - i * 4 + 0, 32 - i * 5, 4);
  });

  mask(scene, 'mask_dark', 16, 64, '4,3,2', 0.985);
  mask(scene, 'mask_soft', 90, 260, '10,6,2', 0.34);
}

export function makeBg(scene, key, w, h, pal, opts = {}) {
  canvas(scene, key, w, h, (ctx) => {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, pal[0]); g.addColorStop(1, pal[1]);
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);

    // masonry courses
    ctx.strokeStyle = 'rgba(40,22,5,.2)'; ctx.lineWidth = 1;
    for (let y = 0; y < h; y += 30) {
      ctx.beginPath(); ctx.moveTo(0, y + 0.5); ctx.lineTo(w, y + 0.5); ctx.stroke();
      for (let x = ((y / 30) % 2) * 30; x < w; x += 60) {
        ctx.beginPath(); ctx.moveTo(x + 0.5, y); ctx.lineTo(x + 0.5, y + 30); ctx.stroke();
      }
    }
    // arched niches between pillars
    for (let y = 96; y < h - 60; y += 180) {
      for (let x = 90; x < w; x += 180) {
        ctx.fillStyle = 'rgba(25,14,4,.5)';
        ctx.beginPath(); ctx.moveTo(x - 30, y + 96); ctx.lineTo(x - 30, y + 34);
        ctx.quadraticCurveTo(x, y - 14, x + 30, y + 34); ctx.lineTo(x + 30, y + 96); ctx.closePath(); ctx.fill();
        ctx.strokeStyle = 'rgba(255,225,170,.22)'; ctx.lineWidth = 2; ctx.stroke();
        // jali lattice
        ctx.strokeStyle = 'rgba(255,225,170,.1)'; ctx.lineWidth = 1;
        for (let i = -20; i <= 20; i += 10) {
          ctx.beginPath(); ctx.moveTo(x + i, y + 40); ctx.lineTo(x + i, y + 94); ctx.stroke();
        }
      }
    }
    // pillars
    for (let x = 0; x <= w; x += 180) {
      const pg = ctx.createLinearGradient(x - 18, 0, x + 18, 0);
      pg.addColorStop(0, 'rgba(50,28,8,.55)'); pg.addColorStop(0.5, 'rgba(255,230,180,.28)'); pg.addColorStop(1, 'rgba(50,28,8,.55)');
      ctx.fillStyle = pg; ctx.fillRect(x - 18, 0, 36, h);
      for (let y = 60; y < h; y += 180) {
        ctx.fillStyle = 'rgba(60,34,10,.55)';
        ctx.beginPath(); ctx.moveTo(x - 34, y); ctx.lineTo(x + 34, y); ctx.lineTo(x + 18, y + 26); ctx.lineTo(x - 18, y + 26); ctx.closePath(); ctx.fill();
        ctx.fillStyle = 'rgba(255,230,180,.25)'; ctx.fillRect(x - 22, y + 96, 44, 5);
      }
    }
    // carved friezes
    for (let y = 44; y < h; y += 180) {
      ctx.fillStyle = 'rgba(60,35,10,.45)'; ctx.fillRect(0, y, w, 16);
      ctx.fillStyle = 'rgba(255,228,170,.3)';
      for (let x = 10; x < w; x += 20) {
        ctx.beginPath(); ctx.moveTo(x, y + 2); ctx.lineTo(x + 6, y + 8); ctx.lineTo(x, y + 14); ctx.lineTo(x - 6, y + 8); ctx.closePath(); ctx.fill();
      }
    }
    ctx.fillStyle = `rgba(18,9,2,${opts.dim ?? 0.42})`; ctx.fillRect(0, 0, w, h);

    if (opts.sky) {
      ctx.globalCompositeOperation = 'lighter';
      const sg = ctx.createLinearGradient(0, 0, 0, h);
      sg.addColorStop(0, 'rgba(255,236,190,.38)'); sg.addColorStop(1, 'rgba(255,220,150,0)');
      ctx.fillStyle = sg;
      ctx.beginPath(); ctx.moveTo(w * 0.36, 0); ctx.lineTo(w * 0.64, 0); ctx.lineTo(w * 0.82, h); ctx.lineTo(w * 0.3, h); ctx.closePath(); ctx.fill();
      ctx.globalCompositeOperation = 'source-over';
    }
  });
}

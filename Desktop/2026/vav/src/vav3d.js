// Vav in 3D: descend five storeys of a hand-built Adalaj before the diya burns out.
import * as THREE from 'three';
import { buildAdalaj, HALF_W, STOREY, SPAN } from './adalaj3d.js';
import { makeFigure } from './hero3d.js';
import { RIDDLES } from './riddles.js';
import { sfx } from './sfx.js';

const Q = new URLSearchParams(location.search);
const $ = (id) => document.getElementById(id);
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const TOTAL = 10 * 60;                       // seconds on the diya
const HURT_FALL = 3.3, DEATH_FALL = 7.5;
const NAMES = ['Entrance Pavilion', 'Elephant Gallery', 'The Dark Floor', 'Rising Water', 'The Kund'];
const ROMAN = ['I', 'II', 'III', 'IV', 'V'];

// ------------------------------------------------------------------ renderer, world, light
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const SKY = new THREE.Color(0xcfd6d8), FOGC = new THREE.Color(0x8f8a7c), BLACK = new THREE.Color(0x050403);
scene.background = SKY.clone();
scene.fog = new THREE.Fog(FOGC.clone(), 30, 120);
const camera = new THREE.PerspectiveCamera(58, innerWidth / innerHeight, 0.1, 240);

const world = buildAdalaj(scene);
const boxes = world.boxes, box = world.box, LD = world.landings;

const hemi = new THREE.HemisphereLight(0xe9eef2, 0x6a5f4c, 0.95); scene.add(hemi);
const sun = new THREE.DirectionalLight(0xfff0d2, 2.6);
sun.position.set(14, 44, -30); sun.target.position.set(0, -10, -48);
sun.castShadow = true; sun.shadow.mapSize.set(4096, 4096);
Object.assign(sun.shadow.camera, { left: -62, right: 62, top: 62, bottom: -62, near: 1, far: 130 });
sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.05;
scene.add(sun, sun.target);
const wellGlow = new THREE.PointLight(0x5fc4e8, 6, 18); wellGlow.position.copy(world.wellCenter).add(V(0, 0.4, 0)); scene.add(wellGlow);
world.water.position.y = -5 * STOREY - 3.2;          // the well starts almost dry

// ------------------------------------------------------------------ small builders
const bronze = new THREE.MeshStandardMaterial({ color: 0x8a6226, metalness: 0.7, roughness: 0.45 });
const steel = new THREE.MeshStandardMaterial({ color: 0xcfd4d8, metalness: 0.9, roughness: 0.3 });
const gold = new THREE.MeshStandardMaterial({ color: 0xd9b25a, metalness: 0.6, roughness: 0.4, emissive: 0x2a1a00 });

function makeGate(z, y) {
  const g = new THREE.Group();
  for (let x = -HALF_W + 0.3; x <= HALF_W - 0.25; x += 0.55) {
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 3.1, 8), bronze);
    bar.position.set(x, 1.55, 0); bar.castShadow = true; g.add(bar);
  }
  for (const h of [0.5, 2.7]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(HALF_W * 2, 0.09, 0.09), bronze); rail.position.y = h; g.add(rail);
  }
  g.position.set(0, y, z); scene.add(g);
  const rec = { min: [-HALF_W, y, z - 0.14], max: [HALF_W, y + 3.3, z + 0.14] };
  boxes.push(rec);
  return { g, rec, y, open: false, lift: 0 };
}
function setGate(gate, open) {
  if (gate.open === open) return;
  gate.open = open; gate.rec.off = open; sfx('gate');
}

function makeSpikes(x0, x1, z0, z1, y, always = false) {
  const g = new THREE.Group();
  const geo = new THREE.ConeGeometry(0.07, 0.6, 6);
  for (let x = x0 + 0.2; x < x1; x += 0.36) for (let z = z0 + 0.18; z < z1; z += 0.34) {
    const c = new THREE.Mesh(geo, steel); c.position.set(x, 0.3, z); c.castShadow = true; g.add(c);
  }
  g.position.y = y - (always ? 0 : 0.62); scene.add(g);
  if (!always) {
    const slit = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, z1 - z0), new THREE.MeshBasicMaterial({ color: 0x1c140c, transparent: true, opacity: 0.55 }));
    slit.rotation.x = -Math.PI / 2; slit.position.set((x0 + x1) / 2, y + 0.012, (z0 + z1) / 2); scene.add(slit);
  }
  return { g, x0, x1, z0, z1, y, always, up: always ? 1 : 0 };
}

function makeBlade(z, pivotY, phase) {
  const g = new THREE.Group();
  const len = 2.75;
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, len - 0.3, 6), bronze); rod.position.y = -(len - 0.3) / 2;
  const blade = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 0.03, 20, 1, false, 0, Math.PI), steel);
  blade.rotation.x = Math.PI / 2; blade.rotation.z = Math.PI / 2; blade.position.y = -len + 0.45; blade.castShadow = true;
  g.add(rod, blade); g.position.set(0, pivotY, z); scene.add(g);
  return { g, z, pivotY, len, phase };
}

function makeStatue(x, y, z) {
  const g = new THREE.Group();
  const part = (geo, yy) => { const m = new THREE.Mesh(geo, gold); m.position.y = yy; m.castShadow = true; g.add(m); return m; };
  part(new THREE.BoxGeometry(0.9, 0.5, 0.9), 0.25);
  part(new THREE.CylinderGeometry(0.42, 0.5, 0.18, 12), 0.59);
  part(new THREE.CylinderGeometry(0.2, 0.36, 0.7, 12), 1.03);
  part(new THREE.SphereGeometry(0.19, 14, 10), 1.52);
  part(new THREE.ConeGeometry(0.16, 0.3, 10), 1.82);
  const l = new THREE.PointLight(0xffc870, 9, 9); l.position.y = 1.6; g.add(l);
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.3, 3.2, 12, 1, true),
    new THREE.MeshBasicMaterial({ color: 0xffd98a, transparent: true, opacity: 0.35, side: THREE.DoubleSide, depthWrite: false }));
  beam.position.y = 3.4; g.add(beam);
  g.scale.setScalar(1.35); g.position.set(x, y, z); scene.add(g);
  boxes.push({ min: [x - 0.62, y, z - 0.62], max: [x + 0.62, y + 2.6, z + 0.62] });
  return { g, pos: V(x, y, z), used: false, light: l, beam, called: false };
}

const pickups = [];
function makeDiya(x, y, z) {
  const g = new THREE.Group();
  const bowl = new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xb5532a, roughness: 0.8 }));
  const fl = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 8), new THREE.MeshBasicMaterial({ color: 0xffd27a })); fl.position.y = 0.05; fl.scale.y = 1.6;
  const l = new THREE.PointLight(0xffb060, 3, 4); l.position.y = 0.2;
  g.add(bowl, fl, l); g.position.set(x, y + 0.75, z); scene.add(g);
  pickups.push({ g, pos: V(x, y, z), taken: false });
}

// ------------------------------------------------------------------ the five storeys
const y1 = LD[0].y, y2 = LD[1].y, y3 = LD[2].y, y4 = LD[3].y, y5 = LD[4].y;

// I. Entrance pavilion: a loose slab over broken steps, and a wall to climb
const loose = [];
const addLoose = (x0, yTop, z0, x1, z1) => { const r = box(x0, yTop - 0.16, z0, x1, yTop, z1, 'floor'); r.loose = true; r.t = null; r.home = r.mesh.position.y; loose.push(r); };
addLoose(-HALF_W, -1.5, -4, HALF_W, -3);
const climbWall = box(-HALF_W, y1, -11.5, HALF_W, y1 + 1.7, -10.5, 'block');
box(2.3, y1, -15.5, HALF_W, y1 + 1.6, -14.3, 'carved');
makeDiya(2.95, y1 + 1.6, -14.9);

// II. Elephant gallery: spikes, a plate on a ledge, a timed gate, the first dwarpal
const spikes = [makeSpikes(-HALF_W, HALF_W, -28.6, -27.6, y2)];
box(-HALF_W, y2, -30.4, -2.3, y2 + 1.8, -29.2, 'carved');
const plate = { pos: V(-2.95, y2 + 1.8, -29.8), mesh: new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.07, 0.8), bronze), down: false };
plate.mesh.position.copy(plate.pos).add(V(0, 0.035, 0)); scene.add(plate.mesh);
const plateGate = makeGate(-31.85, y2); let plateT = 0, plateForever = false;
const exit2 = makeGate(LD[1].zb + 0.14, y2);

// III. The dark floor: spikes, two blades, loose tiles over a spiked pit
spikes.push(makeSpikes(-HALF_W, HALF_W, -46.3, -45.5, y3));
spikes.push(makeSpikes(-2.4, HALF_W, -52.8, -51.2, y3 - 2.4, true));
const blades = [makeBlade(-47.6, y3 + 3.55, 0), makeBlade(-50.2, y3 + 3.55, 1.7)];
for (let i = 0; i < 6; i++) for (let j = 0; j < 2; j++) addLoose(-HALF_W + i * 1.2, y3, -52.0 - j * 0.8, -HALF_W + (i + 1) * 1.2, -51.2 - j * 0.8);
let lampsLit = false;

// IV. Rising water in the cistern, then the second dwarpal
const cistern = { z0: -62, z1: -56, floor: y3 - 8.4, top: y4 - 0.25, y: y3 - 8.4, active: false, speed: 0.3 };
const cisternWater = new THREE.Mesh(new THREE.PlaneGeometry(HALF_W * 2, 6),
  new THREE.MeshStandardMaterial({ color: 0x2a86c4, emissive: 0x08304a, transparent: true, opacity: 0.72, roughness: 0.1, metalness: 0.3 }));
cisternWater.rotation.x = -Math.PI / 2; cisternWater.position.set(0, cistern.y - 0.05, -59); cisternWater.visible = false; scene.add(cisternWater);
const exit4 = makeGate(LD[3].zb + 0.14, y4);

// V. The kund: the great dwarpal before the well
const statues = [makeStatue(2.3, 0, 1.6), makeStatue(2.3, y1, -16.2), makeStatue(2.3, y2, -34.3), makeStatue(2.3, y3, -53.4), makeStatue(2.3, y4, -70.4)];
const CHECK = [V(0, 0, 5), V(0, y1, -17), V(0, y2, -35.2), V(0, y3, -53.5), V(0, y4, -71.2)];

// ------------------------------------------------------------------ figures
$('loading').textContent = 'Carving the dwarpals…';
const hero = await makeFigure('hero');
scene.add(hero.group);
const diya = new THREE.PointLight(0xffb060, 3, 16, 1.3);
scene.add(diya);

const enemies = [];
async function addEnemy(storey, z, boss = false) {
  const scale = boss ? 1.45 : 1.18;
  const fig = await makeFigure('stone', scale);
  const L = LD[storey - 1];
  const e = {
    fig, boss, storey, pos: V(0, L.y, z), home: V(0, L.y, z), zMin: L.zb + 0.9, zMax: boss ? L.za - 1 : z + 2.2,
    state: 'dormant', t: 0, cool: 0.4, combo: false, face: 0, flash: 0, blockShow: 0,
    hp: boss ? 7 : 3, maxHp: boss ? 7 : 3, speed: boss ? 2.3 : 1.7, tele: boss ? 0.45 : 0.6, blockChance: boss ? 0.5 : 0.35,
    reach: boss ? 1.25 : 1.0,
  };
  fig.group.position.copy(e.pos); scene.add(fig.group);
  enemies.push(e);
  return e;
}
await addEnemy(2, -33.9);
await addEnemy(4, -68.5);
const boss = await addEnemy(5, -86, true);

// ------------------------------------------------------------------ input
const keys = {}, pressed = {};
addEventListener('keydown', (e) => {
  if (!keys[e.code]) pressed[e.code] = true;
  keys[e.code] = true;
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
});
addEventListener('keyup', (e) => { keys[e.code] = false; });
const tap = (...codes) => codes.some((c) => pressed[c]);
const held = (...codes) => codes.some((c) => keys[c]);
let yaw = Number(Q.get('yaw') ?? 0), pitch = Number(Q.get('pitch') ?? 0.36), drag = false;
addEventListener('mousedown', () => { drag = true; });
addEventListener('mouseup', () => { drag = false; });
let fpv = Q.get('view') !== 'tp', look = 0;         // first person by default; V switches
addEventListener('click', () => { if (fpv && document.pointerLockElement !== renderer.domElement) renderer.domElement.requestPointerLock?.(); });
addEventListener('mousemove', (e) => {
  if (fpv) {
    if (document.pointerLockElement !== renderer.domElement && !drag) return;
    yaw -= e.movementX * 0.0026;
    look = Math.min(1.3, Math.max(-1.3, look - e.movementY * 0.0026));
    return;
  }
  if (!drag) return;
  yaw -= e.movementX * 0.005;
  pitch = Math.min(1.0, Math.max(-0.1, pitch + e.movementY * 0.004));
});
addEventListener('resize', () => { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); });

// ------------------------------------------------------------------ player state and physics
const R = 0.28, H = 1.75, RUN = 5.2, WALK = 1.8, JUMP = 7.2, GRAV = 20, GRAV_FALL = 30, STEP = 0.45, EYE = 1.62;
const P = {
  pos: V(Number(Q.get('x') ?? 0), Number(Q.get('y') ?? 0), Number(Q.get('z') ?? 5)), vel: V(0, 0, 0),
  grounded: false, facing: Math.PI, hp: 3, invuln: 0, stun: 0, grabCd: 0, peak: null,
  coyote: 1, jbuf: 0, visY: Number(Q.get('y') ?? 0), bob: 0, dip: 0,
  shake: 0, mode: 'normal', hang: null, hangT: 0, climb: null, strikeT: 0, struck: true, blocking: false, drown: 0, dead: false,
};
const god = Q.get('god') === '1';
let storey = 1, timeLeft = TOTAL, started = false, over = false, won = false, dialog = null, checkpoint = 0;

const overlap = (b, x, y, z) => !b.off && x + R > b.min[0] && x - R < b.max[0] && z + R > b.min[2] && z - R < b.max[2]
  && y < b.max[1] - 0.001 && y + H > b.min[1];
const blockedAt = (x, y, z) => boxes.some((b) => overlap(b, x, y, z));
const supportAt = (x, z, y) => boxes.some((b) => !b.off && x > b.min[0] && x < b.max[0] && z > b.min[2] && z < b.max[2] && b.max[1] > y - 0.55 && b.max[1] < y + 0.06);

function moveAxis(axis, d) {
  const p = P.pos;
  p[axis] += d;
  const i = axis === 'x' ? 0 : 2;
  for (const b of boxes) {
    if (!overlap(b, p.x, p.y, p.z)) continue;
    const up = b.max[1] - p.y;
    if (up <= STEP && P.vel.y <= 0.01) { p.y = b.max[1]; continue; }
    p[axis] = d > 0 ? b.min[i] - R : b.max[i] + R;
  }
}

const fwd = () => V(Math.sin(P.facing), 0, Math.cos(P.facing));

function tryGrab() {
  const p = P.pos, f = fwd();
  for (const b of boxes) {
    if (b.off || b.loose) continue;
    const top = b.max[1], reach = top - p.y;
    if (reach < 1.0 || reach > 2.3) continue;
    let face = null;
    if (f.z < -0.45 && p.x > b.min[0] + 0.05 && p.x < b.max[0] - 0.05 && Math.abs(p.z - R - b.max[2]) < 0.2) face = { axis: 'z', sign: -1, at: b.max[2] };
    else if (f.z > 0.45 && p.x > b.min[0] + 0.05 && p.x < b.max[0] - 0.05 && Math.abs(p.z + R - b.min[2]) < 0.2) face = { axis: 'z', sign: 1, at: b.min[2] };
    else if (f.x < -0.45 && p.z > b.min[2] + 0.05 && p.z < b.max[2] - 0.05 && Math.abs(p.x - R - b.max[0]) < 0.2) face = { axis: 'x', sign: -1, at: b.max[0] };
    else if (f.x > 0.45 && p.z > b.min[2] + 0.05 && p.z < b.max[2] - 0.05 && Math.abs(p.x + R - b.min[0]) < 0.2) face = { axis: 'x', sign: 1, at: b.min[0] };
    if (!face) continue;
    const tx = face.axis === 'x' ? face.at + face.sign * 0.42 : p.x, tz = face.axis === 'z' ? face.at + face.sign * 0.42 : p.z;
    if (blockedAt(tx, top + 0.02, tz)) continue;
    enterHang(face, top, tx, tz);
    return true;
  }
  return false;
}

function enterHang(face, top, tx, tz) {
  const p = P.pos;
  P.mode = 'hang'; P.hangT = 0; P.vel.set(0, 0, 0); P.peak = null;
  P.hang = { top, tx, tz };
  p[face.axis] = face.at - face.sign * (R + 0.02);
  p.y = top - 1.98;
  P.facing = face.axis === 'z' ? (face.sign > 0 ? 0 : Math.PI) : (face.sign > 0 ? Math.PI / 2 : -Math.PI / 2);
  sfx('grab');
}

// C at an edge: turn, lower yourself and hang from it
function tryHangDrop() {
  const p = P.pos, f = fwd();
  const ax = Math.abs(f.x) > Math.abs(f.z) ? 'x' : 'z', sg = Math.sign(ax === 'x' ? f.x : f.z);
  const ahead = p.clone(); ahead[ax] += sg * 0.6;
  if (supportAt(ahead.x, ahead.z, p.y)) return false;
  const b = boxes.find((q) => !q.off && !q.loose && p.x > q.min[0] && p.x < q.max[0] && p.z > q.min[2] && p.z < q.max[2] && Math.abs(q.max[1] - p.y) < 0.03);
  if (!b) return false;
  const i = ax === 'x' ? 0 : 2;
  const at = sg > 0 ? b.max[i] : b.min[i];
  const hx = ax === 'x' ? at + sg * (R + 0.02) : p.x, hz = ax === 'z' ? at + sg * (R + 0.02) : p.z;
  if (blockedAt(hx, b.max[1] - 1.98, hz)) return false;
  p.x = hx; p.z = hz;
  enterHang({ axis: ax, sign: -sg, at }, b.max[1], ax === 'x' ? at - sg * 0.42 : p.x, ax === 'z' ? at - sg * 0.42 : p.z);
  return true;
}

function hurt(n, from) {
  if (P.invuln > 0 || P.dead || won || god) return;
  if (P.mode === 'hang') { P.mode = 'normal'; P.grabCd = 0.5; }
  P.hp -= n; P.invuln = 1.0; sfx('hurt'); flashRed();
  if (from) {
    const d = P.pos.clone().sub(from); d.y = 0; d.normalize();
    P.vel.x = d.x * 4.5; P.vel.z = d.z * 4.5; P.vel.y = 3.2; P.stun = 0.3; P.grounded = false;
  }
  if (P.hp <= 0) die('Your last diya has gone out.');
}

function die(msg) {
  if (P.dead || god) return;
  P.dead = true; P.hp = 0; sfx('die');
  banner(msg, 'The vav lets you try again.', 1400);
  setTimeout(respawn, 1700);
}

function respawn() {
  if (over) return;
  P.pos.copy(CHECK[checkpoint]); P.vel.set(0, 0, 0);
  Object.assign(P, { hp: 3, dead: false, mode: 'normal', invuln: 1.2, stun: 0, peak: null, drown: 0, strikeT: 0 });
  for (const r of loose) { r.off = false; r.t = null; r.mesh.visible = true; r.mesh.position.y = r.home; }
  cistern.active = false; cistern.y = cistern.floor; cisternWater.visible = false;
  for (const e of enemies) if (e.state !== 'dead') { e.state = 'dormant'; e.pos.copy(e.home); e.hp = e.maxHp; }
}

function updatePlayer(dt) {
  const p = P.pos, v = P.vel;
  P.invuln = Math.max(0, P.invuln - dt); P.grabCd = Math.max(0, P.grabCd - dt); P.stun = Math.max(0, P.stun - dt);
  hero.pose = null;
  if (P.dead) { hero.play('Idle'); return; }

  if (P.mode === 'climb') {
    const c = P.climb; c.t += dt / 0.38;
    const k = Math.min(1, c.t);
    p.y = c.from.y + (c.to.y - c.from.y) * Math.min(1, k * 1.6);
    p.x = c.from.x + (c.to.x - c.from.x) * Math.max(0, (k - 0.4) / 0.6);
    p.z = c.from.z + (c.to.z - c.from.z) * Math.max(0, (k - 0.4) / 0.6);
    if (k >= 1) { P.mode = 'normal'; v.set(0, 0, 0); P.grounded = true; }
    hero.play('Walk');
    return;
  }
  if (P.mode === 'hang') {
    P.hangT += dt;
    const up = V(0.0, 1, 0).add(fwd().multiplyScalar(0.28)).normalize();
    hero.pose = { arm: up, larm: up };
    hero.play('Idle');
    if (P.hangT > 0.22 && held('KeyW', 'ArrowUp', 'Space')) {
      P.mode = 'climb'; P.climb = { t: 0, from: p.clone(), to: V(P.hang.tx, P.hang.top, P.hang.tz) };
    } else if (P.hangT > 0.22 && (tap('KeyS', 'ArrowDown', 'KeyC'))) {
      P.mode = 'normal'; P.grabCd = 0.5; P.peak = p.y;
    }
    return;
  }

  const f = (held('KeyW', 'ArrowUp') ? 1 : 0) - (held('KeyS', 'ArrowDown') ? 1 : 0);
  const s = (held('KeyD', 'ArrowRight') ? 1 : 0) - (held('KeyA', 'ArrowLeft') ? 1 : 0);
  if (!fpv && keys.KeyQ) yaw += 1.8 * dt;
  if (!fpv && keys.KeyE && !nearStatue()) yaw -= 1.8 * dt;
  const careful = held('ShiftLeft', 'ShiftRight');
  let dx = s * Math.cos(yaw) - f * Math.sin(yaw), dz = -s * Math.sin(yaw) - f * Math.cos(yaw);
  const len = Math.hypot(dx, dz); let moving = len > 0 && P.stun <= 0;
  if (moving) { dx /= len; dz /= len; }

  // sword
  P.blocking = false;
  const foe = nearestFoe(3.2);
  if (P.strikeT > 0) {
    P.strikeT -= dt; moving = false;
    const k = 1 - Math.max(0, P.strikeT) / 0.32, fw = fwd(), rt = V(-fw.z, 0, fw.x);
    const a = V(0, 0, 0).addScaledVector(fw, 0.25 + k * 0.9).addScaledVector(V(0, 1, 0), 1 - k * 1.45).addScaledVector(rt, 0.3 - k * 0.5).normalize();
    hero.pose = { arm: a };
    if (!P.struck && P.strikeT < 0.17) { P.struck = true; playerStrike(); }
  } else if (P.grounded && P.stun <= 0 && tap('KeyJ', 'KeyX')) {
    P.strikeT = 0.32; P.struck = false; sfx('swing');
    if (foe && !fpv) P.facing = Math.atan2(foe.pos.x - p.x, foe.pos.z - p.z);
    moving = false;
  } else if (P.grounded && P.stun <= 0 && held('KeyK', 'KeyZ')) {
    P.blocking = true; moving = false;
    if (foe && !fpv) P.facing = Math.atan2(foe.pos.x - p.x, foe.pos.z - p.z);
    const fw = fwd(), rt = V(-fw.z, 0, fw.x);
    hero.pose = { arm: V(0, 0.05, 0).addScaledVector(fw, 0.9).addScaledVector(rt, 0.25).normalize(), fore: V(0, 1, 0).addScaledVector(fw, 0.25).addScaledVector(rt, -0.55).normalize() };
  }

  const sp = careful ? WALK : RUN;
  if (P.stun <= 0) {
    const k = Math.min(1, (P.grounded ? 14 : 3.5) * dt);
    v.x += ((moving ? dx * sp : 0) - v.x) * k;
    v.z += ((moving ? dz * sp : 0) - v.z) * k;
  }
  if (fpv) P.facing = yaw + Math.PI; else if (moving) P.facing = Math.atan2(dx, dz);
  // careful steps never walk off an edge
  if (careful && P.grounded && moving && !supportAt(p.x + dx * 0.4, p.z + dz * 0.4, p.y)) { v.x = 0; v.z = 0; }
  // jump: buffered press, a little coyote time, and a short hop if Space is let go early
  if (tap('Space')) P.jbuf = 0.14;
  P.jbuf = Math.max(0, P.jbuf - dt);
  P.coyote = P.grounded ? 0 : P.coyote + dt;
  let jumped = false;
  if (P.stun <= 0 && P.strikeT <= 0 && !P.blocking) {
    if (P.jbuf > 0 && P.coyote < 0.12) { v.y = JUMP; P.grounded = false; P.coyote = 1; P.jbuf = 0; jumped = true; sfx('jump'); }
    else if (P.grounded && tap('KeyC') && tryHangDrop()) return;
  }
  if (v.y > 2.5 && !held('Space')) v.y -= 26 * dt;
  v.y -= (v.y > 0 ? GRAV : GRAV_FALL) * dt;
  moveAxis('x', v.x * dt);
  moveAxis('z', v.z * dt);
  const prevY = p.y, wasGrounded = P.grounded;
  p.y += v.y * dt;
  P.grounded = false;
  for (const b of boxes) {
    if (!overlap(b, p.x, p.y, p.z)) continue;
    if (v.y <= 0 && prevY >= b.max[1] - 0.06) {
      p.y = b.max[1]; v.y = 0; P.grounded = true;
      if (b.loose && b.t === null) { b.t = 0.42; }
    } else if (v.y > 0) { p.y = b.min[1] - H; v.y = 0; }
  }
  // stay glued to the ground when walking down steps instead of hopping off each one
  if (!P.grounded && wasGrounded && !jumped && v.y <= 0) {
    let best = -Infinity, bb = null;
    for (const b of boxes) {
      if (b.off || p.x + R <= b.min[0] || p.x - R >= b.max[0] || p.z + R <= b.min[2] || p.z - R >= b.max[2]) continue;
      if (b.max[1] <= prevY + 0.01 && b.max[1] >= prevY - 0.45 && b.max[1] > best) { best = b.max[1]; bb = b; }
    }
    if (bb) { p.y = best; v.y = 0; P.grounded = true; if (bb.loose && bb.t === null) bb.t = 0.42; }
  }
  // falls
  if (P.grounded) {
    if (P.peak !== null) {
      const fall = P.peak - p.y; P.peak = null;
      if (fall > 0.4) P.dip = Math.min(0.24, fall * 0.07);
      const wet = cistern.active && p.y < cistern.y;
      if (!wet && fall > DEATH_FALL) return die('The fall was too great.');
      if (!wet && fall > HURT_FALL) hurt(1, null);
    }
  } else {
    P.peak = P.peak === null ? p.y : Math.max(P.peak, p.y);
    if (wasGrounded && v.y <= 0) P.peak = prevY;
    if (v.y < 1.5 && P.grabCd <= 0 && P.stun <= 0 && !held('KeyS', 'ArrowDown') && tryGrab()) return;
  }
  if (p.y < -29.5) die('The dark below took you.');

  const speed = Math.hypot(v.x, v.z);
  hero.play(speed > 2.6 ? 'Run' : speed > 0.3 ? 'Walk' : 'Idle');
  hero.actions.Run.timeScale = P.grounded ? 1 : 0.35;
}

// ------------------------------------------------------------------ dwarpals
function nearestFoe(range) {
  let best = null, bd = range;
  for (const e of enemies) {
    if (e.state === 'dead' || e.state === 'dormant') continue;
    const d = Math.hypot(e.pos.x - P.pos.x, e.pos.z - P.pos.z);
    if (d < bd && Math.abs(e.pos.y - P.pos.y) < 1.5) { bd = d; best = e; }
  }
  return best;
}

const hitLight = new THREE.PointLight(0xffe0a0, 0, 7); scene.add(hitLight);
function hitFx(e, color, power) {
  hitLight.color.setHex(color); hitLight.intensity = power;
  hitLight.position.set((e.pos.x + P.pos.x) / 2, e.pos.y + 1.4, (e.pos.z + P.pos.z) / 2);
  P.shake = 0.12;
}
function playerStrike() {
  const f = fwd();
  let any = false;
  for (const e of enemies) {
    if (e.state === 'dead') continue;
    const dx = e.pos.x - P.pos.x, dz = e.pos.z - P.pos.z, d = Math.hypot(dx, dz);
    if (Math.abs(e.pos.y - P.pos.y) > 1.5 || (dx * f.x + dz * f.z) / (d || 1) < 0.3) continue;
    if (d > 2.0 + (e.boss ? 0.3 : 0)) { if (d < 4.5 && e.state !== 'dormant') { toast('Too far. Step closer.', '#e8cfa0'); any = true; } continue; }
    any = true;
    if (e.state === 'dormant' || e.state === 'waking') { sfx('clang'); toast('Cold stone. It has not woken yet.', '#e8cfa0'); continue; }
    if (e.state === 'ready' && Math.random() < e.blockChance) {
      e.blockShow = 0.3; sfx('clang'); hitFx(e, 0xbfd8ff, 12);
      toast('Blocked! Wait for his swing, block with K, then strike.', '#bfd8ff');
      continue;
    }
    e.hp -= 1; e.flash = 0.22; sfx('hit'); hitFx(e, 0xffb060, 30);
    e.pos.x += (dx / (d || 1)) * 0.35; e.pos.z += (dz / (d || 1)) * 0.35;
    toast(e.hp > 0 ? `Hit! ${e.hp} to go` : 'The dwarpal crumbles!', '#ffd27a');
    if (e.hp <= 0) killEnemy(e);
  }
  return any;
}

function killEnemy(e) {
  e.state = 'dead'; e.t = 0; sfx('crumble');
  if (e.boss) setTimeout(victory, 1200);
}

function updateEnemies(dt) {
  const p = P.pos;
  for (const e of enemies) {
    const g = e.fig.group;
    if (e.state === 'dead') {
      if (e.t < 1) { e.t += dt / 0.9; g.position.y = e.pos.y - e.t * 2.2; g.rotation.x = e.t * 0.5; if (e.t >= 1) g.visible = false; }
      continue;
    }
    const dx = p.x - e.pos.x, dz = p.z - e.pos.z, d = Math.hypot(dx, dz) || 0.001;
    const level = Math.abs(p.y - e.pos.y) < 1.4;
    const alive = !P.dead && !won;
    const gap = d - 0.62;
    e.cool = Math.max(0, e.cool - dt); e.flash = Math.max(0, e.flash - dt); e.blockShow = Math.max(0, e.blockShow - dt);
    const toward = Math.atan2(dx, dz);
    if (['ready', 'recover', 'stagger', 'waking'].includes(e.state)) {
      let dr = toward - e.face; dr = Math.atan2(Math.sin(dr), Math.cos(dr)); e.face += dr * Math.min(1, 8 * dt);
    }
    const fw = V(Math.sin(e.face), 0, Math.cos(e.face)), rt = V(-fw.z, 0, fw.x);
    let moving = false; e.fig.pose = null;
    const POSE = {
      tele: { arm: V(0, 1, 0).addScaledVector(fw, 0.2).addScaledVector(rt, 0.25).normalize() },
      strike: { arm: V(0, -0.25, 0).addScaledVector(fw, 1).normalize() },
      block: { arm: V(0, 0.1, 0).addScaledVector(fw, 0.9).normalize(), fore: V(0, 1, 0).addScaledVector(rt, -0.5).normalize() },
    };
    switch (e.state) {
      case 'dormant':
        e.face = Math.PI;                                  // facing back up the steps
        if (alive && level && p.z < e.zMax + 0.6 && d < 8) { e.state = 'waking'; e.t = 0.8; sfx('wake'); banner(e.boss ? 'The great dwarpal wakes' : 'A dwarpal wakes', 'J strike · K block. Block his blow, then strike.', 1700); }
        break;
      case 'waking': e.t -= dt; if (e.t <= 0) e.state = 'ready'; break;
      case 'ready':
        if (alive && level && d < 12) {
          if (gap > 0.4) {
            e.pos.x += (dx / d) * e.speed * dt; e.pos.z += (dz / d) * e.speed * dt; moving = true;
          } else if (e.cool <= 0) { e.state = 'tele'; e.t = e.tele; }
        }
        break;
      case 'tele':
        e.fig.pose = POSE.tele; e.t -= dt;
        if (e.t <= 0) {
          e.state = 'strike'; e.t = 0.2; sfx('swing');
          const inFront = (dx * fw.x + dz * fw.z) / d > 0.3;
          if (alive && level && inFront && gap < e.reach) {
            const pf = fwd();
            if (P.blocking && (pf.x * -dx + pf.z * -dz) / d > 0.3) { sfx('clang'); e.state = 'stagger'; e.t = 1.0; hitFx(e, 0xbfd8ff, 14); toast('Parried! Strike now (J).', '#9be28a'); }
            else hurt(1, e.pos);
          }
        }
        break;
      case 'strike':
        e.fig.pose = POSE.strike; e.t -= dt;
        if (e.t <= 0) {
          if (e.boss && !e.combo && Math.random() < 0.4) { e.combo = true; e.state = 'tele'; e.t = 0.28; }
          else { e.combo = false; e.state = 'recover'; e.t = e.boss ? 0.4 : 0.5; }
        }
        break;
      case 'recover': e.t -= dt; if (e.t <= 0) { e.state = 'ready'; e.cool = (e.boss ? 0.3 : 0.45) + Math.random() * 0.45; } break;
      case 'stagger': e.t -= dt; if (e.t <= 0) { e.state = 'ready'; e.cool = 0.3; } break;
      default: break;
    }
    if (e.blockShow > 0) e.fig.pose = POSE.block;
    e.pos.x = Math.min(0.95, Math.max(-0.95, e.pos.x));
    e.pos.z = Math.min(e.boss ? LD[4].za - 1 : LD[e.storey - 1].za - 5.4, Math.max(e.zMin, e.pos.z));
    // keep the two bodies apart
    if (alive && level && d < 0.72 && e.state !== 'dormant') {
      const push = 0.72 - d;
      moveAxis('x', (dx / d) * push); moveAxis('z', (dz / d) * push);
    }
    g.position.copy(e.pos); g.rotation.y = e.face + Math.PI;
    e.fig.play(moving ? 'Walk' : 'Idle');
    if (e.fig.eyes) e.fig.eyes.emissive.setHex(e.state === 'dormant' ? 0x000000 : e.state === 'tele' ? 0xff3a10 : e.state === 'stagger' ? 0x3050ff : 0xffa030);
    g.traverse((o) => { if (o.isMesh && o.material && o.material.color && o.material.roughness === 1) o.material.emissive.setHex(e.flash > 0 ? 0xffffff : 0x000000); });
    e.fig.update(dt);
  }
}

// ------------------------------------------------------------------ traps, plate, water, pickups, statues
function nearStatue() {
  return statues.find((st) => !st.used && Math.hypot(st.pos.x - P.pos.x, st.pos.z - P.pos.z) < 3.2 && Math.abs(st.pos.y - P.pos.y) < 1.5) || null;
}

function updateWorld(dt, t) {
  const p = P.pos;
  for (const sp of spikes) {
    if (!sp.always) {
      const near = !P.dead && p.x > sp.x0 - 0.5 && p.x < sp.x1 + 0.5 && p.z > sp.z0 - 1.5 && p.z < sp.z1 + 1.5 && Math.abs(p.y - sp.y) < 1.6;
      sp.up = Math.min(1, Math.max(0, sp.up + (near ? dt / 0.12 : -dt / 0.7)));
      sp.g.position.y = sp.y - 0.62 + sp.up * 0.62;
    }
    if (sp.up > 0.6 && p.x > sp.x0 && p.x < sp.x1 && p.z > sp.z0 - 0.1 && p.z < sp.z1 + 0.1 && p.y < sp.y + 0.4 && p.y > sp.y - 0.3) {
      const safe = !sp.always && P.grounded && held('ShiftLeft', 'ShiftRight');
      if (!safe) hurt(1, V(p.x, p.y, (sp.z0 + sp.z1) / 2 - Math.cos(P.facing) * 0.6));
    }
  }
  for (const b of blades) {
    const a = Math.sin(t * 2.1 + b.phase) * 1.05;
    b.g.rotation.z = a;
    if (Math.abs(p.z - b.z) < 0.5) {
      for (const k of [0.72, 0.95]) {
        const bx = Math.sin(a) * b.len * k, by = b.pivotY - Math.cos(a) * b.len * k;
        if (Math.abs(bx - p.x) < 0.6 && by > p.y - 0.1 && by < p.y + H) { hurt(1, V(bx, p.y, b.z)); break; }
      }
    }
  }
  for (const r of loose) {
    if (r.t === null || r.off) { if (r.off && r.mesh.visible) { r.mesh.position.y -= 9 * dt; if (r.mesh.position.y < r.home - 6) r.mesh.visible = false; } continue; }
    r.t -= dt; r.mesh.position.y = r.home + Math.sin(t * 60) * 0.015;
    if (r.t <= 0) { r.off = true; sfx('crumble'); }
  }
  // plate and timed gate
  const onPlate = !P.dead && P.grounded && Math.hypot(p.x - plate.pos.x, p.z - plate.pos.z) < 0.6 && Math.abs(p.y - plate.pos.y) < 0.3;
  plate.mesh.position.y = plate.pos.y + (onPlate ? 0.005 : 0.035);
  if (onPlate) { setGate(plateGate, true); plateT = 7; }
  else if (plateGate.open && !plateForever) {
    const before = Math.ceil(plateT); plateT -= dt;
    if (Math.ceil(plateT) < before && plateT > 0) sfx('tick');
    if (plateT <= 0 && Math.abs(p.z - plateGate.g.position.z) > 0.7) setGate(plateGate, false);
  }
  setGate(exit2, enemies[0].state === 'dead');
  setGate(exit4, enemies[1].state === 'dead');
  for (const g of [plateGate, exit2, exit4]) {
    g.lift += ((g.open ? 1 : 0) - g.lift) * Math.min(1, 6 * dt);
    g.g.position.y = g.y + g.lift * 3.25;
  }
  // rising water in the cistern
  if (!cistern.active && !P.dead && p.z < cistern.z1 - 0.3 && p.z > cistern.z0 && p.y < y3 - 5) { cistern.active = true; cisternWater.visible = true; banner('The water is rising', 'Climb!', 1300); }
  if (cistern.active) {
    cistern.y = Math.min(cistern.top, cistern.y + cistern.speed * dt);
    cisternWater.position.y = cistern.y + Math.sin(t * 2) * 0.02;
    const inPit = p.z < cistern.z1 && p.z > cistern.z0;
    if (!P.dead && inPit && cistern.y > p.y + 1.5) { P.drown += dt; if (P.drown > 1.5) die('The water took you.'); } else P.drown = 0;
  }
  for (const k of pickups) {
    if (k.taken) continue;
    k.g.rotation.y += dt * 1.5;
    if (!P.dead && Math.hypot(p.x - k.pos.x, p.z - k.pos.z) < 0.9 && Math.abs(p.y - k.pos.y) < 1.2) { k.taken = true; k.g.visible = false; P.hp = Math.min(5, P.hp + 1); sfx('pickup'); }
  }
  const st = nearStatue();
  if (st && tap('KeyE')) openRiddle(st);
  for (const q of statues) {
    q.beam.visible = !q.used; q.beam.material.opacity = 0.28 + 0.12 * Math.sin(t * 3);
    if (!q.used && !q.called && !P.dead && Math.hypot(q.pos.x - p.x, q.pos.z - p.z) < 7 && Math.abs(q.pos.y - p.y) < 1.5) {
      q.called = true; banner('A golden statue calls', 'Walk up to it and press E to hear its riddle.', 2600);
    }
  }

  // storey, checkpoints and light
  const s = Math.min(5, Math.max(1, Math.floor(-p.z / SPAN) + 1));
  if (s !== storey && !P.dead) {
    storey = s; checkpoint = Math.max(checkpoint, s - 1);
    banner(`${ROMAN[s - 1]} · ${NAMES[s - 1]}`, ['The water is gone. Go down.', 'Stone elephants hold the ledges.', 'Your diya shows only what is near.', 'The stairs are gone. Something stirs below.', 'The great dwarpal guards the dry well.'][s - 1], 2200);
  }
  const zs = -2 * SPAN, ze = -3 * SPAN;                    // the dark floor
  let dk = Math.min(1, Math.max(0, (zs - p.z) / 4)) * Math.min(1, Math.max(0, (p.z - (ze - 3)) / 4));
  if (lampsLit) dk *= 0.55;
  const depth = Math.min(1, -p.y / 20);
  sun.intensity = 2.6 * (1 - dk);
  hemi.intensity = (1.0 - 0.12 * depth) * (1 - 0.86 * dk);
  scene.background.copy(SKY).lerp(BLACK, dk);
  scene.fog.color.copy(FOGC).lerp(BLACK, dk);
  scene.fog.near = 30 - 25 * dk; scene.fog.far = 120 - 96 * dk;
  diya.intensity = (2.5 + depth * 6 + dk * 7) * (0.92 + 0.08 * Math.sin(t * 13));
}

// ------------------------------------------------------------------ riddles
function openRiddle(st) {
  const idx = statues.indexOf(st), Rd = RIDDLES[idx];
  dialog = { st, Rd, idx, done: false };
  document.exitPointerLock?.();
  $('dq').textContent = Rd.q;
  $('dopts').innerHTML = Rd.options.map((o, i) => `<div id="opt${i}"><b>${i + 1}</b> &nbsp; ${o}</div>`).join('');
  $('dfoot').textContent = 'Press 1, 2 or 3 · Esc to walk away';
  $('dfoot').style.color = '#b79b6b';
  $('dialog').style.display = 'flex';
}
const BOONS = [
  ['The wall sinks into the floor.', () => { climbWall.off = true; climbWall.mesh.visible = false; }],
  ['The gate will stay open.', () => { plateForever = true; setGate(plateGate, true); }],
  ['Lamps wake along the dark floor.', () => { lampsLit = true; }],
  ['The statue holds back the water.', () => { cistern.speed = 0.15; }],
  ['Two diyas appear behind you.', () => { makeDiya(-2.6, y5, -81.6); makeDiya(-2.6, y5, -83.0); }],
];
function updateDialog() {
  if (dialog.done) return;
  if (tap('Escape')) { $('dialog').style.display = 'none'; dialog = null; return; }
  const pick = tap('Digit1') ? 0 : tap('Digit2') ? 1 : tap('Digit3') ? 2 : -1;
  if (pick < 0) return;
  dialog.done = true; dialog.st.used = true; dialog.st.light.intensity = 1;
  const ok = pick === dialog.Rd.answer, idx = dialog.idx;
  dialog.Rd.options.forEach((_, i) => { $('opt' + i).style.color = i === dialog.Rd.answer ? '#9be28a' : i === pick ? '#ff7a5c' : '#6d5a3a'; });
  $('dfoot').textContent = ok ? BOONS[idx][0] : 'Wrong. The stone keeps its secret.';
  $('dfoot').style.color = ok ? '#9be28a' : '#ff9a7a';
  sfx(ok ? 'ok' : 'bad');
  setTimeout(() => { $('dialog').style.display = 'none'; dialog = null; if (ok) BOONS[idx][1](); }, 1800);
}

// ------------------------------------------------------------------ hud and endings
let bannerTimer = null;
function banner(title, sub, ms) {
  $('btitle').textContent = title; $('bsub').textContent = sub || '';
  $('banner').style.opacity = 1;
  clearTimeout(bannerTimer); bannerTimer = setTimeout(() => { $('banner').style.opacity = 0; }, ms);
}
let toastTimer = null;
function toast(text, color) {
  const el = $('toast'); el.textContent = text; el.style.color = color; el.style.opacity = 1;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => { el.style.opacity = 0; }, 1300);
}
function flashRed() { const f = $('flash'); f.style.opacity = 0.45; setTimeout(() => { f.style.opacity = 0; }, 120); }

function hintFor() {
  const p = P.pos;
  if (P.mode === 'hang') return 'W: climb up · S: let go';
  const st = nearStatue(); if (st) return 'Press E: hear the statue\'s riddle';
  if (nearestFoe(6)) return 'J: strike · hold K: block. When his eyes turn red he swings: block, then strike';
  if (p.z > 0.4) return 'Run down the steps. Space leaps the broken ones';
  if (p.z > -6.6 && p.z < -2.8 && p.y < -4) return 'Jump at the lower lip to grab it, then W to climb out';
  if (p.z > -10.4 && p.z < -8 && !climbWall.off) return 'Jump at the wall to grab its top · W climbs';
  if (p.z > -14 && p.z < -11.5) return 'C at an edge: hang from it · Shift: careful steps';
  if (p.z > -27.5 && p.z < -26) return 'Hold Shift to step safely through spikes, or leap them';
  if (p.z > -31.7 && p.z < -28.7 && !plateGate.open) return 'The plate on the elephant ledge opens the gate, for a moment';
  if (p.z > -47 && p.z < -44) return 'Watch the blades. Do not stop on cracked tiles';
  if (cistern.active && p.z < cistern.z1 && p.z > cistern.z0) return 'Jump at each riser to grab it · W climbs';
  return '';
}

function updateHud() {
  let h = '';
  for (let i = 0; i < Math.max(3, P.hp); i++) h += `<span class="${i < P.hp ? 'on' : 'off'}">🪔</span>`;
  $('hp').innerHTML = h;
  const s = Math.max(0, Math.ceil(timeLeft));
  $('timer').textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  $('timer').style.color = s <= 60 ? '#ff6a4a' : '#ffe2a0';
  $('storey').textContent = `${ROMAN[storey - 1]} · ${NAMES[storey - 1]}`;
  $('hint').textContent = hintFor();
  const b = $('boss'), foe = nearestFoe(14);
  if (foe) { b.style.display = 'block'; $('bossfill').style.width = `${100 * foe.hp / foe.maxHp}%`; $('bossname').textContent = foe.boss ? 'The great dwarpal' : 'Dwarpal'; } else b.style.display = 'none';
  hitLight.intensity *= 0.8;
}

function card(title, body) { $('ctitle').textContent = title; $('cbody').innerHTML = body; $('card').style.display = 'flex'; }
function gameOver() { over = true; sfx('die'); card('The diya has burnt out.', 'The vav stays dry tonight.<br><br>Press R to begin again'); }
function victory() {
  if (won) return; won = true; sfx('win');
  const s = Math.ceil(timeLeft);
  setTimeout(() => card('The water returns to the vav.', `Diya left: ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}<br><br>Press R to descend again`), 4200);
}

// ------------------------------------------------------------------ camera and loop
const camPos = V(P.pos.x, P.pos.y + 3, P.pos.z + 6);
scene.add(camera);
// first-person hands: the talwar on the right, the diya on the left
const vm = new THREE.Group(); camera.add(vm);
const onTop = (m, order) => { m.material.depthTest = false; m.renderOrder = order; return m; };
const vmSword = new THREE.Group();
const vmBlade = onTop(new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.86, 0.014), new THREE.MeshStandardMaterial({ color: 0xdfe4e8, metalness: 0.9, roughness: 0.25 })), 998); vmBlade.position.y = 0.52;
const vmGuard = onTop(new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.035, 0.05), new THREE.MeshStandardMaterial({ color: 0xd6a64a, metalness: 0.8, roughness: 0.3 })), 999); vmGuard.position.y = 0.09;
const vmGrip = onTop(new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.16, 8), new THREE.MeshStandardMaterial({ color: 0x4a2f16, roughness: 0.8 })), 999);
vmSword.add(vmBlade, vmGuard, vmGrip); vmSword.scale.setScalar(0.8); vm.add(vmSword);
const vmDiya = new THREE.Group();
vmDiya.add(onTop(new THREE.Mesh(new THREE.SphereGeometry(0.075, 12, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xb5532a, roughness: 0.8, emissive: 0x3a1206 })), 998));
const vmFlame = onTop(new THREE.Mesh(new THREE.SphereGeometry(0.028, 8, 8), new THREE.MeshBasicMaterial({ color: 0xffd27a })), 999); vmFlame.position.y = 0.03; vmFlame.scale.y = 1.7;
vmDiya.add(vmFlame); vmDiya.scale.setScalar(0.6); vmDiya.position.set(-0.44, -0.36, -0.72); vm.add(vmDiya);

function setView(first) {
  fpv = first;
  if (!fpv) document.exitPointerLock?.();
  camera.fov = fpv ? 74 : 58; camera.updateProjectionMatrix();
}
setView(fpv);

function cam(dt, t) {
  const p = P.pos, dist = Number(Q.get('dist') ?? 5.4);
  // smooth the height so stair steps do not jolt the view
  P.visY += (p.y - P.visY) * Math.min(1, 16 * dt);
  P.visY = Math.min(p.y + 0.35, Math.max(p.y - 0.35, P.visY));
  P.dip = Math.max(0, P.dip - dt * 1.3);
  const speed = Math.hypot(P.vel.x, P.vel.z);
  if (P.grounded && speed > 0.5) P.bob += dt * speed * 2.1;
  const bob = Math.sin(P.bob) * 0.035 * Math.min(1, speed / RUN);
  vm.visible = fpv && !P.dead && P.mode === 'normal';
  if (fpv) {
    camera.position.set(p.x, P.visY + (P.dead ? 0.5 : EYE) + bob - P.dip, p.z);
    camera.rotation.order = 'YXZ';
    P.shake = Math.max(0, P.shake - dt);
    camera.rotation.set(look + (Math.random() - 0.5) * P.shake * 0.5, yaw + (Math.random() - 0.5) * P.shake * 0.5, P.dead ? 1.0 : 0);
    // sword hand
    const sw = vmSword, lerp = (a, b, k) => a + (b - a) * k;
    if (P.strikeT > 0) {
      const k = 1 - P.strikeT / 0.32;
      sw.position.set(lerp(0.36, -0.05, k), lerp(-0.2, -0.36, k), -0.6);
      sw.rotation.set(lerp(0.35, -1.75, k), 0, lerp(-0.7, 0.75, k));
    } else if (P.blocking) {
      sw.position.set(0.3, -0.22, -0.55); sw.rotation.set(-0.15, 0, 1.3);
    } else {
      sw.position.set(0.44, -0.5 + bob * 0.6, -0.66); sw.rotation.set(-0.55, 0, -0.3);
    }
    vmFlame.scale.y = 1.7 + Math.sin(t * 14) * 0.25;
    vmDiya.position.y = -0.36 - bob * 0.6;
    return;
  }
  const want = V(p.x + Math.sin(yaw) * Math.cos(pitch) * dist, P.visY + 1.6 + Math.sin(pitch) * dist, p.z + Math.cos(yaw) * Math.cos(pitch) * dist);
  if (p.y < -0.5) want.x = Math.min(HALF_W - 0.45, Math.max(-HALF_W + 0.45, want.x));
  camPos.lerp(want, Math.min(1, 7 * dt));
  camera.position.copy(camPos);
  camera.lookAt(p.x, P.visY + 1.35, p.z);
}

const clock = new THREE.Clock();
function frame() {
  const dt = Math.min(0.033, clock.getDelta()), t = clock.elapsedTime;
  if (tap('KeyR') && started) location.reload();
  if (tap('KeyV')) setView(!fpv);
  if (!started) {
    if (tap('Space', 'Enter')) { started = true; $('intro').style.display = 'none'; sfx('ok'); banner(`I · ${NAMES[0]}`, 'The water is gone. Go down.', 2400); }
  } else if (dialog) updateDialog();
  else if (!over) {
    if (!won && !P.dead) { timeLeft -= dt; if (timeLeft <= 0) gameOver(); }
    updatePlayer(dt);
    updateEnemies(dt);
    updateWorld(dt, t);
    if (won) {
      world.water.position.y = Math.min(-5 * STOREY - 0.5, world.water.position.y + dt * 0.7);
      wellGlow.intensity = Math.min(60, wellGlow.intensity + dt * 14);
      hemi.intensity = Math.min(1.2, hemi.intensity + dt * 0.2);
    }
  }
  hero.group.position.set(P.pos.x, P.visY, P.pos.z);
  { const f = fwd(); diya.position.set(P.pos.x + f.x * 0.45, P.visY + 1.3, P.pos.z + f.z * 0.45); }
  let dr = P.facing + Math.PI - hero.group.rotation.y; dr = Math.atan2(Math.sin(dr), Math.cos(dr));
  hero.group.rotation.y += dr * Math.min(1, 16 * dt);
  hero.group.rotation.z = P.dead ? 1.4 : 0;
  hero.group.visible = !fpv && !(P.invuln > 0 && !P.dead && Math.floor(t * 14) % 2);
  hero.update(dt);
  updateHud();
  cam(dt, t);
  renderer.render(scene, camera);
  for (const k of Object.keys(pressed)) delete pressed[k];
  requestAnimationFrame(frame);
}
$('loading').style.display = 'none';
if (Q.get('skip')) { started = true; $('intro').style.display = 'none'; }
frame();
window.__s3 = { P, setView, pos: P.pos, keys, enemies, cistern, get storey() { return storey; }, get won() { return won; } };
window.__ready = true;

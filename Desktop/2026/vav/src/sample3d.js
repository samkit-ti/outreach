// Smallest 3D sample: third-person run and jump down one flight of the stepwell.
import * as THREE from 'three';

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x1a1009);
scene.fog = new THREE.Fog(0x1a1009, 14, 48);
const camera = new THREE.PerspectiveCamera(55, window.innerWidth / window.innerHeight, 0.1, 120);

// ---- sandstone texture, drawn in code
function sandstone(carved) {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#c9a36b'; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 2600; i++) {
    g.fillStyle = Math.random() < 0.5 ? 'rgba(255,240,200,.10)' : 'rgba(70,40,10,.10)';
    g.fillRect(Math.random() * 256, Math.random() * 256, 2 + Math.random() * 3, 2);
  }
  g.strokeStyle = 'rgba(60,35,10,.55)'; g.lineWidth = 3;
  for (let y = 0; y <= 256; y += 64) { g.beginPath(); g.moveTo(0, y); g.lineTo(256, y); g.stroke(); }
  for (let r = 0; r < 4; r++) for (let x = (r % 2) * 64; x <= 256; x += 128) {
    g.beginPath(); g.moveTo(x, r * 64); g.lineTo(x, r * 64 + 64); g.stroke();
  }
  if (carved) {
    g.strokeStyle = 'rgba(80,45,15,.6)'; g.lineWidth = 2;
    for (let x = 32; x < 256; x += 64) for (let y = 32; y < 256; y += 64) {
      g.beginPath(); g.moveTo(x, y - 14); g.lineTo(x + 14, y); g.lineTo(x, y + 14); g.lineTo(x - 14, y); g.closePath(); g.stroke();
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}
const texPlain = sandstone(false), texCarved = sandstone(true);
function mat(tex, rx, ry, color = 0xffffff) {
  const t = tex.clone(); t.needsUpdate = true; t.repeat.set(rx, ry);
  return new THREE.MeshStandardMaterial({ map: t, color, roughness: 0.92 });
}

// ---- world: boxes are both the visuals and the collision
const boxes = [];
function box(x0, y0, z0, x1, y1, z1, { tex = texPlain, solid = true, color } = {}) {
  const w = x1 - x0, h = y1 - y0, d = z1 - z0;
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(tex, Math.max(w, d) / 2, Math.max(h, 0.5) / 2, color));
  m.position.set(x0 + w / 2, y0 + h / 2, z0 + d / 2);
  m.castShadow = m.receiveShadow = true;
  scene.add(m);
  if (solid) boxes.push({ min: [x0, y0, z0], max: [x1, y1, z1] });
  return m;
}

const HW = 3.2;              // half width of the well shaft
// top landing
box(-HW, -8, -6, HW, 0, 4);
// first flight of steps: 12 steps down 3 m
for (let i = 0; i < 12; i++) box(-HW, -8, -6 - (i + 1) * 0.5, HW, -(i + 1) * 0.25, -6 - i * 0.5);
// mid landing with a gap to leap
box(-HW, -8, -15.5, HW, -3, -12);
box(-HW, -8, -22, HW, -3, -18);            // gap is z -18..-15.5 (2.5 m)
box(-1.2, -3, -20.6, 1.2, -2.1, -19.4, { tex: texCarved });   // carved plinth to hop on
// second flight: 10 steps down 2.5 m
for (let i = 0; i < 10; i++) box(-HW, -8, -22 - (i + 1) * 0.5, HW, -3 - (i + 1) * 0.25, -22 - i * 0.5);
// kund floor
box(-HW, -8, -36, HW, -5.5, -27);
// side walls and end wall
box(-HW - 1, -8, -37, -HW, 5, 4, { tex: texCarved });
box(HW, -8, -37, HW + 1, 5, 4, { tex: texCarved });
box(-HW - 1, -8, -37, HW + 1, 5, -36, { tex: texCarved });
box(-HW - 1, -8, 4, HW + 1, 5, 5, { tex: texCarved });

// pillars with brackets and cross beams, every 4 m
for (let z = 1; z >= -34; z -= 4) {
  for (const sx of [-1, 1]) {
    const x = sx * (HW - 0.45);
    box(x - 0.3, -8, z - 0.3, x + 0.3, 4.2, z + 0.3, { color: 0xe6c79a });
    box(x - 0.5, 3.6, z - 0.5, x + 0.5, 4.2, z + 0.5, { tex: texCarved, solid: false });
    box(x - 0.55 * (sx > 0 ? 2 : 0) , 3.2, z - 0.22, x + 0.55 * (sx < 0 ? 2 : 0), 3.6, z + 0.22, { tex: texCarved, solid: false });
  }
  box(-HW, 4.2, z - 0.35, HW, 4.8, z + 0.35, { tex: texCarved, solid: false });
}

// water in the kund
const water = new THREE.Mesh(new THREE.PlaneGeometry(HW * 2, 8.6),
  new THREE.MeshStandardMaterial({ color: 0x2f95d8, emissive: 0x0a3a66, transparent: true, opacity: 0.78, roughness: 0.15, metalness: 0.3 }));
water.rotation.x = -Math.PI / 2; water.position.set(0, -5.42, -31.6); scene.add(water);
const waterGlow = new THREE.PointLight(0x4fb4ff, 14, 14); waterGlow.position.set(0, -4.4, -31.5); scene.add(waterGlow);

// ---- light: sun through the open top, plus the diya the player carries
scene.add(new THREE.HemisphereLight(0xffe2b0, 0x2a1a0c, 0.55));
const sun = new THREE.DirectionalLight(0xffe0a8, 2.4);
sun.position.set(6, 16, 4); sun.target.position.set(0, -3, -16);
sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -24, right: 24, top: 24, bottom: -24, near: 1, far: 60 });
sun.shadow.bias = -0.0006;
scene.add(sun, sun.target);

// ---- the jal-rakshak, built from simple shapes
const hero = new THREE.Group();
const M = (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.8 });
const part = (geo, m, x, y, z) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = true; return o; };
const torso = part(new THREE.BoxGeometry(0.46, 0.62, 0.26), M(0xf3ead6), 0, 1.12, 0);
const sash = part(new THREE.BoxGeometry(0.48, 0.1, 0.28), M(0xb3261e), 0, 0.86, 0);
const head = part(new THREE.SphereGeometry(0.16, 16, 12), M(0xb9773f), 0, 1.58, 0);
const turban = part(new THREE.SphereGeometry(0.19, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), M(0xe8862a), 0, 1.62, 0);
const limb = (c, x, y, len) => {
  const pivot = new THREE.Group(); pivot.position.set(x, y, 0);
  pivot.add(part(new THREE.BoxGeometry(0.15, len, 0.15), M(c), 0, -len / 2, 0));
  return pivot;
};
const legL = limb(0xe3c88e, -0.12, 0.8, 0.8), legR = limb(0xe3c88e, 0.12, 0.8, 0.8);
const armL = limb(0xb9773f, -0.31, 1.38, 0.58), armR = limb(0xb9773f, 0.31, 1.38, 0.58);
const diyaBowl = part(new THREE.SphereGeometry(0.07, 10, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), M(0xb5532a), 0, -0.6, 0.08);
const flame = part(new THREE.SphereGeometry(0.045, 8, 8), new THREE.MeshBasicMaterial({ color: 0xffd27a }), 0, -0.55, 0.08);
armR.add(diyaBowl, flame);
const diya = new THREE.PointLight(0xffb060, 9, 11, 1.6); diya.position.set(0.35, 1.0, 0.3);
hero.add(torso, sash, head, turban, legL, legR, armL, armR, diya);
scene.add(hero);

// ---- input
const keys = {};
addEventListener('keydown', (e) => { keys[e.code] = true; if (e.code === 'Space') e.preventDefault(); });
addEventListener('keyup', (e) => { keys[e.code] = false; });
let yaw = 0, pitch = 0.32, drag = false;
addEventListener('mousedown', () => { drag = true; });
addEventListener('mouseup', () => { drag = false; });
addEventListener('mousemove', (e) => {
  if (!drag) return;
  yaw -= e.movementX * 0.005;
  pitch = Math.min(0.9, Math.max(0.05, pitch + e.movementY * 0.004));
});
addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight);
});

// ---- player physics: a box against boxes, with step-up for stairs
const R = 0.28, H = 1.7, SPEED = 5, JUMP = 6.6, GRAV = 18, STEP = 0.45;
const START = new THREE.Vector3(0, 0, 2);
const pos = START.clone(); const vel = new THREE.Vector3();
let grounded = false, facing = Math.PI, runT = 0;
const hit = (b) => pos.x + R > b.min[0] && pos.x - R < b.max[0] && pos.z + R > b.min[2] && pos.z - R < b.max[2]
  && pos.y < b.max[1] - 0.001 && pos.y + H > b.min[1];

function moveAxis(axis, d) {
  pos[axis] += d;
  const i = axis === 'x' ? 0 : 2;
  for (const b of boxes) {
    if (!hit(b)) continue;
    const up = b.max[1] - pos.y;
    if (up <= STEP && vel.y <= 0.01) { pos.y = b.max[1]; continue; }   // walk up a step
    pos[axis] = d > 0 ? b.min[i] - R : b.max[i] + R;
  }
}

function step(dt) {
  const f = (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0);
  const s = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0);
  if (keys.KeyQ) yaw += 1.8 * dt;
  if (keys.KeyE) yaw -= 1.8 * dt;
  if (keys.KeyR) { pos.copy(START); vel.set(0, 0, 0); }
  // camera-relative direction; camera looks along -z when yaw = 0
  const dx = (s * Math.cos(yaw) - f * Math.sin(yaw)), dz = (-s * Math.sin(yaw) - f * Math.cos(yaw));
  const len = Math.hypot(dx, dz);
  const moving = len > 0;
  const ctl = grounded ? 1 : 0.55;
  const tx = moving ? (dx / len) * SPEED : 0, tz = moving ? (dz / len) * SPEED : 0;
  vel.x += (tx - vel.x) * Math.min(1, 12 * ctl * dt);
  vel.z += (tz - vel.z) * Math.min(1, 12 * ctl * dt);
  if (keys.Space && grounded) { vel.y = JUMP; grounded = false; }
  vel.y -= GRAV * dt;

  moveAxis('x', vel.x * dt);
  moveAxis('z', vel.z * dt);
  const prevY = pos.y;
  pos.y += vel.y * dt;
  grounded = false;
  for (const b of boxes) {
    if (!hit(b)) continue;
    if (vel.y <= 0 && prevY >= b.max[1] - 0.05) { pos.y = b.max[1]; vel.y = 0; grounded = true; }
    else if (vel.y > 0) { pos.y = b.min[1] - H; vel.y = 0; }
  }
  if (pos.y < -7.5) { pos.copy(START); vel.set(0, 0, 0); }   // fell into the gap

  // pose
  if (moving) facing = Math.atan2(dx, dz);
  let dr = facing - hero.rotation.y; dr = Math.atan2(Math.sin(dr), Math.cos(dr));
  hero.rotation.y += dr * Math.min(1, 14 * dt);
  hero.position.copy(pos);
  const sp = Math.hypot(vel.x, vel.z) / SPEED;
  runT += dt * 11 * sp;
  const sw = grounded ? Math.sin(runT) * 0.9 * sp : 0.5;
  legL.rotation.x = sw; legR.rotation.x = grounded ? -sw : -0.7;
  armL.rotation.x = -sw * 0.8; armR.rotation.x = -0.9;      // right arm holds the diya out
  torso.position.y = 1.12 + (grounded ? Math.abs(Math.sin(runT)) * 0.04 * sp : 0);
}

const camPos = new THREE.Vector3(0, 3, 8);
function cam(dt) {
  const dist = 6.2;
  const want = new THREE.Vector3(
    pos.x + Math.sin(yaw) * Math.cos(pitch) * dist,
    pos.y + 1.5 + Math.sin(pitch) * dist,
    pos.z + Math.cos(yaw) * Math.cos(pitch) * dist);
  want.x = Math.min(HW - 0.4, Math.max(-HW + 0.4, want.x));
  want.z = Math.min(3.6, want.z);
  camPos.lerp(want, Math.min(1, 6 * dt));
  camera.position.copy(camPos);
  camera.lookAt(pos.x, pos.y + 1.3, pos.z);
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.033, (now - last) / 1000); last = now;
  step(dt); cam(dt);
  diya.intensity = 9 + Math.sin(now / 90) * 0.9;
  water.material.opacity = 0.74 + Math.sin(now / 700) * 0.05;
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
window.__s3 = { pos, keys };

// Vav in 3D: third-person descent through a hand-built model of Adalaj.
import * as THREE from 'three';
import { buildAdalaj, HALF_W, STOREY } from './adalaj3d.js';
import { loadHero } from './hero3d.js';

const Q = new URLSearchParams(location.search);
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0xcfd6d8);
scene.fog = new THREE.Fog(0x8f8a7c, 30, 110);
const camera = new THREE.PerspectiveCamera(58, innerWidth / innerHeight, 0.1, 220);

const world = buildAdalaj(scene);
const boxes = world.boxes;

scene.add(new THREE.HemisphereLight(0xe9eef2, 0x6a5f4c, 0.95));
const sun = new THREE.DirectionalLight(0xfff0d2, 2.6);
sun.position.set(14, 40, -22); sun.target.position.set(0, -10, -38);
sun.castShadow = true; sun.shadow.mapSize.set(4096, 4096);
Object.assign(sun.shadow.camera, { left: -52, right: 52, top: 52, bottom: -52, near: 1, far: 110 });
sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.04;
scene.add(sun, sun.target);
const wellGlow = new THREE.PointLight(0x5fc4e8, 30, 16); wellGlow.position.copy(world.wellCenter).add(new THREE.Vector3(0, 0.4, 0)); scene.add(wellGlow);

const hero = await loadHero();
scene.add(hero.group);
const diya = new THREE.PointLight(0xffb060, 0, 12, 1.6);
hero.group.add(diya); diya.position.set(0.3, 1.2, -0.4);

// ---- input
const keys = {};
addEventListener('keydown', (e) => { keys[e.code] = true; if (e.code === 'Space') e.preventDefault(); });
addEventListener('keyup', (e) => { keys[e.code] = false; });
let yaw = Number(Q.get('yaw') ?? 0), pitch = Number(Q.get('pitch') ?? 0.36), drag = false;
addEventListener('mousedown', () => { drag = true; });
addEventListener('mouseup', () => { drag = false; });
addEventListener('mousemove', (e) => {
  if (!drag) return;
  yaw -= e.movementX * 0.005;
  pitch = Math.min(1.0, Math.max(-0.1, pitch + e.movementY * 0.004));
});
addEventListener('resize', () => { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); });

// ---- player: a box against boxes, stepping up stairs
const R = 0.28, H = 1.75, RUN = 5.2, WALK = 1.8, JUMP = 6.4, GRAV = 18, STEP = 0.45;
const START = new THREE.Vector3(Number(Q.get('x') ?? 0), Number(Q.get('y') ?? 0), Number(Q.get('z') ?? 5));
const pos = START.clone(), vel = new THREE.Vector3();
let grounded = false, facing = Math.PI, safe = START.clone();
const hit = (b) => pos.x + R > b.min[0] && pos.x - R < b.max[0] && pos.z + R > b.min[2] && pos.z - R < b.max[2]
  && pos.y < b.max[1] - 0.001 && pos.y + H > b.min[1];
function moveAxis(axis, d) {
  pos[axis] += d;
  const i = axis === 'x' ? 0 : 2;
  for (const b of boxes) {
    if (!hit(b)) continue;
    const up = b.max[1] - pos.y;
    if (up <= STEP && vel.y <= 0.01) { pos.y = b.max[1]; continue; }
    pos[axis] = d > 0 ? b.min[i] - R : b.max[i] + R;
  }
}

const hud = document.getElementById('storey');
function step(dt) {
  const f = (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0);
  const s = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0);
  if (keys.KeyQ) yaw += 1.8 * dt;
  if (keys.KeyE) yaw -= 1.8 * dt;
  if (keys.KeyR) { pos.copy(START); vel.set(0, 0, 0); }
  const walking = keys.ShiftLeft || keys.ShiftRight;
  const dx = s * Math.cos(yaw) - f * Math.sin(yaw), dz = -s * Math.sin(yaw) - f * Math.cos(yaw);
  const len = Math.hypot(dx, dz), moving = len > 0;
  const sp = walking ? WALK : RUN;
  const k = Math.min(1, (grounded ? 12 : 6) * dt);
  vel.x += ((moving ? dx / len * sp : 0) - vel.x) * k;
  vel.z += ((moving ? dz / len * sp : 0) - vel.z) * k;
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
  if (grounded) safe.copy(pos);
  if (pos.y < -29) { pos.copy(safe); vel.set(0, 0, 0); }

  if (moving) facing = Math.atan2(dx, dz);
  const target = facing + Math.PI;                       // the model faces -z
  let dr = target - hero.group.rotation.y; dr = Math.atan2(Math.sin(dr), Math.cos(dr));
  hero.group.rotation.y += dr * Math.min(1, 14 * dt);
  hero.group.position.copy(pos);
  const speed = Math.hypot(vel.x, vel.z);
  hero.play(speed > 2.6 ? 'Run' : speed > 0.3 ? 'Walk' : 'Idle');
  hero.actions.Run.timeScale = grounded ? 1 : 0.35;
  hero.mixer.update(dt);

  const depth = Math.min(5, Math.max(0, Math.round(-pos.y / STOREY)));
  diya.intensity = 3 + depth * 2.4;
  hud.textContent = depth === 0 ? 'Ground level' : depth === 5 && pos.z < world.zEnd + 4 ? 'Storey 5 · the well' : `Storey ${depth} of 5`;
}

const camPos = new THREE.Vector3(pos.x, pos.y + 3, pos.z + 6);
function cam(dt) {
  const dist = Number(Q.get('dist') ?? 5.4);
  const want = new THREE.Vector3(
    pos.x + Math.sin(yaw) * Math.cos(pitch) * dist,
    pos.y + 1.6 + Math.sin(pitch) * dist,
    pos.z + Math.cos(yaw) * Math.cos(pitch) * dist);
  if (pos.y < -0.5) want.x = Math.min(HALF_W - 0.45, Math.max(-HALF_W + 0.45, want.x));
  camPos.lerp(want, Math.min(1, 7 * dt));
  camera.position.copy(camPos);
  camera.lookAt(pos.x, pos.y + 1.35, pos.z);
}

const clock = new THREE.Clock();
function frame() {
  const dt = Math.min(0.033, clock.getDelta());
  step(dt); cam(dt);
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}
camPos.set(pos.x + Math.sin(yaw) * 5, pos.y + 3, pos.z + Math.cos(yaw) * 5);
frame();
window.__s3 = { pos, keys };
window.__ready = true;

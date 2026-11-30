// Sample: a realistic animated figure standing inside a real 360° capture of Adalaj vav.
// The camera sits where the photographer stood and pans to follow the figure.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const Q = new URLSearchParams(location.search);
const EYE = Number(Q.get('eye') ?? 1.6);          // height of the capture camera above the landing, metres

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, 0.1, 500);
camera.position.set(0, 0, 0);

// light roughly matching the photo: soft grey daylight from the open roof
scene.add(new THREE.HemisphereLight(0xf2efe6, 0x6b6253, 1.5));
const sun = new THREE.DirectionalLight(0xfff4e0, 1.6);
sun.position.set(1.5, 9, 1); sun.castShadow = true;
sun.shadow.mapSize.set(1024, 1024);
Object.assign(sun.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8, near: 0.5, far: 30 });
sun.shadow.radius = 6;
scene.add(sun);

// invisible floor that only shows the figure's shadow
const floor = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.ShadowMaterial({ opacity: 0.42 }));
floor.rotation.x = -Math.PI / 2; floor.position.y = -EYE; floor.receiveShadow = true;
scene.add(floor);

const loader = new GLTFLoader();
let mixer, actions = {}, current = 'Idle', hero;

loader.load('/models/adalaj.glb', (g) => {
  const pano = g.scene;
  pano.traverse((o) => {
    if (o.isMesh) {
      o.material = new THREE.MeshBasicMaterial({ map: o.material.map, side: THREE.DoubleSide, toneMapped: false });
      o.frustumCulled = false;
    }
  });
  scene.add(pano);
});

loader.load('/models/soldier.glb', (g) => {
  hero = g.scene;
  hero.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  scene.add(hero);
  mixer = new THREE.AnimationMixer(hero);
  for (const clip of g.animations) actions[clip.name] = mixer.clipAction(clip);
  actions.Idle.play();
  window.__ready = true;
});

function play(name) {
  if (name === current || !actions[name]) return;
  actions[name].reset().fadeIn(0.2).play();
  actions[current].fadeOut(0.2);
  current = name;
}

const keys = {};
addEventListener('keydown', (e) => { keys[e.code] = true; });
addEventListener('keyup', (e) => { keys[e.code] = false; });
addEventListener('resize', () => { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); });

// the figure moves in polar coordinates around the capture point
let ang = Number(Q.get('ang') ?? 0), dist = Number(Q.get('dist') ?? 4.2), face = 0;
const MIN = 2.4, MAX = Number(Q.get('max') ?? 5.2);
const clock = new THREE.Clock();

function frame() {
  const dt = Math.min(0.033, clock.getDelta());
  if (hero) {
    const side = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0);
    const fwd = (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0);
    const walking = keys.ShiftLeft || keys.ShiftRight;
    const speed = walking ? 1.5 : 4.2;
    const moving = side !== 0 || fwd !== 0;
    const len = Math.hypot(side, fwd) || 1;
    const before = new THREE.Vector3(Math.sin(ang) * dist, 0, -Math.cos(ang) * dist);
    ang = Math.min(0.6, Math.max(-0.6, ang + (side / len) * speed * dt / dist));   // stay on the real landing
    dist = Math.min(MAX, Math.max(MIN, dist + (fwd / len) * speed * dt));
    const x = Math.sin(ang) * dist, z = -Math.cos(ang) * dist;
    hero.position.set(x, -EYE, z);
    if (moving) {
      const want = Math.atan2(x - before.x, z - before.z) + Math.PI;
      let d = want - face; d = Math.atan2(Math.sin(d), Math.cos(d));
      if (Math.hypot(x - before.x, z - before.z) > 1e-5) face += d * Math.min(1, 12 * dt);
    }
    hero.rotation.y = face;
    play(moving ? (walking ? 'Walk' : 'Run') : 'Idle');
    mixer.update(dt);
    sun.target = hero;
    camera.lookAt(x * 0.92, -EYE + 1.25, z * 0.92);
  }
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}
frame();

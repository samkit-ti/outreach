// Realistic rigged humans for the 3D game. The body is the Ready Player Me sample avatar from the
// three.js examples; idle, walk and run are motion-capture clips retargeted from the three.js
// Soldier model. Attire, weapons and the stone look of the dwarpals are added in code.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';

const cloth = (color, rough = 0.95) => new THREE.MeshStandardMaterial({ color, roughness: rough, side: THREE.DoubleSide });
const UP = new THREE.Vector3(0, 1, 0);
const _q = new THREE.Quaternion(), _pq = new THREE.Quaternion();

function dressHero(root) {
  const bone = (n) => root.getObjectByName(n);
  root.traverse((o) => {
    if (!o.isMesh) return;
    const m = o.material;
    if (o.name === 'Wolf3D_Outfit_Top') o.material = cloth(0xefe6cf);
    if (o.name === 'Wolf3D_Outfit_Bottom') { o.material = cloth(0xf4efe2); o.material.normalMap = m.normalMap; }
    if (o.name === 'Wolf3D_Outfit_Footwear') o.material = cloth(0x7a4a22, 0.7);
    if (m && m.name === 'Wolf3D_Headwear') o.visible = false;
    if (m && (m.name === 'Wolf3D_Skin' || m.name === 'Wolf3D_Body')) { o.material = m.clone(); o.material.color = new THREE.Color(0xd9a878); }
  });
  const add = (b, mesh) => { mesh.castShadow = true; bone(b).add(mesh); return mesh; };
  const saffron = cloth(0xe07a1f), red = cloth(0xa8241b);
  const pag = new THREE.Group();
  for (let i = 0; i < 5; i++) {
    const t = new THREE.Mesh(new THREE.TorusGeometry(0.098 - i * 0.006, 0.034, 10, 28), saffron);
    t.rotation.set(Math.PI / 2 + (i % 2 ? 0.16 : -0.14), 0, i * 0.5);
    t.position.y = i * 0.022; t.castShadow = true; pag.add(t);
  }
  const crown = new THREE.Mesh(new THREE.SphereGeometry(0.085, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), saffron);
  crown.position.y = 0.075; crown.scale.y = 0.7; pag.add(crown);
  const band = new THREE.Mesh(new THREE.TorusGeometry(0.104, 0.012, 8, 28), red);
  band.rotation.x = Math.PI / 2 - 0.3; band.position.y = 0.03; pag.add(band);
  const tail = new THREE.Mesh(new THREE.PlaneGeometry(0.1, 0.2, 1, 4), saffron);
  tail.position.set(0.02, -0.07, -0.118); tail.rotation.x = 0.1; pag.add(tail);
  pag.position.set(0, 0.165, 0.012);
  bone('Head').add(pag);
  const skirt = add('Hips', new THREE.Mesh(new THREE.CylinderGeometry(0.172, 0.225, 0.4, 24, 1, true), cloth(0xefe6cf)));
  skirt.position.set(0, -0.15, 0.005); skirt.scale.z = 0.82;
  const sash = add('Hips', new THREE.Mesh(new THREE.TorusGeometry(0.168, 0.034, 10, 28), red));
  sash.rotation.x = Math.PI / 2; sash.position.set(0, 0.055, 0.005); sash.scale.set(1, 0.84, 1);
  const end = add('Hips', new THREE.Mesh(new THREE.PlaneGeometry(0.09, 0.36, 1, 3), red));
  end.position.set(-0.1, -0.13, 0.14); end.rotation.x = -0.12;
  // talwar in the right hand, blade continuing the forearm
  const sword = new THREE.Group();
  const blade = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.8, 0.012), new THREE.MeshStandardMaterial({ color: 0xdfe4e8, metalness: 0.9, roughness: 0.25 }));
  blade.position.y = 0.5; blade.castShadow = true;
  const guard = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.03, 0.04), new THREE.MeshStandardMaterial({ color: 0xd6a64a, metalness: 0.8, roughness: 0.3 }));
  guard.position.y = 0.1;
  sword.add(blade, guard); sword.position.set(0, 0.02, 0.03);
  bone('RightHand').add(sword);
}

function dressStone(root) {
  const stone = new THREE.MeshStandardMaterial({ color: 0x94866c, roughness: 1 });
  const eyes = new THREE.MeshStandardMaterial({ color: 0x2a2015, emissive: 0x000000, roughness: 0.6 });
  root.traverse((o) => {
    if (!o.isMesh) return;
    if (o.material && o.material.name === 'Wolf3D_Headwear') { o.visible = false; return; }
    o.material = /Eye/.test(o.name) ? eyes : stone;
  });
  const bone = (n) => root.getObjectByName(n);
  const mukut = new THREE.Group();
  [[0.13, 0.1, 0], [0.1, 0.1, 0.09], [0.06, 0.12, 0.19]].forEach(([r, h, y]) => {
    const c = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.7, r, h, 10), stone); c.position.y = y; c.castShadow = true; mukut.add(c);
  });
  mukut.position.set(0, 0.2, 0.01); bone('Head').add(mukut);
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.035, 8, 20), stone);
  collar.rotation.x = Math.PI / 2; collar.position.y = 0.1; bone('Spine2').add(collar);
  const mace = new THREE.Group();
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.95, 8), new THREE.MeshStandardMaterial({ color: 0x4a3a22, roughness: 0.8 }));
  shaft.position.y = 0.5; shaft.castShadow = true;
  const head = new THREE.Mesh(new THREE.DodecahedronGeometry(0.11), new THREE.MeshStandardMaterial({ color: 0x8d8f92, metalness: 0.7, roughness: 0.45 }));
  head.position.y = 0.98; head.castShadow = true;
  mace.add(shaft, head); mace.position.set(0, 0.02, 0.03);
  bone('RightHand').add(mace);
  return eyes;
}

let assets = null;
async function loadAssets() {
  if (assets) return assets;
  const loader = new GLTFLoader();
  const [avatar, src] = await Promise.all([loader.loadAsync('/models/rpm.glb'), loader.loadAsync('/models/soldier.glb')]);
  let skin = null;
  avatar.scene.traverse((o) => { if (o.isSkinnedMesh && !skin) skin = o; });
  src.scene.updateMatrixWorld(true);
  const srcSkel = new THREE.Skeleton(new THREE.SkeletonHelper(src.scene).bones);
  const opts = { hip: 'mixamorigHips', scale: 1, getBoneName: (b) => 'mixamorig' + b.name };
  const clips = {};
  for (const name of ['Idle', 'Walk', 'Run']) {
    clips[name] = SkeletonUtils.retargetClip(skin, srcSkel, src.animations.find((c) => c.name === name), opts);
    clips[name].name = name;
  }
  assets = { scene: avatar.scene, clips };
  return assets;
}

// kind: 'hero' or 'stone'. Returns a figure that faces -z at rotation 0.
export async function makeFigure(kind = 'hero', scale = 1) {
  const A = await loadAssets();
  const root = SkeletonUtils.clone(A.scene);
  let skin = null;
  root.traverse((o) => { if (o.isSkinnedMesh) { o.castShadow = true; o.frustumCulled = false; if (!skin) skin = o; } });
  const eyes = kind === 'stone' ? dressStone(root) : (dressHero(root), null);
  const mixer = new THREE.AnimationMixer(skin);
  const actions = {};
  for (const n of Object.keys(A.clips)) actions[n] = mixer.clipAction(A.clips[n]);
  let current = 'Idle';
  actions.Idle.play();
  const group = new THREE.Group();
  group.add(root); group.scale.setScalar(scale);
  const B = {};
  for (const n of ['RightArm', 'RightForeArm', 'LeftArm', 'LeftForeArm']) B[n] = root.getObjectByName(n);
  const aim = (b, dir) => {
    b.parent.updateWorldMatrix(true, false);
    b.parent.getWorldQuaternion(_pq);
    _q.setFromUnitVectors(UP, dir);
    b.quaternion.copy(_pq.invert().multiply(_q));
  };
  const fig = {
    group, mixer, actions, eyes, pose: null,
    play(name) {
      if (name === current) return;
      actions[name].reset().fadeIn(0.18).play();
      actions[current].fadeOut(0.18);
      current = name;
    },
    // pose = { arm, fore, larm, lfore }: world-space unit directions for the arms, or null
    update(dt) {
      mixer.update(dt);
      const p = fig.pose;
      if (!p) return;
      if (p.arm) { aim(B.RightArm, p.arm); aim(B.RightForeArm, p.fore || p.arm); }
      if (p.larm) { aim(B.LeftArm, p.larm); aim(B.LeftForeArm, p.lfore || p.larm); }
    },
  };
  return fig;
}

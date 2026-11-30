// The jal-rakshak: a realistic rigged human (Ready Player Me sample avatar from the three.js examples)
// animated with motion-capture clips retargeted from the three.js Soldier model, then dressed in
// Indic attire built in code (pagdi, kurta skirt, kamarbandh, angavastram).
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';

const cloth = (color, rough = 0.95) => new THREE.MeshStandardMaterial({ color, roughness: rough, side: THREE.DoubleSide });

function dress(root, raw) {
  if (raw) return;
  const bone = (n) => root.getObjectByName(n);
  root.traverse((o) => {
    if (!o.isMesh) return;
    const m = o.material;
    if (o.name === 'Wolf3D_Outfit_Top') { o.material = cloth(0xefe6cf); }
    if (o.name === 'Wolf3D_Outfit_Bottom') { o.material = cloth(0xf4efe2); o.material.normalMap = m.normalMap; }
    if (o.name === 'Wolf3D_Outfit_Footwear') { o.material = cloth(0x7a4a22, 0.7); }
    if (m && m.name === 'Wolf3D_Headwear') o.visible = false;
    if (m && (m.name === 'Wolf3D_Skin' || m.name === 'Wolf3D_Body')) m.color = new THREE.Color(0xd9a878);
  });
  const add = (b, mesh) => { mesh.castShadow = true; bone(b).add(mesh); return mesh; };

  // pagdi: wound cloth bands around the head, a crown, and a tail down the back
  const saffron = cloth(0xe07a1f), red = cloth(0xa8241b);
  const pag = new THREE.Group();
  for (let i = 0; i < 5; i++) {
    const t = new THREE.Mesh(new THREE.TorusGeometry(0.098 - i * 0.006, 0.034, 10, 28), saffron);
    t.rotation.set(Math.PI / 2 + (i % 2 ? 0.16 : -0.14), 0, i * 0.5);
    t.position.y = i * 0.022;
    t.castShadow = true; pag.add(t);
  }
  const crown = new THREE.Mesh(new THREE.SphereGeometry(0.085, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), saffron);
  crown.position.y = 0.075; crown.scale.y = 0.7; crown.castShadow = true; pag.add(crown);
  const band = new THREE.Mesh(new THREE.TorusGeometry(0.104, 0.012, 8, 28), red);
  band.rotation.x = Math.PI / 2 - 0.3; band.position.y = 0.03; pag.add(band);
  const tail = new THREE.Mesh(new THREE.PlaneGeometry(0.1, 0.2, 1, 4), saffron);
  tail.position.set(0.02, -0.07, -0.118); tail.rotation.x = 0.1; tail.castShadow = true; pag.add(tail);
  pag.position.set(0, 0.165, 0.012);
  bone('Head').add(pag);

  // long kurta: a flared skirt from the waist to above the knee, hung from the hips
  const skirt = add('Hips', new THREE.Mesh(new THREE.CylinderGeometry(0.172, 0.225, 0.4, 24, 1, true), cloth(0xefe6cf)));
  skirt.position.set(0, -0.15, 0.005); skirt.scale.z = 0.82;
  // kamarbandh with a hanging end
  const sash = add('Hips', new THREE.Mesh(new THREE.TorusGeometry(0.168, 0.034, 10, 28), red));
  sash.rotation.x = Math.PI / 2; sash.position.set(0, 0.055, 0.005); sash.scale.set(1, 0.84, 1);
  const end = add('Hips', new THREE.Mesh(new THREE.PlaneGeometry(0.09, 0.36, 1, 3), red));
  end.position.set(-0.1, -0.13, 0.14); end.rotation.x = -0.12;
}

export async function loadHero({ raw = false } = {}) {
  const loader = new GLTFLoader();
  const [avatar, src] = await Promise.all([loader.loadAsync('/models/rpm.glb'), loader.loadAsync('/models/soldier.glb')]);
  const root = avatar.scene;
  let skin = null;
  root.traverse((o) => {
    if (o.isSkinnedMesh) { o.castShadow = true; o.frustumCulled = false; if (!skin) skin = o; }
  });
  dress(root, raw);

  src.scene.updateMatrixWorld(true);
  const helper = new THREE.SkeletonHelper(src.scene);
  const srcSkel = new THREE.Skeleton(helper.bones);
  const opts = { hip: 'mixamorigHips', scale: 1, getBoneName: (b) => 'mixamorig' + b.name };
  const mixer = new THREE.AnimationMixer(skin);
  const actions = {};
  for (const name of ['Idle', 'Walk', 'Run']) {
    const clip = src.animations.find((c) => c.name === name);
    const rc = SkeletonUtils.retargetClip(skin, srcSkel, clip, opts);
    rc.name = name;
    actions[name] = mixer.clipAction(rc);
  }
  let current = 'Idle';
  actions.Idle.play();
  const play = (name) => {
    if (name === current) return;
    actions[name].reset().fadeIn(0.18).play();
    actions[current].fadeOut(0.18);
    current = name;
  };
  const group = new THREE.Group();
  group.add(root);
  return { group, mixer, play, actions };
}

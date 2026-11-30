"use client";

import { Html, useGLTF } from "@react-three/drei";
import { useFrame, type ThreeEvent } from "@react-three/fiber";
import { memo, useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { clone as cloneSkinned } from "three/examples/jsm/utils/SkeletonUtils.js";
import { avatarUri } from "@/lib/avatar";
import { SEAT_HEIGHT, TABLE_HEIGHT, seatById, type Seat } from "@/lib/layout";
import { useStore } from "@/lib/store";
import type { Person, Status } from "@/lib/types";

/* ---------- palette ---------- */

const C = {
  paper: "#fbf5ea",
  espresso: "#3b2a1e",
  mocha: "#7a5c45",
  terracotta: "#e2725b",
  sage: "#7d9a78",
  honey: "#e0a94a",
};

const STATUS_COLOR: Record<Status, string> = {
  open: C.sage,
  "heads-down": C.honey,
  "on-a-call": C.terracotta,
};
const STATUS_LABEL: Record<Status, string> = {
  open: "open to chat",
  "heads-down": "heads-down",
  "on-a-call": "on a call",
};

// skin across a realistic Indian range, light wheat to deep brown
const SKIN = ["#dcab86", "#cf9c76", "#c08a63", "#ad7852", "#976443", "#7e5036"];
const HAIR = ["#0d0a09", "#0d0a09", "#15100d", "#1c130e", "#24170f", "#2f1e14", "#5d5853"];
const TROUSERS = ["#3a3f4b", "#5e5347", "#34403c", "#857663", "#262b36", "#4d3c2f", "#2c3a52", "#6f7480"];

/* ---------- models ---------- */

/**
 * Ready Player Me full-body avatars (see public/models/CREDITS.md), stripped of morph targets,
 * textures at 512 px, clothing textures baked to neutral grey so material.color sets the hue.
 * All four share the Mixamo-style RPM skeleton: +y up, facing +z, +x = the character's left.
 */
const MODELS = [
  { url: "/models/m1.glb", female: false, height: 1.76 },
  { url: "/models/m2.glb", female: false, height: 1.72 },
  { url: "/models/f1.glb", female: true, height: 1.63 },
  { url: "/models/f2.glb", female: true, height: 1.6 },
] as const;
const URLS = MODELS.map((m) => m.url);

/** grey clothing textures average ~0.55 linear; this brings the tint back up to the asked-for colour */
const CLOTH_GAIN = 1.65;

const FEMALE_NAMES = new Set(
  (
    "aditi ananya fatema isha kavya meera pooja riya sneha tanvi zoya priya neha anjali shreya divya " +
    "aisha nisha sana kiran simran radhika swati shruti nidhi mansi khushi diya anika ishita sakshi " +
    "payal komal jyoti rekha sunita geeta deepika aarohi saanvi myra kiara tara mira maya sara sarah " +
    "emma olivia sophia mia anna maria emily julia laura alice"
  ).split(" "),
);
const MALE_A_NAMES = new Set(
  "aditya krishna surya shiva rama arya luca joshua noah mustafa mehta sasha hari ravi abhi ali rishi".split(" "),
);

function isFemale(name: string, h: number): boolean {
  const first = (name.replace(/^(dr|mr|mrs|ms|prof)\.?\s+/i, "").split(/\s+/)[0] ?? "").toLowerCase();
  if (FEMALE_NAMES.has(first)) return true;
  if (MALE_A_NAMES.has(first)) return false;
  if (!first || first === "you") return (h & 1) === 1;
  return /(a|i|ee)$/.test(first) && first.length > 3 ? (h >>> 3) % 4 !== 0 : false;
}

/* ---------- helpers ---------- */

function hash(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function hook(p: Person): string {
  const parts = [p.role, p.topic ? `wants to talk ${p.topic}` : ""].filter(Boolean);
  const full = parts.join(" · ");
  return full.length > 34 ? `${full.slice(0, 33).trimEnd()}…` : full;
}

const easeOutCubic = (t: number) => 1 - Math.pow(1 - t, 3);

/* ---------- procedural posing ---------- */

type Bones = Record<string, THREE.Object3D>;

const REQUIRED = [
  "Hips", "Spine", "Spine1", "Spine2", "Neck", "Head",
  "LeftUpLeg", "LeftLeg", "LeftFoot", "RightUpLeg", "RightLeg", "RightFoot",
  "LeftArm", "LeftForeArm", "LeftHand", "LeftHandMiddle1",
  "RightArm", "RightForeArm", "RightHand", "RightHandMiddle1",
];

const _p = new THREE.Vector3();
const _c = new THREE.Vector3();
const _d = new THREE.Vector3();
const _n = new THREE.Vector3();
const _r = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _wq = new THREE.Quaternion();
const _pq = new THREE.Quaternion();
const _tq = new THREE.Quaternion();
const AX = new THREE.Vector3(1, 0, 0);
const AY = new THREE.Vector3(0, 1, 0);
const AZ = new THREE.Vector3(0, 0, 1);
/** palm normal in hand-bone space (Mixamo convention) */
const PALM = new THREE.Vector3(0, 0, 1);

function wpos(o: THREE.Object3D, out: THREE.Vector3) {
  o.updateWorldMatrix(true, false);
  return out.setFromMatrixPosition(o.matrixWorld);
}

/** apply a model-space rotation on top of the bone's current orientation */
function applyWorld(bone: THREE.Object3D, delta: THREE.Quaternion) {
  bone.getWorldQuaternion(_wq).premultiply(delta);
  (bone.parent as THREE.Object3D).getWorldQuaternion(_pq).invert();
  bone.quaternion.copy(_pq.multiply(_wq));
}

function rotW(bone: THREE.Object3D, axis: THREE.Vector3, angle: number) {
  if (angle) applyWorld(bone, _tq.setFromAxisAngle(axis, angle));
}

/** swing the bone so that the bone -> child segment points along `dir` (model space), then roll by `twist` */
function aim(bone: THREE.Object3D, child: THREE.Object3D, dir: THREE.Vector3, twist = 0) {
  wpos(bone, _p);
  wpos(child, _c);
  _c.sub(_p).normalize();
  _d.copy(dir).normalize();
  _q.setFromUnitVectors(_c, _d);
  if (twist) _q.premultiply(_tq.setFromAxisAngle(_d, twist));
  applyWorld(bone, _q);
}

/** signed roll about `dir` that brings bone-local `ref` as close as possible to model-space `want` */
function rollTo(bone: THREE.Object3D, dir: THREE.Vector3, ref: THREE.Vector3, want: THREE.Vector3) {
  bone.getWorldQuaternion(_wq);
  _d.copy(dir).normalize();
  _n.copy(ref).applyQuaternion(_wq);
  _n.addScaledVector(_d, -_n.dot(_d));
  _r.copy(want).addScaledVector(_d, -want.dot(_d));
  if (_n.lengthSq() < 1e-6 || _r.lengthSq() < 1e-6) return 0;
  _n.normalize();
  _r.normalize();
  const a = Math.acos(THREE.MathUtils.clamp(_n.dot(_r), -1, 1));
  return _c.crossVectors(_n, _r).dot(_d) < 0 ? -a : a;
}

const _s = new THREE.Vector3();
const _e = new THREE.Vector3();
const _t = new THREE.Vector3();
const _pole = new THREE.Vector3();
const _u = new THREE.Vector3();
const _f = new THREE.Vector3();
const _h = new THREE.Vector3();

/**
 * Two-bone IK for one arm. side +1 = Left (+x), -1 = Right. `target` is where the wrist goes,
 * `handDir` where the fingers point, `palm` where the palm faces; all in model space, metres.
 */
function arm(
  b: Bones,
  side: number,
  target: THREE.Vector3,
  palm: THREE.Vector3,
  handDir: THREE.Vector3,
  poleOut = 0.55,
) {
  const pre = side > 0 ? "Left" : "Right";
  const up = b[`${pre}Arm`];
  const fore = b[`${pre}ForeArm`];
  const hand = b[`${pre}Hand`];
  const mid = b[`${pre}HandMiddle1`];
  wpos(up, _s);
  wpos(fore, _e);
  wpos(hand, _t);
  const l1 = _s.distanceTo(_e);
  const l2 = _e.distanceTo(_t);
  _t.copy(target).sub(_s);
  const reach = (l1 + l2) * 0.93;
  if (_t.length() > reach) {
    // out of reach: pull the hand in towards the body rather than lifting it
    const z2 = reach * reach - _t.x * _t.x - _t.y * _t.y;
    if (z2 > 0.0025 && _t.z > 0) _t.z = Math.sqrt(z2);
  }
  const d = THREE.MathUtils.clamp(_t.length(), Math.abs(l1 - l2) + 0.02, reach);
  _t.normalize();
  const a = (l1 * l1 - l2 * l2 + d * d) / (2 * d);
  const h = Math.sqrt(Math.max(l1 * l1 - a * a, 0));
  // elbows drop down, out and slightly back
  _pole.set(side * poleOut, -1, -0.35);
  _pole.addScaledVector(_t, -_pole.dot(_t)).normalize();
  _u.copy(_t).multiplyScalar(a).addScaledVector(_pole, h); // shoulder -> elbow
  _f.copy(_t).multiplyScalar(d).sub(_u); // elbow -> wrist
  aim(up, fore, _u);
  aim(fore, hand, _f);
  _h.copy(handDir).normalize();
  aim(hand, mid, _h);
  const roll = rollTo(hand, _h, PALM, palm);
  aim(fore, hand, _f, roll * 0.45); // share the twist between forearm and wrist
  aim(hand, mid, _h);
  applyWorld(hand, _tq.setFromAxisAngle(_h, rollTo(hand, _h, PALM, palm)));
}

const _v = new THREE.Vector3();
const _palm = new THREE.Vector3();
const _hd = new THREE.Vector3();
const _tg = [new THREE.Vector3(), new THREE.Vector3()];
const _footQ = [new THREE.Quaternion(), new THREE.Quaternion()];

/** sitting variants */
const SIT_TYPING = 0;
const SIT_CUP = 1;
const SIT_BACK = 2;
const SIT_READING = 3;
const SIT_PHONE = 4;
/** forward lean (rad) and downward gaze (rad) per sitting variant */
const SIT_LEAN = [0.16, 0.07, -0.1, 0.24, 0.02];
const SIT_GAZE = [0.3, 0.05, 0, 0.45, 0.4];

/**
 * Poses a rest-pose (A-pose) rig in place. The rig root must be unparented; it may carry a
 * uniform scale `k`, so every length here is in metres. For "sit", hipY is the height of the hip
 * joints and tableY the table top (0 = no usable table: hands stay in the lap).
 */
function poseRig(
  b: Bones,
  kind: Seat["pose"],
  variant: number,
  hipY: number,
  tableY: number,
  rnd: number[],
  k: number,
) {
  const hips = b.Hips;
  const r = (i: number, lo: number, hi: number) => lo + (hi - lo) * rnd[i % rnd.length];
  let lean = 0;
  let gaze = 0;
  let yaw = r(0, -0.18, 0.18);

  if (kind === "sit") {
    b.LeftFoot.getWorldQuaternion(_footQ[0]);
    b.RightFoot.getWorldQuaternion(_footQ[1]);
    const ankle = wpos(b.LeftFoot, _v).y;
    wpos(b.LeftUpLeg, _v);
    hips.position.y += (hipY - _v.y) / k;
    const thigh = wpos(b.LeftUpLeg, _p).distanceTo(wpos(b.LeftLeg, _c));
    const shin = wpos(b.LeftLeg, _p).distanceTo(wpos(b.LeftFoot, _c));
    const lap = tableY <= 0;
    rotW(hips, AX, lap ? -0.2 : -0.1); // the pelvis rolls back a little when seated

    for (let i = 0; i < 2; i++) {
      const side = i === 0 ? 1 : -1;
      const pre = i === 0 ? "Left" : "Right";
      // shin angle: + = foot out in front, - = tucked under the chair
      const ph = variant === SIT_BACK || lap ? r(3 + i, 0.15, 0.5) : r(3 + i, -0.22, 0.2);
      // thigh drop solved so that the ankle lands exactly on the floor
      const th = Math.asin(THREE.MathUtils.clamp((hipY - ankle - shin * Math.cos(ph)) / thigh, -0.12, 0.7));
      const spread = r(5 + i, 0.06, 0.2) + (lap ? 0.08 : 0);
      aim(b[`${pre}UpLeg`], b[`${pre}Leg`], _v.set(side * spread, -Math.sin(th), Math.cos(th)));
      aim(b[`${pre}Leg`], b[`${pre}Foot`], _v.set(side * spread * 0.15, -Math.cos(ph), Math.sin(ph)));
      // keep the sole flat on the floor
      const foot = b[`${pre}Foot`];
      (foot.parent as THREE.Object3D).getWorldQuaternion(_pq).invert();
      foot.quaternion.copy(_pq.multiply(_footQ[i]));
      rotW(foot, AY, side * r(7 + i, 0, 0.25));
    }

    const hz = wpos(hips, _v).z;
    lean = SIT_LEAN[variant] + r(1, -0.03, 0.03);
    gaze = SIT_GAZE[variant];
    if (lap && variant !== SIT_PHONE) lean = -0.14;
    rotW(b.Spine, AX, lean * 0.4 + (lap ? 0.2 : 0.1));
    rotW(b.Spine1, AX, lean * 0.3);
    rotW(b.Spine2, AX, lean * 0.3);

    const t = tableY + 0.035;
    const lapY = hipY + 0.115;
    const T = (side: number, x: number, y: number, z: number) => _tg[side > 0 ? 0 : 1].set(side * x, y, hz + z);

    if (variant === SIT_TYPING && !lap) {
      for (const sd of [1, -1]) {
        arm(b, sd, T(sd, 0.12, t + 0.02, 0.4), _palm.set(0, -1, 0), _hd.set(-sd * 0.18, -0.12, 1));
      }
    } else if (variant === SIT_CUP && !lap) {
      // right hand around a cup, left forearm resting along the table edge
      arm(b, -1, T(-1, 0.17, t + 0.045, 0.36), _palm.set(1, -0.15, 0.1), _hd.set(0.45, 0.05, 1), 0.7);
      arm(b, 1, T(1, 0.05, t + 0.01, 0.34), _palm.set(0, -1, 0), _hd.set(-1, -0.05, 0.45), 0.9);
      yaw += 0.12;
    } else if (variant === SIT_READING && !lap) {
      // both forearms on the table, hands together
      for (const sd of [1, -1]) {
        arm(b, sd, T(sd, 0.045, t + 0.03, 0.38), _palm.set(-sd * 0.7, -0.7, 0), _hd.set(-sd * 0.55, 0, 1), 0.9);
      }
    } else if (variant === SIT_PHONE) {
      // phone held up in the right hand, left hand in the lap
      wpos(b.Spine2, _v);
      arm(b, -1, T(-1, 0.1, _v.y - 0.1, 0.3), _palm.set(0.25, 0.45, -0.85), _hd.set(0.3, 0.75, 0.6), 0.5);
      arm(b, 1, T(1, 0.1, lapY, 0.3), _palm.set(0, -1, 0), _hd.set(-0.3, -0.1, 1));
    } else {
      // leaning back, hands resting on the thighs
      for (const sd of [1, -1]) {
        arm(b, sd, T(sd, 0.13, lapY, sd > 0 ? 0.34 : 0.31), _palm.set(0, -1, 0), _hd.set(-sd * 0.15, -0.12, 1));
      }
    }
  } else {
    const shift = variant % 2 ? 1 : -1; // weight on one leg
    rotW(hips, AZ, shift * 0.035);
    rotW(b.Spine, AZ, -shift * 0.03);
    rotW(b.Spine2, AZ, -shift * 0.02);
    rotW(hips, AY, shift * 0.06);
    gaze = variant === 1 ? 0.32 : 0.04;
    aim(b.LeftArm, b.LeftForeArm, _v.set(0.13, -1, -0.02));
    aim(b.LeftForeArm, b.LeftHand, _v.set(0.06, -1, 0.2));
    if (variant === 1) {
      // looking at a phone in the right hand
      wpos(b.RightArm, _v);
      _tg[1].set(_v.x + 0.07, _v.y - 0.24, _v.z + 0.27);
      arm(b, -1, _tg[1], _palm.set(0.25, 0.45, -0.85), _hd.set(0.3, 0.7, 0.65), 0.5);
    } else {
      aim(b.RightArm, b.RightForeArm, _v.set(-0.13, -1, -0.02));
      aim(b.RightForeArm, b.RightHand, _v.set(-0.06, -1, 0.2));
    }
  }

  // head: undo the torso lean, then look where the pose wants
  rotW(b.Neck, AX, (gaze - lean) * 0.45);
  rotW(b.Head, AX, (gaze - lean) * 0.55);
  rotW(b.Neck, AY, yaw * 0.4);
  rotW(b.Head, AY, yaw * 0.6);
}

/* ---------- shared assets ---------- */

interface ModelInfo {
  scene: THREE.Object3D;
  female: boolean;
  /** uniform scale that brings the model to its target standing height */
  scale: number;
  /** linear base colour of the body skin, which the head texture is painted to match */
  skinBase: THREE.Color;
}

interface Assets {
  models: ModelInfo[];
  hit: THREE.BufferGeometry;
  ring: THREE.BufferGeometry;
  halo: THREE.BufferGeometry;
  phone: THREE.BufferGeometry;
  screen: THREE.BufferGeometry;
  hitMat: THREE.Material;
  phoneMat: THREE.Material;
  screenMat: THREE.Material;
  /** per-(model, slot, colour) tinted copies of the source materials */
  tinted: Map<string, THREE.Material>;
}

type Tintable = THREE.MeshStandardMaterial;

function makeAssets(scenes: THREE.Object3D[]): Assets {
  const box = new THREE.Box3();
  const models = scenes.map((scene, i) => {
    let top = 0;
    const skinBase = new THREE.Color("#c08a63");
    scene.traverse((o) => {
      const m = o as THREE.SkinnedMesh;
      if (!m.isMesh) return;
      if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
      top = Math.max(top, box.copy(m.geometry.boundingBox as THREE.Box3).max.y);
      const mat = m.material as Tintable;
      if (mat.name === "Wolf3D_Body") skinBase.copy(mat.color);
    });
    return { scene, female: MODELS[i].female, scale: MODELS[i].height / (top || 1.8), skinBase };
  });
  return {
    models,
    hit: new THREE.CylinderGeometry(0.34, 0.38, 1, 10),
    ring: new THREE.RingGeometry(0.43, 0.465, 56),
    halo: new THREE.RingGeometry(0.3, 0.62, 56, 1),
    phone: new THREE.BoxGeometry(0.07, 0.145, 0.008),
    screen: new THREE.PlaneGeometry(0.062, 0.135),
    hitMat: new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, colorWrite: false }),
    phoneMat: new THREE.MeshStandardMaterial({ color: "#16171a", roughness: 0.35, metalness: 0.4 }),
    screenMat: new THREE.MeshStandardMaterial({
      color: "#0c0d10",
      emissive: "#b9c8dc",
      emissiveIntensity: 0.55,
      roughness: 0.2,
    }),
    tinted: new Map(),
  };
}

const _col = new THREE.Color();

/** a cached copy of `src` whose colour is `hex`, optionally multiplied / divided for texture compensation */
function tint(a: Assets, key: string, src: THREE.Material, hex: string, gain: number, divideBy?: THREE.Color) {
  const id = `${key}|${hex}`;
  let m = a.tinted.get(id);
  if (!m) {
    const c = (src as Tintable).clone();
    _col.set(hex).multiplyScalar(gain);
    if (divideBy) {
      _col.setRGB(
        _col.r / Math.max(divideBy.r, 0.05),
        _col.g / Math.max(divideBy.g, 0.05),
        _col.b / Math.max(divideBy.b, 0.05),
      );
    }
    c.color.copy(_col);
    m = c;
    a.tinted.set(id, m);
  }
  return m;
}

/** softened shirt colour: the persona colours are flat UI swatches, fabric reads better slightly muted */
function fabric(hex: string): string {
  _col.set(hex);
  const hsl = { h: 0, s: 0, l: 0 };
  _col.getHSL(hsl);
  return `#${_col.setHSL(hsl.h, hsl.s * 0.82, THREE.MathUtils.clamp(hsl.l, 0.16, 0.72)).getHexString()}`;
}

/* ---------- one rig per person ---------- */

interface Rig {
  root: THREE.Object3D;
  spine: THREE.Object3D | null;
  chest: THREE.Object3D | null;
  neck: THREE.Object3D | null;
  head: THREE.Object3D | null;
  hips: THREE.Object3D | null;
  spineQ: THREE.Quaternion;
  chestQ: THREE.Quaternion;
  neckQ: THREE.Quaternion;
  headQ: THREE.Quaternion;
  hipsQ: THREE.Quaternion;
  /** top of the head in the figure's own space (metres; +z is the way the figure faces) */
  headTop: THREE.Vector3;
  sit: boolean;
  phase: number;
  /** how much this person looks around, 0.6 .. 1.4 */
  lively: number;
}

const noRaycast = () => null;

function makeRig(a: Assets, person: Person, seat: Seat): Rig {
  const h = hash(person.id);
  const female = isFemale(person.name, h);
  const pool = a.models.map((m, i) => (m.female === female ? i : -1)).filter((i) => i >= 0);
  const mi = pool.length ? pool[(h >>> 5) % pool.length] : h % a.models.length;
  const model = a.models[mi];
  const root = cloneSkinned(model.scene);

  const skin = SKIN[(h >>> 7) % SKIN.length];
  const hair = HAIR[(h >>> 11) % HAIR.length];
  const trousers = TROUSERS[(h >>> 15) % TROUSERS.length];
  const shirt = fabric(person.color);

  const bones: Bones = {};
  root.traverse((o) => {
    if ((o as THREE.Bone).isBone) bones[o.name] = o;
    const m = o as THREE.SkinnedMesh;
    if (!m.isMesh) return;
    m.castShadow = true;
    m.receiveShadow = true;
    m.raycast = noRaycast; // taps go to the hit volume; raycasting skinned meshes is expensive
    const src = m.material as THREE.Material;
    const key = `${mi}:${src.name}`;
    switch (src.name) {
      case "Wolf3D_Outfit_Top":
        m.material = tint(a, key, src, shirt, CLOTH_GAIN);
        break;
      case "Wolf3D_Outfit_Bottom":
        m.material = tint(a, key, src, trousers, CLOTH_GAIN);
        break;
      case "Wolf3D_Body":
        m.material = tint(a, key, src, skin, 1);
        break;
      case "Wolf3D_Skin":
        m.material = tint(a, key, src, skin, 1, model.skinBase);
        break;
      case "Wolf3D_Hair":
      case "Wolf3D_Beard":
        m.material = tint(a, key, src, hair, 1);
        break;
      case "Wolf3D_Eye":
        m.castShadow = false;
        break;
      default:
        break;
    }
  });

  const build = 0.975 + ((h >>> 20) % 6) / 100; // 0.975 .. 1.025
  const k = model.scale * build;
  root.scale.setScalar(k);
  root.updateMatrixWorld(true);

  const sit = seat.pose === "sit";
  const sofa = seat.tableId === "sofa";
  const variant = sit
    ? sofa
      ? (h >>> 9) % 2
        ? SIT_PHONE
        : SIT_BACK
      : [SIT_TYPING, SIT_CUP, SIT_READING, SIT_TYPING, SIT_BACK, SIT_CUP, SIT_READING, SIT_TYPING][(h >>> 9) % 8]
    : (h >>> 9) % 2;
  const rnd: number[] = [];
  let seed = (h % 2147483646) + 1;
  for (let i = 0; i < 10; i++) {
    seed = (seed * 16807) % 2147483647;
    rnd.push(seed / 2147483647);
  }

  if (REQUIRED.every((n) => bones[n])) {
    // hip joints sit about 9 cm above the seat surface (soft tissue + cushion)
    poseRig(bones, seat.pose, variant, SEAT_HEIGHT + 0.09, sofa ? 0 : TABLE_HEIGHT, rnd, k);
    root.updateMatrixWorld(true);
  }

  // a phone for the poses that look at one
  if ((sit && variant === SIT_PHONE) || (!sit && variant === 1)) {
    const hand = bones.RightHand;
    if (hand) {
      const phone = new THREE.Mesh(a.phone, a.phoneMat);
      phone.position.set(0, 0.085, 0.03);
      phone.castShadow = true;
      phone.raycast = noRaycast;
      const screen = new THREE.Mesh(a.screen, a.screenMat);
      screen.position.z = 0.0045;
      screen.raycast = noRaycast;
      phone.add(screen);
      hand.add(phone);
    }
  }

  const headTop = new THREE.Vector3(0, sit ? 1.3 : 1.7, 0);
  if (bones.Head) {
    wpos(bones.Head, headTop);
    headTop.y += 0.225 * k;
    headTop.z += 0.02;
  }
  const grab = (o: THREE.Object3D | undefined) => (o ? o.quaternion.clone() : new THREE.Quaternion());

  return {
    root,
    spine: bones.Spine1 ?? null,
    chest: bones.Spine2 ?? null,
    neck: bones.Neck ?? null,
    head: bones.Head ?? null,
    hips: bones.Hips ?? null,
    spineQ: grab(bones.Spine1),
    chestQ: grab(bones.Spine2),
    neckQ: grab(bones.Neck),
    headQ: grab(bones.Head),
    hipsQ: grab(bones.Hips),
    headTop,
    sit,
    phase: ((h >>> 16) % 628) / 100,
    lively: 0.6 + ((h >>> 24) % 9) / 10,
  };
}

const _eul = new THREE.Euler();
const _iq = new THREE.Quaternion();

function offset(bone: THREE.Object3D | null, base: THREE.Quaternion, x: number, y: number, z: number) {
  if (bone) bone.quaternion.copy(base).multiply(_iq.setFromEuler(_eul.set(x, y, z)));
}

/** breathing, slow head turns, the odd glance and weight shift; a handful of quaternion writes per figure */
function idle(rig: Rig, time: number) {
  const t = time + rig.phase;
  const breath = Math.sin(t * 1.35);
  const l = rig.lively;
  // an occasional longer glance to one side, on a ~17 s cycle
  const g = (t * 0.058 + rig.phase) % 1;
  const glance = g > 0.82 ? Math.sin(((g - 0.82) / 0.18) * Math.PI) * (rig.phase > 3.14 ? 0.3 : -0.3) : 0;
  const yaw = (Math.sin(t * 0.31) * 0.07 + Math.sin(t * 0.127 + 1.7) * 0.06) * l + glance;
  const nod = Math.sin(t * 0.43 + 0.6) * 0.03 * l;
  offset(rig.spine, rig.spineQ, breath * 0.008, 0, Math.sin(t * 0.21) * 0.008);
  offset(rig.chest, rig.chestQ, -breath * 0.014, yaw * 0.12, 0);
  offset(rig.neck, rig.neckQ, nod * 0.4 + breath * 0.004, yaw * 0.35, 0);
  offset(rig.head, rig.headQ, nod * 0.6, yaw * 0.65, Math.sin(t * 0.19 + 2) * 0.015);
  if (!rig.sit) {
    const sway = Math.sin(t * 0.23) * 0.012;
    offset(rig.hips, rig.hipsQ, 0, Math.sin(t * 0.11) * 0.02, sway);
  }
}

const TMP = new THREE.Vector3();
const FWD = new THREE.Vector3();

/* ---------- floating tag ---------- */

function Tag({
  person,
  selected,
  expanded,
  onHover,
}: {
  person: Person;
  selected: boolean;
  expanded: boolean;
  onHover: (h: boolean) => void;
}) {
  const btn = useRef<HTMLButtonElement>(null);
  const id = person.id;


  // Native listeners: the Canvas listens on the wrapper this tag is portalled into, so we stop
  // the events before they reach it (otherwise onPointerMissed would deselect).
  useEffect(() => {
    const el = btn.current;
    if (!el) return;
    const stop = (e: Event) => e.stopPropagation();
    const click = (e: Event) => {
      e.stopPropagation();
      useStore.getState().select(id);
    };
    el.addEventListener("click", click);
    el.addEventListener("pointerdown", stop);
    el.addEventListener("pointerup", stop);
    return () => {
      el.removeEventListener("click", click);
      el.removeEventListener("pointerdown", stop);
      el.removeEventListener("pointerup", stop);
    };
  }, [id]);

  const parts = person.name.split(" ");
  const first = parts[0] === "Dr." && parts[1] ? `Dr. ${parts[1]}` : parts[0];
  const ringColor = person.isMe ? C.terracotta : "#ffffff";

  return (
    <button
      ref={btn}
      type="button"
      aria-label={`${person.name}, ${person.role}, ${STATUS_LABEL[person.status]}`}
      aria-pressed={selected}
      onMouseEnter={() => onHover(true)}
      onMouseLeave={() => onHover(false)}
      className="flex select-none flex-col items-center"
      style={{
        pointerEvents: "inherit",
        cursor: "pointer",
        background: "transparent",
        border: 0,
        padding: "4px 6px",
        minWidth: 48,
        minHeight: 48,
        touchAction: "manipulation",
        WebkitTapHighlightColor: "transparent",
        opacity: 1,
        transform: `scale(${selected ? 1.06 : 1})`,
        transformOrigin: "50% 100%",
        transition: "transform 320ms cubic-bezier(.2,.9,.3,1.3)",
      }}
    >
      <span className="relative block" style={{ width: 36, height: 36 }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={avatarUri(person.avatarSeed)}
          alt=""
          width={36}
          height={36}
          draggable={false}
          className="block rounded-full"
          style={{
            width: 36,
            height: 36,
            background: "#f6e7d2",
            boxShadow: `0 0 0 2px ${ringColor}, 0 3px 10px rgba(20,14,10,${selected ? 0.5 : 0.35})`,
          }}
        />
        <span
          className="absolute rounded-full"
          title={STATUS_LABEL[person.status]}
          style={{
            right: -2,
            bottom: -2,
            width: 11,
            height: 11,
            background: STATUS_COLOR[person.status],
            border: "2px solid #fff",
          }}
        />
        {person.waved && (
          <span
            className="absolute flex items-center justify-center rounded-full"
            aria-label="You waved"
            style={{
              left: -7,
              top: -7,
              width: 18,
              height: 18,
              fontSize: 11,
              lineHeight: 1,
              background: C.paper,
              boxShadow: "0 1px 3px rgba(59,42,30,.3)",
            }}
          >
            {"\u{1F44B}"}
          </span>
        )}
      </span>

      <span
        className="mt-1 flex flex-col items-center whitespace-nowrap"
        style={{
          padding: expanded ? "3px 10px 4px" : "1px 8px 2px",
          borderRadius: expanded ? 11 : 999,
          background: selected ? C.espresso : "rgba(251,245,234,.95)",
          color: selected ? C.paper : C.espresso,
          boxShadow: "0 1px 6px rgba(20,14,10,.3)",
        }}
      >
        <span className="flex items-center gap-1" style={{ fontSize: 12, fontWeight: 600, lineHeight: "16px" }}>
          {first}
          {person.isMe && (
            <span
              style={{
                fontSize: 9,
                fontWeight: 700,
                lineHeight: "12px",
                padding: "0 5px",
                borderRadius: 999,
                background: C.terracotta,
                color: "#fff",
              }}
            >
              You
            </span>
          )}
        </span>
        {expanded && (
          <span
            style={{
              fontSize: 10.5,
              lineHeight: "13px",
              color: selected ? "rgba(251,245,234,.82)" : C.mocha,
            }}
          >
            {hook(person)}
          </span>
        )}
      </span>
    </button>
  );
}

/* ---------- one figure ---------- */

/** beyond FADE_END the tag is hidden, and idle motion stops beyond IDLE_END */
const FADE_START = 11;
const FADE_END = 14;
const IDLE_END = 16;

const Figure = memo(function Figure({
  person,
  seat,
  selected,
  assets: a,
}: {
  person: Person;
  seat: Seat;
  selected: boolean;
  assets: Assets;
}) {
  const body = useRef<THREE.Group>(null);
  const ringMat = useRef<THREE.MeshBasicMaterial>(null);
  const tagWrap = useRef<HTMLDivElement>(null);
  const live = useRef<Rig | null>(null);
  const age = useRef(0);
  const tagScale = useRef(-1);
  const tagAlpha = useRef(-1);
  const [hovered, setHovered] = useState(false);

  const rig = useMemo(() => makeRig(a, person, seat), [a, person.id, person.name, person.color, seat]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    live.current = rig;
    return () => {
      live.current = null;
      rig.root.traverse((o) => {
        const m = o as THREE.SkinnedMesh;
        if (m.isSkinnedMesh) m.skeleton.dispose();
      });
    };
  }, [rig]);

  useEffect(() => {
    if (!hovered) return;
    document.body.style.cursor = "pointer";
    return () => {
      document.body.style.cursor = "";
    };
  }, [hovered]);

  useFrame((state, delta) => {
    const g = body.current;
    const r = live.current;
    if (!g || !r) return;
    const dt = Math.min(delta, 0.1);

    // arrival: settle in over ~0.45 s
    if (age.current < 0.45) {
      age.current += dt;
      const k = easeOutCubic(Math.min(age.current / 0.45, 1));
      g.scale.setScalar(0.86 + 0.14 * k);
      g.position.y = (1 - k) * -0.05;
    }

    const cam = state.camera;
    g.getWorldPosition(TMP);
    TMP.y += r.sit ? 1.1 : 1.5;
    const d = cam.position.distanceTo(TMP);
    const ahead = TMP.sub(cam.position).dot(cam.getWorldDirection(FWD));

    if (d < IDLE_END && ahead > -1.5) idle(r, state.clock.elapsedTime);

    // tags: constant-ish on screen, a little smaller with distance, gone when far or behind
    const el = tagWrap.current;
    if (el) {
      let s = THREE.MathUtils.clamp(1.3 - d * 0.075, 0.55, 1.1);
      let alpha = ahead < 0.15 ? 0 : 1 - THREE.MathUtils.smoothstep(d, FADE_START, FADE_END);
      if (selected) {
        s = Math.max(s, 1);
        if (ahead >= 0.15) alpha = 1;
      }
      if (Math.abs(s - tagScale.current) > 0.004) {
        tagScale.current = s;
        el.style.transform = `translateY(-50%) scale(${s.toFixed(3)})`;
      }
      if (Math.abs(alpha - tagAlpha.current) > 0.01) {
        tagAlpha.current = alpha;
        el.style.opacity = alpha.toFixed(2);
        el.style.visibility = alpha < 0.03 ? "hidden" : "visible";
        el.style.pointerEvents = alpha < 0.3 ? "none" : "auto";
      }
    }

    if (ringMat.current) ringMat.current.opacity = 0.5 + Math.sin(state.clock.elapsedTime * 2.2) * 0.12;
  });

  const sit = rig.sit;
  const sofa = seat.tableId === "sofa";
  // people pull their chair in a little; on the sofa they sit back
  const forward = sit ? (sofa ? -0.04 : 0.06) : 0;
  const top = rig.headTop;
  const expanded = selected || hovered;
  const hitH = top.y + 0.12;

  const onClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    useStore.getState().select(person.id);
  };

  return (
    <group position={[seat.pos[0], 0, seat.pos[1]]} rotation={[0, seat.rotY, 0]}>
      {selected && (
        <group position={[0, 0.012, sit ? -0.14 : 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <mesh geometry={a.halo} renderOrder={1}>
            <meshBasicMaterial color="#ffd9a0" transparent opacity={0.07} depthWrite={false} toneMapped={false} />
          </mesh>
          <mesh geometry={a.ring} position={[0, 0, 0.002]} renderOrder={2}>
            <meshBasicMaterial ref={ringMat} color="#ffe6c4" transparent opacity={0.5} depthWrite={false} toneMapped={false} />
          </mesh>
        </group>
      )}

      {/* the models face +z; seats face -z */}
      <group ref={body} position={[0, 0, -forward]} rotation={[0, Math.PI, 0]} scale={0.86}>
        <primitive object={rig.root} />
      </group>

      {/* generous invisible tap target (the only thing on a figure that is raycast) */}
      <mesh
        geometry={a.hit}
        material={a.hitMat}
        position={[0, hitH / 2, sit ? -forward - 0.16 : 0]}
        scale={[sit ? 1.05 : 1, hitH, sit ? 1.3 : 1]}
        onClick={onClick}
        onPointerOver={(e) => {
          e.stopPropagation();
          setHovered(true);
        }}
        onPointerOut={() => setHovered(false)}
      />

      <Html
        center
        position={[-top.x, top.y + 0.07, -forward - top.z]}
        zIndexRange={selected ? [38, 34] : hovered ? [33, 31] : [30, 0]}
        occlude={false}
        style={{ pointerEvents: "none" }}
      >
        {/* bottom edge of the tag sits on the anchor, so it never covers the face */}
        <div
          ref={tagWrap}
          style={{ transformOrigin: "50% 100%", transform: "translateY(-50%)", transition: "opacity 200ms linear" }}
        >
          <Tag person={person} selected={selected} expanded={expanded} onHover={setHovered} />
        </div>
      </Html>
    </group>
  );
});

/* ---------- all people ---------- */

export default function People() {
  const people = useStore((s) => s.people);
  const selectedId = useStore((s) => s.selectedId);
  const gltfs = useGLTF(URLS, false, false);
  const assets = useMemo(() => makeAssets(gltfs.map((g) => g.scene)), [gltfs]);

  useEffect(
    () => () => {
      for (const g of [assets.hit, assets.ring, assets.halo, assets.phone, assets.screen]) g.dispose();
      for (const m of [assets.hitMat, assets.phoneMat, assets.screenMat]) m.dispose();
      assets.tinted.forEach((m) => m.dispose());
      assets.tinted.clear();
    },
    [assets],
  );

  return (
    <group>
      {people.map((p) => {
        const seat = seatById(p.seatId);
        return seat ? (
          <Figure key={p.id} person={p} seat={seat} selected={p.id === selectedId} assets={assets} />
        ) : null;
      })}
    </group>
  );
}

for (const url of URLS) useGLTF.preload(url, false, false);

"use client";

import { useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { RoundedBox } from "@react-three/drei";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { ROOM, SEATS, SEAT_HEIGHT, TABLES, TABLE_HEIGHT, type Seat } from "@/lib/layout";

/* ------------------------------------------------------------------ */
/* Palette                                                             */
/* ------------------------------------------------------------------ */

const C = {
  cream: "#f3e6d3",
  paper: "#fbf5ea",
  espresso: "#3b2a1e",
  mocha: "#7a5c45",
  terracotta: "#e2725b",
  sage: "#7d9a78",
  honey: "#e0a94a",
  oak: "#c99a66",
  oakDark: "#a97c50",
  wallGreen: "#4a6652",
  chalk: "#2c3630",
  leaf: "#6d8f68",
  leafLight: "#93b086",
  leafDark: "#56775a",
  steel: "#d9d3c7",
  plinth: "#ead9c0",
} as const;

const ACCENTS = [C.terracotta, C.sage, C.honey] as const;
const PLANK_TONES = ["#c8996a", "#bf8d5c", "#d1a473", "#b98755", "#c49364", "#cc9f70"] as const;
const BOOK_TONES = [C.terracotta, C.sage, C.honey, C.paper, C.mocha, C.cream, "#c9805f", "#9db39a"] as const;

/* ------------------------------------------------------------------ */
/* Instancing helper                                                   */
/* ------------------------------------------------------------------ */

type V3 = [number, number, number];
interface Inst {
  p: V3;
  s?: V3;
  r?: V3;
  c?: string;
}

function Instanced({
  geometry,
  material,
  items,
  cast = true,
  receive = true,
}: {
  geometry: THREE.BufferGeometry;
  material: THREE.Material;
  items: Inst[];
  cast?: boolean;
  receive?: boolean;
}) {
  const ref = useRef<THREE.InstancedMesh>(null);

  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const o = new THREE.Object3D();
    const col = new THREE.Color();
    items.forEach((it, i) => {
      o.position.set(it.p[0], it.p[1], it.p[2]);
      if (it.r) o.rotation.set(it.r[0], it.r[1], it.r[2]);
      else o.rotation.set(0, 0, 0);
      if (it.s) o.scale.set(it.s[0], it.s[1], it.s[2]);
      else o.scale.set(1, 1, 1);
      o.updateMatrix();
      mesh.setMatrixAt(i, o.matrix);
      mesh.setColorAt(i, col.set(it.c ?? "#ffffff"));
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [items]);

  if (items.length === 0) return null;
  return (
    <instancedMesh
      ref={ref}
      args={[geometry, material, items.length]}
      castShadow={cast}
      receiveShadow={receive}
    />
  );
}

/* ------------------------------------------------------------------ */
/* Deterministic random                                                */
/* ------------------------------------------------------------------ */

function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ------------------------------------------------------------------ */
/* Layout derived from the shared floor plan                           */
/* ------------------------------------------------------------------ */

const HW = ROOM.width / 2;
const HD = ROOM.depth / 2;
const WALL_T = 0.2;
const COUNTER_H = 1.05;

const tableOf = (kind: string) => TABLES.find((t) => t.kind === kind);
const seatOf = (id: string): Seat | undefined => SEATS.find((s) => s.id === id);

interface Scene {
  planks: Inst[];
  boxes: Inst[];
  rboxes: Inst[];
  cyls: Inst[];
  pots: Inst[];
  blobs: Inst[];
  shades: Inst[];
  bulbs: Inst[];
  windows: { z: number; len: number }[];
  lights: { p: V3; i: number; d: number }[];
  laptops: { p: V3; ry: number }[];
}

function buildScene(): Scene {
  const rand = rng(11);
  const pick = <T,>(arr: readonly T[]): T => arr[Math.floor(rand() * arr.length) % arr.length];

  const planks: Inst[] = [];
  const boxes: Inst[] = [];
  const rboxes: Inst[] = [];
  const cyls: Inst[] = [];
  const pots: Inst[] = [];
  const blobs: Inst[] = [];
  const shades: Inst[] = [];
  const bulbs: Inst[] = [];
  const lights: Scene["lights"] = [];
  const laptops: Scene["laptops"] = [];

  const box = (p: V3, s: V3, c: string, r?: V3) => boxes.push({ p, s, c, r });
  const rbox = (p: V3, s: V3, c: string, r?: V3) => rboxes.push({ p, s, c, r });
  const cyl = (p: V3, s: V3, c: string, r?: V3) => cyls.push({ p, s, c, r });

  const cup = (x: number, y: number, z: number, c: string = C.paper) => {
    cyl([x, y + 0.045, z], [0.075, 0.09, 0.075], c);
    cyl([x, y + 0.091, z], [0.056, 0.004, 0.056], C.espresso);
  };

  const plant = (x: number, z: number, baseY: number, k: number, potColor: string, tall = false) => {
    const ph = 0.34 * k;
    const pd = 0.4 * k;
    pots.push({ p: [x, baseY + ph / 2, z], s: [pd, ph, pd], c: potColor });
    cyl([x, baseY + ph - 0.004, z], [pd * 0.86, 0.02, pd * 0.86], C.espresso);
    let top = baseY + ph;
    if (tall) {
      cyl([x, top + 0.3 * k, z], [0.05 * k, 0.6 * k, 0.05 * k], C.mocha);
      top += 0.5 * k;
    }
    blobs.push({ p: [x, top + 0.24 * k, z], s: [0.6 * k, 0.56 * k, 0.6 * k], c: C.leaf });
    const tones = [C.leafLight, C.leafDark, C.sage, C.leafLight];
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + rand() * 0.8;
      const d = (0.18 + rand() * 0.1) * k;
      const s = (0.3 + rand() * 0.14) * k;
      blobs.push({
        p: [x + Math.cos(a) * d, top + (0.14 + rand() * 0.34) * k, z + Math.sin(a) * d],
        s: [s, s * 0.9, s],
        c: tones[i],
        r: [rand(), rand() * 3, rand()],
      });
    }
  };

  const pendant = (x: number, y: number, z: number, topY: number, c: string, k = 1) => {
    const shadeH = 0.22 * k;
    const cordFrom = y + shadeH / 2;
    cyl([x, (cordFrom + topY) / 2, z], [0.016, topY - cordFrom, 0.016], C.espresso);
    cyl([x, cordFrom + 0.02, z], [0.06 * k, 0.05, 0.06 * k], C.espresso);
    shades.push({ p: [x, y, z], s: [0.38 * k, shadeH, 0.38 * k], c });
    bulbs.push({ p: [x, y - 0.07 * k, z], s: [0.11 * k, 0.11 * k, 0.11 * k] });
  };

  /* ---------------- floor planks ---------------- */
  const plankW = 0.4;
  const rows = Math.round(ROOM.depth / plankW);
  for (let i = 0; i < rows; i++) {
    const z = -HD + (i + 0.5) * plankW;
    let x = -HW;
    let first = true;
    while (x < HW - 0.001) {
      let len = first ? 0.8 + rand() * 2.4 : 1.8 + rand() * 1.8;
      first = false;
      if (x + len > HW - 0.5) len = HW - x;
      planks.push({
        p: [x + len / 2, -0.015, z],
        s: [len - 0.014, 0.03, plankW - 0.014],
        c: pick(PLANK_TONES),
      });
      x += len;
    }
  }

  /* ---------------- walls ---------------- */
  const wallH = ROOM.wallHeight;
  const wallBase = -0.03;
  const wallFullH = wallH - wallBase;
  const wallCY = wallBase + wallFullH / 2;

  // back wall (accent green) + trim
  box([-WALL_T / 2, wallCY, -HD - WALL_T / 2], [ROOM.width + WALL_T, wallFullH, WALL_T], C.wallGreen);
  box([0, 0.07, -HD + 0.015], [ROOM.width, 0.14, 0.03], C.mocha);
  box([-WALL_T / 2, wallH + 0.035, -HD - WALL_T / 2 + 0.02], [ROOM.width + WALL_T + 0.06, 0.07, WALL_T + 0.1], C.cream);
  // wainscot rail
  box([0, 1.12, -HD + 0.012], [ROOM.width, 0.05, 0.025], "#3f5846");

  // left wall with three window openings
  const lx = -HW - WALL_T / 2;
  const sillY = 0.8;
  const headY = 2.7;
  const winSpans: [number, number][] = [
    [-4.2, -1.9],
    [-1.1, 1.1],
    [1.9, 4.2],
  ];
  box([lx, (wallBase + sillY) / 2, 0], [WALL_T, sillY - wallBase, ROOM.depth], C.paper);
  box([lx, (headY + wallH) / 2, 0], [WALL_T, wallH - headY, ROOM.depth], C.paper);
  const pillarEdges = [-HD, ...winSpans.flat(), HD];
  for (let i = 0; i < pillarEdges.length; i += 2) {
    const a = pillarEdges[i];
    const b = pillarEdges[i + 1];
    box([lx, (sillY + headY) / 2, (a + b) / 2], [WALL_T, headY - sillY, b - a], C.paper);
  }
  box([lx, wallH + 0.035, 0], [WALL_T + 0.1, 0.07, ROOM.depth + 0.06], C.cream);
  box([-HW + 0.015, 0.07, 0], [0.03, 0.14, ROOM.depth], C.mocha);

  const windows = winSpans.map(([a, b]) => ({ z: (a + b) / 2, len: b - a }));
  const midY = (sillY + headY) / 2;
  for (const w of windows) {
    // frame
    box([lx + 0.03, sillY + 0.03, w.z], [0.1, 0.06, w.len], C.mocha);
    box([lx + 0.03, headY - 0.03, w.z], [0.1, 0.06, w.len], C.mocha);
    box([lx + 0.03, midY, w.z - w.len / 2 + 0.03], [0.1, headY - sillY, 0.06], C.mocha);
    box([lx + 0.03, midY, w.z + w.len / 2 - 0.03], [0.1, headY - sillY, 0.06], C.mocha);
    // mullions
    box([lx + 0.03, midY, w.z], [0.07, headY - sillY, 0.045], C.mocha);
    box([lx + 0.03, 2.12, w.z], [0.07, 0.045, w.len], C.mocha);
    // inner sill ledge
    box([-HW + 0.11, sillY, w.z], [0.26, 0.05, w.len + 0.16], C.oak);
  }
  // little things on the window sills
  plant(-HW + 0.13, windows[0].z - 0.6, sillY + 0.025, 0.42, C.paper);
  plant(-HW + 0.13, windows[2].z + 0.55, sillY + 0.025, 0.46, C.terracotta);
  cup(-HW + 0.13, sillY + 0.025, windows[1].z + 0.7, C.honey);

  /* ---------------- chairs ---------------- */
  SEATS.forEach((seat, i) => {
    if (seat.pose !== "sit" || seat.tableId === "sofa") return;
    const [x, z] = seat.pos;
    const ry = seat.rotY;
    const cs = Math.cos(ry);
    const sn = Math.sin(ry);
    const at = (ax: number, ay: number, az: number): V3 => [x + ax * cs + az * sn, ay, z - ax * sn + az * cs];
    const rot: V3 = [0, ry, 0];
    const accent = ACCENTS[i % ACCENTS.length];
    const legH = SEAT_HEIGHT - 0.06;

    rbox(at(0, SEAT_HEIGHT - 0.03, 0), [0.44, 0.06, 0.44], C.oak, rot);
    rbox(at(0, SEAT_HEIGHT + 0.37, 0.215), [0.42, 0.26, 0.05], accent, rot);
    for (const sx of [-0.17, 0.17]) {
      for (const sz of [-0.17, 0.17]) cyl(at(sx, legH / 2, sz), [0.04, legH, 0.04], C.espresso);
      cyl(at(sx * 0.9, SEAT_HEIGHT + 0.11, 0.215), [0.035, 0.34, 0.035], C.espresso);
    }
    box(at(0, 0.2, 0.17), [0.34, 0.025, 0.025], C.espresso, rot);
  });

  /* ---------------- round tables ---------------- */
  TABLES.filter((t) => t.kind === "round").forEach((t, i) => {
    const [x, z] = t.pos;
    const d = t.size[0];
    cyl([x, TABLE_HEIGHT - 0.025, z], [d, 0.05, d], C.paper);
    cyl([x, TABLE_HEIGHT - 0.06, z], [d * 0.9, 0.025, d * 0.9], C.oakDark);
    cyl([x, (TABLE_HEIGHT - 0.05) / 2, z], [0.08, TABLE_HEIGHT - 0.05, 0.08], C.espresso);
    cyl([x, 0.02, z], [0.5, 0.04, 0.5], C.espresso);
    cup(x - 0.22, TABLE_HEIGHT, z + 0.12, i === 1 ? C.terracotta : C.paper);
    cup(x + 0.2, TABLE_HEIGHT, z - 0.14, i === 2 ? C.honey : C.paper);
    // bud vase
    cyl([x + 0.02, TABLE_HEIGHT + 0.06, z + 0.02], [0.06, 0.12, 0.06], ACCENTS[i % 3]);
    blobs.push({ p: [x + 0.02, TABLE_HEIGHT + 0.19, z + 0.02], s: [0.16, 0.16, 0.16], c: C.leafLight });
  });

  /* ---------------- long communal table ---------------- */
  const long = tableOf("long");
  if (long) {
    const [x, z] = long.pos;
    const [w, d] = long.size;
    for (const sx of [-1, 1]) {
      const ex = x + sx * (w / 2 - 0.45);
      box([ex, (TABLE_HEIGHT - 0.07) / 2, z], [0.09, TABLE_HEIGHT - 0.07, d - 0.3], C.mocha);
      box([ex, 0.03, z], [0.14, 0.06, d - 0.12], C.mocha);
    }
    box([x, 0.3, z], [w - 0.9, 0.07, 0.07], C.mocha);
    box([x, TABLE_HEIGHT - 0.1, z], [w - 0.7, 0.06, 0.3], C.oakDark);

    // table runner + centre pieces
    box([x, TABLE_HEIGHT + 0.004, z], [1.5, 0.008, 0.26], C.cream);
    plant(x, z, TABLE_HEIGHT + 0.008, 0.55, C.terracotta);
    cyl([x - 0.5, TABLE_HEIGHT + 0.07, z], [0.09, 0.13, 0.09], C.honey);
    cyl([x + 0.5, TABLE_HEIGHT + 0.05, z + 0.02], [0.11, 0.09, 0.11], C.sage);

    // laptops in front of some seats (screen faces the sitter)
    const lap = (id: string) => {
      const s = seatOf(id);
      if (!s) return;
      const toward = Math.sign(z - s.pos[1]) || 1;
      laptops.push({ p: [s.pos[0], TABLE_HEIGHT, s.pos[1] + toward * 0.62], ry: s.rotY });
    };
    ["long-b0", "long-f1", "long-b2", "long-f3"].forEach(lap);

    // cups, notebooks, a phone
    const tz = (id: string, side: number, off: number): [number, number] | null => {
      const s = seatOf(id);
      if (!s) return null;
      const toward = Math.sign(z - s.pos[1]) || 1;
      return [s.pos[0] + side, s.pos[1] + toward * off];
    };
    const cupsAt: [string, number, number, string][] = [
      ["long-b0", 0.3, 0.6, C.paper],
      ["long-f0", -0.1, 0.62, C.terracotta],
      ["long-b1", 0.05, 0.58, C.paper],
      ["long-f1", 0.3, 0.6, C.paper],
      ["long-b2", -0.3, 0.6, C.honey],
      ["long-f2", 0.08, 0.6, C.paper],
      ["long-b3", 0.1, 0.56, C.sage],
      ["long-f3", -0.3, 0.62, C.paper],
    ];
    for (const [id, side, off, c] of cupsAt) {
      const q = tz(id, side, off);
      if (q) cup(q[0], TABLE_HEIGHT, q[1], c);
    }
    const books: [string, number, string, number][] = [
      ["long-f0", 0.22, C.sage, 0.2],
      ["long-b1", -0.25, C.terracotta, -0.15],
      ["long-f2", -0.25, C.honey, 0.1],
      ["long-b3", -0.25, C.paper, -0.25],
    ];
    for (const [id, side, c, ry] of books) {
      const q = tz(id, side, 0.66);
      if (q) rbox([q[0], TABLE_HEIGHT + 0.012, q[1]], [0.19, 0.024, 0.26], c, [0, ry, 0]);
    }

    // pendants over the table, hung from a beam that runs out of the left wall
    const beamY = wallH - 0.14;
    const beamEnd = x + w / 2 - 0.3;
    box([(-HW + beamEnd) / 2, beamY, z], [beamEnd + HW, 0.1, 0.1], C.mocha);
    [-1.4, 0, 1.4].forEach((dx, i) => pendant(x + dx, 2.36, z, beamY, ACCENTS[i % 3]));
    lights.push({ p: [x - 1.0, 2.2, z], i: 7, d: 7 }, { p: [x + 1.0, 2.2, z], i: 7, d: 7 });
  }

  /* ---------------- coffee bar ---------------- */
  const counter = tableOf("counter");
  if (counter) {
    const [x, z] = counter.pos;
    const [w, d] = counter.size;
    const front = z + d / 2;
    const top = COUNTER_H;

    // front slats + kick plate
    const n = Math.floor((w - 0.3) / 0.19);
    for (let i = 0; i < n; i++) {
      const sx = x - ((n - 1) * 0.19) / 2 + i * 0.19;
      box([sx, 0.54, front - 0.005], [0.13, 0.8, 0.04], i % 2 ? C.oak : C.oakDark);
    }
    box([x, 0.06, front - 0.03], [w - 0.1, 0.12, 0.04], C.espresso);

    // espresso machine
    const mx = x + w / 2 - 1.05;
    box([mx, top + 0.03, z], [0.8, 0.06, 0.56], C.espresso);
    rbox([mx, top + 0.3, z - 0.1], [0.8, 0.44, 0.36], C.terracotta);
    box([mx, top + 0.535, z - 0.02], [0.84, 0.03, 0.54], C.steel);
    box([mx, top + 0.075, z + 0.12], [0.66, 0.03, 0.26], C.steel);
    for (const gx of [-0.2, 0.2]) {
      cyl([mx + gx, top + 0.44, z + 0.14], [0.11, 0.1, 0.11], C.steel);
      box([mx + gx, top + 0.39, z + 0.25], [0.03, 0.03, 0.16], C.espresso);
      cup(mx + gx, top + 0.09, z + 0.14);
    }
    cyl([mx - 0.3, top + 0.36, z + 0.09], [0.07, 0.02, 0.07], C.paper, [Math.PI / 2, 0, 0]);
    cyl([mx + 0.3, top + 0.36, z + 0.09], [0.07, 0.02, 0.07], C.paper, [Math.PI / 2, 0, 0]);
    cyl([mx + 0.39, top + 0.3, z + 0.2], [0.02, 0.26, 0.02], C.steel, [0.5, 0, -0.3]);
    for (let i = 0; i < 4; i++) cup(mx - 0.27 + i * 0.18, top + 0.55, z - 0.12, i % 2 ? C.cream : C.paper);

    // grinder
    const gx = mx + 0.72;
    box([gx, top + 0.16, z - 0.05], [0.2, 0.32, 0.26], C.espresso);
    box([gx, top + 0.02, z + 0.02], [0.24, 0.04, 0.36], C.espresso);
    pots.push({ p: [gx, top + 0.44, z - 0.05], s: [0.24, 0.24, 0.24], c: C.honey });
    cyl([gx, top + 0.57, z - 0.05], [0.25, 0.02, 0.25], C.espresso);

    // pastry case: base, shelf and pastries (glass is a separate mesh)
    const px = x - 0.2;
    box([px, top + 0.03, z], [1.2, 0.06, 0.62], C.oak);
    box([px, top + 0.27, z], [1.12, 0.02, 0.5], C.oakDark);
    for (let i = 0; i < 6; i++) {
      const tx = px - 0.44 + i * 0.176;
      cyl([tx, top + 0.085, z + 0.1], [0.11, 0.05, 0.11], i % 2 ? C.honey : "#c9805f");
      cyl([tx, top + 0.085, z - 0.1], [0.1, 0.05, 0.1], i % 3 ? C.cream : C.mocha);
      blobs.push({ p: [tx, top + 0.32, z], s: [0.12, 0.09, 0.12], c: i % 2 ? C.honey : C.terracotta });
    }

    // till tablet, cup stacks, jar, small plant
    const rx = x - w / 2 + 0.75;
    cyl([rx, top + 0.01, z + 0.05], [0.16, 0.02, 0.16], C.espresso);
    cyl([rx, top + 0.08, z + 0.05], [0.03, 0.14, 0.03], C.espresso);
    box([rx, top + 0.2, z + 0.08], [0.26, 0.18, 0.016], C.espresso, [-0.45, 0, 0]);
    box([rx, top + 0.2, z + 0.09], [0.23, 0.15, 0.006], C.paper, [-0.45, 0, 0]);
    cyl([rx + 0.5, top + 0.13, z - 0.05], [0.08, 0.26, 0.08], C.paper);
    cyl([rx + 0.61, top + 0.09, z - 0.02], [0.08, 0.18, 0.08], C.cream);
    cyl([rx + 0.95, top + 0.08, z + 0.2], [0.11, 0.16, 0.11], C.honey);
    cyl([rx + 0.95, top + 0.17, z + 0.2], [0.12, 0.02, 0.12], C.espresso);
    plant(x - w / 2 + 0.28, z, top, 0.6, C.paper);

    // pendant row on a rail braced to the back wall
    const railY = wallH - 0.14;
    const pz = z + 0.18;
    box([x, railY, pz], [w - 0.6, 0.05, 0.05], C.espresso);
    for (const sx of [-1, 1]) {
      const bx = x + sx * (w / 2 - 0.5);
      box([bx, railY, (pz - HD) / 2], [0.05, 0.05, pz + HD], C.espresso);
    }
    [-2.1, -0.7, 0.7, 2.1].forEach((dx, i) => pendant(x + dx, 2.42, pz, railY, i % 2 ? C.honey : C.paper, 0.85));
    lights.push({ p: [x, 2.25, pz + 0.1], i: 9, d: 8 });
  }

  /* ---------------- back wall: menu board, shelves, bookshelf ---------------- */
  {
    const wz = -HD;
    const cx = counter ? counter.pos[0] : 0;

    // chalk menu board with abstract lines only (no wordmark)
    const bw = 3.0;
    const bh = 1.2;
    const by = 2.2;
    box([cx, by, wz + 0.035], [bw + 0.14, bh + 0.14, 0.07], C.oak);
    box([cx, by, wz + 0.075], [bw, bh, 0.02], C.chalk);
    for (let col = 0; col < 3; col++) {
      const x0 = cx - bw / 2 + 0.2 + col * 0.95;
      box([x0 + 0.24, by + 0.42, wz + 0.09], [0.48, 0.05, 0.008], C.honey);
      for (let row = 0; row < 5; row++) {
        const lw = 0.3 + rand() * 0.28;
        const ly = by + 0.26 - row * 0.15;
        box([x0 + lw / 2, ly, wz + 0.09], [lw, 0.028, 0.008], C.paper);
        box([x0 + 0.72, ly, wz + 0.09], [0.09, 0.028, 0.008], C.cream);
      }
    }
    // tiny chalk doodle: a cup outline made of strokes
    const dx0 = cx + bw / 2 - 0.3;
    box([dx0, by - 0.42, wz + 0.09], [0.2, 0.022, 0.008], C.paper);
    box([dx0 - 0.09, by - 0.35, wz + 0.09], [0.022, 0.14, 0.008], C.paper);
    box([dx0 + 0.09, by - 0.35, wz + 0.09], [0.022, 0.14, 0.008], C.paper);

    // open shelves either side of the board
    const shelfSets: [number, number][] = [
      [cx - 3.25, 2.2],
      [cx + 3.05, 1.9],
    ];
    for (const [sx, sw] of shelfSets) {
      for (const sy of [1.5, 2.08, 2.66]) {
        box([sx, sy, wz + 0.15], [sw, 0.045, 0.3], C.oak);
        box([sx - sw / 2 + 0.12, sy - 0.08, wz + 0.08], [0.04, 0.14, 0.16], C.espresso);
        box([sx + sw / 2 - 0.12, sy - 0.08, wz + 0.08], [0.04, 0.14, 0.16], C.espresso);
        let ix = sx - sw / 2 + 0.2;
        while (ix < sx + sw / 2 - 0.15) {
          const kind = rand();
          const base = sy + 0.0225;
          if (kind < 0.42) {
            // coffee bag with a paper label band
            const c = pick(ACCENTS);
            rbox([ix, base + 0.125, wz + 0.15], [0.17, 0.25, 0.11], c);
            box([ix, base + 0.12, wz + 0.208], [0.11, 0.07, 0.006], C.paper);
            ix += 0.25;
          } else if (kind < 0.68) {
            cup(ix, base, wz + 0.15, pick([C.paper, C.cream, C.terracotta] as const));
            cup(ix + 0.1, base, wz + 0.17, C.paper);
            ix += 0.3;
          } else if (kind < 0.86) {
            cyl([ix, base + 0.1, wz + 0.15], [0.13, 0.2, 0.13], C.honey);
            cyl([ix, base + 0.21, wz + 0.15], [0.14, 0.025, 0.14], C.espresso);
            ix += 0.26;
          } else {
            plant(ix + 0.03, wz + 0.15, base, 0.42, C.paper);
            ix += 0.34;
          }
        }
      }
    }

    // bookshelf in the back-right corner
    const bx = HW - 1.05;
    const bz = wz + 0.18;
    const bsW = 1.5;
    const bsH = 2.05;
    box([bx, bsH / 2, wz + 0.02], [bsW, bsH, 0.03], C.mocha);
    for (const sx of [-1, 1]) box([bx + sx * (bsW / 2 - 0.025), bsH / 2, bz], [0.05, bsH, 0.36], C.oak);
    const levels = [0.06, 0.55, 1.04, 1.53, 2.03];
    levels.forEach((ly, li) => {
      box([bx, ly, bz], [bsW, 0.045, 0.36], C.oak);
      if (li === levels.length - 1) return;
      let ix = bx - bsW / 2 + 0.09;
      const end = bx + bsW / 2 - 0.09;
      while (ix < end - 0.06) {
        if (rand() < 0.14 && ix < end - 0.3) {
          if (rand() < 0.5) plant(ix + 0.12, bz + 0.02, ly + 0.0225, 0.4, C.terracotta);
          else cyl([ix + 0.1, ly + 0.11, bz + 0.02], [0.14, 0.18, 0.14], C.cream);
          ix += 0.27;
          continue;
        }
        const bwid = 0.045 + rand() * 0.05;
        const bhgt = 0.26 + rand() * 0.14;
        const lean = rand() < 0.1 ? 0.18 : 0;
        box([ix + bwid / 2, ly + 0.0225 + bhgt / 2, bz + 0.02], [bwid, bhgt, 0.22 + rand() * 0.05], pick(BOOK_TONES), [0, 0, lean]);
        ix += bwid + 0.006 + lean * 0.3;
      }
    });
    plant(bx - 0.35, bz, 2.055, 0.5, C.paper);
    rbox([bx + 0.3, 2.055 + 0.05, bz], [0.36, 0.1, 0.26], C.honey);
    rbox([bx + 0.3, 2.055 + 0.14, bz], [0.3, 0.08, 0.22], C.terracotta);

    // wall clock above the bookshelf
    cyl([bx, 2.72, wz + 0.03], [0.5, 0.05, 0.5], C.espresso, [Math.PI / 2, 0, 0]);
    cyl([bx, 2.72, wz + 0.045], [0.43, 0.04, 0.43], C.paper, [Math.PI / 2, 0, 0]);
    box([bx + 0.045, 2.765, wz + 0.07], [0.022, 0.16, 0.006], C.espresso, [0, 0, -0.6]);
    box([bx - 0.05, 2.72, wz + 0.07], [0.1, 0.02, 0.006], C.espresso);
  }

  /* ---------------- lounge: coffee table, lamp, sofa feet ---------------- */
  const sofaT = tableOf("sofa");
  if (sofaT) {
    const [x, z] = sofaT.pos;
    const [w, d] = sofaT.size;
    const h = 0.4;
    for (const sx of [-1, 1])
      for (const sz of [-1, 1])
        cyl([x + sx * (w / 2 - 0.12), (h - 0.05) / 2, z + sz * (d / 2 - 0.1)], [0.05, h - 0.05, 0.05], C.espresso);
    box([x, 0.14, z], [w - 0.3, 0.025, d - 0.25], C.oakDark);
    cup(x - 0.3, h, z + 0.12, C.terracotta);
    cup(x + 0.36, h, z - 0.1);
    rbox([x + 0.05, h + 0.012, z + 0.08], [0.3, 0.024, 0.22], C.sage, [0, 0.3, 0]);
    rbox([x + 0.06, h + 0.034, z + 0.08], [0.26, 0.02, 0.19], C.paper, [0, 0.12, 0]);
    plant(x - 0.02, z - 0.2, h, 0.34, C.paper);

    // floor lamp at the open end of the sofa
    const a = seatOf("sofa-a");
    const lxp = (a ? a.pos[0] : x) - 1.0;
    const lzp = (a ? a.pos[1] : z) + 0.55;
    cyl([lxp, 0.02, lzp], [0.34, 0.04, 0.34], C.espresso);
    cyl([lxp, 0.8, lzp], [0.03, 1.56, 0.03], C.espresso);
    shades.push({ p: [lxp, 1.68, lzp], s: [0.5, 0.32, 0.5], c: C.paper });
    bulbs.push({ p: [lxp, 1.62, lzp], s: [0.13, 0.13, 0.13] });
    lights.push({ p: [lxp + 0.5, 1.75, lzp - 0.5], i: 6, d: 6 });
  }

  /* ---------------- floor plants ---------------- */
  plant(-HW + 0.6, HD - 0.65, 0, 1.25, C.terracotta, true);
  plant(-HW + 0.55, 0.3, 0, 1.0, C.paper);
  plant(-HW + 0.6, -HD + 0.6, 0, 1.15, C.honey, true);
  plant(HW - 0.5, 0.75, 0, 1.05, C.paper, true);
  plant(HW - 0.4, HD - 0.4, 0, 0.9, C.terracotta);
  plant(counter ? counter.pos[0] + counter.size[0] / 2 + 0.55 : 3, -HD + 0.5, 0, 1.0, C.terracotta, true);

  return { planks, boxes, rboxes, cyls, pots, blobs, shades, bulbs, windows, lights, laptops };
}

/* ------------------------------------------------------------------ */
/* Component                                                           */
/* ------------------------------------------------------------------ */

export default function Cafe() {
  const scene = useMemo(() => buildScene(), []);

  const geo = useMemo(
    () => ({
      box: new THREE.BoxGeometry(1, 1, 1),
      rbox: new RoundedBoxGeometry(1, 1, 1, 2, 0.14),
      cyl: new THREE.CylinderGeometry(0.5, 0.5, 1, 14),
      pot: new THREE.CylinderGeometry(0.5, 0.36, 1, 10),
      blob: new THREE.IcosahedronGeometry(0.5, 1),
      shade: new THREE.CylinderGeometry(0.2, 0.5, 1, 12, 1, true),
    }),
    [],
  );

  const mat = useMemo(() => {
    const flat = (color: string, extra: THREE.MeshStandardMaterialParameters = {}) =>
      new THREE.MeshStandardMaterial({ color, flatShading: true, roughness: 0.85, metalness: 0, ...extra });
    return {
      inst: flat("#ffffff"),
      instSoft: flat("#ffffff", { roughness: 0.95 }),
      shade: flat("#ffffff", { side: THREE.DoubleSide, emissive: "#ffb866", emissiveIntensity: 0.18 }),
      bulb: flat("#fff1cf", { emissive: "#ffc36b", emissiveIntensity: 2.4 }),
      glass: flat("#ffe2ad", {
        emissive: "#ffcf8a",
        emissiveIntensity: 0.75,
        transparent: true,
        opacity: 0.42,
        roughness: 0.2,
        depthWrite: false,
      }),
      caseGlass: flat("#ffffff", { transparent: true, opacity: 0.22, roughness: 0.1, depthWrite: false }),
      plinth: flat(C.plinth, { roughness: 1 }),
      seam: flat("#8a6442"),
      oak: flat(C.oak, { roughness: 0.7 }),
      walnut: flat("#5c4232", { roughness: 0.8 }),
      paper: flat(C.paper, { roughness: 0.6 }),
      sofa: flat(C.sage, { roughness: 1 }),
      sofaLight: flat("#93ae8d", { roughness: 1 }),
      terracotta: flat(C.terracotta, { roughness: 1 }),
      honey: flat(C.honey, { roughness: 1 }),
      rug: flat("#d9826c", { roughness: 1 }),
      rugInner: flat("#f0dcb9", { roughness: 1 }),
      laptop: flat("#cfc8bc", { roughness: 0.45, metalness: 0.25 }),
      screen: flat("#fdf6e6", { emissive: "#ffe9c2", emissiveIntensity: 0.9 }),
    };
  }, []);

  const long = tableOf("long");
  const counter = tableOf("counter");
  const sofaT = tableOf("sofa");
  const sa = seatOf("sofa-a");
  const sb = seatOf("sofa-b");
  const sc = seatOf("sofa-c");

  // L-shaped sofa derived from its three seats
  const sofa = useMemo(() => {
    if (!sa || !sb || !sc) return null;
    const zA = (sa.pos[1] + sb.pos[1]) / 2;
    const xC = sc.pos[0];
    const depth = 0.8;
    const x0 = Math.min(sa.pos[0], sb.pos[0]) - 0.6;
    const xSeatEnd = xC + depth / 2;
    const x1 = xSeatEnd + 0.25;
    const z0 = sc.pos[1] - 0.65;
    const zSeatEnd = zA + depth / 2;
    const z1 = zSeatEnd + 0.25;
    return { zA, xC, depth, x0, x1, xSeatEnd, z0, z1, zSeatEnd };
  }, [sa, sb, sc]);

  const baseH = SEAT_HEIGHT - 0.08 - 0.07; // sofa plinth body between feet and cushions

  return (
    <group>
      {/* ---------- lighting: golden hour ---------- */}
      <hemisphereLight args={["#fff0d6", "#b98a5e", 0.95]} />
      <directionalLight
        position={[-11, 9.5, 6]}
        intensity={2.7}
        color="#ffd09a"
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-bias={-0.0004}
        shadow-normalBias={0.04}
      >
        <orthographicCamera attach="shadow-camera" args={[-10.5, 10.5, 9, -9, 1, 40]} />
      </directionalLight>
      {scene.lights.map((l, i) => (
        <pointLight key={i} position={l.p} intensity={l.i} distance={l.d} decay={2} color="#ffb869" />
      ))}

      {/* ---------- plinth + floor ---------- */}
      <RoundedBox
        args={[ROOM.width + 1.3, 0.62, ROOM.depth + 1.3]}
        radius={0.14}
        smoothness={3}
        position={[-0.05, -0.34, -0.05]}
        material={mat.plinth}
        receiveShadow
      />
      <mesh geometry={geo.box} material={mat.seam} position={[0, -0.02, 0]} scale={[ROOM.width, 0.02, ROOM.depth]} />
      <Instanced geometry={geo.box} material={mat.instSoft} items={scene.planks} cast={false} />

      {/* ---------- everything instanced ---------- */}
      <Instanced geometry={geo.box} material={mat.inst} items={scene.boxes} />
      <Instanced geometry={geo.rbox} material={mat.inst} items={scene.rboxes} />
      <Instanced geometry={geo.cyl} material={mat.inst} items={scene.cyls} />
      <Instanced geometry={geo.pot} material={mat.inst} items={scene.pots} />
      <Instanced geometry={geo.blob} material={mat.instSoft} items={scene.blobs} />
      <Instanced geometry={geo.shade} material={mat.shade} items={scene.shades} receive={false} />
      <Instanced geometry={geo.blob} material={mat.bulb} items={scene.bulbs} cast={false} receive={false} />

      {/* ---------- window glass (warm glow) ---------- */}
      {scene.windows.map((w, i) => (
        <mesh
          key={i}
          geometry={geo.box}
          material={mat.glass}
          position={[-HW - WALL_T / 2, 1.75, w.z]}
          scale={[0.04, 1.9, w.len]}
        />
      ))}

      {/* ---------- long communal table ---------- */}
      {long && (
        <RoundedBox
          args={[long.size[0], 0.07, long.size[1]]}
          radius={0.03}
          smoothness={2}
          position={[long.pos[0], TABLE_HEIGHT - 0.035, long.pos[1]]}
          material={mat.oak}
          castShadow
          receiveShadow
        />
      )}
      {scene.laptops.map((l, i) => (
        <group key={i} position={l.p} rotation={[0, l.ry, 0]}>
          <mesh geometry={geo.box} material={mat.laptop} position={[0, 0.009, 0]} scale={[0.34, 0.018, 0.23]} castShadow />
          <group position={[0, 0.018, -0.115]} rotation={[-0.32, 0, 0]}>
            <mesh geometry={geo.box} material={mat.laptop} position={[0, 0.11, 0]} scale={[0.34, 0.22, 0.014]} castShadow />
            <mesh geometry={geo.box} material={mat.screen} position={[0, 0.11, 0.009]} scale={[0.3, 0.18, 0.004]} />
          </group>
        </group>
      ))}

      {/* ---------- coffee bar ---------- */}
      {counter && (
        <group position={[counter.pos[0], 0, counter.pos[1]]}>
          <RoundedBox
            args={[counter.size[0], COUNTER_H - 0.06, counter.size[1] - 0.06]}
            radius={0.04}
            smoothness={2}
            position={[0, (COUNTER_H - 0.06) / 2, -0.03]}
            material={mat.walnut}
            castShadow
            receiveShadow
          />
          <RoundedBox
            args={[counter.size[0] + 0.16, 0.07, counter.size[1] + 0.1]}
            radius={0.03}
            smoothness={2}
            position={[0, COUNTER_H - 0.035, 0]}
            material={mat.paper}
            castShadow
            receiveShadow
          />
          <mesh
            geometry={geo.box}
            material={mat.caseGlass}
            position={[-0.2, COUNTER_H + 0.27, 0]}
            scale={[1.18, 0.44, 0.6]}
          />
        </group>
      )}

      {/* ---------- lounge ---------- */}
      {sofaT && (
        <>
          <RoundedBox
            args={[4.0, 0.02, 3.3]}
            radius={0.009}
            smoothness={1}
            position={[sofaT.pos[0] + 0.2, 0.01, sofaT.pos[1] + 0.45]}
            material={mat.rug}
            receiveShadow
          />
          <mesh
            geometry={geo.box}
            material={mat.rugInner}
            position={[sofaT.pos[0] + 0.2, 0.012, sofaT.pos[1] + 0.45]}
            scale={[3.6, 0.022, 2.9]}
            receiveShadow
          />
          <mesh
            geometry={geo.box}
            material={mat.rug}
            position={[sofaT.pos[0] + 0.2, 0.014, sofaT.pos[1] + 0.45]}
            scale={[3.3, 0.024, 2.6]}
            receiveShadow
          />
          <RoundedBox
            args={[sofaT.size[0], 0.06, sofaT.size[1]]}
            radius={0.028}
            smoothness={2}
            position={[sofaT.pos[0], 0.37, sofaT.pos[1]]}
            material={mat.oak}
            castShadow
            receiveShadow
          />
        </>
      )}

      {sofa && (
        <group>
          {/* bases */}
          <RoundedBox
            args={[sofa.xSeatEnd - sofa.x0, baseH, sofa.depth]}
            radius={0.06}
            smoothness={2}
            position={[(sofa.x0 + sofa.xSeatEnd) / 2, 0.08 + baseH / 2, sofa.zA]}
            material={mat.sofa}
            castShadow
            receiveShadow
          />
          <RoundedBox
            args={[sofa.depth, baseH, sofa.zA - sofa.depth / 2 - sofa.z0 + 0.1]}
            radius={0.06}
            smoothness={2}
            position={[sofa.xC, 0.08 + baseH / 2, (sofa.z0 + sofa.zA - sofa.depth / 2 + 0.1) / 2]}
            material={mat.sofa}
            castShadow
            receiveShadow
          />
          {/* backs */}
          <RoundedBox
            args={[sofa.x1 - sofa.x0, 0.9, 0.25]}
            radius={0.09}
            smoothness={2}
            position={[(sofa.x0 + sofa.x1) / 2, 0.08 + 0.45, sofa.zSeatEnd + 0.125]}
            material={mat.sofa}
            castShadow
            receiveShadow
          />
          <RoundedBox
            args={[0.25, 0.9, sofa.zSeatEnd - sofa.z0]}
            radius={0.09}
            smoothness={2}
            position={[sofa.xSeatEnd + 0.125, 0.08 + 0.45, (sofa.z0 + sofa.zSeatEnd) / 2]}
            material={mat.sofa}
            castShadow
            receiveShadow
          />
          {/* arms */}
          <RoundedBox
            args={[0.22, 0.6, sofa.depth + 0.25]}
            radius={0.08}
            smoothness={2}
            position={[sofa.x0 - 0.08, 0.08 + 0.3, sofa.zA + 0.125]}
            material={mat.sofa}
            castShadow
            receiveShadow
          />
          <RoundedBox
            args={[sofa.depth + 0.25, 0.6, 0.22]}
            radius={0.08}
            smoothness={2}
            position={[sofa.xC + 0.125, 0.08 + 0.3, sofa.z0 - 0.08]}
            material={mat.sofa}
            castShadow
            receiveShadow
          />
          {/* seat cushions, top exactly at SEAT_HEIGHT */}
          {(() => {
            const span = sofa.xC - sofa.depth / 2 - sofa.x0;
            const cw = span / 2;
            const y = SEAT_HEIGHT - 0.045;
            const zB0 = sofa.z0;
            const zB1 = sofa.zA - sofa.depth / 2;
            return (
              <>
                {[0, 1].map((i) => (
                  <RoundedBox
                    key={i}
                    args={[cw - 0.03, 0.09, sofa.depth - 0.04]}
                    radius={0.04}
                    smoothness={2}
                    position={[sofa.x0 + cw * (i + 0.5), y, sofa.zA]}
                    material={mat.sofaLight}
                    castShadow
                    receiveShadow
                  />
                ))}
                <RoundedBox
                  args={[sofa.depth - 0.04, 0.09, sofa.depth - 0.04]}
                  radius={0.04}
                  smoothness={2}
                  position={[sofa.xC, y, sofa.zA]}
                  material={mat.sofaLight}
                  castShadow
                  receiveShadow
                />
                <RoundedBox
                  args={[sofa.depth - 0.04, 0.09, zB1 - zB0 - 0.03]}
                  radius={0.04}
                  smoothness={2}
                  position={[sofa.xC, y, (zB0 + zB1) / 2]}
                  material={mat.sofaLight}
                  castShadow
                  receiveShadow
                />
              </>
            );
          })()}
          {/* throw pillows tucked into the corner and the far arm */}
          <RoundedBox
            args={[0.36, 0.34, 0.14]}
            radius={0.06}
            smoothness={2}
            position={[sofa.xC + 0.12, SEAT_HEIGHT + 0.19, sofa.zA + 0.24]}
            rotation={[-0.25, -0.7, 0]}
            material={mat.terracotta}
            castShadow
          />
          <RoundedBox
            args={[0.34, 0.32, 0.14]}
            radius={0.06}
            smoothness={2}
            position={[sofa.x0 + 0.2, SEAT_HEIGHT + 0.18, sofa.zA + 0.27]}
            rotation={[-0.3, 0.35, 0]}
            material={mat.honey}
            castShadow
          />
          {/* feet */}
          {(
            [
              [sofa.x0 + 0.05, sofa.zA - 0.3],
              [sofa.x0 + 0.05, sofa.z1 - 0.1],
              [sofa.x1 - 0.1, sofa.z1 - 0.1],
              [sofa.x1 - 0.1, sofa.z0 + 0.05],
              [sofa.xC - 0.3, sofa.z0 + 0.05],
              [sofa.xC - 0.3, sofa.zA - 0.3],
            ] as [number, number][]
          ).map(([fx, fz], i) => (
            <mesh key={i} geometry={geo.cyl} material={mat.walnut} position={[fx, 0.05, fz]} scale={[0.07, 0.1, 0.07]} />
          ))}
        </group>
      )}
    </group>
  );
}

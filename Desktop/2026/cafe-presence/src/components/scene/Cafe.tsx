"use client";

import { useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { Environment, useTexture } from "@react-three/drei";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { ROOM, SEATS, SEAT_HEIGHT, TABLES, TABLE_HEIGHT, type Seat } from "@/lib/layout";

/* ------------------------------------------------------------------ */
/* Palette: matched to photos of standard-format Third Wave Coffee      */
/* outlets (SprintCo Mumbai set, Restore Koramangala flagship).         */
/* ------------------------------------------------------------------ */

const P = {
  wall: "#eadfcb", // warm off-white textured plaster
  ceiling: "#f3eee4",
  maroon: "#6e2427", // oxblood ceiling tray
  tileDark: "#8b8580", // diagonal checker floor
  tileLight: "#cdc6b9",
  grout: "#77716a",
  terrazzo: "#e8e1d1", // counter front
  seat: "#5c4c52", // banquette seat (aubergine grey)
  back: "#b9afa3", // banquette back pad (greige)
  pad: "#dccfb8", // chair seat pad (cream)
  cane: "#d9c49c",
  teal: "#2f4f48", // tub armchairs
  charcoal: "#57555a",
  black: "#1b1b1c",
  brass: "#b89455",
  steel: "#c9c9c6",
  navy: "#1e3f73", // brand blue (cups, bag labels)
  blue: "#2463ad", // menu screens
  jute: "#b48e60",
  bag: "#1d1c1b",
  kraft: "#b58a5a",
  white: "#f4f1ea",
  coffee: "#3a2417",
  leafA: "#3f6b3a",
  leafB: "#527f47",
  leafC: "#2f5a33",
  terracotta: "#b9623f",
  soil: "#2e241c",
} as const;

/** Light levels, tune here. */
const LIGHT = {
  env: 0.5,
  hemi: 0.14,
  sun: 6.5,
  fill: 0.3,
  pendant: 6,
  spot: 34,
  bar: 10,
  led: 2.6,
  wash: 6,
} as const;

/* ------------------------------------------------------------------ */
/* Types + helpers                                                     */
/* ------------------------------------------------------------------ */

type V3 = [number, number, number];
type Col = string | THREE.Color;
interface Inst {
  p: V3;
  s: V3;
  r?: V3;
  c?: Col;
}
interface Solid {
  geo: THREE.BufferGeometry;
  mat: THREE.Material;
  p: V3;
  r?: V3;
  cast?: boolean;
  receive?: boolean;
}

type GeoKey = "box" | "rbox" | "cyl" | "taper" | "sphere" | "leaf" | "tub";
type MatKey = "oak" | "metal" | "matte" | "gloss" | "fabric" | "leaf" | "glow" | "screen";
type BucketKey = `${GeoKey}|${MatKey}`;

const HW = ROOM.width / 2;
const HD = ROOM.depth / 2;
const H = ROOM.wallHeight;
const COUNTER_H = 1.05;

const GLOW_HOT = new THREE.Color().setRGB(4.2, 3.1, 1.9);
const GLOW_SOFT = new THREE.Color().setRGB(2.0, 1.55, 1.05);
const GLOW_LED = new THREE.Color().setRGB(3.0, 2.2, 1.3);

const tableOf = (kind: string) => TABLES.find((t) => t.kind === kind);
const seatOf = (id: string): Seat | undefined => SEATS.find((s) => s.id === id);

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

/** Local frame at a floor point rotated by ry (same convention as SEATS.rotY). */
function frame(x: number, z: number, ry: number) {
  const cs = Math.cos(ry);
  const sn = Math.sin(ry);
  return {
    at: (ax: number, ay: number, az: number): V3 => [x + ax * cs + az * sn, ay, z - ax * sn + az * cs],
    rot: (rx = 0, rz = 0): V3 => [rx, ry, rz],
  };
}

/** Rewrites UVs to world metres by dominant normal axis, so textures keep a real-world scale. */
function worldUV<T extends THREE.BufferGeometry>(geo: T): T {
  const pos = geo.attributes.position;
  const nor = geo.attributes.normal;
  const uv = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    const ax = Math.abs(nor.getX(i));
    const ay = Math.abs(nor.getY(i));
    const az = Math.abs(nor.getZ(i));
    let u: number;
    let v: number;
    if (ay >= ax && ay >= az) {
      u = pos.getZ(i);
      v = pos.getX(i); // grain runs along x on horizontal faces
    } else if (ax >= az) {
      u = pos.getZ(i);
      v = pos.getY(i);
    } else {
      u = pos.getX(i);
      v = pos.getY(i);
    }
    uv[i * 2] = u;
    uv[i * 2 + 1] = v;
  }
  geo.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  return geo;
}

const wb = (w: number, h: number, d: number) => worldUV(new THREE.BoxGeometry(w, h, d));
const wr = (w: number, h: number, d: number, r: number) =>
  worldUV(new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2 - 0.001, h / 2 - 0.001, d / 2 - 0.001)));

/* ------------------------------------------------------------------ */
/* Procedural textures (canvas)                                        */
/* ------------------------------------------------------------------ */

function canvas(w: number, h: number) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d") as CanvasRenderingContext2D;
  return { c, ctx };
}

function finish(c: HTMLCanvasElement, repeat = false) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

function makeFloorTex() {
  const { c, ctx } = canvas(512, 512);
  const rand = rng(3);
  for (let i = 0; i < 2; i++)
    for (let j = 0; j < 2; j++) {
      ctx.fillStyle = (i + j) % 2 ? P.tileLight : P.tileDark;
      ctx.fillRect(i * 256, j * 256, 256, 256);
    }
  for (let i = 0; i < 9000; i++) {
    const g = rand() < 0.5 ? 255 : 0;
    ctx.fillStyle = `rgba(${g},${g},${g},${0.02 + rand() * 0.04})`;
    ctx.fillRect(rand() * 512, rand() * 512, 1 + rand() * 3, 1 + rand() * 3);
  }
  ctx.fillStyle = P.grout;
  for (const k of [0, 256]) {
    ctx.fillRect(k - 1, 0, 2, 512);
    ctx.fillRect(0, k - 1, 512, 2);
  }
  ctx.fillRect(511, 0, 1, 512);
  ctx.fillRect(0, 511, 512, 1);
  const t = finish(c, true);
  t.repeat.set(1 / 1.2, 1 / 1.2); // one repeat = 2 x 0.6 m tiles
  t.rotation = Math.PI / 4; // laid on the diagonal
  return t;
}

function makeTerrazzoTex() {
  const S = 1024;
  const { c, ctx } = canvas(S, S);
  const rand = rng(21);
  ctx.fillStyle = P.terrazzo;
  ctx.fillRect(0, 0, S, S);
  const chips = ["#8f8a80", "#5d5a55", "#b79a7a", "#6f7a5c", "#c9c2b4", "#3e3b38", "#a8663f", "#d8d2c6", "#9a9388"];
  for (let i = 0; i < 2600; i++) {
    const cx = rand() * S;
    const cy = rand() * S;
    const r = 2 + rand() * rand() * 13;
    const n = 4 + Math.floor(rand() * 3);
    const a0 = rand() * 6.28;
    const pts: [number, number][] = [];
    for (let k = 0; k < n; k++) {
      const a = a0 + (k / n) * 6.28;
      const rr = r * (0.55 + rand() * 0.6);
      pts.push([Math.cos(a) * rr, Math.sin(a) * rr]);
    }
    ctx.fillStyle = chips[Math.floor(rand() * chips.length)];
    for (const ox of [-S, 0, S])
      for (const oy of [-S, 0, S]) {
        if (cx + ox < -30 || cx + ox > S + 30 || cy + oy < -30 || cy + oy > S + 30) continue;
        ctx.beginPath();
        pts.forEach(([px, py], k) => (k ? ctx.lineTo(cx + ox + px, cy + oy + py) : ctx.moveTo(cx + ox + px, cy + oy + py)));
        ctx.closePath();
        ctx.fill();
      }
  }
  const t = finish(c, true);
  t.repeat.set(1 / 1.6, 1 / 1.6);
  return t;
}

/** Hand-drawn style coffee doodles, charcoal line on wall colour. Generic, no brand marks. */
function makeMuralTex() {
  const W = 2048;
  const Hh = 732;
  const { c, ctx } = canvas(W, Hh);
  const rand = rng(77);
  ctx.fillStyle = P.wall;
  ctx.fillRect(0, 0, W, Hh);
  ctx.strokeStyle = "#5a5651";
  ctx.fillStyle = "#5a5651";
  ctx.lineWidth = 5;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  const steam = (x: number, y: number) => {
    for (const dx of [-14, 0, 14]) {
      ctx.beginPath();
      ctx.moveTo(x + dx, y);
      ctx.bezierCurveTo(x + dx - 12, y - 14, x + dx + 12, y - 26, x + dx, y - 40);
      ctx.stroke();
    }
  };
  const cup = (x: number, y: number, s: number) => {
    ctx.beginPath();
    ctx.moveTo(x - 40 * s, y - 28 * s);
    ctx.lineTo(x + 40 * s, y - 28 * s);
    ctx.lineTo(x + 30 * s, y + 28 * s);
    ctx.lineTo(x - 30 * s, y + 28 * s);
    ctx.closePath();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x + 44 * s, y - 4 * s, 16 * s, -1.3, 1.5);
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(x, y + 38 * s, 56 * s, 8 * s, 0, 0, 6.28);
    ctx.stroke();
    steam(x, y - 40 * s);
  };
  const moka = (x: number, y: number, s: number) => {
    ctx.beginPath();
    ctx.moveTo(x - 26 * s, y - 50 * s);
    ctx.lineTo(x + 26 * s, y - 50 * s);
    ctx.lineTo(x + 16 * s, y);
    ctx.lineTo(x + 34 * s, y + 56 * s);
    ctx.lineTo(x - 34 * s, y + 56 * s);
    ctx.lineTo(x - 16 * s, y);
    ctx.closePath();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x - 16 * s, y);
    ctx.lineTo(x + 16 * s, y);
    ctx.moveTo(x + 24 * s, y - 40 * s);
    ctx.lineTo(x + 52 * s, y - 30 * s);
    ctx.lineTo(x + 46 * s, y + 6 * s);
    ctx.moveTo(x - 8 * s, y - 50 * s);
    ctx.lineTo(x, y - 64 * s);
    ctx.lineTo(x + 8 * s, y - 50 * s);
    ctx.stroke();
  };
  const bean = (x: number, y: number, s: number, a: number) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(a);
    ctx.beginPath();
    ctx.ellipse(0, 0, 22 * s, 14 * s, 0, 0, 6.28);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-20 * s, 0);
    ctx.bezierCurveTo(-6 * s, -8 * s, 6 * s, 8 * s, 20 * s, 0);
    ctx.stroke();
    ctx.restore();
  };
  const heart = (x: number, y: number, s: number) => {
    ctx.beginPath();
    ctx.arc(x, y, 62 * s, 0, 6.28);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x, y, 50 * s, 0, 6.28);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x, y + 24 * s);
    ctx.bezierCurveTo(x - 44 * s, y - 6 * s, x - 14 * s, y - 34 * s, x, y - 10 * s);
    ctx.bezierCurveTo(x + 14 * s, y - 34 * s, x + 44 * s, y - 6 * s, x, y + 24 * s);
    ctx.stroke();
  };
  const sun = (x: number, y: number, s: number) => {
    ctx.beginPath();
    ctx.arc(x, y, 60 * s, Math.PI, 0);
    ctx.lineTo(x - 60 * s, y);
    ctx.stroke();
    for (let i = 0; i <= 8; i++) {
      const a = Math.PI + (i / 8) * Math.PI;
      ctx.beginPath();
      ctx.moveTo(x + Math.cos(a) * 74 * s, y + Math.sin(a) * 74 * s);
      ctx.lineTo(x + Math.cos(a) * 100 * s, y + Math.sin(a) * 100 * s);
      ctx.stroke();
    }
    for (let i = 1; i < 4; i++) {
      ctx.beginPath();
      ctx.moveTo(x - 60 * s + i * 8, y - i * 13 * s);
      ctx.lineTo(x + 60 * s - i * 8, y - i * 13 * s);
      ctx.stroke();
    }
  };
  const pill = (x: number, y: number, text: string) => {
    ctx.font = "700 30px Helvetica, Arial, sans-serif";
    const w = ctx.measureText(text).width + 56;
    ctx.beginPath();
    ctx.roundRect(x - w / 2, y - 26, w, 52, 26);
    ctx.stroke();
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text, x, y + 2);
  };
  const frames = (x: number, y: number) => {
    for (let i = 0; i < 4; i++) ctx.strokeRect(x + i * 46, y, 32, 32);
  };
  const leafSprig = (x: number, y: number, s: number) => {
    ctx.beginPath();
    ctx.moveTo(x, y + 50 * s);
    ctx.lineTo(x, y - 50 * s);
    ctx.stroke();
    for (let i = 0; i < 4; i++) {
      const yy = y + 30 * s - i * 24 * s;
      for (const d of [-1, 1]) {
        ctx.beginPath();
        ctx.ellipse(x + d * 16 * s, yy - 8 * s, 15 * s, 7 * s, d * -0.6, 0, 6.28);
        ctx.stroke();
      }
    }
  };

  const words = ["BREW", "ROAST", "POUR", "SIP", "AROMA", "SLOW"];
  const cols = 9;
  const rows = 3;
  let wi = 0;
  for (let i = 0; i < cols; i++)
    for (let j = 0; j < rows; j++) {
      const x = ((i + 0.5) / cols) * W + (rand() - 0.5) * 50;
      const y = ((j + 0.5) / rows) * Hh + (rand() - 0.5) * 40;
      const k = (i * 5 + j * 3 + Math.floor(rand() * 2)) % 9;
      const s = 0.8 + rand() * 0.35;
      if (k === 0) cup(x, y, s);
      else if (k === 1) moka(x, y, s * 0.9);
      else if (k === 2) {
        bean(x - 20, y, s, 0.5);
        bean(x + 26, y + 16, s, -0.7);
        bean(x + 6, y - 30, s * 0.8, 1.3);
      } else if (k === 3) heart(x, y, s);
      else if (k === 4) sun(x, y + 30, s);
      else if (k === 5) pill(x, y, words[wi++ % words.length]);
      else if (k === 6) leafSprig(x, y, s);
      else if (k === 7) {
        frames(x - 80, y - 16);
        pill(x, y + 58, words[wi++ % words.length]);
      } else cup(x, y, s * 0.75);
    }
  // dotted connector lines
  ctx.setLineDash([2, 14]);
  ctx.lineWidth = 4;
  for (let j = 1; j < rows; j++) {
    ctx.beginPath();
    ctx.moveTo(40, (j / rows) * Hh);
    for (let x = 40; x < W - 40; x += 120) ctx.lineTo(x, (j / rows) * Hh + Math.sin(x * 0.01 + j) * 14);
    ctx.stroke();
  }
  return finish(c);
}

/** Four digital menu screens side by side: plausible layout, unreadable text bars. */
function makeMenuTex() {
  const W = 2048;
  const Hh = 256;
  const { c, ctx } = canvas(W, Hh);
  const rand = rng(5);
  for (let i = 0; i < 4; i++) {
    const x0 = i * 512;
    const blue = i === 2;
    ctx.fillStyle = blue ? P.blue : "#f7f6f2";
    ctx.fillRect(x0, 0, 512, Hh);
    ctx.fillStyle = blue ? "#ffffff" : P.navy;
    ctx.fillRect(x0 + 24, 20, 150 + rand() * 60, 14);
    const colsN = blue ? 2 : 3;
    for (let cI = 0; cI < colsN; cI++) {
      const cx = x0 + 24 + cI * (464 / colsN);
      ctx.fillStyle = blue ? "#dbe8f8" : P.blue;
      ctx.fillRect(cx, 52, 70 + rand() * 40, 8);
      for (let r = 0; r < 9; r++) {
        const y = 74 + r * 15;
        ctx.fillStyle = blue ? "rgba(255,255,255,0.85)" : "#4b4f57";
        ctx.fillRect(cx, y, 46 + rand() * 50, 5);
        ctx.fillStyle = blue ? "rgba(255,255,255,0.6)" : "#8a8f98";
        ctx.fillRect(cx + 464 / colsN - 50, y, 18, 5);
      }
    }
    if (i === 0 || i === 3 || blue) {
      const tones = ["#c9a27a", "#e8d9c0", "#8a5a36", "#f0e7d8"];
      for (let k = 0; k < 3; k++) {
        const px = x0 + 330 + k * 56;
        const py = blue ? 60 : 208;
        ctx.fillStyle = tones[Math.floor(rand() * tones.length)];
        ctx.beginPath();
        ctx.roundRect(px - 16, py - 30, 32, 44, 6);
        ctx.fill();
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(px - 16, py - 30, 32, 9);
      }
    }
    // soft blue wave along the bottom
    ctx.fillStyle = blue ? "#3f7fc8" : "#c9dcf3";
    ctx.beginPath();
    ctx.moveTo(x0, Hh);
    for (let x = 0; x <= 512; x += 16) ctx.lineTo(x0 + x, Hh - 16 - Math.sin((x / 512) * 6.28 * 1.5 + i) * 8);
    ctx.lineTo(x0 + 512, Hh);
    ctx.closePath();
    ctx.fill();
  }
  return c;
}

function makeNeonTex() {
  const { c, ctx } = canvas(1024, 512);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.shadowColor = "#ffc978";
  ctx.shadowBlur = 26;
  ctx.fillStyle = "#fff3d6";
  ctx.strokeStyle = "#fff3d6";
  ctx.font = "italic 600 150px 'Snell Roundhand', 'Brush Script MT', 'Segoe Script', cursive";
  for (let i = 0; i < 2; i++) {
    ctx.fillText("but first,", 512, 170);
    ctx.fillText("coffee", 512, 345);
  }
  ctx.lineWidth = 8;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(250, 450);
  ctx.bezierCurveTo(420, 420, 600, 480, 780, 440);
  ctx.stroke();
  return finish(c);
}

function makeRibTex() {
  const { c, ctx } = canvas(64, 4);
  const g = ctx.createLinearGradient(0, 0, 64, 0);
  g.addColorStop(0, "#6f6455");
  g.addColorStop(0.5, "#ffffff");
  g.addColorStop(1, "#6f6455");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 4);
  const t = finish(c, true);
  t.repeat.set(36, 1);
  return t;
}

/** Equirect sky with a soft low skyline and trees, drawn small so filtering blurs it. */
function makeSkyTex() {
  const W = 1024;
  const Hh = 512;
  const { c, ctx } = canvas(W, Hh);
  const rand = rng(9);
  const g = ctx.createLinearGradient(0, 0, 0, Hh / 2);
  g.addColorStop(0, "#8fb6e0");
  g.addColorStop(0.7, "#cfe1f1");
  g.addColorStop(1, "#f4efe6");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, Hh / 2);
  ctx.fillStyle = "#b9b2a6";
  ctx.fillRect(0, Hh / 2, W, Hh / 2);
  const tones = ["#d9d2c6", "#c8c0b4", "#e4ddd0", "#c3cace", "#d3c4b2"];
  let x = 0;
  while (x < W) {
    const w = 18 + rand() * 40;
    const h = 14 + rand() * 46;
    ctx.fillStyle = tones[Math.floor(rand() * tones.length)];
    ctx.fillRect(x, Hh / 2 - h, w, h + 2);
    ctx.fillStyle = "rgba(90,100,115,0.22)";
    for (let wy = Hh / 2 - h + 4; wy < Hh / 2 - 3; wy += 6)
      for (let wx = x + 3; wx < x + w - 3; wx += 5) ctx.fillRect(wx, wy, 2, 3);
    x += w + rand() * 10;
  }
  // street trees: clusters of small muted blobs
  for (let i = 0; i < 46; i++) {
    const tx = rand() * W;
    const th = 10 + rand() * 8;
    ctx.fillStyle = "#6b5a48";
    ctx.fillRect(tx - 0.5, Hh / 2 - th, 1.5, th);
    for (let k = 0; k < 9; k++) {
      ctx.fillStyle = ["#6f8f63", "#7c9a6c", "#5f7f58", "#8aa57a"][Math.floor(rand() * 4)];
      ctx.beginPath();
      ctx.arc(tx + (rand() - 0.5) * 12, Hh / 2 - th - rand() * 8, 2.5 + rand() * 3, 0, 6.28);
      ctx.fill();
    }
  }
  // daylight haze
  const hz = ctx.createLinearGradient(0, Hh / 2 - 70, 0, Hh / 2 + 10);
  hz.addColorStop(0, "rgba(255,252,245,0)");
  hz.addColorStop(1, "rgba(255,252,245,0.45)");
  ctx.fillStyle = hz;
  ctx.fillRect(0, Hh / 2 - 70, W, 80);
  const t = finish(c);
  t.wrapS = THREE.RepeatWrapping;
  return t;
}

/* ------------------------------------------------------------------ */
/* Materials                                                           */
/* ------------------------------------------------------------------ */

type Maps = THREE.Texture[];

function prep(src: THREE.Texture, repeat: number, color: boolean) {
  const t = src.clone();
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat, repeat);
  t.colorSpace = color ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.anisotropy = 8;
  t.needsUpdate = true;
  return t;
}

function buildMaterials(maps: Maps) {
  const [oakD, oakN, oakR, plaN, plaR, conN, conR, fabN, fabR] = maps;
  const std = (p: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial(p);
  const oakTint = new THREE.Color().setRGB(1.3, 1.03, 0.76);
  const ns = (v: number) => new THREE.Vector2(v, v);

  const menuCanvas = makeMenuTex();
  const screens = [0, 1, 2, 3].map((i) => {
    const t = finish(menuCanvas);
    t.repeat.set(0.25, 1);
    t.offset.set(i * 0.25, 0);
    return new THREE.MeshBasicMaterial({ map: t, color: new THREE.Color().setRGB(1.25, 1.25, 1.25) });
  });

  return {
    // architecture
    floor: std({
      map: makeFloorTex(),
      normalMap: prep(conN, 1 / 2.4, false),
      normalScale: ns(0.25),
      roughnessMap: prep(conR, 1 / 2.4, false),
      roughness: 0.55,
    }),
    plaster: std({
      color: P.wall,
      normalMap: prep(plaN, 1 / 2.2, false),
      normalScale: ns(0.5),
      roughnessMap: prep(plaR, 1 / 2.2, false),
      roughness: 1,
    }),
    ceiling: std({ color: P.ceiling, normalMap: prep(plaN, 1 / 3, false), normalScale: ns(0.25), roughness: 0.95 }),
    maroon: std({ color: P.maroon, roughness: 0.9 }),
    oakW: std({
      map: prep(oakD, 1 / 0.8, true),
      normalMap: prep(oakN, 1 / 0.8, false),
      normalScale: ns(0.6),
      roughnessMap: prep(oakR, 1 / 0.8, false),
      roughness: 0.85,
      color: oakTint,
    }),
    terrazzo: std({ map: makeTerrazzoTex(), roughness: 0.32 }),
    whiteTop: std({ color: "#ece8e0", roughness: 0.3 }),
    seat: std({
      color: P.seat,
      normalMap: prep(fabN, 5, false),
      normalScale: ns(0.8),
      roughnessMap: prep(fabR, 5, false),
      roughness: 1,
    }),
    back: std({
      color: P.back,
      normalMap: prep(fabN, 5, false),
      normalScale: ns(0.8),
      roughnessMap: prep(fabR, 5, false),
      roughness: 1,
    }),
    jute: std({ color: P.jute, normalMap: prep(fabN, 9, false), normalScale: ns(1.4), roughness: 1 }),
    black: std({ color: P.black, roughness: 0.55, metalness: 0.4 }),
    brass: std({ color: P.brass, roughness: 0.3, metalness: 0.95 }),
    mirror: std({ color: "#f3f3f3", roughness: 0.03, metalness: 1, envMapIntensity: 1.4 }),
    glass: new THREE.MeshPhysicalMaterial({
      color: "#dcebe6",
      transparent: true,
      opacity: 0.13,
      roughness: 0.03,
      metalness: 0,
      envMapIntensity: 1.3,
      depthWrite: false,
    }),
    caseGlass: new THREE.MeshPhysicalMaterial({
      color: "#ffffff",
      transparent: true,
      opacity: 0.16,
      roughness: 0.02,
      envMapIntensity: 1.5,
      depthWrite: false,
    }),
    mural: std({ map: makeMuralTex(), roughness: 0.95 }),
    neon: new THREE.MeshBasicMaterial({
      map: makeNeonTex(),
      transparent: true,
      depthWrite: false,
      color: new THREE.Color().setRGB(2.4, 2.0, 1.45),
    }),
    pendant: std({
      color: "#fff6e6",
      emissive: "#ffcf93",
      emissiveMap: makeRibTex(),
      emissiveIntensity: 1.7,
      roughness: 0.15,
    }),
    sky: new THREE.MeshBasicMaterial({
      map: makeSkyTex(),
      side: THREE.BackSide,
      color: new THREE.Color().setRGB(1.9, 1.9, 1.9),
      fog: false,
    }),
    pave: std({ color: "#b3ab9e", normalMap: prep(conN, 1 / 2, false), normalScale: ns(0.5), roughness: 0.95 }),
    road: std({ color: "#4a4947", roughness: 0.95 }),
    screens,

    // instanced (white base, per-instance colour)
    oak: std({
      map: prep(oakD, 1, true),
      normalMap: prep(oakN, 1, false),
      normalScale: ns(0.5),
      roughnessMap: prep(oakR, 1, false),
      roughness: 0.85,
      color: oakTint,
    }),
    metal: std({ color: "#ffffff", roughness: 0.38, metalness: 0.85 }),
    matte: std({ color: "#ffffff", roughness: 0.82 }),
    gloss: std({ color: "#ffffff", roughness: 0.22 }),
    fabric: std({
      color: "#ffffff",
      normalMap: prep(fabN, 2, false),
      normalScale: ns(0.9),
      roughnessMap: prep(fabR, 2, false),
      roughness: 1,
    }),
    leaf: std({ color: "#ffffff", roughness: 0.5, side: THREE.DoubleSide }),
    glow: new THREE.MeshBasicMaterial({ color: "#ffffff" }),
    screen: new THREE.MeshBasicMaterial({ color: "#ffffff" }),
  };
}

type Mats = ReturnType<typeof buildMaterials>;

/* ------------------------------------------------------------------ */
/* Shared instanced geometries                                         */
/* ------------------------------------------------------------------ */

function buildGeometries(): Record<GeoKey, THREE.BufferGeometry> {
  // leaf: along +z from the origin, slightly folded and drooping
  const ls = new THREE.Shape();
  ls.moveTo(0, 0);
  ls.bezierCurveTo(0.5, 0.2, 0.42, 0.75, 0, 1);
  ls.bezierCurveTo(-0.42, 0.75, -0.5, 0.2, 0, 0);
  const leaf = new THREE.ShapeGeometry(ls, 7);
  leaf.rotateX(Math.PI / 2);
  const lp = leaf.attributes.position;
  for (let i = 0; i < lp.count; i++) {
    const x = lp.getX(i);
    const z = lp.getZ(i);
    lp.setY(i, Math.abs(x) * 0.35 - z * z * 0.28);
  }
  leaf.computeVertexNormals();

  // tub chair shell: 200 degree arc wall, back at +z, arms slope down
  const R = 0.5;
  const r = 0.39;
  const A = (100 * Math.PI) / 180;
  const a0 = -Math.PI / 2 - A;
  const a1 = -Math.PI / 2 + A;
  const ts = new THREE.Shape();
  ts.moveTo(Math.cos(a0) * R, Math.sin(a0) * R);
  ts.absarc(0, 0, R, a0, a1, false);
  ts.lineTo(Math.cos(a1) * r, Math.sin(a1) * r);
  ts.absarc(0, 0, r, a1, a0, true);
  ts.closePath();
  const tub = new THREE.ExtrudeGeometry(ts, { depth: 1, bevelEnabled: false, curveSegments: 22 });
  tub.rotateX(-Math.PI / 2);
  const tp = tub.attributes.position;
  const cosA = Math.cos(A);
  for (let i = 0; i < tp.count; i++) {
    if (tp.getY(i) < 0.5) continue;
    const t = THREE.MathUtils.clamp((tp.getZ(i) / R - cosA) / (1 - cosA), 0, 1);
    tp.setY(i, 0.5 + 0.5 * t * t * (3 - 2 * t));
  }
  tub.computeVertexNormals();

  return {
    box: new THREE.BoxGeometry(1, 1, 1),
    rbox: new RoundedBoxGeometry(1, 1, 1, 3, 0.1),
    cyl: new THREE.CylinderGeometry(0.5, 0.5, 1, 28),
    taper: new THREE.CylinderGeometry(0.5, 0.33, 1, 22),
    sphere: new THREE.SphereGeometry(0.5, 20, 14),
    leaf,
    tub,
  };
}

/* ------------------------------------------------------------------ */
/* Scene assembly                                                      */
/* ------------------------------------------------------------------ */

function buildScene(M: Mats) {
  const rand = rng(11);
  const pick = <T,>(arr: readonly T[]): T => arr[Math.floor(rand() * arr.length) % arr.length];
  const buckets = new Map<BucketKey, Inst[]>();
  const solids: Solid[] = [];

  const put = (key: BucketKey, p: V3, s: V3, c?: Col, r?: V3) => {
    let list = buckets.get(key);
    if (!list) {
      list = [];
      buckets.set(key, list);
    }
    list.push({ p, s, c, r });
  };
  const solid = (geo: THREE.BufferGeometry, mat: THREE.Material, p: V3, r?: V3, cast = true, receive = true) =>
    solids.push({ geo, mat, p, r, cast, receive });

  const BLACK = P.black;

  /* ---------- small props ---------- */
  const cup = (x: number, y: number, z: number, saucer = true) => {
    if (saucer) put("cyl|gloss", [x, y + 0.006, z], [0.145, 0.012, 0.145], P.white);
    put("taper|gloss", [x, y + 0.045, z], [0.085, 0.066, 0.085], P.white);
    put("cyl|matte", [x, y + 0.075, z], [0.07, 0.004, 0.07], "#6a4526");
  };
  const togo = (x: number, y: number, z: number) => {
    put("taper|matte", [x, y + 0.06, z], [0.085, 0.12, 0.085], P.white);
    put("cyl|matte", [x, y + 0.062, z], [0.078, 0.045, 0.078], P.navy);
    put("cyl|matte", [x, y + 0.126, z], [0.092, 0.012, 0.092], P.white);
  };
  const plate = (x: number, y: number, z: number) => {
    put("cyl|gloss", [x, y + 0.006, z], [0.2, 0.012, 0.2], P.white);
    put("sphere|matte", [x, y + 0.03, z], [0.13, 0.05, 0.075], "#c98a3c", [0, rand() * 3, 0]);
  };
  const bag = (x: number, y: number, z: number, ry = 0, label: Col = P.white) => {
    const f = frame(x, z, ry);
    put("rbox|matte", f.at(0, y + 0.11, 0), [0.13, 0.22, 0.075], P.bag, f.rot());
    put("box|matte", f.at(0, y + 0.1, 0.039), [0.085, 0.09, 0.003], label, f.rot());
    put("box|matte", f.at(0, y + 0.065, 0.0395), [0.085, 0.016, 0.003], P.navy, f.rot());
  };
  const bottle = (x: number, y: number, z: number, c: Col, h = 0.26) => {
    put("cyl|gloss", [x, y + h * 0.36, z], [0.068, h * 0.72, 0.068], c);
    put("cyl|gloss", [x, y + h * 0.84, z], [0.026, h * 0.26, 0.026], c);
    put("cyl|matte", [x, y + h * 0.985, z], [0.03, 0.02, 0.03], BLACK);
  };

  const plant = (
    x: number,
    z: number,
    baseY: number,
    kind: "palm" | "rubber" | "snake" | "bush",
    k: number,
    pot: Col,
  ) => {
    const ph = (kind === "bush" ? 0.14 : 0.42) * k;
    const pd = (kind === "bush" ? 0.17 : 0.4) * k;
    put("taper|matte", [x, baseY + ph / 2, z], [pd, ph, pd], pot);
    put("cyl|matte", [x, baseY + ph - 0.006, z], [pd * 0.9, 0.012, pd * 0.9], P.soil);
    const top = baseY + ph;
    const greens = [P.leafA, P.leafB, P.leafC];
    const leaf = (ox: number, oy: number, oz: number, yaw: number, pitch: number, len: number, w: number) =>
      put("leaf|leaf", [x + ox, oy, z + oz], [w / 0.72, len, len], pick(greens), [-pitch, yaw, (rand() - 0.5) * 0.5]);
    if (kind === "palm") {
      for (let i = 0; i < 18; i++) {
        const yaw = i * 2.399 + rand() * 0.4;
        const pitch = 0.7 + rand() * 0.7;
        const stem = (0.25 + rand() * 0.45) * k;
        const ox = Math.sin(yaw) * Math.cos(pitch) * stem;
        const oz = Math.cos(yaw) * Math.cos(pitch) * stem;
        const oy = Math.sin(pitch) * stem;
        put("cyl|matte", [x + ox / 2, top + oy / 2, z + oz / 2], [0.012 * k, stem, 0.012 * k], "#55703f", [
          Math.PI / 2 - pitch,
          yaw,
          0,
        ]);
        leaf(ox, top + oy, oz, yaw, pitch - 0.25, (0.5 + rand() * 0.35) * k, (0.13 + rand() * 0.05) * k);
      }
    } else if (kind === "rubber") {
      const th = 1.05 * k;
      put("cyl|matte", [x, top + th / 2, z], [0.03 * k, th, 0.03 * k], "#5b4634");
      for (let i = 0; i < 16; i++) {
        const yaw = i * 2.399;
        const hy = top + th * (0.3 + (i / 16) * 0.72);
        leaf(Math.sin(yaw) * 0.02, hy, Math.cos(yaw) * 0.02, yaw, 0.15 + rand() * 0.6, (0.24 + rand() * 0.1) * k, 0.15 * k);
      }
    } else if (kind === "snake") {
      for (let i = 0; i < 9; i++) {
        const yaw = rand() * 6.28;
        const d = rand() * 0.07 * k;
        leaf(Math.sin(yaw) * d, top - 0.02, Math.cos(yaw) * d, yaw, 1.25 + rand() * 0.28, (0.35 + rand() * 0.3) * k, 0.07 * k);
      }
    } else {
      for (let i = 0; i < 16; i++) {
        const yaw = i * 2.399 + rand();
        const d = rand() * 0.03 * k;
        leaf(Math.sin(yaw) * d, top, Math.cos(yaw) * d, yaw, 0.15 + rand() * 1.0, (0.13 + rand() * 0.09) * k, 0.085 * k);
      }
    }
  };

  /** Oak frame-and-panel wainscot along a wall. axis = the coordinate that is constant. */
  const wainscot = (axis: "x" | "z", at: number, dir: 1 | -1, from: number, to: number, h: number) => {
    const len = to - from;
    const mid = (from + to) / 2;
    const P3 = (off: number, y: number, along: number): V3 =>
      axis === "z" ? [along, y, at + dir * off] : [at + dir * off, y, along];
    const S3 = (l: number, hh: number, t: number): V3 => (axis === "z" ? [l, hh, t] : [t, hh, l]);
    solid(axis === "z" ? wb(len, h, 0.03) : wb(0.03, h, len), M.oakW, P3(0.015, h / 2, mid));
    put("box|oak", P3(0.037, 0.07, mid), S3(len, 0.14, 0.014), "#e9dccb");
    put("box|oak", P3(0.036, h - 0.09, mid), S3(len, 0.09, 0.012), "#f1e6d6");
    put("box|oak", P3(0.035, h + 0.012, mid), S3(len, 0.028, 0.07), "#f6ecdd");
    const n = Math.max(1, Math.round(len / 0.78));
    for (let i = 0; i <= n; i++) {
      const a = from + (i / n) * len;
      put("box|oak", P3(0.036, h / 2, THREE.MathUtils.clamp(a, from + 0.045, to - 0.045)), S3(0.09, h - 0.02, 0.012), "#f1e6d6");
    }
  };

  /* ---------- shell: floor, walls, ceiling ---------- */
  const T = 0.2;
  solid(wb(ROOM.width + 2 * T, 0.1, ROOM.depth + 2 * T), M.floor, [0, -0.05, 0], undefined, false);
  solid(wb(ROOM.width + 2 * T, T, ROOM.depth + 2 * T), M.ceiling, [0, H + T / 2, 0]);
  solid(wb(ROOM.width + 2 * T, H, T), M.plaster, [0, H / 2, -HD - T / 2]);
  solid(wb(T, H, ROOM.depth), M.plaster, [HW + T / 2, H / 2, 0]);

  // left wall with three windows
  const sillY = 0.8;
  const headY = 2.7;
  const winSpans: [number, number][] = [
    [-4.2, -1.9],
    [-1.1, 1.1],
    [1.9, 4.2],
  ];
  const lx = -HW - T / 2;
  solid(wb(T, sillY, ROOM.depth), M.plaster, [lx, sillY / 2, 0]);
  solid(wb(T, H - headY, ROOM.depth), M.plaster, [lx, (headY + H) / 2, 0]);
  const edges = [-HD, ...winSpans.flat(), HD];
  for (let i = 0; i < edges.length; i += 2) {
    const a = edges[i];
    const b = edges[i + 1];
    solid(wb(T, headY - sillY, b - a), M.plaster, [lx, (sillY + headY) / 2, (a + b) / 2]);
  }
  const midY = (sillY + headY) / 2;
  const winH = headY - sillY;
  for (const [a, b] of winSpans) {
    const cz = (a + b) / 2;
    const len = b - a;
    solid(new THREE.BoxGeometry(0.012, winH, len), M.glass, [lx, midY, cz], undefined, false, false);
    put("box|metal", [lx, sillY + 0.025, cz], [0.07, 0.05, len], BLACK);
    put("box|metal", [lx, headY - 0.025, cz], [0.07, 0.05, len], BLACK);
    for (const zz of [a + 0.025, cz, b - 0.025]) put("box|metal", [lx, midY, zz], [0.07, winH, 0.05], BLACK);
    put("box|metal", [lx, headY - 0.5, cz], [0.06, 0.035, len], BLACK);
    solid(wr(0.26, 0.04, len + 0.08, 0.012), M.oakW, [-HW + 0.07, sillY + 0.02, cz]);
  }
  wainscot("x", -HW, 1, -HD, HD, sillY - 0.03);
  plant(-HW + 0.1, -3.6, sillY + 0.04, "bush", 0.9, P.terracotta);
  plant(-HW + 0.1, -0.5, sillY + 0.04, "snake", 0.5, P.white);
  plant(-HW + 0.1, 0.6, sillY + 0.04, "bush", 1.0, P.white);
  plant(-HW + 0.1, 3.7, sillY + 0.04, "bush", 0.9, P.terracotta);

  // front wall: glazed storefront with a door
  const fz = HD + T / 2;
  const sfH = 2.75;
  solid(wb(ROOM.width + 2 * T, H - sfH, T), M.plaster, [0, (sfH + H) / 2, fz]);
  for (const sx of [-1, 1]) solid(wb(0.5, sfH, T), M.plaster, [sx * (HW - 0.25), sfH / 2, fz]);
  const sfW = ROOM.width - 1;
  solid(new THREE.BoxGeometry(sfW, sfH, 0.012), M.glass, [0, sfH / 2, fz], undefined, false, false);
  for (const mx of [-6.5, -5.0, -3.5, -2.0, -0.5, 1.0, 2.0, 3.5, 5.0, 6.5])
    put("box|metal", [mx, sfH / 2, fz], [0.06, sfH, 0.09], BLACK);
  put("box|metal", [0, 0.06, fz], [sfW, 0.12, 0.09], BLACK);
  put("box|metal", [0, sfH - 0.03, fz], [sfW, 0.06, 0.09], BLACK);
  put("box|metal", [0, 2.2, fz], [sfW, 0.05, 0.09], BLACK);
  // door leaf (oak frame, glass infill) between x = 1 and 2
  for (const dx of [1.075, 1.925]) put("box|oak", [dx, 1.1, fz - 0.02], [0.09, 2.15, 0.05]);
  put("box|oak", [1.5, 2.13, fz - 0.02], [0.76, 0.09, 0.05]);
  put("box|oak", [1.5, 0.14, fz - 0.02], [0.76, 0.2, 0.05]);
  for (const dz of [-0.08, 0.05]) {
    put("cyl|metal", [1.82, 1.1, fz + dz], [0.025, 0.6, 0.025], P.brass);
    for (const hy of [0.85, 1.35]) put("cyl|metal", [1.82, hy, fz + dz * 0.6], [0.016, 0.05, 0.016], P.brass, [Math.PI / 2, 0, 0]);
  }
  // door mat
  put("box|fabric", [1.5, 0.006, HD - 0.5], [1.1, 0.012, 0.7], "#3a3835");

  // right wall: wainscot, line-art mural, round mirrors with sconces
  wainscot("x", HW, -1, -HD, HD, 1.0);
  solid(new THREE.PlaneGeometry(5.6, 2.0), M.mural, [HW - 0.006, 2.08, -2.05], [0, -Math.PI / 2, 0], false);
  const mirrorGeo = new THREE.CylinderGeometry(0.42, 0.42, 0.02, 48);
  const ringGeo = new THREE.TorusGeometry(0.43, 0.016, 8, 56);
  for (const mz of [2.3, 3.75]) {
    solid(mirrorGeo, M.mirror, [HW - 0.014, 1.98, mz], [0, 0, Math.PI / 2], false, false);
    solid(ringGeo, M.brass, [HW - 0.02, 1.98, mz], [0, Math.PI / 2, 0], false, false);
  }
  for (const sz of [1.5, 3.03, 4.5]) {
    put("cyl|metal", [HW - 0.012, 1.98, sz], [0.13, 0.02, 0.13], P.brass, [0, 0, Math.PI / 2]);
    put("sphere|glow", [HW - 0.085, 1.98, sz], [0.12, 0.12, 0.12], GLOW_SOFT);
  }
  plant(HW - 0.45, 1.05, 0, "rubber", 1.0, P.white);

  /* ---------- ceiling: maroon tray, downlights, tracks, AC ---------- */
  {
    const w = 7.4;
    const d = 4.4;
    const rr = 0.55;
    const sh = new THREE.Shape();
    sh.moveTo(-w / 2 + rr, -d / 2);
    sh.lineTo(w / 2 - rr, -d / 2);
    sh.absarc(w / 2 - rr, -d / 2 + rr, rr, -Math.PI / 2, 0, false);
    sh.lineTo(w / 2, d / 2 - rr);
    sh.absarc(w / 2 - rr, d / 2 - rr, rr, 0, Math.PI / 2, false);
    sh.lineTo(-w / 2 + rr, d / 2);
    sh.absarc(-w / 2 + rr, d / 2 - rr, rr, Math.PI / 2, Math.PI, false);
    sh.lineTo(-w / 2, -d / 2 + rr);
    sh.absarc(-w / 2 + rr, -d / 2 + rr, rr, Math.PI, Math.PI * 1.5, false);
    const tray = new THREE.ExtrudeGeometry(sh, { depth: 0.07, bevelEnabled: false, curveSegments: 10 });
    tray.rotateX(Math.PI / 2);
    solid(tray, M.maroon, [0, H, 0.9], undefined, false);

    const downs: [number, number][] = [
      [-6, -2.2], [-4.6, -2.2], [3.7, -2.4], [5.2, -2.4],
      [-5.6, 4.2], [-3.6, 4.2], [-1.6, 4.2], [0.4, 4.2], [2.6, 4.2], [4.6, 4.2], [6.2, 4.2],
      [-5.2, -0.4], [-5.2, 1.4], [-5.2, 2.9], [5.4, -0.6], [5.4, 0.9], [5.4, 2.4], [5.4, 3.4],
      [-5.6, -4.1], [4.4, -4.1], [6.0, -4.1],
    ];
    for (const [dx, dz] of downs) {
      put("cyl|matte", [dx, H - 0.004, dz], [0.15, 0.008, 0.15], P.white);
      put("cyl|glow", [dx, H - 0.009, dz], [0.1, 0.004, 0.1], GLOW_HOT);
    }
    // black track with spots washing the mural, and one along the windows
    const track = (x: number, z0: number, z1: number, n: number, aim: number) => {
      put("box|matte", [x, H - 0.02, (z0 + z1) / 2], [0.035, 0.03, z1 - z0], BLACK);
      for (let i = 0; i < n; i++) {
        const z = z0 + ((i + 0.5) / n) * (z1 - z0);
        put("cyl|matte", [x + aim * 0.03, H - 0.12, z], [0.065, 0.14, 0.065], BLACK, [0, 0, aim * 0.5]);
        put("cyl|glow", [x + aim * 0.066, H - 0.184, z], [0.05, 0.004, 0.05], GLOW_HOT, [0, 0, aim * 0.5]);
      }
    };
    track(5.9, -4.6, 0.6, 5, 1);
    track(-5.9, -3.8, 3.8, 5, -1);
    for (const [ax, az] of [[-4.2, -1.7], [4.3, 1.0]] as [number, number][]) {
      put("rbox|matte", [ax, H - 0.02, az], [0.95, 0.05, 0.95], P.white);
      put("box|matte", [ax, H - 0.047, az], [0.6, 0.006, 0.6], "#d8d4cb");
      for (const k of [-1, 1]) {
        put("box|matte", [ax + k * 0.39, H - 0.047, az], [0.05, 0.008, 0.62], "#8d8a84");
        put("box|matte", [ax, H - 0.047, az + k * 0.39], [0.62, 0.008, 0.05], "#8d8a84");
      }
    }
  }

  /* ---------- ribbed glass pendants ---------- */
  const pendantGeo = new THREE.LatheGeometry(
    [
      [0.0, 0.0], [0.05, 0.0], [0.07, -0.03], [0.17, -0.09], [0.225, -0.17], [0.235, -0.24],
      [0.2, -0.31], [0.12, -0.355], [0.0, -0.37],
    ].map(([x, y]) => new THREE.Vector2(x, y)),
    40,
  );
  const pendant = (x: number, z: number, topY: number, ceilY: number) => {
    solid(pendantGeo, M.pendant, [x, topY, z], undefined, false, false);
    put("cyl|metal", [x, topY + 0.035, z], [0.1, 0.07, 0.1], P.brass);
    put("cyl|matte", [x, (topY + 0.07 + ceilY) / 2, z], [0.008, ceilY - topY - 0.07, 0.008], BLACK);
    put("cyl|matte", [x, ceilY - 0.012, z], [0.11, 0.024, 0.11], BLACK);
  };

  /* ---------- chairs ---------- */
  const caneChair = (seat: Seat) => {
    const f = frame(seat.pos[0], seat.pos[1], seat.rotY);
    const legH = SEAT_HEIGHT - 0.06;
    put("rbox|oak", f.at(0, SEAT_HEIGHT - 0.05, 0), [0.45, 0.045, 0.43], undefined, f.rot());
    put("rbox|fabric", f.at(0, SEAT_HEIGHT - 0.016, -0.005), [0.41, 0.034, 0.39], P.pad, f.rot());
    for (const sx of [-1, 1]) {
      put("taper|oak", f.at(sx * 0.19, legH / 2, -0.175), [0.042, legH, 0.042], undefined, f.rot(-0.05, sx * 0.04));
      // back leg runs up into the back post
      put("cyl|oak", f.at(sx * 0.19, 0.44, 0.215), [0.036, 0.9, 0.036], undefined, f.rot(0.075, sx * 0.02));
      put("box|oak", f.at(sx * 0.19, 0.24, 0.01), [0.022, 0.03, 0.36], undefined, f.rot());
    }
    put("box|oak", f.at(0, 0.885, 0.252), [0.42, 0.055, 0.03], undefined, f.rot(0.075));
    put("box|oak", f.at(0, 0.6, 0.228), [0.38, 0.035, 0.026], undefined, f.rot(0.075));
    put("box|fabric", f.at(0, 0.74, 0.24), [0.37, 0.25, 0.012], P.cane, f.rot(0.075));
  };
  const tubChair = (seat: Seat, c: string) => {
    const f = frame(seat.pos[0], seat.pos[1], seat.rotY);
    for (const sx of [-1, 1])
      for (const sz of [-1, 1])
        put("taper|oak", f.at(sx * 0.2, 0.15, sz * 0.19), [0.05, 0.31, 0.05], undefined, f.rot(sz * 0.2, -sx * 0.2));
    put("rbox|fabric", f.at(0, 0.315, 0.01), [0.56, 0.09, 0.54], c, f.rot());
    put("rbox|fabric", f.at(0, SEAT_HEIGHT - 0.06, -0.01), [0.5, 0.12, 0.5], c, f.rot());
    put("tub|fabric", f.at(0, 0.3, 0.02), [0.66, 0.5, 0.64], c, f.rot());
  };
  SEATS.forEach((seat) => {
    if (seat.pose !== "sit" || seat.tableId === "sofa") return;
    if (seat.tableId === "r3") tubChair(seat, P.teal);
    else if (seat.tableId === "r1") tubChair(seat, P.charcoal);
    else caneChair(seat);
  });

  /* ---------- round tables ---------- */
  TABLES.filter((t) => t.kind === "round").forEach((t, i) => {
    const [x, z] = t.pos;
    const d = t.size[0];
    put("cyl|oak", [x, TABLE_HEIGHT - 0.016, z], [d, 0.032, d]);
    put("cyl|metal", [x, TABLE_HEIGHT - 0.045, z], [0.2, 0.026, 0.2], BLACK);
    put("cyl|metal", [x, (TABLE_HEIGHT - 0.04) / 2, z], [0.06, TABLE_HEIGHT - 0.05, 0.06], BLACK);
    put("cyl|metal", [x, 0.012, z], [0.46, 0.024, 0.46], BLACK);
    cup(x - 0.2, TABLE_HEIGHT, z + 0.13);
    if (i === 1) togo(x + 0.2, TABLE_HEIGHT, z - 0.12);
    else cup(x + 0.2, TABLE_HEIGHT, z - 0.13);
    if (i !== 1) plate(x + 0.02, TABLE_HEIGHT, z + (i ? 0.24 : -0.26));
    // table number stand
    put("box|matte", [x - 0.02, TABLE_HEIGHT + 0.045, z - 0.02], [0.07, 0.09, 0.012], BLACK, [0, 0.6, 0]);
  });

  /* ---------- communal table ---------- */
  const long = tableOf("long");
  if (long) {
    const [x, z] = long.pos;
    const [w, d] = long.size;
    solid(wr(w, 0.05, d, 0.012), M.oakW, [x, TABLE_HEIGHT - 0.025, z]);
    const legH = TABLE_HEIGHT - 0.05;
    for (const sx of [-1, 1]) {
      const ex = x + sx * (w / 2 - 0.4);
      for (const sz of [-1, 1]) put("box|metal", [ex, legH / 2, z + sz * (d / 2 - 0.14)], [0.05, legH, 0.05], BLACK);
      put("box|metal", [ex, legH - 0.025, z], [0.05, 0.05, d - 0.28], BLACK);
      put("box|metal", [ex, 0.12, z], [0.04, 0.04, d - 0.33], BLACK);
    }
    put("box|metal", [x, legH - 0.025, z], [w - 0.85, 0.04, 0.04], BLACK);

    // centre: power strip, plants, sugar caddies
    put("box|matte", [x, TABLE_HEIGHT + 0.012, z], [0.9, 0.024, 0.07], BLACK);
    plant(x - 1.1, z, TABLE_HEIGHT, "bush", 0.8, P.white);
    plant(x + 1.1, z, TABLE_HEIGHT, "snake", 0.42, P.terracotta);
    for (const cx of [-0.62, 0.62]) {
      put("box|oak", [x + cx, TABLE_HEIGHT + 0.03, z], [0.14, 0.06, 0.09]);
      put("box|matte", [x + cx, TABLE_HEIGHT + 0.075, z], [0.11, 0.05, 0.05], P.white);
    }

    const laptop = (id: string, tone: string, screen: string) => {
      const s = seatOf(id);
      if (!s) return;
      const f = frame(s.pos[0], s.pos[1], s.rotY);
      put("box|metal", f.at(0, TABLE_HEIGHT + 0.008, -0.6), [0.32, 0.014, 0.22], tone, f.rot());
      put("box|matte", f.at(0, TABLE_HEIGHT + 0.0155, -0.615), [0.27, 0.002, 0.11], "#2b2b2d", f.rot());
      put("box|metal", f.at(0, TABLE_HEIGHT + 0.115, -0.742), [0.32, 0.21, 0.008], tone, f.rot(-0.3));
      put("box|screen", f.at(0, TABLE_HEIGHT + 0.116, -0.7365), [0.295, 0.185, 0.002], screen, f.rot(-0.3));
    };
    laptop("long-b0", P.steel, "#dfe7f2");
    laptop("long-f1", "#3b3c40", "#f1ede4");
    laptop("long-b2", P.steel, "#cfe0d6");
    laptop("long-f3", P.steel, "#e9e4f0");

    const things: [string, number, number, "cup" | "togo" | "plate" | "book" | "phone"][] = [
      ["long-b0", 0.3, 0.55, "cup"], ["long-f0", -0.05, 0.55, "togo"], ["long-f0", 0.25, 0.6, "book"],
      ["long-b1", 0.05, 0.52, "cup"], ["long-b1", -0.25, 0.6, "plate"], ["long-f1", 0.3, 0.55, "cup"],
      ["long-b2", -0.3, 0.55, "togo"], ["long-f2", 0.05, 0.55, "cup"], ["long-f2", -0.25, 0.62, "phone"],
      ["long-b3", 0.1, 0.52, "cup"], ["long-b3", -0.22, 0.62, "book"], ["long-f3", -0.3, 0.55, "cup"],
    ];
    for (const [id, side, off, kind] of things) {
      const s = seatOf(id);
      if (!s) continue;
      const f = frame(s.pos[0], s.pos[1], s.rotY);
      const [px, , pz] = f.at(side, 0, -off);
      if (kind === "cup") cup(px, TABLE_HEIGHT, pz);
      else if (kind === "togo") togo(px, TABLE_HEIGHT, pz);
      else if (kind === "plate") plate(px, TABLE_HEIGHT, pz);
      else if (kind === "book")
        put("rbox|matte", [px, TABLE_HEIGHT + 0.011, pz], [0.16, 0.022, 0.22], pick(["#31475e", "#8a3b34", "#d8cdb8"] as const), [0, s.rotY + 0.2, 0]);
      else put("rbox|gloss", [px, TABLE_HEIGHT + 0.005, pz], [0.072, 0.009, 0.15], "#18181a", [0, s.rotY - 0.3, 0]);
    }
    for (const dx of [-1.4, 0, 1.4]) pendant(x + dx, z, 2.6, H - 0.07);
  }

  /* ---------- coffee bar ---------- */
  const counter = tableOf("counter");
  if (counter) {
    const [x, z] = counter.pos;
    const [w, d] = counter.size;
    const front = z + d / 2;
    const top = COUNTER_H;

    // terrazzo front, oak top and end frames, dark plinth, LED under the lip
    put("box|matte", [x, 0.05, z - 0.02], [w - 0.06, 0.1, d - 0.12], "#2a2826");
    solid(wb(w - 0.1, top - 0.16, d - 0.06), M.terrazzo, [x, 0.1 + (top - 0.16) / 2, z - 0.01]);
    solid(wr(w + 0.08, 0.06, d + 0.1, 0.012), M.oakW, [x, top - 0.03, z]);
    for (const sx of [-1, 1]) solid(wb(0.07, top - 0.06, d + 0.02), M.oakW, [x + sx * (w / 2 - 0.035), (top - 0.06) / 2, z]);
    put("box|glow", [x, top - 0.068, front - 0.012], [w - 0.2, 0.012, 0.02], GLOW_LED);

    // small black counter signs with colour blocks
    const signTones = ["#e8c84a", "#e07a5f", "#7fb6a4", "#f1ede4"];
    for (let i = 0; i < 4; i++) {
      const sx = x - 0.2 + i * 0.3;
      put("box|matte", [sx, top + 0.05, front - 0.06], [0.24, 0.1, 0.02], "#161616", [-0.15, 0, 0]);
      put("box|matte", [sx, top + 0.055, front - 0.049], [0.18, 0.02, 0.004], signTones[i], [-0.15, 0, 0]);
      put("box|matte", [sx, top + 0.03, front - 0.045], [0.12, 0.012, 0.004], "#f1ede4", [-0.15, 0, 0]);
    }

    // POS: tablet on a stand facing the barista, card reader facing the guest
    const px = x - 1.5;
    put("cyl|metal", [px, top + 0.008, z - 0.05], [0.15, 0.016, 0.15], BLACK);
    put("cyl|metal", [px, top + 0.09, z - 0.05], [0.03, 0.16, 0.03], BLACK);
    put("rbox|matte", [px, top + 0.2, z - 0.07], [0.3, 0.2, 0.016], "#161616", [0.35, 0, 0]);
    put("box|screen", [px, top + 0.2, z - 0.0795], [0.27, 0.17, 0.002], "#dbe6f5", [0.35, 0, 0]);
    put("rbox|matte", [px + 0.32, top + 0.03, z + 0.2], [0.085, 0.05, 0.17], "#202022", [0.25, 0, 0]);
    put("box|screen", [px + 0.32, top + 0.062, z + 0.235], [0.06, 0.002, 0.05], "#9fc0ea", [0.25, 0, 0]);

    // pastry case
    const cx = x - 0.45;
    put("box|matte", [cx, top + 0.035, z + 0.02], [1.2, 0.07, 0.62], "#161616");
    solid(new THREE.BoxGeometry(1.18, 0.5, 0.6), M.caseGlass, [cx, top + 0.32, z + 0.02], undefined, false, false);
    put("box|matte", [cx, top + 0.585, z + 0.02], [1.2, 0.03, 0.62], "#161616");
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) put("box|metal", [cx + sx * 0.59, top + 0.32, z + 0.02 + sz * 0.3], [0.018, 0.5, 0.018], BLACK);
    put("box|gloss", [cx, top + 0.33, z + 0.02], [1.14, 0.008, 0.52], "#e9eeee");
    put("box|glow", [cx, top + 0.562, z + 0.28], [1.1, 0.008, 0.014], GLOW_LED);
    for (let i = 0; i < 6; i++) {
      const tx = cx - 0.46 + i * 0.184;
      for (const [ly, lz] of [[top + 0.07, 0.14], [top + 0.07, -0.1], [top + 0.334, 0.06]] as [number, number][]) {
        const k = Math.floor(rand() * 4);
        put("cyl|gloss", [tx, ly + 0.004, z + 0.02 + lz], [0.15, 0.008, 0.15], P.white);
        if (k === 0) put("sphere|matte", [tx, ly + 0.035, z + 0.02 + lz], [0.13, 0.055, 0.075], "#c98a3c", [0, 0.5, 0]);
        else if (k === 1) {
          put("taper|matte", [tx, ly + 0.03, z + 0.02 + lz], [0.075, 0.05, 0.075], "#5a3a22");
          put("sphere|matte", [tx, ly + 0.06, z + 0.02 + lz], [0.09, 0.055, 0.09], "#7a4a28");
        } else if (k === 2) put("cyl|matte", [tx, ly + 0.025, z + 0.02 + lz], [0.1, 0.035, 0.1], "#d9b06a");
        else put("box|matte", [tx, ly + 0.035, z + 0.02 + lz], [0.09, 0.055, 0.07], "#4a2c1c", [0, 0.3, 0]);
        put("box|matte", [tx, ly + 0.022, z + 0.02 + lz + 0.085], [0.05, 0.03, 0.003], P.white, [-0.3, 0, 0]);
      }
    }

    // pick-up zone: cup stacks, lids, togo cups
    const ux = x + 0.75;
    for (let i = 0; i < 3; i++) put("taper|matte", [ux + i * 0.1, top + 0.15, z - 0.2], [0.088, 0.3, 0.088], P.white);
    put("cyl|matte", [ux + 0.32, top + 0.06, z - 0.2], [0.095, 0.12, 0.095], P.white);
    togo(ux + 0.1, top, z + 0.18);
    togo(ux + 0.3, top, z + 0.12);
    put("box|oak", [ux + 0.2, top + 0.006, z + 0.15], [0.5, 0.012, 0.26], "#d8c8b0");

    // espresso machine (groups face the barista)
    const mx = x + w / 2 - 1.05;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) put("cyl|metal", [mx + sx * 0.33, top + 0.03, z + sz * 0.2], [0.04, 0.06, 0.04], P.steel);
    put("rbox|matte", [mx, top + 0.25, z + 0.02], [0.8, 0.38, 0.5], "#19191a");
    put("box|gloss", [mx, top + 0.26, z + 0.272], [0.56, 0.22, 0.008], "#ebe8e2");
    put("box|metal", [mx, top + 0.26, z + 0.277], [0.2, 0.03, 0.004], "#2a2a2c");
    put("box|metal", [mx, top + 0.45, z + 0.02], [0.82, 0.02, 0.52], P.steel);
    for (const sx of [-1, 1]) put("box|metal", [mx + sx * 0.4, top + 0.49, z + 0.02], [0.012, 0.06, 0.5], P.steel);
    put("box|metal", [mx, top + 0.49, z + 0.27], [0.8, 0.06, 0.012], P.steel);
    for (let i = 0; i < 7; i++) {
      put("taper|gloss", [mx - 0.3 + i * 0.1, top + 0.495, z + 0.12], [0.085, 0.066, 0.085], P.white);
      put("taper|gloss", [mx - 0.3 + i * 0.1, top + 0.495, z - 0.02], [0.085, 0.066, 0.085], P.white);
    }
    put("box|metal", [mx, top + 0.075, z - 0.26], [0.74, 0.03, 0.14], P.steel);
    for (const gx of [-0.2, 0.2]) {
      put("cyl|metal", [mx + gx, top + 0.33, z - 0.27], [0.1, 0.08, 0.1], P.steel);
      put("cyl|matte", [mx + gx, top + 0.28, z - 0.36], [0.03, 0.14, 0.03], BLACK, [Math.PI / 2, 0, 0]);
    }
    for (const sx of [-1, 1]) put("cyl|metal", [mx + sx * 0.37, top + 0.22, z - 0.3], [0.014, 0.24, 0.014], P.steel, [0.35, 0, sx * 0.2]);

    // grinder + knock box
    const gx = mx + 0.72;
    put("rbox|matte", [gx, top + 0.19, z - 0.02], [0.2, 0.38, 0.28], "#19191a");
    put("taper|gloss", [gx, top + 0.5, z - 0.04], [0.2, 0.24, 0.2], "#4a3526");
    put("cyl|matte", [gx, top + 0.625, z - 0.04], [0.205, 0.016, 0.205], "#19191a");
    put("box|metal", [gx, top + 0.1, z - 0.19], [0.1, 0.02, 0.1], P.steel);

    // left end: plant, retail jars, tip jar
    plant(x - w / 2 + 0.3, z - 0.05, top, "bush", 1.2, P.white);
    for (let i = 0; i < 3; i++) {
      put("cyl|gloss", [x - w / 2 + 0.72 + i * 0.16, top + 0.08, z + 0.16], [0.1, 0.16, 0.1], "#5a3a22");
      put("cyl|metal", [x - w / 2 + 0.72 + i * 0.16, top + 0.168, z + 0.16], [0.105, 0.016, 0.105], P.brass);
    }

    /* back bar: oak panelling, base units, uppers, LED, screens, slat soffit */
    const bx0 = x - w / 2 - 0.4;
    const bx1 = x + w / 2 + 0.4;
    const bw = bx1 - bx0;
    const bz = -HD;
    solid(wb(bw, 2.84, 0.03), M.oakW, [x, 1.42, bz + 0.015]);
    solid(wb(bw - 0.2, 0.9, 0.3), M.oakW, [x, 0.45, bz + 0.15]);
    solid(wb(bw - 0.16, 0.03, 0.34), M.whiteTop, [x, 0.915, bz + 0.17]);
    solid(wb(bw, 0.72, 0.32), M.oakW, [x, 1.86, bz + 0.16]);
    for (let sx = bx0 + 0.567; sx < bx1 - 0.1; sx += 0.567) {
      put("box|matte", [sx, 1.86, bz + 0.321], [0.006, 0.7, 0.003], "#6b4a2a");
      put("box|matte", [sx, 0.45, bz + 0.301], [0.006, 0.86, 0.003], "#6b4a2a");
    }
    put("box|glow", [x, 1.493, bz + 0.28], [bw - 0.2, 0.012, 0.02], GLOW_LED);

    // things on the back counter
    const by = 0.93;
    const syrup = ["#8a4b22", "#c9a13a", "#5b2a1a", "#d8c7a0", "#7a2f2a", "#3d5a36"];
    for (let i = 0; i < 9; i++) bottle(bx0 + 0.5 + i * 0.1, by, bz + 0.2, syrup[i % syrup.length], 0.27);
    put("rbox|matte", [x - 1.4, by + 0.17, bz + 0.17], [0.22, 0.34, 0.24], "#19191a");
    put("taper|gloss", [x - 1.4, by + 0.45, bz + 0.17], [0.19, 0.22, 0.19], "#4a3526");
    put("cyl|metal", [x - 0.7, by + 0.11, bz + 0.18], [0.14, 0.22, 0.14], P.steel);
    put("cyl|metal", [x - 0.7, by + 0.23, bz + 0.18], [0.05, 0.03, 0.05], BLACK);
    for (let i = 0; i < 4; i++) {
      put("cyl|gloss", [x + 0.1 + i * 0.17, by + 0.09, bz + 0.19], [0.11, 0.18, 0.11], pick(["#5a3a22", "#d9c9a8", "#3e2a1c"] as const));
      put("cyl|metal", [x + 0.1 + i * 0.17, by + 0.188, bz + 0.19], [0.115, 0.016, 0.115], BLACK);
    }
    for (let i = 0; i < 3; i++) put("taper|matte", [x + 1.2 + i * 0.1, by + 0.14, bz + 0.2], [0.088, 0.28, 0.088], P.white);
    put("rbox|metal", [x + 2.3, by + 0.16, bz + 0.19], [0.42, 0.32, 0.3], P.steel);
    put("box|matte", [x + 2.3, by + 0.17, bz + 0.342], [0.3, 0.2, 0.004], "#111");
    for (let i = 0; i < 3; i++) bag(x + 2.72 + i * 0.16, by, bz + 0.2, 0, i % 2 ? "#e9dcc3" : P.white);

    // menu screens
    const sgeo = new THREE.PlaneGeometry(1.26, 0.56);
    for (let i = 0; i < 4; i++) {
      const sx = x + (i - 1.5) * 1.34;
      put("box|matte", [sx, 2.5, bz + 0.4], [1.31, 0.61, 0.04], "#121212");
      solid(sgeo, M.screens[i], [sx, 2.5, bz + 0.422], undefined, false, false);
      for (const k of [-0.4, 0.4]) put("box|metal", [sx + k, 2.83, bz + 0.39], [0.03, 0.08, 0.03], BLACK);
    }

    // dropped oak slat soffit over the bar with track spots
    const sz0 = bz;
    const sz1 = front + 0.55;
    const sl = sz1 - sz0;
    for (let sx = bx0 + 0.04; sx < bx1; sx += 0.11) put("box|oak", [sx, 2.9, (sz0 + sz1) / 2], [0.036, 0.1, sl], "#e7d5bc");
    put("box|matte", [x, 2.96, (sz0 + sz1) / 2], [bw, 0.02, sl], "#141312");
    solid(wb(bw, H - 2.84, 0.04), M.oakW, [x, (H + 2.84) / 2, sz1]);
    for (const sx of [bx0, bx1]) solid(wb(0.04, H - 2.84, sl), M.oakW, [sx, (H + 2.84) / 2, (sz0 + sz1) / 2]);
    put("box|matte", [x, 2.83, front + 0.1], [bw - 1, 0.03, 0.035], BLACK);
    for (let i = 0; i < 6; i++) {
      const sx = bx0 + 0.9 + i * ((bw - 1.8) / 5);
      put("cyl|matte", [sx, 2.74, front + 0.1], [0.065, 0.14, 0.065], BLACK);
      put("cyl|glow", [sx, 2.668, front + 0.1], [0.05, 0.004, 0.05], GLOW_HOT);
    }

    /* back wall, left of the bar: jute panel with neon, condiment station */
    wainscot("z", bz, 1, -HW, bx0, 1.0);
    solid(wb(2.3, 1.6, 0.03), M.jute, [-5.5, 2.05, bz + 0.016]);
    solid(new THREE.PlaneGeometry(1.9, 0.95), M.neon, [-5.5, 2.05, bz + 0.05], undefined, false, false);
    const kx = -5.3;
    const kz = bz + 0.3;
    solid(wb(1.1, 0.9, 0.5), M.oakW, [kx, 0.45, kz]);
    solid(wb(1.14, 0.03, 0.54), M.whiteTop, [kx, 0.915, kz]);
    put("box|matte", [kx - 0.27, 0.62, kz + 0.252], [0.3, 0.14, 0.004], "#1c1b1a");
    put("box|matte", [kx + 0.27, 0.45, kz + 0.252], [0.006, 0.8, 0.003], "#6b4a2a");
    put("cyl|gloss", [kx + 0.32, 1.09, kz], [0.2, 0.3, 0.2], "#cfe3e6");
    put("cyl|metal", [kx + 0.32, 1.25, kz], [0.21, 0.02, 0.21], P.steel);
    put("cyl|metal", [kx + 0.32, 0.96, kz + 0.11], [0.02, 0.05, 0.02], P.steel, [Math.PI / 2, 0, 0]);
    put("box|matte", [kx - 0.1, 0.97, kz], [0.16, 0.08, 0.16], "#f1ede4");
    put("taper|matte", [kx - 0.34, 0.99, kz - 0.04], [0.09, 0.12, 0.09], BLACK);
    for (let i = 0; i < 3; i++) put("taper|gloss", [kx + 0.02 + i * 0.07, 0.975, kz + 0.14], [0.06, 0.09, 0.06], "#dfeaea");
    plant(-HW + 0.45, bz + 0.5, 0, "palm", 1.0, P.terracotta);

    /* back wall, right of the bar: staff door, retail shelf */
    wainscot("z", bz, 1, bx1 + 1.1, HW, 1.0);
    const dx = bx1 + 0.55;
    solid(wb(0.9, 2.1, 0.04), M.oakW, [dx, 1.05, bz + 0.02]);
    for (const k of [-1, 1]) put("box|oak", [dx + k * 0.485, 1.085, bz + 0.03], [0.07, 2.17, 0.06], "#e2cfb4");
    put("box|oak", [dx, 2.135, bz + 0.03], [1.04, 0.07, 0.06], "#e2cfb4");
    put("box|metal", [dx + 0.33, 1.05, bz + 0.05], [0.03, 0.3, 0.02], P.steel);
    put("box|matte", [dx, 1.55, bz + 0.042], [0.2, 0.2, 0.004], "#e9e6df");

    const rx = (dx + 0.6 + HW) / 2 + 0.1;
    const rw = HW - (dx + 0.6) - 0.35;
    const rz = bz + 0.19;
    for (const k of [-1, 1]) for (const kz2 of [-0.15, 0.15]) put("box|metal", [rx + k * (rw / 2), 0.95, rz + kz2], [0.03, 1.9, 0.03], BLACK);
    [0.22, 0.68, 1.14, 1.6].forEach((sy, li) => {
      put("box|oak", [rx, sy, rz], [rw, 0.03, 0.34]);
      let ix = rx - rw / 2 + 0.14;
      while (ix < rx + rw / 2 - 0.1) {
        const kind = (li + Math.floor(rand() * 3)) % 4;
        if (kind < 2) {
          bag(ix, sy + 0.015, rz + 0.05, 0, pick([P.white, "#e9dcc3", "#d9a441", "#7fb6a4"] as const));
          ix += 0.17;
        } else if (kind === 2) {
          put("rbox|matte", [ix + 0.03, sy + 0.095, rz + 0.03], [0.17, 0.16, 0.12], pick([P.kraft, P.navy, "#f1ede4"] as const));
          ix += 0.24;
        } else {
          put("taper|gloss", [ix, sy + 0.065, rz + 0.04], [0.095, 0.1, 0.095], pick([P.white, P.navy, "#1c1c1e"] as const));
          ix += 0.15;
        }
      }
    });
    plant(rx + rw / 2 - 0.2, rz, 1.9 + 0.0, "bush", 0.9, P.white);
    put("box|oak", [rx, 1.9, rz], [rw, 0.03, 0.34]);
  }

  /* ---------- banquette (the "sofa" seats) + low table ---------- */
  const sa = seatOf("sofa-a");
  const sb = seatOf("sofa-b");
  const sc = seatOf("sofa-c");
  if (sa && sb && sc) {
    const depth = 0.8;
    const zA = (sa.pos[1] + sb.pos[1]) / 2;
    const xC = sc.pos[0];
    const x0 = Math.min(sa.pos[0], sb.pos[0]) - 0.6;
    const xEnd = xC + depth / 2;
    const z0 = sc.pos[1] - 0.65;
    const zEnd = zA + depth / 2;
    const baseH = SEAT_HEIGHT - 0.13;
    const cush = 0.13;
    const backT = 0.12;
    const panT = 0.06;
    const backH = 1.04;

    // run A (along x, sitters face -z) and run B (along z, sitters face -x)
    const aLen = xEnd - x0;
    const bLen = zA - depth / 2 - z0;
    solid(wb(aLen, baseH - 0.06, depth - 0.06), M.oakW, [(x0 + xEnd) / 2, 0.06 + (baseH - 0.06) / 2, zA + 0.03]);
    solid(wb(depth - 0.06, baseH - 0.06, bLen), M.oakW, [xC + 0.03, 0.06 + (baseH - 0.06) / 2, z0 + bLen / 2]);
    put("box|matte", [(x0 + xEnd) / 2, 0.03, zA + 0.05], [aLen - 0.06, 0.06, depth - 0.14], "#201e1d");
    put("box|matte", [xC + 0.05, 0.03, z0 + bLen / 2], [depth - 0.14, 0.06, bLen - 0.04], "#201e1d");

    // seat cushions, top exactly at SEAT_HEIGHT
    const segA = 3;
    for (let i = 0; i < segA; i++) {
      const cw = aLen / segA;
      solid(wr(cw - 0.012, cush, depth, 0.035), M.seat, [x0 + cw * (i + 0.5), SEAT_HEIGHT - cush / 2, zA]);
    }
    solid(wr(depth, cush, bLen - 0.012, 0.035), M.seat, [xC, SEAT_HEIGHT - cush / 2, z0 + bLen / 2 - 0.006]);

    // oak back panels with greige back pads
    solid(wb(aLen + backT + panT, backH, panT), M.oakW, [(x0 + xEnd + backT + panT) / 2, backH / 2, zEnd + backT + panT / 2]);
    solid(wb(panT, backH, zEnd - z0 + backT), M.oakW, [xEnd + backT + panT / 2, backH / 2, (z0 + zEnd + backT) / 2]);
    put("box|oak", [(x0 + xEnd + backT + panT) / 2, backH + 0.012, zEnd + backT + panT / 2], [aLen + backT + panT + 0.03, 0.026, panT + 0.05], "#f6ecdd");
    put("box|oak", [xEnd + backT + panT / 2, backH + 0.012, (z0 + zEnd + backT) / 2], [panT + 0.05, 0.026, zEnd - z0 + backT + 0.03], "#f6ecdd");
    for (let i = 0; i < segA; i++) {
      const cw = (aLen - 0.02) / segA;
      solid(wr(cw - 0.02, 0.44, backT, 0.04), M.back, [x0 + cw * (i + 0.5), SEAT_HEIGHT + 0.27, zEnd + backT / 2]);
    }
    solid(wr(backT, 0.44, zEnd - z0 - 0.04, 0.04), M.back, [xEnd + backT / 2, SEAT_HEIGHT + 0.27, (z0 + zEnd) / 2 - 0.01]);
    // oak end panels
    solid(wb(0.05, 0.62, depth + backT), M.oakW, [x0 - 0.025, 0.31, zA + backT / 2]);
    solid(wb(depth + backT, 0.62, 0.05), M.oakW, [xC + backT / 2, 0.31, z0 - 0.025]);
    // two loose cushions
    put("rbox|fabric", [xC + 0.1, SEAT_HEIGHT + 0.17, zA + 0.2], [0.4, 0.36, 0.13], P.teal, [-0.25, -0.75, 0]);
    put("rbox|fabric", [x0 + 0.24, SEAT_HEIGHT + 0.17, zA + 0.27], [0.38, 0.34, 0.13], "#c8a36a", [-0.25, 0.2, 0]);
  }
  const sofaT = tableOf("sofa");
  if (sofaT) {
    const [x, z] = sofaT.pos;
    const [w, d] = sofaT.size;
    const h = 0.42;
    solid(wr(w, 0.035, d, 0.012), M.oakW, [x, h - 0.0175, z]);
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) put("box|metal", [x + sx * (w / 2 - 0.1), (h - 0.035) / 2, z + sz * (d / 2 - 0.09)], [0.03, h - 0.035, 0.03], BLACK);
      put("box|metal", [x + sx * (w / 2 - 0.1), 0.1, z], [0.025, 0.025, d - 0.2], BLACK);
    }
    cup(x - 0.3, h, z + 0.1);
    togo(x + 0.34, h, z - 0.12);
    plate(x + 0.05, h, z + 0.14);
    put("rbox|matte", [x - 0.1, h + 0.012, z - 0.16], [0.2, 0.024, 0.27], "#31475e", [0, 0.25, 0]);
    plant(x + 0.42, z + 0.2, h, "bush", 0.7, P.terracotta);
    pendant(x, z, 2.6, H);
  }

  /* ---------- floor plants ---------- */
  plant(-HW + 0.55, HD - 0.6, 0, "palm", 1.25, P.terracotta);
  plant(HW - 0.4, HD - 0.4, 0, "snake", 1.3, P.white);

  /* ---------- outside: pavement, kerb, road, planters, sky ---------- */
  solid(worldUV(new THREE.BoxGeometry(80, 0.1, 80)), M.pave, [0, -0.12, 0], undefined, false);
  solid(new THREE.BoxGeometry(80, 0.1, 9), M.road, [0, -0.1, HD + 9.5], undefined, false);
  solid(new THREE.BoxGeometry(9, 0.1, 80), M.road, [-HW - 10, -0.1, 0], undefined, false);
  put("box|matte", [0, -0.02, HD + 4.9], [80, 0.14, 0.25], "#9c958a");
  plant(-3.2, HD + 1.0, -0.06, "palm", 1.5, "#3b3a38");
  plant(4.4, HD + 1.1, -0.06, "palm", 1.4, "#3b3a38");
  plant(-HW - 1.2, -0.3, -0.06, "palm", 1.5, "#3b3a38");
  plant(-HW - 1.3, 3.0, -0.06, "rubber", 1.6, "#3b3a38");
  for (const bx of [-5, -1, 6]) put("cyl|metal", [bx, 0.4, HD + 4.3], [0.12, 0.9, 0.12], "#3a3a3c");
  solid(new THREE.SphereGeometry(45, 32, 16), M.sky, [0, 0, 0], undefined, false, false);

  return { buckets: [...buckets.entries()], solids };
}

/* ------------------------------------------------------------------ */
/* Instanced bucket                                                    */
/* ------------------------------------------------------------------ */

function Instanced({
  geometry,
  material,
  items,
  cast,
}: {
  geometry: THREE.BufferGeometry;
  material: THREE.Material;
  items: Inst[];
  cast: boolean;
}) {
  const ref = useRef<THREE.InstancedMesh>(null);

  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const o = new THREE.Object3D();
    o.rotation.order = "YXZ";
    const col = new THREE.Color();
    items.forEach((it, i) => {
      o.position.set(it.p[0], it.p[1], it.p[2]);
      if (it.r) o.rotation.set(it.r[0], it.r[1], it.r[2]);
      else o.rotation.set(0, 0, 0);
      o.scale.set(it.s[0], it.s[1], it.s[2]);
      o.updateMatrix();
      mesh.setMatrixAt(i, o.matrix);
      if (it.c instanceof THREE.Color) col.copy(it.c);
      else col.set(it.c ?? "#ffffff");
      mesh.setColorAt(i, col);
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [items]);

  return <instancedMesh ref={ref} args={[geometry, material, items.length]} castShadow={cast} receiveShadow={cast} />;
}

/* ------------------------------------------------------------------ */
/* Component                                                           */
/* ------------------------------------------------------------------ */

const TEXTURES = [
  "/textures/oak_veneer_01_diff.jpg",
  "/textures/oak_veneer_01_nor.jpg",
  "/textures/oak_veneer_01_rough.jpg",
  "/textures/painted_plaster_wall_nor.jpg",
  "/textures/painted_plaster_wall_rough.jpg",
  "/textures/concrete_floor_02_nor.jpg",
  "/textures/concrete_floor_02_rough.jpg",
  "/textures/fabric_pattern_07_nor.jpg",
  "/textures/fabric_pattern_07_rough.jpg",
];

const NO_SHADOW: ReadonlySet<MatKey> = new Set<MatKey>(["glow", "screen"]);

export default function Cafe() {
  const maps = useTexture(TEXTURES);
  const mats = useMemo(() => buildMaterials(maps), [maps]);
  const geos = useMemo(() => buildGeometries(), []);
  const scene = useMemo(() => buildScene(mats), [mats]);

  const counter = tableOf("counter");
  const long = tableOf("long");
  const sofaT = tableOf("sofa");
  const cx = counter ? counter.pos[0] : 0;
  const cz = counter ? counter.pos[1] : -3.9;

  return (
    <group>
      {/* image-based lighting and reflections only; the room itself is the backdrop */}
      <Environment files="/hdri/comfy_cafe_1k.hdr" environmentIntensity={LIGHT.env} />

      <hemisphereLight args={["#fff4e4", "#8c7a68", LIGHT.hemi]} />
      {/* sun through the storefront and the left windows */}
      <directionalLight
        position={[-7, 7, 10]}
        intensity={LIGHT.sun}
        color="#fff0dc"
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-bias={-0.0003}
        shadow-normalBias={0.03}
      >
        <orthographicCamera attach="shadow-camera" args={[-10, 10, 9, -9, 1, 34]} />
      </directionalLight>
      {/* soft sky fill entering from the front */}
      <directionalLight position={[2, 3.5, 9]} intensity={LIGHT.fill} color="#eaf1ff" />

      {long && (
        <>
          {/* one shadow-casting downlight grounds the furniture in the middle of the room */}
          <spotLight
            position={[long.pos[0], H - 0.12, long.pos[1]]}
            angle={1.2}
            penumbra={1}
            intensity={LIGHT.spot}
            distance={9}
            decay={2}
            color="#ffd6a6"
            castShadow
            shadow-mapSize={[1024, 1024]}
            shadow-bias={-0.0006}
            shadow-normalBias={0.02}
          />
          <pointLight position={[long.pos[0], 2.05, long.pos[1]]} intensity={LIGHT.pendant} distance={8} decay={2} color="#ffc98a" />
        </>
      )}
      {sofaT && (
        <pointLight position={[sofaT.pos[0], 1.95, sofaT.pos[1]]} intensity={LIGHT.pendant * 0.8} distance={8} decay={2} color="#ffc98a" />
      )}
      <pointLight position={[cx, 2.55, cz + 0.4]} intensity={LIGHT.bar} distance={9} decay={2} color="#ffd4a0" />
      <pointLight position={[cx, 0.55, cz + 0.85]} intensity={LIGHT.led} distance={3.5} decay={2} color="#ffc27a" />
      <pointLight position={[-HW + 1.9, 2.7, 0.4]} intensity={LIGHT.wash} distance={7} decay={2} color="#ffd9b0" />
      <pointLight position={[HW - 1.3, 2.5, -1.8]} intensity={LIGHT.wash} distance={7} decay={2} color="#ffd9b0" />

      {scene.solids.map((s, i) => (
        <mesh
          key={i}
          geometry={s.geo}
          material={s.mat}
          position={s.p}
          rotation={s.r}
          castShadow={s.cast}
          receiveShadow={s.receive}
        />
      ))}

      {scene.buckets.map(([key, items]) => {
        const [g, m] = key.split("|") as [GeoKey, MatKey];
        return <Instanced key={key} geometry={geos[g]} material={mats[m]} items={items} cast={!NO_SHADOW.has(m)} />;
      })}
    </group>
  );
}

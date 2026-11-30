"use client";

import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import { ROOM, SEATS, TABLES, seatById } from "@/lib/layout";
import { useStore } from "@/lib/store";

/**
 * Fixed guided camera. No manual controls: intro ease-in, an idle tour of the
 * occupied table groups, and a fly-to close-up when a person is selected.
 *
 * A shot is an orbit around a point: the camera sits at `dist` from (tx,ty,tz)
 * in the direction given by azimuth (0 = from +z/front, +PI/2 = from +x/right)
 * and elevation. `drop` lowers only the look-at point, which pushes the subject
 * up the screen (used to clear the bottom sheet).
 */
interface Shot {
  tx: number;
  ty: number;
  tz: number;
  az: number;
  el: number;
  dist: number;
  drop: number;
}

const FOV_FALLBACK = 32;
const INTRO_SECONDS = 3;
const HOLD_SECONDS = 6;
const MOVE_SECONDS = 2.5;

// smoothDamp times (settle is roughly 3x the smooth time)
const SMOOTH_INTRO = 0.9;
const SMOOTH_TOUR = 0.8;
const SMOOTH_SELECT = 0.36;

const OVERVIEW_AZ = 0.7;
const OVERVIEW_EL = 0.5;

const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);

/**
 * Smallest orbit distance at which the axis-aligned box (centre c, half size h)
 * is fully inside the frustum when looking at (tx,ty,tz) from az/el.
 */
function fitDistance(
  cx: number, cy: number, cz: number,
  hx: number, hy: number, hz: number,
  tx: number, ty: number, tz: number,
  az: number, el: number,
  tanV: number, tanH: number,
  margin: number,
): number {
  const sa = Math.sin(az), ca = Math.cos(az), se = Math.sin(el), ce = Math.cos(el);
  // camera basis: D points from target to camera, R right, U up
  const dx = sa * ce, dy = se, dz = ca * ce;
  const rx = ca, rz = -sa;
  const ux = -sa * se, uy = ce, uz = -ca * se;
  let best = 0.5;
  for (let i = 0; i < 8; i++) {
    const vx = cx + (i & 1 ? hx : -hx) - tx;
    const vy = cy + (i & 2 ? hy : -hy) - ty;
    const vz = cz + (i & 4 ? hz : -hz) - tz;
    const x = Math.abs(vx * rx + vz * rz);
    const y = Math.abs(vx * ux + vy * uy + vz * uz);
    const z = vx * dx + vy * dy + vz * dz; // how far the corner is towards the camera
    const need = Math.max((x * margin) / tanH, (y * margin) / tanV) + z;
    if (need > best) best = need;
  }
  return best;
}

function overviewShot(tanV: number, tanH: number): Shot {
  const tx = 0, ty = 0.8, tz = 0;
  // On portrait phones, look more along the long axis of the room, from higher up,
  // and let the plinth edges crop so people stay large enough to tap.
  const p = clamp((1.1 - tanH / tanV) / 0.6, 0, 1);
  const az = OVERVIEW_AZ + 0.5 * p;
  const el = OVERVIEW_EL + 0.14 * p;
  const dist = fitDistance(
    0, 1.1, 0,
    ROOM.width / 2, 1.1, ROOM.depth / 2,
    tx, ty, tz, az, el, tanV, tanH, 1.05 - 0.4 * p,
  );
  return { tx, ty, tz, az, el, dist, drop: 0 };
}

function tableShot(tableId: string, tanV: number, tanH: number): Shot | null {
  const table = TABLES.find((t) => t.id === tableId);
  if (!table) return null;
  let minX = table.pos[0] - table.size[0] / 2;
  let maxX = table.pos[0] + table.size[0] / 2;
  let minZ = table.pos[1] - table.size[1] / 2;
  let maxZ = table.pos[1] + table.size[1] / 2;
  for (const s of SEATS) {
    if (s.tableId !== tableId) continue;
    minX = Math.min(minX, s.pos[0]);
    maxX = Math.max(maxX, s.pos[0]);
    minZ = Math.min(minZ, s.pos[1]);
    maxZ = Math.max(maxZ, s.pos[1]);
  }
  const pad = 0.55;
  const cx = (minX + maxX) / 2, cz = (minZ + maxZ) / 2;
  const hx = (maxX - minX) / 2 + pad, hz = (maxZ - minZ) / 2 + pad;
  const top = table.kind === "counter" ? 2.3 : 1.9; // heads + name tags
  // left-hand tables are seen more from the front, right-hand ones more from the right
  const az = 0.6 + clamp(cx, -6, 6) * 0.03;
  const el = 0.46;
  const ty = 0.8;
  const dist = fitDistance(cx, top / 2, cz, hx, top / 2, hz, cx, ty, cz, az, el, tanV, tanH, 1.2);
  return { tx: cx, ty, tz: cz, az, el, dist: Math.max(dist, 6), drop: 0 };
}

function personShot(seatId: string, aspect: number, tanV: number): Shot | null {
  const seat = seatById(seatId);
  if (!seat) return null;
  const headY = seat.pose === "stand" ? 1.4 : 1.0;
  const portrait = clamp((1.3 - aspect) / 0.8, 0, 1); // 1 on phones, 0 on wide screens
  const dist = 5.2 + 4.6 * portrait + (seat.pose === "stand" ? 0.6 : 0);
  const el = 0.38;
  const az = 0.55 + clamp(seat.pos[0], -6, 6) * 0.03;
  // put the head this fraction of the half-height above screen centre,
  // so it clears the profile card covering the bottom of the screen
  const lift = 0.2 + 0.14 * portrait;
  const drop = (lift * tanV * dist) / Math.cos(el);
  return { tx: seat.pos[0], ty: headY, tz: seat.pos[1], az, el, dist, drop };
}

/** Critically damped spring step (Unity-style SmoothDamp) on one component. */
function smoothDamp(cur: Float64Array, vel: Float64Array, i: number, target: number, smoothTime: number, dt: number) {
  const omega = 2 / smoothTime;
  const x = omega * dt;
  const exp = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x);
  const change = cur[i] - target;
  const temp = (vel[i] + omega * change) * dt;
  vel[i] = (vel[i] - omega * temp) * exp;
  cur[i] = target + (change + temp) * exp;
}

export default function CameraRig() {
  const width = useThree((s) => s.size.width);
  const height = useThree((s) => s.size.height);
  const fov = useThree((s) => ("fov" in s.camera ? (s.camera.fov as number) : FOV_FALLBACK));

  const people = useStore((s) => s.people);
  const selectedId = useStore((s) => s.selectedId);
  const sheetOpen = useStore((s) => s.sheetOpen);

  const aspect = height > 0 ? width / height : 1;
  const tanV = Math.tan((fov * Math.PI) / 360);
  const tanH = tanV * aspect;

  // stable key so the tour only rebuilds when table occupancy actually changes
  const occupiedKey = useMemo(() => {
    const ids = new Set<string>();
    for (const p of people) {
      const seat = seatById(p.seatId);
      if (seat) ids.add(seat.tableId);
    }
    return TABLES.filter((t) => ids.has(t.id)).map((t) => t.id).join(",");
  }, [people]);

  const tour = useMemo<Shot[]>(() => {
    const shots: Shot[] = [overviewShot(tanV, tanH)];
    if (occupiedKey) {
      for (const id of occupiedKey.split(",")) {
        const shot = tableShot(id, tanV, tanH);
        if (shot) shots.push(shot);
      }
    }
    return shots;
  }, [occupiedKey, tanV, tanH]);

  const selectedSeatId = useMemo(
    () => (selectedId ? people.find((p) => p.id === selectedId)?.seatId ?? null : null),
    [people, selectedId],
  );
  const selectedShot = useMemo(
    () => (selectedSeatId ? personShot(selectedSeatId, aspect, tanV) : null),
    [selectedSeatId, aspect, tanV],
  );

  const rig = useRef({
    started: false,
    time: 0,
    hold: 0,
    index: 0,
    wasSelected: false,
    finePointer: false,
    px: 0,
    py: 0,
    cur: new Float64Array(6), // camera xyz, look-at xyz
    vel: new Float64Array(6),
  });

  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    const mq = window.matchMedia("(hover: hover) and (pointer: fine)");
    const apply = () => {
      rig.current.finePointer = mq.matches;
    };
    apply();
    mq.addEventListener("change", apply);
    return () => mq.removeEventListener("change", apply);
  }, []);

  useFrame((state, delta) => {
    const r = rig.current;
    const dt = Math.min(delta, 0.1);
    const { cur, vel } = r;
    const overview = tour[0];

    if (!r.started) {
      // high, wide establishing shot; the spring below eases it into the overview
      const az = OVERVIEW_AZ - 0.45, el = 0.95, dist = overview.dist * 1.55;
      const ce = Math.cos(el);
      cur[0] = overview.tx + dist * Math.sin(az) * ce;
      cur[1] = overview.ty + dist * Math.sin(el);
      cur[2] = overview.tz + dist * Math.cos(az) * ce;
      cur[3] = overview.tx;
      cur[4] = overview.ty + 1.2;
      cur[5] = overview.tz;
      vel.fill(0);
      r.started = true;
    }

    r.time += dt;
    const intro = r.time < INTRO_SECONDS;

    // pick the shot
    let shot: Shot;
    let smooth: number;
    let driftAz: number;
    if (selectedShot) {
      shot = selectedShot;
      smooth = SMOOTH_SELECT;
      driftAz = Math.sin(r.time * 0.23) * 0.035;
      r.index = 0;
      r.hold = 0;
      r.wasSelected = true;
    } else {
      if (r.wasSelected) {
        r.wasSelected = false;
        r.index = 0;
        r.hold = 0;
      }
      if (intro || sheetOpen) {
        r.index = 0;
        r.hold = 0;
      } else {
        r.hold += dt;
        if (r.hold > HOLD_SECONDS + MOVE_SECONDS) {
          r.hold = 0;
          r.index += 1;
        }
      }
      if (r.index >= tour.length) r.index = 0;
      shot = tour[r.index];
      smooth = intro ? SMOOTH_INTRO : SMOOTH_TOUR;
      driftAz = Math.sin(r.time * 0.11) * 0.085;
    }

    // tiny pointer parallax on desktop only (touch pointers stick at the last tap)
    const wantPx = r.finePointer ? state.pointer.x : 0;
    const wantPy = r.finePointer ? state.pointer.y : 0;
    const k = 1 - Math.exp(-3 * dt);
    r.px += (wantPx - r.px) * k;
    r.py += (wantPy - r.py) * k;

    const az = shot.az + driftAz + r.px * 0.035;
    const el = clamp(shot.el + Math.sin(r.time * 0.07) * 0.012 - r.py * 0.02, 0.15, 1.3);
    const dist = shot.dist * (1 + Math.sin(r.time * 0.09 + 1.3) * 0.012);
    const ce = Math.cos(el);

    smoothDamp(cur, vel, 0, shot.tx + dist * Math.sin(az) * ce, smooth, dt);
    smoothDamp(cur, vel, 1, shot.ty + dist * Math.sin(el), smooth, dt);
    smoothDamp(cur, vel, 2, shot.tz + dist * Math.cos(az) * ce, smooth, dt);
    smoothDamp(cur, vel, 3, shot.tx, smooth, dt);
    smoothDamp(cur, vel, 4, shot.ty - shot.drop, smooth, dt);
    smoothDamp(cur, vel, 5, shot.tz, smooth, dt);

    const camera = state.camera;
    camera.position.set(cur[0], cur[1], cur[2]);
    camera.lookAt(cur[3], cur[4], cur[5]);
  });

  return null;
}

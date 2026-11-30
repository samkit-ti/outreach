"use client";

import { useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import { PerspectiveCamera, type Mesh, type MeshBasicMaterial } from "three";
import { ROOM, SEATS, TABLES, seatById } from "@/lib/layout";
import { useStore } from "@/lib/store";

/**
 * First-person camera. You stand in the cafe at eye height.
 *  - drag (mouse or touch) to look around
 *  - tap / click the floor to walk there
 *  - WASD / arrow keys to walk, Q / E to turn (desktop)
 *  - selecting a person turns (and if needed walks) you towards them
 *
 * Yaw 0 looks towards -z (the coffee bar); positive yaw turns left.
 */

const EYE = 1.6;
const FOV_LANDSCAPE = 62;
const FOV_PORTRAIT = 74;
const PITCH_LIMIT = (50 * Math.PI) / 180;

const WALL_MARGIN = 0.35;
const TABLE_PAD = 0.25;
const SEAT_RADIUS = 0.4;

const WALK_SPEED = 1.4;
const WALK_ACCEL = 3;
const KEY_SPEED = 1.8;
const TURN_SPEED = 1.6; // rad/s for Q / E

const INTRO_SECONDS = 2.5;
const INTRO_FROM_Z = 4.9;
const INTRO_TO_Z = 4.0;
const INTRO_X = 1.5;
const INTRO_YAW = 0.45;

const IDLE_AFTER = 12;
const SELECT_NEAR = 2.2;
const SELECT_FAR = 3.2;
const HEAD_SIT = 1.15;
const HEAD_STAND = 1.55;

const DRAG_START_PX = 4;
const TAP_MAX_PX = 6;
const MARKER_SECONDS = 0.9;

// smoothDamp times (settle is roughly 3x the smooth time)
const SMOOTH_DRAG = 0.05;
const SMOOTH_AUTO = 0.33;
const SMOOTH_IDLE = 0.9;

const MIN_X = -ROOM.width / 2 + WALL_MARGIN;
const MAX_X = ROOM.width / 2 - WALL_MARGIN;
const MIN_Z = -ROOM.depth / 2 + WALL_MARGIN;
const MAX_Z = ROOM.depth / 2 - WALL_MARGIN;
const FAR = 100; // "extends to (and past) the wall"

const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);

/** Axis-aligned obstacles, flat [minX, maxX, minZ, maxZ] per rectangle. */
const RECTS: Float64Array = (() => {
  const list: number[] = [];
  for (const t of TABLES) {
    const hx = t.size[0] / 2 + TABLE_PAD;
    const hz = t.size[1] / 2 + TABLE_PAD;
    // counter: nothing walkable between the bar and the back wall
    list.push(t.pos[0] - hx, t.pos[0] + hx, t.kind === "counter" ? -FAR : t.pos[1] - hz, t.pos[1] + hz);
    if (t.kind === "sofa") {
      // L-shaped seating: one run per axis, each backed onto its wall
      const seats = SEATS.filter((s) => s.tableId === t.id);
      if (seats.length > 0) {
        const backZ = Math.max(...seats.map((s) => s.pos[1]));
        const sideX = Math.max(...seats.map((s) => s.pos[0]));
        const minX = Math.min(...seats.map((s) => s.pos[0])) - 0.6 - TABLE_PAD;
        const minZ = Math.min(...seats.map((s) => s.pos[1])) - 0.6 - TABLE_PAD;
        // run along the front wall
        list.push(minX, FAR, backZ - 0.45 - TABLE_PAD, FAR);
        // run along the side wall
        list.push(sideX - 0.45 - TABLE_PAD, FAR, minZ, FAR);
      }
    }
  }
  return Float64Array.from(list);
})();

/** Chairs / people: flat [x, z] per seat. */
const CIRCLES: Float64Array = Float64Array.from(SEATS.flatMap((s) => [s.pos[0], s.pos[1]]));

/** Scratch output for resolve() and clipLine(); never allocate per frame. */
const out = new Float64Array(2);

function blocked(x: number, z: number): boolean {
  const e = 0.01;
  if (x < MIN_X - e || x > MAX_X + e || z < MIN_Z - e || z > MAX_Z + e) return true;
  for (let i = 0; i < RECTS.length; i += 4) {
    if (x > RECTS[i] + e && x < RECTS[i + 1] - e && z > RECTS[i + 2] + e && z < RECTS[i + 3] - e) return true;
  }
  const r2 = (SEAT_RADIUS - e) * (SEAT_RADIUS - e);
  for (let i = 0; i < CIRCLES.length; i += 2) {
    const dx = x - CIRCLES[i], dz = z - CIRCLES[i + 1];
    if (dx * dx + dz * dz < r2) return true;
  }
  return false;
}

/** Push a point out of walls and furniture (so motion slides along them). Writes `out`. */
function resolve(x: number, z: number) {
  for (let pass = 0; pass < 3; pass++) {
    for (let i = 0; i < RECTS.length; i += 4) {
      const a = RECTS[i], b = RECTS[i + 1], c = RECTS[i + 2], d = RECTS[i + 3];
      if (x <= a || x >= b || z <= c || z >= d) continue;
      const pa = x - a, pb = b - x, pc = z - c, pd = d - z;
      const m = Math.min(pa, pb, pc, pd);
      if (m === pa) x = a;
      else if (m === pb) x = b;
      else if (m === pc) z = c;
      else z = d;
    }
    for (let i = 0; i < CIRCLES.length; i += 2) {
      const dx = x - CIRCLES[i], dz = z - CIRCLES[i + 1];
      const d2 = dx * dx + dz * dz;
      if (d2 >= SEAT_RADIUS * SEAT_RADIUS) continue;
      if (d2 < 1e-8) {
        x = CIRCLES[i] + SEAT_RADIUS;
      } else {
        const k = SEAT_RADIUS / Math.sqrt(d2);
        x = CIRCLES[i] + dx * k;
        z = CIRCLES[i + 1] + dz * k;
      }
    }
    x = clamp(x, MIN_X, MAX_X);
    z = clamp(z, MIN_Z, MAX_Z);
  }
  out[0] = x;
  out[1] = z;
}

/** Farthest free point on the straight line from a to b (never tunnels). Writes `out`. */
function clipLine(ax: number, az: number, bx: number, bz: number) {
  const dx = bx - ax, dz = bz - az;
  const len = Math.hypot(dx, dz);
  out[0] = ax;
  out[1] = az;
  if (len < 1e-4) return;
  const steps = Math.ceil(len / 0.05);
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const x = ax + dx * t, z = az + dz * t;
    if (blocked(x, z)) return;
    out[0] = x;
    out[1] = z;
  }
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

const noRaycast = () => {};

interface Rig {
  time: number;
  intro: boolean;
  x: number;
  z: number;
  /** [yaw, pitch] */
  cur: Float64Array;
  vel: Float64Array;
  yawT: number;
  pitchT: number;
  smooth: number;
  // walking
  walking: boolean;
  wx: number;
  wz: number;
  speed: number;
  kvx: number;
  kvz: number;
  bob: number;
  bobAmp: number;
  // look
  sens: number;
  lastInput: number;
  idle: boolean;
  idleT: number;
  idleYaw: number;
  // selection
  selSeat: string | null;
  auto: boolean;
  // marker
  markerT: number;
}

export default function CameraRig() {
  const gl = useThree((s) => s.gl);

  const people = useStore((s) => s.people);
  const selectedId = useStore((s) => s.selectedId);
  const sheetOpen = useStore((s) => s.sheetOpen);

  const selectedSeatId = useMemo(
    () => (selectedId ? people.find((p) => p.id === selectedId)?.seatId ?? null : null),
    [people, selectedId],
  );

  const ringRef = useRef<Mesh>(null);
  const ringMatRef = useRef<MeshBasicMaterial>(null);
  const keys = useRef<Set<string>>(new Set());

  const rig = useRef<Rig>({
    time: 0,
    intro: true,
    x: INTRO_X,
    z: INTRO_FROM_Z,
    cur: new Float64Array([INTRO_YAW, 0]),
    vel: new Float64Array(2),
    yawT: INTRO_YAW,
    pitchT: 0,
    smooth: SMOOTH_AUTO,
    walking: false,
    wx: INTRO_X,
    wz: INTRO_TO_Z,
    speed: 0,
    kvx: 0,
    kvz: 0,
    bob: 0,
    bobAmp: 0,
    sens: 0.002,
    lastInput: 0,
    idle: false,
    idleT: 0,
    idleYaw: 0,
    selSeat: null,
    auto: false,
    markerT: MARKER_SECONDS,
  });

  // look-drag + keyboard listeners
  useEffect(() => {
    const el = gl.domElement;
    const r = rig.current;
    const held = keys.current;
    let pointerId = -1;
    let lastX = 0, lastY = 0, moved = 0;
    let dragging = false;
    let touch = false;

    /** Any user input: stops the idle sway and cuts the intro short. */
    const touchInput = () => {
      r.lastInput = r.time;
      r.idle = false;
      if (r.intro) {
        r.intro = false;
        r.yawT = r.cur[0];
        r.pitchT = r.cur[1];
        // keep stepping in through the door
        r.walking = true;
        r.wx = INTRO_X;
        r.wz = INTRO_TO_Z;
      }
    };

    const onDown = (e: PointerEvent) => {
      if (pointerId !== -1) return;
      if (e.pointerType === "mouse" && e.button !== 0) return;
      if (useStore.getState().sheetOpen) return;
      pointerId = e.pointerId;
      lastX = e.clientX;
      lastY = e.clientY;
      moved = 0;
      dragging = false;
      touch = e.pointerType !== "mouse";
    };
    const onMove = (e: PointerEvent) => {
      if (e.pointerId !== pointerId) return;
      const dx = e.clientX - lastX, dy = e.clientY - lastY;
      lastX = e.clientX;
      lastY = e.clientY;
      if (!dragging) {
        moved += Math.abs(dx) + Math.abs(dy);
        if (moved < DRAG_START_PX) return;
        dragging = true;
        touchInput();
        // start from where the view actually is, not where it was heading
        r.yawT = r.cur[0];
        r.pitchT = r.cur[1];
        r.auto = false; // manual look overrides auto-framing
      }
      if (useStore.getState().sheetOpen) return;
      const s = r.sens * (touch ? 1.3 : 1.6);
      // grab-the-world: the scene follows the finger
      r.yawT += dx * s;
      r.pitchT = clamp(r.pitchT + dy * s, -PITCH_LIMIT, PITCH_LIMIT);
      r.smooth = SMOOTH_DRAG;
      r.lastInput = r.time;
    };
    const onUp = (e: PointerEvent) => {
      if (e.pointerId !== pointerId) return;
      pointerId = -1;
      dragging = false;
    };
    // stop the browser from scrolling / zooming the page during a look-drag
    const onTouchMove = (e: TouchEvent) => {
      if (e.cancelable) e.preventDefault();
    };

    const MOVE_KEYS = new Set([
      "KeyW", "KeyA", "KeyS", "KeyD", "KeyQ", "KeyE",
      "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight",
    ]);
    const onKeyDown = (e: KeyboardEvent) => {
      if (!MOVE_KEYS.has(e.code) || e.metaKey || e.ctrlKey || e.altKey) return;
      const t = e.target;
      if (t instanceof HTMLElement && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
      if (useStore.getState().sheetOpen) return;
      if (e.code.startsWith("Arrow")) e.preventDefault();
      held.add(e.code);
      touchInput();
    };
    const onKeyUp = (e: KeyboardEvent) => {
      held.delete(e.code);
    };
    const onBlur = () => {
      held.clear();
      pointerId = -1;
      dragging = false;
    };

    el.addEventListener("pointerdown", onDown);
    el.addEventListener("touchmove", onTouchMove, { passive: false });
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", onBlur);
    return () => {
      el.removeEventListener("pointerdown", onDown);
      el.removeEventListener("touchmove", onTouchMove);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", onBlur);
      held.clear();
    };
  }, [gl]);

  const onFloorClick = (e: ThreeEvent<MouseEvent>) => {
    if (e.delta > TAP_MAX_PX) return; // it was a look-drag
    if (e.nativeEvent.button !== 0) return;
    const store = useStore.getState();
    if (store.sheetOpen) return;
    const r = rig.current;
    r.lastInput = r.time;
    r.idle = false;
    if (store.selectedId) {
      // first tap on the floor just closes the profile card
      store.select(null);
      return;
    }
    if (r.intro) {
      r.intro = false;
      r.yawT = r.cur[0];
      r.pitchT = r.cur[1];
    }
    resolve(r.x, r.z);
    const sx = out[0], sz = out[1];
    clipLine(sx, sz, clamp(e.point.x, MIN_X, MAX_X), clamp(e.point.z, MIN_Z, MAX_Z));
    r.wx = out[0];
    r.wz = out[1];
    r.walking = Math.hypot(r.wx - r.x, r.wz - r.z) > 0.05;
    r.markerT = 0;
    const ring = ringRef.current;
    if (ring) ring.position.set(r.wx, 0.03, r.wz);
  };

  useFrame((state, delta) => {
    const r = rig.current;
    const dt = Math.min(delta, 0.1);
    const held = keys.current;
    r.time += dt;

    // lens: wider on portrait phones; also covers resize / orientation change
    const w = state.size.width, h = state.size.height;
    const aspect = h > 0 ? w / h : 1;
    const portrait = clamp((1.15 - aspect) / 0.45, 0, 1);
    const fov = FOV_LANDSCAPE + (FOV_PORTRAIT - FOV_LANDSCAPE) * portrait;
    const camera = state.camera;
    if (camera instanceof PerspectiveCamera && Math.abs(camera.fov - fov) > 0.01) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }
    const tanV = Math.tan((fov * Math.PI) / 360);
    const tanH = tanV * aspect;
    r.sens = h > 0 ? (fov * Math.PI) / 180 / h : 0.002;

    if (sheetOpen) held.clear();

    // selection changes
    if (selectedSeatId !== r.selSeat) {
      r.selSeat = selectedSeatId;
      r.lastInput = r.time;
      r.idle = false;
      if (r.intro) {
        r.intro = false;
        r.walking = true;
        r.wx = INTRO_X;
        r.wz = INTRO_TO_Z;
      }
      const seat = selectedSeatId ? seatById(selectedSeatId) : undefined;
      if (seat) {
        r.auto = true;
        const dx = r.x - seat.pos[0], dz = r.z - seat.pos[1];
        const d = Math.hypot(dx, dz);
        if (d > SELECT_FAR) {
          const k = SELECT_NEAR / d;
          resolve(r.x, r.z);
          clipLine(out[0], out[1], seat.pos[0] + dx * k, seat.pos[1] + dz * k);
          r.wx = out[0];
          r.wz = out[1];
          r.walking = true;
        }
      } else {
        r.auto = false;
        r.yawT = r.cur[0];
        r.pitchT = 0; // ease back to level
        r.smooth = SMOOTH_AUTO;
      }
    }

    let moved = 0;

    if (r.intro) {
      // step in through the door while panning round to the counter
      const t = clamp(r.time / INTRO_SECONDS, 0, 1);
      const e = t * t * (3 - 2 * t);
      r.x = INTRO_X;
      r.z = INTRO_FROM_Z + (INTRO_TO_Z - INTRO_FROM_Z) * e;
      r.cur[0] = r.yawT = INTRO_YAW * (1 - e);
      r.cur[1] = r.pitchT = 0;
      r.vel[0] = r.vel[1] = 0;
      moved = (Math.abs(INTRO_TO_Z - INTRO_FROM_Z) * 6 * t * (1 - t) * dt) / INTRO_SECONDS;
      if (t >= 1) {
        r.intro = false;
        r.lastInput = r.time;
      }
    } else {
      // keyboard
      let fwd = 0, strafe = 0, turn = 0;
      if (held.size > 0) {
        if (held.has("KeyW") || held.has("ArrowUp")) fwd += 1;
        if (held.has("KeyS") || held.has("ArrowDown")) fwd -= 1;
        if (held.has("KeyD") || held.has("ArrowRight")) strafe += 1;
        if (held.has("KeyA") || held.has("ArrowLeft")) strafe -= 1;
        if (held.has("KeyQ")) turn += 1;
        if (held.has("KeyE")) turn -= 1;
        r.lastInput = r.time;
        r.idle = false;
      }
      if (turn !== 0) {
        r.auto = false;
        r.yawT += turn * TURN_SPEED * dt;
        r.smooth = SMOOTH_DRAG * 2;
      }
      let wantX = 0, wantZ = 0;
      if (fwd !== 0 || strafe !== 0) {
        r.walking = false; // keys cancel tap-to-walk
        r.speed = 0;
        const sy = Math.sin(r.cur[0]), cy = Math.cos(r.cur[0]);
        const n = KEY_SPEED / Math.hypot(fwd, strafe);
        wantX = (-sy * fwd + cy * strafe) * n;
        wantZ = (-cy * fwd - sy * strafe) * n;
      }
      const kk = 1 - Math.exp(-10 * dt);
      r.kvx += (wantX - r.kvx) * kk;
      r.kvz += (wantZ - r.kvz) * kk;

      const px = r.x, pz = r.z;
      let nx = px + r.kvx * dt, nz = pz + r.kvz * dt;

      if (r.walking) {
        const dx = r.wx - px, dz = r.wz - pz;
        const rem = Math.hypot(dx, dz);
        if (rem < 0.02) {
          r.walking = false;
          r.speed = 0;
        } else {
          // ease in, cruise, ease out
          r.speed = Math.min(r.speed + WALK_ACCEL * dt, WALK_SPEED, Math.sqrt(2 * WALK_ACCEL * rem) + 0.05);
          const step = Math.min(r.speed * dt, rem);
          nx = px + (dx / rem) * step;
          nz = pz + (dz / rem) * step;
        }
      }

      resolve(nx, nz);
      r.x = out[0];
      r.z = out[1];
      moved = Math.hypot(r.x - px, r.z - pz);
      if (r.walking && moved < 1e-4 && r.speed * dt > 1e-3) {
        // pinned against something: give up rather than push forever
        r.walking = false;
        r.speed = 0;
      }

      // where to look
      const seat = r.auto && r.selSeat ? seatById(r.selSeat) : undefined;
      if (seat) {
        const dx = seat.pos[0] - r.x, dz = seat.pos[1] - r.z;
        const d = Math.max(Math.hypot(dx, dz), 0.3);
        // portrait: head in the upper third (card covers the bottom);
        // landscape: person left of centre (card docks right)
        const ndcY = 0.12 + (0.44 - 0.12) * portrait;
        const ndcX = -0.28 * (1 - portrait);
        const face = Math.atan2(-dx, -dz) + Math.atan(ndcX * tanH);
        let diff = (face - r.cur[0]) % (Math.PI * 2);
        if (diff > Math.PI) diff -= Math.PI * 2;
        else if (diff < -Math.PI) diff += Math.PI * 2;
        r.yawT = r.cur[0] + diff;
        const headY = seat.pose === "stand" ? HEAD_STAND : HEAD_SIT;
        r.pitchT = clamp(Math.atan2(headY - EYE, d) - Math.atan(ndcY * tanV), -PITCH_LIMIT, PITCH_LIMIT);
        r.smooth = SMOOTH_AUTO;
      } else if (!r.selSeat && !sheetOpen) {
        if (!r.idle && r.time - r.lastInput > IDLE_AFTER) {
          r.idle = true;
          r.idleT = 0;
          r.idleYaw = r.yawT;
        }
        if (r.idle) {
          // very slow sway so the scene never looks frozen
          r.idleT += dt;
          r.yawT = r.idleYaw + Math.sin(r.idleT * 0.22) * 0.075;
          r.pitchT = Math.sin(r.idleT * 0.15) * 0.02;
          r.smooth = SMOOTH_IDLE;
        }
      } else {
        r.idle = false;
      }

      smoothDamp(r.cur, r.vel, 0, r.yawT, r.smooth, dt);
      smoothDamp(r.cur, r.vel, 1, r.pitchT, r.smooth, dt);
      r.cur[1] = clamp(r.cur[1], -PITCH_LIMIT, PITCH_LIMIT);
    }

    // subtle head bob while moving
    const pace = dt > 0 ? clamp(moved / dt / WALK_SPEED, 0, 1) : 0;
    r.bobAmp += (pace - r.bobAmp) * (1 - Math.exp(-6 * dt));
    r.bob += moved * 4.4;
    const bobY = Math.sin(r.bob) * 0.014 * r.bobAmp;

    camera.position.set(r.x, EYE + bobY, r.z);
    camera.rotation.set(r.cur[1], r.cur[0], 0, "YXZ");

    // destination ring
    const ring = ringRef.current, mat = ringMatRef.current;
    if (ring && mat) {
      if (r.markerT < MARKER_SECONDS) {
        r.markerT += dt;
        const t = clamp(r.markerT / MARKER_SECONDS, 0, 1);
        ring.visible = true;
        ring.scale.setScalar(0.55 + 0.75 * (1 - (1 - t) * (1 - t)));
        mat.opacity = 0.55 * (1 - t) * Math.min(1, t * 8);
      } else if (ring.visible) {
        ring.visible = false;
      }
    }
  });

  return (
    <>
      {/* invisible walkable floor: catches taps that pass through the furniture */}
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.001, 0]} onClick={onFloorClick}>
        <planeGeometry args={[ROOM.width, ROOM.depth]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} colorWrite={false} />
      </mesh>
      <mesh ref={ringRef} rotation-x={-Math.PI / 2} visible={false} raycast={noRaycast} renderOrder={5}>
        <ringGeometry args={[0.2, 0.27, 40]} />
        <meshBasicMaterial
          ref={ringMatRef}
          color="#fff3dc"
          transparent
          opacity={0}
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>
    </>
  );
}

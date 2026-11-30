"use client";

import { Html } from "@react-three/drei";
import { useFrame, type ThreeEvent } from "@react-three/fiber";
import { memo, useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { avatarUri } from "@/lib/avatar";
import { SEAT_HEIGHT, TABLE_HEIGHT, seatById } from "@/lib/layout";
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

const SKIN = ["#f0c9a0", "#e3b184", "#d09a6a", "#b98155", "#9c6842", "#7f5233"];
const HAIR = ["#17100d", "#17100d", "#241710", "#2e1d14", "#3b2a1e", "#4d3323", "#77726c"];
const TROUSERS = ["#4a4e5a", "#6b5d4f", "#3f4a46", "#8a7a66", "#2f3440", "#5a4636"];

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

const easeOutBack = (t: number) => {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
};

/* ---------- shared geometry / materials ---------- */

interface Assets {
  torso: THREE.BufferGeometry;
  limb: THREE.BufferGeometry;
  arm: THREE.BufferGeometry;
  head: THREE.BufferGeometry;
  hand: THREE.BufferGeometry;
  foot: THREE.BufferGeometry;
  eye: THREE.BufferGeometry;
  hairCap: THREE.BufferGeometry;
  hairBun: THREE.BufferGeometry;
  hairLong: THREE.BufferGeometry;
  hit: THREE.BufferGeometry;
  ring: THREE.BufferGeometry;
  glow: THREE.BufferGeometry;
  skin: THREE.Material[];
  hair: THREE.Material[];
  trousers: THREE.Material[];
  shoe: THREE.Material;
  eyeMat: THREE.Material;
  hitMat: THREE.Material;
  shirt: (color: string) => THREE.Material;
}

function makeAssets(): Assets {
  const std = (color: string, roughness = 0.85) =>
    new THREE.MeshStandardMaterial({ color, roughness, metalness: 0 });
  const shirts = new Map<string, THREE.Material>();
  return {
    torso: new THREE.CapsuleGeometry(0.17, 0.26, 4, 12),
    limb: new THREE.CapsuleGeometry(0.075, 0.3, 3, 8),
    arm: new THREE.CapsuleGeometry(0.058, 0.3, 3, 8),
    head: new THREE.SphereGeometry(0.15, 16, 12),
    hand: new THREE.SphereGeometry(0.062, 8, 6),
    foot: new THREE.CapsuleGeometry(0.065, 0.1, 3, 8),
    eye: new THREE.SphereGeometry(0.017, 6, 6),
    hairCap: new THREE.SphereGeometry(0.162, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.52),
    hairBun: new THREE.SphereGeometry(0.075, 10, 8),
    hairLong: new THREE.CapsuleGeometry(0.125, 0.16, 3, 10),
    hit: new THREE.CylinderGeometry(0.42, 0.42, 1.5, 8),
    ring: new THREE.RingGeometry(0.56, 0.68, 40),
    glow: new THREE.CircleGeometry(0.68, 40),
    skin: SKIN.map((c) => std(c, 0.7)),
    hair: HAIR.map((c) => std(c, 0.9)),
    trousers: TROUSERS.map((c) => std(c, 0.9)),
    shoe: std("#2b211b", 0.8),
    eyeMat: new THREE.MeshBasicMaterial({ color: "#2a1c14" }),
    hitMat: new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }),
    shirt: (color: string) => {
      let m = shirts.get(color);
      if (!m) {
        m = std(color, 0.8);
        shirts.set(color, m);
      }
      return m;
    },
  };
}

const TMP = new THREE.Vector3();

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
  const [shown, setShown] = useState(false);
  const id = person.id;

  useEffect(() => {
    const r = requestAnimationFrame(() => setShown(true));
    return () => cancelAnimationFrame(r);
  }, []);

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

  const first = person.name.split(" ")[0];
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
        pointerEvents: "auto",
        cursor: "pointer",
        background: "transparent",
        border: 0,
        padding: "4px 6px",
        minWidth: 48,
        minHeight: 48,
        touchAction: "manipulation",
        WebkitTapHighlightColor: "transparent",
        opacity: shown ? 1 : 0,
        transform: `translateY(${shown ? 0 : 6}px) scale(${selected ? 1.08 : 1})`,
        transition: "opacity 320ms ease, transform 320ms cubic-bezier(.2,.9,.3,1.3)",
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
            boxShadow: `0 0 0 2px ${ringColor}, 0 3px 8px rgba(59,42,30,${selected ? 0.4 : 0.25})`,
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
          padding: expanded ? "3px 9px 4px" : "1px 7px 2px",
          borderRadius: expanded ? 11 : 999,
          background: selected ? C.espresso : "rgba(251,245,234,.94)",
          color: selected ? C.paper : C.espresso,
          boxShadow: "0 1px 4px rgba(59,42,30,.18)",
        }}
      >
        <span className="flex items-center gap-1" style={{ fontSize: 11, fontWeight: 600, lineHeight: "15px" }}>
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
              fontSize: 10,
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

const Figure = memo(function Figure({
  person,
  selected,
  assets: a,
}: {
  person: Person;
  selected: boolean;
  assets: Assets;
}) {
  const seat = seatById(person.seatId);
  const body = useRef<THREE.Group>(null);
  const upper = useRef<THREE.Group>(null);
  const head = useRef<THREE.Group>(null);
  const ringMat = useRef<THREE.MeshBasicMaterial>(null);
  const glowMat = useRef<THREE.MeshBasicMaterial>(null);
  const age = useRef(0);
  const sel = useRef(1);
  const tagWrap = useRef<HTMLDivElement>(null);
  const [hovered, setHovered] = useState(false);

  const look = useMemo(() => {
    const h = hash(person.id);
    return {
      skin: a.skin[h % a.skin.length],
      hair: a.hair[(h >>> 4) % a.hair.length],
      trousers: a.trousers[(h >>> 8) % a.trousers.length],
      style: (h >>> 12) % 4, // 0 short, 1 bun, 2 long, 3 full/curly
      phase: ((h >>> 16) % 628) / 100,
      build: 0.94 + (((h >>> 20) % 13) / 100), // 0.94 .. 1.06
    };
  }, [person.id, a]);

  useEffect(() => {
    if (!hovered) return;
    document.body.style.cursor = "pointer";
    return () => {
      document.body.style.cursor = "";
    };
  }, [hovered]);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.1);
    age.current += dt;
    const k = Math.min(age.current / 0.4, 1);
    sel.current = THREE.MathUtils.damp(sel.current, selected ? 1.08 : 1, 10, dt);
    if (body.current) body.current.scale.setScalar(Math.max(0.001, easeOutBack(k)) * sel.current * look.build);

    // shrink tags when the camera is far away so a full room of them does not pile up
    if (tagWrap.current && body.current) {
      const d = state.camera.position.distanceTo(body.current.getWorldPosition(TMP));
      const s = selected ? 1 : THREE.MathUtils.clamp(13 / d, 0.55, 1);
      tagWrap.current.style.transform = `scale(${s.toFixed(3)})`;
    }

    const t = state.clock.elapsedTime + look.phase;
    if (upper.current) {
      upper.current.scale.y = 1 + Math.sin(t * 1.6) * 0.014;
      upper.current.rotation.z = Math.sin(t * 0.55) * 0.022;
      upper.current.rotation.x = Math.sin(t * 0.4 + 1.3) * 0.016;
    }
    if (head.current) {
      head.current.rotation.y = Math.sin(t * 0.33) * 0.16;
      head.current.rotation.x = Math.sin(t * 0.47 + 0.6) * 0.045;
    }
    if (ringMat.current) ringMat.current.opacity = 0.6 + Math.sin(state.clock.elapsedTime * 3) * 0.2;
    if (glowMat.current) glowMat.current.opacity = 0.16 + Math.sin(state.clock.elapsedTime * 3) * 0.05;
  });

  if (!seat) return null;

  const sit = seat.pose === "sit";
  const hipY = sit ? SEAT_HEIGHT + 0.06 : 0.8;
  const shirt = a.shirt(person.color);
  const expanded = selected || hovered;

  // arm from shoulder to hand, in upper-body space (origin at hips, facing -z)
  const shoulderY = 0.5;
  const handY = sit ? TABLE_HEIGHT + 0.05 - hipY : 0.12;
  const handZ = sit ? -0.36 : -0.07;
  const armAngle = Math.atan2(-handZ, shoulderY - handY); // tilt of a y-aligned capsule toward -z
  const armLen = Math.hypot(handZ, shoulderY - handY);

  const onClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    useStore.getState().select(person.id);
  };

  return (
    <group position={[seat.pos[0], 0, seat.pos[1]]} rotation={[0, seat.rotY, 0]}>
      {selected && (
        <group position={[0, 0.02, sit ? -0.16 : 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <mesh geometry={a.glow} renderOrder={1}>
            <meshBasicMaterial ref={glowMat} color={C.honey} transparent opacity={0.18} depthWrite={false} toneMapped={false} />
          </mesh>
          <mesh geometry={a.ring} position={[0, 0, 0.003]} renderOrder={2}>
            <meshBasicMaterial ref={ringMat} color={C.terracotta} transparent opacity={0.7} depthWrite={false} toneMapped={false} />
          </mesh>
        </group>
      )}

      <group
        ref={body}
        scale={0.001}
        onClick={onClick}
        onPointerOver={(e) => {
          e.stopPropagation();
          setHovered(true);
        }}
        onPointerOut={() => setHovered(false)}
      >
        {/* generous invisible tap target */}
        <mesh geometry={a.hit} material={a.hitMat} position={[0, 0.75, sit ? -0.12 : 0]} />

        {/* legs */}
        {[-1, 1].map((s) =>
          sit ? (
            <group key={s} position={[s * 0.095, 0, 0]}>
              <mesh geometry={a.limb} material={look.trousers} position={[0, hipY, -0.2]} rotation={[Math.PI / 2, 0, 0]} scale={[1, 0.95, 1]} castShadow />
              <mesh geometry={a.limb} material={look.trousers} position={[0, hipY / 2 + 0.02, -0.4]} scale={[0.9, hipY / 0.45, 0.9]} castShadow />
              <mesh geometry={a.foot} material={a.shoe} position={[0, 0.06, -0.46]} rotation={[Math.PI / 2, 0, 0]} castShadow />
            </group>
          ) : (
            <group key={s} position={[s * 0.095, 0, 0]}>
              <mesh geometry={a.limb} material={look.trousers} position={[0, hipY / 2 + 0.03, 0]} scale={[1, hipY / 0.45, 1]} castShadow />
              <mesh geometry={a.foot} material={a.shoe} position={[0, 0.06, -0.05]} rotation={[Math.PI / 2, 0, 0]} castShadow />
            </group>
          ),
        )}

        {/* upper body, origin at the hips */}
        <group ref={upper} position={[0, hipY, 0]}>
          <mesh geometry={a.torso} material={shirt} position={[0, 0.3, 0]} castShadow />

          {[-1, 1].map((s) => (
            <group key={s} position={[s * 0.215, shoulderY, 0]} rotation={[armAngle, 0, s * -0.1]}>
              <mesh geometry={a.arm} material={shirt} position={[0, -armLen / 2, 0]} scale={[1, armLen / 0.416, 1]} castShadow />
              <mesh geometry={a.hand} material={look.skin} position={[0, -armLen, 0]} castShadow />
            </group>
          ))}

          {/* neck + head */}
          <mesh geometry={a.hand} material={look.skin} position={[0, 0.6, 0]} scale={[1, 1.2, 1]} />
          <group ref={head} position={[0, 0.74, 0]}>
            <mesh geometry={a.head} material={look.skin} castShadow />
            <mesh geometry={a.eye} material={a.eyeMat} position={[-0.052, 0.012, -0.139]} />
            <mesh geometry={a.eye} material={a.eyeMat} position={[0.052, 0.012, -0.139]} />
            <mesh
              geometry={a.hairCap}
              material={look.hair}
              rotation={[0.42, 0, 0]}
              scale={look.style === 3 ? [1.1, 1.14, 1.1] : 1}
              castShadow
            />
            {look.style === 1 && <mesh geometry={a.hairBun} material={look.hair} position={[0, 0.13, 0.11]} castShadow />}
            {look.style === 2 && <mesh geometry={a.hairLong} material={look.hair} position={[0, -0.09, 0.075]} scale={[1.12, 1, 0.7]} castShadow />}
          </group>
        </group>
      </group>

      <Html
        center
        position={[0, hipY + 0.74 + 0.5, 0]}
        zIndexRange={selected ? [38, 34] : hovered ? [33, 31] : [30, 0]}
        occlude={false}
        style={{ pointerEvents: "none" }}
      >
        <div ref={tagWrap} style={{ transformOrigin: "50% 100%" }}>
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
  const assets = useMemo(() => makeAssets(), []);

  useEffect(
    () => () => {
      for (const v of Object.values(assets)) {
        if (v instanceof THREE.BufferGeometry || v instanceof THREE.Material) v.dispose();
        else if (Array.isArray(v)) v.forEach((m) => m.dispose());
      }
    },
    [assets],
  );

  return (
    <group>
      {people.map((p) => (
        <Figure key={p.id} person={p} selected={p.id === selectedId} assets={assets} />
      ))}
    </group>
  );
}

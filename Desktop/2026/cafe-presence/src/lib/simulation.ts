"use client";

import { useEffect } from "react";
import { icebreaker } from "./icebreaker";
import { SEATS } from "./layout";
import { INITIAL_SEATING, PERSONAS } from "./personas";
import { ME_ID, useStore } from "./store";
import type { Person, Persona, Status } from "./types";

const MIN_PRESENT = 10;
const MAX_PRESENT = 17;
const FIRST_EVENT_MS = 6000;
const WAVE_BACK_MS = 20000;
/** Kept free for the user until they go online. */
const RESERVED = ["long-f1", "long-f2"];
const STATUSES: Status[] = ["open", "heads-down", "on-a-call"];

const rand = <T,>(list: T[]): T => list[Math.floor(Math.random() * list.length)];
const firstName = (p: Persona) => {
  const parts = p.name.split(" ");
  return parts[0] === "Dr." && parts[1] ? parts[1] : parts[0];
};
const others = (people: Person[]) => people.filter((p) => p.id !== ME_ID);

function seedInitial() {
  const { arrive } = useStore.getState();
  for (const { id, seatId } of INITIAL_SEATING) {
    const persona = PERSONAS.find((p) => p.id === id);
    // arrive() is a no-op for someone already present, so a strict-mode remount is safe.
    if (persona) arrive(persona, { silent: true, seatId });
  }
}

function doArrive(): boolean {
  const { people, me, arrive } = useStore.getState();
  if (others(people).length >= MAX_PRESENT) return false;
  const present = new Set(people.map((p) => p.id));
  const absent = PERSONAS.filter((p) => !present.has(p.id));
  if (absent.length === 0) return false;
  const taken = new Set(people.map((p) => p.seatId));
  const free = SEATS.filter((s) => !taken.has(s.id) && (me || !RESERVED.includes(s.id)));
  if (free.length === 0) return false;
  return arrive(rand(absent), { seatId: rand(free).id });
}

function doLeave(): boolean {
  const { people, selectedId, leave } = useStore.getState();
  const present = others(people);
  if (present.length <= MIN_PRESENT) return false;
  const candidates = present.filter((p) => p.id !== selectedId);
  if (candidates.length === 0) return false;
  leave(rand(candidates).id);
  return true;
}

function doStatus(): boolean {
  const { people, setStatus, toast } = useStore.getState();
  const present = others(people);
  if (present.length === 0) return false;
  const p = rand(present);
  const next = rand(STATUSES.filter((s) => s !== p.status));
  setStatus(p.id, next);
  if (next === "open") toast(`${firstName(p)} is open to chat`, p.avatarSeed);
  return true;
}

function randomEvent() {
  const n = others(useStore.getState().people).length;
  const r = Math.random();
  const order =
    n <= MIN_PRESENT
      ? r < 0.6 ? [doArrive, doStatus] : [doStatus, doArrive]
      : n >= MAX_PRESENT
        ? r < 0.6 ? [doLeave, doStatus] : [doStatus, doLeave]
        : r < 0.35
          ? [doArrive, doStatus, doLeave]
          : r < 0.6
            ? [doLeave, doStatus, doArrive]
            : [doStatus, doArrive, doLeave];
  for (const run of order) if (run()) return;
}

function waveBack() {
  const { people, me, toast } = useStore.getState();
  if (!me) return;
  const present = others(people).filter((p) => p.status !== "on-a-call");
  if (present.length === 0) return;
  const scored = present
    .map((p) => ({
      p,
      score: icebreaker(me, p).shared.length * 2 + (p.status === "open" ? 1 : 0),
    }))
    .sort((a, b) => b.score - a.score);
  const best = scored.filter((x) => x.score === scored[0].score).map((x) => x.p);
  const who = rand(best);
  toast(`${firstName(who)} waved at you`, who.avatarSeed);
}

/** Drives the fake "live" cafe. Call once at the top of the app. Causes no re-renders. */
export function useSimulation(): void {
  useEffect(() => {
    let alive = true;
    let eventTimer: ReturnType<typeof setTimeout> | undefined;
    let waveTimer: ReturnType<typeof setTimeout> | undefined;

    seedInitial();

    const schedule = (ms: number, fn: () => void) => {
      eventTimer = setTimeout(() => {
        if (!alive) return;
        fn();
        schedule(9000 + Math.random() * 7000, randomEvent);
      }, ms);
    };
    // First event is always a visible arrival so the place feels live early.
    schedule(FIRST_EVENT_MS, () => {
      if (!doArrive()) randomEvent();
    });

    const armWave = () => {
      clearTimeout(waveTimer);
      waveTimer = setTimeout(() => {
        if (alive) waveBack();
      }, WAVE_BACK_MS);
    };
    if (useStore.getState().me) armWave();
    const unsubscribe = useStore.subscribe((state, prev) => {
      if (state.me && !prev.me) armWave();
      else if (!state.me && prev.me) clearTimeout(waveTimer);
    });

    return () => {
      alive = false;
      clearTimeout(eventTimer);
      clearTimeout(waveTimer);
      unsubscribe();
    };
  }, []);
}

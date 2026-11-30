import { create } from "zustand";
import type { MeInput, Person, Persona, Status, Toast } from "./types";
import { SEATS } from "./layout";

const firstName = (name: string) => {
  const parts = name.trim().split(/\s+/);
  return parts[0] === "Dr." && parts[1] ? `Dr. ${parts[1]}` : parts[0];
};

export const ME_ID = "me";

interface State {
  people: Person[];
  selectedId: string | null;
  me: Person | null;
  sheetOpen: boolean;
  toasts: Toast[];

  select: (id: string | null) => void;
  setSheetOpen: (open: boolean) => void;
  /** Seat a persona at a free seat. Returns false if already present or the cafe is full. */
  arrive: (p: Persona, opts?: { silent?: boolean; seatId?: string }) => boolean;
  leave: (id: string, opts?: { silent?: boolean }) => void;
  setStatus: (id: string, status: Status) => void;
  goOnline: (input: MeInput) => void;
  goOffline: () => void;
  wave: (id: string) => void;
  toast: (text: string, avatarSeed?: string) => void;
  dismissToast: (id: string) => void;
}

let toastN = 0;

export const useStore = create<State>((set, get) => ({
  people: [],
  selectedId: null,
  me: null,
  sheetOpen: false,
  toasts: [],

  select: (id) => set({ selectedId: id }),
  setSheetOpen: (open) => set({ sheetOpen: open }),

  arrive: (p, opts) => {
    const { people } = get();
    if (people.some((x) => x.id === p.id)) return false;
    const taken = new Set(people.map((x) => x.seatId));
    const free = SEATS.filter((s) => !taken.has(s.id));
    if (free.length === 0) return false;
    const seat =
      (opts?.seatId && free.find((s) => s.id === opts.seatId)) ||
      free[Math.floor(Math.random() * free.length)];
    set({ people: [...people, { ...p, seatId: seat.id }] });
    if (!opts?.silent) get().toast(`${firstName(p.name)} just came online`, p.avatarSeed);
    return true;
  },

  leave: (id, opts) => {
    const p = get().people.find((x) => x.id === id);
    if (!p) return;
    set((s) => ({
      people: s.people.filter((x) => x.id !== id),
      selectedId: s.selectedId === id ? null : s.selectedId,
    }));
    if (!opts?.silent) get().toast(`${firstName(p.name)} left`, p.avatarSeed);
  },

  setStatus: (id, status) =>
    set((s) => ({ people: s.people.map((x) => (x.id === id ? { ...x, status } : x)) })),

  goOnline: (input) => {
    const { people } = get();
    const persona: Persona = {
      id: ME_ID,
      name: input.name || "You",
      role: input.role,
      org: "That's you",
      qualifications: [],
      interests: input.interests,
      topic: input.topic,
      status: "open",
      avatarSeed: input.name || "you",
      color: "#e2725b",
    };
    const taken = new Set(people.filter((x) => x.id !== ME_ID).map((x) => x.seatId));
    const prefer = ["long-f1", "long-f2", "long-b1", "long-b2"];
    const seat =
      SEATS.find((s) => prefer.includes(s.id) && !taken.has(s.id)) ??
      SEATS.find((s) => !taken.has(s.id));
    if (!seat) return;
    const me: Person = { ...persona, seatId: seat.id, isMe: true };
    set({
      me,
      people: [...people.filter((x) => x.id !== ME_ID), me],
      sheetOpen: false,
      selectedId: null,
    });
    get().toast("You're online. People here can see you now.", me.avatarSeed);
  },

  goOffline: () =>
    set((s) => ({ me: null, people: s.people.filter((x) => x.id !== ME_ID) })),

  wave: (id) => {
    const p = get().people.find((x) => x.id === id);
    if (!p || p.waved) return;
    set((s) => ({ people: s.people.map((x) => (x.id === id ? { ...x, waved: true } : x)) }));
    get().toast(`You waved at ${firstName(p.name)}`, p.avatarSeed);
  },

  toast: (text, avatarSeed) => {
    const id = `t${++toastN}`;
    set((s) => ({ toasts: [...s.toasts.slice(-2), { id, text, avatarSeed }] }));
    setTimeout(() => get().dismissToast(id), 4200);
  },

  dismissToast: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
}));

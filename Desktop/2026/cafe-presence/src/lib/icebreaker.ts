import type { Persona } from "./types";

/** Interests in the same cluster count as a near-match. */
const CLUSTERS: string[][] = [
  ["ai agents", "llms", "llm", "ml", "machine learning", "ai", "agents", "rag", "nlp", "deep learning", "genai"],
  ["startups", "startup", "entrepreneurship", "founders", "building", "saas"],
  ["fundraising", "investing", "angel investing", "venture capital", "vc", "markets", "finance", "stocks"],
  ["product", "product management", "ux", "user research", "growth"],
  ["design", "ux", "ui", "architecture", "typography", "branding"],
  ["specialty coffee", "coffee", "pour over", "espresso"],
  ["running", "marathons", "fitness", "cycling"],
  ["basketball", "nba", "sports"],
  ["chess", "board games", "poker"],
  ["films", "movies", "cinema", "filmmaking", "documentaries", "photography"],
];

const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, " ");

function clustersOf(interest: string): number[] {
  const out: number[] = [];
  CLUSTERS.forEach((c, i) => {
    if (c.includes(interest)) out.push(i);
  });
  return out;
}

function sharedInterests(me: Persona, other: Persona): string[] {
  const mine = me.interests.map(norm).filter(Boolean);
  const mineSet = new Set(mine);
  const mineClusters = new Set(mine.flatMap(clustersOf));
  const exact: string[] = [];
  const near: string[] = [];
  for (const raw of other.interests) {
    const t = norm(raw);
    if (!t || exact.includes(t) || near.includes(t)) continue;
    if (mineSet.has(t)) exact.push(t);
    else if (clustersOf(t).some((c) => mineClusters.has(c))) near.push(t);
  }
  return [...exact, ...near];
}

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

const first = (p: Persona) => {
  const parts = p.name.trim().split(/\s+/);
  return parts[0] === "Dr." && parts[1] ? parts[1] : parts[0];
};

const MAX = 140;

type Ctx = { n: string; t: string; s: string; mine: string; q: string };

/** Shared interest + their topic. */
const SHARED: ((c: Ctx) => string)[] = [
  (c) => `Hi ${c.n}, I'm into ${c.s} too. What's the hardest part of ${c.t}?`,
  (c) => `${c.n}, we overlap on ${c.s}. I'd like to hear your take on ${c.t}.`,
  (c) => `Saw ${c.s} on your profile, same here. How did you end up thinking about ${c.t}?`,
  (c) => `Hey ${c.n}, ${c.s} is my thing too. What have you learned so far about ${c.t}?`,
  (c) => `${c.n}, quick one since we both like ${c.s}: what's your current view on ${c.t}?`,
];

/** Their topic connected to what the user does or wants to discuss. */
const CONNECT: ((c: Ctx) => string)[] = [
  (c) => `Hi ${c.n}, I'm working on ${c.mine}. Does that connect with ${c.t} for you?`,
  (c) => `${c.n}, I've been stuck on ${c.mine}. Curious how you think about ${c.t}.`,
  (c) => `Hey ${c.n}, my world is ${c.mine}, but ${c.t} caught my eye. Where would you start?`,
];

/** Their topic alone. */
const TOPIC: ((c: Ctx) => string)[] = [
  (c) => `Hi ${c.n}, I saw you want to talk about ${c.t}. What got you onto it?`,
  (c) => `${c.n}, mind if I ask about ${c.t}? I'd like to hear what you've seen so far.`,
  (c) => `Hey ${c.n}, what's the one thing people get wrong about ${c.t}?`,
  (c) => `Hi ${c.n}, got five minutes for ${c.t}? I have a question on it.`,
];

/** Credential-based. */
const CRED: ((c: Ctx) => string)[] = [
  (c) => `Hi ${c.n}, your profile says "${c.q}". How did that shape how you see ${c.t}?`,
  (c) => `${c.n}, "${c.q}" caught my eye. What from that carries over to ${c.t}?`,
];

function pick(list: ((c: Ctx) => string)[], seed: number, c: Ctx): string | null {
  for (let i = 0; i < list.length; i++) {
    const line = list[(seed + i) % list.length](c);
    if (line.length <= MAX) return line;
  }
  return null;
}

export function icebreaker(
  me: Persona | null,
  other: Persona,
): { line: string; shared: string[] } {
  const shared = me ? sharedInterests(me, other) : [];
  const seed = hash(`${me?.id ?? "anon"}|${me?.name ?? ""}|${other.id}`);
  const mine = norm(me?.topic ?? "") ? me!.topic.trim() : (me?.role ?? "").trim().toLowerCase();
  const q = other.qualifications[seed % Math.max(1, other.qualifications.length)] ?? "";
  const c: Ctx = { n: first(other), t: other.topic.trim(), s: shared[0] ?? "", mine, q };

  let line: string | null = null;
  if (c.s && c.t) line = pick(SHARED, seed, c);
  // Roughly a third of no-overlap pairs get a credential opener, for variety.
  const credFirst = !c.s && q && seed % 3 === 0;
  if (!line && credFirst) line = pick(CRED, seed >>> 3, c);
  if (!line && me && mine && mine.length <= 48 && c.t) line = pick(CONNECT, seed, c);
  if (!line && c.t) line = pick(TOPIC, seed, c);
  if (!line && q) line = pick(CRED, seed, c);
  if (!line) line = `Hi ${c.n}, what are you working on today?`;

  return { line, shared };
}

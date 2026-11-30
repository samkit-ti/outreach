export type Status = "open" | "heads-down" | "on-a-call";

/** A profile. Personas are fictional; the "me" profile comes from the Go online sheet. */
export interface Persona {
  id: string;
  name: string;
  /** e.g. "ML engineer" */
  role: string;
  /** e.g. "Remote, Stripe" or "IIM-A, PGP '27" */
  org: string;
  /** 2-3 short credentials, e.g. "B.Tech, IIT Gandhinagar" */
  qualifications: string[];
  /** 3-5 lowercase interest tags, e.g. "rag", "specialty coffee" */
  interests: string[];
  /** What they want to talk about right now, one short phrase */
  topic: string;
  status: Status;
  /** Seed for the generated avatar (see lib/avatar.ts) */
  avatarSeed: string;
  /** Shirt colour of the 3D figure, hex */
  color: string;
}

/** A persona currently present in the cafe. */
export interface Person extends Persona {
  seatId: string;
  isMe?: boolean;
  /** true once the local user has waved at them */
  waved?: boolean;
}

export interface Toast {
  id: string;
  text: string;
  avatarSeed?: string;
}

export interface MeInput {
  name: string;
  role: string;
  interests: string[];
  topic: string;
}

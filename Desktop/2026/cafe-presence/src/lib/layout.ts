/**
 * Shared floor plan. Units are metres. Floor is y = 0, room is centred on the origin.
 * x runs left (-) to right (+), z runs back wall (-) to open front (+).
 * The front (z = +ROOM.depth/2) and the right side have no wall so the camera can see in.
 */
export const ROOM = { width: 14, depth: 10, wallHeight: 3.2 } as const;

export const SEAT_HEIGHT = 0.48; // top of a chair seat
export const TABLE_HEIGHT = 0.76;

export type TableKind = "long" | "round" | "sofa" | "counter";

export interface Table {
  id: string;
  kind: TableKind;
  /** centre on the floor [x, z] */
  pos: [number, number];
  /** footprint [x size, z size]; for round tables both = diameter */
  size: [number, number];
  label: string;
}

export interface Seat {
  id: string;
  tableId: string;
  /** [x, z] on the floor */
  pos: [number, number];
  /** rotation around y so the figure faces its table (0 = facing -z) */
  rotY: number;
  pose: "sit" | "stand";
}

export const TABLES: Table[] = [
  { id: "long", kind: "long", pos: [0, 0.8], size: [4.4, 1.1], label: "Work table" },
  { id: "r1", kind: "round", pos: [-5, -1.2], size: [0.9, 0.9], label: "Window table" },
  { id: "r2", kind: "round", pos: [-5, 1.8], size: [0.9, 0.9], label: "Window table" },
  { id: "r3", kind: "round", pos: [4.6, -1.6], size: [0.9, 0.9], label: "Corner table" },
  { id: "sofa", kind: "sofa", pos: [4.6, 2.4], size: [1.2, 0.7], label: "Lounge" },
  { id: "counter", kind: "counter", pos: [-0.5, -3.9], size: [6, 0.9], label: "Coffee bar" },
];

const longSeats: Seat[] = [-1.65, -0.55, 0.55, 1.65].flatMap((dx, i) => [
  { id: `long-b${i}`, tableId: "long", pos: [dx, 0.8 - 0.95] as [number, number], rotY: Math.PI, pose: "sit" as const },
  { id: `long-f${i}`, tableId: "long", pos: [dx, 0.8 + 0.95] as [number, number], rotY: 0, pose: "sit" as const },
]);

function roundSeats(id: string, [x, z]: [number, number]): Seat[] {
  return [
    { id: `${id}-a`, tableId: id, pos: [x - 0.85, z], rotY: -Math.PI / 2, pose: "sit" },
    { id: `${id}-b`, tableId: id, pos: [x + 0.85, z], rotY: Math.PI / 2, pose: "sit" },
  ];
}

export const SEATS: Seat[] = [
  ...longSeats,
  ...roundSeats("r1", [-5, -1.2]),
  ...roundSeats("r2", [-5, 1.8]),
  ...roundSeats("r3", [4.6, -1.6]),
  // sofa: an L of three seats around a low table
  { id: "sofa-a", tableId: "sofa", pos: [3.9, 3.5], rotY: 0, pose: "sit" },
  { id: "sofa-b", tableId: "sofa", pos: [5.3, 3.5], rotY: 0, pose: "sit" },
  { id: "sofa-c", tableId: "sofa", pos: [5.9, 2.4], rotY: Math.PI / 2, pose: "sit" },
  // standing at the coffee bar, facing the counter (back wall)
  { id: "bar-a", tableId: "counter", pos: [-2, -2.9], rotY: 0, pose: "stand" },
  { id: "bar-b", tableId: "counter", pos: [0.6, -2.9], rotY: 0, pose: "stand" },
];

export const seatById = (id: string) => SEATS.find((s) => s.id === id);
export const tableById = (id: string) => TABLES.find((t) => t.id === id);

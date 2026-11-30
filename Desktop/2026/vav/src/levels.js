// Level data. Built with fills instead of hand-typed rows so widths can't drift.
// Legend: # stone, ~ loose tile, G gate, X shortcut wall (opens on riddle), e elephant ledge,
// P player, S riddle statue, E exit, D dwarpal, B boss, ^ spikes, | blade pivot, _ plate, d diya.
export const TILE = 30;

const grid = (w, h) => Array.from({ length: h }, () => Array(w).fill(' '));
const fill = (g, c0, r0, c1, r1, ch) => {
  for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) g[r][c] = ch;
};
const put = (g, c, r, ch) => { g[r][c] = ch; };
const shell = (w, h) => {
  const g = grid(w, h);
  fill(g, 0, 0, w - 1, 0, '#');
  fill(g, 0, 0, 0, h - 1, '#');
  fill(g, w - 1, 0, w - 1, h - 1, '#');
  return g;
};

function entrance() {
  const g = shell(32, 18);
  fill(g, 1, 15, 30, 17, '#');
  fill(g, 6, 15, 8, 16, ' ');            // pit: running jump
  fill(g, 11, 15, 12, 15, '~');          // loose tiles
  fill(g, 11, 16, 12, 16, ' ');
  fill(g, 16, 12, 18, 12, '#');          // first ledge (grab)
  fill(g, 19, 9, 22, 12, '#');           // second ledge (grab)
  fill(g, 16, 13, 16, 14, 'X');          // shortcut tunnel under the ledges
  put(g, 2, 14, 'P'); put(g, 4, 14, 'S'); put(g, 28, 14, 'E');
  return {
    num: 'I', name: 'Entrance Pavilion', sub: 'The water is gone. Go down.',
    pal: ['#e9c88f', '#b98a52'], sky: true, dim: 0.34, grid: g,
    boon: 'A passage opens beneath the pavilion.',
    texts: [
      { c: 7, r: 12, t: 'Run, then ↑ to leap' },
      { c: 13.5, r: 10.2, t: 'Jump at a wall to grab its ledge.\n↑ climbs up' },
      { c: 20.5, r: 6.6, t: '↓ at an edge: hang.\n↓ again: drop safely' },
      { c: 4, r: 11.6, t: 'E: speak' },
    ],
  };
}

function elephants() {
  const g = shell(32, 18);
  fill(g, 1, 15, 30, 17, '#');
  fill(g, 22, 1, 22, 12, '#');           // wall above the gate
  fill(g, 22, 8, 22, 10, 'X');           // shortcut through the wall
  fill(g, 22, 13, 22, 14, 'G');
  fill(g, 14, 12, 15, 12, 'e');
  fill(g, 18, 11, 21, 11, 'e');
  put(g, 19, 10, '_');
  put(g, 14, 11, 'd');
  put(g, 7, 14, '^'); put(g, 8, 14, '^'); put(g, 11, 14, '^'); put(g, 12, 14, '^');
  put(g, 2, 14, 'P'); put(g, 4, 14, 'S'); put(g, 26, 14, 'D'); put(g, 29, 14, 'E');
  return {
    num: 'II', name: 'Elephant Gallery', sub: 'Stone elephants hold the ledges. Something else holds the gate.',
    pal: ['#d2a868', '#9a6f3f'], dim: 0.42, grid: g,
    boon: 'The wall above the gate gives way.',
    texts: [
      { c: 9.5, r: 11.6, t: 'Hold Shift: careful steps\npass safely through spikes' },
      { c: 19.5, r: 7.6, t: 'The plate opens the gate.\nNot for long' },
      { c: 26.5, r: 10.6, t: 'X strike · Z block\nBlock, then strike' },
    ],
  };
}

function dark() {
  const g = shell(32, 18);
  fill(g, 1, 12, 25, 17, '#');
  fill(g, 6, 15, 25, 16, ' ');           // tunnel under the floor
  fill(g, 26, 17, 30, 17, '#');
  fill(g, 6, 12, 6, 14, 'X');            // shortcut: drop into the tunnel
  fill(g, 17, 1, 21, 7, '#');            // low ceiling for the blade
  put(g, 19, 8, '|');
  put(g, 9, 11, '^'); put(g, 10, 11, '^');
  fill(g, 13, 12, 15, 12, ' ');          // spike trench
  fill(g, 13, 13, 15, 13, '^');
  fill(g, 22, 12, 23, 12, '~');          // loose tiles over spikes
  fill(g, 22, 13, 23, 13, '^');
  put(g, 16, 11, 'd');
  put(g, 2, 11, 'P'); put(g, 4, 11, 'S'); put(g, 28, 16, 'D'); put(g, 30, 16, 'E');
  return {
    num: 'III', name: 'The Dark Floor', sub: 'Your diya shows only what is near.',
    pal: ['#6e5536', '#3d2d1c'], dim: 0.5, dark: true, grid: g,
    boon: 'A tunnel opens under the dark floor.',
    texts: [],
  };
}

function rising() {
  const g = shell(32, 36);
  fill(g, 1, 33, 30, 35, '#');
  const plat = (r, c0, c1) => fill(g, c0, r, c1, r, 'e');
  plat(30, 9, 12); plat(28, 15, 18); plat(25, 21, 25); plat(22, 14, 17); plat(19, 7, 10);
  plat(17, 2, 4); plat(14, 7, 11); plat(12, 14, 17); plat(9, 20, 25); plat(6, 27, 30);
  put(g, 3, 16, 'd');
  put(g, 3, 32, 'P'); put(g, 5, 32, 'S'); put(g, 29, 5, 'E');
  return {
    num: 'IV', name: 'Rising Water', sub: 'The water is coming back the wrong way. Climb.',
    pal: ['#8a7a58', '#39524f'], dim: 0.42, grid: g,
    water: { speed: 15, delay: 3000 },
    boon: 'The statue holds back the water.',
    texts: [],
  };
}

function kund() {
  const g = shell(32, 18);
  fill(g, 1, 15, 30, 17, '#');
  fill(g, 11, 15, 20, 15, ' ');          // the dry kund
  fill(g, 1, 1, 3, 12, '#');             // alcove roof
  fill(g, 3, 13, 3, 14, 'X');
  put(g, 1, 14, 'd'); put(g, 2, 14, 'd');
  put(g, 5, 14, 'P'); put(g, 7, 14, 'S'); put(g, 24, 14, 'B');
  return {
    num: 'V', name: 'The Kund', sub: 'The great dwarpal guards the dry well.',
    pal: ['#8c6f48', '#2e2a2a'], dim: 0.46, grid: g,
    kund: { c0: 11, c1: 20, r: 15 },
    boon: 'An alcove of diyas opens behind you.',
    texts: [],
  };
}

export const LEVELS = [entrance(), elephants(), dark(), rising(), kund()];

// A hand-built 3D model of Adalaj vav, following its real plan: a long stepped corridor running
// north, five storeys deep, crossed by pillared pavilions that gain a storey at each landing,
// ending at an octagonal well shaft. Dimensions are approximate, not surveyed.
import * as THREE from 'three';

export const HALF_W = 3.6, STOREY = 4, FLIGHT = 8, LANDING = 10, STEPS = 16;
export const SPAN = FLIGHT + LANDING, ZTOT = -5 * SPAN;

function stoneTexture(kind) {
  const c = document.createElement('canvas'); c.width = c.height = 512;
  const g = c.getContext('2d');
  g.fillStyle = kind === 'dark' ? '#4d4438' : '#b3a488'; g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 9000; i++) {
    g.fillStyle = Math.random() < 0.5 ? 'rgba(255,245,220,.07)' : 'rgba(40,30,15,.08)';
    g.fillRect(Math.random() * 512, Math.random() * 512, 2 + Math.random() * 5, 1 + Math.random() * 2);
  }
  for (let i = 0; i < (kind === 'floor' ? 0 : 26); i++) {   // weather stains running down
    const x = Math.random() * 512, w = 6 + Math.random() * 26;
    const gr = g.createLinearGradient(0, 0, 0, 512);
    gr.addColorStop(0, 'rgba(45,38,28,.22)'); gr.addColorStop(1, 'rgba(45,38,28,0)');
    g.fillStyle = gr; g.fillRect(x, 0, w, 512);
  }
  if (kind === 'block' || kind === 'floor') {
    g.strokeStyle = 'rgba(50,40,25,.55)'; g.lineWidth = 3;
    for (let y = 0; y <= 512; y += 128) { g.beginPath(); g.moveTo(0, y); g.lineTo(512, y); g.stroke(); }
    for (let r = 0; r < 4; r++) for (let x = (r % 2) * 128; x <= 512; x += 256) {
      g.beginPath(); g.moveTo(x, r * 128); g.lineTo(x, r * 128 + 128); g.stroke();
    }
  }
  if (kind === 'carved') {                              // bands of lozenges, petals and beads
    const band = (y, h, draw) => { g.fillStyle = 'rgba(40,30,15,.28)'; g.fillRect(0, y, 512, h); draw(y, h); };
    g.strokeStyle = 'rgba(30,22,10,.7)'; g.lineWidth = 3; g.fillStyle = 'rgba(235,222,190,.5)';
    band(20, 110, (y, h) => { for (let x = 32; x < 512; x += 64) {
      g.beginPath(); g.moveTo(x, y + 8); g.lineTo(x + 26, y + h / 2); g.lineTo(x, y + h - 8); g.lineTo(x - 26, y + h / 2); g.closePath();
      g.fillStyle = 'rgba(235,222,190,.35)'; g.fill(); g.stroke(); } });
    band(170, 60, (y, h) => { for (let x = 16; x < 512; x += 32) { g.beginPath(); g.arc(x, y + h / 2, 11, 0, 7); g.fillStyle = 'rgba(235,222,190,.35)'; g.fill(); g.stroke(); } });
    band(270, 130, (y, h) => { for (let x = 0; x < 512; x += 64) {
      g.beginPath(); g.moveTo(x, y + h); g.quadraticCurveTo(x + 32, y - 30, x + 64, y + h); g.stroke();
      g.beginPath(); g.moveTo(x + 16, y + h); g.quadraticCurveTo(x + 32, y + 20, x + 48, y + h); g.stroke(); } });
    band(440, 50, (y, h) => { for (let x = 8; x < 512; x += 24) { g.strokeRect(x, y + 10, 12, h - 20); } });
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

export function buildAdalaj(scene) {
  const M = {
    block: new THREE.MeshStandardMaterial({ map: stoneTexture('block'), roughness: 0.95 }),
    plain: new THREE.MeshStandardMaterial({ map: stoneTexture('plain'), roughness: 0.95 }),
    carved: new THREE.MeshStandardMaterial({ map: stoneTexture('carved'), roughness: 0.9 }),
    floor: new THREE.MeshStandardMaterial({ map: stoneTexture('floor'), roughness: 0.95 }),
    dark: new THREE.MeshStandardMaterial({ map: stoneTexture('dark'), roughness: 1 }),
  };
  const boxes = [];
  const TILE = 2.4;                                    // metres per texture repeat

  // box with UVs scaled to its real size, so one shared material tiles evenly
  function box(x0, y0, z0, x1, y1, z1, mat = 'block', solid = true, shadow = true) {
    const w = x1 - x0, h = y1 - y0, d = z1 - z0;
    const geo = new THREE.BoxGeometry(w, h, d);
    const uv = geo.attributes.uv;
    const dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
    for (let f = 0; f < 6; f++) for (let i = 0; i < 4; i++) {
      const k = f * 4 + i;
      uv.setXY(k, uv.getX(k) * dims[f][0] / TILE, uv.getY(k) * dims[f][1] / TILE);
    }
    const m = new THREE.Mesh(geo, M[mat]);
    m.position.set(x0 + w / 2, y0 + h / 2, z0 + d / 2);
    m.castShadow = shadow; m.receiveShadow = true;
    scene.add(m);
    const rec = { min: [x0, y0, z0], max: [x1, y1, z1], mesh: m };
    if (solid) boxes.push(rec);
    return rec;
  }

  const shaftGeo = new THREE.CylinderGeometry(0.2, 0.22, 1, 8);
  const ringGeo = new THREE.CylinderGeometry(0.27, 0.27, 0.12, 8);
  function pillar(x, z, yBase, yTop, solid) {
    const h = yTop - yBase;
    box(x - 0.32, yBase, z - 0.32, x + 0.32, yBase + 0.45, z + 0.32, 'carved', false);
    const s = new THREE.Mesh(shaftGeo, M.plain); s.scale.y = h - 0.95; s.position.set(x, yBase + 0.45 + (h - 0.95) / 2, z);
    s.castShadow = s.receiveShadow = true; scene.add(s);
    for (const f of [0.3, 0.62]) { const r = new THREE.Mesh(ringGeo, M.carved); r.position.set(x, yBase + h * f, z); r.castShadow = true; scene.add(r); }
    box(x - 0.36, yTop - 0.5, z - 0.36, x + 0.36, yTop - 0.24, z + 0.36, 'carved', false);
    box(x - 0.75, yTop - 0.24, z - 0.17, x + 0.75, yTop, z + 0.17, 'carved', false);      // bracket arms
    box(x - 0.17, yTop - 0.24, z - 0.75, x + 0.17, yTop, z + 0.75, 'carved', false);
    if (solid) boxes.push({ min: [x - 0.3, yBase, z - 0.3], max: [x + 0.3, yTop, z + 0.3] });
  }

  const BASE = -30;
  // ground around the mouth of the well, and the south approach
  box(-HALF_W, BASE, 0, HALF_W, 0, 14, 'floor');
  box(-HALF_W - 16, BASE, ZTOT - 12, -HALF_W, 0, 14, 'floor', true, false);
  box(HALF_W, BASE, ZTOT - 12, HALF_W + 16, 0, 14, 'floor', true, false);
  box(-HALF_W - 16, BASE, ZTOT - 28, HALF_W + 16, 0, ZTOT - 12, 'floor', true, false);
  // parapets along the rim
  box(-HALF_W - 0.5, 0, ZTOT - 12, -HALF_W, 0.9, 0, 'carved');
  box(HALF_W, 0, ZTOT - 12, HALF_W + 0.5, 0.9, 0, 'carved');

  const landings = [];
  let z = 0;
  for (let k = 1; k <= 5; k++) {
    const yTop = -(k - 1) * STOREY;
    if (k === 4) {
      // storey 4: the stairs are gone. A cistern: three drops in, three tall risers out.
      box(-HALF_W, BASE, z - 1, HALF_W, yTop - 2.8, z, 'floor');
      box(-HALF_W, BASE, z - 2, HALF_W, yTop - 5.6, z - 1, 'floor');
      box(-HALF_W, BASE, z - 5, HALF_W, yTop - 8.4, z - 2, 'floor');
      box(-HALF_W, BASE, z - 6, HALF_W, yTop - 6.9, z - 5, 'block');
      box(-HALF_W, BASE, z - 7, HALF_W, yTop - 5.4, z - 6, 'block');
      box(-HALF_W, BASE, z - 8, HALF_W, yTop - 4.0, z - 7, 'block');
    } else {
      for (let i = 0; i < STEPS; i++) {
        if (k === 1 && i >= 6 && i <= 12) continue;          // storey 1: broken steps to leap
        box(-HALF_W, BASE, z - (i + 1) * (FLIGHT / STEPS), HALF_W, yTop - (i + 1) * (STOREY / STEPS), z - i * (FLIGHT / STEPS), 'floor');
      }
      if (k === 1) box(-HALF_W, BASE, z - 6.5, HALF_W, yTop - 4.7, z - 3, 'floor');
    }
    z -= FLIGHT;
    const y = -k * STOREY, za = z, zb = z - LANDING;
    if (k === 3) {
      // storey 3: a spiked pit near the far end of the landing
      box(-HALF_W, BASE, za - 7.2, HALF_W, y, za, 'floor');
      box(-HALF_W, BASE, za - 8.8, HALF_W, y - 2.4, za - 7.2, 'dark');
      box(-HALF_W, y - 2.4, za - 8.8, -2.4, y - 1.4, za - 8.0, 'block');
      box(-HALF_W, BASE, zb, HALF_W, y, za - 8.8, 'floor');
    } else box(-HALF_W, BASE, zb, HALF_W, y, za, 'floor');
    landings.push({ k, y, za, zb });
    // the pavilion over this landing: one storey of pillars per level, bridged by slabs
    for (let j = 0; j < k; j++) {
      const top = -j * STOREY, floor = top - STOREY;
      box(-HALF_W, top - 0.45, zb + 0.15, HALF_W, top, za - 0.15, 'plain', j > 0 ? false : true);
      for (const zz of [za - 0.7, (za + zb) / 2, zb + 0.7]) {
        box(-HALF_W, top - 0.9, zz - 0.26, HALF_W, top - 0.45, zz + 0.26, 'carved', false);       // lintel beam
        for (const x of [-HALF_W + 0.55, -1.3, 1.3, HALF_W - 0.55]) pillar(x, zz, floor, top - 0.9, j === k - 1);
      }
      // carved niche on each side wall of this storey
      for (const sx of [-1, 1]) {
        const xw = sx * HALF_W, zc = za - 2.9;
        box(Math.min(xw, xw - sx * 0.1), floor + 1.0, zc - 0.55, Math.max(xw, xw - sx * 0.1), floor + 2.6, zc + 0.55, 'dark', false, false);
        box(Math.min(xw, xw - sx * 0.2), floor + 2.6, zc - 0.8, Math.max(xw, xw - sx * 0.2), floor + 2.95, zc + 0.8, 'carved', false, false);
        box(Math.min(xw, xw - sx * 0.2), floor + 0.75, zc - 0.8, Math.max(xw, xw - sx * 0.2), floor + 1.0, zc + 0.8, 'carved', false, false);
      }
    }
    z = zb;
  }
  // carved string courses along both walls at every storey
  for (let j = 1; j <= 5; j++) for (const sx of [-1, 1]) {
    const xw = sx * HALF_W;
    box(Math.min(xw, xw - sx * 0.16), -j * STOREY + STOREY - 0.75, z, Math.max(xw, xw - sx * 0.16), -j * STOREY + STOREY - 0.45, 0, 'carved', false, false);
  }

  // the octagonal well shaft at the north end
  const zEnd = z, R = 4.9, cz = zEnd - R - 0.2;
  const seg = 2 * R * Math.tan(Math.PI / 8) + 0.45;
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;                 // a = 0 faces south, toward the corridor
    const south = i === 0;
    const y0 = south ? -5 * STOREY + 3.4 : BASE, y1 = 0.9;
    const m = new THREE.Mesh(new THREE.BoxGeometry(seg, y1 - y0, 0.9), M.block);
    const uv = m.geometry.attributes.uv;
    for (let k2 = 0; k2 < uv.count; k2++) uv.setXY(k2, uv.getX(k2) * seg / TILE, uv.getY(k2) * (y1 - y0) / TILE);
    m.position.set(Math.sin(a) * (R + 0.45), (y0 + y1) / 2, cz + Math.cos(a) * (R + 0.45));
    m.rotation.y = a; m.castShadow = m.receiveShadow = true; scene.add(m);
    for (let j = 1; j <= 5; j++) {                    // gallery ledge on each storey
      const l = new THREE.Mesh(new THREE.BoxGeometry(seg, 0.3, 0.5), M.carved);
      l.position.set(Math.sin(a) * (R - 0.05), -j * STOREY + STOREY - 0.6, cz + Math.cos(a) * (R - 0.05));
      l.rotation.y = a; scene.add(l);
    }
  }
  box(-HALF_W, -5 * STOREY, zEnd - 0.5, HALF_W, -5 * STOREY + 1.0, zEnd - 0.15, 'carved');
  boxes.push({ min: [-HALF_W, -5 * STOREY, zEnd - 0.5], max: [HALF_W, -5 * STOREY + 4, zEnd - 0.15] });   // nobody jumps into the well       // rail before the well
  box(-HALF_W - 1, BASE, zEnd - 0.5, -2.2, 0, zEnd, 'block');
  box(2.2, BASE, zEnd - 0.5, HALF_W + 1, 0, zEnd, 'block');
  const water = new THREE.Mesh(new THREE.CircleGeometry(R + 0.3, 8),
    new THREE.MeshStandardMaterial({ color: 0x1f6f8f, emissive: 0x06303f, roughness: 0.08, metalness: 0.5, transparent: true, opacity: 0.86 }));
  water.rotation.x = -Math.PI / 2; water.rotation.z = Math.PI / 8; water.position.set(0, -5 * STOREY - 1.1, cz);
  scene.add(water);

  return { boxes, box, M, landings, zEnd, wellCenter: new THREE.Vector3(0, -5 * STOREY, cz), water };
}

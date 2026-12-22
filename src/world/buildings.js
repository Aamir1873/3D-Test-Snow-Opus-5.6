// Houses, the barn, the church, the cabin and the huts. Local frame: the front
// faces +z, y = 0 is the ground at the building's centre.
import * as THREE from 'three';
import { WINDOW_CELLS } from '../textures.js';
import { fbm, rng, smooth } from '../util.js';

const TRIM = 0xe9e4d6, DARK = 0x3b2a20, ROOF = 0x4a3a33, STONE = 0x8b8a90;
const cone = new THREE.ConeGeometry(0.035, 1, 5);
const lump = new THREE.SphereGeometry(1, 18, 10);

// A thick quilt of snow over a gable roof. Ridge runs along z.
function snowRoof(span, len, rise, over, thick, seed) {
  const nu = 34, nv = Math.max(12, Math.round(len * 2.4)), p = [], uv = [], idx = [];
  const half = span / 2 + over + 0.05, hl = len / 2 + over + 0.05;
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
    const a = Math.sin((i / nu - 0.5) * Math.PI), b = Math.sin((j / nv - 0.5) * Math.PI);
    const x = a * half, z = b * hl;
    const round = Math.sqrt(Math.max(0, (1 - Math.abs(a) ** 14) * (1 - Math.abs(b) ** 22)));
    const wave = fbm(x * 0.8 + seed, z * 0.8, 3);
    const t = thick * (0.72 + wave * 0.65) * round;
    const roof = rise * (1 - (Math.sqrt(x * x + 0.05) - 0.05) / (span / 2));
    const sag = Math.abs(a) ** 10 * (0.05 + 0.12 * fbm(z * 1.6 + seed, 4, 2));
    p.push(x * (1 + 0.012 * wave), roof + t - sag + 0.05, z);
    uv.push(x / 3, z / 3);
  }
  const w = nu + 1;
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const k = j * w + i; idx.push(k, k + w, k + 1, k + 1, k + w, k + w + 1); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// Walls with gable ends. Ridge along z; the texture runs in metres.
function gableWalls(b, mat, color, span, len, y0, h, rise, tile) {
  const s = span / 2, l = len / 2, t = 1 / tile, top = y0 + h;
  for (const e of [-1, 1]) {
    const q = [[e * s, y0, e * l], [e * s, y0, -e * l], [e * s, top, -e * l], [e * s, top, e * l]];
    b.poly(mat, color, q, q.map((p) => [p[2] * t, p[1] * t]));
    const f = [[-e * s, y0, e * l], [e * s, y0, e * l], [e * s, top, e * l], [0, top + rise, e * l], [-e * s, top, e * l]];
    b.poly(mat, color, f, f.map((p) => [p[0] * t + 0.3, p[1] * t]));
  }
}

function windowPane(b, zone, w, h, cell, arched) {
  const g = arched ? new THREE.ShapeGeometry(archShape(w, h), 10) : new THREE.PlaneGeometry(w, h);
  const uv = g.attributes.uv, p = g.attributes.position;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (cell + 0.02 + (p.getX(i) / w + 0.5) * 0.96) / WINDOW_CELLS, p.getY(i) / h + 0.5);
  b.add(`window${zone}`, g, 0xffffff, { z: 0.02 });
}
function archShape(w, h) {
  const s = new THREE.Shape(), r = w / 2;
  s.moveTo(-r, -h / 2); s.lineTo(r, -h / 2); s.lineTo(r, h / 2 - r); s.absarc(0, h / 2 - r, r, 0, Math.PI); s.lineTo(-r, -h / 2);
  return s;
}

// Drawn in a frame where +z points out of the wall and the origin is the pane's centre.
function windowUnit(b, zone, w, h, cell, { shutters = 0, trim = TRIM, snow = true } = {}) {
  windowPane(b, zone, w, h, cell);
  const t = 0.09;
  b.box('plank', trim, w + t * 2, t, 0.1, 0, h / 2 + t / 2, 0.04);
  b.box('plank', trim, w + t * 2.6, t, 0.2, 0, -h / 2 - t / 2, 0.08);
  for (const s of [-1, 1]) b.box('plank', trim, t, h, 0.1, s * (w / 2 + t / 2), 0, 0.04);
  b.box('plank', trim, 0.045, h, 0.05, 0, 0, 0.04);
  b.box('plank', trim, w, 0.045, 0.05, 0, h * 0.12, 0.04);
  if (snow) {
    b.add('snow', lump, 0xffffff, { y: -h / 2 + 0.02, z: 0.11, sx: w / 2 + 0.08, sy: 0.075, sz: 0.1 });
    b.add('snow', lump, 0xffffff, { y: h / 2 + 0.11, z: 0.06, sx: w / 2 + 0.06, sy: 0.05, sz: 0.07 });
  }
  if (shutters) for (const s of [-1, 1]) {
    b.box('plank', shutters, w * 0.46, h + 0.06, 0.05, s * (w / 2 + t + w * 0.25), 0, 0.03);
    b.box('plank', shutters, w * 0.4, 0.07, 0.04, s * (w / 2 + t + w * 0.25), h * 0.3, 0.07);
    b.box('plank', shutters, w * 0.4, 0.07, 0.04, s * (w / 2 + t + w * 0.25), -h * 0.3, 0.07);
  }
}

function wreath(b, y, z, r = 0.24) {
  const random = rng(Math.round(y * 100));
  for (let i = 0; i < 44; i++) {
    const a = i / 44 * 6.283;
    b.add('leaf', cone, i % 3 ? 0x2f5a37 : 0x3f7445, { x: Math.cos(a) * r, y: y + Math.sin(a) * r, z: z + 0.02 + random() * 0.03, rz: a + (random() - 0.5) * 1.6, rx: (random() - 0.5) * 0.8, sx: 1, sz: 1, sy: 0.17 });
    if (i % 7 === 0) b.add('paint', lump, 0xc02a20, { x: Math.cos(a) * r, y: y + Math.sin(a) * r, z: z + 0.06, s: 0.026 });
  }
  for (const s of [-1, 1]) b.add('paint', lump, 0xb3261e, { x: s * 0.07, y: y - r, z: z + 0.06, sx: 0.075, sy: 0.045, sz: 0.03, rz: s * 0.5 });
}

function door(b, zone, z, color, { w = 1.02, h = 2.02, y0 = 0.3, porch = true } = {}) {
  const y = y0 + h / 2;
  b.box('plank', color, w, h, 0.08, 0, y, z + 0.04, { tile: 1.1 });
  for (const s of [-1, 1]) b.box('plank', TRIM, 0.12, h + 0.1, 0.14, s * (w / 2 + 0.06), y, z + 0.05);
  b.box('plank', TRIM, w + 0.36, 0.14, 0.16, 0, y0 + h + 0.07, z + 0.05);
  b.box('plank', DARK, w - 0.1, 0.07, 0.03, 0, y0 + 0.34, z + 0.1);
  b.box('plank', DARK, w - 0.1, 0.07, 0.03, 0, y0 + h - 0.36, z + 0.1);
  b.add('iron', lump, 0x2a2622, { x: w * 0.36, y: y0 + 1, z: z + 0.12, s: 0.035 });
  wreath(b, y0 + h * 0.72, z + 0.09);
  b.box('stone', STONE, w + 0.7, y0 * 0.55, 0.85, 0, y0 * 0.27, z + 0.42);
  b.box('stone', STONE, w + 0.4, y0 * 0.5, 0.5, 0, y0 * 0.72, z + 0.25);
  b.add('snow', lump, 0xffffff, { x: -w * 0.62, y: y0 * 0.55, z: z + 0.45, sx: 0.28, sy: 0.12, sz: 0.4 });
  if (porch) {
    for (const s of [-1, 1]) {
      b.box('plank', DARK, 0.08, 0.08, 0.95, s * (w / 2 + 0.16), y0 + h + 0.2, z + 0.42);
      b.box('plank', DARK, 0.07, 0.8, 0.07, s * (w / 2 + 0.16), y0 + h - 0.1, z + 0.34, { rx: -0.72 });
    }
    b.box('plank', ROOF, w + 0.7, 0.07, 1.12, 0, y0 + h + 0.32, z + 0.46, { rx: 0.2 });
    b.add('snow', lump, 0xffffff, { y: y0 + h + 0.38, z: z + 0.48, sx: w / 2 + 0.4, sy: 0.2, sz: 0.62, rx: 0.2 });
  }
  // lamp beside the door
  const lx = w / 2 + 0.42;
  b.box('iron', 0x23201d, 0.04, 0.04, 0.2, lx, y0 + 1.86, z + 0.1);
  b.box('iron', 0x23201d, 0.17, 0.03, 0.17, lx, y0 + 1.83, z + 0.2);
  b.box(`bulb${zone}`, 0xffffff, 0.11, 0.17, 0.11, lx, y0 + 1.72, z + 0.2);
  b.box('iron', 0x23201d, 0.15, 0.03, 0.15, lx, y0 + 1.62, z + 0.2);
}

function chimney(b, x, z, y0, y1, smoke) {
  b.box('stone', 0x8a6f62, 0.72, y1 - y0, 0.72, x, (y0 + y1) / 2, z, { tile: 1.2 });
  b.box('stone', 0x75625a, 0.86, 0.14, 0.86, x, y1, z, { tile: 1.2 });
  for (const s of [-1, 1]) b.add('snow', lump, 0xffffff, { x: x + s * 0.27, y: y1 + 0.06, z, sx: 0.16, sy: 0.1, sz: 0.42 });
  const v = new THREE.Vector3(x, y1 + 0.25, z).applyMatrix4(b.matrix);
  smoke.push(v);
}

function icicles(b, span, len, y, over, random) {
  for (const s of [-1, 1]) for (let z = -len / 2 - over; z < len / 2 + over; z += 0.09 + random() * 0.24) {
    const l = 0.08 + random() ** 2.6 * 0.62;
    b.add('ice', cone, 0xffffff, { x: s * (span / 2 + over + 0.01), y: y - l / 2, z, rx: Math.PI, sy: l, sx: 0.6 + l, sz: 0.6 + l });
  }
}

function drifts(b, w, d, random, skipFront) {
  for (const [side, len, off] of [[0, w, d / 2], [2, w, d / 2], [1, d, w / 2], [3, d, w / 2]]) {
    const n = Math.ceil(len / 1.5);
    for (let i = 0; i < n; i++) {
      const u = (i + 0.5) / n * len - len / 2;
      if (skipFront && side === 0 && Math.abs(u) < 1.5) continue;
      const a = side * Math.PI / 2, x = u * Math.cos(a) + off * Math.sin(a), z = -u * Math.sin(a) + off * Math.cos(a);
      b.add('snow', lump, 0xffffff, { x, z, y: -0.05, ry: a, sx: 1 + random() * 0.5, sy: 0.26 + random() * 0.3, sz: 0.5 + random() * 0.35 });
    }
  }
}

function woodpile(b, x, z, ry, random) {
  const log = new THREE.CylinderGeometry(1, 1, 1, 9);
  b.at(x, 0, z, ry, () => {
    for (let row = 0; row < 6; row++) for (let i = 0; i < 11 - (row % 2); i++) {
      const r = 0.085 + random() * 0.03;
      b.add('paint', log, [0x8a6a4a, 0xa17f59, 0x6f523a][Math.floor(random() * 3)], { x: -0.95 + i * 0.19 + (row % 2) * 0.095, y: 0.12 + row * 0.165, z: (random() - 0.5) * 0.06, rx: Math.PI / 2, sx: r, sz: r, sy: 0.6 });
    }
    b.add('snow', lump, 0xffffff, { y: 1.1, sx: 1.12, sy: 0.13, sz: 0.36 });
  });
}

function house(b, h, smoke, i) {
  const random = rng(100 + i * 17);
  const cabin = h.kind === 'cabin' || h.kind === 'hut';
  const y0 = 0.42, wallH = h.kind === 'barn' ? 3.7 : h.floors === 2 ? 4.75 : h.kind === 'hut' ? 2.25 : 2.7;
  const span = h.gable ? h.w : h.d, len = h.gable ? h.d : h.w;
  const rise = span * (h.kind === 'barn' ? 0.42 : 0.52), over = 0.45, top = y0 + wallH;
  const wallMat = cabin ? 'log' : 'plank';

  b.box('stone', STONE, h.w + 0.16, y0 + 1.4, h.d + 0.16, 0, y0 / 2 - 0.7, 0, { tile: 1.8 });
  // Everything with a ridge is modelled along z, then turned when the eaves face front.
  b.at(0, 0, 0, h.gable ? 0 : Math.PI / 2, () => {
    gableWalls(b, wallMat, h.color, span, len, y0, wallH, rise, cabin ? 1.7 : 1.5);
    const slope = Math.hypot(span / 2, rise), ang = Math.atan2(rise, span / 2), k = (slope + over * 1.12) / 2;
    for (const s of [-1, 1]) {
      const cx = s * (Math.cos(ang) * k), cy = top + rise - Math.sin(ang) * k;
      b.box('plank', ROOF, k * 2, 0.11, len + over * 2, cx, cy + 0.02, 0, { rz: -s * ang, turn: true });
      for (const e of [-1, 1]) b.box('plank', cabin ? DARK : TRIM, k * 2, 0.2, 0.06, cx, cy - 0.03, e * (len / 2 + over), { rz: -s * ang, turn: true });
      if (h.floors > 1 && h.kind !== 'barn') b.box('plank', TRIM, 0.05, 0.14, len + 0.06, s * (span / 2 + 0.03), y0 + 2.45, 0);
    }
    b.at(0, top, 0, 0, () => b.add('snow', snowRoof(span, len, rise, over * 0.82, h.kind === 'hut' ? 0.3 : 0.42, i * 9.1), 0xffffff));
    icicles(b, span, len, top - (over * rise) / (span / 2) + 0.05, over * 0.95, random);
    if (h.floors > 1 && h.kind !== 'barn') for (const e of [-1, 1]) b.box('plank', TRIM, span + 0.06, 0.14, 0.05, 0, y0 + 2.45, e * (len / 2 + 0.03));
    if (h.kind !== 'hut' && h.kind !== 'barn') chimney(b, span * 0.2 * (random() < 0.5 ? -1 : 1), len * 0.24, top + rise * 0.2, top + rise + 0.75, smoke);
  });
  if (!cabin) for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box('plank', TRIM, 0.17, wallH, 0.17, sx * h.w / 2, y0 + wallH / 2, sz * h.d / 2);
  else for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box('plank', DARK, 0.26, wallH, 0.26, sx * h.w / 2, y0 + wallH / 2, sz * h.d / 2);

  const cell = () => Math.floor(random() * 4);
  const wall = (side, u, y, fn) => {
    const a = side * Math.PI / 2, off = (side % 2 ? h.w : h.d) / 2;
    b.at(u * Math.cos(a) + off * Math.sin(a), y, -u * Math.sin(a) + off * Math.cos(a), a, fn);
  };
  if (h.kind === 'barn') {
    b.box('plank', 0x6f241d, 3.2, 3, 0.1, 0, y0 + 1.5, h.d / 2 + 0.05, { tile: 1.2 });
    for (const s of [-1, 1]) {
      b.box('plank', TRIM, 0.16, 3, 0.08, s * 1.6, y0 + 1.5, h.d / 2 + 0.12);
      b.box('plank', TRIM, 0.14, 3.3, 0.06, s * 0.8, y0 + 1.5, h.d / 2 + 0.12, { rz: s * 0.48 });
    }
    b.box('plank', TRIM, 3.4, 0.16, 0.08, 0, y0 + 3, h.d / 2 + 0.12); b.box('plank', TRIM, 0.12, 3, 0.08, 0, y0 + 1.5, h.d / 2 + 0.13);
    wall(0, 0, y0 + 4.5, () => windowUnit(b, h.zone, 1.1, 1.1, 2, {}));
    for (const s of [1, 3]) for (const u of [-2.4, 0, 2.4]) wall(s, u, y0 + 2, () => windowUnit(b, h.zone, 0.8, 0.8, cell(), {}));
    b.at(3.9, 0, h.d / 2 + 0.7, 0.3, () => { // hay
      for (const [x, y, r] of [[0, 0.35, 0], [0.95, 0.35, 0.2], [0.45, 1, 0.1]]) b.box('leaf', 0xb99a4e, 0.9, 0.62, 0.6, x, y, 0, { ry: r });
      b.add('snow', lump, 0xffffff, { x: 0.45, y: 1.32, sx: 0.5, sy: 0.12, sz: 0.34 });
    });
  } else {
    const shut = cabin || random() < 0.35 ? 0 : [0x2f4a3c, 0x7c2b22, 0x2f465e, 0x6a4a2c][Math.floor(random() * 4)];
    const doorColor = [0x2e5145, 0x7a2a22, 0x32506e, 0x8a5a2b][Math.floor(random() * 4)];
    const opt = { shutters: shut, trim: cabin ? 0x8a6a4c : TRIM };
    b.at(0, 0, 0, 0, () => door(b, h.zone, h.d / 2, doorColor, { porch: h.kind !== 'hut' }));
    const spots = h.w > 6.2 ? [-h.w * 0.32, h.w * 0.32] : [-h.w * 0.31];
    for (const u of spots) wall(0, u, y0 + 1.42, () => windowUnit(b, h.zone, 0.92, 1.14, cell(), opt));
    if (h.kind !== 'hut') {
      for (const side of [1, 3]) for (const u of [-h.d * 0.24, h.d * 0.24]) wall(side, u, y0 + 1.42, () => windowUnit(b, h.zone, 0.86, 1.1, cell(), opt));
      for (const u of [-h.w * 0.28, h.w * 0.28]) wall(2, u, y0 + 1.42, () => windowUnit(b, h.zone, 0.86, 1.1, cell(), opt));
      if (h.floors > 1) for (const [side, us] of [[0, [-h.w * 0.27, 0, h.w * 0.27]], [1, [-h.d * 0.22, h.d * 0.22]], [2, [-h.w * 0.24, h.w * 0.24]], [3, [-h.d * 0.22, h.d * 0.22]]]) {
        for (const u of us) wall(side, u, y0 + 3.55, () => windowUnit(b, h.zone, 0.8, 1.0, cell(), { ...opt, shutters: 0 }));
      }
      // attic window in each gable
      for (const side of h.gable ? [0, 2] : [1, 3]) wall(side, 0, top + rise * 0.38, () => windowUnit(b, h.zone, 0.62, 0.72, cell(), { trim: opt.trim }));
      woodpile(b, h.w / 2 + 0.42, h.d * -0.02, Math.PI / 2, random);
    }
  }
  drifts(b, h.w, h.d, random, true);
}

function church(b, h) {
  const z = h.zone, W = 8, L = 10.4, y0 = 0.5, wallH = 5, rise = 5.2, back = -1.8;
  const random = rng(5), wall = 0xd8d2c2;
  b.box('stone', STONE, W + 0.3, y0 + 1.4, L + 0.3, 0, y0 / 2 - 0.7, back, { tile: 1.8 });
  b.at(0, 0, back, 0, () => {
    gableWalls(b, 'plank', wall, W, L, y0, wallH, rise, 1.5);
    const slope = Math.hypot(W / 2, rise), ang = Math.atan2(rise, W / 2), k = (slope + 0.5) / 2;
    for (const s of [-1, 1]) b.box('plank', 0x39343a, k * 2, 0.13, L + 0.8, s * Math.cos(ang) * k, y0 + wallH + rise - Math.sin(ang) * k + 0.02, 0, { rz: -s * ang, turn: true });
    b.at(0, y0 + wallH, 0, 0, () => b.add('snow', snowRoof(W, L, rise, 0.36, 0.4, 51), 0xffffff));
    icicles(b, W, L, y0 + wallH - 0.4, 0.4, random);
    for (const s of [-1, 1]) for (const wz of [-3.4, 0, 3.0]) b.at(s * W / 2, y0 + 2.8, wz, s * Math.PI / 2, () => {
      windowPane(b, z, 1.05, 2.9, 4, true);
      const frame = new THREE.TorusGeometry(0.57, 0.065, 6, 14, Math.PI);
      b.add('paint', frame, 0xf2ecdc, { y: 1.45 - 0.525, z: 0.05 });
      for (const e of [-1, 1]) b.box('plank', TRIM, 0.12, 2.4, 0.12, e * 0.57, -0.26, 0.05);
      b.box('plank', TRIM, 1.4, 0.13, 0.26, 0, -1.5, 0.09);
      b.add('snow', lump, 0xffffff, { y: -1.41, z: 0.13, sx: 0.66, sy: 0.08, sz: 0.12 });
      b.box('stone', 0x9b9aa0, 0.55, 3.6, 0.7, 1.55, -1.3, 0.3); // buttress
      b.add('snow', lump, 0xffffff, { x: 1.55, y: 0.52, z: 0.32, sx: 0.32, sy: 0.12, sz: 0.4 });
    });
  });
  // tower
  const T = 4, tz = 4.6, H = 11.5;
  b.box('stone', STONE, T + 0.4, y0 + 1.6, T + 0.4, 0, y0 / 2 - 0.6, tz, { tile: 1.8 });
  b.box('plank', wall, T, H, T, 0, y0 + H / 2, tz, { tile: 1.5 });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box('plank', TRIM, 0.24, H, 0.24, sx * T / 2, y0 + H / 2, tz + sz * T / 2);
  for (const y of [5.2, 8.1, 11.4]) {
    b.box('plank', TRIM, T + 0.34, 0.2, T + 0.34, 0, y0 + y, tz);
    for (const s of [-1, 1]) { b.add('snow', lump, 0xffffff, { y: y0 + y + 0.1, z: tz + s * (T / 2 + 0.1), sx: T / 2 + 0.1, sy: 0.07, sz: 0.13 }); b.add('snow', lump, 0xffffff, { x: s * (T / 2 + 0.1), y: y0 + y + 0.1, z: tz, sz: T / 2 + 0.1, sy: 0.07, sx: 0.13 }); }
  }
  for (let s = 0; s < 4; s++) b.at(Math.sin(s * Math.PI / 2) * T / 2, y0 + 9.75, tz + Math.cos(s * Math.PI / 2) * T / 2, s * Math.PI / 2, () => {
    windowPane(b, z, 1.3, 2.2, 0, true); // belfry glows from inside
    for (let k = 0; k < 6; k++) b.box('plank', 0x5a5048, 1.3, 0.05, 0.16, 0, -0.95 + k * 0.33, 0.09, { rx: 0.7 });
    b.add('paint', new THREE.TorusGeometry(0.7, 0.07, 6, 14, Math.PI), 0xf2ecdc, { y: 0.45, z: 0.05 });
    for (const e of [-1, 1]) b.box('plank', TRIM, 0.12, 1.6, 0.12, e * 0.7, -0.35, 0.05);
  });
  // clock, stopped just before midnight
  b.at(0, y0 + 6.75, tz + T / 2, 0, () => {
    b.add(`face${z}`, new THREE.CylinderGeometry(0.86, 0.86, 0.06, 32), 0xffffff, { rx: Math.PI / 2, z: 0.04 });
    b.add('paint', new THREE.TorusGeometry(0.88, 0.075, 8, 32), 0x3a2c22, { z: 0.07 });
    for (let k = 0; k < 12; k++) b.box('iron', 0x1d1815, 0.05, k % 3 ? 0.12 : 0.2, 0.02, Math.sin(k * Math.PI / 6) * 0.7, Math.cos(k * Math.PI / 6) * 0.7, 0.085, { rz: -k * Math.PI / 6 });
    b.box('iron', 0x1d1815, 0.07, 0.48, 0.02, -0.03, 0.22, 0.1, { rz: 0.12 }); b.box('iron', 0x1d1815, 0.05, 0.68, 0.02, -0.17, 0.28, 0.11, { rz: 0.55 });
  });
  const spire = new THREE.ConeGeometry(T * 0.8, 8.2, 4, 10); spire.rotateY(Math.PI / 4);
  b.add('paint', spire, 0x363c44, { y: y0 + H + 4.1, z: tz });
  const cap = new THREE.ConeGeometry(T * 0.8, 8.2, 24, 18), cp = cap.attributes.position;
  { // snow clinging to the windward side of the spire
    const p = [], src = spire.toNonIndexed().attributes.position;
    for (let i = 0; i < src.count; i += 3) {
      const c = [0, 1, 2].map((k) => new THREE.Vector3().fromBufferAttribute(src, i + k)), m = c[0].clone().add(c[1]).add(c[2]).divideScalar(3);
      if (m.y < -4.05) continue;
      if (fbm(m.x * 0.9 + 3, m.y * 0.7 + m.z, 3) > 0.47) for (const v of c) { const o = v.clone().setY(0).normalize().multiplyScalar(0.05); p.push(v.x + o.x, v.y + 0.03, v.z + o.z); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.computeVertexNormals();
    b.add('snow', g, 0xffffff, { y: y0 + H + 4.1, z: tz });
  }
  cap.dispose(); void cp;
  b.add('iron', new THREE.CylinderGeometry(0.03, 0.04, 1.5, 6), 0xc9a24a, { y: y0 + H + 8.8, z: tz });
  b.add('gold', new THREE.OctahedronGeometry(0.26), 0xffffff, { y: y0 + H + 9.6, z: tz });
  b.at(0, 0, 0, 0, () => door(b, z, tz + T / 2, 0x6d2a20, { w: 1.7, h: 2.7, y0: 0.42 }));
  drifts(b, W, h.d, random, true);
}

export function buildBuildings(b, list) {
  const smoke = [];
  list.forEach((h, i) => b.at(h.x, h.y, h.z, h.rot, () => {
    const before = smoke.length;
    if (h.kind === 'church') church(b, h); else house(b, h, smoke, i);
    for (let k = before; k < smoke.length; k++) smoke[k].zone = h.zone;
  }));
  return smoke;
}
void smooth;

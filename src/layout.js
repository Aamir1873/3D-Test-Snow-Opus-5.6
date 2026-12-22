// The village plan: one source of truth for paths, buildings, lanterns and
// ground height. Metres, +x is east, -z is north.
import { clamp, fbm, lerp, noise2, segDist, smooth } from './util.js';

export const START = { x: 0.5, z: 57, yaw: 0 };
export const BRAZIER = { x: -1.6, z: 53.6 };
export const TREE = { x: 0, z: 0 };
export const WORLD_R = 74; // the player cannot walk past this

const ring = Array.from({ length: 25 }, (_, i) => {
  const a = (i / 24) * Math.PI * 2;
  return [Math.cos(a) * 9.5, Math.sin(a) * 9.5];
});

export const PATHS = [
  [[0, 66], [0.5, 52], [-1.5, 40], [0.5, 27], [0, 9.5]], // south road
  ring, // the square
  [[-9.5, -1], [-20, -3], [-32, 1], [-44, -3]], // west street
  [[-1.5, 38], [-14, 36], [-26, 30], [-34, 27]], // barn lane
  [[-34, 27], [-36, 14], [-32, 1]],
  [[-25, -1.4], [-29, -14], [-38, -24], [-45, -36], [-47, -45]], // up the hill
  [[-38, -24], [-24, -30], [-10, -31], [2, -30]],
  [[0, -9.5], [3, -20], [2, -30], [0, -43]], // church lane
  [[2, -30], [16, -27], [28, -33], [38, -40]], // forest track
  [[38, -40], [44, -26], [42, -12], [42, -1]],
  [[9.5, 2], [20, 5], [32, 2], [42, 0.5], [44, 3]], // east lane to the pond
];

export const LANTERNS = [
  { name: 'South Gate', x: 1.0, z: 42 },
  { name: 'Barn Lane', x: -31.4, z: 26.2 },
  { name: 'West Street', x: -23.4, z: -4.3 },
  { name: 'The Lookout', x: -48.4, z: -47.2 },
  { name: 'The Church', x: 3.2, z: -36.5 },
  { name: 'Forest Cabin', x: 36.2, z: -41.2 },
  { name: 'Frozen Pond', x: 49.6, z: 4.0 },
];

export const POND = { x: 56, z: 3, r: 12, level: -0.55 };
export const DOCK = { x0: 42.8, x1: 50.4, z0: 2.1, z1: 4.4, y: 0.1 };

// w runs along the front, d is front to back. The front turns to the nearest path.
const H = (x, z, w, d, floors, color, opt = {}) => ({ x, z, w, d, floors, color, kind: 'house', ...opt });
const RED = 0x8c2f26, OCHRE = 0xb98235, BLUE = 0x3f5f78, GREEN = 0x47614c, CREAM = 0xb8a988, BROWN = 0x5d4230;
export const BUILDINGS = [
  H(-8.5, 47.5, 7, 6, 1, RED),
  H(9, 36.5, 7.2, 6.2, 2, OCHRE, { gable: true }),
  H(-9.5, 26, 6.6, 6, 2, BLUE, { gable: true }),
  H(9.4, 22.5, 7.4, 6, 1, CREAM),
  H(-43, 32, 11, 8, 2, RED, { kind: 'barn', gable: true }),
  H(-26, 39, 7.4, 6, 1, OCHRE),
  H(-16.5, -11, 7, 6.2, 2, RED, { gable: true }),
  H(-17, 5.8, 7, 5.8, 1, GREEN),
  H(-28, 9.6, 6.4, 5.8, 2, CREAM, { gable: true }),
  H(-34.6, -8.2, 6.4, 6, 1, BLUE),
  H(-50, -1, 7, 6, 2, OCHRE),
  H(-55, -42, 4.2, 3.6, 1, BROWN, { kind: 'hut' }),
  H(-9.5, -21, 7, 6, 1, GREEN),
  H(12, -18.6, 6.8, 6.2, 2, RED, { gable: true }),
  H(-15, -39, 7.2, 6, 2, CREAM),
  H(0, -53.5, 8, 14, 2, 0xcfc9ba, { kind: 'church', gable: true }),
  H(45, -46.5, 7, 6, 1, BROWN, { kind: 'cabin' }),
  H(23, -42, 6.6, 6, 1, OCHRE),
  H(19.5, -4.6, 7, 6, 2, BLUE, { gable: true }),
  H(21.5, 14, 7.2, 6, 1, RED),
  H(33, -7, 6.8, 6, 2, CREAM, { gable: true }),
  H(34.5, 12.2, 7, 6, 1, GREEN),
  H(51.5, -13.5, 6, 5, 1, BROWN, { kind: 'hut' }),
];

export const PROPS = {
  stalls: [{ x: 10.4, z: -9.6 }, { x: -10, z: 10 }, { x: 10, z: 10.2 }],
  well: { x: -9.6, z: -9.4 },
  snowmen: [{ x: -4.6, z: 32.5 }, { x: 14.5, z: 5.8 }],
  benches: [{ x: -5.6, z: -11.8 }, { x: 5.4, z: 12 }, { x: -50.4, z: -50 }, { x: 40, z: 6.4 }],
};

export function pathDist(x, z) {
  let best = 1e9;
  for (const p of PATHS) {
    for (let i = 1; i < p.length; i++) {
      best = Math.min(best, segDist(x, z, p[i - 1][0], p[i - 1][1], p[i][0], p[i][1]));
    }
  }
  return best;
}

export function nearestOnPath(x, z) {
  let best = 1e9, out = [0, 0];
  for (const p of PATHS) {
    for (let i = 1; i < p.length; i++) {
      const [ax, az] = p[i - 1], [bx, bz] = p[i];
      const dx = bx - ax, dz = bz - az;
      const t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1));
      const d = Math.hypot(x - ax - dx * t, z - az - dz * t);
      if (d < best) { best = d; out = [ax + dx * t, az + dz * t]; }
    }
  }
  return out;
}

export function pathMask(x, z) {
  const wobble = (noise2(x * 0.55, z * 0.55) - 0.5) * 0.9;
  return 1 - smooth(1.15, 2.15, pathDist(x, z) + wobble);
}

function rawHeight(x, z) {
  const r = Math.hypot(x, z);
  let h = (fbm(x * 0.045 + 5, z * 0.045 + 3, 3) - 0.5) * 2.4 * smooth(10, 34, r);
  const hx = x + 48, hz = z + 48;
  h += 10 * Math.exp(-(hx * hx + hz * hz) / (2 * 14.5 * 14.5)); // the lookout hill
  h += smooth(70, 150, r) * (16 + 26 * fbm(x * 0.018, z * 0.018, 3)); // valley sides
  return h;
}

// Which way the front faces, and which lantern wakes the building.
for (const b of BUILDINGS) {
  const [px, pz] = nearestOnPath(b.x, b.z);
  b.rot = b.kind === 'church' ? 0 : Math.atan2(px - b.x, pz - b.z);
  if (b.kind === 'hut' && b.x > 0) b.rot = Math.atan2(POND.x - b.x, POND.z - b.z);
  b.y = rawHeight(b.x, b.z);
  b.zone = LANTERNS.reduce((m, l, i) =>
    Math.hypot(l.x - b.x, l.z - b.z) < Math.hypot(LANTERNS[m].x - b.x, LANTERNS[m].z - b.z) ? i : m, 0);
}

export function heightAt(x, z) {
  let h = rawHeight(x, z);
  for (const b of BUILDINGS) {
    const reach = Math.hypot(b.w, b.d) / 2;
    const d = Math.hypot(x - b.x, z - b.z);
    if (d < reach + 5) h = lerp(b.y, h, smooth(reach, reach + 5, d));
  }
  const pd = Math.hypot(x - POND.x, z - POND.z);
  const edge = POND.r + (noise2(Math.atan2(z - POND.z, x - POND.x) * 2 + 9, 1) - 0.5) * 2.2;
  if (pd < edge + 7) h = lerp(POND.level, h, smooth(edge - 0.6, edge + 7, pd));
  const m = pathMask(x, z);
  h -= 0.16 * m;
  h += 0.09 * Math.max(0, 1 - Math.abs(m - 0.15) * 6); // ploughed bank along the edge
  return h;
}

// What the player stands on: the ground, or the dock's deck.
export function floorAt(x, z) {
  const h = heightAt(x, z);
  if (x > DOCK.x0 && x < DOCK.x1 && z > DOCK.z0 && z < DOCK.z1) return Math.max(h, DOCK.y + 0.06);
  return h;
}

export const onIce = (x, z) =>
  Math.hypot(x - POND.x, z - POND.z) < POND.r - 0.8 && floorAt(x, z) < DOCK.y;

// A walkable tour, used by the self-playing bot.
export const ROUTE = [
  [0.5, 52], [-0.6, 43], ['light', 0], [-1.5, 38], [-14, 36], [-26, 30], [-30.8, 28], ['light', 1],
  [-34, 27], [-36, 14], [-32, 1], [-24, -2], ['light', 2], [-26, -5], [-29, -14], [-38, -24], [-45, -36],
  [-47, -45], ['light', 3], [-45, -36], [-38, -24], [-24, -30], [-10, -31], [2, -30], [1.4, -35], ['light', 4],
  [2, -30], [16, -27], [28, -33], [36.6, -39], ['light', 5], [38, -40], [44, -26], [42, -12], [42, -1],
  [43.5, 3], [48.4, 3.2], ['light', 6], [43.5, 3], [32, 2], [20, 5], [9.5, 2], [5, 1], ['tree'],
];

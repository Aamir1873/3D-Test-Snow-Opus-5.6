// Where trees and fences go. Plain data, shared by rendering, collision and tests.
import { BRAZIER, BUILDINGS, DOCK, LANTERNS, PATHS, POND, PROPS, WORLD_R, nearestOnPath, pathDist } from './layout.js';
import { fbm, rng, smooth } from './util.js';

const near = (x, z, list, d) => list.some((p) => Math.hypot(p.x - x, p.z - z) < d);

export function planTrees() {
  const random = rng(4242), out = [];
  const cell = 2.4, grid = new Map();
  const key = (x, z) => `${Math.floor(x / cell)},${Math.floor(z / cell)}`;
  const crowded = (x, z, gap) => {
    const cx = Math.floor(x / cell), cz = Math.floor(z / cell);
    for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) {
      for (const t of grid.get(`${cx + i},${cz + j}`) ?? []) if (Math.hypot(t.x - x, t.z - z) < gap) return true;
    }
    return false;
  };
  const pads = BUILDINGS.map((b) => ({ x: b.x, z: b.z, r: Math.hypot(b.w, b.d) / 2 + 1.8 }));
  for (let n = 0; n < 9000 && out.length < 1050; n++) {
    const a = random() * Math.PI * 2, r = 15 + Math.sqrt(random()) * 118;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    const wild = Math.max(smooth(52, 72, r), smooth(0, 1, (fbm(x * 0.05 + 40, z * 0.05, 3) - 0.56) * 9) * smooth(20, 34, r) * 0.85);
    // the north-east quarter is the forest
    const forest = smooth(14, 26, x) * smooth(-16, -26, z) * 0.85;
    if (random() > Math.max(wild, forest, 0.02)) continue;
    if (Math.hypot(x - POND.x, z - POND.z) < POND.r + 3.4) continue;
    if (pathDist(x, z) < 3 || (r > 60 && Math.abs(x) < 4.5 && z > 0)) continue;
    if (pads.some((b) => Math.hypot(b.x - x, b.z - z) < b.r)) continue;
    if (near(x, z, LANTERNS, 4) || near(x, z, PROPS.benches, 3) || near(x, z, PROPS.stalls, 5)) continue;
    // keep the view from the lookout bench open toward the square
    const dx = x + 48, dz = z + 48;
    if (Math.hypot(dx, dz) < 24 && dx + dz > 0 && Math.abs(dx - dz) < 22) continue;
    const s = 0.62 + random() * 0.75 + smooth(60, 90, r) * 0.35;
    if (crowded(x, z, 1.7 + s * 0.9)) continue;
    const t = { x, z, s, rot: random() * 6.28, kind: Math.floor(random() * 3), far: r > WORLD_R + 14, r: r < WORLD_R + 1 ? 0.3 + s * 0.22 : 0 };
    out.push(t);
    const k = key(x, z);
    if (!grid.has(k)) grid.set(k, []);
    grid.get(k).push(t);
  }
  return out;
}

// Rail fences beside the lanes: [{x, z, rot, len}]
export function planFences() {
  const out = [];
  for (const [index, sides] of [[0, [-1, 1]], [3, [-1, 1]], [10, [-1, 1]], [2, [1]]]) {
    const p = PATHS[index];
    for (const side of sides) {
      let prev = null;
      for (let i = 1; i < p.length; i++) {
        const [ax, az] = p[i - 1], [bx, bz] = p[i];
        const len = Math.hypot(bx - ax, bz - az), nx = -(bz - az) / len, nz = (bx - ax) / len;
        const steps = Math.floor(len / 2.3);
        for (let k = 0; k <= steps; k++) {
          const t = k / Math.max(1, steps);
          const x = ax + (bx - ax) * t + nx * side * 2.9, z = az + (bz - az) * t + nz * side * 2.9;
          const ok = pathDist(x, z) > 2.5 && Math.hypot(x, z) > 18 && Math.hypot(x, z) < 72
            && !near(x, z, LANTERNS, 2.4) && !near(x, z, [BRAZIER], 2.6) && !near(x, z, PROPS.snowmen, 1.6)
            && !BUILDINGS.some((b) => Math.hypot(b.x - x, b.z - z) < Math.hypot(b.w, b.d) / 2 + 0.6
              || pathToDoor(b, x, z) < 1.5)
            && !(x > DOCK.x0 - 4 && Math.abs(z - 3) < 5);
          if (!ok) { prev = null; continue; }
          if (prev) {
            const d = Math.hypot(x - prev[0], z - prev[1]);
            if (d > 0.8 && d < 3.4) out.push({ x: (x + prev[0]) / 2, z: (z + prev[1]) / 2, rot: Math.atan2(-(z - prev[1]), x - prev[0]), len: d });
          }
          prev = [x, z];
        }
      }
    }
  }
  return out;
}

// Distance from a point to the walk between a front door and the path.
export function pathToDoor(b, x, z) {
  const fx = b.x + Math.sin(b.rot) * b.d / 2, fz = b.z + Math.cos(b.rot) * b.d / 2;
  const [px, pz] = nearestOnPath(fx, fz);
  const dx = px - fx, dz = pz - fz;
  const t = Math.min(1, Math.max(0, ((x - fx) * dx + (z - fz) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(x - fx - dx * t, z - fz - dz * t);
}

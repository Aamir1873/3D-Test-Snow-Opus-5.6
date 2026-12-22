// Solid shapes, derived from the plan so visuals and collision cannot drift.
import { BRAZIER, BUILDINGS, LANTERNS, PROPS, TREE, nearestOnPath } from './layout.js';

export const facing = (p) => {
  const [x, z] = nearestOnPath(p.x, p.z);
  return Math.atan2(x - p.x, z - p.z);
};

export function buildColliders(trees = [], fences = []) {
  const out = [];
  const box = (x, z, hw, hd, rot = 0) => out.push({ x, z, hw, hd, rot, reach: Math.hypot(hw, hd) });
  const disc = (x, z, r) => out.push({ x, z, r });
  for (const b of BUILDINGS) box(b.x, b.z, b.w / 2 + 0.12, b.d / 2 + 0.12, b.rot);
  for (const l of LANTERNS) disc(l.x, l.z, 0.22);
  for (const s of PROPS.stalls) box(s.x, s.z, 1.5, 0.85, facing(s));
  for (const b of PROPS.benches) box(b.x, b.z, 0.85, 0.28, facing(b));
  for (const s of PROPS.snowmen) disc(s.x, s.z, 0.55);
  disc(PROPS.well.x, PROPS.well.z, 1.15);
  disc(BRAZIER.x, BRAZIER.z, 0.45);
  disc(TREE.x, TREE.z, 4.1);
  for (const t of trees) if (t.r) disc(t.x, t.z, t.r);
  for (const f of fences) box(f.x, f.z, f.len / 2, 0.07, f.rot);
  return out;
}

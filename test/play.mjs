// Headless playtest: walks the whole game with the real rules and colliders.
//   node test/play.mjs
import { Game } from '../src/game.js';
import { Bot } from '../src/bot.js';
import { buildColliders } from '../src/colliders.js';
import { BUILDINGS, PATHS, LANTERNS, heightAt } from '../src/layout.js';

import { planFences, planTrees } from '../src/scatter.js';
const trees = planTrees(), fences = planFences();
const colliders = buildColliders(trees, fences);
console.log(`${trees.length} trees, ${fences.length} fence panels, ${colliders.length} colliders`);
let failed = 0;
const check = (name, ok, info = '') => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${name} ${info}`); if (!ok) failed++; };

// Paths must be free of obstacles.
const blocked = [];
for (const p of PATHS) for (let i = 1; i < p.length; i++) for (let t = 0; t <= 1; t += 0.05) {
  const x = p[i - 1][0] + (p[i][0] - p[i - 1][0]) * t, z = p[i - 1][1] + (p[i][1] - p[i - 1][1]) * t;
  if (Math.hypot(x, z) > 74) continue;
  for (const k of colliders) {
    if (k.hw === undefined) { if (Math.hypot(x - k.x, z - k.z) < k.r + 0.7) blocked.push([x.toFixed(1), z.toFixed(1), 'disc', k.x, k.z]); continue; }
    const dx = x - k.x, dz = z - k.z, c = Math.cos(k.rot), s = Math.sin(k.rot);
    if (Math.abs(dx * c - dz * s) < k.hw + 0.9 && Math.abs(dx * s + dz * c) < k.hd + 0.9) blocked.push([x.toFixed(1), z.toFixed(1), 'box', k.x, k.z]);
  }
}
check('paths are clear', blocked.length === 0, JSON.stringify(blocked.slice(0, 4)));

const overlaps = [];
BUILDINGS.forEach((a, i) => BUILDINGS.slice(i + 1).forEach((b) => {
  if (Math.hypot(a.x - b.x, a.z - b.z) < (Math.hypot(a.w, a.d) + Math.hypot(b.w, b.d)) / 2 * 0.86) overlaps.push([a.x, a.z, b.x, b.z]);
}));
check('buildings do not overlap', overlaps.length === 0, JSON.stringify(overlaps));

function play(opts, limit = 900) {
  const log = [];
  const g = new Game(colliders, { onEvent: (n, d) => { if (n !== 'step' && n !== 'kindling') log.push([g?.time?.toFixed(0), n, d?.index ?? d?.count ?? '']); } });
  const bot = new Bot(g, opts);
  let min = 1;
  while (!g.treeLit && g.time < limit) { bot.update(1 / 60); g.update(1 / 60); min = Math.min(min, g.flame); }
  return { g, log, min };
}
const good = play({});
check('a careful player wins', good.g.treeLit, `${good.g.time.toFixed(0)} s, lowest flame ${good.min.toFixed(2)}, flame died ${good.g.outs}x, ${good.g.gust.count} gusts`);
check('all seven lanterns were lit', good.g.litCount === LANTERNS.length);
const bad = play({ careless: true });
check('ignoring gusts costs the flame', bad.g.outs > 0, `died ${bad.g.outs}x, won: ${bad.g.treeLit}`);
check('the lookout is a real climb', heightAt(-47, -45) > 7, heightAt(-47, -45).toFixed(1) + ' m');
if (process.argv.includes('-v')) console.log(good.log.map((l) => l.join(' ')).join('\n'), '\n--', bad.log.map((l) => l.join(' ')).join('\n'));
process.exit(failed ? 1 : 0);

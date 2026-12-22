// Plays the game through the same inputs a person has: turn, walk, shield, hold E.
import { LANTERNS, ROUTE, TREE } from './layout.js';

export class Bot {
  constructor(game, { careless = false } = {}) {
    this.game = game; this.i = 0; this.careless = careless;
  }
  get done() { return this.i >= ROUTE.length; }
  update(dt) {
    const g = this.game, input = g.input;
    input.x = 0; input.z = 0; input.run = false; input.use = false;
    input.shield = !this.careless && g.gust.phase !== 'calm' && g.litCount > 0;
    if (this.done) { input.shield = false; return; }
    const step = ROUTE[this.i];
    let tx, tz, stop;
    if (step[0] === 'light') { const l = LANTERNS[step[1]]; tx = l.x; tz = l.z; stop = 2.1; }
    else if (step[0] === 'tree') { tx = TREE.x; tz = TREE.z; stop = 5.8; }
    else { [tx, tz] = step; stop = 0.8; }
    const dx = tx - g.pos.x, dz = tz - g.pos.z, d = Math.hypot(dx, dz);
    let turn = Math.atan2(-dx, -dz) - g.yaw;
    turn = Math.atan2(Math.sin(turn), Math.cos(turn));
    g.yaw += turn * Math.min(1, dt * 5);
    g.pitch += (-0.03 - g.pitch) * Math.min(1, dt * 3);
    if (d > stop) { if (Math.abs(turn) < 0.9) input.z = -1; return; }
    if (typeof step[0] === 'number') { this.i++; return; }
    const lit = step[0] === 'tree' ? g.treeLit : g.lit[step[1]];
    if (lit) { if (g.flame > 0.98 || step[0] === 'tree') this.i++; } else input.use = true;
  }
}

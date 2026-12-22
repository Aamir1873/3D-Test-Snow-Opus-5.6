// Rules and movement. No rendering, no DOM: the browser and the headless
// playtest (test/play.mjs) both run exactly this code.
import { BRAZIER, LANTERNS, START, TREE, WORLD_R, floorAt, onIce } from './layout.js';
import { clamp, damp, rng, smooth } from './util.js';

export const EYE = 1.62;
const RADIUS = 0.36;
const WALK = 2.9, RUN = 4.7, SHIELDED = 1.75;
const BURN = 1 / 62; // a sheltered walk empties the flame in about a minute
const GUST_BURN = 0.17;
const REACH = 2.7;
const HOLD = 1.0; // seconds of holding E to pass the flame on

export class Game {
  constructor(colliders, { seed = 7, onEvent = () => {} } = {}) {
    this.colliders = colliders;
    this.onEvent = onEvent;
    this.seed = seed;
    this.input = { x: 0, z: 0, run: false, shield: false, use: false };
    this.reset();
  }

  reset() {
    this.random = rng(this.seed);
    this.pos = { x: START.x, y: floorAt(START.x, START.z), z: START.z };
    this.vel = { x: 0, z: 0 };
    this.yaw = START.yaw;
    this.pitch = -0.03;
    this.flame = 1;
    this.lit = LANTERNS.map(() => false);
    this.treeLit = false;
    this.hold = 0;
    this.target = null; // { type, index, label }
    this.time = 0;
    this.outs = 0; // times the flame died
    this.shield = 0; // eased 0..1
    this.speed = 0;
    this.stride = 0; // metres walked, drives footsteps and head bob
    this.stepSide = 1;
    this.gust = { level: 0, phase: 'calm', t: 9, count: 0, dir: 0.6 };
    this.refuelling = false;
    this.canUse = true;
  }

  get litCount() { return this.lit.reduce((n, v) => n + (v ? 1 : 0), 0); }

  update(dt) {
    this.time += dt;
    this.#move(dt);
    this.#wind(dt);
    this.#burn(dt);
    this.#interact(dt);
  }

  #move(dt) {
    const i = this.input;
    this.shield = damp(this.shield, i.shield && this.flame > 0 ? 1 : 0, 9, dt);
    let mx = i.x, mz = i.z;
    const len = Math.hypot(mx, mz);
    if (len > 1) { mx /= len; mz /= len; }
    const max = i.shield ? SHIELDED : i.run ? RUN : WALK;
    const s = Math.sin(this.yaw), c = Math.cos(this.yaw);
    // yaw 0 looks along -z; +yaw turns left
    const tx = (mx * c + mz * s) * max, tz = (-mx * s + mz * c) * max;
    const grip = onIce(this.pos.x, this.pos.z) ? 1.5 : 10;
    this.vel.x = damp(this.vel.x, tx, grip, dt);
    this.vel.z = damp(this.vel.z, tz, grip, dt);
    // Gusts lean on you.
    const push = this.gust.level * 0.35;
    const ox = this.pos.x, oz = this.pos.z;
    let x = ox + (this.vel.x + Math.cos(this.gust.dir) * push) * dt;
    let z = oz + (this.vel.z + Math.sin(this.gust.dir) * push) * dt;
    for (let pass = 0; pass < 2; pass++) {
      for (const k of this.colliders) {
        if (k.hw === undefined) {
          const dx = x - k.x, dz = z - k.z, d = Math.hypot(dx, dz), m = k.r + RADIUS;
          if (d < m) { const f = d > 1e-5 ? m / d : 1; x = k.x + (d > 1e-5 ? dx * f : m); z = k.z + dz * f; }
          continue;
        }
        if (Math.abs(x - k.x) > k.reach + 1 || Math.abs(z - k.z) > k.reach + 1) continue;
        const cs = Math.cos(k.rot), sn = Math.sin(k.rot);
        const dx = x - k.x, dz = z - k.z;
        const lx = dx * cs - dz * sn, lz = dx * sn + dz * cs; // into the box's frame
        const qx = clamp(lx, -k.hw, k.hw), qz = clamp(lz, -k.hd, k.hd);
        let nx = lx - qx, nz = lz - qz;
        const d = Math.hypot(nx, nz);
        if (d >= RADIUS) continue;
        let px, pz;
        if (d > 1e-5) { px = qx + (nx / d) * RADIUS; pz = qz + (nz / d) * RADIUS; }
        else if (k.hw - Math.abs(lx) < k.hd - Math.abs(lz)) { px = Math.sign(lx || 1) * (k.hw + RADIUS); pz = lz; }
        else { px = lx; pz = Math.sign(lz || 1) * (k.hd + RADIUS); }
        x = k.x + px * cs + pz * sn;
        z = k.z - px * sn + pz * cs;
      }
    }
    const r = Math.hypot(x, z);
    if (r > WORLD_R) { x *= WORLD_R / r; z *= WORLD_R / r; }
    const moved = Math.hypot(x - ox, z - oz);
    this.pos.x = x; this.pos.z = z;
    this.pos.y = damp(this.pos.y, floorAt(x, z), 16, dt);
    this.speed = damp(this.speed, dt > 0 ? moved / dt : 0, 12, dt);
    if (len > 0.05) {
      const before = Math.floor(this.stride / 0.78);
      this.stride += moved;
      if (Math.floor(this.stride / 0.78) !== before) {
        this.stepSide *= -1;
        this.onEvent('step', { x, z, side: this.stepSide, run: i.run && !i.shield });
      }
    }
  }

  #wind(dt) {
    const g = this.gust;
    if (this.litCount === 0) { g.level = damp(g.level, 0, 2, dt); return; } // calm until the first lantern
    g.t -= dt;
    if (g.phase === 'calm' && g.t <= 0) {
      g.phase = 'rising'; g.t = 1.7; g.count++;
      g.dir = this.random() * Math.PI * 2;
      this.onEvent('gust', { count: g.count });
    } else if (g.phase === 'rising' && g.t <= 0) { g.phase = 'blowing'; g.t = 3.2 + this.random() * 1.2; }
    else if (g.phase === 'blowing' && g.t <= 0) { g.phase = 'calm'; g.t = 11 + this.random() * 8; }
    const goal = g.phase === 'blowing' ? 1 : g.phase === 'rising' ? 0.3 : 0;
    g.level = damp(g.level, goal, g.phase === 'calm' ? 1.4 : 2.6, dt);
  }

  #burn(dt) {
    const near = this.#nearFire();
    this.refuelling = !!near && this.flame < 0.995;
    if (near) {
      if (this.flame <= 0) this.onEvent('rekindle');
      this.flame = Math.min(1, this.flame + dt * 0.9);
      return;
    }
    if (this.flame <= 0) return;
    let burn = BURN;
    if (this.input.run && !this.input.shield && this.speed > 3) burn *= 1.7;
    burn *= 1 - 0.35 * this.shield;
    burn += GUST_BURN * smooth(0.35, 1, this.gust.level) * (1 - 0.94 * this.shield);
    this.flame = Math.max(0, this.flame - burn * dt);
    if (this.flame === 0) { this.outs++; this.onEvent('out', { count: this.outs }); }
  }

  #nearFire() {
    const { x, z } = this.pos;
    if (Math.hypot(x - BRAZIER.x, z - BRAZIER.z) < 3) return BRAZIER;
    return LANTERNS.find((l, i) => this.lit[i] && Math.hypot(x - l.x, z - l.z) < 3.4);
  }

  #interact(dt) {
    const { x, z } = this.pos;
    let target = null;
    LANTERNS.forEach((l, i) => {
      if (!this.lit[i] && Math.hypot(x - l.x, z - l.z) < REACH) target = { type: 'lantern', index: i, label: l.name };
    });
    if (!target && this.litCount === LANTERNS.length && !this.treeLit && Math.hypot(x - TREE.x, z - TREE.z) < 6.6) {
      target = { type: 'tree', label: 'the great tree' };
    }
    this.target = target;
    if (!this.input.use) this.canUse = true;
    if (target && this.flame > 0 && this.input.use && this.canUse) {
      if (this.hold === 0) this.onEvent('kindling');
      this.hold += dt / HOLD;
      if (this.hold >= 1) {
        this.hold = 0;
        this.canUse = false; // one press, one lantern
        if (target.type === 'tree') { this.treeLit = true; this.onEvent('tree'); }
        else {
          this.lit[target.index] = true;
          if (this.litCount === 1) this.gust.t = 7;
          this.onEvent('lit', { index: target.index, count: this.litCount });
        }
      }
    } else this.hold = Math.max(0, this.hold - dt * 2);
  }
}

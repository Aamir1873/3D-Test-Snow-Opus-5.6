// First-person mittens and hand lantern. The mittens are sculpted as a distance
// field and meshed at load, so they come out soft and seamless.
import * as THREE from 'three';
import { makeFlame, makeGlow } from './fx.js';
import { clamp, damp } from './util.js';

// Naive surface nets: turns a signed distance function into a smooth mesh.
function sdfMesh(sdf, min, max, step) {
  const n = [0, 1, 2].map((k) => Math.ceil((max[k] - min[k]) / step) + 1), at = (x, y, z) => x + n[0] * (y + n[1] * z);
  const v = new Float32Array(n[0] * n[1] * n[2]);
  for (let z = 0; z < n[2]; z++) for (let y = 0; y < n[1]; y++) for (let x = 0; x < n[0]; x++) v[at(x, y, z)] = sdf(min[0] + x * step, min[1] + y * step, min[2] + z * step);
  const id = new Int32Array(v.length).fill(-1), P = [], I = [];
  for (let z = 0; z < n[2] - 1; z++) for (let y = 0; y < n[1] - 1; y++) for (let x = 0; x < n[0] - 1; x++) {
    let c = 0, sx = 0, sy = 0, sz = 0;
    for (const [a, b] of EDGES) {
      const va = v[at(x + (a & 1), y + ((a >> 1) & 1), z + (a >> 2))], vb = v[at(x + (b & 1), y + ((b >> 1) & 1), z + (b >> 2))];
      if ((va < 0) === (vb < 0)) continue;
      const t = va / (va - vb); c++;
      sx += (a & 1) + ((b & 1) - (a & 1)) * t; sy += ((a >> 1) & 1) + (((b >> 1) & 1) - ((a >> 1) & 1)) * t; sz += (a >> 2) + ((b >> 2) - (a >> 2)) * t;
    }
    if (c) { id[at(x, y, z)] = P.length / 3; P.push(min[0] + (x + sx / c) * step, min[1] + (y + sy / c) * step, min[2] + (z + sz / c) * step); }
  }
  const quad = (a, b, c, d, flip) => { if (flip) I.push(a, c, b, a, d, c); else I.push(a, b, c, a, c, d); };
  for (let z = 1; z < n[2] - 1; z++) for (let y = 1; y < n[1] - 1; y++) for (let x = 1; x < n[0] - 1; x++) {
    const s = v[at(x, y, z)] < 0;
    if (s !== v[at(x + 1, y, z)] < 0) quad(id[at(x, y - 1, z - 1)], id[at(x, y, z - 1)], id[at(x, y, z)], id[at(x, y - 1, z)], !s);
    if (s !== v[at(x, y + 1, z)] < 0) quad(id[at(x - 1, y, z - 1)], id[at(x - 1, y, z)], id[at(x, y, z)], id[at(x, y, z - 1)], !s);
    if (s !== v[at(x, y, z + 1)] < 0) quad(id[at(x - 1, y - 1, z)], id[at(x, y - 1, z)], id[at(x, y, z)], id[at(x - 1, y, z)], !s);
  }
  const g = new THREE.BufferGeometry(), N = new Float32Array(P.length), e = step * 0.7;
  for (let i = 0; i < P.length; i += 3) {
    const [x, y, z] = [P[i], P[i + 1], P[i + 2]];
    const a = sdf(x + e, y, z) - sdf(x - e, y, z), b = sdf(x, y + e, z) - sdf(x, y - e, z), c = sdf(x, y, z + e) - sdf(x, y, z - e), l = Math.hypot(a, b, c) || 1;
    N.set([a / l, b / l, c / l], i);
  }
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setIndex(I);
  return g;
}
const EDGES = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
const smin = (a, b, k) => { const h = clamp(0.5 + 0.5 * (b - a) / k); return b + (a - b) * h - k * h * (1 - h); };
const capsule = (x, y, z, a, b, ra, rb) => {
  const px = x - a[0], py = y - a[1], pz = z - a[2], bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2];
  const h = clamp((px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz));
  return Math.hypot(px - bx * h, py - by * h, pz - bz * h) - (ra + (rb - ra) * h);
};
const ellipsoid = (x, y, z, c, r) => { const k = Math.hypot((x - c[0]) / r[0], (y - c[1]) / r[1], (z - c[2]) / r[2]); return (k - 1) * Math.min(...r); };

// Both hands: wrist toward +z/-y, fingers curl over a bar running along x at the origin.
const fist = (x, y, z) => {
  let d = ellipsoid(x, y, z, [0.008, 0.016, 0.02], [0.054, 0.042, 0.05]); // back of the hand
  d = smin(d, capsule(x, y, z, [-0.024, 0.02, -0.02], [0.036, 0.018, -0.018], 0.032, 0.029), 0.016); // knuckles
  d = smin(d, capsule(x, y, z, [-0.02, -0.018, -0.026], [0.032, -0.018, -0.022], 0.025, 0.022), 0.008); // fingers folded under
  d = smin(d, capsule(x, y, z, [0.006, -0.004, 0.05], [0.03, -0.045, 0.12], 0.036, 0.037), 0.03);
  return smin(d, Math.min(capsule(x, y, z, [-0.036, 0.0, 0.034], [-0.058, 0.004, -0.004], 0.022, 0.021), capsule(x, y, z, [-0.058, 0.004, -0.004], [-0.034, -0.002, -0.05], 0.021, 0.018)), 0.007); // thumb across the front
};
// Open palm, fingers up, facing -x.
const palm = (x, y, z) => {
  let d = ellipsoid(x, y, z, [0, 0.03, 0], [0.026, 0.062, 0.05]);
  d = smin(d, ellipsoid(x, y, z, [0.006, 0.088, -0.002], [0.022, 0.05, 0.044]), 0.03);
  d = smin(d, capsule(x, y, z, [0.004, 0.01, -0.035], [0.012, 0.055, -0.068], 0.02, 0.016), 0.02);
  return smin(d, capsule(x, y, z, [0, -0.02, 0.006], [-0.02, -0.1, 0.035], 0.034, 0.037), 0.03);
};

const vertex = `attribute vec3 color; varying vec3 vN, vP, vL, vC; void main(){ vC = color; vL = position; vec4 p = modelViewMatrix * vec4(position, 1.); vP = p.xyz; vN = normalMatrix * normal; gl_Position = projectionMatrix * p; gl_Position.z = -gl_Position.w + (gl_Position.z + gl_Position.w) * .02; }`;

function handMaterial(shared, kind) {
  return new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: { uFlame: shared.vmFlame, uPower: shared.vmPower, uAmbient: shared.vmAmbient, uUp: shared.vmUp, uKey: shared.vmKey, uKeyDir: shared.vmKeyDir },
    vertexShader: vertex,
    fragmentShader: `varying vec3 vN, vP, vL, vC; uniform vec3 uFlame, uAmbient, uUp, uKey, uKeyDir; uniform float uPower;
      void main(){ vec3 n = normalize(vN); if (!gl_FrontFacing) n = -n; vec3 c = vC; float bump = 0.;
        ${kind === 'knit' ? `
        float r = vL.z * 0.9 - vL.y * .7, row = r * 175., a = atan(vL.x, vL.y + .02) * 15.; float col = fract(a / 3.14159) - .5; float v = fract(row + abs(col) * 1.5);
        float st = smoothstep(0., .35, v) * smoothstep(1., .65, v) * smoothstep(.5, .32, abs(col)); bump = st; c *= .5 + .62 * st; n = normalize(n + vec3(col * .55, (v - .5) * .5, 0.));` : ''}
        ${kind === 'metal' ? 'float m = .5 + .5 * sin(vL.y * 900.) * .05; c *= m * 2.;' : ''}
        vec3 L = uFlame - vP; float d = length(L); L /= d; vec3 V = normalize(-vP);
        float wrap = ${kind === 'metal' ? 'max(dot(n, L), 0.)' : 'max((dot(n, L) + .35) / 1.35, 0.)'};
        vec3 warm = vec3(1., .5, .17) * uPower * wrap * .034 / (.006 + d * d);
        vec3 light = warm + uAmbient * (.55 + .45 * dot(n, uUp)) + uKey * max(dot(n, uKeyDir), 0.);
        vec3 o = c * light;
        ${kind === 'metal' ? 'vec3 H = normalize(L + V); o += vec3(1., .62, .28) * uPower * pow(max(dot(n, H), 0.), 40.) * .5; o += uAmbient * pow(1. - max(dot(n, V), 0.), 3.) * .9;' : 'float rim = pow(1. - max(dot(n, V), 0.), 2.5); o += c * rim * (warm * .5 + uAmbient * .8);'}
        gl_FragColor = vec4(o, 1.); }`,
  });
}

const tint = (g, hex, fn) => {
  const c = new THREE.Color(hex), p = g.attributes.position, a = new Float32Array(p.count * 3), k = new THREE.Color();
  for (let i = 0; i < p.count; i++) { k.copy(c); fn?.(k, p.getX(i), p.getY(i), p.getZ(i)); a.set([k.r, k.g, k.b], i * 3); }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g;
};

export class Hands {
  constructor(shared, glowTex) {
    this.shared = shared;
    this.root = new THREE.Group();
    const knit = handMaterial(shared, 'knit'), metal = handMaterial(shared, 'metal'), cloth = handMaterial(shared, 'cloth');
    const RED = 0xa8322a, CREAM = new THREE.Color(0xe8dcc4);
    const band = (d) => (k, x, y, z) => { const s = d(x, y, z); if (s > 0.075 && s < 0.088) k.copy(CREAM); if (s > 0.094 && s < 0.1) k.copy(CREAM); };

    this.right = new THREE.Group();
    this.right.add(new THREE.Mesh(tint(sdfMesh(fist, [-0.1, -0.11, -0.09], [0.1, 0.085, 0.18], 0.0052), RED, band((x, y, z) => Math.hypot(z - 0.02, y + 0.01))), knit));
    this.left = new THREE.Group();
    this.left.add(new THREE.Mesh(tint(sdfMesh(palm, [-0.09, -0.16, -0.11], [0.07, 0.16, 0.09], 0.0062), RED, band((x, y) => -y + 0.02)), knit));
    // fur cuff and coat sleeve
    const sleeve = (len) => {
      const g = new THREE.Group(), cuff = new THREE.TorusGeometry(0.044, 0.021, 14, 72), cp = cuff.attributes.position;
      for (let i = 0; i < cp.count; i++) { const x = cp.getX(i), y = cp.getY(i), z = cp.getZ(i), a = Math.atan2(y, x), r = 1 + 0.05 * Math.sin(a * 9 + z * 190) + 0.035 * Math.sin(a * 17 - z * 260); cp.setXYZ(i, x * r, y * r, z * (1 + 0.12 * Math.sin(a * 13))); }
      cuff.computeVertexNormals(); g.add(new THREE.Mesh(tint(cuff, 0xe6dccb), cloth));
      const s = new THREE.CylinderGeometry(0.052, 0.082, len, 26, 14, true), sp = s.attributes.position;
      for (let i = 0; i < sp.count; i++) { const y = sp.getY(i), a = Math.atan2(sp.getZ(i), sp.getX(i)), f = 1 + 0.045 * Math.sin(y * 70 + a * 2) + 0.03 * Math.sin(y * 33 - a * 3); sp.setX(i, sp.getX(i) * f); sp.setZ(i, sp.getZ(i) * f); }
      s.computeVertexNormals(); const m = new THREE.Mesh(tint(s, 0x2c4057), cloth); m.rotation.x = -Math.PI / 2; m.position.z = len / 2; g.add(m);
      return g;
    };
    const sr = sleeve(0.5); sr.position.set(0.028, -0.042, 0.112); sr.rotation.set(0.38, 0.32, 0); this.right.add(sr);
    const sl = sleeve(0.5); sl.position.set(-0.018, -0.098, 0.034); sl.rotation.set(1.2, -0.2, 0); this.left.add(sl);

    // hand lantern, hanging from a ring at the fist; swings about the origin
    this.lantern = new THREE.Group();
    const iron = 0x4a4038, brass = 0x9a7434, add = (g, c, x, y, z, rx = 0, ry = 0, rz = 0) => { const m = new THREE.Mesh(tint(g, c), metal); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); this.lantern.add(m); return m; };
    add(new THREE.TorusGeometry(0.052, 0.0036, 8, 30, Math.PI), brass, 0, -0.052, 0);
    for (const s of [-1, 1]) add(new THREE.CylinderGeometry(0.0036, 0.0036, 0.04, 8), brass, s * 0.052, -0.07, 0);
    add(new THREE.CylinderGeometry(0.014, 0.05, 0.034, 24), iron, 0, -0.077, 0); add(new THREE.CylinderGeometry(0.058, 0.062, 0.01, 28), brass, 0, -0.099, 0);
    for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3; add(new THREE.CylinderGeometry(0.0026, 0.0026, 0.122, 6), iron, Math.cos(a) * 0.052, -0.164, Math.sin(a) * 0.052); }
    for (const y of [-0.142, -0.19]) add(new THREE.TorusGeometry(0.0525, 0.0022, 6, 32), iron, 0, y, 0, Math.PI / 2);
    add(new THREE.CylinderGeometry(0.06, 0.066, 0.022, 28), brass, 0, -0.234, 0); add(new THREE.CylinderGeometry(0.066, 0.056, 0.012, 28), iron, 0, -0.251, 0);
    add(new THREE.CylinderGeometry(0.012, 0.015, 0.03, 12), 0xe9dfc4, 0, -0.21, 0);
    const glass = new THREE.Mesh(new THREE.CylinderGeometry(0.047, 0.05, 0.12, 24, 1, true), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uPower: shared.vmPower },
      vertexShader: `varying vec3 vN, vP; void main(){ vec4 p = modelViewMatrix * vec4(position, 1.); vP = p.xyz; vN = normalMatrix * normal; gl_Position = projectionMatrix * p; gl_Position.z = -gl_Position.w + (gl_Position.z + gl_Position.w) * .02; }`,
      fragmentShader: `varying vec3 vN, vP; uniform float uPower; void main(){ float f = pow(1. - abs(dot(normalize(vN), normalize(-vP))), 2.2); gl_FragColor = vec4((vec3(1., .5, .16) * uPower * .5 + vec3(.05, .07, .11)) * f + vec3(1., .45, .12) * uPower * .05, 1.); }`,
    }));
    glass.position.y = -0.164; this.lantern.add(glass);
    this.flame = makeFlame(shared, { w: 0.052, h: 0.088, seed: 3, onTop: true }); this.flame.mesh.position.y = -0.193; this.lantern.add(this.flame.mesh);
    this.glow = makeGlow(glowTex, 0xff9a3c, 0.62); this.glow.position.y = -0.17; this.glow.material.depthTest = false; this.lantern.add(this.glow);
    this.flameSpot = new THREE.Object3D(); this.flameSpot.position.y = -0.17; this.lantern.add(this.flameSpot);

    this.root.add(this.right, this.lantern, this.left);
    this.root.traverse((o) => { o.frustumCulled = false; o.castShadow = false; });
    this.swing = { x: 0, z: 0, vx: 0, vz: 0 }; this.bob = 0; this.look = { x: 0, y: 0 }; this.reach = 0; this.lastYaw = 0; this.lastPitch = 0; this.lastSpeed = 0;
  }

  update(dt, game, time, aspect) {
    const speed = game.speed, walk = clamp(speed / 3), phase = game.stride * 4.03; // one bob per step
    const dy = game.yaw - this.lastYaw, dp = game.pitch - this.lastPitch; this.lastYaw = game.yaw; this.lastPitch = game.pitch;
    this.look.x = damp(this.look.x, clamp(dy / Math.max(dt, 1e-3) * 0.012, -0.05, 0.05), 9, dt); this.look.y = damp(this.look.y, clamp(dp / Math.max(dt, 1e-3) * 0.01, -0.04, 0.04), 9, dt);
    const lighting = game.hold > 0 ? 1 : 0; this.reach = damp(this.reach, lighting, 7, dt);
    const out = game.flame <= 0 ? 1 : 0, narrow = clamp((aspect - 1) / 0.7);
    const hx = 0.13 + 0.135 * narrow;
    const x = hx + this.look.x + Math.sin(phase / 2) * 0.012 * walk - this.reach * 0.08, y = -0.112 - this.look.y + Math.abs(Math.sin(phase / 2)) * 0.012 * walk + Math.sin(time * 1.3) * 0.0025 + this.reach * 0.075 - out * 0.03;
    const z = -0.52 - this.reach * 0.1;
    this.right.position.set(x, y, z); this.right.rotation.set(0.12 - this.reach * 0.2, 0.18, -0.06 + this.look.x);
    this.lantern.position.set(x, y - 0.004, z);
    // pendulum: turning, stepping and gusts all push it
    const s = this.swing, acc = (speed - this.lastSpeed) / Math.max(dt, 1e-3); this.lastSpeed = speed;
    const h = Math.min(dt, 1 / 30), kick = game.gust.level * (1 - 0.7 * game.shield);
    const fx = -dy / Math.max(dt, 1e-3) * 1.1 + Math.sin(phase / 2) * 3.4 * walk + kick * Math.sin(time * 7.3) * 9, fz = clamp(acc, -20, 20) * 0.35 + Math.sin(phase) * 2.2 * walk + kick * Math.cos(time * 5.9) * 6;
    s.vx += (-62 * s.x - 3.4 * s.vx + fx) * h; s.vz += (-62 * s.z - 3.4 * s.vz + fz) * h; s.x += s.vx * h; s.z += s.vz * h;
    this.lantern.rotation.set(clamp(s.z, -0.5, 0.5) - game.pitch * 0.55, 0.3, clamp(s.x, -0.5, 0.5));
    // left mitten rises to cup the glass
    const k = game.shield, e = k * k * (3 - 2 * k);
    this.left.position.set(x - 0.105 - (1 - e) * 0.16, y - 0.225 - (1 - e) * 0.36, z + 0.045 + (1 - e) * 0.05); this.left.rotation.set(-0.06, 0.42, -0.1 - (1 - e) * 0.5); this.left.visible = k > 0.01;
    const life = Math.pow(game.flame, 0.6), flick = 0.9 + 0.1 * Math.sin(time * 11) * Math.sin(time * 7.3) - kick * 0.35 * Math.abs(Math.sin(time * 17));
    this.flame.uniforms.uPower.value = game.flame > 0 ? 0.3 + 0.7 * life * flick : 0; this.flame.uniforms.uLean.value = clamp(-s.x * 2.2 + kick * 1.3 * Math.sin(time * 9), -1.6, 1.6);
    this.power = game.flame > 0 ? (0.22 + 0.78 * life) * flick : 0;
    this.glow.material.opacity = 0.5 * this.power; this.shared.vmPower.value = this.power;
  }
}

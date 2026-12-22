// Everything that makes the village lived in: stalls, well, fences, dock,
// snowmen, lantern posts, and the string lights for the finale.
import * as THREE from 'three';
import { BRAZIER, DOCK, LANTERNS, POND, PROPS, heightAt } from '../layout.js';
import { facing } from '../colliders.js';
import { rng } from '../util.js';

const ball = new THREE.SphereGeometry(1, 18, 12), rod = new THREE.CylinderGeometry(1, 1, 1, 8);
const WOOD = 0x6b4a33, DARK = 0x3b2a20;
const nearestZone = (x, z) => LANTERNS.reduce((m, l, i) => Math.hypot(l.x - x, l.z - z) < Math.hypot(LANTERNS[m].x - x, LANTERNS[m].z - z) ? i : m, 0);

function snowman(b, p, i) {
  b.at(p.x, heightAt(p.x, p.z), p.z, facing(p), () => {
    b.add('snow', ball, 0xffffff, { y: 0.4, s: 0.56, sy: 0.5 }); b.add('snow', ball, 0xffffff, { y: 1.02, s: 0.4, sy: 0.37 }); b.add('snow', ball, 0xffffff, { y: 1.5, s: 0.27 });
    b.add('paint', new THREE.ConeGeometry(0.04, 0.3, 8), 0xd9691e, { y: 1.5, z: 0.38, rx: Math.PI / 2 });
    for (const s of [-1, 1]) {
      b.add('paint', ball, 0x15120f, { x: s * 0.09, y: 1.58, z: 0.235, s: 0.032 });
      b.add('plank', rod, DARK, { x: s * 0.6, y: 1.22, rz: -s * 1.05, sx: 0.018, sz: 0.018, sy: 0.62 });
      b.add('plank', rod, DARK, { x: s * 0.82, y: 1.42, rz: -s * 0.3, sx: 0.012, sz: 0.012, sy: 0.2 });
    }
    for (let k = -2; k <= 2; k++) b.add('paint', ball, 0x15120f, { x: k * 0.045, y: 1.385 + k * k * 0.008, z: 0.245, s: 0.016 });
    for (let k = 0; k < 3; k++) b.add('paint', ball, 0x15120f, { y: 0.86 + k * 0.14, z: 0.385 - Math.abs(k - 1) * 0.012, s: 0.03 });
    const c = i ? 0x2f6a57 : 0xa82c22;
    b.add('leaf', new THREE.TorusGeometry(0.235, 0.065, 8, 20), c, { y: 1.29, rx: Math.PI / 2 }); b.box('leaf', c, 0.12, 0.4, 0.05, 0.14, 1.1, 0.36, { rx: -0.12, rz: 0.12 });
    b.add('paint', rod, 0x1c1a1d, { y: 1.72, sx: 0.32, sz: 0.32, sy: 0.03, rz: 0.08 }); b.add('paint', rod, 0x1c1a1d, { y: 1.88, sx: 0.2, sz: 0.2, sy: 0.32, rz: 0.08 }); b.add('paint', rod, c, { y: 1.77, sx: 0.206, sz: 0.206, sy: 0.07, rz: 0.08 });
    b.add('snow', ball, 0xffffff, { x: -0.013, y: 2.05, sx: 0.19, sy: 0.05, sz: 0.19 });
  });
}

function stall(b, p, i) {
  const random = rng(60 + i), z = nearestZone(p.x, p.z);
  b.at(p.x, heightAt(p.x, p.z), p.z, facing(p), () => {
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box('plank', WOOD, 0.1, sz > 0 ? 2.35 : 2.75, 0.1, sx * 1.4, sz > 0 ? 1.17 : 1.37, sz * 0.75);
    b.box('plank', WOOD, 2.9, 0.08, 0.75, 0, 0.98, 0.5); b.box('plank', 0x7a563a, 2.8, 0.9, 0.06, 0, 0.5, 0.8, { turn: false });
    b.box('plank', 0x5d4230, 2.8, 1.7, 0.05, 0, 1.6, -0.76); b.box('plank', WOOD, 2.7, 0.05, 0.3, 0, 1.75, -0.6);
    const cloth = new THREE.PlaneGeometry(3.3, 2.05, 22, 6), cp = cloth.attributes.position, uv = cloth.attributes.uv;
    for (let k = 0; k < cp.count; k++) { const x = cp.getX(k), y = cp.getY(k); cp.setZ(k, -0.07 * Math.cos(x * 4.4) * (0.4 - y * 0.35) - 0.05 * (1 - (x / 1.65) ** 2)); uv.setX(k, x / 0.55); }
    cloth.computeVertexNormals(); cloth.rotateX(-Math.PI / 2 + 0.23); b.add('stripe', cloth, 0xffffff, { y: 2.62, z: 0.08 });
    for (let k = 0; k < 12; k++) b.add('stripe', new THREE.CircleGeometry(0.14, 10, Math.PI, Math.PI), k % 2 ? 0xffffff : 0xd8c8b8, { x: -1.51 + k * 0.275, y: 2.38, z: 1.08 });
    const s = new THREE.SphereGeometry(1, 26, 12), q = s.attributes.position;
    for (let k = 0; k < q.count; k++) if (q.getY(k) < 0) q.setY(k, q.getY(k) * 0.2);
    s.computeVertexNormals(); b.add('snow', s, 0xffffff, { y: 2.68, z: -0.08, sx: 1.66, sy: 0.2, sz: 1, rx: 0.23 });
    const goods = [[0xb5281e, 0xc94a24, 0xd9a62e], [0xb9793a, 0xa86a30, 0xcf9550], [0x2f6a57, 0xc02a20, 0xd8b04a]][i];
    for (let c = 0; c < 4; c++) {
      const x = -1.05 + c * 0.7;
      b.box('plank', 0x9a7550, 0.56, 0.14, 0.46, x, 1.1, 0.5, { rx: 0.16 });
      for (let k = 0; k < 14; k++) b.add('paint', ball, goods[c % 3], { x: x - 0.2 + (k % 5) * 0.1, y: 1.2 + random() * 0.05, z: 0.36 + Math.floor(k / 5) * 0.13, s: i === 1 ? 0.075 : 0.058, sx: i === 1 ? 0.09 : 0.058 });
    }
    for (let k = 0; k < 7; k++) b.add('paint', i === 1 ? ball : rod, goods[k % 3], { x: -1.1 + k * 0.36, y: 1.88, z: -0.6, sx: 0.09, sy: i === 1 ? 0.1 : 0.2, sz: 0.09 });
    for (const x of [-0.8, 0.8]) { b.box('iron', 0x23201d, 0.015, 0.35, 0.015, x, 2.32, 0.4); b.box(`bulb${z}`, 0xffffff, 0.12, 0.17, 0.12, x, 2.08, 0.4); b.box('iron', 0x23201d, 0.16, 0.03, 0.16, x, 2.18, 0.4); }
  });
}

export function buildProps(b, fences) {
  PROPS.stalls.forEach((p, i) => stall(b, p, i));
  PROPS.snowmen.forEach((p, i) => snowman(b, p, i));
  const random = rng(31);

  const w = PROPS.well; // stone well with its own little roof
  b.at(w.x, heightAt(w.x, w.z), w.z, facing(w), () => {
    b.add('stone', new THREE.CylinderGeometry(1, 1.06, 1.1, 24, 1, true), 0x9a999f, { y: 0.45 }); b.add('stone', new THREE.CylinderGeometry(0.78, 0.78, 1.1, 24, 1, true), 0x4a4a52, { y: 0.45, sx: -1 });
    b.add('paint', new THREE.CircleGeometry(0.8, 20), 0x05070c, { y: 0.35, rx: -Math.PI / 2 });
    b.add('snow', new THREE.TorusGeometry(0.9, 0.13, 8, 30), 0xffffff, { y: 1, rx: Math.PI / 2, sz: 0.75 });
    for (const s of [-1, 1]) { b.box('plank', WOOD, 0.13, 2.4, 0.13, s * 0.98, 1.2, 0); b.box('plank', DARK, 1.5, 0.07, 2.5 * 0.4, s * 0.4, 2.55, 0, { rz: -s * 0.75 }); b.add('snow', ball, 0xffffff, { x: s * 0.42, y: 2.63, sx: 0.66, sy: 0.12, sz: 0.56, rz: -s * 0.75 }); }
    b.add('plank', rod, DARK, { y: 1.95, rz: Math.PI / 2, sx: 0.07, sz: 0.07, sy: 2.1 }); b.add('paint', rod, 0xa08a62, { y: 1.55, sx: 0.012, sz: 0.012, sy: 0.75 });
    b.add('plank', new THREE.CylinderGeometry(0.17, 0.13, 0.28, 12), WOOD, { y: 1.12 }); b.add('snow', ball, 0xffffff, { y: 1.25, sx: 0.15, sy: 0.06, sz: 0.15 });
  });

  for (const p of PROPS.benches) b.at(p.x, heightAt(p.x, p.z), p.z, facing(p), () => {
    for (const s of [-1, 1]) { b.box('iron', 0x24211f, 0.06, 0.46, 0.4, s * 0.66, 0.23, 0); b.box('iron', 0x24211f, 0.05, 0.5, 0.05, s * 0.66, 0.68, -0.2, { rx: -0.16 }); }
    for (const z of [-0.12, 0.04, 0.2]) b.box('plank', WOOD, 1.6, 0.05, 0.13, 0, 0.47, z);
    for (const y of [0.68, 0.86]) b.box('plank', WOOD, 1.6, 0.11, 0.04, 0, y, -0.19 - y * 0.05, { rx: -0.16 });
    b.add('snow', ball, 0xffffff, { x: -0.1, y: 0.49, z: 0.04, sx: 0.72, sy: 0.12, sz: 0.2 }); b.add('snow', ball, 0xffffff, { y: 0.93, z: -0.25, sx: 0.78, sy: 0.05, sz: 0.05 });
  });

  for (const f of fences) {
    const y = heightAt(f.x, f.z), c = Math.cos(f.rot), s = Math.sin(f.rot);
    const ya = heightAt(f.x - c * f.len / 2, f.z + s * f.len / 2), yb = heightAt(f.x + c * f.len / 2, f.z - s * f.len / 2), tilt = Math.atan2(yb - ya, f.len);
    b.at(f.x, y, f.z, f.rot, () => {
      for (const e of [-1, 1]) { b.box('plank', WOOD, 0.11, 1.25, 0.11, e * f.len / 2, 0.45 + (e < 0 ? ya : yb) - y, 0, { rz: (random() - 0.5) * 0.08 }); b.add('snow', ball, 0xffffff, { x: e * f.len / 2, y: 1.09 + (e < 0 ? ya : yb) - y, sx: 0.1, sy: 0.075, sz: 0.1 }); }
      for (const h of [0.45, 0.86]) { b.box('plank', 0x7a563a, f.len + 0.1, 0.1, 0.05, 0, h, 0.03, { rz: tilt + (random() - 0.5) * 0.03, turn: true }); b.add('snow', ball, 0xffffff, { y: h + 0.06, z: 0.03, sx: f.len / 2 * 0.94, sy: 0.055, sz: 0.055, rz: tilt }); }
    });
  }

  { // the dock, with a boat frozen in beside it
    const len = DOCK.x1 - DOCK.x0, mid = (DOCK.z0 + DOCK.z1) / 2, wid = DOCK.z1 - DOCK.z0;
    for (let x = DOCK.x0 + 0.14; x < DOCK.x1; x += 0.27) b.box('plank', random() < 0.5 ? 0x7d5d42 : 0x6b4e38, 0.24, 0.06, wid, x, DOCK.y + 0.02 + random() * 0.012, mid, { turn: true });
    for (const z of [DOCK.z0 + 0.1, DOCK.z1 - 0.1]) {
      b.box('plank', DARK, len, 0.14, 0.12, DOCK.x0 + len / 2, DOCK.y - 0.08, z);
      for (let x = DOCK.x0 + 1; x <= DOCK.x1; x += 2.1) { b.add('plank', rod, DARK, { x, y: 0.1, z: z + (z < mid ? -0.12 : 0.12), sx: 0.1, sz: 0.1, sy: 1.7 }); b.add('snow', ball, 0xffffff, { x, y: 0.96, z: z + (z < mid ? -0.12 : 0.12), sx: 0.13, sy: 0.09, sz: 0.13 }); }
      b.add('snow', ball, 0xffffff, { x: DOCK.x0 + len * 0.4, y: DOCK.y + 0.05, z, sx: len * 0.36, sy: 0.08, sz: 0.24 });
    }
    b.at(52.6, POND.level + 0.1, 8.2, 0.5, () => {
      const hull = new THREE.SphereGeometry(1, 24, 12, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2);
      b.add('double', hull, 0x8a3a2a, { y: 0.42, sx: 1.7, sy: 0.62, sz: 0.62, rz: 0.1 }); b.add('paint', new THREE.TorusGeometry(1, 0.03, 6, 30), 0xd8cdb8, { y: 0.42, rx: Math.PI / 2, ry: 0.1, sx: 1.7, sy: 0.62, sz: 1.4 });
      for (const x of [-0.6, 0.5]) b.box('plank', WOOD, 0.24, 0.05, 1.1, x, 0.34, 0); b.add('snow', ball, 0xffffff, { x: 0.1, y: 0.2, sx: 1.25, sy: 0.22, sz: 0.46 });
    });
  }

  b.at(-49.6, heightAt(-49.6, -51.6), -51.6, 0, () => { // cairn on the lookout
    for (let k = 0; k < 7; k++) b.add('stone', new THREE.IcosahedronGeometry(1, 1), 0x85848c, { x: (random() - 0.5) * 0.12, y: 0.12 + k * 0.25, z: (random() - 0.5) * 0.12, sx: 0.55 - k * 0.062, sy: 0.17, sz: 0.5 - k * 0.055, ry: random() * 3 });
    b.add('snow', ball, 0xffffff, { y: 1.82, s: 0.16, sy: 0.08 });
  });

  b.at(BRAZIER.x, heightAt(BRAZIER.x, BRAZIER.z), BRAZIER.z, 0, () => {
    for (let k = 0; k < 3; k++) { const a = k * 2.094; b.box('iron', 0x24211f, 0.05, 0.95, 0.05, Math.cos(a) * 0.26, 0.42, Math.sin(a) * 0.26, { rz: Math.cos(a) * 0.2, rx: -Math.sin(a) * 0.2 }); }
    b.add('iron', new THREE.CylinderGeometry(0.4, 0.27, 0.34, 14, 1, true), 0x2b2724, { y: 0.86 }); b.add('iron', new THREE.TorusGeometry(0.4, 0.03, 6, 20), 0x2b2724, { y: 1.03, rx: Math.PI / 2 });
    b.add('ember', new THREE.SphereGeometry(1, 12, 8), 0xffffff, { y: 0.9, sx: 0.34, sy: 0.12, sz: 0.34 });
    for (let k = 0; k < 5; k++) b.add('paint', rod, 0x241510, { x: (random() - 0.5) * 0.2, y: 1.0, z: (random() - 0.5) * 0.2, sx: 0.04, sz: 0.04, sy: 0.5, rz: 1.2 + random() * 0.6, ry: k * 1.3 });
  });

  for (const l of LANTERNS) b.at(l.x, l.name === 'Frozen Pond' ? DOCK.y : heightAt(l.x, l.z), l.z, facing(l), () => {
    b.add('stone', new THREE.CylinderGeometry(0.2, 0.27, 0.36, 10), 0x8b8a90, { y: 0.1 }); b.box('plank', DARK, 0.15, 2.9, 0.15, 0, 1.4, 0); b.box('plank', DARK, 0.1, 0.1, 0.78, 0, 2.72, 0.3); b.box('plank', DARK, 0.07, 0.07, 0.55, 0, 2.48, 0.2, { rx: -0.8 });
    b.add('snow', ball, 0xffffff, { y: 2.88, sx: 0.13, sy: 0.09, sz: 0.13 }); b.add('snow', ball, 0xffffff, { y: 2.78, z: 0.34, sx: 0.07, sy: 0.05, sz: 0.36 }); b.add('snow', ball, 0xffffff, { y: 0.2, sx: 0.34, sy: 0.14, sz: 0.34 });
    b.at(0, 2.08, 0.6, 0, () => {
      b.box('iron', 0x2a2622, 0.02, 0.3, 0.02, 0, 0.46, 0); b.box('iron', 0x2a2622, 0.4, 0.035, 0.4, 0, -0.25, 0);
      b.add('iron', new THREE.ConeGeometry(0.31, 0.2, 4), 0x2a2622, { y: 0.32, ry: Math.PI / 4 }); b.add('snow', ball, 0xffffff, { y: 0.35, sx: 0.25, sy: 0.115, sz: 0.25 }); b.add('paint', rod, 0xe9dfc4, { y: -0.17, sx: 0.045, sz: 0.045, sy: 0.14 }); b.add('paint', rod, 0x1a1512, { y: -0.085, sx: 0.006, sz: 0.006, sy: 0.04 });
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box('iron', 0x2a2622, 0.028, 0.48, 0.028, sx * 0.165, 0, sz * 0.165);
    });
  });
}

// Where each lantern's flame sits in the world.
export const lampPosition = (l) => {
  const a = facing(l), y = l.name === 'Frozen Pond' ? DOCK.y : heightAt(l.x, l.z);
  return new THREE.Vector3(l.x + Math.sin(a) * 0.6, y + 2.05, l.z + Math.cos(a) * 0.6);
};

// The great tree's fairy lights and the strings running out to the square.
export function buildFairyLights(treeGeo, scale, shared) {
  const random = rng(8), pts = [], poles = [], wires = [];
  const colors = [[1, 0.5, 0.14], [1, 0.16, 0.08], [1, 0.62, 0.24], [0.16, 0.85, 0.34], [0.18, 0.42, 1]];
  const H = 12.6;
  for (const [x, y, z] of treeGeo.userData.ribs) for (const k of [0.98, 0.8]) {
    if (k < 0.9 && random() < 0.45) continue;
    pts.push([x * scale * k, y * scale + 0.06 + (1 - k) * 0.9, z * scale * k, y * scale / H * 0.72, 0.05 + random() * 0.022, colors[Math.floor(random() ** 1.7 * 5)]]);
  }
  for (let k = 0; k < 8; k++) {
    const a = k * Math.PI / 4 + Math.PI / 8, x = Math.cos(a) * 12.6, z = Math.sin(a) * 12.6, y = heightAt(x, z);
    poles.push({ x, y, z });
    const from = [Math.cos(a) * 1.1, 9.2, Math.sin(a) * 1.1], to = [x, y + 3.6, z], line = [];
    for (let i = 0; i <= 26; i++) { const t = i / 26; line.push([from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t - Math.sin(t * Math.PI) * 1.5, from[2] + (to[2] - from[2]) * t]); }
    wires.push(line);
    line.forEach((q, i) => { if (i > 1 && i < 26) pts.push([q[0], q[1] - 0.07, q[2], 0.72 + i / 26 * 0.28, 0.05, colors[i % 2 ? 0 : 2]]); });
  }
  const mat = new THREE.ShaderMaterial({
    uniforms: { uOn: shared.tree, uTime: shared.time, fogColor: { value: new THREE.Color() }, fogDensity: { value: 0 } }, fog: true,
    vertexShader: `attribute vec2 aInfo; attribute vec3 aColor; varying vec3 vC; varying float vOn, vF; uniform float uOn, uTime;
      void main(){ vOn = smoothstep(aInfo.x, aInfo.x + .04, uOn * 1.05); float tw = .8 + .2 * sin(uTime * 2.4 + aInfo.x * 60. + position.x); vC = mix(vec3(.028, .03, .04), aColor * 2.5 * tw, vOn);
      vec4 mv = modelViewMatrix * instanceMatrix * vec4(position * (1. + vOn * .35), 1.); vF = -mv.z; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `varying vec3 vC; varying float vOn, vF; uniform vec3 fogColor; uniform float fogDensity; void main(){ float f = 1. - exp(-fogDensity * fogDensity * vF * vF); gl_FragColor = vec4(mix(vC, fogColor, f * (1. - vOn * .7)), 1.); }`,
  });
  const g = new THREE.IcosahedronGeometry(1, 1), mesh = new THREE.InstancedMesh(g, mat, pts.length), o = new THREE.Object3D();
  const info = new Float32Array(pts.length * 2), col = new Float32Array(pts.length * 3);
  pts.forEach((q, i) => { o.position.set(q[0], q[1], q[2]); o.scale.setScalar(q[4]); o.updateMatrix(); mesh.setMatrixAt(i, o.matrix); info[i * 2] = q[3]; col.set(q[5], i * 3); });
  g.setAttribute('aInfo', new THREE.InstancedBufferAttribute(info, 2)); g.setAttribute('aColor', new THREE.InstancedBufferAttribute(col, 3));
  mesh.frustumCulled = false;
  const wire = new THREE.Group();
  for (const l of wires) wire.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(l.map((q) => new THREE.Vector3(...q))), 26, 0.012, 4), new THREE.MeshStandardMaterial({ color: 0x15161a, roughness: 0.8 })));
  return { mesh, wire, poles };
}

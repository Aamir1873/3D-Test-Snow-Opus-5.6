// Collects static geometry and merges it into one mesh per material per map
// cell, so the whole village costs a few dozen draw calls.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const CELL = 38;
const euler = new THREE.Euler(), quat = new THREE.Quaternion(), pos = new THREE.Vector3(), scl = new THREE.Vector3();
const tmpColor = new THREE.Color();

export class Builder {
  constructor() { this.parts = new Map(); this.stack = [new THREE.Matrix4()]; }
  get matrix() { return this.stack[this.stack.length - 1]; }

  // Everything added inside fn() is placed relative to this transform.
  at(x, y, z, ry, fn) {
    const m = new THREE.Matrix4().compose(pos.set(x, y, z), quat.setFromEuler(euler.set(0, ry, 0)), scl.set(1, 1, 1));
    this.stack.push(this.matrix.clone().multiply(m));
    fn(this);
    this.stack.pop();
  }

  add(mat, geo, color = 0xffffff, { x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, s = 1, sx = s, sy = s, sz = s } = {}) {
    let g = geo.index ? geo.toNonIndexed() : geo.clone();
    const m = new THREE.Matrix4().compose(pos.set(x, y, z), quat.setFromEuler(euler.set(rx, ry, rz)), scl.set(sx, sy, sz));
    g.applyMatrix4(m.premultiply(this.matrix));
    const n = g.attributes.position.count;
    if (!g.attributes.color) {
      tmpColor.set(color);
      const c = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) { c[i * 3] = tmpColor.r; c[i * 3 + 1] = tmpColor.g; c[i * 3 + 2] = tmpColor.b; }
      g.setAttribute('color', new THREE.BufferAttribute(c, 3));
    }
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(k)) g.deleteAttribute(k);
    const e = this.matrix.elements;
    const key = `${mat}|${Math.floor(e[12] / CELL)}|${Math.floor(e[14] / CELL)}`;
    if (!this.parts.has(key)) this.parts.set(key, []);
    this.parts.get(key).push(g);
  }

  // A box whose texture repeats once per `tile` metres on every face.
  box(mat, color, w, h, d, x, y, z, { rx = 0, ry = 0, rz = 0, tile = 1.6, turn = false } = {}) {
    const g = new THREE.BoxGeometry(w, h, d), uv = g.attributes.uv, n = g.attributes.normal;
    const ox = (x * 7.13 + z * 3.7) % 1, oy = (y * 5.3 + w) % 1;
    for (let i = 0; i < uv.count; i++) {
      const ax = Math.abs(n.getX(i)) > 0.5, ay = Math.abs(n.getY(i)) > 0.5;
      const u = uv.getX(i) * (ax ? d : w) / tile + ox, v = uv.getY(i) * (ay ? d : h) / tile + oy;
      if (turn) uv.setXY(i, v, u); else uv.setXY(i, u, v);
    }
    this.add(mat, g, color, { x, y, z, rx, ry, rz });
  }

  // Flat polygon from 3D points, fan-triangulated. uv: [[u, v], ...]
  poly(mat, color, points, uvs) {
    const p = [], t = [];
    for (let i = 1; i < points.length - 1; i++) for (const k of [0, i, i + 1]) { p.push(...points[k]); t.push(...(uvs?.[k] ?? [0, 0])); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(t, 2));
    g.computeVertexNormals();
    this.add(mat, g, color);
  }

  build(materials, { cast = true } = {}) {
    const group = new THREE.Group();
    for (const [key, list] of this.parts) {
      const name = key.split('|')[0], mat = materials[name];
      if (!mat) throw new Error(`no material called ${name}`);
      const mesh = new THREE.Mesh(mergeGeometries(list), mat);
      mesh.castShadow = cast && !mat.userData.noShadow;
      mesh.receiveShadow = true;
      mesh.matrixAutoUpdate = false;
      group.add(mesh);
      for (const g of list) g.dispose();
    }
    this.parts.clear();
    return group;
  }
}

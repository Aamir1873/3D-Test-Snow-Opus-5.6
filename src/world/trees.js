// Firs made of drooping branch cards. The branch itself, needles and snow, is
// painted to a texture at load.
import * as THREE from 'three';
import { heightAt } from '../layout.js';
import { fbm, rng } from '../util.js';

// Left half: a snow-laden bough. Right half: the bare one that hangs beneath it.
function boughTexture() {
  const W = 512, H = 512, c = document.createElement('canvas'); c.width = W * 2; c.height = H;
  const g = c.getContext('2d'); g.lineCap = 'round';
  for (const side of [0, 1]) {
    const random = rng(70 + side); g.save(); g.translate(side * W, 0); g.beginPath(); g.rect(0, 0, W, H); g.clip();
    const twigs = [];
    for (let i = 0; i < 27; i++) for (const s of [-1, 1]) {
      const t = (i + random() * 0.6) / 27, y = H - 6 - t * (H - 60), len = (W * 0.47) * Math.sin(Math.min(1, t * 1.02 + 0.16) * Math.PI * 0.93) * (0.82 + random() * 0.26) + 10, a = 0.62 + t * 0.42 + (random() - 0.5) * 0.12;
      twigs.push([W / 2, y, W / 2 + s * Math.cos(a) * len, y - Math.sin(a) * len, len]);
    }
    twigs.push([W / 2, H, W / 2, 14, H]);
    for (const [x0, y0, x1, y1, len] of twigs) { // needles
      const dx = (x1 - x0) / len, dy = (y1 - y0) / len, n = Math.round(len / 2.1);
      for (let k = 0; k < n; k++) for (const s of [-1, 1]) {
        const t = k / n, x = x0 + (x1 - x0) * t, y = y0 + (y1 - y0) * t, l = (15 + random() * 9) * (1 - t * 0.35), a = 0.72 + random() * 0.3, ca = Math.cos(a), sa = Math.sin(a) * s;
        const shade = 0.55 + random() * 0.6; g.strokeStyle = side ? `rgb(${20 * shade},${40 * shade},${30 * shade})` : `rgb(${36 * shade},${70 * shade},${46 * shade})`; g.lineWidth = 2.3;
        g.beginPath(); g.moveTo(x, y); g.lineTo(x + (dx * ca - dy * sa) * l, y + (dx * sa + dy * ca) * l); g.stroke();
      }
      g.strokeStyle = '#2b1d14'; g.lineWidth = len === H ? 7 : 2.5; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke();
    }
    if (!side) for (const [x0, y0, x1, y1, len] of twigs) { // snow lying along each twig
      for (let t = 0.06; t < 0.97; t += 5 / len) {
        const x = x0 + (x1 - x0) * t, y = y0 + (y1 - y0) * t; if (fbm(x * 0.019 + 5, y * 0.019, 3) < 0.4) continue;
        const r = (len === H ? 13 : 10.5) * (0.6 + 0.6 * random()) * Math.sqrt(1 - t * 0.55), v = 214 + random() * 36; g.fillStyle = `rgba(${v - 12},${v - 3},${Math.min(255, v + 10)},.94)`;
        g.beginPath(); g.ellipse(x + (random() - 0.5) * 5, y + (random() - 0.5) * 5, r, r * 0.8, random() * 3, 0, 7); g.fill();
      }
    }
    g.restore();
  }
  // bleed colour outward so mipmaps do not pick up black edges
  const img = g.getImageData(0, 0, W * 2, H), d = img.data;
  for (let i = 0; i < d.length; i += 4) if (d[i + 3] < 8) { const right = (i / 4) % (W * 2) >= W; d[i] = right ? 14 : 70; d[i + 1] = right ? 30 : 92; d[i + 2] = right ? 24 : 92; d[i + 3] = 1; }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

export function firGeometry({ seed, height = 5, radius = 1.7, tiers = 9, branches = 10, segs = 4, under = true, rows = 1 }) {
  const random = rng(seed), P = [], U = [], N = [], ribs = [];
  const nrm = (p) => { const y = 0.55 * radius, l = Math.hypot(p[0], y, p[2]) || 1; return [p[0] / l, y / l, p[2] / l]; };
  const tri = (...v) => { for (const [p, u] of v) { P.push(...p); U.push(...u); N.push(...nrm(p)); } };
  const bark = [0.253, 0.3]; // a brown texel on the stem
  for (let i = 0; i < 7; i++) { const a = i / 7 * 6.283, b = (i + 1) / 7 * 6.283, r = 0.026 * height; tri([[Math.cos(a) * r, -0.5, Math.sin(a) * r], bark], [[0, height * 0.93, 0], bark], [[Math.cos(b) * r, -0.5, Math.sin(b) * r], bark]); }
  for (let t = 0; t < tiers; t++) {
    const f = t / (tiers - 1), y = height * (0.1 + 0.83 * Math.pow(f, 0.94)), R = radius * Math.pow(1 - f, 0.86) + 0.17;
    for (let row = 0; row < rows; row++) {
      const reach = rows === 1 ? 1 : (row + 1) / rows; if (row && R * reach < 0.5) continue;
      const start = rows === 1 ? 0 : Math.max(0, reach - 1.35 / rows), n = Math.max(5, Math.round(branches * (0.42 + 0.58 * (1 - f)) * (rows === 1 ? 1 : 0.45 + 0.62 * reach)));
      for (let k = 0; k < n; k++) {
        const a = (k + ((t + row) % 2) * 0.5 + (random() - 0.5) * 0.5) / n * 6.283, len = R * (0.86 + random() * 0.32), droop = 0.36 + 0.24 * (1 - f) + random() * 0.14;
        const ca = Math.cos(a), sa = Math.sin(a), y0 = y + (random() - 0.5) * 0.14, wide = Math.min(len * (reach - start) * 0.56, (R * reach * 6.283 / n) * 0.92), roll = (random() - 0.5) * 0.3;
        const at = (u, v, drop) => { const w = start + (reach - start) * u, r = w * len, s = v * wide; return [ca * r - sa * s, y0 + 0.12 * len * Math.sin(w * 2.2) - droop * len * w * w - Math.abs(v) * wide * 0.36 + roll * s - drop, sa * r + ca * s]; };
        for (const layer of under ? [1, 0] : [0]) {
          const drop = layer ? 0.05 + 0.05 * len * (reach - start) : 0;
          const vert = (u, v) => [at(u, v, drop), [layer * 0.5 + (v + 1) * 0.25, u]];
          for (let i = 0; i < segs; i++) { const p = i / segs, q = (i + 1) / segs; for (const s of [-1, 1]) { const A = vert(p, 0), B = vert(q, 0), C = vert(p, s), D = vert(q, s); if (s > 0) tri(A, C, B, B, C, D); else tri(A, B, C, B, D, C); } }
        }
        if (row === rows - 1) ribs.push(at(0.55 + random() * 0.42, (random() - 0.5) * 0.5, -0.04));
      }
    }
  }
  { // leader at the very top
    for (let k = 0; k < 4; k++) { const a = k * Math.PI / 4, w = 0.2; const c = Math.cos(a) * w, s = Math.sin(a) * w, b = height * 0.86, h = height * 1.02; tri([[-c, b, -s], [0, 0]], [[c, b, s], [0.5, 0]], [[c, h, s], [0.5, 1]], [[-c, b, -s], [0, 0]], [[c, h, s], [0.5, 1]], [[-c, h, -s], [0, 1]]); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
  g.userData.ribs = ribs;
  return g;
}

export function treeMaterial(shared) {
  const m = new THREE.MeshStandardMaterial({ map: boughTexture(), alphaTest: 0.42, alphaToCoverage: true, roughness: 0.95, side: THREE.DoubleSide });
  m.onBeforeCompile = (s) => {
    s.uniforms.uTime = shared.time; s.uniforms.uGust = shared.gust;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime, uGust; varying float vIn;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
      #ifdef USE_INSTANCING
        float ph = instanceMatrix[3].x * .37 + instanceMatrix[3].z * .23;
      #else
        float ph = 0.;
      #endif
      vIn = clamp(length(position.xz) / (2.1 - min(position.y, 6.) * .3), 0., 1.);
      float bend = position.y * position.y * .0016 * (.35 + uGust * 3.);
      transformed.x += bend * sin(uTime * (1.1 + uGust) + ph) + uGust * bend * 1.4; transformed.z += bend * .6 * cos(uTime * .9 + ph);
      transformed.y += .014 * uv.y * sin(uTime * 3. + position.x * 5. + position.z * 4. + ph) * (.3 + uGust * 2.);`);
    // cards are lit as one soft volume, darker toward the trunk
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vIn;')
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n normal *= faceDirection;')
      .replace('#include <color_fragment>', '#include <color_fragment>\n diffuseColor.rgb *= .3 + .7 * smoothstep(.12, .85, vIn);');
  };
  return m;
}

export function buildForest(plan, material) {
  const group = new THREE.Group(), cells = new Map(), swaps = [];
  const kinds = [{ seed: 11, height: 5.6, radius: 1.75, tiers: 12, branches: 10 }, { seed: 23, height: 6.8, radius: 1.75, tiers: 14, branches: 10 }, { seed: 37, height: 4.4, radius: 1.6, tiers: 10, branches: 10 }];
  const nearGeo = kinds.map((k) => firGeometry({ ...k, segs: 3 })), farGeo = kinds.map((k) => firGeometry({ ...k, tiers: Math.round(k.tiers * 0.72), branches: 7, segs: 2, under: false }));
  for (const t of plan) { const key = `${t.kind}|${Math.floor(t.x / 26)}|${Math.floor(t.z / 26)}`; if (!cells.has(key)) cells.set(key, []); cells.get(key).push(t); }
  const o = new THREE.Object3D(), tint = new THREE.Color();
  for (const [key, list] of cells) {
    const kind = Number(key[0]), make = (geo) => { const m = new THREE.InstancedMesh(geo, material, list.length); m.matrixAutoUpdate = false; group.add(m); return m; };
    const close = list.some((t) => !t.far), far = make(farGeo[kind]), near = close ? make(nearGeo[kind]) : null;
    list.forEach((t, i) => {
      o.position.set(t.x, heightAt(t.x, t.z) - 0.1, t.z); o.rotation.set(0, t.rot, 0); o.scale.set(t.s, t.s * (0.92 + fbm(t.x, t.z, 1) * 0.25), t.s); o.updateMatrix(); tint.setScalar(0.84 + fbm(t.x * 0.3, t.z * 0.3, 2) * 0.32);
      for (const m of [near, far]) if (m) { m.setMatrixAt(i, o.matrix); m.setColorAt(i, tint); }
    });
    far.castShadow = far.receiveShadow = close;
    if (near) { near.castShadow = near.receiveShadow = true; const x = list.reduce((s, t) => s + t.x, 0) / list.length, z = list.reduce((s, t) => s + t.z, 0) / list.length; swaps.push({ near, far, x, z }); }
  }
  // full-detail trees only around the player
  group.userData.lod = (p) => { for (const s of swaps) { const d = Math.hypot(s.x - p.x, s.z - p.z); const on = d < (s.near.visible ? 40 : 36); s.near.visible = on; s.far.visible = !on; } };
  return group;
}

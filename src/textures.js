// Every texture is computed here at load time. No image files.
import * as THREE from 'three';
import { clamp, lerp, rng, smooth } from './util.js';

function tileNoise(seed) {
  const random = rng(seed), N = 256, table = new Float32Array(N * N);
  for (let i = 0; i < table.length; i++) table[i] = random();
  // period must divide 256
  return (x, y, period) => {
    const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
    const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    const w = (n) => ((n % period) + period) % period;
    const a = w(xi), b = w(xi + 1), c = w(yi) * N, d = w(yi + 1) * N;
    return lerp(lerp(table[a + c], table[b + c], u), lerp(table[a + d], table[b + d], u), v);
  };
}

// fn(u, v) returns [height 0..1, brightness 0..1]; gives back a colour map and a normal map.
function surface(size, strength, fn) {
  const h = new Float32Array(size * size), color = new Uint8Array(size * size * 4), normal = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const [height, bright] = fn(x / size, y / size), i = y * size + x, c = clamp(bright) * 255;
    h[i] = height;
    color[i * 4] = color[i * 4 + 1] = color[i * 4 + 2] = c;
    color[i * 4 + 3] = 255;
  }
  const at = (x, y) => h[((y + size) % size) * size + ((x + size) % size)];
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const dx = (at(x - 1, y) - at(x + 1, y)) * strength, dy = (at(x, y - 1) - at(x, y + 1)) * strength;
    const l = Math.hypot(dx, dy, 1), i = (y * size + x) * 4;
    normal[i] = (dx / l * 0.5 + 0.5) * 255; normal[i + 1] = (dy / l * 0.5 + 0.5) * 255;
    normal[i + 2] = (1 / l * 0.5 + 0.5) * 255; normal[i + 3] = 255;
  }
  const make = (data, srgb) => {
    const t = new THREE.DataTexture(data, size, size);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
    t.generateMipmaps = true; t.anisotropy = 8;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    t.needsUpdate = true;
    return t;
  };
  return { map: make(color, true), normalMap: make(normal, false) };
}

export function plankTexture() {
  const n = tileNoise(1), random = rng(5);
  const boards = Array.from({ length: 8 }, () => ({ tone: 0.72 + random() * 0.24, off: random() * 64 }));
  return surface(512, 5, (u, v) => {
    const b = u * 8, k = Math.floor(b) % 8, f = b - Math.floor(b), board = boards[k];
    const gap = smooth(0, 0.05, f) * smooth(1, 0.95, f);
    const grain = n(u * 128, v * 8 + board.off, 128) * 0.6 + n(u * 256, v * 16 + board.off, 256) * 0.4;
    const wear = n(u * 16, v * 8 + 3, 8);
    return [gap * 0.8 + grain * 0.16, board.tone * lerp(0.28, 1, gap) * (0.76 + grain * 0.3) * (0.86 + wear * 0.2)];
  });
}

export function logTexture() {
  const n = tileNoise(2);
  return surface(512, 9, (u, v) => {
    const f = (v * 6) % 1, row = Math.floor(v * 6), round = Math.sqrt(Math.max(0, 1 - (f * 2 - 1) ** 2));
    const grain = n(u * 8 + row * 3.7, v * 128, 128) * 0.7 + n(u * 32 + row, v * 256, 256) * 0.3;
    return [round * 0.9 + grain * 0.1, lerp(0.2, 0.95, round) * (0.72 + grain * 0.4)];
  });
}

export function stoneTexture() {
  const random = rng(9), n = tileNoise(3), pts = [];
  for (let i = 0; i < 46; i++) pts.push([random(), random(), 0.55 + random() * 0.45]);
  return surface(384, 7, (u, v) => {
    let d1 = 9, d2 = 9, tone = 1;
    for (const [px, py, t] of pts) {
      let dx = Math.abs(u - px), dy = Math.abs(v - py) * 1.4;
      dx = Math.min(dx, 1 - dx); dy = Math.min(dy, 1.4 - dy);
      const d = Math.hypot(dx, dy);
      if (d < d1) { d2 = d1; d1 = d; tone = t; } else if (d < d2) d2 = d;
    }
    const joint = smooth(0.004, 0.028, d2 - d1), rough = n(u * 64, v * 64, 64);
    return [joint * 0.85 + rough * 0.15, tone * lerp(0.3, 1, joint) * (0.8 + rough * 0.25)];
  });
}

export function snowTexture() {
  const n = tileNoise(4);
  return surface(512, 6, (u, v) => {
    const h = n(u * 8, v * 8, 8) * 0.5 + n(u * 32, v * 32, 32) * 0.28 + n(u * 128, v * 128, 128) * 0.14 + n(u * 256, v * 256, 256) * 0.08;
    return [h, 0.93 + h * 0.07];
  });
}

const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; };
const toTexture = (c) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };

// Four lamplit rooms seen through curtains, side by side; a fifth cell is stained glass.
export const WINDOW_CELLS = 5;
export function windowTexture() {
  const [c, g] = canvas(256 * WINDOW_CELLS, 320);
  for (let k = 0; k < 4; k++) {
    g.save(); g.translate(k * 256, 0); g.beginPath(); g.rect(0, 0, 256, 320); g.clip();
    const lamp = [[90, 120], [170, 90], [128, 150], [60, 100]][k];
    const r = g.createRadialGradient(...lamp, 8, ...lamp, 260);
    r.addColorStop(0, '#fff3cf'); r.addColorStop(0.18, '#ffd48a'); r.addColorStop(0.55, '#e8913f'); r.addColorStop(1, '#7a3512');
    g.fillStyle = r; g.fillRect(0, 0, 256, 320);
    g.fillStyle = 'rgba(70,26,8,.5)'; // back wall furniture
    if (k === 0) { g.fillRect(160, 120, 70, 120); g.fillStyle = 'rgba(255,220,150,.35)'; for (let i = 0; i < 4; i++) g.fillRect(166, 130 + i * 27, 58, 4); }
    if (k === 1) { g.fillRect(40, 70, 60, 46); g.fillStyle = 'rgba(255,214,150,.4)'; g.fillRect(46, 76, 48, 34); }
    g.fillStyle = '#2a0f06'; // silhouettes on the sill
    if (k === 0) { g.beginPath(); g.ellipse(96, 300, 34, 34, 0, 0, 7); g.fill(); g.beginPath(); g.ellipse(120, 258, 18, 17, 0, 0, 7); g.fill(); g.beginPath(); g.moveTo(106, 250); g.lineTo(108, 228); g.lineTo(119, 243); g.lineTo(130, 228); g.lineTo(134, 250); g.fill(); g.lineWidth = 9; g.strokeStyle = '#2a0f06'; g.beginPath(); g.moveTo(66, 310); g.quadraticCurveTo(34, 296, 44, 262); g.stroke(); }
    if (k === 1) { g.fillRect(150, 280, 52, 40); for (let i = -4; i <= 4; i++) { g.save(); g.translate(176, 284); g.rotate(i * 0.26); g.beginPath(); g.ellipse(0, -38, 7, 40, 0, 0, 7); g.fill(); g.restore(); } }
    if (k === 2) { for (const x of [70, 128, 186]) { g.fillStyle = '#f6e6c4'; g.fillRect(x - 7, 262, 14, 58); g.fillStyle = '#fffbe6'; g.beginPath(); g.ellipse(x, 246, 7, 15, 0, 0, 7); g.fill(); } }
    if (k === 3) { g.beginPath(); g.ellipse(150, 176, 25, 30, 0, 0, 7); g.fill(); g.beginPath(); g.moveTo(98, 320); g.quadraticCurveTo(100, 214, 150, 210); g.quadraticCurveTo(202, 214, 204, 320); g.fill(); }
    for (const side of [0, 1]) { // curtains
      const grad = g.createLinearGradient(side ? 256 : 0, 0, side ? 176 : 80, 0);
      grad.addColorStop(0, ['#8f2f1c', '#7b5a22', '#a5623a', '#6b3a4a'][k]); grad.addColorStop(1, ['#d9683a', '#d8a94e', '#eab27a', '#c9788a'][k]);
      g.fillStyle = grad; g.beginPath();
      const x0 = side ? 256 : 0, s = side ? -1 : 1;
      g.moveTo(x0, 0); g.lineTo(x0 + s * 96, 0); g.quadraticCurveTo(x0 + s * 78, 170, x0 + s * 30, 210); g.lineTo(x0 + s * 38, 320); g.lineTo(x0, 320); g.fill();
    }
    g.restore();
  }
  g.save(); g.translate(1024, 0); // stained glass: a star over a valley
  g.fillStyle = '#122a55'; g.fillRect(0, 0, 256, 320);
  const random = rng(77), cols = ['#274f9a', '#2f6fb5', '#1f3f86', '#3a87c0', '#28589e'];
  for (let y = 0; y < 10; y++) for (let x = 0; x < 8; x++) { g.fillStyle = cols[Math.floor(random() * 5)]; g.fillRect(x * 32 + 2, y * 32 + 2, 28, 28); }
  g.fillStyle = '#ffd874'; g.beginPath();
  for (let i = 0; i < 16; i++) { const a = i / 16 * 6.283 - 1.571, r = i % 2 ? 26 : i % 4 ? 58 : 92; g.lineTo(128 + Math.cos(a) * r, 112 + Math.sin(a) * r); }
  g.fill(); g.fillStyle = '#c8452c'; g.beginPath(); g.moveTo(0, 320); g.lineTo(0, 250); g.lineTo(80, 206); g.lineTo(150, 262); g.lineTo(206, 220); g.lineTo(256, 256); g.lineTo(256, 320); g.fill();
  g.strokeStyle = '#0a0f1c'; g.lineWidth = 5; for (let i = 0; i <= 4; i++) { g.beginPath(); g.moveTo(i * 64, 0); g.lineTo(i * 64, 320); g.stroke(); } for (let i = 0; i <= 5; i++) { g.beginPath(); g.moveTo(0, i * 64); g.lineTo(256, i * 64); g.stroke(); }
  g.restore();
  return toTexture(c);
}

export function glowTexture() {
  const [c, g] = canvas(128, 128), r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.12, 'rgba(255,255,255,.55)');
  r.addColorStop(0.35, 'rgba(255,255,255,.16)'); r.addColorStop(0.7, 'rgba(255,255,255,.035)'); r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r; g.fillRect(0, 0, 128, 128);
  return toTexture(c);
}

export function stripeTexture() {
  const [c, g] = canvas(64, 64);
  g.fillStyle = '#efe6d2'; g.fillRect(0, 0, 64, 64); g.fillStyle = '#a8322a'; g.fillRect(0, 0, 32, 64);
  const t = toTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}

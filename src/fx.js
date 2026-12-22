// Flames, glows, snowfall, smoke and fireworks. All shader-driven.
import * as THREE from 'three';
import { rng } from './util.js';

const NOISE = `float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }`;

// A flame is a camera-facing card; `power` 0..1 is its size and life, `lean` bends it.
export function makeFlame(shared, { w = 0.3, h = 0.5, seed = 0, onTop = false } = {}) {
  const uniforms = { uTime: shared.time, uPower: { value: 1 }, uLean: { value: 0 }, uSeed: { value: seed }, uSize: { value: new THREE.Vector2(w, h) } };
  const mat = new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `uniform vec2 uSize; uniform float uPower; varying vec2 vUv;
      void main(){ vUv = uv; vec4 o = modelViewMatrix * vec4(0., 0., 0., 1.); vec3 up = normalize((viewMatrix * vec4(0., 1., 0., 0.)).xyz); vec3 rt = normalize(cross(up, vec3(0., 0., 1.)));
      vec2 q = vec2(uv.x - .5, uv.y - .12) * uSize * (.35 + .65 * uPower); o.xyz += rt * q.x + up * q.y; gl_Position = projectionMatrix * o; ${onTop ? 'gl_Position.z = -gl_Position.w + (gl_Position.z + gl_Position.w) * .02;' : ''} }`,
    fragmentShader: `${NOISE} varying vec2 vUv; uniform float uTime, uPower, uLean, uSeed;
      void main(){ vec2 p = vec2(vUv.x * 2. - 1., vUv.y); float t = uTime * 1.9 + uSeed * 13.;
        p.x -= uLean * p.y * p.y * .9; p.x += (n(vec2(p.y * 3.2 - t * 1.7, uSeed)) - .5) * .55 * p.y; 
        float w = .46 * pow(max(sin(pow(clamp(p.y, 0., 1.), .62) * 3.14159), 0.), .85) * (1. - p.y * .35) + .001;
        w *= .84 + .3 * n(vec2(p.x * 2., p.y * 4. - t * 2.4));
        float body = smoothstep(1., .12, abs(p.x) / w) * smoothstep(0., .06, p.y) * smoothstep(1., .7, p.y);
        float core = smoothstep(1., 0., abs(p.x) / (w * .62)) * smoothstep(.72, .1, p.y);
        vec3 c = mix(vec3(1., .22, .03), vec3(1., .56, .14), body); c = mix(c, vec3(1., .88, .55), core); c += vec3(.05, .16, .6) * smoothstep(.16, .02, p.y) * body;
        gl_FragColor = vec4(c * body * (1.3 + core * 2.6), body) * smoothstep(0., .06, uPower); }`,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat);
  mesh.frustumCulled = false;
  return { mesh, uniforms };
}

export function makeGlow(texture, color, size) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
  s.scale.setScalar(size);
  return s;
}

export function makeSnowfall(shared, lamps, count = 9000) {
  const random = rng(3), g = new THREE.BufferGeometry(), p = new Float32Array(count * 3), a = new Float32Array(count * 2);
  for (let i = 0; i < count; i++) { p[i * 3] = random(); p[i * 3 + 1] = random(); p[i * 3 + 2] = random(); a[i * 2] = random(); a[i * 2 + 1] = random(); }
  g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('aRand', new THREE.BufferAttribute(a, 2));
  const uniforms = { uDrift: { value: new THREE.Vector3() }, uTime: shared.time, uLamps: { value: lamps }, uLampPower: shared.lampPower, uHand: shared.hand, uHandPower: shared.handPower, uGust: shared.gust, uPx: { value: 1 }, uFlash: shared.flash };
  const m = new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false,
    vertexShader: `attribute vec2 aRand; uniform vec3 uDrift, uHand, uFlash; uniform vec3 uLamps[7]; uniform float uLampPower[7]; uniform float uTime, uHandPower, uGust, uPx; varying vec4 vC;
      const vec3 B = vec3(34., 17., 34.);
      void main(){
        vec3 w = position * B + uDrift * (.75 + .5 * aRand.x) * vec3(1., 1., 1.);
        w += vec3(sin(uTime * (.6 + aRand.y) + aRand.x * 40.), 0., cos(uTime * (.5 + aRand.x) + aRand.y * 40.)) * .28;
        vec3 lo = cameraPosition - B * vec3(.5, .42, .5); w = lo + mod(w - lo, B);
        vec4 mv = viewMatrix * vec4(w, 1.); float d = -mv.z; gl_Position = projectionMatrix * mv;
        float s = mix(.018, .05, aRand.y * aRand.y) * (1. + uGust * .25); gl_PointSize = clamp(uPx * s / max(d, .1), 1.2, 26.);
        vec3 c = vec3(.17, .22, .34); vec3 lamp = vec3(1., .56, .2);
        for (int i = 0; i < 7; i++) { vec3 q = uLamps[i] - w; c += lamp * uLampPower[i] * 3.4 / (1. + dot(q, q) * .55); }
        vec3 q = uHand - w; c += lamp * uHandPower * 1.5 / (1. + dot(q, q) * 1.1); c += uFlash * .5;
        vC = vec4(c, smoothstep(.35, 1.1, d) * smoothstep(17., 9., d) * mix(.55, .95, aRand.x)); }`,
    fragmentShader: `varying vec4 vC; void main(){ float r = length(gl_PointCoord - .5); float a = smoothstep(.5, .12, r) * vC.a; if (a < .01) discard; gl_FragColor = vec4(vC.rgb, a); }`,
  });
  const points = new THREE.Points(g, m);
  points.frustumCulled = false;
  return { points, uniforms };
}

// Chimney smoke, and the breath of a village waking up.
export function makeSmoke(sources, shared) {
  const per = 9, n = sources.length * per, g = new THREE.InstancedBufferGeometry(), q = new THREE.PlaneGeometry(1, 1);
  g.index = q.index; g.setAttribute('position', q.attributes.position); g.setAttribute('uv', q.attributes.uv);
  const o = new Float32Array(n * 3), i2 = new Float32Array(n * 2);
  sources.forEach((s, i) => { for (let k = 0; k < per; k++) { const j = i * per + k; o.set([s.x, s.y, s.z], j * 3); i2[j * 2] = k / per + i * 0.037; i2[j * 2 + 1] = s.zone; } });
  g.setAttribute('aOrigin', new THREE.InstancedBufferAttribute(o, 3)); g.setAttribute('aInfo', new THREE.InstancedBufferAttribute(i2, 2));
  g.instanceCount = n;
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { uTime: shared.time, uZones: shared.zones, uWind: shared.wind },
    vertexShader: `attribute vec3 aOrigin; attribute vec2 aInfo; uniform float uTime; uniform float uZones[7]; uniform vec2 uWind; varying vec2 vUv; varying float vA, vS;
      void main(){ vUv = uv; vS = aInfo.x * 31.; float t = fract(uTime * .075 + aInfo.x); float on = uZones[int(aInfo.y + .5)];
        vec3 w = aOrigin + vec3(uWind.x * t * t * 4., t * 6.2, uWind.y * t * t * 4.); w.x += sin(t * 7. + vS) * .3 * t;
        vA = on * smoothstep(0., .1, t) * pow(1. - t, 1.5) * .34; vec4 mv = viewMatrix * vec4(w, 1.); float a = vS + t * 1.5; vec2 p = mat2(cos(a), sin(a), -sin(a), cos(a)) * position.xy; mv.xy += p * mix(.6, 3.6, t); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `${NOISE} varying vec2 vUv; varying float vA, vS; void main(){ vec2 p = vUv * 2. - 1.; float d = 1. - smoothstep(.15, 1., length(p) + (n(p * 2.2 + vS) - .5) * .7); float a = d * vA; if (a < .004) discard; gl_FragColor = vec4(mix(vec3(.13, .16, .25), vec3(.3, .27, .3), d * .5), a); }`,
  });
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false;
  return mesh;
}

export class Fireworks {
  constructor(shared) {
    this.shared = shared; this.bursts = 14; this.per = 170; this.next = 0; this.light = new THREE.Vector3();
    const n = this.bursts * this.per, g = new THREE.BufferGeometry(), random = rng(12), dir = new Float32Array(n * 3), rnd = new Float32Array(n);
    for (let i = 0; i < n; i++) { const u = random() * 2 - 1, a = random() * 6.283, r = Math.sqrt(1 - u * u), k = 0.72 + random() * 0.28; dir.set([r * Math.cos(a) * k, u * k, r * Math.sin(a) * k], i * 3); rnd[i] = random(); }
    g.setAttribute('position', new THREE.BufferAttribute(dir, 3)); g.setAttribute('aRand', new THREE.BufferAttribute(rnd, 1));
    this.origin = new THREE.BufferAttribute(new Float32Array(n * 4).fill(-999), 4); this.color = new THREE.BufferAttribute(new Float32Array(n * 4), 4);
    g.setAttribute('aOrigin', this.origin); g.setAttribute('aColor', this.color);
    this.active = [];
    this.points = new THREE.Points(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uTime: shared.time, uPx: { value: 1 } },
      vertexShader: `attribute vec4 aOrigin, aColor; attribute float aRand; uniform float uTime, uPx; varying vec4 vC;
        void main(){ float t = uTime - aOrigin.w; const float RISE = 1.15; vec3 w; float a = 0., s = 1.;
          if (t < 0. || t > 5.) { gl_Position = vec4(2., 2., 2., 1.); gl_PointSize = 0.; vC = vec4(0.); return; }
          if (t < RISE) { float k = t / RISE - aRand * .12; w = vec3(aOrigin.x, mix(4., aOrigin.y, 1. - pow(1. - max(k, 0.), 2.)), aOrigin.z) + position * .12; a = step(.6, aRand) * .5 * step(0., k); s = .5; }
          else { float k = t - RISE, r = aColor.a * (1. - exp(-k * 2.1)); w = aOrigin.xyz + position * r - vec3(0., .85 * k * k, 0.); a = pow(max(1. - k / (2.1 + aRand * 1.5), 0.), 1.4) * (k > 1.1 ? .55 + .6 * step(.5, fract(uTime * 9. + aRand * 31.)) : 1.); }
          vec4 mv = viewMatrix * vec4(w, 1.); gl_Position = projectionMatrix * mv; gl_PointSize = clamp(uPx * .3 * s / -mv.z, 1.5, 16.);
          vC = vec4(mix(aColor.rgb, vec3(1.), exp(-max(t - RISE, 0.) * 7.)) * 3., a); }`,
      fragmentShader: `varying vec4 vC; void main(){ float r = length(gl_PointCoord - .5); gl_FragColor = vec4(vC.rgb * vC.a * smoothstep(.5, .05, r), 1.); }`,
    }));
    this.points.frustumCulled = false;
  }
  launch(x, y, z, color, size) {
    const b = this.next++ % this.bursts, t = this.shared.time.value;
    for (let i = b * this.per; i < (b + 1) * this.per; i++) { this.origin.setXYZW(i, x, y, z, t); this.color.setXYZW(i, color[0], color[1], color[2], size); }
    this.origin.needsUpdate = this.color.needsUpdate = true;
    this.active.push({ t: t + 1.15, color, boomed: false });
  }
  update(onBoom) {
    const t = this.shared.time.value, f = this.shared.flash.value; f.set(0, 0, 0);
    this.active = this.active.filter((a) => t - a.t < 2);
    for (const a of this.active) if (t > a.t) { if (!a.boomed) { a.boomed = true; onBoom?.(); } const k = Math.exp(-(t - a.t) * 3.2); f.x += a.color[0] * k; f.y += a.color[1] * k; f.z += a.color[2] * k; }
  }
}

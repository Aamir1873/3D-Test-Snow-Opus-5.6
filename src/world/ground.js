// Snow you leave tracks in. Footprints are stamped into a texture that covers
// the whole village, and the ground shader reads it as depth.
import * as THREE from 'three';
import { POND, heightAt, pathMask } from '../layout.js';
import { clamp, fbm, noise2 } from '../util.js';

export const TRAIL_SPAN = 160; // metres covered by the footprint texture
const TRAIL_SIZE = 4096;

export class Trails {
  constructor(renderer) {
    this.renderer = renderer;
    this.target = new THREE.WebGLRenderTarget(TRAIL_SIZE, TRAIL_SIZE, { format: THREE.RedFormat, type: THREE.UnsignedByteType, depthBuffer: false });
    this.camera = new THREE.OrthographicCamera(-TRAIL_SPAN / 2, TRAIL_SPAN / 2, TRAIL_SPAN / 2, -TRAIL_SPAN / 2, 0, 10);
    this.scene = new THREE.Scene();
    this.max = 512;
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthTest: false, depthWrite: false,
      blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
      vertexShader: `attribute float aDepth; varying vec2 vUv; varying float vD;
        void main(){ vUv = uv * 2. - 1.; vD = aDepth; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.); }`,
      fragmentShader: `varying vec2 vUv; varying float vD;
        void main(){ // a boot: rounded sole, narrower waist, heel
          vec2 p = vUv; float w = mix(.62, .86, smoothstep(-.2, .5, p.y)) - .16 * exp(-pow((p.y + .15) * 5., 2.));
          float d = length(vec2(p.x / w, sign(p.y) * max(0., abs(p.y) - .42) / .56));
          float a = 1. - smoothstep(.62, 1., d);
          a *= .82 + .18 * step(.35, fract(p.y * 5.));
          gl_FragColor = vec4(a * vD, 0., 0., 1.); }`,
    });
    this.mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), mat, this.max);
    this.depth = new THREE.InstancedBufferAttribute(new Float32Array(this.max), 1);
    this.mesh.geometry.setAttribute('aDepth', this.depth);
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    this.scene.add(this.mesh);
    this.obj = new THREE.Object3D();
    this.dirty = false;
    this.clear();
  }
  clear() {
    const r = this.renderer, old = r.getRenderTarget(), c = r.getClearColor(new THREE.Color()), a = r.getClearAlpha();
    r.setRenderTarget(this.target); r.setClearColor(0x000000, 1); r.clear(true, false, false);
    r.setRenderTarget(old); r.setClearColor(c, a);
    this.mesh.count = 0;
  }
  // heading: 0 looks along -z, same as the player's yaw
  print(x, z, heading, side = 0, depth = 1, w = 0.2, l = 0.4) {
    if (this.mesh.count >= this.max) this.flush();
    const i = this.mesh.count++, c = Math.cos(heading), s = Math.sin(heading);
    this.obj.position.set(x + side * 0.13 * c, -(z - side * 0.13 * s), -1);
    this.obj.rotation.z = heading;
    this.obj.scale.set(w, l, 1);
    this.obj.updateMatrix();
    this.mesh.setMatrixAt(i, this.obj.matrix);
    this.depth.setX(i, depth);
    this.dirty = true;
  }
  flush() {
    if (!this.dirty) return;
    const r = this.renderer, old = r.getRenderTarget(), auto = r.autoClear;
    this.mesh.instanceMatrix.needsUpdate = true; this.depth.needsUpdate = true;
    r.autoClear = false; r.setRenderTarget(this.target); r.render(this.scene, this.camera);
    r.setRenderTarget(old); r.autoClear = auto;
    this.mesh.count = 0; this.dirty = false;
  }
}

const N = 380;
const spread = (i) => { const u = (i / N) * 2 - 1, a = Math.abs(u); return Math.sign(u) * (a * 64 + a ** 4.2 * 150); };

function groundGeometry() {
  const p = new Float32Array((N + 1) ** 2 * 3), idx = new Uint32Array(N * N * 6);
  let k = 0;
  for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) { const x = spread(i), z = spread(j); p[k++] = x; p[k++] = heightAt(x, z); p[k++] = z; }
  k = 0;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const a = j * (N + 1) + i, b = a + N + 1; idx.set([a, b, a + 1, a + 1, b, b + 1], k); k += 6; }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(p, 3));
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  g.computeVertexNormals();
  return g;
}

function maskTexture() {
  const S = 512, d = new Uint8Array(S * S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) d[y * S + x] = pathMask((x + 0.5) / S * TRAIL_SPAN - TRAIL_SPAN / 2, (y + 0.5) / S * TRAIL_SPAN - TRAIL_SPAN / 2) * 255;
  const t = new THREE.DataTexture(d, S, S, THREE.RedFormat);
  t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true;
  return t;
}

export function buildGround(trails, snowTex, shared) {
  const mat = new THREE.MeshStandardMaterial({ color: 0xe6ebf2, roughness: 0.92 });
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, {
      uMask: { value: maskTexture() }, uTrail: { value: trails.target.texture }, uSnowN: { value: snowTex.normalMap }, uSnowC: { value: snowTex.map },
      uHand: shared.hand, uHandPower: shared.handPower, uMoonDir: shared.moonDir, uTime: shared.time,
    });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW; varying vec3 vWN;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = position; vWN = normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vW; varying vec3 vWN;
      uniform sampler2D uMask, uTrail, uSnowN, uSnowC; uniform vec3 uHand, uMoonDir; uniform float uHandPower, uTime;
      const float SPAN = ${TRAIL_SPAN.toFixed(1)};
      vec2 suv(vec2 p){ return p / SPAN + .5; }
      float trail(vec2 p){ return texture2D(uTrail, vec2(p.x, -p.y) / SPAN + .5).r; }
      float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec2 gp = vW.xz; float inside = step(max(abs(gp.x), abs(gp.y)), SPAN * .497);
        float path = texture2D(uMask, suv(gp)).r * inside;
        float e = SPAN / ${TRAIL_SIZE}. * 1.1;
        float tr = trail(gp) * inside, depth = mix(1., .45, path);
        vec2 tg = vec2(trail(gp + vec2(e, 0.)) - trail(gp - vec2(e, 0.)), trail(gp + vec2(0., e)) - trail(gp - vec2(0., e))) * inside * depth;
        float blot = texture2D(uSnowC, gp * .06).r;
        diffuseColor.rgb *= mix(vec3(1.), vec3(.70, .74, .82), path * (.55 + .45 * texture2D(uSnowC, gp * .7).r));
        diffuseColor.rgb *= mix(1., .58, tr * depth);
        diffuseColor.rgb *= .92 + .12 * blot;`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        vec3 wn = normalize(vWN);
        float dist = length(vW - cameraPosition), fine = smoothstep(26., 3., dist);
        vec2 n1 = texture2D(uSnowN, gp * .11).xy * 2. - 1., n2 = texture2D(uSnowN, gp * .52 + .3).xy * 2. - 1., n3 = texture2D(uSnowN, gp * 1.9).xy * 2. - 1.;
        vec2 bump = n1 * .55 + n2 * (.4 + path * .55) * smoothstep(60., 10., dist) + n3 * .5 * fine;
        wn = normalize(wn + vec3(bump.x, 0., bump.y) * .46 + vec3(tg.x, 0., tg.y) * 1.5);
        normal = normalize((viewMatrix * vec4(wn, 0.)).xyz);`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        { // glints: each 2 cm cell is a tiny mirror with its own tilt
          float d2 = length(vW - cameraPosition);
          if (d2 < 16.) {
            vec2 c = floor(gp * 46.); float r = h21(c);
            if (r > .93) {
              vec3 tilt = normalize(vec3(h21(c + 3.1) - .5, .55, h21(c + 7.7) - .5));
              vec3 V = normalize(cameraPosition - vW), L = uHand - vW; float ld = length(L);
              float s1 = pow(max(dot(tilt, normalize(V + L / ld)), 0.), 220.) * uHandPower * 9. / (1. + ld * ld);
              float s2 = pow(max(dot(tilt, normalize(V + uMoonDir)), 0.), 260.) * .9;
              vec2 f = fract(gp * 46.) - .5;
              totalEmissiveRadiance += (vec3(1., .72, .4) * s1 + vec3(.7, .84, 1.) * s2) * smoothstep(.5, .1, length(f)) * smoothstep(16., 5., d2) * (1. - tr);
            }
          }
        }`);
  };
  const mesh = new THREE.Mesh(groundGeometry(), mat);
  mesh.receiveShadow = true;
  mesh.matrixAutoUpdate = false;

  // Pond ice: dark, cracked, dusted with snow, mirroring the sky.
  const ice = new THREE.ShaderMaterial({
    uniforms: { uSnowC: { value: snowTex.map }, uSnowN: { value: snowTex.normalMap }, uTrail: { value: trails.target.texture }, uHand: shared.hand, uHandPower: shared.handPower, uLamp: { value: 0 }, uMoonDir: shared.moonDir, uAurora: shared.aurora, uTime: shared.time, fogColor: { value: new THREE.Color() }, fogDensity: { value: 0 } },
    fog: true,
    vertexShader: `varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `varying vec3 vW; uniform sampler2D uSnowC, uSnowN, uTrail; uniform vec3 uHand, uMoonDir, fogColor; uniform float uHandPower, uLamp, uAurora, uTime, fogDensity;
      vec2 h22(vec2 p){ p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3))); return fract(sin(p) * 43758.5453); }
      float crack(vec2 p){ vec2 n = floor(p), f = fract(p); float a = 8., b = 8.; for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { vec2 g = vec2(float(i), float(j)); float d = length(g + h22(n + g) - f); if (d < a) { b = a; a = d; } else if (d < b) b = d; } return b - a; }
      void main(){
        vec2 p = vW.xz; vec3 V = normalize(cameraPosition - vW);
        vec2 b = texture2D(uSnowN, p * .16).xy * 2. - 1.; vec3 N = normalize(vec3(b.x * .1, 1., b.y * .1));
        vec3 R = reflect(-V, N); float fr = .04 + .96 * pow(1. - max(dot(N, V), 0.), 4.);
        vec3 sky = mix(vec3(.05, .085, .16), vec3(.012, .026, .07), clamp(R.y * 1.6, 0., 1.));
        sky += uAurora * vec3(.05, .34, .22) * smoothstep(.1, .45, R.y) * smoothstep(1., .4, R.y) * (.6 + .4 * sin(R.x * 9. + uTime * .2));
        vec3 col = vec3(.018, .05, .085);
        float c1 = smoothstep(.05, .0, crack(p * .34 + b * .1)), c2 = smoothstep(.035, 0., crack(p * 1.1 + 4.));
        col += vec3(.16, .26, .34) * (c1 * .55 + c2 * .14);
        col = mix(col, sky * 1.6, fr);
        col += vec3(.55, .68, .9) * pow(max(dot(R, uMoonDir), 0.), 260.) * 2.4;
        vec3 lamp = vec3(1., .52, .17);
        vec3 L = uHand - vW; float d = length(L); col += lamp * uHandPower * (.5 / (1. + d * d) * (.18 + c1) + pow(max(dot(R, L / d), 0.), 90.) * 1.2 / (1. + d * .4));
        vec3 L2 = vec3(49.6, 2.3, 4.) - vW; float e = length(L2); col += lamp * uLamp * (3. / (2. + e * e) * (.18 + c1) + pow(max(dot(R, L2 / e), 0.), 40.) * 1.5 / (1. + e * .12));
        float dust = smoothstep(.5, .72, texture2D(uSnowC, p * .045).r * .55 + texture2D(uSnowC, p * .21).r * .5 - .42);
        dust = max(dust, smoothstep(${(POND.r - 4.5).toFixed(1)}, ${(POND.r - 0.2).toFixed(1)}, length(p - vec2(${POND.x.toFixed(1)}, ${POND.z.toFixed(1)})) + (texture2D(uSnowC, p * .09).r - .96) * 40.));
        dust *= 1. - .7 * texture2D(uTrail, vec2(p.x, -p.y) / ${TRAIL_SPAN.toFixed(1)} + .5).r;
        vec3 sn = vec3(.15, .21, .36) + lamp * (uHandPower * .9 / (1. + d * d) + uLamp * 7. / (4. + e * e));
        col = mix(col, sn, clamp(dust, 0., 1.) * .97);
        float f = 1. - exp(-fogDensity * fogDensity * dot(cameraPosition - vW, cameraPosition - vW));
        gl_FragColor = vec4(mix(col, fogColor, f), 1.); }`,
  });
  const pond = new THREE.Mesh(new THREE.CircleGeometry(POND.r + 2.5, 56).rotateX(-Math.PI / 2), ice);
  pond.position.set(POND.x, POND.level + 0.05, POND.z);
  const group = new THREE.Group();
  group.add(mesh, pond);
  return { group, ice };
}

// The world beyond the woods: two rings of peaks, moonlit from one side.
export function buildMountains(moonDir) {
  const group = new THREE.Group();
  const ridged = (x, y) => { let s = 0, a = 0.5, w = 1; for (let i = 0; i < 6; i++) { let n = 1 - Math.abs(noise2(x, y) * 2 - 1); n *= n; s += n * a * w; w = clamp(n * 1.7); a *= 0.5; x = x * 2.07 + 13.7; y = y * 2.07 + 5.1; } return s; };
  for (const [R, H, seed, haze] of [[300, 128, 3, 0.2], [440, 236, 12, 0.46]]) {
    const nu = 640, nv = 44, p = new Float32Array((nu + 1) * (nv + 1) * 3), idx = [];
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const a = ((i % nu) / nu) * Math.PI * 2, v = j / nv, r = R - 95 + v * 190, x = Math.cos(a) * r, z = Math.sin(a) * r;
      const crest = Math.exp(-(((v - 0.58) / 0.3) ** 2)), big = 0.42 + 0.85 * fbm(Math.cos(a) * 2.1 + seed, Math.sin(a) * 2.1 + seed, 3);
      const y = -16 + H * crest * big * (0.3 + 1.05 * ridged(x * 0.0072 + seed, z * 0.0072 - seed));
      p.set([x, y, z], (j * (nu + 1) + i) * 3);
    }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const k = j * (nu + 1) + i; idx.push(k, k + 1, k + nu + 1, k + 1, k + nu + 2, k + nu + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setIndex(idx); g.computeVertexNormals();
    const n = g.attributes.normal; for (let i = 0; i < n.count; i++) if (n.getY(i) < 0) n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i));
    const m = new THREE.ShaderMaterial({
      side: THREE.DoubleSide, uniforms: { uMoon: { value: moonDir }, uHaze: { value: haze } },
      vertexShader: `varying vec3 vN, vP; void main(){ vN = normal; vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
      fragmentShader: `varying vec3 vN, vP; uniform vec3 uMoon; uniform float uHaze;
        float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
        float f3(vec2 p){ return n(p) * .55 + n(p * 2.1 + 3.) * .28 + n(p * 4.3 + 7.) * .17; }
        void main(){ vec2 q = vP.xz * .11 + vP.y * .05; float e = .35, a = f3(q);
          vec3 N = normalize(normalize(vN) + vec3(a - f3(q + vec2(e, 0.)), 0., a - f3(q + vec2(0., e))) * 1.5);
          float l = max(dot(N, uMoon) * .8 + .2, 0.); l *= l;
          float snow = smoothstep(.52, .72, normalize(vN).y + (a - .5) * .55);
          vec3 c = mix(vec3(.016, .024, .046), vec3(.05, .082, .16), snow) + mix(vec3(.03, .04, .066), vec3(.19, .27, .43), snow) * l;
          c = mix(c, vec3(.04, .066, .125), clamp(uHaze + smoothstep(70., -10., vP.y) * .7, 0., 1.));
          gl_FragColor = vec4(c, 1.); }`,
    });
    const mesh = new THREE.Mesh(g, m); mesh.matrixAutoUpdate = false; mesh.frustumCulled = false; group.add(mesh);
  }
  return group;
}

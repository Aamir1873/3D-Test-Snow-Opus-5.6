// Night sky: stars, moon and an aurora that brightens with every lantern lit.
import * as THREE from 'three';

export function buildSky(shared) {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, depthTest: true,
    uniforms: { uTime: shared.time, uAurora: shared.aurora, uMoonDir: shared.moonDir, uFlash: shared.flash },
    vertexShader: `varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.); gl_Position = p.xyww; }`,
    fragmentShader: `varying vec3 vD; uniform float uTime, uAurora; uniform vec3 uMoonDir, uFlash;
      float h(vec3 p){ p = fract(p * .3183 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
      float h2(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
      float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }
      float fbm(vec2 p){ float s = 0., a = .5; for (int i = 0; i < 4; i++) { s += a * n2(p); p = p * 2.03 + 3.1; a *= .5; } return s; }
      vec3 stars(vec3 d, float k, float th){ vec3 p = d * k, i = floor(p), f = fract(p) - .5; float r = h(i); if (r < th) return vec3(0.);
        vec3 o = (vec3(h(i + 1.7), h(i + 5.3), h(i + 9.1)) - .5) * .6; float g = smoothstep(.16, 0., length(f - o)); float tw = .7 + .3 * sin(uTime * (1. + r * 4.) + r * 90.);
        return mix(vec3(.72, .84, 1.), vec3(1., .86, .7), h(i + 2.2)) * g * tw * (r - th) / (1. - th); }
      void main(){
        vec3 d = normalize(vD); float y = max(d.y, 0.);
        vec3 c = mix(vec3(.043, .068, .125), vec3(.016, .032, .082), smoothstep(0., .28, y)); c = mix(c, vec3(.004, .009, .03), smoothstep(.2, .95, y));
        float up = smoothstep(.02, .3, y);
        float band = exp(-pow(dot(d, normalize(vec3(.55, .45, -.7))) * 3.2, 2.)), mw = fbm(d.xz * 5. + d.y * 3.);
        c += band * vec3(.05, .058, .1) * mw * mw * 1.5 * up;
        c += (stars(d, 95., .965) * 1.5 + stars(d, 190., .955) * .7 + stars(d, 46., .986) * 3.) * up;
        // aurora: step up through curtains hanging over the northern sky
        if (uAurora > .003 && d.y > .04) {
          vec3 a = vec3(0.);
          for (int i = 0; i < 26; i++) {
            float k = float(i) / 26.; vec2 p = d.xz / (d.y + .14) * (1. + k * .55);
            float wave = p.y + 1.55 + .55 * sin(p.x * .9 + uTime * .05) + .7 * (fbm(vec2(p.x * .9 + uTime * .02, 2.)) - .5);
            float sheet = exp(-wave * wave * 26.) + .55 * exp(-pow(wave - 1.05 - .3 * sin(p.x * 1.4 + 1.), 2.) * 30.);
            float ray = .45 + .9 * pow(n2(vec2(p.x * 9. + uTime * .16, uTime * .07)), 2.);
            vec3 col = mix(vec3(.08, .95, .5), vec3(.42, .22, .95), smoothstep(.1, .95, k));
            a += col * sheet * ray * exp(-k * 2.1) * (1. - k * .4);
          }
          c += a * .062 * uAurora * smoothstep(.04, .24, d.y) * smoothstep(3.6, .8, length(d.xz / (d.y + .14)));
        }
        float m = dot(d, uMoonDir);
        vec3 q = d - uMoonDir * m; float crater = fbm(q.xy * 60. + 4.);
        c += vec3(.9, .94, 1.) * smoothstep(.99925, .9994, m) * (1.15 + .7 * crater) * 1.25;
        c += vec3(.33, .43, .66) * (pow(max(m, 0.), 900.) * .55 + pow(max(m, 0.), 60.) * .13 + pow(max(m, 0.), 8.) * .045);
        c += uFlash * (.008 + .03 * pow(1. - y, 3.));
        gl_FragColor = vec4(c, 1.); }`,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), mat);
  mesh.frustumCulled = false; mesh.renderOrder = -10;
  return mesh;
}

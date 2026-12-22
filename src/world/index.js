// Assembles the village and owns everything in it that lights up.
import * as THREE from 'three';
import { BRAZIER, BUILDINGS, LANTERNS, TREE, heightAt } from '../layout.js';
import { makeFlame, makeGlow, makeSmoke, makeSnowfall, Fireworks } from '../fx.js';
import { glowTexture, logTexture, plankTexture, snowTexture, stoneTexture, stripeTexture, windowTexture } from '../textures.js';
import { damp, smooth } from '../util.js';
import { Builder } from './builder.js';
import { buildBuildings } from './buildings.js';
import { Trails, buildGround, buildMountains } from './ground.js';
import { buildFairyLights, buildProps, lampPosition } from './props.js';
import { buildSky } from './sky.js';
import { buildForest, firGeometry, treeMaterial } from './trees.js';

const WARM = 0xffa552;

// Iced-over panes: blue and frosted while dark, amber once lit.
const frostGlass = (seed) => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uPower: { value: 0 }, uPulse: { value: 1 }, uSeed: { value: seed * 3.7 } },
  vertexShader: 'varying vec2 vUv; varying vec3 vN, vP; void main(){ vUv = uv; vec4 p = modelViewMatrix * vec4(position, 1.); vP = p.xyz; vN = normalMatrix * normal; gl_Position = projectionMatrix * p; }',
  fragmentShader: `varying vec2 vUv; varying vec3 vN, vP; uniform float uPower, uPulse, uSeed;
    float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); } float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
    void main(){ vec2 p = vUv * vec2(1., 1.4) + uSeed; float r = 0., a = .5; vec2 q = p * 5.; for (int i = 0; i < 4; i++) { r += a * (1. - abs(n(q) * 2. - 1.)); q = mat2(1.6, 1.2, -1.2, 1.6) * q; a *= .5; }
      vec2 e = abs(vUv * 2. - 1.); float edge = max(e.x, e.y); float frost = smoothstep(.62, 1.25, edge * .75 + r * .55 + (1. - vUv.y) * .14); float fr = pow(1. - abs(dot(normalize(vN), normalize(-vP))), 3.);
      vec3 c = vec3(.10, .19, .42) * uPulse * (frost * .95 + .05) * (1. - uPower * .8) + vec3(.2, .28, .42) * fr * .25; c += vec3(1., .5, .16) * uPower * (.12 + frost * .38); gl_FragColor = vec4(c, 1.); }`,
});

export function buildWorld(renderer, scene, shared, { trees, fences }) {
  const tex = { plank: plankTexture(), log: logTexture(), stone: stoneTexture(), snow: snowTexture(), window: windowTexture(), glow: glowTexture(), stripe: stripeTexture() };
  const std = (o) => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, ...o });
  const n = (k) => new THREE.Vector2(k, k);
  const materials = {
    plank: std({ ...tex.plank, normalScale: n(0.7) }), log: std({ ...tex.log, normalScale: n(1) }), stone: std({ ...tex.stone, normalScale: n(0.9) }),
    snow: std({ color: 0xe4ecf9, normalMap: tex.snow.normalMap, normalScale: n(0.55), roughness: 0.95 }),
    leaf: std({ roughness: 1 }), paint: std({ roughness: 0.65 }), double: std({ roughness: 0.7, side: THREE.DoubleSide }), stripe: std({ map: tex.stripe, side: THREE.DoubleSide }),
    iron: std({ roughness: 0.5, metalness: 0.55 }), gold: new THREE.MeshStandardMaterial({ color: 0xffc863, emissive: 0xffa93a, emissiveIntensity: 0.25, roughness: 0.3, metalness: 0.7 }),
    ice: new THREE.MeshStandardMaterial({ color: 0xb9d6ff, roughness: 0.12, transparent: true, opacity: 0.62 }),
    ember: new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 0.75, 0.12) }),
  };
  materials.ice.userData.noShadow = true;
  const zoneMats = LANTERNS.map((_, i) => {
    const w = materials[`window${i}`] = new THREE.MeshStandardMaterial({ map: tex.window, color: 0x1a222e, emissiveMap: tex.window, emissive: 0xffffff, emissiveIntensity: 0, roughness: 0.18, metalness: 0.1 });
    const b = materials[`bulb${i}`] = new THREE.MeshStandardMaterial({ color: 0x4a4f58, emissive: 0xffa44a, emissiveIntensity: 0, roughness: 0.3 });
    const f = materials[`face${i}`] = new THREE.MeshStandardMaterial({ color: 0x8d8674, emissive: 0xffc27a, emissiveIntensity: 0, roughness: 0.6 });
    w.userData.noShadow = b.userData.noShadow = true;
    return { w, b, f };
  });

  const builder = new Builder();
  const smokeSources = buildBuildings(builder, BUILDINGS);
  buildProps(builder, fences);

  const trails = new Trails(renderer);
  const { group: ground, ice } = buildGround(trails, tex.snow, shared);
  scene.add(buildSky(shared), buildMountains(shared.moonDir.value), ground);
  const firMat = treeMaterial(shared);
  const forest = buildForest(trees, firMat); scene.add(forest);

  // the great tree
  const giant = firGeometry({ seed: 99, height: 6.4, radius: 2.05, tiers: 21, branches: 24, segs: 3, rows: 3 }), S = 1.95;
  const tree = new THREE.Mesh(giant, firMat); tree.scale.setScalar(S); tree.position.set(TREE.x, heightAt(0, 0) - 0.05, TREE.z); tree.castShadow = tree.receiveShadow = true; scene.add(tree);
  const fairy = buildFairyLights(giant, S, shared); scene.add(fairy.mesh, fairy.wire);
  for (const p of fairy.poles) { builder.at(p.x, p.y, p.z, 0, () => { builder.box('plank', 0x3b2a20, 0.13, 4, 0.13, 0, 1.7, 0); builder.add('snow', new THREE.SphereGeometry(1, 10, 8), 0xffffff, { y: 3.74, sx: 0.12, sy: 0.08, sz: 0.12 }); }); }
  scene.add(builder.build(materials));
  const starShape = new THREE.Shape(); for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5 + Math.PI / 2, r = i % 2 ? 0.22 : 0.56; starShape[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); }
  const star = new THREE.Mesh(new THREE.ExtrudeGeometry(starShape, { depth: 0.08, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.07, bevelSegments: 1 }).translate(0, 0, -0.04), new THREE.MeshStandardMaterial({ color: 0xd9a94a, emissive: 0xffb43c, emissiveIntensity: 0.05, metalness: 0.6, roughness: 0.35 }));
  star.position.set(TREE.x, 12.95, TREE.z); star.castShadow = true; scene.add(star);
  const starGlow = makeGlow(tex.glow, 0xffb04a, 5.5); starGlow.position.copy(star.position); scene.add(starGlow);

  // the seven lanterns
  const lampPos = LANTERNS.map(lampPosition);
  const glassGeo = new THREE.BoxGeometry(0.31, 0.44, 0.31), poolGeo = new THREE.PlaneGeometry(15, 15).rotateX(-Math.PI / 2);
  const lamps = LANTERNS.map((l, i) => {
    const glass = new THREE.Mesh(glassGeo, frostGlass(i));
    glass.position.copy(lampPos[i]).y += 0.03; glass.scale.setScalar(0.995); glass.rotation.y = Math.atan2(lampPos[i].x - l.x, lampPos[i].z - l.z);
    const flame = makeFlame(shared, { w: 0.26, h: 0.42, seed: i + 5 }); flame.mesh.position.copy(lampPos[i]).y -= 0.14; flame.uniforms.uPower.value = 0;
    const glow = makeGlow(tex.glow, 0x5f8fe8, 0.9); glow.position.copy(lampPos[i]);
    const light = { color: new THREE.Color(WARM), intensity: 0, distance: 34, decay: 1.35, position: lampPos[i].clone() }; light.position.y -= 0.05;
    const pool = new THREE.Mesh(poolGeo, new THREE.MeshBasicMaterial({ map: tex.glow, color: 0xff8a34, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending })); pool.position.set(lampPos[i].x, lampPos[i].y - 1.75, lampPos[i].z); light.pool = pool;
    scene.add(glass, flame.mesh, glow, pool);
    return { glass, flame, glow, light, power: 0 };
  });
  const cold = new THREE.Color(0x5f8fe8), hot = new THREE.Color(0xff9a3c);

  const by = heightAt(BRAZIER.x, BRAZIER.z);
  const brazierLight = { color: new THREE.Color(0xff7a2a), intensity: 9, distance: 24, decay: 1.4, position: new THREE.Vector3(BRAZIER.x, by + 1.6, BRAZIER.z) };
  const brazierFlames = [0, 1, 2].map((k) => { const f = makeFlame(shared, { w: 0.62 - k * 0.1, h: 0.95 - k * 0.16, seed: 20 + k }); f.mesh.position.set(BRAZIER.x + (k - 1) * 0.13, by + 0.92, BRAZIER.z + (k % 2) * 0.1); scene.add(f.mesh); return f; });
  const brazierGlow = makeGlow(tex.glow, 0xff7a2a, 4.6); brazierGlow.position.set(BRAZIER.x, by + 1.2, BRAZIER.z); scene.add(brazierGlow);
  const treeLight = { color: new THREE.Color(0xffa050), intensity: 0, distance: 46, decay: 1.35, position: new THREE.Vector3(0, 5.5, 0) };

  // Nine fires share four real lights: whichever matter most from here. A slot
  // fades out before it moves, and distant lanterns keep a painted pool of light.
  const fires = [...lamps.map((l) => l.light), brazierLight, treeLight];
  const slots = Array.from({ length: 4 }, () => { const light = new THREE.PointLight(WARM, 0, 34, 1.35); scene.add(light); return { light, fire: null, fade: 0 }; });
  const shareLights = (dt, eye) => {
    for (const f of fires) f.score = f.intensity / (6 + f.position.distanceToSquared(eye)) * (slots.some((s) => s.fire === f) ? 1.35 : 1);
    const wanted = [...fires].filter((f) => f.intensity > 0.05).sort((a, b) => b.score - a.score).slice(0, slots.length);
    for (const s of slots) {
      const stay = wanted.includes(s.fire); s.fade = damp(s.fade, stay ? 1 : 0, stay ? 4 : 7, dt);
      if (!stay && (s.fade < 0.03 || !s.fire)) { s.fade = 0; s.fire = wanted.find((f) => !slots.some((o) => o.fire === f)) ?? null; }
      const f = s.fire; if (!f) { s.light.intensity = 0; continue; }
      s.light.position.copy(f.position); s.light.color.copy(f.color); s.light.distance = f.distance; s.light.decay = f.decay; s.light.intensity = f.intensity * s.fade;
    }
    for (const l of lamps) l.light.pool.material.opacity = 0.42 * l.power * (1 - (slots.find((s) => s.fire === l.light)?.fade ?? 0));
  };

  const snow = makeSnowfall(shared, lampPos); scene.add(snow.points);
  scene.add(makeSmoke(smokeSources, shared));
  const fireworks = new Fireworks(shared); scene.add(fireworks.points);

  // Tracks already in the snow: people went home before the lights failed.
  const stampStory = () => {
    BUILDINGS.forEach((b, i) => {
      if (b.kind === 'barn') return;
      const fx = b.x + Math.sin(b.rot) * (b.d / 2 + 1), fz = b.z + Math.cos(b.rot) * (b.d / 2 + 1);
      for (let trip = 0; trip < 2; trip++) for (let k = 0; k < 14; k++) { const d = k * 0.62, w = Math.sin(k * 0.8 + i + trip * 2) * 0.22 + (trip - 0.5) * 0.5; trails.print(fx + Math.sin(b.rot) * d + Math.cos(b.rot) * w, fz + Math.cos(b.rot) * d - Math.sin(b.rot) * w, b.rot + (trip ? Math.PI : 0), k % 2 ? 1 : -1, 0.62); }
    });
    for (let k = 0; k < 90; k++) { const a = k * 0.07; trails.print(20 + k * 0.36 + Math.sin(a) * 2, 24 - k * 0.12 + Math.cos(a * 1.7) * 2, -1.3 - Math.cos(a) * 0.3, k % 2 ? 0.45 : -0.45, 0.5, 0.09, 0.11); } // a fox
    trails.flush();
  };
  stampStory();

  return {
    trails, snow, fireworks, lampPos, tex, materials, star,
    reset() { trails.clear(); stampStory(); lamps.forEach((l) => { l.power = 0; }); shared.tree.value = 0; },
    update(dt, time, game, eye) {
      forest.userData.lod(eye);
      const flicker = (s) => 0.93 + 0.07 * Math.sin(time * 9.1 + s * 5) * Math.sin(time * 6.3 + s * 3);
      let sum = 0;
      lamps.forEach((l, i) => {
        l.power = damp(l.power, game.lit[i] ? 1 : 0, 1.5, dt);
        const zone = shared.zones.value[i] = damp(shared.zones.value[i], game.lit[i] ? 1 : 0, game.lit[i] ? 0.75 : 6, dt);
        const p = l.power * flicker(i); sum += l.power;
        shared.lampPower.value[i] = p;
        l.light.intensity = 17 * p; l.flame.uniforms.uPower.value = l.power > 0.02 ? 0.25 + 0.75 * p : 0; l.flame.uniforms.uLean.value = game.gust.level * Math.sin(time * 6 + i) * 0.7;
        l.glass.material.uniforms.uPower.value = p; l.glass.material.uniforms.uPulse.value = 0.8 + 0.3 * Math.sin(time * 1.6 + i);
        l.glow.material.color.lerpColors(cold, hot, l.power); l.glow.material.opacity = 0.34 + 0.12 * Math.sin(time * 1.6 + i) * (1 - l.power) + 0.3 * p; l.glow.scale.setScalar(1.1 + 3.6 * l.power);
        zoneMats[i].w.emissiveIntensity = 1.75 * smooth(0.1, 0.9, zone) + shared.tree.value * 0.25; zoneMats[i].b.emissiveIntensity = 5 * smooth(0.02, 0.5, zone); zoneMats[i].f.emissiveIntensity = 0.62 * zone;
      });
      ice.uniforms.uLamp.value = shared.lampPower.value[6];
      shared.aurora.value = damp(shared.aurora.value, 0.1 + 0.8 * (sum / 7) ** 1.3, 0.8, dt);
      brazierLight.intensity = 9 * flicker(9); brazierFlames.forEach((f, k) => { f.uniforms.uLean.value = Math.sin(time * 3 + k) * 0.25 + game.gust.level; });
      const t = shared.tree.value; treeLight.intensity = 44 * smooth(0.05, 1, t); treeLight.position.y = 5 + 4 * t;
      shareLights(dt, eye);
      star.rotation.y = time * 0.35; const st = smooth(0.7, 0.8, t); star.material.emissiveIntensity = 0.05 + 1.5 * st; starGlow.material.opacity = 0.5 * st;
      const g = 1 + game.gust.level * 9, a = game.gust.dir, d = snow.uniforms.uDrift.value;
      shared.wind.value.set(Math.cos(a) * (0.35 + game.gust.level * 1.6), Math.sin(a) * (0.35 + game.gust.level * 1.6));
      d.x += (0.25 + Math.cos(a) * 0.45 * g) * dt; d.z += (0.1 + Math.sin(a) * 0.45 * g) * dt; d.y -= (0.95 + game.gust.level * 1.3) * dt;
      trails.flush();
    },
  };
}

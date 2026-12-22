import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { Sound } from './audio.js';
import { Bot } from './bot.js';
import { buildColliders } from './colliders.js';
import { EYE, Game } from './game.js';
import { Hands } from './hands.js';
import { DOCK, LANTERNS, TREE, heightAt, onIce } from './layout.js';
import { planFences, planTrees } from './scatter.js';
import { Hud } from './hud.js';
import { clamp, damp, smooth } from './util.js';
import { buildWorld } from './world/index.js';

const canvas = document.querySelector('#view');
const params = new URLSearchParams(location.search);
const hud = new Hud();
const sound = new Sound();

const renderer = new THREE.WebGLRenderer({ canvas, powerPreference: 'high-performance' });
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.38;
renderer.shadowMap.enabled = true;
const maxRatio = Math.min(devicePixelRatio, 1.5);
let ratio = maxRatio;
renderer.setPixelRatio(ratio);

const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0x0b1120, 0.0135);
const camera = new THREE.PerspectiveCamera(70, 1, 0.08, 900);
scene.add(camera);

const v = (x) => ({ value: x });
const shared = {
  time: v(0), gust: v(0), wind: v(new THREE.Vector2(0.4, 0.2)), hand: v(new THREE.Vector3(0, -99, 0)), handPower: v(0),
  lampPower: v(new Array(7).fill(0)), zones: v(new Array(7).fill(0)), aurora: v(0.1), tree: v(0), flash: v(new THREE.Vector3()),
  moonDir: v(new THREE.Vector3(0.5, 0.5, -0.71).normalize()),
  vmFlame: v(new THREE.Vector3()), vmPower: v(1), vmAmbient: v(new THREE.Color()), vmUp: v(new THREE.Vector3(0, 1, 0)), vmKey: v(new THREE.Color()), vmKeyDir: v(new THREE.Vector3()),
};

const moon = new THREE.DirectionalLight(0xb4d0f4, 1.35);
moon.castShadow = true; moon.shadow.mapSize.set(2048, 2048); moon.shadow.bias = -0.0006; moon.shadow.normalBias = 0.05;
Object.assign(moon.shadow.camera, { left: -42, right: 42, top: 42, bottom: -42, near: 1, far: 190 });
moon.shadow.autoUpdate = false;
const ambient = new THREE.HemisphereLight(0x4d78a4, 0x2f4258, 1.05);
const handLight = new THREE.PointLight(0xffb066, 0, 20, 1.5);
handLight.castShadow = params.get('shadows') !== '0'; handLight.shadow.mapSize.set(512, 512); handLight.shadow.bias = -0.004; handLight.shadow.normalBias = 0.04; handLight.shadow.radius = 3; handLight.shadow.camera.near = 0.25;
scene.add(moon, moon.target, ambient, handLight);

const mark = (n) => performance.mark(n);
mark('plan');
const trees = planTrees(), fences = planFences();
const world = buildWorld(renderer, scene, shared, { trees, fences });
mark('hands');
const hands = new Hands(shared, world.tex.glow);
camera.add(hands.root);

const target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 2 });
const composer = new EffectComposer(renderer, target);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.42, 0.62, 0.9);
composer.addPass(bloom);
const grade = new ShaderPass({
  uniforms: { tDiffuse: v(null), uFrost: v(0), uTime: shared.time, uAspect: v(1), uFade: v(1) },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform float uFrost, uTime, uAspect, uFade; varying vec2 vUv;
    float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
    void main(){ vec2 p = vUv * 2. - 1.; vec3 c = texture2D(tDiffuse, vUv).rgb;
      if (uFrost > .004) { // ice creeps in from the edges as the flame fails
        vec2 q = p * vec2(uAspect, 1.); float r = 0., a = .5; vec2 k = q * 3.2; for (int i = 0; i < 5; i++) { r += a * (1. - abs(n(k) * 2. - 1.)); k = mat2(1.6, 1.2, -1.2, 1.6) * k; a *= .5; }
        float edge = max(abs(p.x), abs(p.y)) * .62 + length(p) * .3; float f = smoothstep(1.16 - uFrost * .4, 1.42 - uFrost * .28, edge + r * .42);
        c = mix(c, c * vec3(.62, .78, 1.) , uFrost * .5); c = mix(c, vec3(.15, .2, .3) * (.35 + r * r * 1.3), f * .82); }
      c *= 1. - .34 * smoothstep(.45, 1.5, length(p * vec2(.92, 1.)));
      gl_FragColor = vec4(c * uFade, 1.); }`,
});
composer.addPass(grade);
composer.addPass(new OutputPass());

function resize() {
  const w = innerWidth || 1, h = innerHeight || 1;
  camera.aspect = w / h; camera.fov = w / h < 1 ? 82 : 70; camera.updateProjectionMatrix();
  renderer.setPixelRatio(ratio); renderer.setSize(w, h, false); composer.setPixelRatio(ratio); composer.setSize(w, h);
  grade.uniforms.uAspect.value = w / h;
  world.snow.uniforms.uPx.value = world.fireworks.points.material.uniforms.uPx.value = h * ratio / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)));
}
addEventListener('resize', resize);
resize();

// ---- game state ------------------------------------------------------------
let state = 'menu'; // menu | playing | paused | finale | won
let endT = 0, frost = 0, chimeT = 2, nextRocket = 0, bot = null;
const endFrom = new THREE.Vector3(), endLook = new THREE.Vector3();
const game = new Game(buildColliders(trees, fences), { onEvent: handle });

function handle(name, d) {
  if (name === 'step') {
    const { x, z } = d, dock = x > DOCK.x0 && x < DOCK.x1 && z > DOCK.z0 && z < DOCK.z1, ice = !dock && onIce(x, z);
    if (!dock) world.trails.print(x, z, Math.atan2(-game.vel.x, -game.vel.z), d.side, ice ? 0.5 : 1);
    sound.step(d.run, dock ? 'wood' : ice ? 'ice' : 'snow');
  } else if (name === 'kindling') sound.kindle();
  else if (name === 'lit') {
    sound.lit(d.count);
    const left = LANTERNS.length - d.count;
    hud.toast(LANTERNS[d.index].name, left ? `${left} ${left === 1 ? 'lantern' : 'lanterns'} still dark` : 'All seven are burning. Carry the flame to the great tree.', left ? 3.4 : 7);
  } else if (name === 'gust') { if (d.count <= 2 && game.flame > 0) hud.toast('The wind is rising', 'Hold right mouse or Q to shelter your flame', 4.2); }
  else if (name === 'out') { sound.out(); hud.toast('Your flame went out', 'Go back to any burning lantern to light it again', 6); }
  else if (name === 'rekindle') { sound.rekindle(); hud.toast('Your flame is back', '', 2); }
  else if (name === 'tree') {
    state = 'finale'; endT = 0; nextRocket = 3.4; hud.playing(false); sound.lit(7); sound.midnight();
    endFrom.copy(camera.position); camera.getWorldDirection(endLook).multiplyScalar(6).add(endFrom);
    document.exitPointerLock?.();
  }
}

function begin() {
  sound.start();
  if (state !== 'paused') { game.reset(); world.reset(); shared.zones.value.fill(0); frost = 0; hud.toast('The village has gone dark', 'Carry the flame to all seven lanterns', 5.5); }
  state = 'playing'; hud.playing(true); hud.screen(null); keys.clear(); canvas.focus();
  lock();
}
function pause() { if (state !== 'playing') return; state = 'paused'; keys.clear(); mouse.use = mouse.shield = false; hud.screen('pause'); hud.playing(false); document.exitPointerLock?.(); sound.suspend(); }
function toMenu() { state = 'menu'; game.reset(); world.reset(); shared.zones.value.fill(0); hud.playing(false); hud.screen('menu'); }
hud.on('play', begin); hud.on('resume', begin); hud.on('again', () => { state = 'menu'; begin(); }); hud.on('quit', () => { toMenu(); });
hud.on('mute', () => { sound.setMuted(!sound.muted); hud.muted(sound.muted); });

// ---- input -----------------------------------------------------------------
const keys = new Set(), mouse = { use: false, shield: false, drag: false, x: 0, y: 0 };
const lock = () => { if (!bot && !document.pointerLockElement) canvas.requestPointerLock?.()?.catch?.(() => {}); }; // if refused, dragging still looks around
const GAME_KEYS = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ShiftLeft', 'ShiftRight', 'KeyE', 'KeyQ', 'Space']);
addEventListener('keydown', (e) => {
  if (e.code === 'KeyM' && !e.repeat) { sound.setMuted(!sound.muted); hud.muted(sound.muted); }
  if (e.code === 'Escape' || e.code === 'KeyP') { if (state === 'playing') pause(); return; }
  if (state === 'playing' && GAME_KEYS.has(e.code)) { keys.add(e.code); e.preventDefault(); }
});
addEventListener('keyup', (e) => keys.delete(e.code));
addEventListener('blur', () => { keys.clear(); mouse.use = mouse.shield = false; });
document.addEventListener('visibilitychange', () => { if (document.hidden && !bot) pause(); });
let hadLock = false;
document.addEventListener('pointerlockchange', () => { if (document.pointerLockElement) hadLock = true; else if (hadLock) { hadLock = false; pause(); } });
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
canvas.addEventListener('mousedown', (e) => {
  if (state !== 'playing') return;
  if (e.button === 2) mouse.shield = true; else if (e.button === 0) { mouse.drag = mouse.use = true; mouse.x = e.clientX; mouse.y = e.clientY; }
  lock();
});
addEventListener('mouseup', (e) => { if (e.button === 2) mouse.shield = false; else { mouse.use = mouse.drag = false; } });
addEventListener('mousemove', (e) => {
  if (state !== 'playing' || (!document.pointerLockElement && !mouse.drag)) return;
  const held = !!document.pointerLockElement, k = held ? 0.0021 : 0.0042, dx = held ? e.movementX : e.clientX - mouse.x, dy = held ? e.movementY : e.clientY - mouse.y;
  mouse.x = e.clientX; mouse.y = e.clientY;
  game.yaw -= clamp(dx, -160, 160) * k; game.pitch = clamp(game.pitch - clamp(dy, -160, 160) * k, -1.35, 1.35);
});
const down = (...c) => c.some((k) => keys.has(k));
function readInput() {
  const i = game.input;
  i.x = (down('KeyD', 'ArrowRight') ? 1 : 0) - (down('KeyA', 'ArrowLeft') ? 1 : 0); i.z = (down('KeyS', 'ArrowDown') ? 1 : 0) - (down('KeyW', 'ArrowUp') ? 1 : 0);
  i.run = down('ShiftLeft', 'ShiftRight'); i.shield = mouse.shield || down('KeyQ'); i.use = mouse.use || down('KeyE', 'Space');
}

// ---- frame -----------------------------------------------------------------
const tmp = new THREE.Vector3(), look = new THREE.Vector3(), normalM = new THREE.Matrix3(), shadowAt = new THREE.Vector3(1e9, 0, 0);
const FIREWORKS = [[1, 0.42, 0.16], [0.35, 0.75, 1], [1, 0.8, 0.35], [0.45, 1, 0.6], [1, 0.35, 0.5]];

function placeCamera(dt, t) {
  if (state === 'menu') {
    camera.position.set(3.4 + Math.sin(t * 0.07) * 0.8, heightAt(3.4, 60) + 1.9, 60.2); camera.lookAt(look.set(-0.9 + Math.sin(t * 0.05) * 1.2, 3.3, 40));
  } else if (state === 'finale' || state === 'won') {
    // Step back from the tree, circle inside the ring of poles to the south road,
    // then draw back down the road: that corridor is clear of buildings.
    const turn = smooth(1.2, 8.5, endT), back = smooth(6.5, 17, endT), a0 = Math.atan2(endFrom.x - TREE.x, endFrom.z - TREE.z);
    const a = a0 * (1 - turn) + Math.sin(Math.max(0, endT - 17) * 0.12) * 0.045 * back, r0 = Math.hypot(endFrom.x - TREE.x, endFrom.z - TREE.z);
    const r = r0 + (11.2 - r0) * smooth(0, 3, endT) + back * 12.8, y = endFrom.y + smooth(0, 5, endT) * 0.9 + back * 2.6;
    camera.position.set(TREE.x + Math.sin(a) * r, y, TREE.z + Math.cos(a) * r);
    camera.lookAt(look.lerpVectors(endLook, tmp.set(TREE.x, 6.9 + back * 0.6, TREE.z), smooth(0, 2.4, endT)));
  } else {
    const walk = clamp(game.speed / 3), ph = game.stride * 4.03;
    camera.position.set(game.pos.x, game.pos.y + EYE + Math.abs(Math.sin(ph / 2)) * 0.05 * walk, game.pos.z);
    camera.rotation.set(game.pitch, game.yaw, Math.sin(ph / 2) * 0.0035 * walk + game.gust.level * Math.sin(t * 5) * 0.004, 'YXZ');
  }
  camera.updateMatrixWorld();
}

function advance(dt) {
  const t = shared.time.value += dt;
  if (state === 'playing') { if (bot) bot.update(dt); else readInput(); game.update(dt); }
  if (state === 'finale' || state === 'won') {
    endT += dt; shared.tree.value = smooth(0.6, 8, endT) ** 0.9;
    game.gust.level = damp(game.gust.level, 0, 1, dt);
    if (endT > nextRocket) { nextRocket = endT + (endT < 14 ? 0.55 : 1.5) + Math.random() * 0.8; const a = Math.random() * 6.28, r = 16 + Math.random() * 26; camera.getWorldDirection(look); world.fireworks.launch(look.x * 34 + Math.cos(a) * r, 24 + Math.random() * 13, look.z * 34 + Math.sin(a) * r, FIREWORKS[Math.floor(Math.random() * 5)], 7 + Math.random() * 6); }
    if (state === 'finale' && endT > 15) { state = 'won'; hud.win(game); hud.screen('win'); }
  }
  shared.gust.value = game.gust.level;
  world.fireworks.update(() => sound.boom());
  placeCamera(dt, t);
  const holding = state === 'playing' || state === 'paused';
  hands.root.visible = holding || (state === 'finale' && endT < 0.5);
  if (state !== 'paused') hands.update(dt, game, t, camera.aspect);
  // the carried flame lights the world
  hands.flameSpot.getWorldPosition(tmp);
  const power = holding ? hands.power : 0;
  shared.hand.value.copy(tmp); shared.handPower.value = power;
  camera.getWorldDirection(look); handLight.position.copy(tmp).addScaledVector(look, 0.22).y += 0.12; handLight.intensity = 9.5 * power;
  shared.vmFlame.value.copy(tmp).applyMatrix4(camera.matrixWorldInverse);
  normalM.setFromMatrix4(camera.matrixWorldInverse);
  shared.vmUp.value.set(0, 1, 0).applyMatrix3(normalM); shared.vmKeyDir.value.copy(shared.moonDir.value).applyMatrix3(normalM);
  let near = 0; world.lampPos.forEach((p, i) => { near += shared.lampPower.value[i] / (1 + p.distanceToSquared(camera.position) * 0.09); });
  shared.vmAmbient.value.setRGB(0.05 + near * 0.3, 0.07 + near * 0.15, 0.125 + near * 0.05); shared.vmKey.value.setRGB(0.1, 0.135, 0.22);
  world.update(dt, t, game, camera.position);
  const fl = shared.flash.value; ambient.color.setRGB(0.074 + fl.x * 0.12, 0.188 + fl.y * 0.12, 0.371 + fl.z * 0.12);
  // moon shadows only need redrawing when the view has moved on
  if (shadowAt.distanceToSquared(camera.position) > 16) {
    shadowAt.copy(camera.position); moon.target.position.set(Math.round(camera.position.x), 0, Math.round(camera.position.z)); moon.position.copy(moon.target.position).addScaledVector(shared.moonDir.value, 95); moon.target.updateMatrixWorld(); moon.shadow.needsUpdate = true;
  }
  frost = damp(frost, holding ? smooth(0.32, 0, game.flame) : 0, 1.6, dt); grade.uniforms.uFrost.value = frost;
  bloom.strength = 0.42 - shared.tree.value * 0.14; renderer.toneMappingExposure = 1.38 - shared.tree.value * 0.22;
  // a dark lantern calls out softly from its direction
  if (state === 'playing') {
    chimeT -= dt;
    if (chimeT < 0) {
      chimeT = 3.6; let best = null, bd = 34;
      LANTERNS.forEach((l, i) => { const d = Math.hypot(l.x - game.pos.x, l.z - game.pos.z); if (!game.lit[i] && d < bd) { bd = d; best = l; } });
      if (best) { const a = Math.atan2(-(best.x - game.pos.x), -(best.z - game.pos.z)) - game.yaw; sound.chime(-Math.sin(a), 1 - bd / 34); }
    }
    hud.update(game);
  }
  sound.update(dt, { gust: game.gust.level, shield: game.shield, fire: state === 'menu' ? 0.7 : power, lit: game.litCount, finale: state === 'finale' || state === 'won' });
}

// Trade resolution for smoothness if this machine needs it.
let slow = 0, fast = 0;
function adapt(ms) {
  slow = ms > 18.5 ? slow + 1 : Math.max(0, slow - 2); fast = ms < 14 ? fast + 1 : 0;
  if (slow > 50 && ratio > 0.7) { ratio = Math.max(0.7, ratio - 0.2); slow = fast = 0; resize(); }
  else if (fast > 900 && ratio < maxRatio) { ratio = Math.min(maxRatio, ratio + 0.1); fast = 0; resize(); }
}

const timer = new THREE.Timer(); timer.connect(document);
let manual = false;
function frame() {
  timer.update(); if (manual) return;
  const d = timer.getDelta(); if (document.visibilityState === 'visible' && d < 0.2) adapt(d * 1000);
  if (state !== 'paused') advance(Math.min(d, 1 / 20));
  composer.render();
}

if (import.meta.env.DEV) { // hooks for the visual playtest
  if (params.has('bot')) bot = new Bot(game);
  window.__game = { game, shared, scene, camera, renderer, composer, world, hands, sound, begin, get state() { return state; }, get ratio() { return ratio; }, setBot(on) { bot = on ? new Bot(game) : null; }, manual(on) { manual = on; }, step(sec, dt = 1 / 60) { for (let k = 0; k < sec / dt; k++) advance(dt); composer.render(); }, bot: () => bot };
}

mark('compile');
await renderer.compileAsync(scene, camera).catch(() => {});
mark('first frame');
placeCamera(0, 0); advance(1 / 60); composer.render(); // first draw while the cover is still up
renderer.setAnimationLoop(frame);
mark('ready');
hud.ready();

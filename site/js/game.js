import * as THREE from 'three';
import { PRODUCTS, SPOTS, CARTS, MAT, makeCart, makeScrubber } from './models.js';
import { GI, lit } from './assets.js';
import { buildWorld, W, D, QLANES, EXITS, DOORS, gapAt, COLS, SEGS, CZ, ROUTE, ZONES, STAFF, RAMPS, RD, solids } from './world.js';
import { Crowd, buildPosts } from './crowd.js';
import { FX, makePost } from './fx.js';
import * as snd from './audio.js';

const $ = i => document.getElementById(i), R = Math.random, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const wrap = a => { a = (a + Math.PI) % (Math.PI * 2); return (a < 0 ? a + Math.PI * 2 : a) - Math.PI; };
const shuffle = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const touch = matchMedia('(pointer:coarse)').matches; document.body.classList.toggle('touch', touch);
const ROUND = 240, RIM = 12, SF = touch ? 0.64 : 0.88, AID = touch ? 1 : 0.88, V = new THREE.Vector3(), M = new THREE.Matrix4(), QI = new THREE.Quaternion(), ONE = new THREE.Vector3(1, 1, 1);

// ───────── Sauvegarde ─────────
let save = { bank: 0, best: 0, cart: 0, muted: false };
try { save = { ...save, ...JSON.parse(localStorage.getItem('derniere-caisse') || '{}') }; } catch { }
if (!save.unl) save.unl = CARTS.filter(c => save.bank >= (c.old || 0)).map(c => c.id); const locked = c => save.bank < c.need && !save.unl.includes(c.id);
const store = () => { try { localStorage.setItem('derniere-caisse', JSON.stringify(save)); } catch { } };

// ───────── Rendu ─────────
const renderer = new THREE.WebGLRenderer({ canvas: $('c'), antialias: false, powerPreference: 'high-performance' });
renderer.toneMapping = THREE.NeutralToneMapping; renderer.toneMappingExposure = 1.0;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(55, 1, 0.15, 330);

// vignettes des produits, tirées des vrais modèles
{
  const s = new THREE.Scene(), cam = new THREE.PerspectiveCamera(30, 1, 0.1, 10); cam.position.set(0.9, 0.95, 1.9); cam.lookAt(0, 0, 0);
  s.add(new THREE.HemisphereLight('#fff', '#a79ad0', 2.4)); const l = new THREE.DirectionalLight('#fff', 2.6); l.position.set(2, 3, 2); s.add(l);
  const iconM = new THREE.MeshPhysicalMaterial({ map: MAT.pack.map, vertexColors: true, roughness: 0.45, clearcoat: 0.4 }); renderer.setPixelRatio(1); renderer.setSize(128, 128, false); renderer.setClearColor(0, 0);
  for (const p of PRODUCTS) { const m = new THREE.Mesh(p.geometry, iconM); if (p.id === 'telephone') m.scale.setScalar(1.7); s.add(m); renderer.render(s, cam); p.icon = renderer.domElement.toDataURL(); p.img = new Image(); p.img.src = p.icon; s.remove(m); }
}
// vigiles : un à trois par sortie selon sa largeur, en quinconce devant les caisses
let gq = 0; const GPOST = EXITS.flatMap(e => Array.from({ length: e.g }, (_, i) => ({ m: gq++ % 5 < 3 ? 14 : 15, x: e.x + (e.g === 1 ? e.w * 0.24 : ((i + 0.5) / e.g - 0.5) * e.w * 0.95), z: CZ + (i % 2 ? 2.2 : -3.4) })));
const lights = await buildWorld(scene, renderer, touch), fx = new FX(scene), post = makePost(renderer, scene, camera), crowd = await Crowd.create(scene, touch ? 80 : 160, STAFF, buildPosts(COLS, SEGS, CZ, QLANES), GPOST);

// qualité adaptative : on part haut, on baisse seulement si ça rame
let quality = touch ? 1 : 2, fpsAcc = 0, fpsN = 0;
function resize() {
  const w = innerWidth, h = innerHeight, pr = Math.min(devicePixelRatio, [0.9, 1.5, 2][quality]);
  renderer.setPixelRatio(pr); renderer.setSize(w, h, false); post.comp.setPixelRatio(pr); post.comp.setSize(w, h);
  post.ao.enabled = quality > 1; post.grade.uniforms.asp.value = w / h; camera.aspect = w / h; camera.updateProjectionMatrix();
  lights.refl.visible = quality > 0; const r = [256, 512, 1024][quality]; lights.refl.getRenderTarget().setSize(r, r);
  const s = quality ? 2048 : 1024; if (lights.sun.shadow.mapSize.x !== s) { lights.sun.shadow.mapSize.set(s, s); lights.sun.shadow.map?.dispose(); lights.sun.shadow.map = null; }
}
addEventListener('resize', resize); resize();

// ───────── Entrées ─────────
const keys = {}, input = { steer: 0, gas: 0, drift: false, boost: false };
addEventListener('keydown', e => {
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
  if (e.repeat) return; keys[e.code] = 1;
  if (e.code === 'Escape' || e.code === 'KeyP') togglePause();
  if (state === 'menu' && e.code === 'ArrowLeft') choose(-1); if (state === 'menu' && e.code === 'ArrowRight') choose(1);
  if (e.code === 'Enter' && document.activeElement?.tagName !== 'BUTTON') { if (state === 'menu') $('play').click(); else if (state === 'end') $('again').click(); }
});
addEventListener('keyup', e => { keys[e.code] = 0; });
addEventListener('blur', () => { for (const k in keys) keys[k] = 0; if (state === 'play') togglePause(true); });
document.addEventListener('visibilitychange', () => { if (document.hidden && state === 'play') togglePause(true); });
const stick = { id: null, x: 0, y: 0, ox: 0, oy: 0 };
$('pad').addEventListener('pointerdown', e => { stick.id = e.pointerId; $('pad').setPointerCapture(e.pointerId); stick.ox = e.clientX; stick.oy = e.clientY; stick.x = stick.y = 0; $('stick').style.cssText = `display:block;left:${e.clientX}px;top:${e.clientY}px`; });
$('pad').addEventListener('pointermove', e => { if (e.pointerId !== stick.id) return; const dx = e.clientX - stick.ox, dy = e.clientY - stick.oy, l = Math.hypot(dx, dy), k = l > 60 ? 60 / l : 1; stick.x = dx * k / 60; stick.y = dy * k / 60; $('knob').style.transform = `translate(${dx * k}px,${dy * k}px)`; });
for (const n of ['pointerup', 'pointercancel']) $('pad').addEventListener(n, e => { if (e.pointerId === stick.id) { stick.id = null; stick.x = stick.y = 0; $('stick').style.display = 'none'; $('knob').style.transform = ''; } });
const held = {}; for (const b of ['bDrift', 'bBoost', 'bJump']) { $(b).addEventListener('pointerdown', e => { e.preventDefault(); $(b).setPointerCapture(e.pointerId); held[b] = 1; }); for (const n of ['pointerup', 'pointercancel']) $(b).addEventListener(n, () => { held[b] = 0; }); }
addEventListener('contextmenu', e => e.preventDefault());
function readInput() {
  let s = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0), g = (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0);
  let d = keys.ShiftLeft || keys.ShiftRight, b = keys.KeyE || keys.ControlRight || keys.Numpad0, j = keys.Space;
  if (touch) { g = 1; if (stick.id !== null) { s = Math.sign(stick.x) * Math.pow(Math.abs(stick.x), 1.5); if (stick.y > 0.7 && Math.abs(stick.x) < 0.6) g = -1; } d = held.bDrift; b = held.bBoost; j = held.bJump; }
  for (const p of navigator.getGamepads?.() || []) if (p?.connected) { const ax = p.axes[0]; if (Math.abs(ax) > 0.15) s = ax; const t = (p.buttons[7]?.value || 0) - (p.buttons[6]?.value || 0); if (Math.abs(t) > 0.1) g = t; if (p.buttons[12]?.pressed) g = 1; if (p.buttons[13]?.pressed) g = -1; if (p.buttons[0]?.pressed) j = 1; if (p.buttons[5]?.pressed || p.buttons[1]?.pressed) d = 1; if (p.buttons[2]?.pressed || p.buttons[4]?.pressed) b = 1; }
  input.steer = s; input.gas = g; input.drift = !!d; input.boost = !!b; input.jump = !!j;
}

// ───────── État ─────────
let state = 'menu', time = ROUND, clock = 0, freeze = 0, slow = 0, shake = 0, fovKick = 0, dark = 0, tubesOff = 0, countT = 0, countN = 0;
const RARE = ['tele', 'telephone', 'robot']; let rares = [], plan3 = [], carts = [], items = [], me = null, robot = null, chaos = 0, alert = 0, seen = 0, knocked = 0, hits = 0, lostN = 0, jumps = 0, dodges = 0, downs = 0, near = 0, chain = 0, chainT = 0, tk = null, kick = 0, endT = 0, result = null;
const cam = { p: new THREE.Vector3(0, 7, 20), t: new THREE.Vector3(), h: Math.PI };

const beamT = new THREE.CanvasTexture((() => { const c = document.createElement('canvas'); c.width = 4; c.height = 64; const g = c.getContext('2d'), k = g.createLinearGradient(0, 0, 0, 64); k.addColorStop(0, '#fff'); k.addColorStop(1, '#000'); g.fillStyle = k; g.fillRect(0, 0, 4, 64); return c; })()); beamT.colorSpace = THREE.SRGBColorSpace;
const beamG = new THREE.CylinderGeometry(0.45, 0.8, 4.2, 24, 1, true).translate(0, 2.1, 0); { const y = beamG.attributes.position, a = new Float32Array(y.count * 3); for (let i = 0; i < y.count; i++) a.fill(y.getY(i) > 2 ? 0 : 1, i * 3, i * 3 + 3); beamG.setAttribute('color', new THREE.BufferAttribute(a, 3)); }
const beams = new THREE.InstancedMesh(beamG, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, opacity: 0.3, fog: false }), 40); beams.frustumCulled = false; beams.count = 0; beams.userData.noAO = 1; scene.add(beams);
const discs = new THREE.InstancedMesh(new THREE.RingGeometry(0.86, 0.93, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ toneMapped: false, transparent: true, opacity: 0.9, depthWrite: false }), 60); discs.frustumCulled = false; discs.renderOrder = 3; discs.count = 0; discs.userData.noAO = 1; scene.add(discs);
const pins = new THREE.InstancedMesh(new THREE.LatheGeometry([[0, -0.28], [0.03, -0.24], [0.17, 0.08], [0.21, 0.2], [0.19, 0.32], [0.11, 0.41], [0, 0.43]].map(q => new THREE.Vector2(...q)), 28), new THREE.MeshPhysicalMaterial({ roughness: 0.25, clearcoat: 1, emissive: '#e03414', emissiveIntensity: 0.55 }), 40); pins.frustumCulled = false; pins.count = 0; pins.castShadow = true; scene.add(pins);
const BEAM = new THREE.Vector3(1.9, 2.25, 1.9);
const blobT = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), k = g.createRadialGradient(32, 32, 4, 32, 32, 32); k.addColorStop(0, 'rgba(24,15,10,.62)'); k.addColorStop(1, 'rgba(24,15,10,0)'); g.fillStyle = k; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
const playerRing = new THREE.Mesh(new THREE.RingGeometry(1.12, 1.16, 64).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 1.5, 1.2), transparent: true, opacity: 0.55, toneMapped: false, depthWrite: false })); playerRing.renderOrder = 3; playerRing.userData.noAO = 1; scene.add(playerRing);

// flèche au sol : l'objet rare le plus proche, ou la sortie quand il faut filer
const guide = new THREE.Mesh(new THREE.ShapeGeometry((() => { const q = new THREE.Shape(); q.moveTo(0, 0.42); q.lineTo(0.36, -0.1); q.lineTo(0, 0.06); q.lineTo(-0.36, -0.1); return q; })()).rotateX(-Math.PI / 2).rotateY(Math.PI), new THREE.MeshBasicMaterial({ color: new THREE.Color('#ff4a1f').multiplyScalar(1.15), toneMapped: false, transparent: true, opacity: 0.95, depthWrite: false })); guide.renderOrder = 4; guide.userData.noAO = 1; guide.visible = false; scene.add(guide); let guideT = 0, guideA = 0;
function makeEntity(id, color, name, ai) {
  const def = CARTS.find(c => c.id === id), v = makeCart(id, color); scene.add(v.root);
  const blob = new THREE.Mesh(new THREE.PlaneGeometry(2.3, 2.9).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: blobT, transparent: true, depthWrite: false })); blob.position.y = 0.015; blob.renderOrder = 2; blob.userData.noAO = 1; v.root.add(blob);
  return { def, v, color, name, ai, x: 0, z: 0, h: Math.PI, vx: 0, vz: 0, spin: 0, items: [], drift: false, charge: 0, lvl: 0, boost: 0, cd: 0, stun: 0, inv: 0, scan: 0, scanN: 0, out: false, done: false, roll: 0, pitch: 0, sq: 0, sqv: 0, hop: 0, hopv: 0, air: 0, flip: 0, nos: ai ? 0.5 : 0.35, gr: 0, onR: null, wreck: 0, tum: 0, fdir: 0, jcd: 0, passed: 0, wob: 0, skd: 0, need: [], r: 0.78, stuck: 0, rev: 0, plan: 0, path: null, goal: null, hunt: 0, nerve: 0.5, grace: 0, rareT: 0, exP: R() * 26, tag: null, total: 0, quit: 60 + R() * 60 };
}
const load = c => c.items.length / c.def.cap, mass = c => c.def.mass * (1 + load(c) * 0.8);
const val = i => PRODUCTS[i.type].price, cartVal = c => c.items.reduce((a, i) => a + val(i), 0);

function spawnItem(type, x, z, st = 'stand') {
  const lux = PRODUCTS[type].lux, m = new THREE.Mesh(PRODUCTS[type].geometry, lux ? MAT.lac : MAT.food); m.castShadow = true; scene.add(m);
  const it = { type, lux, m, st, life: 0, tag: null, c: null, i: 0, x, y: 0.85, z, vx: 0, vy: 0, vz: 0, lock: 0, ph: R() * 6, from: null, k: 0, name: PRODUCTS[type].id }; items.push(it); return it;
}
function clearRound() {
  for (const c of carts) { scene.remove(c.v.root); c.tag?.remove(); } for (const i of items) { scene.remove(i.m); i.m.removeFromParent(); i.tag?.remove(); }
  robot = null;  carts = []; items = []; fx.reset(); for (const q of SPOTS) q.it = null; lights.beacon.intensity = 0; $('pops').replaceChildren();
}
function props() {
  const C = ['#ffffff', '#ffd9c8', '#d8f0e6', '#ffeec2'];
  [[-64, -58], [64, -58], [-64, -4], [64, -4], [-27, -35], [27, 21], [-41, 21], [41, -35], [-55, -7], [55, -7], [0, -60], [-8, 60], [8, 60]].forEach(([x, z], i) => fx.pyramid(x, z, C[i % 4]));
  for (const [x, z] of [[-100, -63], [-86, -17], [-100, 16], [-86, 20]]) fx.heap(x, z, 3, '#ffffff', 5);
  for (const [x, z] of [[100, 48], [85, 48], [115, 48], [85, 24]]) fx.heap(x, z, 4, '#ffffff', 4);
  for (const [x, z] of [[62, 10], [-62, 10], [-20, -35], [20, -7], [100, -62], [-34, 21], [48, -35], [112, 20], [-62, -46], [62, 46]]) for (const [a, b, y] of [[-0.5, 0, 0.41], [0.5, 0.05, 0.41], [0.02, 0, 1.23]]) fx.debris(2, x + a, y, z + b, '#ffffff');
}
function newRound() {
  clearRound(); props(); time = ROUND; dark = 0; tubesOff = 0; hits = lostN = 0; result = null; endT = 0; freeze = slow = 0; lights.tubes.forEach(t => t.visible = true);
  const def = CARTS[save.cart]; me = makeEntity(def.id, def.color, 'Toi', false); me.x = -2; carts.push(me);
  const riv = shuffle([['classique', '#2f5d56', 'Gégé', 0.75], ['panier', '#c98f33', 'Kiki', 0.5], ['mamie', '#6e3b5e', 'Mamie Jo', 0.95], ['bolide', '#e2a22b', 'Junior', 0.8], ['classique', '#3c5f7d', 'Momo', 0.6], ['panier', '#8f2a22', 'Tonton', 0.85], ['mamie', '#4d7a3a', 'Huguette', 0.7]].filter(q => q[1] !== def.color)).slice(0, 5);
  riv.forEach(([id, col, n, nerve], i) => { const c = makeEntity(id, col, n, true); c.x = [-14, -10, -6, 2, 6][i] + 2; c.nerve = nerve; carts.push(c); });
  for (const c of carts) { c.z = 57; c.h = Math.PI; if (c.ai) { c.goalN = 12 + Math.floor(R() * 12); const t = c.tag = document.createElement('div'); t.className = 'tag'; const b = document.createElement('b'); b.textContent = c.name; t.append(b, document.createElement('span')); t.style.setProperty('--c', c.color); $('pops').append(t); } place(c, 0.016); }
  for (const q of SPOTS) q.it = spawnItem(q.type, q.x, q.z);
  crowd.spawn();
  chaos = alert = seen = knocked = 0; rares = []; { const [A, B, C] = RARE.map(n => PRODUCTS.findIndex(q => q.id === n)); const L = shuffle([A, B, [A, B, C, C][Math.floor(R() * 4)]]); plan3 = L.map((t, i) => ({ t, at: [9, 72, 132][i] + R() * 12 })); } hud(true);
  cam.h = Math.PI; startRobot(); state = 'count'; countT = 0; countN = 4; show('hud');
}

// ───────── Navigation des rivaux ─────────
const GW = W * 2, GD = D * 2, blocked = new Uint8Array(GW * GD);
for (let j = 0; j < GD; j++) for (let i = 0; i < GW; i++) { const x = i - W + 0.5, z = j - D + 0.5; blocked[j * GW + i] = (z > D - 0.7 || Math.abs(x) > W - 1.2 || solids.some(s => x > s.x0 - 0.8 && x < s.x1 + 0.8 && z > s.z0 - 0.8 && z < s.z1 + 0.8)) ? 1 : 0; }
const walls = blocked.slice(), open_ = (x, z) => { const i = Math.floor(x + W), j = Math.floor(z + D); return i >= 0 && j >= 0 && i < GW && j < GD && !walls[j * GW + i]; };
for (let j = 0; j < GD; j++) for (let i = 0; i < GW; i++) for (const q of RAMPS) { const dx = i - W + 0.5 - q.x, dz = j - D + 0.5 - q.z; if (Math.abs(dx * q.k - dz * q.s) < RD[0] / 2 + 0.9 && Math.abs(dx * q.s + dz * q.k) < RD[1] / 2 + 0.7) blocked[j * GW + i] = 1; }
const cell = (x, z) => { let i = clamp(Math.floor(x + W), 0, GW - 1), j = clamp(Math.floor(z + D), 0, GD - 1); if (blocked[j * GW + i]) { let b = 1e9, k = j * GW + i; for (let a = -2; a <= 2; a++) for (let c = -2; c <= 2; c++) { const I = i + a, J = j + c; if (I < 0 || J < 0 || I >= GW || J >= GD || blocked[J * GW + I]) continue; const d = (I - W + 0.5 - x) ** 2 + (J - D + 0.5 - z) ** 2; if (d < b) { b = d; k = J * GW + I; } } return k; } return j * GW + i; };
const free = (x, z) => { const i = Math.floor(x + W), j = Math.floor(z + D); return i >= 0 && j >= 0 && i < GW && j < GD && !blocked[j * GW + i]; };
const memo = new Map();
function flood(x, z) { const id = cell(x, z), old = memo.get(id); if (old) return old; const d = new Int16Array(GW * GD).fill(-1), q = [cell(x, z)]; d[q[0]] = 0; for (let k = 0; k < q.length; k++) { const n = q[k]; for (const s of [1, -1, GW, -GW]) { const m = n + s; if (m >= 0 && m < d.length && d[m] < 0 && !blocked[m]) { d[m] = d[n] + 1; q.push(m); } } } if (memo.size > 420) memo.delete(memo.keys().next().value); memo.set(id, d); return d; }
function clear(x0, z0, x1, z1) { const n = Math.ceil(Math.hypot(x1 - x0, z1 - z0) / 0.5); for (let i = 1; i <= n; i++) if (!free(x0 + (x1 - x0) * i / n, z0 + (z1 - z0) * i / n)) return false; return true; }
function steerPoint(c, gx, gz) {
  if (clear(c.x, c.z, gx, gz)) return [gx, gz];
  const f = flood(gx, gz); let n = cell(c.x, c.z), best = null;
  for (let k = 0; k < 40; k++) { let m = n, b = f[n] < 0 ? 1e9 : f[n]; for (const s of [1, -1, GW, -GW]) if (f[n + s] >= 0 && f[n + s] < b) { b = f[n + s]; m = n + s; } if (m === n) break; n = m; const x = n % GW - W + 0.5, z = Math.floor(n / GW) - D + 0.5; if (k > 0 && !clear(c.x, c.z, x, z)) break; best = [x, z]; }
  return best || [gx, gz];
}
const rareOf = c => c.items.find(i => i.lux), inCart = c => c.items.some(i => i.lux);
function think(c, dt) {
  c.plan -= dt; c.hunt -= dt;
  if (c.plan <= 0) {
    c.plan = 0.22 + R() * 0.15; const f = flood(c.x, c.z), at = (x, z) => { const d = f[cell(x, z)]; return d < 0 ? 999 : d; };
    const rare = rareOf(c), ex = EXITS.reduce((a, e) => { const k = at(e.x, D - 2) + e.g * 5 + carts.filter(o => o !== c && !o.out && Math.abs(o.x - e.x) < e.w / 2 && o.z > CZ - 8).length * 8 + (e.x * 7 + c.exP * 31) % 26; return k < a.k ? { k, e } : a; }, { k: 1e9, e: EXITS[2] }).e;
    if (rare && !c.rareT) c.rareT = clock + 26 + R() * 16; if (!rare) c.rareT = 0;
    const leave = time < at(ex.x, D - 2) * 0.1 / SF + 18 + c.nerve * 5 || (rare ? clock > c.rareT : c.items.length >= c.goalN && time < c.quit) || c.items.length >= c.def.cap && time < 95 + c.nerve * 60;
    if (rare && leave && !c.said) { c.said = 1; announce(`${c.name} file vers la sortie avec : ${PRODUCTS[rare.type].name} !`); }
    let g = null;
    if (leave && c.items.length) g = { x: ex.x, z: D - 2, w: ex.w, k: 'out' };
    else {
      let b = 1e9; for (const i of items) if ((i.st === 'stand' || i.st === 'floor') && i.lock <= 0 && (i.lux || c.items.length < c.def.cap)) { const d = at(i.x, i.z) - (i.lux && c.nerve > 0.55 ? 34 + c.nerve * 60 : 0) + (i.y > 3 ? 20 : 0); if (d < b) { b = d; g = { x: i.x, z: i.z, k: 'item' }; } }
      if (!g) { if (!c.roam || at(...c.roam) < 3) { const q = SPOTS[Math.floor(R() * SPOTS.length)]; c.roam = [q.x, q.z]; } g = { x: c.roam[0], z: c.roam[1], k: 'item' }; }
    }
    if (c.hunt <= 0 && c.hunt > -9 - (1 - c.nerve) * 14) { } else if (g.k !== 'out' || c.nerve > 0.7) {
      let b = null, bs = 0; for (const o of carts) if (o !== c && !o.out && o.inv <= 0 && o.grace < clock && o.items.length) { const L = rareOf(o), d = Math.hypot(o.x - c.x, o.z - c.z); if (d > (L ? 120 : 34) || (!L && !clear(c.x, c.z, o.x, o.z))) continue; if (carts.filter(q => q !== c && q.hunt > 0 && q.prey === o).length >= (L ? 2 : 1)) continue; const s = (L ? 6 - d * 0.03 : Math.min(3, cartVal(o) / 45) + o.items.length * 0.08 - d * 0.09) * (0.6 + c.nerve * 0.6) + R(); if (s > 2.4 && s > bs) { bs = s; b = o; } }
      if (b) { c.hunt = rareOf(b) ? 7 : 3.6; c.prey = b; }
    }
    if (c.hunt > 0 && c.prey && !c.prey.out && c.prey.items.length) { const l = clamp(Math.hypot(c.prey.x - c.x, c.prey.z - c.z) / 22, 0, 0.8); g = { x: c.prey.x + c.prey.vx * l, z: c.prey.z + c.prey.vz * l, k: 'hunt' }; }
    c.goal = g; const near = g.k === 'out' && c.z > CZ - 3 && Math.abs(c.x - g.x) < g.w / 2 + 0.4; c.path = near ? [clamp(c.x, g.x - g.w / 2 + 1.1, g.x + g.w / 2 - 1.1), D + 7] : steerPoint(c, g.x, g.z);
  }
  const [px, pz] = c.path, dx = px - c.x, dz = pz - c.z, d = Math.hypot(dx, dz), a = wrap(Math.atan2(dx, dz) - c.h), sp = Math.hypot(c.vx, c.vz);
  const u = { steer: clamp(-a * 2.4, -1, 1), gas: 1, drift: false, boost: false, jump: false };
  if ((c.jt = (c.jt || 0) - dt) <= 0 && c.jcd <= 0) for (const o of carts) if (o !== c && !o.out && o !== c.prey) { const ox = c.x - o.x, oz = c.z - o.z, l = Math.hypot(ox, oz), ov = Math.hypot(o.vx, o.vz); if (l < ov * 0.46 && l > 2 && ov > 9 && (o.vx * ox + o.vz * oz) / (ov * l) > 0.88) { c.jt = 0.8; if (R() < 0.2 + c.nerve * 0.3) u.jump = true; } }
  if (Math.abs(a) > 1.1 && sp > 4) { u.gas = 0.25; u.drift = Math.abs(a) < 2.2 && sp > 12; } else if (Math.abs(a) > 0.5) u.gas = sp > 15 ? -0.2 : 0.6;
  if (c.goal.k === 'out' && c.z > CZ - 14) { if (sp > 17 * SF) u.gas = Math.min(u.gas, 0.3); }
  else if (c.goal.k !== 'hunt' && d < sp * 0.55 && Math.abs(a) > 0.28 && sp > 8) u.gas = -0.5;
  if (c.goal.k === 'hunt' && Math.abs(a) < 0.25 && d < 15) u.boost = true; else if (d > 24 && Math.abs(a) < 0.08 && (c.boost > 0 || R() < dt * 0.6)) u.boost = true;
  if (sp < 0.9 && !c.grip) c.stuck += dt; else c.stuck = Math.max(0, c.stuck - dt * 2);
  if (c.stuck > 0.8) { c.rev = 0.65; c.stuck = 0; c.revS = R() < 0.5 ? -1 : 1; } if (c.rev > 0) { c.rev -= dt; u.gas = -1; u.steer = c.revS; u.drift = u.boost = false; }
  return u;
}

// ───────── Conduite ─────────
// aide discrète : anticipe les rayons, écarte le caddie des murs et le recale dans l'axe des allées
const seeWall = (x, z, h, L) => { const s = Math.sin(h) * 0.7, k = Math.cos(h) * 0.7, n = Math.ceil(L / 0.7); for (let i = 1; i <= n; i++) if (!open_(x + s * i, z + k * i)) return i * 0.7; return L; };
let AIDX = 1;
function assist(c, u, sp) {
  if (sp < 3 || u.gas < 0) return u;
  if (c.z > CZ - 17) { // face aux portes : on aide à viser l'ouverture
    if (Math.cos(c.h) < 0.45) return u; const t = Math.tan(wrap(c.h)), X = z => c.x + t * Math.max(0, z - c.z), p = X(CZ), e = [...EXITS, ...DOORS.map(x => ({ x: x + 0.6, w: 4 }))].reduce((a, b) => (Math.abs(b.x - p) - b.w / 2 < Math.abs(a.x - p) - a.w / 2 ? b : a)), m = Math.max(0.3, e.w / 2 - 1.3), z = c.z < CZ - 1 ? CZ - 1 : D + 4, to = clamp(X(z), e.x - m, e.x + m), w = wrap(Math.atan2(to - c.x, z - c.z) - c.h);
    return { ...u, steer: clamp(u.steer * (Math.abs(w) > 0.05 ? 0.75 : 1) - clamp(w * 2.6, -0.9, 0.9) * AID * AIDX, -1, 1) };
  }
  const h = c.h, L = 4 + sp * 0.85, d = seeWall(c.x, c.z, h, L), l = seeWall(c.x, c.z, h + 0.34, L), q = seeWall(c.x, c.z, h - 0.34, L); let add = 0, gas = u.gas;
  if (Math.min(d, l, q) < L) { let side = l - q; if (Math.abs(side) < 0.8) side = Math.abs(u.steer) > 0.1 ? -u.steer * 3 : seeWall(c.x, c.z, h + 0.9, L * 1.4) - seeWall(c.x, c.z, h - 0.9, L * 1.4); const near = 1 - Math.min(d, l + 1.5, q + 1.5) / L; add -= clamp(side / 4, -1, 1) * Math.pow(Math.max(0, near), 0.6) * 1.35; }
  const a = seeWall(c.x, c.z, h + 1.2, 2.4), b = seeWall(c.x, c.z, h - 1.2, 2.4); add -= (a - b) * 0.16;
  if (Math.abs(u.steer) < 0.12) { const t = Math.round(h / (Math.PI / 2)) * Math.PI / 2, e = wrap(t - h); if (Math.abs(e) < 0.42) add -= e * 1.5; }
  if (Math.abs(u.steer) > 0.45 && Math.sign(add) !== Math.sign(u.steer)) add *= 0.35; if (d < sp * 0.42) gas = Math.min(gas, touch ? -0.25 : 0); else if (d < sp * 0.75) gas = Math.min(gas, touch ? 0.35 : 0.6);
  return { ...u, steer: clamp(u.steer + add * AID * AIDX, -1, 1), gas: gas * AID * AIDX + u.gas * (1 - AID * AIDX) };
}
// un caddie qui déborde sème ses articles
function topple(c, n) { const over = c.items.length - RIM; if (over <= 0 || c.wreck > 0) return; n = Math.min(n, over); const a = c.h + Math.PI + (R() - 0.5) * 2.4; if (spill(c, n, Math.sin(a), Math.cos(a), true) && c === me && clock - (c.topT || -9) > 1.4) { c.topT = clock; pop('Ça déborde !', c.x, 2.4, c.z, 'gold'); } }
function drive(c, u, dt) {
  c.inv -= dt; if (c.ai) c.nos = Math.min(1, c.nos + dt * 0.055); c.boost = Math.max(0, c.boost - dt);
  if (c.stun > 0) { c.stun -= dt; u = { steer: 0, gas: 0, drift: false, boost: false }; c.drift = false; c.charge = 0; c.lvl = 0; }
  let sx = Math.sin(c.h), sz = Math.cos(c.h), f = c.vx * sx + c.vz * sz, l = c.vx * -sz + c.vz * sx; const sp = Math.hypot(c.vx, c.vz), wet = c.hop < 0.3 && fx.isWet(c.x, c.z), ice = c.x > 82 && c.z > -64 && c.z < 18;
  const top = (c.def.max * (1 - load(c) * 0.2) * (c.ai ? 0.93 : 1) + (c.boost > 0 ? 11 : 0) + (c.soap > 0 ? 8 : 0)) * SF * (c.grip ? 0.62 : 1), acc = c.def.acc * (1 - load(c) * 0.3) * (c.boost > 0 ? 2.6 : c.soap > 0 ? 2 : 1);
  if (c === me && c.stun <= 0 && c.air <= 0 && !c.drift && !u.drift) u = assist(c, u, sp);
  if (u.boost && c.stun <= 0 && c.air <= 0 && (c.burn ? c.nos > 0 : c.nos > 0.06)) { if (!c.burn) { c.burn = true; f += 4; c.sqv -= 2.4; fx.puff(c.x - sx, 0.3, c.z - sz, undefined, 8, 1.5); if (!c.ai) { snd.play.boost(1.2); kick = 1; } } c.nos = Math.max(0, c.nos - dt * (c.ai ? 0.4 : 0.26)); c.boost = Math.max(c.boost, 0.14); } else c.burn = false;
  c.jcd -= dt;
  if (u.jump && c.air <= 0 && c.jcd <= 0 && c.stun <= 0) { c.hopv = 8.7; c.air = c.airT = 0.79; c.hop = 0.01; c.fdir = u.gas < 0 || f < -0.5 ? -1 : 1; c.jcd = c.ai ? 3 : 0.35; c.passed = 0; c.drift = false; c.charge = c.lvl = 0; c.sqv -= 3; fx.puff(c.x, 0.15, c.z, undefined, 6, 1.4); if (!c.ai) { snd.play.boost(0.8); jumps++; } }
  if (c.air > 0) { c.air -= dt; const t = clamp(1 - c.air / c.airT, 0, 1); c.flip = c.fdir * Math.PI * 2 * (t * t * (3 - 2 * t)); if (c.air <= 0) { c.flip = 0; c.sqv += 3.4; topple(c, 1 + Math.floor(R() * 3)); fx.puff(c.x, 0.12, c.z, undefined, 7, 1.7); if (c === me) { snd.play.bump(1); shake = Math.max(shake, 0.2); } } u = { steer: u.steer * 0.35, gas: 0, drift: false, boost: false }; }
  if (u.gas > 0) { if (f < top) f = Math.min(top, f + acc * u.gas * dt * (f < 0 ? 2 : 1)); } else if (u.gas < 0) f = f > 0.5 ? f - 26 * dt : Math.max(-4.6, f - 12 * dt);
  if (f > top) f += (top - f) * Math.min(1, dt * 2.6); if (!u.gas && c.air <= 0) f *= Math.exp(-(c.stun > 0 ? 1.2 : 1.7) * dt);
  // drift
  if (u.drift && !c.drift && sp > 7 * SF && Math.abs(u.steer) > 0.2) { c.drift = true; c.dir = Math.sign(u.steer); c.hopv = 2.2; }
  if (c.drift && (!u.drift || sp < 3)) { if (c.lvl && c.stun <= 0) { c.boost = [0, 0.45, 0.9][c.lvl]; f += 2.5 * c.lvl; if (!c.ai) { snd.play.boost(c.lvl); fovKick = 6 * c.lvl; } fx.spark(c.x - sx, 0.2, c.z - sz, c.lvl === 2 ? '#ff7a1a' : '#38b6ff', 14, 6, c.vx * 0.4, c.vz * 0.4); } c.drift = false; c.charge = 0; c.lvl = 0; }
  let turn = c.def.turn * u.steer * Math.max(clamp(sp / 3.2, 0, 1), c === me ? (5.2 / c.def.turn) * clamp(1.25 - sp / 8, 0, 1) : 0) * (1 - clamp((sp - 10) / 40, 0, 0.36)) * (touch && !c.ai ? 0.86 : 1) * (f < (c === me ? -2.2 : -0.3) ? -1 : 1) * (1 - load(c) * 0.12);
  if (c.drift) { turn = c.def.turn * (c.dir * 0.55 + u.steer * 0.42); const was = c.lvl; c.charge += dt * (0.7 + Math.abs(l) * 0.06); c.nos = Math.min(1, c.nos + dt * 0.13); c.lvl = c.charge > 1.05 ? 2 : c.charge > 0.42 ? 1 : 0; if (c.lvl > was && !c.ai) snd.play.charge(c.lvl); }
  if (c.items.length > RIM && Math.abs(l) > 3.5 && R() < dt * (c.items.length - RIM) * 0.03) topple(c, 1);
  c.h -= (turn + c.spin) * dt; c.spin *= Math.exp(-3.4 * dt);
  l *= Math.exp(-(c.air > 0 ? 0.3 : wet ? 0.7 : c.soap > 0 ? 2.2 : c.stun > 0 ? 1.4 : c.drift ? 2.1 : ice ? 3.4 : 8) * dt);
  // la vitesse reste dans le repère d'avant rotation : c'est ce qui crée la glisse
  c.vx = f * sx - l * sz; c.vz = f * sz + l * sx; c.x += c.vx * dt; c.z += c.vz * dt; c.f = f; c.l = l; c.st = u.steer;
  if (wet && c.hop < 0.2) { if (c === me && !(c.soap > 0)) { pop('Savonnette !', me.x, 1.9, me.z, 'gold'); snd.play.boost(1.4); fovKick = 7; } c.soap = 1.1; c.nos = Math.min(1, c.nos + dt * 0.1); if (R() < dt * 14) fx.bubbles(c.x, c.z, 1); } else c.soap = Math.max(0, (c.soap || 0) - dt);
}
function ramps(c, dt) {
  const [w, L, H] = RD; let on = null; for (const q of RAMPS) {
    const dx = c.x - q.x, dz = c.z - q.z; if (dx * dx + dz * dz > 30) continue; const lx = dx * q.k - dz * q.s, lz = dx * q.s + dz * q.k; if (Math.abs(lx) > w / 2 + 0.35 || lz < -L / 2 - 0.2 || lz > L / 2 + 0.3) continue;
    const t = clamp((lz + L / 2) / L, 0, 1), h = H * t; if (c.hop < h - 0.55) { const side = Math.abs(lx) > w / 2 - 0.25; const nx = side ? Math.sign(lx) * q.k : q.s, nz = side ? -Math.sign(lx) * q.s : q.k; c.x += nx * 0.25; c.z += nz * 0.25; bounce(c, nx, nz, c.x, c.z, false); continue; }
    if (c.air > 0 && c.hop > h + 0.3) continue; on = q; c.gr = h; c.up = c.vx * q.s + c.vz * q.k; if (c.hop < h) { c.hop = h; if (c.hopv < 0) c.hopv = 0; } if (c.air > 0) { c.air = 0; c.flip = 0; }
  }
  if (!on) { if (c.onR && c.up > 7 && c.hop > 0.5) { const v = Math.min(14, 3.5 + c.up * 0.3); c.hopv = v; c.air = c.airT = (v + Math.sqrt(v * v + 44 * c.hop)) / 22; c.fdir = 1; c.passed = 0; c.drift = false; c.charge = c.lvl = 0; if (c === me) { snd.play.boost(1); gain(0.15, 'Envol !'); kick = 0.6; } } c.gr = 0; }
  c.onR = on;
}
function gain(n, t) { me.nos = Math.min(1, me.nos + n); if (t) { chain = chainT > 0 ? chain + 1 : 1; chainT = 2.6; const e = $('chain'); e.textContent = chain > 1 ? `${t} x${chain}` : t; e.classList.remove('on'); void e.offsetWidth; e.classList.add('on'); } }
// frôler les gens, les caddies et les rivaux remplit le turbo
function nearMiss(dt) {
  chainT -= dt; const v = Math.hypot(me.vx, me.vz); if (v < 13 * SF || me.stun > 0 || me.hop > 1.2) return;
  const t = (o, ok) => { if (o.nm > 0) return; const dx = o.x - me.x, dz = o.z - me.z, d = dx * dx + dz * dz; if (d < 7.3 && d > 1.9 && ok) { o.nm = 2.5; near++; gain(0.07 + Math.min(0.06, chain * 0.01), 'Frôlé !'); snd.play.whoosh(); } };
  for (const p of crowd.p) if (!p.st) t(p, p.s !== 'hit'); for (const c of crowd.carts) t(c, c.st !== 'loose'); for (const c of carts) if (c !== me && !c.out) { c.nm = (c.nm || 0) - dt; t(c, Math.hypot(c.vx - me.vx, c.vz - me.vz) > 9); }
}
function wallHit(c) {
  for (const s of solids) { if (c.hop > s.h - 0.15) continue;
    const px = clamp(c.x, s.x0, s.x1), pz = clamp(c.z, s.z0, s.z1); let dx = c.x - px, dz = c.z - pz, d = Math.hypot(dx, dz); if (d >= c.r) continue;
    if (d < 1e-4) { const a = [[c.x - s.x0, -1, 0], [s.x1 - c.x, 1, 0], [c.z - s.z0, 0, -1], [s.z1 - c.z, 0, 1]].sort((p, q) => p[0] - q[0])[0]; dx = a[1]; dz = a[2]; c.x += dx * (a[0] + c.r); c.z += dz * (a[0] + c.r); } else { dx /= d; dz /= d; c.x = px + dx * c.r; c.z = pz + dz * c.r; }
    bounce(c, dx, dz, px, pz, s.h > 2);
  }
  for (const [v, k, n] of [[W - c.r, 'x', 1], [c.z > 0 && gapAt(c.x) ? D + 6 : D - c.r, 'z', 1]]) if (Math.abs(c[k]) > v) { const s = Math.sign(c[k]); c[k] = s * v; bounce(c, k === 'x' ? -s : 0, k === 'z' ? -s : 0, c.x, c.z, false); }
}
function bounce(c, nx, nz, px, pz, shelf) {
  const v = c.vx * nx + c.vz * nz; if (v >= 0) return; const h = -v, sp = Math.hypot(c.vx, c.vz), glance = h < sp * 0.78, k = glance ? 1.02 : h > 6 ? 1.35 : 1.05; c.vx -= nx * v * k; c.vz -= nz * v * k;
  // en biais, on glisse le long du rayon et le caddie se réaligne au lieu de s'arrêter net
  if (glance && c.f > 0) { c.h += clamp(wrap(Math.atan2(c.vx, c.vz) - c.h), -0.09, 0.09); if (R() < 0.35 && sp > 7) fx.spark(px, 0.35 + R() * 0.4, pz, '#ffcf7a', 1, 4, c.vx * 0.35, c.vz * 0.35); if (h < 12) { c.vx *= 1 - h * 0.006; c.vz *= 1 - h * 0.006; return; } }
  if (h < 4) return;
  const near = me ? clamp(1 - Math.hypot(c.x - me.x, c.z - me.z) / 16, 0, 1) : 0; c.sqv += h * 0.28; c.boost = 0; fx.spark(px, 0.6, pz, '#ffcf7a', Math.min(18, h * 1.6), 5, nx * 3, nz * 3); fx.puff(px, 0.4, pz, undefined, 3); snd.play.bump(near);
  if (h > 7) topple(c, 1 + Math.floor(R() * 3)); if (c === me) { shake = Math.max(shake, h * 0.022); hits++; }
  if (h > 9 && shelf) { const C = ['#ffffff', '#ffe9d0', '#e9f4ff', '#fff6d8', '#ffffff', '#f4e4e4']; for (let i = 0; i < 3 + h * 0.35; i++) fx.debris(R() < 0.4 ? 0 : 1, px + nx * 0.35 + (R() - 0.5) * 0.9, 1 + R() * 0.9, pz + nz * 0.35 + (R() - 0.5) * 0.9, C[Math.floor(R() * 6)], { vx: nx * (1 + R() * 3) + (R() - 0.5) * 2, vz: nz * (1 + R() * 3) + (R() - 0.5) * 2, vy: 2 + R() * 3, wx: R() * 10 - 5, wz: R() * 10 - 5 }); if (near) snd.play.cans(near * 0.8); }
}
function toss(c, it, a, s, vy, lock, soft) { c.items.splice(c.items.indexOf(it), 1); it.c = null; it.life = 40; it.m.getWorldPosition(V); scene.add(it.m); it.m.scale.setScalar(1); it.m.rotation.set(0, 0, 0); Object.assign(it, { st: 'floor', x: c.x, y: Math.max(1, V.y), z: Math.min(c.z, D - 1), vx: Math.sin(a) * s, vz: Math.cos(a) * s, vy, lock, from: c }); if (it.lux) { if (c === me || !soft) announce(`${PRODUCTS[it.type].name} par terre !`); it.lock = 1; crowd.rush(it, touch ? 8 : 12); snd.play.mob(); } }
function spill(c, n, dx, dz, soft, keepRare = 0) {
  n = Math.min(n, c.items.length); let k = 0; for (let i = 0; i < n; i++) {
    let L = c.items; if (soft || R() < keepRare) { L = L.filter(q => !q.lux); if (!L.length) break; } const it = soft ? L[L.length - 1 - Math.floor(R() * Math.min(5, L.length))] : L[Math.floor(R() * L.length)];
    toss(c, it, Math.atan2(dx, dz) + (R() - 0.5) * 1.9, soft ? 1 + R() * 2 : 3.5 + R() * 3.5, soft ? 2 : 5 + R() * 2.5, soft ? 1.4 : 0.75, soft); k++;
  }
  if (k) { relayout(c); fx.paper(c.x, 1.3, c.z, 8); if (c === me) { lostN += k; if (!soft) snd.play.lose(); } } return k;
}
function cartHit(a, b) {
  let dx = b.x - a.x, dz = b.z - a.z; const d = Math.hypot(dx, dz) || 1, min = a.r + b.r, dh = a.hop - b.hop;
  if (Math.abs(dh) > 0.72) { const u = dh > 0 ? a : b, v = dh > 0 ? b : a; if (d < 1.9 && !u.passed && u.air > 0) { u.passed = 1; u.nos = Math.min(1, u.nos + 0.35); if (u === me) { pop('Esquive !', u.x, 2.6, u.z, 'gold'); snd.play.cash(); slow = 0.28; dodges++; } else if (v === me) pop('Hop !', u.x, 2.6, u.z, 'say'); } return; }
  if (d >= min) return; if (Math.abs(dh) > 0.3) { const u = dh > 0 ? a : b, v = dh > 0 ? b : a; if (u.air > 0 && u.hopv < 0 && v.inv <= 0) { u.hopv = 6.4; u.air = u.airT = 0.58; u.passed = 1; spill(v, 2, v.x - u.x || 0.1, v.z - u.z); v.stun = 0.5; v.inv = 2.3; v.sqv += 5; v.vx *= 0.4; v.vz *= 0.4; fx.spark(v.x, 1, v.z, '#ffe08a', 22); if (u === me || v === me) { snd.play.crash(0.8); freeze = 0.08; shake = 0.45; pop(u === me ? 'Écrasé !' : 'Aplati !', v.x, 2.2, v.z, u === me ? 'big' : 'red'); } return; } } dx /= d; dz /= d;
  const ma = mass(a), mb = mass(b), ov = min - d; a.x -= dx * ov * mb / (ma + mb); a.z -= dz * ov * mb / (ma + mb); b.x += dx * ov * ma / (ma + mb); b.z += dz * ov * ma / (ma + mb);
  const va = a.vx * dx + a.vz * dz, vb = -(b.vx * dx + b.vz * dz), s = va + vb; if (s <= 0) return;
  const j = 1.75 * s / (1 / ma + 1 / mb); a.vx -= dx * j / ma; a.vz -= dz * j / ma; b.vx += dx * j / mb; b.vz += dz * j / mb; if (s < 4.5 * SF) { snd.play.bump(0.3 * (a === me || b === me)); return; }
  const mx = a.x + dx * a.r, mz = a.z + dz * a.r, mine = a === me || b === me, near = clamp(1 - Math.hypot(mx - me.x, mz - me.z) / 18, 0, 1), P = clamp(s / (26 * SF), 0.3, 1);
  const hurt = (v, own, foe, x, z, who) => { // perd celui qui arrivait le moins vite
    if (own > foe * 0.85 || v.inv > 0) return 0; const n = spill(v, clamp(Math.floor((s - 4.5) / 5.5) + 1 + (who.boost > 0 ? 1 : 0) + Math.floor(v.items.length * 0.12), 1, v === me ? 7 : 12), x, z, false, v === me ? 0.72 : 0); if (who === me && rareOf(v) && s > 8 * SF) { toss(v, rareOf(v), Math.atan2(x, z) + (R() - 0.5), 4, 6, 0.4); relayout(v); } v.grace = clock + (v === me ? 9 : 3); for (const o of carts) if (o.ai && o.prey === v) o.hunt = Math.min(o.hunt, 0); v.stun = 0.35 + P * 0.4; v.inv = 2.3; v.spin += (R() < 0.5 ? -1 : 1) * 7 * P; v.hopv = 2.5 + P * 3; if (v.ai) { v.hunt = 0; if (R() < v.nerve * 0.6) { v.hunt = 3; v.prey = who; } } return n; };
  const down = (v, who) => { v.wreck = 1.5; v.stun = 1.5; v.inv = 3.2; v.hopv = 7.5; v.tum = (R() < 0.5 ? -1 : 1) * 2; v.vx *= 1.25; v.vz *= 1.25; for (let i = 0; i < 9; i++) fx.debris(Math.floor(R() * 2), v.x, 1.2, v.z, '#ffffff', { vx: v.vx * R() + (R() - 0.5) * 9, vz: v.vz * R() + (R() - 0.5) * 9, vy: 4 + R() * 6, wx: R() * 20 - 10, wz: R() * 20 - 10 }); if (who === me) { downs++; tk = { c: v, t: 1.15, a: Math.atan2(v.x - me.x, v.z - me.z) + 0.9 }; gain(0.6); mayhem(50, null, 0.12); const e = $('down'); e.firstChild.textContent = v.name; e.classList.remove('on'); void e.offsetWidth; e.classList.add('on'); snd.play.cash(); } };
  const nb = hurt(b, Math.max(0, vb), Math.max(0, va), dx, dz, a), na = hurt(a, Math.max(0, va), Math.max(0, vb), -dx, -dz, b);
  if (s > 14 * SF) { if (b.inv === 2.3) down(b, a); else if (a.inv === 2.3) down(a, b); } a.sqv += s * 0.2; b.sqv += s * 0.2; fx.spark(mx, 0.8, mz, '#ffe08a', 14 + s * 2, 6 + s * 0.35); fx.puff(mx, 0.5, mz, undefined, 7, 1.5); lights.flash.color.set('#ffd28a'); lights.flash.position.set(mx, 1.4, mz); lights.flash.intensity = 90 * P; snd.play.crash(P, mine ? 1 : near * 0.6);
  if (mine) { V.set(mx, 0.8, mz).project(camera); post.grade.uniforms.wp.value.set(V.x * 0.5 + 0.5, V.y * 0.5 + 0.5); post.grade.uniforms.wave.value = 0; freeze = 0.045 + P * 0.07; shake = Math.max(shake, 0.25 + P * 0.5); post.grade.uniforms.hit.value = P; const got = a === me ? nb : na, lost = a === me ? na : nb; if (got) { pop(['BIM !', 'PAF !', 'VLAN !', 'BADABOUM !'][Math.min(3, Math.floor(P * 4 * R() + P))], mx, 1.7, mz, 'big'); slow = got > 1 ? 0.22 : 0; } if (lost) pop(`−${lost} article${lost > 1 ? 's' : ''}`, me.x, 2.1, me.z, 'red'); }
}

// ───────── Articles ─────────
const HEAP = [[2, 3, 0.34, 0.31], [2, 3, 0.36, 0.33], [3, 4, 0.38, 0.33], [3, 4, 0.34, 0.31], [3, 3, 0.31, 0.32], [2, 3, 0.33, 0.31], [2, 2, 0.3, 0.3], [1, 2, 0, 0.28]];
function relayout(c) { // deux couches dans le panier, puis un tas qui dépasse, les précieux au sommet
  const [y, , len] = c.v.slot, k = len, w = c.v.slotW; c.items.sort((a, b) => a.lux - b.lux || a.i - b.i); let L = 0, n = 0;
  for (const it of c.items) { while (L < 7 && n >= HEAP[L][0] * HEAP[L][1]) { L++; n = 0; } const [nx, nz, dx, dz] = HEAP[L], a = n % nx, b = Math.floor(n / nx) % nz, up = L + Math.floor(n / (nx * nz)); it.tx = (a - (nx - 1) / 2) * dx * w + Math.sin(it.ph * 9) * 0.03; it.tz = c.v.sz + (b - (nz - 1) / 2) * dz * k + Math.cos(it.ph * 7) * 0.03; it.ty = y + 0.13 + up * 0.265; it.rot = it.ph * 3; it.tilt = L > 1 ? Math.sin(it.ph * 5) * 0.5 : 0; n++; }
}
let itemN = 0;
function grab(c, it) {
  if (c.items.length >= c.def.cap) { if (!it.lux) { if (c === me && clock - (c.fullT || -9) > 2) { c.fullT = clock; pop('Plein à craquer !', c.x, 2.6, c.z, 'red'); } return; } topple(c, 1); }
  it.st = 'cart'; it.c = c; it.i = itemN++; if (it.lux) { c.said = 0; c.rareT = 0; c.grace = clock + (c === me ? 5 : 2); } it.m.position.set(it.x, it.y, it.z); it.m.visible = true; c.v.body.attach(it.m); it.k = 0; c.items.push(it); relayout(c); c.sqv += 0.9; if (c.ai) c.plan = 0;
  if (c === me) { c.combo = clock - (c.lastG || -9) < 1.2 ? Math.min(12, (c.combo || 0) + 1) : 0; c.lastG = clock; if (it.lux) { snd.play.lux(); pop(`${PRODUCTS[it.type].name} ! ${val(it)} €`, it.x, 2, it.z, 'gold'); announce('Tout le monde te veut, file vers une sortie !'); me.nos = Math.min(1, me.nos + 0.25); } else snd.play.pick(c.combo); fx.spark(it.x, 0.9, it.z, '#ffd98a', it.lux ? 34 : 5, it.lux ? 7 : 4); } else if (it.lux) announce(`${c.name} a pris : ${PRODUCTS[it.type].name}`);
}
function updItems(dt) {
  let nb = 0, nd = 0; const c = new THREE.Color();
  for (const it of items) {
    if (it.st === 'gone') continue; it.lock -= dt;
    if (it.st === 'cart') { const q = it.c, hh = Math.max(0, it.ty - 1); it.k = Math.min(1, it.k + dt * 4); const e = 1 - Math.exp(-dt * 13); it.m.position.x += (it.tx - (q ? q.roll * hh * 1.5 : 0) - it.m.position.x) * e; it.m.position.y += (it.ty + Math.sin(it.k * Math.PI) * 0.35 - it.m.position.y) * e; it.m.position.z += (it.tz + (q ? q.pitch * hh * 1.6 : 0) - it.m.position.z) * e; it.m.rotation.set(it.m.rotation.x + ((it.tilt || 0) - it.m.rotation.x) * e, it.m.rotation.y + (it.rot - it.m.rotation.y) * e, it.m.rotation.z * (1 - e)); it.m.scale.setScalar(it.m.scale.x + ((it.lux ? 1.15 : 0.8) - it.m.scale.x) * e); continue; }
    if (it.fall) { it.y -= dt * 0.95; if (it.y < 0.6) { it.y = 0.55; it.fall = false; it.vy = 0; } } else if (it.st === 'floor') { it.vy -= 18 * dt; it.x += it.vx * dt; it.y += it.vy * dt; it.z += it.vz * dt; if (it.life > 0 && !it.lux && (it.life -= dt) <= 0) { it.st = 'gone'; scene.remove(it.m); continue; } if (it.y < 0.55 && it.vy < 0) { it.y = 0.55; it.vy = it.vy < -2 ? -it.vy * 0.4 : 0; it.vx *= 0.55; it.vz *= 0.55; } keep(it, 0.45); it.m.rotation.x = it.vy * 0.1; }
    it.m.position.set(it.x, it.y + (it.vy ? 0 : Math.sin(clock * 2.6 + it.ph) * 0.09), it.z); it.m.rotation.y += dt * 1.6; const far = (it.x - camera.position.x) ** 2 + (it.z - camera.position.z) ** 2; it.m.visible = it.lux || far < (touch ? 3000 : 9000); if (it.lux && R() < dt * 9) fx.sparks.add({ x: it.x + R() - 0.5, y: it.y + R() - 0.3, z: it.z + R() - 0.5, vx: 0, vy: 0.9, vz: 0, life: 0.5, c: '#ffc93a', k: 3, s: 0.4 });
    it.m.scale.setScalar((it.lux ? 1.15 : 1.2) * PRODUCTS[it.type].scale);
    if (state !== 'menu' && it.lux) { const ps = 1 + Math.sin(clock * 5 + it.ph) * 0.07; M.compose(V.set(it.x, 0.02, it.z), QI, ONE.clone().multiplyScalar(ps * 1.5)); discs.setMatrixAt(nd, M); discs.setColorAt(nd++, c.set('#ffab2e').multiplyScalar(1.3)); if (nb < 40) { M.compose(V.set(it.x, 0, it.z), QI, BEAM); beams.setMatrixAt(nb, M); M.compose(V.set(it.x, it.y + 1.75 + Math.sin(clock * 4 + it.ph) * 0.13, it.z), QI, ONE); pins.setMatrixAt(nb, M); pins.setColorAt(nb, c.set('#ffb02e')); beams.setColorAt(nb++, c.set('#ffa53a')); } }
    if (it.lock <= 0 || it.st === 'stand') for (const k of carts) if (!k.out && k.stun <= 0 && it.y < 1.6 && (k.x - it.x) ** 2 + (k.z - it.z) ** 2 < (k === me ? 3.4 : 2.3)) { grab(k, it); break; }
  }
  if (state !== 'menu') for (const g of crowd.guards) if (g.mode !== 'ko' && nd < 58 && (g.x - camera.position.x) ** 2 + (g.z - camera.position.z) ** 2 < 4900) { const hot = g.mode !== 'poste'; M.compose(V.set(g.x, 0.02, g.z), QI, ONE.clone().multiplyScalar(hot ? 0.8 + Math.sin(clock * 12) * 0.06 : 0.7)); discs.setMatrixAt(nd, M); discs.setColorAt(nd++, c.set(hot ? '#ff3b2a' : '#3f8cff').multiplyScalar(1.4)); }
  beams.count = pins.count = nb; discs.count = nd; for (const m of [beams, discs, pins]) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }
}
function keep(p, r) { for (const s of solids) { if (p.y > s.h + 0.3) continue; const x = clamp(p.x, s.x0, s.x1), z = clamp(p.z, s.z0, s.z1), dx = p.x - x, dz = p.z - z, d = Math.hypot(dx, dz); if (d >= r) continue; if (d < 1e-4) { const a = [[p.x - s.x0, -1, 0], [s.x1 - p.x, 1, 0], [p.z - s.z0, 0, -1], [s.z1 - p.z, 0, 1]].sort((u, v) => u[0] - v[0])[0]; p.x += a[1] * (a[0] + r); p.z += a[2] * (a[0] + r); if (a[1]) p.vx = a[1] * 1.5; else p.vz = a[2] * 1.5; } else { p.x = x + dx / d * r; p.z = z + dz / d * r; const v = p.vx * dx / d + p.vz * dz / d; if (v < 0) { p.vx -= 1.5 * v * dx / d; p.vz -= 1.5 * v * dz / d; } } } p.x = clamp(p.x, -W + r, W - r); p.z = clamp(p.z, -D + r, D - r); }
function mkTag(it) { const p = PRODUCTS[it.type], t = it.tag = document.createElement('div'); t.className = 'lux'; const im = new Image(); im.src = p.icon; im.alt = p.name; const b = document.createElement('b'); b.textContent = `${p.price} €`; t.append(im, b, document.createElement('span')); $('luxs').append(t); }
function dropLux(type = plan3.shift()?.t) {
  if (type === undefined) return; let x, z, n = 0; do { x = (R() - 0.5) * 2 * (W - 16); z = -68 + R() * 106; } while (++n < 90 && (!free(x, z) || !free(x + 1.5, z) || !free(x - 1.5, z) || !free(x, z + 1.5) || Math.hypot(x - me.x, z - me.z) < 34 || Math.hypot(x - me.x, z - me.z) > 90));
  const it = spawnItem(type, x, z, 'floor'); it.y = 8.4; it.fall = true; rares.push(it); mkTag(it); const p = PRODUCTS[type], q = ZONES.reduce((a, b) => { const f = o => Math.max(o.x0 - x, 0, x - o.x1) + Math.max(o.z0 - z, 0, z - o.z1); return f(b) < f(a) ? b : a; });
  announce(`${p.name} à ${p.price} €, rayon ${q.name}\u00a0!`); snd.play.lux(); snd.play.mob(); crowd.rush(it, touch ? 15 : 28);
}
function mayhem(n, t, a = 0) { chaos += n; if (t) { const e = $('chaosP'); e.textContent = `${t} +${n}`; e.classList.remove('on'); void e.offsetWidth; e.classList.add('on'); } const was = Math.floor(alert); alert = Math.min(3.4, alert + a); if (Math.floor(alert) > was) { snd.play.whistle(); announce(['', 'La sécurité te court après !', 'Renforts en route !', 'Tout le magasin est à tes trousses !'][Math.min(3, Math.floor(alert))]); } }
// ───────── Vigiles : postés aux sorties, ils s'accrochent au caddie et jettent les articles par terre
function updGuards(dt) {
  const lvl = Math.min(3, Math.floor(alert)), n = [0, 1, 2, 4][lvl], G = crowd.guards, live = state === 'play'; let close = 1e9; for (const c of carts) { c.gripN = 0; c.grip = false; } for (const g of G) if (g.mode === 'grip' && g.tgt) g.gi = g.tgt.gripN++;
  G.forEach((g, i) => {
    g.cool = (g.cool || 0) - dt; g.rate = 1;
    if (g.mode === 'ko') { g.x += g.vx * dt; g.z += g.vz * dt; const f = Math.exp(-(g.y > 0.02 ? 0.4 : 5) * dt); g.vx *= f; g.vz *= f; g.h += g.spin * dt; g.spin *= Math.exp(-2.6 * dt); g.vy -= 15 * dt; g.y = Math.max(0, g.y + g.vy * dt); if (!g.y) g.vy = 0; keep(g, 0.35); if ((g.ko -= dt) < 1.4 && g.clip === 'hop') crowd.play(g, 'angry'); if (g.ko < 0) g.mode = 'poste'; return; }
    if (g.mode === 'grip') {
      const c = g.tgt, sp = Math.hypot(c.vx, c.vz), s = Math.sin(c.h), k = Math.cos(c.h); if (c.out) { ko(g, c.vx * 0.3 + k * 3, -2); return; } if (c.stun > 0 || !c.items.length || !live && c === me) { g.mode = 'poste'; g.cool = 3; return; }
      c.grip = true; if (c === me) close = 0; const sd = g.gi % 2 ? -1 : 1; g.x = c.x - s * 0.35 + k * sd * 0.98; g.z = c.z - k * 0.35 - s * sd * 0.98; g.h = c.h - sd * 1.1; g.y = c.hop; g.rate = clamp(sp / 5, 0.6, 2.6); crowd.play(g, sp > 1.5 ? 'push' : 'pushi');
      g.shake = (g.shake || 0) + dt * (c.ai ? 0.42 : (c.drift ? 1.7 : c.boost > 0 ? 0.9 : 0) + (c.air > 0 ? 2.4 : 0)); if (g.shake > 1) { c.free = clock + 4.5; ko(g, k * sd * 5 - s * 2, -s * sd * 5 - k * 2); g.cool = 5; if (c === me) mayhem(75, 'Vigile éjecté', 0.1); return; }
      if ((g.take -= dt) < 0) { g.take = 0.75; const it = c.items[Math.floor(R() * c.items.length)]; toss(c, it, c.h + sd * -1.5 + (R() - 0.5), 3 + R() * 2.5, 4.5, 1.1, true); relayout(c); fx.paper(c.x, 1.3, c.z, 4); c.sqv += 1.2; if (c === me) { lostN++; pop(`${PRODUCTS[it.type].name}, on repose !`, g.x, 2.3, g.z, 'red'); snd.play.lose(); } if (++g.took > 4) { c.free = clock + 6; g.mode = 'poste'; g.cool = 7; if (c === me) alert = Math.max(0, alert - 0.8); } }
      return;
    }
    g.y = 0; let t = null, bd = 1e9; const call = i % 4 < 1 ? i / 4 : i % 4 < 2 ? 3 : 9;
    if (g.cool < 0) for (const c of carts) { if (c.out || !c.items.length || c.gripN > 1 || c.free > clock + 1 || c === me && !live) continue; const d = Math.hypot(c.x - g.x, c.z - g.z), hp = Math.hypot(c.x - g.st.x, c.z - g.st.z), seenIt = c.z > 58 && hp < 15 + lvl * 3 || g.mode === 'chasse' && g.tgt === c && c.z > 50 && hp < 26, called = c === me && call < n; if ((seenIt || called) && d < bd) { bd = d; t = c; } }
    if (t && g.mode === 'poste') { g.mode = 'chasse'; g.way = null; if (t === me) { if (clock - (me.seenT || -9) > 6) { me.seenT = clock; snd.play.whistle(); pop(['Hep, votre ticket !', 'Vous là, stop !', 'On paie d’abord !'][Math.floor(R() * 3)], g.x, 2.3, g.z, 'say'); } if (bd > 46) for (let q = 0; q < 40; q++) { const a = R() * 6.28, l = 28 + R() * 14, x = me.x + Math.sin(a) * l, z = me.z + Math.cos(a) * l; if (free(x, z) && Math.abs(wrap(a - me.h)) > 0.9) { g.x = x; g.z = z; break; } } } } else if (!t && g.mode === 'chasse') g.mode = 'poste';
    if (g.mode === 'chasse') {
      const c = g.tgt = t, dx = c.x - g.x, dz = c.z - g.z, d = Math.hypot(dx, dz), sp = Math.hypot(c.vx, c.vz); if (c === me) close = Math.min(close, d);
      const v = ((touch ? 5.6 : 7.2) + lvl * 0.45 + (i % 3) * 0.35) * (g.dive > clock - 0.45 ? 1.7 : 1), lead = clamp(d / 15, 0, 1.1); if (d < 4.2 && !(g.dive > clock - 1.6)) g.dive = clock; g.think -= dt; if (g.think < 0 || !g.way) { g.think = 0.24 + R() * 0.14; const px = c.x + c.vx * lead, pz = Math.min(c.z + c.vz * lead, D - 1.5); g.way = steerPoint(g, free(px, pz) ? px : c.x, free(px, pz) ? pz : Math.min(c.z, D - 1.5)); }
      const a = Math.atan2(g.way[0] - g.x, g.way[1] - g.z); g.h += wrap(a - g.h) * Math.min(1, dt * 6); g.x += Math.sin(g.h) * v * dt; g.z += Math.cos(g.h) * v * dt; keep(g, 0.35); crowd.play(g, 'run'); g.rate = v / (crowd.models[g.m].clips.rv || 5);
      if (d < 1.6 && c.hop < 0.9 && c.stun <= 0) { const toward = (c.vx * -dx + c.vz * -dz) / ((sp || 1) * (d || 1)); if (sp > (c.boost > 0 ? 12 : 17) * SF && toward > 0.72) { ko(g, c.vx * 0.5, c.vz * 0.5); c.vx *= 0.8; c.vz *= 0.8; spill(c, 2, -dx, -dz, true); if (c === me) { mayhem(75, 'Vigile renversé', 0.3); snd.play.crash(0.6); shake = Math.max(shake, 0.35); freeze = 0.05; } fx.spark(g.x, 1, g.z, '#ffe08a', 14); } else if (c.gripN < 2 && !(c.free > clock)) { c.gripN++; g.gi = c.gripN - 1; g.mode = 'grip'; g.shake = 0; g.take = 0.8; g.took = 0; if (c === me) { pop('Je te tiens !', g.x, 2.2, g.z, 'say'); snd.play.whistle(); } } }
    } else { const e = Math.hypot(g.st.x - g.x, g.st.z - g.z); if (e > 1.2) { g.think -= dt; if (g.think < 0 || !g.way) { g.think = 0.8; g.way = steerPoint(g, g.st.x, g.st.z); } g.h += wrap(Math.atan2(g.way[0] - g.x, g.way[1] - g.z) - g.h) * Math.min(1, dt * 5); const v = e > 14 ? 4.6 : 1.5; g.x += Math.sin(g.h) * v * dt; g.z += Math.cos(g.h) * v * dt; g.rate = v > 2 ? 0.85 : 1.1; crowd.play(g, v > 2 ? 'run' : 'walk'); keep(g, 0.35); } else { g.h += wrap(g.st.h - g.h) * dt * 4; crowd.play(g, i % 2 ? 'look' : 'idle'); } }
  });
  seen = close < 30 ? 0 : seen + dt; if (alert > 0) alert = Math.max(0, alert - dt * (seen > 3 ? 0.14 : 0.012)); if (lvl && Math.floor(alert) < 1) announce('Tu les as semés');
}
function ko(g, vx, vz) { g.mode = 'ko'; g.ko = 3.6; g.vx = vx; g.vz = vz; g.vy = 5; g.spin = (R() < 0.5 ? -1 : 1) * 11; g.way = null; crowd.play(g, 'hop'); }
function director(dt) {
  for (const q of SPOTS) if (!q.it || q.it.st !== 'stand') { if (q.it) { q.it = null; q.t = q.fin ? 70 : 26; } if ((q.t -= dt) < 0) q.it = spawnItem(q.type, q.x, q.z); }
  if (plan3.length && ROUND - time > plan3[0].at) dropLux();
  if (items.length > 700) items = items.filter(i => i.st !== 'gone');
  // fermeture : les rayons s'éteignent un à un
  const n = time > 66 ? 0 : Math.min(8, 1 + Math.floor((66 - time) / 5.5)); while (tubesOff < n) { lights.tubes[[0, 2, 3, 5, 4, 6, 1, 7][tubesOff++]].visible = false; snd.play.clac(); if (tubesOff === 1) { announce('Le magasin ferme dans une minute'); snd.play.pa(); snd.musicTempo(124); } }
  if (time < 30) snd.musicTempo(146);
  dark += (tubesOff / 8 - dark) * Math.min(1, dt * 5);
}
function startRobot() { robot = { o: scrub, i: 1, x: 4, z: -30, h: 0, wet: 0, cd: 0, say: 0 }; scrub.visible = true; }
const scrub = makeScrubber(); scrub.visible = false; scene.add(scrub);
function updRobot(dt, idle) {
  const r = robot, [tx, tz] = ROUTE[r.i], dx = tx - r.x, dz = tz - r.z, d = Math.hypot(dx, dz); if (d < 0.8) r.i = (r.i + 1) % 4; const a = wrap(Math.atan2(dx, dz) - r.h); r.h += clamp(a, -1.9 * dt, 1.9 * dt); const v = (Math.abs(a) > 0.5 ? 1.2 : 5) * (1 + dark * 0.4); r.x += Math.sin(r.h) * v * dt; r.z += Math.cos(r.h) * v * dt; r.wet += v * dt; r.cd -= dt; r.say -= dt;
  const s = Math.sin(r.h), k = Math.cos(r.h); if (r.wet > 1.05) { r.wet = 0; fx.puddle(r.x - s * 1.3, r.z - k * 1.3, 0.95 + R() * 0.25); if (R() < 0.8) fx.bubbles(r.x - s * 1.4, r.z - k * 1.4, 3); }
  r.o.position.set(r.x, Math.abs(Math.sin(clock * 26)) * 0.006, r.z); r.o.rotation.y = r.h; const p = crowd.driver; p.x = r.x - s * 0.62; p.z = r.z - k * 0.62; p.y = 0.76; p.h = r.h; if (idle) return;
  fx.shove(r.x + s * 0.4, r.z + k * 0.4, s * v, k * v, 1.15);
  lights.beacon.intensity = 14 + dark * 60; lights.beacon.position.set(r.x - 0.36 * k - s * 0.8, 2.15, r.z + 0.36 * s - k * 0.8); lights.beacon.target.position.set(r.x + Math.sin(clock * 6) * 5, 0, r.z + Math.cos(clock * 6) * 5);
  for (const c of carts) if (!c.out && c.hop < 1.15) { const x = c.x - r.x, z = c.z - r.z, l = Math.hypot(x, z) || 1; if (l > c.r + 1.15) continue; const nx = x / l, nz = z / l; c.x = r.x + nx * (c.r + 1.15); c.z = r.z + nz * (c.r + 1.15); c.vx = nx * 9; c.vz = nz * 9; if (c.inv <= 0) { spill(c, 2, nx, nz); c.inv = 1.8; c.stun = 0.5; c.spin = 7; c.hopv = 4; c.sqv += 3; fx.spark(c.x, 0.7, c.z, '#ff9a3c', 20); fx.bubbles(c.x, c.z, 12); if (c === me) { snd.play.crash(0.8); shake = 0.5; freeze = 0.07; pop('Et mon sol, alors ?', r.x, 2.6, r.z, 'say'); } } }
}

// ───────── Sortie : on franchit les portes sans payer
function escape(c) {
  if (c.items.length && c.z > 81 && !c.beep) { c.beep = 1; const v = clamp(1 - Math.hypot(c.x - me.x, c.z - me.z) / 40, 0, 1); if (v > 0) snd.play.alarm(v); lights.flash.color.set('#ff3a20'); lights.flash.position.set(c.x, 2.4, 81); lights.flash.intensity = 120; } else if (c.z < 78) c.beep = 0;
  if (c.z < D + 0.7) return; if (!c.items.length) { c.z = D + 0.6; c.vz = -5; if (c === me && clock - (c.fullT || -9) > 2) { c.fullT = clock; pop('Les mains vides ?', c.x, 2.4, c.z, 'red'); } return; }
  c.out = true; c.total = cartVal(c); c.exit = Math.max(7, Math.hypot(c.vx, c.vz)); c.side = R() < 0.5 ? -1 : 1; c.tag?.classList.add('gone'); c.stun = c.wreck = 0; fx.paper(c.x, 1.6, c.z, 40, ['#ffffff', '#ffe01a', '#e5141e'], 7);
  if (c === me) finish(true); else { const q = rareOf(c); announce(q ? `${c.name} s’est barré avec : ${PRODUCTS[q.type].name}` : `${c.name} s’est barré`); }
}
function leave(c, dt) { // dehors : le joueur freine face au parking, les rivaux filent sur le côté
  if (c.done) return; const go = c === me ? clamp((D + 13.5 - c.z) * 1.5, 0, 16) : 11; c.exit += (Math.min(go, c.exit + 6) - c.exit) * Math.min(1, dt * 3); const to = c !== me && c.z > D + 5 ? c.side * 1.57 : 0; c.h += wrap(to - c.h) * Math.min(1, dt * 4); c.vx = Math.sin(c.h) * c.exit; c.vz = Math.cos(c.h) * c.exit; c.x += c.vx * dt; c.z += c.vz * dt; c.f = c.exit; c.l = 0; c.st = 0; c.hop = Math.max(0, c.hop); if (Math.abs(c.x) > 150 || (c !== me && (c.exit2 = (c.exit2 || 0) + dt) > 7)) { c.done = true; c.v.root.visible = false; }
}
function finish(ok) {
  state = 'over'; endT = 0; snd.musicStop(); snd.engine(0, false); const v = ok ? cartVal(me) : 0;
  if (ok) snd.play.cash(); else { snd.play.fail(); announce('Portes fermées, tu passes la nuit ici'); }
  const before = save.bank, bonus = ok ? Math.round(chaos / 10) : 0, total = v + bonus; if (ok) save.bank += me.items.length; const rec = total > save.best; if (rec) save.best = total; store();
  result = { ok, v, bonus, total, rec, before, n: ok ? me.items.length : 0 };
}
function ticket() {
  state = 'end'; const r = result, rows = $('rows'); rows.replaceChildren(); const line = (a, b, cl = '') => { const d = document.createElement('div'); d.className = cl; const x = document.createElement('span'), y = document.createElement('b'); x.textContent = a; y.textContent = b; d.append(x, y); rows.append(d); };
  $('endT').textContent = r.ok ? (r.total > 900 ? 'Razzia !' : 'Évadé !') : 'Enfermé';
  if (r.ok) { const g = new Map(); for (const i of me.items) g.set(i.type, (g.get(i.type) || 0) + 1); const plain = me.items.filter(i => !i.lux); for (const [t, n] of [...g].filter(q => PRODUCTS[q[0]].lux).sort((a, b) => PRODUCTS[b[0]].price * b[1] - PRODUCTS[a[0]].price * a[1])) line(PRODUCTS[t].name + (n > 1 ? ` x${n}` : ''), `${PRODUCTS[t].price * n} €`, PRODUCTS[t].lux ? 'on' : ''); if (plain.length) line(`Courses ordinaires x${plain.length}`, `${plain.reduce((a, i) => a + val(i), 0)} €`); if (r.bonus) line(`Prime de chaos (${chaos} pts)`, `${r.bonus} €`, 'on'); } else line(`${me.items.length} article${me.items.length > 1 ? 's' : ''} perdu${me.items.length > 1 ? 's' : ''}`, '0 €');
  if (knocked + downs + near + dodges) line(`${knocked} bousculade${knocked > 1 ? 's' : ''}, ${downs} crash${downs > 1 ? 's' : ''}, ${near} frôlement${near > 1 ? 's' : ''}, ${dodges} esquive${dodges > 1 ? 's' : ''}`, '');
  $('total').textContent = r.total; $('stamp').hidden = !r.ok; $('code').textContent = `*${String(r.total).padStart(5, '0')}*`; if (r.ok) line('Total payé', '0 €'); $('record').textContent = r.rec && r.total ? 'Nouveau record !' : `Record : ${save.best} €`;
  const sc = carts.map(c => ({ n: c.name, c: c.color, v: c === me ? r.total : c.out ? c.total : 0, me: c === me })).sort((a, b) => b.v - a.v);
  $('rank').replaceChildren(...sc.map((s, i) => { const l = document.createElement('li'); if (s.me) l.className = 'me'; const d = document.createElement('i'); d.style.background = s.c; const n = document.createElement('span'); n.textContent = `${i + 1}. ${s.n}`; const v = document.createElement('b'); v.textContent = s.v ? `${s.v} €` : r.ok ? 'encore dedans' : 'enfermé'; l.append(d, n, v); return l; }));
  const un = CARTS.find(c => r.before < c.need && save.bank >= c.need && !save.unl.includes(c.id)), nx = CARTS.find(locked), pr = nx ? CARTS[CARTS.indexOf(nx) - 1].need : 0; if (un) { save.unl.push(un.id); store(); }
  $('unlockT').textContent = un ? `${un.name} débloqué !` : nx ? `${nx.name} : ${save.bank} / ${nx.need} articles rapportés` : 'Tous les caddies sont débloqués'; $('unlock').classList.toggle('new', !!un); $('bar').style.width = nx && !un ? `${Math.max(0, (save.bank - pr) / (nx.need - pr)) * 100}%` : '100%'; show('end'); $('again').focus({ preventScroll: true });
}

// ───────── Pose et animation d'un caddie ─────────
function place(c, dt) {
  const v = c.v, sp = Math.hypot(c.vx, c.vz); c.hopv -= 22 * dt; c.hop = Math.max(c.gr || 0, c.hop + c.hopv * dt); if (c.wreck > 0) { c.wreck -= dt; c.v.piv.rotation.z = c.tum * Math.PI * 2 * Math.max(0, Math.min(1, (c.wreck - 0.55) / 0.95)); } else c.v.piv.rotation.z = 0; c.v.piv.rotation.x = c.flip - (c.onR ? 0.215 * Math.cos(c.h - c.onR.h) : 0); if (c.hop <= (c.gr || 0) && c.hopv < 0) { if (c.hopv < -3) c.sqv += 1.4; c.hopv = 0; }
  c.sqv += (-c.sq * 190 - c.sqv * 13) * dt; c.sq = clamp(c.sq + c.sqv * dt, -0.3, 0.38);
  const lean = clamp((c.st || 0) * sp * 0.016 * (c.drift ? 2 : 1), -0.32, 0.32), af = ((c.f || 0) - (c.pf || 0)) / Math.max(dt, 0.001); c.pf = c.f || 0; c.roll += (lean - c.roll) * Math.min(1, dt * 9); c.pitch += (clamp(-af * 0.0075, -0.16, 0.16) - c.pitch) * Math.min(1, dt * 7); c.wob += dt * (4 + sp * 2.4);
  v.root.position.set(c.x, c.hop, c.z); v.root.rotation.y = c.h + (c.drift ? -c.dir * 0.24 : 0) * 1; const j = Math.min(1, sp / 10);
  v.body.rotation.set(c.pitch + Math.sin(c.wob * 2.3) * 0.008 * j, 0, c.roll + Math.sin(c.wob * 1.7) * 0.012 * j); v.body.scale.set(1 + c.sq * 0.42, 1 - c.sq * 0.62, 1 + c.sq * 0.3); v.body.position.y = Math.abs(Math.sin(c.wob * 3.1)) * 0.016 * j;
  v.wheels.forEach((w, i) => { w.wheel.rotation.x += (c.f || 0) * dt / w.r; const crazy = i === 2 ? Math.sin(c.wob * 4.2) * (0.25 + j * 0.45) : 0; w.pivot.rotation.y = w.front ? -(c.st || 0) * 0.5 + crazy : 0; });
  c.v.root.visible = !c.done && !(c.inv > 0 && c.stun <= 0 && c.inv < 1.1 && Math.sin(clock * 34) > 0.45);
  const slip = Math.abs(c.l || 0) > 2.2; if ((slip || c.drift) && c.hop < 0.05 && sp > 3) { c.skd += sp * dt; const s = Math.sin(v.root.rotation.y), k = Math.cos(v.root.rotation.y); if (c.skd > 0.3) { c.skd = 0; for (const x of [-0.34, 0.34]) fx.skid(c.x + x * k - s * 0.5, c.z - x * s - k * 0.5, Math.atan2(c.vx, c.vz)); if (R() < 0.5) fx.puff(c.x - s * 0.7, 0.15, c.z - k * 0.7, undefined, 1, 0.5, 0.34); } if (c.lvl) for (const x of [-0.36, 0.36]) if (R() < dt * 55) fx.spark(c.x + x * k - s * 0.6, 0.1, c.z - x * s - k * 0.6, c.lvl === 2 ? '#ff7a2a' : '#8fd0ff', 1, 4, -c.vx * 0.2, -c.vz * 0.2); }
  if (c.boost > 0 && R() < dt * 45) fx.puff(c.x - Math.sin(c.h) * 0.8, 0.25, c.z - Math.cos(c.h) * 0.8, undefined, 1, 0.6, 0.3);
}

const cctx = { clear, keep, cam: camera, get clock() { return clock; }, path: (p, x, z) => steerPoint(p, x, z), clang: c => { const n = clamp(1 - Math.hypot(c.x - me.x, c.z - me.z) / 26, 0, 1); if (n > 0.1) snd.play.crash(0.35, n * 0.6); fx.spark(c.x, 0.2, c.z, '#ffcf7a', 6, 4); }, check: (c, r, v) => { const n = clamp(1 - Math.hypot(c.x - me.x, c.z - me.z) / 26, 0, 1); snd.play.crash(0.6, n); fx.spark(c.x, 0.7, c.z, '#ffe08a', 16, 8, r.vx * 0.5, r.vz * 0.5); for (let i = 0; i < 4; i++) fx.debris(Math.floor(R() * 2), c.x, 0.9, c.z, '#ffffff', { vx: r.vx * (0.5 + R() * 0.6) + (R() - 0.5) * 6, vz: r.vz * (0.5 + R() * 0.6) + (R() - 0.5) * 6, vy: 3 + R() * 5, wx: R() * 14 - 7, wz: R() * 14 - 7 }); if (r === me) { gain(0.1, 'Éjecté !'); mayhem(10, null, 0.1); shake = Math.max(shake, 0.3); freeze = 0.03; kick = Math.max(kick, 0.4); } }, get carts() { return state === 'menu' ? [] : carts; }, get me() { return me; }, brawl: p => { const n = clamp(1 - Math.hypot(p.x - me.x, p.z - me.z) / 30, 0, 1); fx.paper(p.x, 1.2, p.z, 10); fx.puff(p.x, 0.4, p.z, undefined, 3); if (n) { snd.play.bump(n * 0.5); if (R() < 0.3) snd.play.mob(); } if (R() < 0.5) fx.debris(Math.floor(R() * 2), p.x, 1.2, p.z, '#ffffff', { vx: (R() - 0.5) * 7, vz: (R() - 0.5) * 7, vy: 4 + R() * 4, wx: R() * 14 - 7, wz: R() * 14 - 7 }); }, yell: (p, t) => { if (Math.hypot(p.x - me.x, p.z - me.z) < 26) pop(t, p.x, 2.1, p.z, 'say'); }, shout: (p, t, c) => { if (c === me) pop(t, p.x, 2.1, p.z, 'say'); }, hit: (p, c) => { fx.paper(p.x, 1.2, p.z, 14); fx.puff(p.x, 0.4, p.z, undefined, 4); const n = clamp(1 - Math.hypot(p.x - me.x, p.z - me.z) / 18, 0, 1); snd.play.bump(n); if (c === me) { shake = Math.max(shake, 0.25); knocked++; const o = p.old_; mayhem(o === 'mamie' ? 100 : o === 'papy' ? 60 : 20, o === 'mamie' ? 'Mamie renversée' : o === 'papy' ? 'Papy renversé' : p.mob ? 'Dans le tas' : 'Bousculade', p.mob ? 0.05 : o ? 0.55 : 0.22); pop(o === 'mamie' ? ['Garnement !', 'Ma hanche !', 'De mon temps...', 'Chenapan !'][Math.floor(R() * 4)] : 'Aïe !', p.x, 2.1, p.z, 'say'); } } };
// ambiance : poussière dans la lumière, brume froide sur les surgelés
let lodT = 0;
function ambience(dt) {
  if (me && me.boost > 0 && me.hop < 0.4) for (const x of [-0.32, 0.32]) { const s = Math.sin(me.h), k = Math.cos(me.h); if (R() < dt * 60) fx.spark(me.x + x * k - s * 0.6, 0.08, me.z - x * s - k * 0.6, me.burn ? '#ff8a2a' : '#8fd0ff', 1, 3, -me.vx * 0.12, -me.vz * 0.12); if (R() < dt * 26) fx.puff(me.x + x * k - s * 0.8, 0.12, me.z - x * s - k * 0.8, undefined, 1, 0.5, 0.2); }
  if (me && Math.hypot(me.vx, me.vz) > 24 && R() < dt * 10) fx.paper(me.x + (R() - 0.5) * 3, 0.1, me.z + (R() - 0.5) * 3, 1, ['#f3e8d2', '#ffffff'], 3);
  if (R() < dt * 9) { const x = 84 + R() * 35, z = -62 + R() * 78; fx.smoke.add({ x, y: 0.25 + R() * 0.3, z, vx: (R() - 0.5) * 0.8, vz: (R() - 0.5) * 0.8, life: 4 + R() * 3, s: 2.2 + R() * 1.6, grow: 0.7, a: 0.15, c: '#cfe9f2', w: 0.15 }); }
  if (me && R() < dt * 5) fx.smoke.add({ x: me.x + (R() - 0.5) * 24, y: 2 + R() * 4, z: me.z + (R() - 0.5) * 24, vx: 0.2, life: 5, s: 0.045, grow: 0, a: 0.8, c: '#ffe9c4' });
}
// ───────── Boucle ─────────
export function update(dt) {
  clock += dt; if (state === 'menu') { me && (me.h += dt * 0.55, me.v.root.rotation.y = me.h); startMenuRobot(dt); updItems(dt); fx.update(dt, keep); return; }
  if (state === 'count') { countT -= dt; if (countT <= 0) { countN--; countT = 0.75; const el = $('count'); el.textContent = countN > 0 ? countN : countN === 0 ? 'Foncez !' : ''; el.classList.remove('go'); void el.offsetWidth; el.classList.add('go'); if (countN >= 0) snd.play.count(countN === 0); if (countN === 0) { state = 'play'; snd.musicStart(); } } }
  const live = state === 'play' || state === 'over';
  if (state === 'play') { const was = Math.ceil(time); time -= dt; if (time < 10.5 && Math.ceil(time) < was) snd.play.tick(); if (time <= 0) { time = 0; finish(false); } else director(dt); }
  if (live) {
    for (const c of carts) { if (c.out) { leave(c, dt); continue; } const u = c.ai ? think(c, dt) : state === 'play' ? input : { steer: 0, gas: 0 }; drive(c, u, dt); ramps(c, dt); wallHit(c); const h = c.hop > 0.6 ? 0 : fx.shove(c.x, c.z, c.vx, c.vz); if (h) { c.vx *= 0.96; c.vz *= 0.96; if (h > 3) { const n = clamp(1 - Math.hypot(c.x - me.x, c.z - me.z) / 16, 0, 1); snd.play.cans(n); if (c === me) { shake = Math.max(shake, 0.18); pop('Strike !', c.x, 1.9, c.z, 'gold'); mayhem(15); } } } }
    for (let i = 0; i < carts.length; i++) for (let j = i + 1; j < carts.length; j++) if (!carts[i].out && !carts[j].out) cartHit(carts[i], carts[j]);
    for (const c of carts) if (!c.out && (state === 'play' || c.ai) && time > 0) escape(c); if (robot) updRobot(dt); if (state === 'play') nearMiss(dt); updGuards(dt);
  } else for (const c of carts) { c.st = 0; }
  ambience(dt); guideTo(dt); for (const c of carts) place(c, dt); updItems(dt); fx.update(dt, keep);
  if (state === 'play') snd.engine(Math.hypot(me.vx, me.vz), me.drift, me.boost > 0); if (state === 'over' && (endT += dt) > (result.ok ? 1.9 : 2.4)) ticket();
}
function guideTo(dt) {
  if (state !== 'play') { guide.visible = false; return; }
  if ((guideT -= dt) < 0) { guideT = 0.25; const f = flood(me.x, me.z); let b = 1e9, g = null; const flee = time < 42 || rareOf(me); if (!flee) for (const i of rares) { const q = i.st === 'cart' ? i.c : i.st === 'floor' ? i : null; if (!q || q.out) continue; const d = f[cell(q.x, q.z)]; if (d >= 0 && d < b) { b = d; g = [q.x, q.z]; } } if ((flee || !g && load(me) > 0.6) && me.items.length) for (const e of EXITS) { const d = f[cell(e.x, D - 2)]; if (d >= 0 && d < b) { b = d; g = [e.x, D - 2]; } } guide.visible = !!g && b > 2; if (g) { const [x, z] = steerPoint(me, ...g); guideA = Math.atan2(x - me.x, z - me.z); } }
  guide.rotation.y += wrap(guideA - guide.rotation.y) * Math.min(1, dt * 9); const l = 1.62 + Math.sin(clock * 6) * 0.07; guide.position.set(me.x + Math.sin(guide.rotation.y) * l, 0.03, me.z + Math.cos(guide.rotation.y) * l);
}
function view(dt) {
  if ((lodT -= dt) < 0) { lodT = 0.4; lights.lod(camera.position); }
  const asp = innerWidth / innerHeight, por = asp < 0.8;
  if (state === 'menu') { const wide = innerWidth > 800; V.set((wide ? 0.75 : 0) + 2, por ? 2.2 : 1.3, 53.5 + (por ? 2.4 : 0)); camera.position.copy(V); camera.position.x += Math.sin(clock * 0.25) * 0.35; camera.lookAt((wide ? -1.3 : 0) + 2, por ? 0.72 : 0.62, 47.6); camera.fov = por ? 52 : 46; camera.updateProjectionMatrix(); cam.p.copy(camera.position); playerRing.visible = guide.visible = false; post.grade.uniforms.speed.value = 0; }
  else if (me) {
    const sp = Math.hypot(me.vx, me.vz), mv = sp > 2 && !me.out && me.stun <= 0 ? wrap(Math.atan2(me.vx, me.vz) - me.h) : 0, look = me.h + clamp(mv, -0.7, 0.7) * (me.f > 0 ? 0.35 : 0);
    if (me.out) cam.h += wrap(-cam.h) * Math.min(1, dt * 2); else if (me.stun <= 0) cam.h += wrap(look - cam.h) * (1 - Math.exp(-dt * 4.2)); const s = Math.sin(cam.h), k = Math.cos(cam.h);
    kick = Math.max(0, kick - dt * 1.6); const F = clamp(sp / (34 * SF), 0, 1), pile = clamp((me.items.length - RIM) / 28, 0, 1), dist = (por ? 7.4 : touch ? 6 : 4.9) - F * 0.8 + kick * 1.3 + pile, ht = (por ? 5.3 : touch ? 3.6 : 2.7) - F * 0.5 + pile * 0.9;
    const lag = 1 / (11 + F * 10), ax = me.x + me.vx * lag * 0.8, az = Math.min(me.z, D + 15) + me.vz * lag * 0.8; V.set(clamp(ax - s * dist, -W + 0.5, W - 0.5), ht + me.hop * 0.45 + (me.gr || 0) * 0.3, clamp(az - k * dist, -D + 0.5, D + 12)); const cut = Math.max(0, dist - Math.hypot(V.x - ax, V.z - az)); V.y += cut * 0.45;
    cam.p.lerp(V, 1 - Math.exp(-dt * (11 + F * 10))); V.set(ax + s * 6, 1.0 + me.hop * 0.4, az + k * 6); cam.t.lerp(V, 1 - Math.exp(-dt * 16)); camera.position.copy(cam.p); let look3 = cam.t;
    shake = Math.max(0, shake - dt * 1.7); const rum = me.air > 0 ? 0 : Math.max(0, F - 0.55) * 0.05 + (me.boost > 0 ? 0.022 : 0), q = shake * shake * 0.9 + rum; camera.position.x += (R() - 0.5) * q; camera.position.y += (R() - 0.5) * q; let fov = (por ? 66 : 60) + F * (touch ? 14 : 22) + (me.boost > 0 ? 9 : 0) + kick * 8 + fovKick * 0.5;
    if (tk) { tk.t -= dt; tk.a += dt * 0.55; const c = tk.c; V.set(clamp(c.x + Math.sin(tk.a) * 6.4, -W + 1, W - 1), 1.35, clamp(c.z + Math.cos(tk.a) * 6.4, -D + 1, D)); camera.position.copy(V); look3 = V.set(c.x, 0.9 + c.hop * 0.8, c.z); fov = 46; if (tk.t < 0) { tk = null; kick = 0.8; } }
    camera.lookAt(look3); camera.rotateZ((R() - 0.5) * q * 0.09 + (tk ? 0.06 : me.roll * -0.16));
    fovKick *= Math.exp(-dt * 3); camera.fov += (fov - camera.fov) * (tk ? 1 : 1 - Math.exp(-dt * 7)); camera.updateProjectionMatrix(); const g = post.grade.uniforms; g.speed.value += ((tk ? 0 : me.boost > 0 ? 1 : clamp((sp / SF - 13) / 16, 0, 0.55)) - g.speed.value) * Math.min(1, dt * 7); g.tilt.value = tk ? 1.4 : 0.35;
    playerRing.visible = !me.out; playerRing.position.set(me.x, 0.018, me.z); lights.head.position.set(me.x - Math.sin(me.h) * 1.6, 3, me.z - Math.cos(me.h) * 1.6); lights.head.target.position.set(me.x + Math.sin(me.h) * 6, 0.2, me.z + Math.cos(me.h) * 6);
  }
  const f = me ? me : { x: 0, z: 0 }, fx0 = f.x, fz0 = Math.min(f.z, D + 15); const sh = 52 / 2048, X = Math.round((fx0 + Math.sin(cam.h) * 14) / sh) * sh, Z = Math.round((fz0 + Math.cos(cam.h) * 14) / sh) * sh;
  lights.sun.position.set(X + 15, 32, Z + 9); lights.sun.target.position.set(X, 0, Z); const d = dark; lights.sun.intensity = 1.15 - d * 0.95; GI.gK.value = d; scene.environmentIntensity = 0.8 - d * 0.45; renderer.toneMappingExposure = 1 - 0.3 * (1 - d) * Math.exp(-X * X / 110); lights.glowV.color.setScalar(2.6 - d * 2.25); lights.cones.material.opacity = 0.06 + d * 0.09; lights.sign.emissiveIntensity = 0.5 + d * 0.5; scene.fog.color.set('#5a4e40').lerp(new THREE.Color('#0d1316'), d); fx.smoke.m.material.uniforms.lum.value = 0.85 - d * 0.5; lights.flash.intensity *= Math.exp(-dt * 9); post.grade.uniforms.t.value = (clock * 7) % 10; post.grade.uniforms.wave.value += dt * 1.5; if (state === 'menu') post.grade.uniforms.tilt.value = 1.5; lights.head.intensity = d * 90;
  lights.refl.material.uniforms.k.value = 0.27 + d * 0.16; post.grade.uniforms.dark.value = d; post.grade.uniforms.hit.value *= Math.exp(-dt * 6); post.bloom.strength = 0.26 + d * 0.16;
}

// ───────── Interface ─────────
function show(id) { for (const s of ['menu', 'hud', 'end', 'pause']) $(s).hidden = s !== id && !(id === 'pause' && s === 'hud'); }
function pop(t, x, y, z, cl = '') { V.set(x, y, z).project(camera); if (V.z > 1) return; const d = document.createElement('div'); d.className = 'pop ' + cl; d.textContent = t; d.style.left = clamp((V.x * 0.5 + 0.5) * 100, 12, 88) + '%'; d.style.top = clamp((-V.y * 0.5 + 0.5) * 100, 18, 85) + '%'; d.style.setProperty('--r', (R() * 12 - 6) + 'deg'); $('pops').append(d); setTimeout(() => d.remove(), 900); }
let annT; function announce(t) { const a = $('ann'); a.textContent = t; a.classList.remove('on'); void a.offsetWidth; a.classList.add('on'); clearTimeout(annT); annT = setTimeout(() => a.classList.remove('on'), 2800); }
const mm = $('map').getContext('2d'), MS = 1.5, plan = document.createElement('canvas'); let hudT = 0;
{ plan.width = 360; plan.height = 252; const g = plan.getContext('2d'); g.beginPath(); g.roundRect(0, 0, 360, 252, 20); g.clip(); g.fillStyle = '#2a2722'; g.fillRect(0, 0, 360, 252); for (const z of ZONES) { g.fillStyle = z.c; g.globalAlpha = 0.62; g.fillRect((z.x0 + W) * MS, (z.z0 + D) * MS, (z.x1 - z.x0) * MS, (z.z1 - z.z0) * MS); } g.globalAlpha = 0.42; g.fillStyle = '#14120f'; for (const q of solids) g.fillRect((q.x0 + W) * MS, (q.z0 + D) * MS, (q.x1 - q.x0) * MS, (q.z1 - q.z0) * MS); }
function hud(force) {
  if (!force && (hudT = (hudT + 1) % 3)) { tags(); return; } const t = Math.max(0, Math.ceil(time)); $('time').textContent = `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`; $('time').classList.toggle('hot', t <= 30);
  $('cap').textContent = `${me.items.length}/${me.def.cap} articles`; $('eur').textContent = cartVal(me); $('eur').parentNode.classList.toggle('long', cartVal(me) > 999); $('gripW').classList.toggle('on', !!me.grip && state === 'play'); slots(); $('capB').style.width = `${load(me) * 100}%`; $('haul').classList.toggle('over', me.items.length > RIM); $('chaosN').textContent = chaos; const lv = Math.floor(alert); $('wanted').hidden = alert < 0.25; [...$('wanted').children].forEach((e, i) => { e.classList.toggle('on', lv > i); e.style.setProperty('--k', clamp(alert - i, 0, 1)); }); $('bBoost').style.setProperty('--k', me.nos); $('bBoost').classList.toggle('ready', me.nos > 0.06); $('nosB').style.width = `${me.nos * 100}%`; $('nos').classList.toggle('burn', !!me.burn); $('kmh').textContent = Math.round(Math.hypot(me.vx, me.vz) * 7 / SF);
  // plan du magasin
  const s = MS, X = x => (x + W) * s, Z = z => (z + D) * s, dot = (x, z, r, c) => { mm.fillStyle = c; mm.beginPath(); mm.arc(X(x), Z(z), r, 0, 7); mm.fill(); }; mm.clearRect(0, 0, 360, 252); mm.drawImage(plan, 0, 0);
  { const hot = time < 60 || rareOf(me); mm.fillStyle = hot && Math.sin(clock * 9) > 0 ? '#ffffff' : '#35c46f'; for (const e of EXITS) mm.fillRect(X(e.x - e.w / 2), Z(CZ - (hot ? 3 : 0)), e.w * s, (hot ? 11 : 8) * s); }
  for (const i of items) if (!i.lux && i.st === 'stand') { mm.fillStyle = '#f3e8d28c'; mm.fillRect(X(i.x) - 1.5, Z(i.z) - 1.5, 3, 3); }
  for (const g of crowd.guards) { const hot = g.mode === 'chasse' || g.mode === 'grip'; dot(g.x, g.z, hot ? 9 : 5.5, '#0b1b3a'); dot(g.x, g.z, hot ? 6.5 : 4, hot && Math.sin(clock * 14) > 0 ? '#ffffff' : '#4aa3ff'); }
  for (const i of items) if (i.lux && i.st === 'floor') { const q = 19 + Math.sin(clock * 6) * 2; dot(i.x, i.z, q, '#e5141e'); dot(i.x, i.z, q - 3.5, '#ffe01a'); mm.drawImage(PRODUCTS[i.type].img, X(i.x) - 15, Z(i.z) - 15, 30, 30); }
  if (robot) dot(robot.x, robot.z, 10, '#ff7a1a'); for (const c of carts) if (!c.out && c !== me) { const has = rareOf(c); if (has) { const q = 19 + Math.sin(clock * 8) * 2; dot(c.x, c.z, q, c.color); dot(c.x, c.z, q - 4, '#ffe01a'); mm.drawImage(PRODUCTS[has.type].img, X(c.x) - 15, Z(c.z) - 15, 30, 30); } else { dot(c.x, c.z, 9, '#111'); dot(c.x, c.z, 7, c.color); } }
  mm.save(); mm.translate(X(me.x), Z(Math.min(me.z, D - 1))); mm.rotate(-me.h); mm.fillStyle = '#e5141e'; mm.strokeStyle = '#fff'; mm.lineWidth = 3; mm.beginPath(); mm.moveTo(0, 17); mm.lineTo(11, -11); mm.lineTo(-11, -11); mm.closePath(); mm.fill(); mm.stroke(); mm.restore(); tags();
}
let slotK = ''; function slots() { // les trois objets rares de la partie, et qui les a
  const L = [0, 1, 2].map(i => { const it = rares[i]; if (!it) return ['', '?', '']; const c = it.st === 'cart' ? it.c : null; return [PRODUCTS[it.type].icon, !c ? 'libre' : c === me ? 'toi' : c.out ? 'parti' : c.name, !c ? 'free' : c === me ? 'mine' : c.out ? 'gone' : 'held', c?.color]; }), k = L.map(q => q[1] + q[2]).join(); if (k === slotK && $('rares').children.length) return; slotK = k;
  $('rares').replaceChildren(...L.map(([ic, t, cl, col]) => { const d = document.createElement('div'); d.className = cl; if (col) d.style.setProperty('--c', col); if (ic) { const im = new Image(); im.src = ic; im.alt = ''; d.append(im); } const b = document.createElement('b'); b.textContent = t; d.append(b); return d; }));
}
function tags() {
  // repères des précieux : toujours visibles, collés au bord de l'écran s'ils sont hors champ
  const edge = []; for (const i of rares) { const o = i.st === 'cart' ? i.c : i.st === 'floor' ? i : null, on = o && o !== me && !o.out && state === 'play'; if (!i.tag) continue; i.tag.style.display = on ? '' : 'none'; if (!on) continue; const who = i.st === 'cart'; i.tag.classList.toggle('held', who); i.tag.style.setProperty('--c', who ? o.color : '#e5141e'); V.set(o.x, who ? 3.4 : 3.6, o.z).project(camera); let x = V.x, y = V.y; const behind = V.z > 1, out = behind || Math.abs(x) > 1 - 170 / innerWidth || y > (innerHeight < 500 ? 0.3 : 0.55) || y < -0.8; if (out) { const a = wrap(Math.atan2(o.x - me.x, o.z - me.z) - cam.h); const mxx = 1 - 170 / innerWidth; x = clamp(-Math.sin(a) * 1.5, -mxx, mxx); y = clamp(Math.cos(a) * 0.62 - 0.12, touch ? -0.2 : -0.16, innerHeight < 500 ? 0.12 : 0.36); const gap = 128 / innerHeight; for (let q = 0; q < 4; q++) for (const e of edge) if (Math.abs(e[0] - x) < 0.4 && Math.abs(e[1] - y) < gap) y = e[1] - gap; edge.push([x, y]); } i.tag.classList.toggle('out', out); i.tag.style.transform = `translate(-50%,-50%) translate(${(x * 0.5 + 0.5) * innerWidth}px,${(-y * 0.5 + 0.5) * innerHeight}px)`; i.tag.lastChild.textContent = `${who ? o.name + ', ' : ''}${Math.round(Math.hypot(o.x - me.x, o.z - me.z))} m`; }
  for (const c of carts) if (c.tag) { V.set(c.x, 2.15, c.z); const near = V.distanceTo(camera.position); V.project(camera); const vis = V.z < 1 && near < 42 && !c.out && Math.abs(V.x) < 1.05 && Math.abs(V.y) < 1.05; c.tag.style.display = vis ? '' : 'none'; if (!vis) continue; c.tag.style.transform = `translate(-50%,-100%) translate(${(V.x * 0.5 + 0.5) * innerWidth}px,${(-V.y * 0.5 + 0.5) * innerHeight}px) scale(${clamp(13 / near, 0.6, 1)})`; const h = [...new Set(c.items.filter(i => i.lux).map(i => i.type))], key = h.join() + '|' + c.items.length; if (c.tagK !== key) { c.tagK = key; const s = c.tag.lastChild; s.replaceChildren(...h.map(t => { const im = new Image(); im.src = PRODUCTS[t].icon; im.alt = PRODUCTS[t].name; return im; })); c.tag.classList.toggle('has', h.length > 0); } }
}
function startMenuRobot(dt) { if (!robot) startRobot(); updRobot(dt, true); }
function menuScene() { clearRound(); props(); const d = CARTS[save.cart]; me = makeEntity(d.id, d.color, 'Toi', false); me.x = 2; me.z = 48; me.h = 0.7; carts = [me]; place(me, 0.016); [0, 1, 3, 4, 6, 7, 9, 10, 13, 15, 16, 5, 1, 7, 0, 15, 6, 12, 18, 23].slice(0, d.cap).forEach(t => { const it = spawnItem(t, me.x, me.z); it.st = 'cart'; it.c = me; it.i = itemN++; me.v.body.add(it.m); it.m.scale.setScalar(it.lux ? 0.95 : 0.8); me.items.push(it); }); relayout(me); for (const i of me.items) i.m.position.set(i.tx, i.ty, i.tz); for (const q of SPOTS) q.it = spawnItem(q.type, q.x, q.z); crowd.spawn(); dark = 0; tubesOff = 0; lights.tubes.forEach(t => t.visible = true); time = ROUND; post.grade.uniforms.speed.value = 0; }
let sel = clamp(save.cart, 0, 3);
function card() { const d = CARTS[sel], lock = locked(d); $('cName').textContent = d.name; $('cDesc').textContent = lock ? `Rapporte ${d.need} articles (${save.bank} pour l'instant)` : d.desc; d.stats.forEach((v, i) => { $('s' + i).textContent = v; }); $('cBar').textContent = `*${d.id.toUpperCase()}*`; $('cNo').textContent = `${sel + 1}/4`; $('play').disabled = lock; $('play').textContent = lock ? 'Verrouillé' : 'Jouer'; $('best').textContent = save.best ? `Ton record : ${save.best} €. Rien payé.` : 'Remplis ton caddie. Ne paie pas. Sors.'; }
function choose(d) { sel = (sel + d + 4) % 4; const real = save.cart; save.cart = sel; menuScene(); me.sqv = 3; place(me, 0.016); if (locked(CARTS[sel])) save.cart = real; else store(); card(); }
function menu() { state = 'menu'; snd.musicStop(); snd.engine(0, false); sel = save.cart; menuScene(); card(); show('menu'); }
let paused = false; function togglePause(on) { if (state !== 'play' && state !== 'count') return; paused = on ?? !paused; show(paused ? 'pause' : 'hud'); if (paused) snd.engine(0, false); }
const start = () => { snd.initAudio(); snd.setMuted(save.muted); paused = false; if (!locked(CARTS[sel])) save.cart = sel; newRound(); };
$('play').onclick = start; $('again').onclick = start; $('toMenu').onclick = menu; $('quit').onclick = () => { paused = false; menu(); }; $('resume').onclick = () => togglePause(false); $('bPause').onclick = () => togglePause(true); $('prev').onclick = () => choose(-1); $('next').onclick = () => choose(1);
const mute = () => { $('mute').textContent = $('mute2').textContent = save.muted ? 'Activer le son' : 'Couper le son'; }; for (const b of ['mute', 'mute2']) $(b).onclick = () => { save.muted = !save.muted; store(); mute(); snd.setMuted(save.muted); }; mute();

let last = performance.now(), manual = false;
export function frame(dt) { readInput(); if (!paused) { let s = dt; if (freeze > 0) { freeze -= dt; s = 0.0008; } else if (tk) s = dt * 0.2; else if (slow > 0) { slow -= dt; s = dt * 0.4; } const n = Math.max(1, Math.ceil(s / 0.0084)); for (let i = 0; i < n; i++) update(s / n); if (state !== 'count' && state !== 'end') crowd.update(s, clock, cctx); view(dt); if (state !== 'menu' && state !== 'end') hud(); } snd.musicTick(); }
function loop(t) {
  if (!manual) requestAnimationFrame(loop); else return; const dt = Math.min(0.05, (t - last) / 1000); const raw = t - last; last = t; if (dt <= 0) return; frame(dt); if (!(paused || state === 'end') || clock % 1 < 0.5) post.comp.render(dt);
  if (raw < 250 && !paused) { fpsAcc += raw; if (++fpsN === 90) { const ms = fpsAcc / 90; fpsAcc = fpsN = 0; if (ms > 25 && quality > 0) { quality--; resize(); } } }
}
menu(); view(0.016); $('load').remove(); document.body.classList.add('ready'); requestAnimationFrame(loop);
window.__g = { frame, update, crowdStep: d => crowd.update(d, clock, cctx), get s() { return { state, time, me, carts, items, robot, alert, chaos, hits, knocked, dark, result, cam, jumps, dodges, downs, near, crowd, tk }; }, set(o) { if ('time' in o) time = o.time; if ('state' in o) state = o.state; if ('dark' in o) dark = o.dark; if ('q' in o) { quality = o.q; resize(); } }, stop() { manual = true; }, render() { post.comp.render(0.016); }, input, start, think, bot(v) { me.ai = v; me.nerve = 0.6; }, info: renderer.info, mayhem, dropLux, lane: () => plan3, get rares() { return rares; }, spawnItem, grab, aid: v => { AIDX = v; } };

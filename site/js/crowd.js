import * as THREE from 'three';
import { json, tex, geom, half, lit } from './assets.js';
import { asset, MAT } from './models.js';
// Personnages réalistes (Microsoft Rocketbox, licence MIT), convertis dans Blender : squelette 22 os,
// animations stockées dans une texture, un InstancedMesh par modèle.
const R = Math.random, pick = a => a[Math.floor(R() * a.length)];
const SHOUT = ['Hé !', 'Oh là !', 'Doucement !', 'Non mais ça va ?', 'Mes œufs !', 'Oups !'], wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const SKIN = { vhead: 'attribute vec4 aJ,aW,aA; uniform highp sampler2D bT; uniform float bN; mat4 bM(float j,float f){ ivec2 p=ivec2(int(j)*3,int(f)); vec4 a=texelFetch(bT,p,0),b=texelFetch(bT,p+ivec2(1,0),0),c=texelFetch(bT,p+ivec2(2,0),0); return transpose(mat4(a,b,c,vec4(0,0,0,1))); } mat4 sk(float f){ return bM(aJ.x,f)*aW.x+bM(aJ.y,f)*aW.y+bM(aJ.z,f)*aW.z+bM(aJ.w,f)*aW.w; }',
  preN: 'mat4 sM=sk(aA.x)*(1.-aA.z)+sk(aA.y)*aA.z;', postN: 'objectNormal=mat3(sM)*objectNormal;', postV: 'transformed=(sM*vec4(transformed,1.)).xyz;' };
export async function loadPerson(i, cap) {
  const [d, map, nm] = await Promise.all([json(`p${i}.json`), tex(`p${i}.webp`, { rep: false, an: 4 }), tex(`p${i}n.webp`, { srgb: false, rep: false })]);
  const g = geom(d.mesh), bt = new THREE.DataTexture(null, d.nb * 3, d.frames, THREE.RGBAFormat, THREE.HalfFloatType); bt.image.data = half(d.bones); bt.needsUpdate = true;
  const aA = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4); aA.setUsage(THREE.DynamicDrawUsage); g.setAttribute('aA', aA);
  const u = { bT: { value: bt }, bN: { value: d.nb } }, m = new THREE.MeshStandardMaterial({ map, normalMap: nm, roughness: 0.72, alphaTest: 0.42, side: THREE.DoubleSide, envMapIntensity: 0.6 });
  Object.assign(m.userData, { u, preN: SKIN.preN, postN: SKIN.postN, postV: SKIN.postV }); lit(m, { rim: 0.55, vhead: SKIN.vhead, key: 'p' });
  const dm = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }); dm.onBeforeCompile = s => { Object.assign(s.uniforms, u); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + SKIN.vhead).replace('#include <begin_vertex>', `#include <begin_vertex>\n${SKIN.preN}\n${SKIN.postV}`); };
  const mesh = new THREE.InstancedMesh(g, m, cap); mesh.customDepthMaterial = dm; mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false; mesh.userData.noAO = 1;
  return { mesh, clips: d.clips, set: (k, a, b, t) => aA.setXYZW(k, a, b, t, 0), flush: () => { aA.needsUpdate = true; mesh.instanceMatrix.needsUpdate = true; } };
}

// ── Chaque client suit un vrai parcours : rayons, étals, file de caisse, sortie. Les employés sont à leur poste.
const HP = Math.PI / 2, SERVE = 2.45;
export function buildPosts(cols, segs, CZ, lanes) {
  const P = [], add = (k, x, z, h) => P.push({ k, x, z, h, who: null });
  for (const x of cols) for (const [a, b] of segs) for (const s of [-1, 1]) for (let z = a + 2; z < b - 1; z += 4.6) add('shelf', x + s * 1.78, z, -s * HP);
  for (const x of [-107, -93]) for (const c of [-56, -43, -30, -17, -4, 9]) for (const s of [-1, 1]) for (const o of [-2.6, 1.6]) add('fresh', x + s * 2.35, c + o, -s * HP);
  for (const x of [93, 107]) for (const c of [-54, -38, -22, -6, 10]) for (const s of [-1, 1]) for (const o of [-3, 2.5]) add('cold', x + s * 2.25, c + o, -s * HP);
  for (const x of [93, 107]) for (const [a, b] of [[26, 44], [52, 68]]) for (const s of [-1, 1]) for (let z = a + 2.5; z < b - 1; z += 5) add('shelf', x + s * 1.78, z, -s * HP);
  for (const [a, b] of [[-112, -48], [48, 112]]) for (let x = a; x <= b; x += 8) add('counter', x, -76.75, Math.PI);
  for (let x = -37; x < 40; x += 5.4) add('shelf', x, -81.1, Math.PI);
  for (const z of [37, 42, 47, 52, 56]) add('counter', -115.4, z, -HP); for (const [x, z] of [[-103, 32], [-103, 60], [-91, 39], [-91, 53]]) add('fresh', x + 2.6, z, -HP);
  for (const x of [-22, 22]) for (const o of [-1.8, 0.2, 2]) add('fresh', x + o, 62.2, Math.PI);
  return { list: P, lanes: lanes.map(x => ({ x, q: [] })), CZ };
}
export class Crowd {
  static async create(scene, n, staff, posts, gp) { const NM = 10, per = Math.ceil(n / NM), need = [...Array(NM).fill(per), ...[10, 11].map(m => staff.filter(s => s.m === m).length), 1, staff.filter(s => s.m === 13).length, ...[14, 15].map(m => gp.filter(g => g.m === m).length)], models = await Promise.all(need.map((c, i) => loadPerson(i, c))); return new Crowd(scene, n, staff, models, per, posts, gp); }
  constructor(scene, n, staff, models, per, posts, gp) {
    this.models = models; this.posts = posts; this.p = []; this.n = per * 10; const col = new THREE.Color();
    const mk = (m, st) => ({ m, st, col: col.setHSL(0.08, 0.05 + R() * 0.1, st ? 0.98 : 0.8 + R() * 0.2).clone(), x: 0, z: 0, y: 0, vy: 0, h: 0, vx: 0, vz: 0, s: 'idle', t: 0, sc: 0.96 + R() * 0.08, cd: 0, nm: 0, spin: 0, clip: 'idle', f: R() * 50, old: 0, mix: 0, think: R(), off: (R() - 0.5) * 1.6, cart: null, post: null, left: 0, pace: m === 4 ? 0.72 : 1.05 + R() * 0.35, old_: m === 4 ? 'mamie' : m === 9 ? 'papy' : '' });
    for (let i = 0; i < this.n; i++) { const p = mk(i % 10); if (R() < 0.62) p.cart = { x: 0, z: 0, y: 0, h: 0, vx: 0, vz: 0, vy: 0, rx: 0, rz: 0, wx: 0, wy: 0, wz: 0, st: 'held', t: 0, load: 0, k: 1, nm: 0 }; this.p.push(p); }
    for (const s of staff) this.p.push(mk(s.m, s)); this.driver = mk(12, { x: 0, z: 0, h: 0 }); this.p.push(this.driver); this.driver.clip = 'sit';
    this.guards = gp.map(q => { const g = mk(q.m, { x: q.x, z: q.z, h: Math.PI }); Object.assign(g, { guard: true, mode: 'poste', gx: 0, gz: 0, clip: 'idle' }); this.p.push(g); return g; });
    for (const m of models) { m.mesh.setColorAt(0, col.set('#fff')); scene.add(m.mesh); }
    this.carts = this.p.filter(p => p.cart).map(p => (p.cart.own = p, p.cart)); const im = (g, m, sh) => { const o = new THREE.InstancedMesh(g, m, this.carts.length); o.castShadow = sh; o.receiveShadow = true; o.frustumCulled = false; scene.add(o); return o; };
    this.cm = im(asset('caddie_l'), MAT.met2, true); this.lm = im(asset('courses'), MAT.pack, false);
    this.M = new THREE.Matrix4(); this.N = new THREE.Matrix4(); this.Q = new THREE.Quaternion(); this.E = new THREE.Euler(); this.V = new THREE.Vector3(); this.S = new THREE.Vector3(); this.D = new THREE.Vector3();
  }
  free(p) { if (p.post) p.post.who = null; p.post = null; if (p.lane) { p.lane.q = p.lane.q.filter(q => q !== p); p.lane = null; } }
  pickPost(p, near) { const L = this.posts.list; let b = null, bd = 1e9; for (let i = 0; i < 16; i++) { const q = pick(L); if (q.who) continue; const d = near ? Math.hypot(q.x - p.x, q.z - p.z) * (0.6 + R()) : R(); if (d > 3 * near && d < bd) { bd = d; b = q; } } if (b) { this.free(p); b.who = p; p.post = b; } return b; }
  spawn() {
    for (const q of this.posts.list) q.who = null; for (const l of this.posts.lanes) l.q = [];
    for (const p of this.p) {
      p.post = p.lane = null; p.mob = false; p.since = 0; p.y = p.vy = p.vx = p.vz = p.spin = 0; p.mix = 0; p.s = 'idle';
      if (p.st) { p.x = p.st.x; p.z = p.st.z; p.h = p.st.h; if (p.guard) { p.mode = 'poste'; p.clip = 'idle'; } else if (p !== this.driver) p.clip = p.m === 13 ? 'reach' : p.m === 11 ? 'work' : pick(['work', 'talk', 'work']); p.t = 4 + R() * 6; continue; }
      p.left = Math.floor(R() * 9); const q = this.pickPost(p, 0); p.x = q.x; p.z = q.z; p.h = q.h; p.s = 'at'; p.t = R() * 9; this.act(p); if (p.cart) { const c = p.cart; c.st = 'parked'; c.k = 1; c.y = c.rx = c.rz = c.vx = c.vz = c.vy = 0; c.load = R(); const s = Math.sin(p.h), k = Math.cos(p.h), d = R() < 0.5 ? 1 : -1; c.x = p.x + k * 1.35 * d - s * 0.45; c.z = p.z - s * 1.35 * d - k * 0.45; c.h = p.h + HP * d; }
    }
    // files d'attente déjà formées
    for (const l of this.posts.lanes) for (let i = 0; i < 2 + R() * 3; i++) { const p = this.p[Math.floor(R() * this.n)]; if (p.lane) continue; this.join(p, l); this.slot(p); p.x = p.gx; p.z = p.gz; p.h = 0; p.s = 'queue'; p.t = 3 + R() * 6; if (p.cart) { p.cart.st = 'held'; p.cart.load = 1; } }
    // petites discussions entre voisins de rayon
    for (let i = 0; i < 9; i++) { const a = this.p[Math.floor(R() * this.n)], b = this.p[Math.floor(R() * this.n)]; if (a === b || a.lane || b.lane || a.s === 'chat' || b.s === 'chat') continue; const s = Math.sin(a.h), k = Math.cos(a.h); this.free(b); a.x -= s * 0.7; a.z -= k * 0.7; b.x = a.x - s * 1.15; b.z = a.z - k * 1.15; b.h = a.h; a.h += Math.PI; for (const p of [a, b]) { p.s = 'chat'; p.t = 14 + R() * 26; p.clip = 'talk'; p.f = R() * 60; } if (b.cart) { b.cart.x = b.x + k * 1.2; b.cart.z = b.z - s * 1.2; b.cart.h = b.h; b.cart.st = 'parked'; } }
  }
  act(p) { const k = p.post?.k; this.play(p, k === 'counter' ? pick(['talk', 'talk', 'list', 'idle']) : k === 'shelf' ? pick(['reach', 'reach', 'look', 'list', 'phone']) : pick(['reach', 'look', 'reach', 'work'])); p.t = 4 + R() * 7; }
  join(p, l) { this.free(p); p.lane = l; l.q.push(p); }
  slot(p) { const i = p.lane.q.indexOf(p); p.gx = p.lane.x; p.gz = this.posts.CZ - 0.6 - i * SERVE; return i; }
  go(p, s) { p.s = s; p.think = 0; p.way = null; if (p.cart && p.cart.st === 'parked') { p.cart.st = 'held'; p.cart.k = 0; } this.play(p, p.cart?.st === 'held' ? 'push' : 'walk'); }
  next(p) {
    if (p.left-- > 0) { const q = this.pickPost(p, 1); if (q) { p.gx = q.x; p.gz = q.z; this.go(p, 'to'); return; } }
    if (Math.min(...this.posts.lanes.map(l => l.q.length)) > 4) { const q = this.pickPost(p, 1); if (q) { p.left = 1; p.gx = q.x; p.gz = q.z; this.go(p, 'to'); return; } }
    const l = this.posts.lanes.reduce((a, b) => (b.q.length * 14 + Math.abs(b.x - p.x) < a.q.length * 14 + Math.abs(a.x - p.x) ? b : a)); this.join(p, l); this.slot(p); this.go(p, 'toq');
  }
  // la ruée : les clients les plus proches lâchent tout et foncent sur l'article rare
  rush(it, n) {
    const L = this.p.filter(p => !p.st && !p.lane && p.s !== 'hit' && p.s !== 'exit').map(p => [Math.hypot(p.x - it.x, p.z - it.z), p]).sort((a, b) => a[0] - b[0]).slice(0, n);
    L.forEach(([, p], i) => { this.free(p); if (p.cart?.st === 'held') p.cart.st = 'parked'; Object.assign(p, { s: 'rush', it, ang: i * 2.4 + R(), ring: 1.15 + (i % 3) * 0.75 + R() * 0.3, think: 0, way: null, t: 0, mob: true, there: false, rp: 0.85 + R() * 0.35 }); this.play(p, 'run'); });
  }
  mobStep(p, dt, ctx) {
    const it = p.it, c = it.st === 'cart' ? it.c : null; if (it.st === 'gone' || c?.out) { p.mob = false; p.s = 'mad'; p.t = 1 + R() * 2; this.play(p, 'angry'); return; }
    if (c && !p.since) p.since = 7 + R() * 6; if (!c) p.since = 0; if (p.since && (p.since -= dt) <= 0) { p.mob = false; p.since = 0; this.next(p); return; }
    const o = c || it, X = o.x + Math.sin(p.ang) * p.ring, Z = o.z + Math.cos(p.ang) * p.ring, d = Math.hypot(X - p.x, Z - p.z), md = this.models[p.m];
    if (d > (p.there ? 1.6 : 0.4)) {
      p.there = false; this.play(p, 'run'); let gx = X, gz = Z; if (d > 4) { if ((p.think -= dt) < 0 || !p.way) { p.think = 0.3 + R() * 0.3; p.way = ctx.path(p, Math.round(o.x / 2) * 2, Math.round(o.z / 2) * 2); } [gx, gz] = p.way; if (Math.hypot(gx - p.x, gz - p.z) < 0.6) p.think = 0; }
      const v = 5.4 * p.rp * (p.old_ ? 0.72 : 1); p.h += wrap(Math.atan2(gx - p.x, gz - p.z) - p.h) * Math.min(1, dt * 7); p.x += Math.sin(p.h) * v * dt; p.z += Math.cos(p.h) * v * dt; p.rate = v / (md.clips.rv || 5);
    } else {
      if (!p.there) { p.there = true; p.t = 0; } p.h += wrap(Math.atan2(o.x - p.x, o.z - p.z) - p.h) * Math.min(1, dt * 6); p.x += Math.sin(p.f * 0.7 + p.ang) * dt * 0.7; p.rate = 1.35;
      if (p.t < 0) { p.t = 0.8 + R() * 1.6; const q = R(); if (q < 0.13) { p.vx = Math.sin(p.ang) * 3.2; p.vz = Math.cos(p.ang) * 3.2; p.vy = 3.4; p.spin = (R() - 0.5) * 12; this.scare(p, 'hit', 1); ctx.brawl(p); } else { this.play(p, pick(['angry', 'reach', 'hop', 'angry'])); if (q > 0.86) ctx.yell(p, pick(['À moi !', 'Je l’ai vu le premier !', 'Poussez pas !', 'Lâche ça !', 'C’est ma télé !'].slice(0, it.name === 'tele' ? 5 : 4))); p.ang += (R() - 0.5) * 0.7; } }
    }
  }
  play(p, c) { if (p.clip === c) return; p.old = this.frame(p); p.mix = 1; p.clip = c; p.f = 0; }
  frame(p) { const c = this.models[p.m].clips[p.clip]; return c[0] + (Math.floor(p.f) % c[1]); }
  walk(p, dt, ctx) { // marche vers (gx, gz) en suivant les allées
    const md = this.models[p.m]; if ((p.think -= dt) < 0 || !p.way) { p.think = 0.5 + R() * 0.5; p.way = ctx.path(p, p.gx, p.gz); }
    const [wx, wz] = p.way, last = Math.hypot(p.gx - p.x, p.gz - p.z), dx = wx - p.x, dz = wz - p.z, d = Math.hypot(dx, dz), a = Math.atan2(dx, dz), o = last > 5 ? p.off / Math.max(3, d) : 0;
    p.h += wrap(a + o - p.h) * Math.min(1, dt * 4.5); const sp = md.clips.v * p.sc * p.pace; p.rate = p.pace; p.x += Math.sin(p.h) * sp * dt; p.z += Math.cos(p.h) * sp * dt; if (d < 0.6) p.think = 0; return last;
  }
  update(dt, clock, ctx) {
    for (const m of this.models) m.n = 0; const cam = ctx.cam, fw = cam.getWorldDirection(this.D), cx = cam.position.x, cz = cam.position.z;
    for (const p of this.p) {
      const md = this.models[p.m], c = p.cart; p.cd -= dt; p.nm -= dt; p.t -= dt; if (!p.guard) p.rate = 1;
      if (!p.st) {
        if (p.s !== 'hit') for (const r of ctx.carts) {
          if (r.out || r.hop > 1.1) continue; const dx = p.x - r.x, dz = p.z - r.z, d = Math.hypot(dx, dz); if (d > 14) continue; const v = Math.hypot(r.vx, r.vz);
          if (d < 1.05 && p.y < 0.5) {
            if (v > 7) { this.scare(p, 'hit', 1.1); p.vx = r.vx * 0.36 + dx * 2; p.vz = r.vz * 0.36 + dz * 2; p.vy = 4.8; p.spin = (R() < 0.5 ? -1 : 1) * 11; const kp = p.mob ? 0.95 : 0.86; r.vx *= kp; r.vz *= kp; ctx.hit(p, r); p.mob = false; break; }
            p.x = r.x + dx / (d || 1) * 1.05; p.z = r.z + dz / (d || 1) * 1.05;
          } else if (!p.mob && p.cd <= 0 && v > 7 && d < 2.8 + v * 0.4 && (r.vx * dx + r.vz * dz) / (v * d) > 0.93) { p.cd = 1.4; const sd = Math.sign(r.vx * dz - r.vz * dx) || 1; this.scare(p, 'dodge', 0.7); p.vx = -r.vz / v * sd * 5.6; p.vz = r.vx / v * sd * 5.6; p.vy = 3.2; p.h = Math.atan2(-dx, -dz); if (R() < 0.3) ctx.shout(p, pick(SHOUT), r); }
        }
        if (p.s === 'rush') this.mobStep(p, dt, ctx);
        else if (p.s === 'to') { if (this.walk(p, dt, ctx) < 0.7) { p.s = 'at'; if (c?.st === 'held') c.st = 'parked'; this.act(p); } }
        else if (p.s === 'at') { p.h += wrap(p.post.h - p.h) * Math.min(1, dt * 5); p.x += (p.post.x - p.x) * dt * 2; p.z += (p.post.z - p.z) * dt * 2; if (p.t < 0) { if (c) c.load = Math.min(1, c.load + 0.2); this.next(p); } }
        else if (p.s === 'toq' || p.s === 'queue') {
          const i = this.slot(p), d = Math.hypot(p.gx - p.x, p.gz - p.z); if (d > 0.45) { this.play(p, c?.st === 'held' ? 'push' : 'walk'); if (d < 3) { p.h += wrap(Math.atan2(p.gx - p.x, p.gz - p.z) - p.h) * dt * 5; p.x += Math.sin(p.h) * 1.3 * dt; p.z += Math.cos(p.h) * 1.3 * dt; } else this.walk(p, dt, ctx); p.t = 2.5 + R() * 3.5; }
          else { p.s = 'queue'; p.h += wrap(-p.h) * dt * 5; if (!p.idle || p.t < -20) p.idle = pick(['idle', 'look', 'phone', 'list']); this.play(p, c?.st === 'held' ? 'pushi' : i ? p.idle : 'talk'); if (i === 0 && p.t < 0) { this.free(p); p.s = 'exit'; p.gx = p.x; p.gz = 95; this.play(p, c ? 'push' : 'walk'); } }
        } else if (p.s === 'exit') { p.h += wrap(-p.h) * dt * 5; p.z += 1.6 * dt; if (p.z > 95) { for (let i = 0; i < 20; i++) { const q = this.pickPost(p, 0); if (q && Math.hypot(q.x - cx, q.z - cz) > 55) break; } const q = p.post; p.left = 4 + Math.floor(R() * 6); p.x = q.x; p.z = q.z; p.h = q.h; p.s = 'at'; this.act(p); if (c) { c.st = 'parked'; c.load = 0.1; c.x = q.x - Math.sin(q.h) * 0.6 + Math.cos(q.h) * 1.3; c.z = q.z - Math.cos(q.h) * 0.6 - Math.sin(q.h) * 1.3; c.h = q.h + HP; } } }
        else if (p.s === 'chat') { if (p.t < 0) this.next(p); }
        else if (p.s === 'fetch') { if (c.st === 'loose') { p.gx = c.x; p.gz = c.z; } if (this.walk(p, dt, ctx) < 1.5) { c.st = 'parked'; c.y = c.rx = c.rz = 0; this.next(p); } }
        else if (p.s === 'mad') { if (p.t < 0) { if (c && c.st === 'loose') { p.gx = c.x; p.gz = c.z; this.go(p, 'fetch'); } else this.next(p); } }
        else { p.x += p.vx * dt; p.z += p.vz * dt; const f = Math.exp(-(p.y > 0.02 ? 0.4 : 6) * dt); p.vx *= f; p.vz *= f; p.h += p.spin * dt; p.spin *= Math.exp(-2.6 * dt); if (p.t < 0) { const mad = p.s === 'hit'; p.s = 'mad'; p.t = mad ? 3 : 1.2; if (ctx.me) p.h = Math.atan2(ctx.me.x - p.x, ctx.me.z - p.z); this.play(p, mad || R() < 0.4 ? 'angry' : 'look'); } }
        p.vy -= 15 * dt; p.y = Math.max(0, p.y + p.vy * dt); if (!p.y) p.vy = 0; if (p.s !== 'at' && p.s !== 'queue' && p.s !== 'exit' && p.s !== 'chat') ctx.keep(p, 0.35);
      } else if (p !== this.driver && !p.guard && p.t < 0) { p.t = 5 + R() * 7; this.play(p, p.m === 13 ? pick(['reach', 'reach', 'work', 'list']) : p.m === 11 ? pick(['work', 'work', 'talk']) : pick(['work', 'talk', 'work', 'idle'])); }
      p.f += md.clips[p.clip][2] * dt * p.rate; p.mix = Math.max(0, p.mix - dt * 5);
      const ox = p.x - cx, oz = p.z - cz, dd = ox * ox + oz * oz; if (dd > 9025 || (dd > 200 && ox * fw.x + oz * fw.z < 0)) continue; // hors champ : simulé mais pas dessiné
      const k = md.n++, q = md.clips[p.clip], a = q[0] + Math.floor(p.f) % q[1], b = q[0] + (Math.floor(p.f) + 1) % q[1]; if (p.mix > 0) md.set(k, a, p.old, p.mix); else md.set(k, a, b, p.f % 1);
      this.M.compose(this.V.set(p.x, p.y, p.z), this.Q.setFromEuler(this.E.set(0, p.h, 0, 'YXZ')), this.S.setScalar(p.sc)); md.mesh.setMatrixAt(k, this.M); md.mesh.setColorAt(k, p.col);
    }
    for (const m of this.models) { m.mesh.count = m.n; m.mesh.instanceColor.needsUpdate = true; m.flush(); }
    this.updCarts(dt, ctx, cx, cz, fw);
  }
  scare(p, s, t) { this.free(p); p.s = s; p.t = t; this.play(p, 'hop'); if (p.cart?.st === 'held') p.cart.st = 'parked'; }
  updCarts(dt, ctx, cx, cz, fw) {
    let n = 0; for (const c of this.carts) {
      const p = c.own; c.nm -= dt;
      if (c.st === 'held') { const s = Math.sin(p.h), k = Math.cos(p.h), tx = p.x + s * 1.24, tz = p.z + k * 1.24; c.k = Math.min(1, c.k + dt * 2.5); const e = c.k >= 1 ? 1 : 1 - Math.exp(-dt * 9); c.x += (tx - c.x) * e; c.z += (tz - c.z) * e; c.h += wrap(p.h - c.h) * (c.k >= 1 ? Math.min(1, dt * 14) : e); }
      else if (c.st === 'loose') { c.vy -= 20 * dt; c.x += c.vx * dt; c.z += c.vz * dt; c.y += c.vy * dt; c.h += c.wy * dt; c.rx += c.wx * dt; c.rz += c.wz * dt; if (c.y < 0) { c.y = 0; if (c.vy < -3) { c.vy *= -0.38; ctx.clang(c); } else c.vy = 0; const f = Math.exp(-3 * dt); c.vx *= f; c.vz *= f; c.wy *= f; const g = Math.min(1, dt * 7); c.wx *= 1 - g; c.wz *= 1 - g; if (!c.vy) { const lie = Math.round(c.rz / HP) * HP; c.rz += (lie - c.rz) * g; c.rx += (Math.round(c.rx / Math.PI) * Math.PI - c.rx) * g; } } c.vz0 = 0; ctx.keep(c, 0.6); }
      for (const r of ctx.carts) { // la circulation : un caddie de client se percute à pleine vitesse
        if (r.out || r.hop > 1.1 || c.y > 1.2) continue; const dx = c.x - r.x, dz = c.z - r.z, d = Math.hypot(dx, dz); if (d > 1.35) continue; const v = Math.hypot(r.vx, r.vz);
        if (v > 7) { if (c.st === 'loose' && c.hitBy === r && c.tt > ctx.clock) continue; c.hitBy = r; c.tt = ctx.clock + 0.5; c.st = 'loose'; c.vx = r.vx * 0.95 + dx * 3; c.vz = r.vz * 0.95 + dz * 3; c.vy = 3.5 + v * 0.17; c.wy = (R() - 0.5) * 14; c.wx = (R() - 0.5) * 9; c.wz = (R() - 0.5) * 12; c.load *= 0.3; r.vx *= 0.94; r.vz *= 0.94; if (!['hit', 'dodge', 'mad'].includes(p.s)) this.scare(p, 'dodge', 0.7); ctx.check(c, r, v); }
        else { c.x = r.x + dx / (d || 1) * 1.35; c.z = r.z + dz / (d || 1) * 1.35; }
      }
      const ox = c.x - cx, oz = c.z - cz, dd = ox * ox + oz * oz; if (dd > 10000 || (dd > 200 && ox * fw.x + oz * fw.z < 0)) continue;
      const up = Math.abs(Math.sin(c.rz)) * 0.45; this.M.compose(this.V.set(c.x, c.y + up + (Math.cos(c.rz) < -0.5 || Math.cos(c.rx) < -0.5 ? 1.1 : 0), c.z), this.Q.setFromEuler(this.E.set(c.rx, c.h, c.rz, 'YXZ')), this.S.setScalar(1)); this.cm.setMatrixAt(n, this.M); const l = c.st === 'loose' ? 0.001 : 0.25 + c.load * 0.75; this.N.compose(this.V.set(0, 0.54, -0.02), this.Q.identity(), this.S.set(1, l, 1)); this.M.multiply(this.N); this.lm.setMatrixAt(n++, this.M);
    }
    this.cm.count = this.lm.count = n; this.cm.instanceMatrix.needsUpdate = this.lm.instanceMatrix.needsUpdate = true;
  }
}

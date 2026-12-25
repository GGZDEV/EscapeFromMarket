import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { asset, matOf, MAT } from './models.js';
import { lit } from './assets.js';

const o = new THREE.Object3D(), c = new THREE.Color(), q = new THREE.Quaternion(), e = new THREE.Euler(), R = Math.random;
const HIDE = new THREE.Matrix4().makeScale(0, 0, 0);

// ── Particules instanciées
class Pool {
  constructor(scene, geo, mat, n, shadow) {
    this.m = new THREE.InstancedMesh(geo, mat, n); this.m.frustumCulled = false; this.m.castShadow = !!shadow; this.n = n; this.i = 0;
    this.p = Array.from({ length: n }, () => ({ life: 0 })); for (let i = 0; i < n; i++) { this.m.setMatrixAt(i, HIDE); this.m.setColorAt(i, c.set('#fff')); } scene.add(this.m);
  }
  add(p) { const i = this.i; this.i = (i + 1) % this.n; this.p[i] = { rx: 0, ry: 0, rz: 0, wx: 0, wy: 0, wz: 0, g: 0, drag: 0, s: 1, ...p, max: p.life }; this.m.setColorAt(i, c.set(p.c).multiplyScalar(p.k || 1)); this.m.instanceColor.needsUpdate = true; }
  update(dt, f) {
    for (let i = 0; i < this.n; i++) {
      const p = this.p[i]; if (p.life <= 0) continue; p.life -= dt;
      if (p.life <= 0) { this.m.setMatrixAt(i, HIDE); continue; }
      const d = Math.exp(-p.drag * dt); p.vx *= d; p.vz *= d; p.vy = p.vy * d - p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      if (p.y < 0.03) { p.y = 0.03; p.vy *= -0.4; p.vx *= 0.7; p.vz *= 0.7; p.wx *= 0.6; p.wz *= 0.6; }
      p.rx += p.wx * dt; p.ry += p.wy * dt; p.rz += p.wz * dt; f(p, p.life / p.max); o.updateMatrix(); this.m.setMatrixAt(i, o.matrix);
    }
    this.m.instanceMatrix.needsUpdate = true;
  }
}

// ── Fumée douce : sprites orientés caméra, bruités, qui se dissipent
class Smoke {
  constructor(scene, n) {
    this.n = n; this.i = 0; this.p = Array.from({ length: n }, () => ({ life: 0 })); const g = new THREE.InstancedBufferGeometry(), b = new THREE.PlaneGeometry(1, 1); g.index = b.index; g.setAttribute('position', b.attributes.position); g.setAttribute('uv', b.attributes.uv);
    this.o = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4); this.k = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4); this.r = new THREE.InstancedBufferAttribute(new Float32Array(n), 1); g.setAttribute('o', this.o); g.setAttribute('k', this.k); g.setAttribute('r', this.r);
    this.m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { lum: { value: 1 } }, vertexShader: 'attribute vec4 o,k; attribute float r; varying vec2 v; varying vec4 c; varying float s; void main(){ v=uv; c=k; s=r; float a=cos(r),b=sin(r); vec4 p=viewMatrix*vec4(o.xyz,1.); p.xy+=mat2(a,b,-b,a)*position.xy*o.w; gl_Position=projectionMatrix*p; }',
      fragmentShader: 'uniform float lum; varying vec2 v; varying vec4 c; varying float s; float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5);} float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);} void main(){ vec2 d=v-.5; float q=n(v*3.+s*7.)*.6+n(v*7.+s*3.)*.4; float a=smoothstep(.5,.08,length(d)+(q-.5)*.34)*c.a; gl_FragColor=vec4(c.rgb*(.72+q*.4+d.y*.25)*lum,a); }' })); this.m.frustumCulled = false; this.m.renderOrder = 6; this.m.userData.noAO = 1; scene.add(this.m);
  }
  add(p) { const i = this.i; this.i = (i + 1) % this.n; c.set(p.c || '#e9dfd0'); this.p[i] = { vx: 0, vy: 0, vz: 0, grow: 1.6, a: 0.4, w: (R() - 0.5) * 1.5, r: R() * 6.3, ...p, max: p.life, cr: c.r, cg: c.g, cb: c.b }; }
  update(dt) { for (let i = 0; i < this.n; i++) { const p = this.p[i]; if (p.life <= 0) { if (p.on !== 0) { this.k.setW(i, 0); this.o.setW(i, 0); p.on = 0; } continue; } p.on = 1; p.life -= dt; const t = p.life / p.max, d = Math.exp(-2.4 * dt); p.vx *= d; p.vz *= d; p.vy *= d; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.r += p.w * dt; this.o.setXYZW(i, p.x, p.y, p.z, p.s * (1 + (1 - t) * p.grow)); this.k.setXYZW(i, p.cr, p.cg, p.cb, p.a * Math.min(1, (1 - t) * 8) * t); this.r.setX(i, p.r); } this.o.needsUpdate = this.k.needsUpdate = this.r.needsUpdate = true; }
}

export class FX {
  constructor(scene) {
    this.smoke = new Smoke(scene, 260);
    this.sparks = new Pool(scene, new THREE.BoxGeometry(0.022, 0.022, 0.42), new THREE.MeshBasicMaterial({ toneMapped: false }), 220);
    this.papers = new Pool(scene, new THREE.PlaneGeometry(0.2, 0.26), new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.7 }), 160, true);
    // traces de roues
    this.skN = 1600; this.sk = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.1, 0.36).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#2a201c', transparent: true, opacity: 0.2, depthWrite: false }), this.skN);
    for (let i = 0; i < this.skN; i++) this.sk.setMatrixAt(i, HIDE); this.ski = 0; this.sk.frustumCulled = false; this.sk.renderOrder = 2; this.sk.userData.noAO = 1; scene.add(this.sk);
    // traînée savonneuse : mousse découpée dans du bruit, avec irisation
    const fc = document.createElement('canvas'); fc.width = fc.height = 256; { const g = fc.getContext('2d'); for (let i = 0; i < 520; i++) { const a = R() * 6.283, d = Math.sqrt(R()) * 112, r = 2 + R() * R() * 15 * (1.25 - d / 128), x = 128 + Math.cos(a) * d, y = 128 + Math.sin(a) * d; g.beginPath(); g.arc(x, y, r, 0, 7); g.fillStyle = `rgba(255,255,255,${0.1 + R() * 0.14})`; g.fill(); g.lineWidth = 1.2; g.strokeStyle = 'rgba(255,255,255,.55)'; g.stroke(); g.beginPath(); g.arc(x - r * 0.35, y - r * 0.35, Math.max(0.6, r * 0.16), 0, 7); g.fillStyle = 'rgba(255,255,255,.9)'; g.fill(); } }
    const ft = new THREE.CanvasTexture(fc); ft.colorSpace = THREE.SRGBColorSpace; ft.anisotropy = 8;
    this.wetN = 130; this.wet = new THREE.InstancedMesh(new THREE.PlaneGeometry(2.5, 2.5).rotateX(-Math.PI / 2), lit(new THREE.MeshPhysicalMaterial({ map: ft, transparent: true, opacity: 0.5, roughness: 0.08, iridescence: 1, iridescenceIOR: 1.35, envMapIntensity: 2.2, depthWrite: false }), { key: 'foam' }), this.wetN);
    for (let i = 0; i < this.wetN; i++) this.wet.setMatrixAt(i, HIDE); this.wet.frustumCulled = false; this.wet.renderOrder = 2; this.wet.userData.noAO = 1; scene.add(this.wet); this.wets = []; this.weti = 0;
    this.bub = new Pool(scene, new THREE.SphereGeometry(0.09, 12, 9), new THREE.MeshPhysicalMaterial({ transparent: true, opacity: 0.28, roughness: 0.02, iridescence: 1, iridescenceIOR: 1.4, envMapIntensity: 3, depthWrite: false }), 90); this.bub.m.userData.noAO = 1;
    // objets bousculables : conserves, cartons, panneaux sol mouillé
    const L = [['conserve', 0.21, 330], ['cereales', 0.2, 90, 0.68], ['carton', 0.42, 60], ['orange', 0.17, 260, 1.25], ['rouleau', 0.15, 160]];
    this.deb = L.map(([k, r, n, sc]) => { const g = asset(k).clone(); if (sc) g.scale(sc, sc, sc); if (k === 'rouleau' || k === 'carton') { g.computeBoundingBox(); const b = g.boundingBox; g.translate(0, -(b.min.y + b.max.y) / 2, 0); } const m = new THREE.InstancedMesh(g, matOf(k), n); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; for (let i = 0; i < n; i++) { m.setMatrixAt(i, HIDE); m.setColorAt(i, c.set('#fff')); } scene.add(m); return { m, r, n, i: 0, a: [] }; });
  }
  reset() {
    for (const d of this.deb) { d.a = []; d.i = 0; for (let i = 0; i < d.n; i++) d.m.setMatrixAt(i, HIDE); d.m.instanceMatrix.needsUpdate = true; }
    this.wets = []; this.weti = 0; for (let i = 0; i < this.wetN; i++) this.wet.setMatrixAt(i, HIDE); this.wet.instanceMatrix.needsUpdate = true;
    for (let i = 0; i < this.skN; i++) this.sk.setMatrixAt(i, HIDE); this.sk.instanceMatrix.needsUpdate = true;
  }
  puff(x, y, z, col = '#e9dfd0', n = 1, sp = 1, a = 0.42) { for (let i = 0; i < n; i++) this.smoke.add({ x: x + (R() - 0.5) * 0.4, y: y + 0.1, z: z + (R() - 0.5) * 0.4, vx: (R() - 0.5) * 4 * sp, vy: 0.5 + R() * 1.3, vz: (R() - 0.5) * 4 * sp, life: 0.55 + R() * 0.7, s: 0.55 + R() * 0.55, a, c: col }); }
  spark(x, y, z, col, n, sp = 7, dx = 0, dz = 0) { for (let i = 0; i < n; i++) { const a = R() * 6.283, v = sp * (0.35 + R() * 0.8); this.sparks.add({ x, y, z, vx: Math.cos(a) * v + dx, vy: 1 + R() * sp * 0.65, vz: Math.sin(a) * v + dz, g: 16, drag: 0.8, life: 0.25 + R() * 0.4, c: col, k: 4, s: 0.7 + R() * 0.8 }); } }
  paper(x, y, z, n, cols = ['#ffffff', '#ffe14a', '#ff6a4d', '#fff3d6'], sp = 5) { for (let i = 0; i < n; i++) this.papers.add({ x, y, z, vx: (R() - 0.5) * sp * 1.6, vy: 2 + R() * sp, vz: (R() - 0.5) * sp * 1.6, g: 5, drag: 1.4, life: 1.8 + R() * 1.6, c: cols[Math.floor(R() * cols.length)], wx: R() * 9, wy: R() * 9, wz: R() * 9, s: 0.7 + R() * 0.7 }); }
  skid(x, z, h) { o.position.set(x, 0.012, z); o.rotation.set(0, h, 0); o.scale.setScalar(1); o.updateMatrix(); this.sk.setMatrixAt(this.ski, o.matrix); this.ski = (this.ski + 1) % this.skN; this.sk.instanceMatrix.needsUpdate = true; }
  puddle(x, z, r = 1.1) { this.wets[this.weti] = { x, z, r, t: 20, q: R() * 6.3 }; this.weti = (this.weti + 1) % this.wetN; }
  bubbles(x, z, n) { for (let i = 0; i < n; i++) this.bub.add({ x: x + (R() - 0.5) * 1.8, y: 0.1, z: z + (R() - 0.5) * 1.8, vx: (R() - 0.5) * 0.8, vy: 0.5 + R() * 0.9, vz: (R() - 0.5) * 0.8, wx: 1, drag: 0.5, life: 1.5 + R() * 2, s: 0.3 + R() * 1.1, c: '#ffffff' }); }
  isWet(x, z) { for (const w of this.wets) if (w.t > 0 && (w.x - x) ** 2 + (w.z - z) ** 2 < w.r * w.r) return true; return false; }
  debris(kind, x, y, z, col, v) { const d = this.deb[kind], i = d.i; d.i = (i + 1) % d.n; d.a[i] = { x, y, z, vx: 0, vy: 0, vz: 0, wx: 0, wy: 0, wz: 0, q: new THREE.Quaternion(), sleep: !v, ...v }; d.m.setColorAt(i, c.set(col)); d.m.instanceColor.needsUpdate = true; this._put(d, i); }
  _put(d, i) { const p = d.a[i]; o.position.set(p.x, p.y, p.z); o.quaternion.copy(p.q); o.scale.setScalar(1); o.updateMatrix(); d.m.setMatrixAt(i, o.matrix); d.m.instanceMatrix.needsUpdate = true; }
  pyramid(x, z, col) { for (let l = 0; l < 4; l++) for (let i = 0; i < 4 - l; i++) for (let j = 0; j < 4 - l; j++) if (l === 0 || i === 0 || j === 0 || i === 3 - l || j === 3 - l) this.debris(0, x + (i - (3 - l) / 2) * 0.36, 0.21 + l * 0.42, z + (j - (3 - l) / 2) * 0.36, (l + i + j) % 2 ? col : '#ffffff'); }
  heap(x, z, kind, col, n) { const r = this.deb[kind].r; for (let l = 0; l < n; l++) for (let i = 0; i < n - l; i++) for (let j = 0; j < n - l; j++) if (l === 0 || i === 0 || j === 0 || i === n - 1 - l || j === n - 1 - l) this.debris(kind, x + (i - (n - 1 - l) / 2) * r * 2.06, r + l * r * (kind === 3 ? 1.5 : 2), z + (j - (n - 1 - l) / 2) * r * (kind === 4 ? 2.6 : 2.06), col); }
  // pousse les objets ; renvoie le nombre d'objets réveillés
  shove(x, z, vx, vz, r = 0.85) {
    let hit = 0; const sp = Math.hypot(vx, vz);
    for (const d of this.deb) for (let i = 0; i < d.a.length; i++) {
      const p = d.a[i]; if (!p || p.y > 1.9) continue; const dx = p.x - x, dz = p.z - z, l = Math.hypot(dx, dz), rr = r + d.r; if (l > rr) continue;
      const nx = dx / (l || 1), nz = dz / (l || 1), was = p.sleep; p.sleep = false; p.x = x + nx * rr; p.z = z + nz * rr;
      if (vx * nx + vz * nz > 0.4) { const f = 0.75 + R() * 0.55; p.vx = vx * f + nx * sp * 0.35 + (R() - 0.5) * 2; p.vz = vz * f + nz * sp * 0.35 + (R() - 0.5) * 2; p.vy = Math.max(p.vy, sp * (0.15 + R() * 0.35)); p.wx = (R() - 0.5) * sp * 2.4; p.wy = (R() - 0.5) * sp * 2; p.wz = (R() - 0.5) * sp * 2.4; if (was) hit++; }
    }
    if (hit) for (const d of this.deb) for (const p of d.a) if (p && p.sleep && p.y > d.r + 0.05 && (p.x - x) ** 2 + (p.z - z) ** 2 < 4) { p.sleep = false; p.wx = (R() - 0.5) * 5; p.wz = (R() - 0.5) * 5; p.vx = vx * 0.2 + (R() - 0.5) * 2; p.vz = vz * 0.2 + (R() - 0.5) * 2; }
    return hit;
  }
  update(dt, collide) {
    this.smoke.update(dt);
    this.sparks.update(dt, (p, t) => { o.position.set(p.x, p.y, p.z); o.lookAt(p.x + p.vx, p.y + p.vy, p.z + p.vz); o.scale.set(t * p.s, t * p.s, (0.4 + t) * p.s); });
    this.papers.update(dt, (p, t) => { o.position.set(p.x, p.y, p.z); o.rotation.set(p.y < 0.05 ? Math.PI / 2 : p.rx, p.ry, p.rz); o.scale.setScalar(Math.min(1, t * 5) * p.s); });
    this.bub.update(dt, (p, t) => { o.position.set(p.x + Math.sin(p.rx * 3) * 0.1, p.y, p.z); o.rotation.set(0, 0, 0); o.scale.setScalar(p.s * Math.min(1, t * 6, (1 - t) * 6)); });
    for (const d of this.deb) for (let i = 0; i < d.a.length; i++) {
      const p = d.a[i]; if (!p || p.sleep) continue;
      p.vy -= 20 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; q.setFromEuler(e.set(p.wx * dt, p.wy * dt, p.wz * dt)); p.q.premultiply(q);
      if (p.y < d.r) { p.y = d.r; p.vy = Math.abs(p.vy) > 1.4 ? -p.vy * 0.42 : 0; const f = Math.exp(-3.4 * dt); p.vx *= f; p.vz *= f; p.wx = p.wx * f * 0.98; p.wz = p.wz * f * 0.98; p.wy *= f; if (!p.vy && Math.hypot(p.vx, p.vz) < 0.15) p.sleep = true; }
      collide(p, d.r); this._put(d, i);
    }
    let w = false; for (let i = 0; i < this.wets.length; i++) { const p = this.wets[i]; if (p.t <= 0) continue; p.t -= dt; w = true; o.position.set(p.x, 0.012 + i * 0.00008, p.z); o.rotation.set(0, p.q, 0); o.scale.setScalar(Math.max(0.0001, p.r * Math.min(1, p.t / 4, 0.3 + (20 - p.t) * 2))); o.updateMatrix(); this.wet.setMatrixAt(i, o.matrix); } if (w) this.wet.instanceMatrix.needsUpdate = true;
  }
}

// ── Post-traitement : occlusion ambiante, halo, bascule, étalonnage et grain
export function makePost(renderer, scene, camera) {
  const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 }), comp = new EffectComposer(renderer, rt); comp.addPass(new RenderPass(scene, camera));
  const ao = new GTAOPass(scene, camera, 4, 4); ao.updateGtaoMaterial({ radius: 0.9, distanceExponent: 1.4, thickness: 1.2, scale: 1.25, samples: 12 }); ao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, rings: 2, samples: 12 }); ao.blendIntensity = 1;
  const sz = ao.setSize.bind(ao); ao.setSize = (w, h) => sz(Math.ceil(w / 2), Math.ceil(h / 2));
  ao.overrideVisibility = () => scene.traverse(q => { ao._visibilityCache.set(q, q.visible); if (q.userData.noAO) q.visible = false; }); comp.addPass(ao);
  const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.3, 0.75, 1.0); comp.addPass(bloom); comp.addPass(new OutputPass());
  const grade = new ShaderPass({
    uniforms: { tDiffuse: { value: null }, speed: { value: 0 }, hit: { value: 0 }, dark: { value: 0 }, tilt: { value: 1 }, t: { value: 0 }, asp: { value: 1 }, wave: { value: 9 }, wp: { value: new THREE.Vector2(0.5, 0.5) } },
    vertexShader: 'varying vec2 v; void main(){ v=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `uniform sampler2D tDiffuse; uniform float speed,hit,dark,tilt,t,asp,wave; uniform vec2 wp; varying vec2 v; float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
      void main(){ vec2 a=vec2(asp,1.),q=(v-wp)*a; float ql=length(q); vec2 u=v-normalize(q+1e-5)/a*exp(-pow((ql-wave*1.1)*14.,2.))*.022*max(0.,1.-wave*1.7);
        vec2 d=u-vec2(.5,.45); float r=length(d*vec2(1.,.9)); float bl=(smoothstep(.66,1.,v.y)*.0055+smoothstep(.2,0.,v.y)*.0045)*tilt; vec3 c=vec3(0.); float j=h(v*917.+t)*.9;
        for(int i=0;i<14;i++){ float f=float(i),k=(f+j)/14.; float g=f*2.39996; c+=texture2D(tDiffuse,u+vec2(cos(g),sin(g))/a*sqrt(k)*bl-d*k*speed*.24*smoothstep(.1,.72,r)).rgb; } c/=14.;
        float an=atan(d.y*1.1,d.x*asp*.6),sl=floor(an*46.),sn=h(vec2(sl,floor(t*2.6+h(vec2(sl,3.))*5.))); float st=step(.9,sn)*smoothstep(.34,.95,r+(sn-.9)*1.5)*smoothstep(.5,.1,abs(fract(an*46.)-.5)); c+=vec3(1.,.95,.86)*st*speed*speed*.2;
        float ab=(hit*.02+.0016)*r; c.r=mix(c.r,texture2D(tDiffuse,u+d*ab*2.).r,.5*(1.-speed)); c.b=mix(c.b,texture2D(tDiffuse,u-d*ab*2.).b,.5*(1.-speed));
        float l=dot(c,vec3(.3,.59,.11)); c=mix(vec3(l),c,1.12); c=mix(c,c*c*(3.-2.*c),.28);
        c+=mix(vec3(-.006,.008,.016),vec3(.016,.006,-.014),smoothstep(.1,.8,l))*(1.-dark*.3); c=c*.975+vec3(.012,.011,.012);
        c*=1.-smoothstep(.36,1.02,r)*(.5+dark*.3+speed*.16); c+=(h(v*vec2(1237.,811.)+fract(t))-.5)*.034; gl_FragColor=vec4(c,1.); }`
  }); comp.addPass(grade);
  return { comp, bloom, grade, ao };
}

import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { json, tex, geom, lit, surface, GI, half } from './assets.js';
import { MAT, asset, matOf } from './models.js';

export const W = 120, D = 84, CZ = 76, QLANES = [-60, -36, -12, 12, 36, 60]; // 240 x 168 m
export const COLS = [-55, -41, -27, -13, 13, 27, 41, 55], SEGS = [[-58, -40], [-30, -12], [-2, 16], [26, 44]];
export const ROUTE = [[4.4, -66], [4.4, 55], [-4.4, 55], [-4.4, -66]];                // tournée de l'autolaveuse, allée centrale
export const ZONES = [
  { id: 'boucherie', name: 'Boucherie', c: '#8f2a22', x0: -120, x1: -42, z0: -84, z1: -72 }, { id: 'cremerie', name: 'Crèmerie', c: '#b97a22', x0: -42, x1: 42, z0: -84, z1: -72 }, { id: 'poissonnerie', name: 'Poissonnerie', c: '#2b5f7d', x0: 42, x1: 120, z0: -84, z1: -72 },
  { id: 'primeur', name: 'Primeur', c: '#4d7a3a', x0: -120, x1: -82, z0: -64, z1: 17 }, { id: 'boulangerie', name: 'Boulangerie', c: '#a3622b', x0: -120, x1: -82, z0: 24, z1: 69 }, { id: 'surgeles', name: 'Surgelés', c: '#2f7d94', x0: 82, x1: 120, z0: -64, z1: 18 },
  { id: 'maison', name: 'Maison', c: '#7b4a66', x0: 82, x1: 120, z0: 23, z1: 71 }, { id: 'epicerie', name: 'Épicerie', c: '#2f5d56', x0: -58, x1: 58, z0: -60, z1: 46 }
];
const data = await json('world.json');
export const EXITS = data.exits.map(([x, w, g]) => ({ x, w, g })), DOORS = data.doors, gapAt = x => EXITS.some(e => Math.abs(x - e.x) < e.w / 2) || DOORS.some(e => Math.abs(x - e) < 1.7);
export const solids = data.solids.map(([x0, x1, z0, z1, h]) => ({ x0, x1, z0, z1, h }));
export const RAMPS = data.ramp.map(([x, z, h]) => ({ x, z, h, s: Math.sin(h), k: Math.cos(h) })), RD = data.rdim;
export const STAFF = [...[-104, -86, -62, 58, 80, 104].map(x => [x, -81, 0, 10]), [-118.35, 41, Math.PI / 2, 10], [-118.35, 51, Math.PI / 2, 10], ...QLANES.map(x => [x - 3.75, CZ + 1.1, Math.PI / 2, 11]), ...data.stockers.map(([x, z]) => [x + 4.75, z - 0.3, Math.PI / 2, 13])].map(([x, z, h, m]) => ({ x, z, h, m }));

export async function buildWorld(scene, renderer, lite) {
  const L = {}, NX = W, NZ = D, NY = 6, nt = { srgb: false, rep: false, an: 1 };
  const S = {}; const surf = { wood: { rough: 0.95, nk: 0.8 }, woodl: { rough: 1.1 }, parquet: {}, granito: {}, metro: { nk: 1.1 }, damier: { nk: 0.8 }, terra: {}, dalle: { nk: 0.8 }, brique: { nk: 1.4 }, laque: { rough: 1.1, nk: 0.5 }, inox: { metal: 1, nk: 0.35, rough: 0.95 }, toile: { nk: 1.2 }, plafond: {} };
  const [gD, gN, lD, lN, env, sol, mur, sky, posters, signs, foam, ...ms] = await Promise.all([tex('giD.webp', nt), tex('giN.webp', nt), tex('lmD.webp', nt), tex('lmN.webp', nt), tex('env.webp', nt), tex('sol.webp', { rep: false }), tex('mur.webp'), tex('ciel.webp'), tex('posters.webp', { rep: false }), tex('signes.webp', { rep: false }), tex('enduit_n.webp', { srgb: false }), ...Object.entries(surf).map(([k, o]) => surface(k, o))]);
  Object.keys(surf).forEach((k, i) => { S[k] = ms[i]; });
  for (const t of [gD, gN]) { t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; t.flipY = false; t.needsUpdate = true; } for (const t of [lD, lN]) { t.flipY = false; t.needsUpdate = true; }
  GI.gD.value = gD; GI.gN.value = gN; GI.gG.value.set(NX, NY, NZ); GI.gC.value.set(2, 1.4, 2); GI.gO.value.set(-W, 0.28 - 0.7, -D); GI.gR.value = 10; GI.gE.value = 4.6;
  // environnement : panorama rendu depuis l'allée centrale
  { const c = document.createElement('canvas'), w = 1024, h = 512; c.width = w; c.height = h; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(env.image, 0, 0, w, h); const p = g.getImageData(0, 0, w, h).data, o = new Float32Array(w * h * 4); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const s = (y * w + (x + w / 4) % w) * 4, d = ((h - 1 - y) * w + x) * 4; for (let k = 0; k < 3; k++) { const v = p[s + k] / 255; o[d + k] = v * v * 24 * 0.42; } o[d + 3] = 1; } const t = new THREE.DataTexture(o, w, h, THREE.RGBAFormat, THREE.FloatType); t.mapping = THREE.EquirectangularReflectionMapping; t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true; scene.environment = new THREE.PMREMGenerator(renderer).fromEquirectangular(t).texture; scene.environmentIntensity = 0.75; t.dispose(); env.dispose(); }
  scene.background = new THREE.Color('#14100e'); scene.fog = new THREE.Fog('#4a4036', 90, 300);

  // matières particulières
  S.mur = lit(new THREE.MeshStandardMaterial({ map: mur, roughness: 0.85 }), { key: 'mur' }); S.poster = lit(new THREE.MeshPhysicalMaterial({ map: posters, roughness: 0.5, clearcoat: 0.6, clearcoatRoughness: 0.2 }), { key: 'poster' });
  S.sign = lit(new THREE.MeshStandardMaterial({ map: signs, emissiveMap: signs, emissive: '#ffffff', emissiveIntensity: 0.6, roughness: 0.35 }), { key: 'sign' }); L.sign = S.sign;
  S.glass = new THREE.MeshStandardMaterial({ color: '#dcebee', roughness: 0.05, metalness: 0, transparent: true, opacity: 0.13, envMapIntensity: 2.2, depthWrite: false, side: THREE.DoubleSide });
  S.glow = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false, color: new THREE.Color(2.1, 2.1, 2.1) }); S.glowV = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false, color: new THREE.Color(2.6, 2.6, 2.6) }); L.glowV = S.glowV;
  const lmU = { lD: { value: lD }, lN: { value: lN }, dM: { value: sol } };
  for (const k of ['granito', 'parquet', 'damier', 'terra', 'dalle']) { const m = S[k].clone(); m.userData = { u: lmU }; m.defines = { ...m.defines, PACKN: 1 }; m.roughness = 0.9; m.envMapIntensity = 0.3; S['F_' + k] = lit(m, { rim: 0, key: 'sol' + k, head: `uniform sampler2D lD,lN,dM; vec3 lmAt(vec3 p){ vec2 u=vec2(p.x/${W * 2}.+.5,p.z/${D * 2}.+.5); vec3 a=texture2D(lD,u).rgb,b=texture2D(lN,u).rgb; return giT(mix(a*a,b*b,gK)*gR*gE); }`, frag: `vec4 dc=texture2D(dM,vec2(vWp.x/${W * 2}.+.5,.5-vWp.z/${D * 2}.)); diffuseColor.rgb=mix(diffuseColor.rgb,dc.rgb*(.75+.35*diffuseColor.g),dc.a);`, gi: 'lmAt(vWp)' }); }
  for (const { mat, mesh } of data.static) { const o = new THREE.Mesh(geom(mesh), S[mat] || S.laque); o.receiveShadow = !['glow', 'glowV', 'glass'].includes(mat); if (mat === 'glass') { o.renderOrder = 4; o.userData.noAO = 1; } if (mat.startsWith('F_')) o.userData.sol = 1; o.matrixAutoUpdate = false; scene.add(o); }

  // instances par secteur
  const M = new THREE.Matrix4(), P = new THREE.Vector3(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), C = new THREE.Color(), stock = [], lod = [], HIDE = { etiquette: 26, glacon: 24, crevette_l: 38, ardoise: 38, saucisse_l: 45, camembert_l: 45, caisse_e: 60, bouquet: 70, panier_m2: 60, transpal: 60, saucisson_l: 90, caddie_l: 90, palette: 70, cagette: 95, steak_l: 55, poisson_l: 60, rouget_l: 60, prune_l: 60 }; L.lod = p => { for (const q of lod) { const d = Math.hypot(q.c.x - p.x, q.c.z - p.z) - q.r; if (q.max) { q.hid = d > q.max; q.m.visible = !q.hid; continue; } q.m.geometry = d < (lite ? 3 : 14) ? q.near : q.far; } };
  for (const [k, b] of Object.entries(data.inst)) {
    if (lite && (k === 'glacon' || k === 'etiquette')) continue;
    const a = new Float32Array(Uint8Array.from(atob(b), c => c.charCodeAt(0)).buffer), cells = new Map(); for (let i = 0; i < a.length; i += 10) { const id = `${Math.floor((a[i] + W) / 28)}|${Math.floor((a[i + 2] + D) / 20)}`; if (!cells.has(id)) cells.set(id, []); cells.get(id).push(i); }
    for (const list of cells.values()) {
      let g = asset(k), far = null; if (k.startsWith('g_')) { const at = new THREE.InstancedBufferAttribute(new Float32Array(list.map(i => a[i + 8])), 1); g = g.clone(); g.setAttribute('aL', at); far = asset(k + '_f').clone(); far.setAttribute('aL', at); }
      const m = new THREE.InstancedMesh(g, matOf(k), list.length); list.forEach((i, n) => { M.compose(P.set(a[i], a[i + 1], a[i + 2]), Q.set(a[i + 3], a[i + 4], a[i + 5], a[i + 6]), V.setScalar(a[i + 7])); m.setMatrixAt(n, M); m.setColorAt(n, C.setScalar(a[i + 9])); }); m.computeBoundingSphere(); m.receiveShadow = false; m.userData.noAO = 1; m.matrixAutoUpdate = false; scene.add(m); if (HIDE[k]) lod.push({ m, max: HIDE[k] * (lite ? 0.6 : 1), c: m.boundingSphere.center, r: m.boundingSphere.radius }); if (far) lod.push({ m, near: g, far, c: m.boundingSphere.center, r: m.boundingSphere.radius }); if (!['neon', 'lampe', 'plante'].includes(k)) stock.push(m);
    }
  }
  // tubes, éteints rayon par rayon
  const tg = new THREE.BoxGeometry(0.46, 0.03, 4.3), tm = new THREE.MeshBasicMaterial({ color: new THREE.Color(3.4, 3.3, 3.1), toneMapped: false, fog: false }), gr = ZONES.map(() => []); for (const t of data.tubes) { let b = 0, bd = 1e9; ZONES.forEach((z, i) => { const dx = Math.max(z.x0 - t[0], 0, t[0] - z.x1), dz = Math.max(z.z0 - t[2], 0, t[2] - z.z1), d = dx + dz; if (d < bd) { bd = d; b = i; } }); gr[b].push(t); }
  L.tubes = gr.map(p => { const m = new THREE.InstancedMesh(tg, tm, p.length); p.forEach((t, i) => m.setMatrixAt(i, M.makeTranslation(...t))); m.computeBoundingSphere(); m.userData.noAO = 1; scene.add(m); return m; });

  // reflet du sol ciré
  const refl = new Reflector(new THREE.PlaneGeometry(W * 2, D * 2), { textureWidth: 768, textureHeight: 768, multisample: 0, clipBias: 0.002, shader: {
    name: 'cire', uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null }, k: { value: 0.2 }, nm: { value: foam } },
    vertexShader: 'uniform mat4 textureMatrix; varying vec4 vUv; varying vec3 vW; void main(){ vUv=textureMatrix*vec4(position,1.); vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }',
    fragmentShader: `uniform sampler2D tDiffuse,nm; uniform float k; varying vec4 vUv; varying vec3 vW;
      void main(){ vec2 u=vUv.xy/vUv.w; vec3 c=vec3(0.); vec3 n=texture2D(nm,vW.xz*.11).rgb; float w=texture2D(nm,vW.xz*.037).b; u+=(n.xy-.5)*.02; float b=.55+w*.9; float t=0.;
        for(int i=-5;i<=5;i++){ float f=float(i),g=exp(-f*f*.09); c+=texture2D(tDiffuse,u+vec2(f*.0006,f*.0052)*b).rgb*g; t+=g; } c/=t; vec3 v=normalize(cameraPosition-vW); float fr=.05+1.1*pow(1.-max(v.y,0.),3.5);
        gl_FragColor=vec4(min(c,vec3(.95))*k*fr*(1.1-w*.3),1.); }` } });
  Object.assign(refl.material, { transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }); refl.rotation.x = -Math.PI / 2; refl.position.y = 0.006; refl.renderOrder = 1; refl.userData.noAO = 1; scene.add(refl); L.refl = refl;
  const obr = refl.onBeforeRender, hid = new Set(); refl.onBeforeRender = (...a) => { hid.clear(); for (const m of stock) { if (!m.visible) hid.add(m); m.visible = false; } obr(...a); for (const m of stock) m.visible = !hid.has(m); };

  // dehors
  sky.repeat.x = 1; const sk = new THREE.Mesh(new THREE.PlaneGeometry(460, 100), new THREE.MeshBasicMaterial({ map: sky, fog: false })); sk.position.set(0, 18, D + 70); sk.rotation.y = Math.PI; scene.add(sk); const lot = new THREE.Mesh(new THREE.PlaneGeometry(460, 72), new THREE.MeshStandardMaterial({ color: '#26242a', roughness: 0.45, envMapIntensity: 0.5 })); lot.rotation.x = -Math.PI / 2; lot.position.set(0, -0.03, D + 36); scene.add(lot);

  // faisceaux des suspensions
  const cg = new THREE.ConeGeometry(1.9, 4.2, 28, 1, true), cn = cg.attributes.position.count, ca = new Float32Array(cn * 3); for (let q = 0; q < cn; q++) ca.fill(cg.attributes.position.getY(q) > 0 ? 1 : 0, q * 3, q * 3 + 3); cg.setAttribute('color', new THREE.BufferAttribute(ca, 3));
  L.cones = new THREE.InstancedMesh(cg, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.08, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }), data.pend.length); data.pend.forEach(([x, y, z, c], q) => { L.cones.setMatrixAt(q, M.makeTranslation(x, y - 1.95, z)); L.cones.setColorAt(q, C.set(c)); }); L.cones.userData.noAO = 1; L.cones.renderOrder = 5; L.cones.frustumCulled = false; scene.add(L.cones);

  // lumière directe : uniquement pour les ombres de ce qui bouge
  const sun = L.sun = new THREE.DirectionalLight('#fff4e2', 1); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -26, right: 26, top: 26, bottom: -26, near: 1, far: 70 }); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.04; sun.shadow.radius = 5; scene.add(sun, sun.target);
  const spot = q => { const s = new THREE.SpotLight(q, 0, 34, 0.6, 0.7, 1.1); scene.add(s, s.target); return s; }; L.head = spot('#fff0cc'); L.beacon = spot('#ff7a1a'); L.flash = new THREE.PointLight('#ffd28a', 0, 12, 1.5); scene.add(L.flash);
  return L;
}

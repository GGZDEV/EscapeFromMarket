import * as THREE from 'three';
import { json, tex, geom, lit } from './assets.js';
const [A, atlas] = await Promise.all([json('props.json'), tex('pack.webp', { rep: false, an: 8 })]);
const TINT = { head: 'uniform vec3 uT;', frag: 'float tx=max(vColor.r,max(vColor.g,vColor.b)),tn=min(vColor.r,min(vColor.g,vColor.b)); diffuseColor.rgb*=mix(vec3(1.),uT,step(tx-tn,.03)*step(.42,tn));' };
export const MAT = {
  food: lit(new THREE.MeshPhysicalMaterial({ map: atlas, vertexColors: true, roughness: 0.46, clearcoat: 0.35, clearcoatRoughness: 0.38 }), { rim: 0.4 }),
  pack: lit(new THREE.MeshStandardMaterial({ map: atlas, vertexColors: true, roughness: 0.5 })),
  lac: lit(new THREE.MeshPhysicalMaterial({ map: atlas, vertexColors: true, roughness: 0.38, clearcoat: 1, clearcoatRoughness: 0.08 }), { rim: 0.35 }),
  met: lit(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.16, metalness: 1, envMapIntensity: 1.25 }), { key: 'm' }),
  met2: lit(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.24, metalness: 0.85, envMapIntensity: 1.3 }), { key: 'm2' }),
  leaf: lit(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, side: THREE.DoubleSide }), { key: 'leaf', rim: 0.5 }),
  glow: new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 2.5, 1.8), toneMapped: false })
};
// produits de rayon : l'étiquette est choisie par instance dans l'atlas 8 x 8
export const goods = lit(new THREE.MeshStandardMaterial({ map: atlas, vertexColors: true, roughness: 0.42 }), { key: 'goods', vhead: 'attribute float aL;', vert: 'if(uv.x<.006&&uv.y>.994) vMapUv=vec2(.0025,.9975); else vMapUv=(vec2(mod(aL,8.),7.-floor(aL/8.))+uv)/8.;' });
const cache = {}; export const asset = k => cache[k] ||= geom(A[k]); export const kind = k => A[k].k;
export const matOf = k => k.startsWith('g_') ? goods : MAT[kind(k)];
export const PRODUCTS = [
  ['lait', 'Lait', 'cremerie', 2], ['cereales', 'Céréales', 'epicerie', 4], ['pizza', 'Pizza', 'surgeles', 5], ['soda', 'Soda', 'epicerie', 3],
  ['baguette', 'Baguette', 'boulangerie', 1], ['fromage', 'Fromage', 'cremerie', 6], ['pasteque', 'Pastèque', 'primeur', 4], ['bananes', 'Bananes', 'primeur', 2],
  ['pq', 'Papier toilette', 'maison', 7], ['lessive', 'Lessive', 'maison', 9], ['oeufs', 'Œufs', 'cremerie', 3], ['confiture', 'Confiture', 'epicerie', 4],
  ['steak', 'Entrecôte', 'boucherie', 11], ['jambon', 'Jambon', 'boucherie', 9], ['poisson', 'Poisson', 'poissonnerie', 8], ['tomates', 'Tomates', 'primeur', 3],
  ['croissant', 'Croissant', 'boulangerie', 2], ['glace', 'Glace', 'surgeles', 6]
].map(([id, name, dept, price]) => ({ id, name, dept, price, lux: false, geometry: asset(id), scale: { steak: 1.15, oeufs: 1, pq: 1, baguette: 1.15 }[id] || 1.12 })).concat([ // les précieux : trois par partie, visibles de loin ; les produits fins sont juste mieux payés
  ['champagne', 'Champagne', 22, 1.35], ['homard', 'Homard', 28, 1.25], ['caviar', 'Caviar', 35, 1.6], ['truffe', 'Truffe', 30, 1.6], ['robot', 'Robot pâtissier', 240, 1.8, 1], ['tele', 'Télé', 400, 1.45, 1], ['telephone', 'Téléphone', 350, 1.6, 1]
].map(([id, name, price, scale, lux]) => ({ id, name, price, scale, lux: !!lux, geometry: asset(id) })));
// alignements de produits ordinaires, chacun dans son rayon : [rayon, x, z, dx, dz, nombre]
const TRAILS = [...[-110, -92, -74, -56].map(x => ['boucherie', x, -74.4, 2.6, 0, 4]), ...[-37, -22, 0, 18, 33].map(x => ['cremerie', x, -77, 2.4, 0, 3]), ...[48, 66, 84, 102].map(x => ['poissonnerie', x, -74.4, 2.6, 0, 4]),
  ...[-54, -30, -8].map(z => ['primeur', -100, z, 0, 2.8, 5]), ...[-52, -28, 0].map(z => ['primeur', -86.3, z, 0, 2.8, 4]), ...[30, 50].flatMap(z => [['boulangerie', -97, z, 0, 2.8, 4], ['boulangerie', -85.5, z + 2, 0, 2.8, 4]]),
  ...[-56, -34, -12].map(z => ['surgeles', 100, z, 0, 2.8, 5]), ...[-50, -22, 4].map(z => ['surgeles', 86.8, z, 0, 2.8, 4]), ...[28, 54].flatMap(z => [['maison', 100, z, 0, 2.8, 4], ['maison', 86.5, z + 2, 0, 2.8, 4]]),
  ...[-48, -34, -20, 20, 34, 48].flatMap((x, i) => [-56, -28, 0, 28].filter((_, j) => (i + j) % 2 === 0 || i > 1 && i < 4).map(z => ['epicerie', x, z, 0, 3.4, 5]))];
const turn = {}; export const SPOTS = TRAILS.flatMap(([d, x, z, dx, dz, n]) => { const own = PRODUCTS.map((p, i) => i).filter(i => PRODUCTS[i].dept === d); turn[d] = (turn[d] || 0) + 1; const type = own[turn[d] % own.length]; return Array.from({ length: n }, (_, i) => ({ type, x: x + dx * i, z: z + dz * i, it: null, t: 0 })); }).concat([['champagne', -48, -22], ['champagne', 48, -50], ['homard', 60.4, -74.4], ['caviar', 78.4, -74.4], ['truffe', -100, -38.6]].map(([id, x, z]) => ({ type: PRODUCTS.findIndex(p => p.id === id), x, z, it: null, t: 0, fin: true })));

export const CARTS = [
  { id: 'classique', name: 'Le Classique', need: 0, desc: 'Équilibré, une roue qui grince.', color: '#c8301e', max: 23, acc: 21, mass: 1, turn: 2.7, cap: 40, stats: [3, 3, 3], w: [[-0.33, -0.5, 1], [0.33, -0.5, 1], [-0.27, 0.56, 1], [0.27, 0.56, 1]], slot: [0.6, 0.34, 1.0], sz: 0.02 },
  { id: 'panier', name: 'Le Panier', need: 30, old: 12, desc: 'Une fusée. Un choc et il vole.', color: '#1f7f86', max: 25.5, acc: 25, mass: 0.68, turn: 3.2, cap: 24, stats: [5, 1, 2], w: [[-0.3, -0.42, 0], [0.3, -0.42, 0], [-0.3, 0.42, 0], [0.3, 0.42, 0]], slot: [0.8, 0.32, 0.8], sz: 0 },
  { id: 'mamie', name: 'Le Mamie', need: 90, old: 30, desc: 'Lent à lancer, impossible à bouger.', color: '#7d3f63', max: 21.5, acc: 17, mass: 1.75, turn: 2.35, cap: 46, stats: [2, 5, 3], w: [[-0.42, -0.42, 0], [0.42, -0.42, 0], [-0.36, 0.52, 0], [0.36, 0.52, 0]], slot: [1.17, 0.36, 0.8], sz: 0.05, sw: 1.3 },
  { id: 'bolide', name: 'Le Bolide', need: 180, old: 60, desc: 'La voiture pour enfants. Drift permanent.', color: '#e2a22b', max: 24, acc: 22, mass: 1.2, turn: 3.05, cap: 54, stats: [4, 4, 5], w: [[-0.44, -0.56, 2], [0.44, -0.56, 2], [-0.44, 0.56, 2], [0.44, 0.56, 2]], slot: [0.78, 0.34, 0.6], sz: -0.33, sw: 1.15 }
];
export function makeCart(id, color) {
  const def = CARTS.find(c => c.id === id), root = new THREE.Group(), piv = new THREE.Group(), inner = new THREE.Group(), body = new THREE.Group(); piv.position.y = 0.62; inner.position.y = -0.62; root.add(piv); piv.add(inner); inner.add(body);
  const paint = MAT.lac.clone(); paint.userData = { u: { uT: { value: new THREE.Color(color || def.color) } } }; lit(paint, { rim: 0.35, key: 'tint', ...TINT });
  const mesh = (g, m, p) => { const o = new THREE.Mesh(g, m); o.castShadow = o.receiveShadow = true; p.add(o); return o; }; mesh(asset(id + '_m'), MAT.met, body); mesh(asset(id + '_t'), paint, body);
  const wheels = def.w.map(([x, z, t]) => { const p = new THREE.Group(), big = t === 2, r = big ? 0.235 : 0.125; p.position.set(x, r, z); inner.add(p); if (t === 1) mesh(asset('fork'), MAT.met, p); return { pivot: p, wheel: mesh(asset(big ? 'w_b' : 'w_s'), MAT.lac, p), front: z > 0, r }; });
  return { root, piv, body, wheels, slot: def.slot, sz: def.sz, slotW: def.sw || 1 };
}
export function makeScrubber() { const g = new THREE.Group(), o = new THREE.Mesh(asset('laveuse'), MAT.lac); o.castShadow = o.receiveShadow = true; g.add(o); return g; }

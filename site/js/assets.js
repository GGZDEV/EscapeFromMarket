import * as THREE from 'three';
// ── Chargement : maillages issus de Blender (binaire en base64), textures, éclairage précalculé
const bin = s => Uint8Array.from(atob(s), c => c.charCodeAt(0)).buffer;
export function geom(m) {
  const g = new THREE.BufferGeometry(), q = new Uint16Array(bin(m.p)), P = new Float32Array(m.n * 3), n = new Int8Array(bin(m.nm)), N = new Float32Array(m.n * 3);
  for (let i = 0; i < P.length; i++) { P[i] = q[i] * m.sc + m.lo[i % 3]; N[i] = n[i] / 127; }
  g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); 
  if (m.uvf) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(bin(m.uvf)), 2)); else g.setAttribute('uv', new THREE.BufferAttribute(new Uint16Array(bin(m.uv)), 2, true));
  g.setIndex(new THREE.BufferAttribute(m.i32 ? new Uint32Array(bin(m.i)) : new Uint16Array(bin(m.i)), 1));
  if (m.c) { const s = new Uint8Array(bin(m.c)), C = new Float32Array(m.n * 3); for (let i = 0; i < C.length; i++) { const v = s[i] / 255; C[i] = v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); } g.setAttribute('color', new THREE.BufferAttribute(C, 3)); }
  if (m.j) { g.setAttribute('aJ', new THREE.BufferAttribute(new Uint8Array(bin(m.j)), 4)); g.setAttribute('aW', new THREE.BufferAttribute(new Uint8Array(bin(m.w)), 4, true)); }
  return g;
}
export const half = s => new Uint16Array(bin(s));
const TL = new THREE.TextureLoader(), base = new URL('../a/', import.meta.url).href;
export const prog = { n: 0, d: 0, on: null }; const tick = p => { prog.n++; return p.then(v => { prog.d++; prog.on?.(prog.d / prog.n); return v; }); };
export const tex = (f, { srgb = true, rep = true, an = 8 } = {}) => tick(TL.loadAsync(base + f)).then(t => { t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; if (rep) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = an; return t; });
export const json = f => tick(fetch(base + f).then(r => { if (!r.ok) throw new Error(f + ' ' + r.status); return r.json(); }));

// ── Éclairage global précalculé (Cycles) : volume de sondes, 6 directions, jour et fermeture
const w1 = new THREE.DataTexture(new Uint8Array([110, 104, 96, 255]), 1, 1); w1.needsUpdate = true;
export const GI = { gD: { value: w1 }, gN: { value: w1 }, gK: { value: 0 }, gO: { value: new THREE.Vector3() }, gC: { value: new THREE.Vector3(1e6, 1e6, 1e6) }, gG: { value: new THREE.Vector3(1, 1, 1) }, gR: { value: 6 }, gE: { value: 1 } };
const GLSL = `vec3 giT(vec3 c){ c*=vec3(.88,1.,1.24); return c/(1.+.2*max(c.r,max(c.g,c.b))); }
uniform sampler2D gD,gN; uniform float gK,gR,gE; uniform vec3 gO,gC,gG;
vec3 gF(vec2 g,float y,float f){ vec2 u=(clamp(g,vec2(.5),gG.xz-.5)+vec2(f*gG.x,y*gG.z))/vec2(6.*gG.x,gG.y*gG.z); vec3 a=texture2D(gD,u).rgb,b=texture2D(gN,u).rgb; return mix(a*a,b*b,gK); }
vec3 giAt(vec3 p,vec3 n){ vec3 g=(p+n*.35-gO)/gC+.5; float y=clamp(g.y-.5,0.,gG.y-1.),y0=floor(y),yf=y-y0,y1=min(y0+1.,gG.y-1.); vec3 w=n*n; float fx=n.x>0.?0.:1.,fy=n.y>0.?2.:3.,fz=n.z>0.?4.:5.;
  vec3 a=gF(g.xz,y0,fx)*w.x+gF(g.xz,y0,fy)*w.y+gF(g.xz,y0,fz)*w.z, b=gF(g.xz,y1,fx)*w.x+gF(g.xz,y1,fy)*w.y+gF(g.xz,y1,fz)*w.z; return giT(mix(a,b,yf)*gR*gE); }`;
export function lit(m, { rim = 0.25, vert = '', head = '', frag = '', gi = '', wrap = 0, key = '', vhead = '' } = {}) {
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, GI, m.userData.u || {});
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 vWp;\n${vhead}`).replace('#include <beginnormal_vertex>', `${m.userData.preN || ''}\n#include <beginnormal_vertex>\n${m.userData.postN || ''}`).replace('#include <begin_vertex>', `#include <begin_vertex>\n${m.userData.postV || ''}\n${vert}`).replace('#include <project_vertex>', `#include <project_vertex>
      vec4 wq=vec4(transformed,1.);
      #ifdef USE_INSTANCING
        wq=instanceMatrix*wq;
      #endif
      vWp=(modelMatrix*wq).xyz;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vWp;\n${GLSL}\n${head}`).replace('#include <color_fragment>', `#include <color_fragment>\n${frag}`)
      .replace('#include <lights_fragment_begin>', `#include <lights_fragment_begin>\nvec3 giN=inverseTransformDirection(normal,viewMatrix); vec3 giV=${gi || 'giAt(vWp,giN)'}; irradiance+=giV;`)
      .replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>\niblIrradiance=vec3(0.); radiance*=min(1.25,.12+dot(giV,vec3(.33))*.42);`)
      .replace('#include <opaque_fragment>', `float rf=pow(1.-saturate(dot(normal,normalize(vViewPosition))),3.); outgoingLight+=giV*rf*${rim.toFixed(3)}*(.15+diffuseColor.rgb);\n#include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'lit' + rim + key + frag + gi + (m.userData.postV || ''); return m;
}
// matière à textures raccordables : couleur + (normale xy, rugosité)
export async function surface(name, { tint = '#ffffff', metal = 0, nk = 1, vc = true, rough = 1, ...o } = {}) {
  const [a, n] = await Promise.all([tex(name + '.webp'), tex(name + '_n.webp', { srgb: false })]);
  const m = new THREE.MeshStandardMaterial({ map: a, normalMap: n, color: tint, vertexColors: vc, metalness: metal, roughness: rough, normalScale: new THREE.Vector2(nk, nk) });
  return lit(packed(m), { ...o, key: name + (o.key || '') });
}
// la carte _n stocke la rugosité dans le bleu : on reconstruit z
export function packed(m) { const f = m; f.userData.packed = 1; const old = f.onBeforeCompile; void old; f.defines = { ...(f.defines || {}), PACKN: 1 }; return f; }
THREE.ShaderChunk.normal_fragment_maps = THREE.ShaderChunk.normal_fragment_maps.replace('vec3 mapN = texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0;', `vec3 mapN = texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0;
	#ifdef PACKN
		roughnessFactor *= mapN.z * .5 + .5; mapN.z = sqrt(max(0.,1.-dot(mapN.xy,mapN.xy)));
	#endif`);

// River, lake, creeks, waves, splashes and wet stones.
// Sections (search for the name): Waves | Surf | Creeks and rivers | Water | Stone shapes | River stones | Splashes | Car in the water | Rivers from afar | Water, joined to the land

import * as THREE from 'three';
import { kept } from './keep.js';

/* ============ Waves ========================================================================================================= */
// Wind waves. One wind, one real wave spectrum (JONSWAP: wind speed + how much open water it has blown over),
// turned into a moving surface on the graphics card by an inverse Fourier transform. Costs the processor nothing.
// Three patches of different size (LEN, feet) repeat over the water; together they never line up, so no tiling shows.
const N = 128, LEN = [907, 139, 23.7], BAND = [[0, .272], [.272, 1.59], [1.59, 1e3]];   // feet; wave numbers (rad/ft) each patch carries
const FT = .3048, GWaves = 9.81;

/** what a steady wind does to open water. wind ft/s, fetch ft -> { hs ft, length ft, period s } */
function sea(wind, fetch) { const U = Math.max(.4, wind * FT), F = Math.max(3, fetch * FT), hs = Math.min(.0016 * Math.sqrt(U * U * F / GWaves), .21 * U * U / GWaves), wp = Math.max(22 * Math.cbrt(GWaves * GWaves / (U * F)), .87 * GWaves / U); return { hs: hs / FT, length: 2 * Math.PI * GWaves / (wp * wp) / FT, period: 2 * Math.PI / wp, wp }; }

const VERTWaves = 'void main(){ gl_Position=vec4(position.xy,0.,1.); }';
const HEADWaves = 'precision highp float; precision highp int; precision highp sampler2D;\n#define PI 3.14159265\nconst int N=' + N + ';\n';
const SPECTRUM = HEADWaves + /* glsl */`
layout(location=0) out vec4 A; layout(location=1) out vec4 B; uniform sampler2D tRand; uniform float uTime, uU, uWp, uAlpha, uSpread; uniform vec2 uDir; uniform vec3 uLen; uniform vec2 uBand[3]; uniform vec4 uSwell; uniform float uGain;
float dirw(float th, float s){ float n = s<5.? .163+s*(.192+s*(-.044+s*(.00776-.000564*s))) : .393+s*(.059+s*(-9.53e-4+s*(1.07e-5-4.8e-8*s))); return n*pow(abs(cos(th*.5)),2.*s); }
float amp(vec2 k, vec2 band){ float l=length(k); if(l<band.x||l>=band.y||l<1e-5) return 0.; float K=l/.3048, q=K/363., w=sqrt(9.81*K*(1.+q*q)), dw=9.81*(1.+3.*q*q)/(2.*w);
  float r=uWp/w, sg=w<uWp?.07:.09, pk=exp(-pow(w-uWp,2.)/(2.*sg*sg*uWp*uWp)); float S=uAlpha*9.81*9.81/pow(w,5.)*exp(-1.25*r*r*r*r)*pow(3.3,pk);
  float th=atan(k.y,k.x)-atan(uDir.y,uDir.x); th=mod(th+PI,2.*PI)-PI; float x=w/uWp, s=max(x<1.? 6.97*pow(x,4.06) : 9.77*pow(x,-2.4), .6)*uSpread;
  float D=mix(dirw(th,s), dirw(PI-abs(th),s), .0); D=mix(D,1./(2.*PI),clamp(.35-.35*uSpread,0.,.8)); float E=S*D;
  if(uSwell.x>0.){ float sw=uSwell.y*.05; float t2=atan(k.y,k.x)-uSwell.z; t2=mod(t2+PI,2.*PI)-PI; E+=uSwell.x*exp(-pow(w-uSwell.y,2.)/(2.*sw*sw))/(sw*2.5066)*dirw(t2,30.); }
  return sqrt(max(E*dw/K,0.)*exp(-q*q*9.)); }                                     // m, per sqrt(dk^2)
void main(){ ivec2 p=ivec2(gl_FragCoord.xy); int c=p.x/N; ivec2 i=ivec2(p.x%N,p.y); vec2 n=vec2(i.x<N/2?i.x:i.x-N, i.y<N/2?i.y:i.y-N); float L=uLen[c], dk=2.*PI/L; vec2 k=n*dk; float l=length(k);
  if(l<1e-6||i.x==N/2||i.y==N/2){ A=B=vec4(0.); return; }
  ivec2 m=ivec2((N-i.x)%N,(N-i.y)%N); vec2 g=texelFetch(tRand,ivec2(i.x+c*N,i.y),0).xy, gm=texelFetch(tRand,ivec2(m.x+c*N,m.y),0).xy; float s=.5*dk/.3048*uGain/.3048;
  vec2 h0=g*amp(k,uBand[c])*s, hm=gm*amp(-k,uBand[c])*s; float K=l/.3048, w=sqrt(9.81*K*(1.+K*K/131769.)); float a=w*uTime; vec2 e=vec2(cos(a),-sin(a));
  vec2 h=vec2(h0.x*e.x-h0.y*e.y, h0.x*e.y+h0.y*e.x)+vec2(hm.x*e.x-hm.y*e.y, -(hm.x*e.y+hm.y*e.x));   // h0 e^-iwt + conj(hm) e^iwt
  vec2 ih=vec2(-h.y,h.x), u=k/l; vec2 dx=ih*u.x, dz=ih*u.y, sx=ih*k.x, sz=ih*k.y, xx=-h*k.x*u.x, zz=-h*k.y*u.y, xz=-h*k.x*u.y;
  #define PACK(a,b) vec2(a.x-b.y,a.y+b.x)
  A=vec4(PACK(h,dx),PACK(dz,xz)); B=vec4(PACK(sx,sz),PACK(xx,zz)); }`;
const BUTTERFLY = HEADWaves + /* glsl */`
layout(location=0) out vec4 A; layout(location=1) out vec4 B; uniform sampler2D tA,tB; uniform int uSize; uniform bool uX;
vec4 cm(vec2 w, vec4 v){ return vec4(w.x*v.x-w.y*v.y,w.x*v.y+w.y*v.x,w.x*v.z-w.y*v.w,w.x*v.w+w.y*v.z); }
void main(){ ivec2 p=ivec2(gl_FragCoord.xy); int c=p.x/N, i=uX? p.x%N : p.y, h=uSize/2, e=(i/uSize)*h+(i%h), o=e+N/2; ivec2 a=uX? ivec2(e+c*N,p.y) : ivec2(p.x,e), b=uX? ivec2(o+c*N,p.y) : ivec2(p.x,o);
  float t=2.*PI*float(i%uSize)/float(uSize); vec2 w=vec2(cos(t),sin(t)); A=texelFetch(tA,a,0)+cm(w,texelFetch(tA,b,0)); B=texelFetch(tB,a,0)+cm(w,texelFetch(tB,b,0)); }`;
// finished maps: D = sideways x, height, sideways z, foam that lingers; S = slope x, slope z, slope squared (its average tells how rough the blurred-out water is), folding
const FINISH = HEADWaves + /* glsl */`
layout(location=0) out vec4 D; layout(location=1) out vec4 S; uniform sampler2D tA,tB,tOld; uniform int uC; uniform float uChop, uDt, uFoamAt, uFoamGain, uFade; uniform vec2 uDrift;
void main(){ ivec2 p=ivec2(gl_FragCoord.xy), q=p+ivec2(uC*N,0); vec4 a=texelFetch(tA,q,0), b=texelFetch(tB,q,0); float jx=1.+uChop*b.z, jz=1.+uChop*b.w, xz=uChop*a.w, J=jx*jz-xz*xz; vec2 s=b.xy/max(vec2(jx,jz),.35);
  float old=textureLod(tOld,(gl_FragCoord.xy-uDrift)/float(N),0.).w; float f=max(old*exp(-uDt*uFade), clamp((uFoamAt-J)*uFoamGain,0.,1.));
  D=vec4(uChop*a.y,a.x,uChop*a.z,f); S=vec4(s,dot(s,s),J); }`;

function createWaves({ renderer, patches = 3 }) {
  const gl = renderer.getContext(), full = !!gl.getExtension('EXT_color_buffer_float'), type = full ? THREE.FloatType : THREE.HalfFloatType, W = N * 3;
  const mrt = (w, h, o) => { let t; const q = { depthBuffer: false, ...o }; t = new THREE.WebGLRenderTarget(w, h, { ...q, count: 2 }); if (!t.textures && !Array.isArray(t.texture)) { t.dispose(); t = new THREE.WebGLMultipleRenderTargets(w, h, 2, q); for (const x of t.texture) { x.minFilter = q.minFilter; x.magFilter = q.magFilter; x.type = q.type; x.wrapS = x.wrapT = q.wrapS || THREE.ClampToEdgeWrapping; x.generateMipmaps = !!q.generateMipmaps; x.anisotropy = q.anisotropy || 1; } } return t; };
  const T = (t, i) => (t.textures || t.texture)[i];
  const ping = [0, 1].map(() => mrt(W, N, { type, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }));
  const an = Math.min(4, renderer.capabilities.getMaxAnisotropy()), out = [0, 1, 2].map(() => [0, 1].map(() => mrt(N, N, { type: THREE.HalfFloatType, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, generateMipmaps: true, anisotropy: an })));
  // the same dice every time, so the same wind makes the same sea on every machine
  let s = 1928; const rnd = () => { s = Math.imul(s ^ s >>> 15, 0x2c1b3c6d) + 0x9e3779b9 | 0; let t = Math.imul(s ^ s >>> 13, 0x85ebca6b); return ((t ^ t >>> 16) >>> 0) / 4294967296; };
  const R = new Float32Array(W * N * 4); for (let i = 0; i < W * N; i++) { const r = Math.sqrt(-2 * Math.log(1 - rnd())), a = rnd() * 6.2831853; R[i * 4] = r * Math.cos(a); R[i * 4 + 1] = r * Math.sin(a); }
  const rand = new THREE.DataTexture(R, W, N, THREE.RGBAFormat, THREE.FloatType); rand.needsUpdate = true;
  const v = x => ({ value: x }), quad = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3))), scene = new THREE.Scene(), cam = new THREE.Camera(); quad.frustumCulled = false; scene.add(quad);
  const mat = (fragmentShader, uniforms) => new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: VERTWaves, fragmentShader, uniforms, depthTest: false, depthWrite: false, toneMapped: false });
  const spec = mat(SPECTRUM, { tRand: v(rand), uTime: v(0), uU: v(5), uWp: v(1), uAlpha: v(.01), uSpread: v(1), uDir: v(new THREE.Vector2(1, 0)), uLen: v(new THREE.Vector3(...LEN)), uBand: v(BAND.map(b => new THREE.Vector2(...b))), uSwell: v(new THREE.Vector4()), uGain: v(1) });
  const bf = mat(BUTTERFLY, { tA: v(null), tB: v(null), uSize: v(2), uX: v(true) }), fin = mat(FINISH, { tA: v(null), tB: v(null), tOld: v(null), uC: v(0), uChop: v(1), uDt: v(0), uFoamAt: v(.55), uFoamGain: v(1.6), uFade: v(.5), uDrift: v(new THREE.Vector2()) });
  const pass = (m, t) => { quad.material = m; m.uniformsNeedUpdate = true; renderer.setRenderTarget(t); renderer.render(scene, cam); };
  let flip = 0, clock = 0; const now = { wind: -1 }, tD = [0, 1, 2].map(() => v(null)), tS = [0, 1, 2].map(() => v(null)); let big = [];
  const W3 = {
    height: tD, slope: tS, sea: sea(5, 1000), clock: 0,
    /** wind ft/s, dir = unit vector the wind blows TOWARD in three.js (x, z), fetch ft, swell { hs ft, length ft, dir }, spread < 1 = confused slop (harbour) */
    set({ wind, dirX, dirZ, fetch, swell = null, spread = 1, gain = 1 }) { const U = Math.max(.4, wind * FT), F = Math.max(3, fetch * FT), u = spec.uniforms; W3.sea = sea(wind, fetch); u.uU.value = U; u.uWp.value = W3.sea.wp; u.uAlpha.value = .076 * Math.pow(U * U / (F * GWaves), .22) * Math.min(1, (22 * Math.cbrt(GWaves * GWaves / (U * F)) / W3.sea.wp) ** 4 + .0); u.uDir.value.set(dirX, dirZ).normalize(); u.uSpread.value = spread; u.uGain.value = gain;
      if (swell) u.uSwell.value.set((swell.hs * FT / 4) ** 2, Math.sqrt(2 * Math.PI * GWaves / (swell.length * FT)), Math.atan2(swell.dir[1], swell.dir[0]), 0); else u.uSwell.value.set(0, 0, 0, 0);
      const key = [wind.toFixed(1), fetch, dirX.toFixed(2), dirZ.toFixed(2), swell?.hs, spread, gain].join(); if (key !== now.key) { now.key = key; big = null; } W3.steep = W3.sea.hs / W3.sea.length; },
    update(dt) { const old = renderer.getRenderTarget(), auto = renderer.autoClear; renderer.autoClear = false; clock += dt; W3.clock = clock; spec.uniforms.uTime.value = clock; pass(spec, ping[0]); let a = 0;
      for (const x of [true, false]) for (let n = 2; n <= N; n *= 2) { bf.uniforms.uX.value = x; bf.uniforms.uSize.value = n; bf.uniforms.tA.value = T(ping[a], 0); bf.uniforms.tB.value = T(ping[a], 1); a ^= 1; pass(bf, ping[a]); }
      const f = fin.uniforms; f.tA.value = T(ping[a], 0); f.tB.value = T(ping[a], 1); f.uDt.value = dt;
      for (let c = 0; c < 3; c++) { f.uC.value = c; f.tOld.value = T(out[c][flip], 0); const k = dt * .02 * U_() / LEN[c] * N; f.uDrift.value.copy(spec.uniforms.uDir.value).multiplyScalar(k); f.uFade.value = [.30, .55, 1.2][c]; f.uFoamAt.value = W3.foamAt?.[c] ?? [.90, .80, .36][c]; f.uFoamGain.value = 5; f.uChop.value = W3.chop ?? 1.15; pass(fin, out[c][1 - flip]); tD[c].value = T(out[c][1 - flip], 0); tS[c].value = T(out[c][1 - flip], 1); }
      flip ^= 1; renderer.setRenderTarget(old); renderer.autoClear = auto; },
    /** average steepness of the smallest patch (waves under 4 ft), so rivers can ask for a set amount of ripple */ ripple() { return rms(2); }, /** the same for the waves of 4 to 23 ft */ chop_() { return rms(1); },
    /** height of the wind waves at a point (three.js x, z), feet: the 90 strongest waves of the same sea added up on the processor, for things that float */
    at(x, z, out = {}) { big ??= pick(); let h = 0, sx = 0, sz = 0; for (const b of big) { const a = b[0] * x + b[1] * z - b[2] * clock + b[4], c = Math.cos(a) * b[3], q = -Math.sin(a) * b[3]; h += c; sx += q * b[0]; sz += q * b[1]; } out.h = h; out.sx = sx; out.sz = sz; return out; },
    dispose() { for (const t of [...ping, ...out.flat()]) t.dispose(); rand.dispose(); for (const m of [spec, bf, fin]) m.dispose(); quad.geometry.dispose(); },
  };
  function rms(c) { const u = spec.uniforms, wp = u.uWp.value, al = u.uAlpha.value; let m = 0; for (let k = BAND[c][0]; k < Math.min(BAND[c][1], Math.PI * N / LEN[c]); k *= 1.05) { const K = k / FT, q = K / 363, w = Math.sqrt(GWaves * K * (1 + q * q)), dw = GWaves * (1 + 3 * q * q) / (2 * w); m += al * GWaves * GWaves / w ** 5 * Math.exp(-1.25 * (wp / w) ** 4) * dw * Math.exp(-q * q * 9) * K * K * K * .05; } return Math.max(1e-4, Math.sqrt(m) * u.uGain.value); }
  const U_ = () => spec.uniforms.uU.value / FT;
  function dirw(th, s) { const n = s < 5 ? .163 + s * (.192 + s * (-.044 + s * (.00776 - .000564 * s))) : .393 + s * (.059 + s * (-9.53e-4 + s * (1.07e-5 - 4.8e-8 * s))); return n * Math.abs(Math.cos(th * .5)) ** (2 * s); }
  function pick() { const u = spec.uniforms, wp = u.uWp.value, al = u.uAlpha.value, sp = u.uSpread.value, d0 = Math.atan2(u.uDir.value.y, u.uDir.value.x), sw = u.uSwell.value, L = []; let all = 0; const wrap = a => a - 2 * Math.PI * Math.round(a / 2 / Math.PI);
    for (let c = 0; c < 2; c++) { const dk = 2 * Math.PI / LEN[c]; for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { if (i === N / 2 || j === N / 2) continue; const kx = (i < N / 2 ? i : i - N) * dk, kz = (j < N / 2 ? j : j - N) * dk, l = Math.hypot(kx, kz); if (l < BAND[c][0] || l >= BAND[c][1] || l < 1e-6) continue;
      const K = l / FT, q = K / 363, w = Math.sqrt(GWaves * K * (1 + q * q)), dw = GWaves * (1 + 3 * q * q) / (2 * w), sg = w < wp ? .07 : .09, S = al * GWaves * GWaves / w ** 5 * Math.exp(-1.25 * (wp / w) ** 4) * 3.3 ** Math.exp(-((w - wp) ** 2) / (2 * sg * sg * wp * wp)), x = w / wp, s = Math.max(x < 1 ? 6.97 * x ** 4.06 : 9.77 * x ** -2.4, .6) * sp, a0 = Math.atan2(kz, kx);
      let D = dirw(wrap(a0 - d0), s); const m = Math.min(.8, Math.max(0, .35 - .35 * sp)); D = D * (1 - m) + m / 2 / Math.PI; let E = S * D; if (sw.x > 0) { const b = sw.y * .05; E += sw.x * Math.exp(-((w - sw.y) ** 2) / (2 * b * b)) / (b * 2.5066) * dirw(wrap(a0 - sw.z), 30); }
      const p = (j * W + i + c * N) * 4, g1 = R[p], g2 = R[p + 1], A = Math.sqrt(Math.max(E * dw / K, 0)) * .5 * dk / FT / FT * u.uGain.value, r = 2 * Math.hypot(g1, g2) * A; all += r * r; L.push([kx, kz, w, r, Math.atan2(g2, g1)]); } }
    L.sort((a, b) => b[3] - a[3]); const top = L.slice(0, 90); W3.share = top.reduce((a, b) => a + b[3] ** 2, 0) / (all || 1); return top; }
  return W3;
}

/* ============ Surf ========================================================================================================== */
// waves that feel the bottom, shared by the surface and by the water solved near you, so the swash on the sand belongs to the very waves you see coming in.
// needs: sampler2D tFoam; float uTime, uSea, uSurfLen, uSurfT.   d = feet to the water's edge, negative in the water
const SURF = /* glsl */`
float hsh(float n){ return fract(sin(n*12.9898)*43758.5453); }
vec3 surf(vec2 p, float d, float deep, out float A){ float n=textureLod(tFoam,p/610.,3.).g, ph=d/uSurfLen-uTime/uSurfT+n*2.6, id=floor(ph), f=ph-id, w=textureLod(tFoam,p/370.+hsh(id)*vec2(3.1,7.7),2.).g;
  float zone=smoothstep(-900.,-420.,d)*smoothstep(uSea*2.4,uSea*1.0,deep)*smoothstep(-.1,uSea*.25+.08,deep); A=min(uSea*.72,deep*.62+.05)*zone*smoothstep(.30,.62,w+.12);
  float up=smoothstep(0.,.80,f), dn=1.-smoothstep(.80,.97,f); return vec3(A*(up*up*up*dn-.12*zone), zone*smoothstep(.72,.86,f)*(1.-smoothstep(.95,1.,f)), zone*up*up*step(f,.86)); }
// how far up the shore the last wave has pushed the edge, feet of height; y = 1 while it is still climbing. Each wave its own size
vec2 swash(vec2 p){ float n=textureLod(tFoam,p/610.,3.).g, ph=-uTime/uSurfT+n*2.6-.80, id=floor(ph), s=1.-(ph-id), w=textureLod(tFoam,p/370.+hsh(id+1.)*vec2(3.1,7.7),2.).g, nib=textureLod(tFoam,p/27.+id*.37,1.).g; float R=(uSea*.34+.05)*smoothstep(.12,.70,w+.1)*(.65+.7*nib);
  return vec2(R*(smoothstep(0.,.30,s)*(1.-smoothstep(.32,1.,s))*1.35-.22), smoothstep(0.,.06,s)*(1.-smoothstep(.24,.40,s))); }
`;

/* ============ Creeks and rivers ============================================================================================= */
// The river near you, solved as it runs: depth and current on a small grid that follows the camera (shallow-water equations, HLL, one small pass a step).
// Water piles up in front of a stone, speeds up between two, drops, jumps and leaves a wake. A car or a boat pushes the same water.
const CAP = 4.5, HEAD = /* glsl */`precision highp float; precision highp int; precision highp sampler2D;
uniform sampler2D tS, tBed, tNoise; uniform float uN, uCell, uDt, uT; uniform vec2 uC, uOldC; uniform vec4 uB[4], uB2[4]; uniform vec2 uBv[4]; uniform int uBn; uniform float uSink[4];
ivec2 wr(ivec2 p){ int n=int(uN); return ivec2((p.x+n)%n,(p.y+n)%n); }
vec2 where_(vec2 f){ vec2 p=f-.5; return p+uN*floor((uC-p)/uN+.5); }                    // which cell of the world this pixel stands for
float inside(int i, vec2 w){ vec2 d=w-uB[i].xy; vec2 q=abs(vec2(dot(d,uB[i].zw), dot(d,vec2(uB[i].w,-uB[i].z)))) - uB2[i].xy; return 1.-smoothstep(-.6*uCell,.6*uCell,max(q.x,q.y)); }
// bed height against the still water level; a hull or a car body sinks into the water like a raised bed that moves
float bed(ivec2 p, vec2 w){ float b=texelFetch(tBed,wr(p),0).x; for(int i=0;i<4;i++){ if(i>=uBn) break; b+=min(uSink[i],max(-b,0.)*.8)*inside(i,w); } return b; }
`;
const STEP = HEAD + 'uniform sampler2D tFoam; uniform float uTime, uSea, uSurfLen, uSurfT;' + SURF + /* glsl */`out vec4 O; const float G=32.2;
vec3 hll(vec3 l, vec3 r, float bl, float br, vec2 n, float hc){ float zb=max(bl,br), hl=max(0.,l.x+bl-zb), hr=max(0.,r.x+br-zb); vec2 t=vec2(-n.y,n.x), ql=l.x>.02?l.yz/l.x:vec2(0.), qr=r.x>.02?r.yz/r.x:vec2(0.); float ul=dot(ql,n), ur=dot(qr,n), vl=dot(ql,t), vr=dot(qr,t);
  float cl=sqrt(G*hl), cr=sqrt(G*hr), sl=min(ul-cl,ur-cr), sr=max(ul+cl,ur+cr); vec3 fl=vec3(hl*ul,hl*ul*ul+.5*G*hl*hl,hl*ul*vl), fr=vec3(hr*ur,hr*ur*ur+.5*G*hr*hr,hr*ur*vr), f;
  if(hl<=0.&&hr<=0.) f=vec3(0.); else if(sl>=0.) f=fl; else if(sr<=0.) f=fr; else { float d=1./(sr-sl); f.x=(sr*fl.x-sl*fr.x+sl*sr*(hr-hl))*d; f.y=(sr*fl.y-sl*fr.y+sl*sr*(hr*ur-hl*ul))*d; f.z=f.x>0.?f.x*vl:f.x*vr; }
  f.y+=-.5*G*hl*hl; return vec3(f.x, n*f.y+t*f.z); }
void main(){ ivec2 p=ivec2(gl_FragCoord.xy); vec2 g=where_(gl_FragCoord.xy), w=(g+.5)*uCell; vec4 bd=texelFetch(tBed,p,0); float b=bed(p,w), rest=max(-b,0.); bool lake=bd.w>50.; vec2 ref=lake?vec2(0.):bd.yz; float e=max(abs(g.x-uC.x),abs(g.y-uC.y))/(uN*.5);
  if(max(abs(g.x-uOldC.x),abs(g.y-uOldC.y))>uN*.5-1.5){ O=vec4(rest,rest*ref,0.); return; }
  // the lake: beyond wading depth the water follows the waves rolling in; from there to the sand it is on its own, so it breaks, runs up, meets the stones and drains back
  float inc=0., drive=0.; vec2 incU=vec2(0.); if(lake){ float A, dx=texelFetch(tBed,wr(p+ivec2(1,0)),0).y-texelFetch(tBed,wr(p-ivec2(1,0)),0).y, dy=texelFetch(tBed,wr(p+ivec2(0,1)),0).y-texelFetch(tBed,wr(p-ivec2(0,1)),0).y; vec2 in_=vec2(dx,dy); float l=length(in_); in_=l>.01&&l<6.?in_/l:vec2(0.); inc=surf(w,bd.y,max(bd.z,0.),A).x*1.9; inc=max(inc,-rest*.6); incU=in_*inc*sqrt(G/max(rest+inc,.4)); drive=smoothstep(min(.50*uSea,2.6),min(.95*uSea+.05,4.1),rest); }
  vec4 s=texelFetch(tS,p,0); vec3 d=vec3(0.); float around=0., cnt=0.; vec2 gu=vec2(0.), gv=vec2(0.); vec2 u=s.x>.03?s.yz/s.x:vec2(0.);
  for(int k=0;k<4;k++){ ivec2 o=k==0?ivec2(1,0):k==1?ivec2(-1,0):k==2?ivec2(0,1):ivec2(0,-1); vec2 n=vec2(o); vec4 q=texelFetch(tS,wr(p+o),0); float bn=bed(p+o,w+n*uCell); if(e>1.-2.5/uN&&dot(n,g-uC)>0.){ q=s; bn=b; } d-=hll(s.xyz,q.xyz,b,bn,n,s.x);
    vec2 uq=q.x>.03?q.yz/q.x:u; if(k<2) gu+=n.x*uq*.5; else gv+=n.y*uq*.5; }
  float r=uDt/uCell; vec3 h=s.xyz+d*r; h.x=max(h.x,0.);
  // the long slope of the valley and the drag of the bed, together, pull the water toward the river's own speed; slow swirls keep it from ever standing still
  vec2 sw=textureLod(tNoise,(w-ref*uT*.8)/83.,1.).gb-.5, sx=textureLod(tNoise,(w-ref*uT*.9)/31.+.4,0.).bg-.5; float sp=length(ref); ref+=(sw*.9+sx*.8)*sp;
  if(h.x<.03) h.yz=vec2(0.); else { vec2 v=h.yz/h.x; float a=length(v); v/=1.+uDt*.03*a/pow(max(h.x,.12),1.333); v+=(ref-v)*(1.-exp(-uDt*mix(.12,.45,clamp(sp*.3,0.,1.)))); if(lake) v*=exp(-uDt*.10);
    for(int i=0;i<4;i++){ if(i>=uBn) break; v+=(uBv[i]-v)*inside(i,w)*min(1.,uSink[i]*2.)*(1.-exp(-uDt*9.)); }
    a=length(v); float cap=.55*uCell/uDt; if(a>cap) v*=cap/a; h.yz=v*h.x; }
  float edge=smoothstep(.86,.99,e), still=lake?0.:mix(.05,6.,edge); h.x+=(rest-h.x)*(1.-exp(-uDt*still)); if(!lake) h.yz+=(rest*bd.yz-h.yz)*(1.-exp(-uDt*6.*edge)); if(lake){ float k=1.-exp(-uDt*mix(drive*5.,7.,edge*step(.4,rest))); h.x+=(max(rest+inc,0.)-h.x)*k; h.yz+=((rest+inc)*incU-h.yz)*k; if(b>-.05) h.x=max(0.,h.x-uDt*.012); }   // thin water sinks into the sand
  h.x=min(h.x,rest+3.); 
  // white water: where the current is squeezed together, runs faster than its own waves, or shears past a stone
  vec2 bk=gl_FragCoord.xy-.5-u*uDt/uCell, f=fract(bk); ivec2 i=ivec2(floor(bk)); float fo=mix(mix(texelFetch(tS,wr(i),0).w,texelFetch(tS,wr(i+ivec2(1,0)),0).w,f.x),mix(texelFetch(tS,wr(i+ivec2(0,1)),0).w,texelFetch(tS,wr(i+1),0).w,f.x),f.y);
  float a=length(u), fr=a/sqrt(G*max(s.x,.12)), sq=-(gu.x+gv.y)/uCell, sh=abs(gu.y-gv.x)/uCell; float src=max(sq-.26,0.)*5.4*smoothstep(.8,2.7,a)+max(fr-1.05,0.)*1.1*smoothstep(2.2,5.5,a)+max(sh-1.1,0.)*.75*smoothstep(1.2,3.2,a); if(s.x<.06&&!lake) src=0.;
  if(lake){ src=src*1.6+smoothstep(.30,.04,s.x)*smoothstep(.7,2.4,a)*1.6*step(.02,s.x)+max(drive,edge)*0.; if(drive>.3) src=max(src,smoothstep(.25,.9,inc/(uSea*.72+.05))*.8*smoothstep(.3,.8,uSea)); } src*=1.-.4*min(fo,1.); fo=min(fo*exp(-uDt*(lake?.22+.35*fo:.42+.5*fo))+uDt*src,1.2); O=vec4(h,fo); }`;
// what the water's surface reads: height above still water (carried over stones so their edges do not dent it), current, foam
const SHOW = HEAD + /* glsl */`out vec4 O; void main(){ ivec2 p=ivec2(gl_FragCoord.xy); vec2 g=where_(gl_FragCoord.xy), w=(g+.5)*uCell; vec4 s=texelFetch(tS,p,0); float b=bed(p,w); float H=0., W=0.; vec3 v=vec3(0.);
  for(int j=-1;j<=1;j++) for(int i=-1;i<=1;i++){ ivec2 o=ivec2(i,j); vec4 q=texelFetch(tS,wr(p+o),0); float k=(i==0?2.:1.)*(j==0?2.:1.)*smoothstep(.02,.12,q.x); H+=k*(q.x+bed(p+o,w+vec2(o)*uCell)); v+=k*vec3(q.yz/max(q.x,.05),q.w); W+=k; }
  vec4 bd=texelFetch(tBed,p,0); if(bd.w>50.){ O=s.x>.03&&W>0.?vec4(mix(max(H/W,b+.0),s.x+b,.55),v/W):vec4(b+s.x,0.,0.,W>0.?v.z/W*.6:0.); return; } O=W>0.?vec4(H/W,v/W):vec4(0.); O.x=clamp(O.x,-2.,2.6); }`;

// how wet the sand still is: 1 under water, then it dries
const WET = HEAD + /* glsl */`uniform sampler2D tOld; uniform float uSea; out vec4 O; void main(){ ivec2 p=ivec2(gl_FragCoord.xy); vec2 g=where_(gl_FragCoord.xy); vec4 s=texelFetch(tS,p,0), bd=texelFetch(tBed,p,0); float b=bd.x; if(max(abs(g.x-uOldC.x),abs(g.y-uOldC.y))>uN*.5-1.5){ O=vec4(b<0.?1.:.8*(1.-smoothstep(uSea*.05,uSea*.30+.05,b))); return; }
  float o=texelFetch(tOld,p,0).x; O=vec4(max(smoothstep(.012,.035,s.x),o*exp(-uDt/26.)-uDt*.004)); }`;
// where the water is thrown together hardest, one answer for every 4 x 4 cells: height, current, violence. Read back a frame late, without waiting for it
const HARD = HEAD + /* glsl */`out vec4 O; void main(){ ivec2 q=ivec2(gl_FragCoord.xy)*4; O=vec4(0.); for(int j=0;j<4;j++) for(int i=0;i<4;i++){ ivec2 p=q+ivec2(i,j); vec4 s=texelFetch(tS,p,0); if(s.x<.12) continue; vec4 a=texelFetch(tS,wr(p+ivec2(1,0)),0), b=texelFetch(tS,wr(p-ivec2(1,0)),0), c=texelFetch(tS,wr(p+ivec2(0,1)),0), d=texelFetch(tS,wr(p-ivec2(0,1)),0); vec2 u=s.yz/s.x; float sq=max(0.,(b.y/max(b.x,.06)-a.y/max(a.x,.06)+d.z/max(d.x,.06)-c.z/max(c.x,.06))*.5/uCell), v=length(u), k=sq*smoothstep(1.5,6.,v+sq); if(k>O.w) O=vec4(s.x+texelFetch(tBed,p,0).x,u,k); } }`;

function createStream({ renderer, land, quality = 0, noise, pass, flat }) {
  const N = quality ? 224 : 160, cell = quality ? .85 : 1, gl = renderer.getContext(), full = !!gl.getExtension('EXT_color_buffer_float'), v = x => ({ value: x }), half = THREE.DataUtils.toHalfFloat, H = N / 2;
  const rt = () => new THREE.WebGLRenderTarget(N, N, { type: full ? THREE.FloatType : THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }), S2 = [rt(), rt()], show = new THREE.WebGLRenderTarget(N, N, { type: THREE.HalfFloatType, depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping });
  const data = new Float32Array(N * N * 4), bed = new THREE.DataTexture(data, N, N, THREE.RGBAFormat, THREE.FloatType); bed.minFilter = bed.magFilter = THREE.NearestFilter; const base = new Float32Array(N * N);
  const U = { tS: v(null), tBed: v(bed), tNoise: v(noise), uN: v(N), uCell: v(cell), uDt: v(.016), uT: v(0), uC: v(new THREE.Vector2()), uOldC: v(new THREE.Vector2(1e9, 1e9)), uB: v([0, 1, 2, 3].map(() => new THREE.Vector4())), uB2: v([0, 1, 2, 3].map(() => new THREE.Vector4())), uBv: v([0, 1, 2, 3].map(() => new THREE.Vector2())), uSink: v([0, 0, 0, 0]), uBn: v(0), tFoam: v(noise), uTime: v(0), uSea: v(1), uSurfLen: v(40), uSurfT: v(5), tOld: v(null) };
  const one = () => { const t = new THREE.WebGLRenderTarget(N, N, { type: THREE.HalfFloatType, format: THREE.RedFormat, depthBuffer: false, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping }); return t; }, damp = [one(), one()]; let dc = 0; const M4 = N / 4, hardT = full ? new THREE.WebGLRenderTarget(M4, M4, { type: THREE.FloatType, depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }) : null, hard = new Float32Array(M4 * M4 * 4); let pbo = null, fence = null, was = null;
  const step = flat(STEP, U), out = flat(SHOW, U), dampM = flat(WET, U), hardM = flat(HARD, U), S = { bend: 0 }, F = {}; let cur = 0, cx = null, cy = null, acc = 0, clock = 0, wet = 0, queue = [];
  const wrap = i => ((i % N) + N) % N;
  const put = (i, j) => { const x = (i + .5) * cell, y = (j + .5) * cell, k = wrap(j) * N + wrap(i); land.sample(x, y, 0, S); let b = 3; F.vx = F.vy = 0; if (S.d < (S.lake > .5 ? 60 : 12)) { b = S.h - S.level; if (b < 0 && me.flow) { F.cell = 0; me.flow(x, y, F, S); if (S.lake > .5) F.vx = F.vy = 0; } if (S.lake > .5) { F.vx = S.d; F.vy = S.level - S.h; } } b = Math.max(-CAP, Math.min(3, b)); base[k] = b; const o = k * 4; data[o] = b; data[o + 1] = F.vx || 0; data[o + 2] = F.vy || 0; data[o + 3] = b + (S.lake > .5 ? 100 : 0); if (b < 0) seen++; }; let seen = 0;
  // every stone becomes part of the bed: the water has to go over it or round it
  const lay = s => { const R = Math.max(s.r, s.l || s.r), i0 = Math.floor((s.x - R) / cell), i1 = Math.floor((s.x + R) / cell), j0 = Math.floor((s.y - R) / cell), j1 = Math.floor((s.y + R) / cell), c = Math.cos(s.yaw || 0), n = Math.sin(s.yaw || 0), l = s.l || s.r;
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { if (Math.abs(i - cx) >= H - 1 || Math.abs(j - cy) >= H - 1) continue; const k = wrap(j) * N + wrap(i); let sum = 0; for (let q = 0; q < 9; q++) { const x = (i + (q % 3 + .5) / 3) * cell - s.x, y = (j + ((q / 3 | 0) + .5) / 3) * cell - s.y, a = (x * n + y * c) / l, b = (x * c - y * n) / s.r, e = a * a + b * b; sum += Math.max(base[k], e < 1 ? s.base + (s.top - s.base) * Math.sqrt(1 - e * e) - s.level : -99); } data[k * 4] = Math.max(data[k * 4], Math.min(3, sum / 9)); } };
  const peek = () => { if (!hardT) return; const g = gl; if (!pbo) { pbo = g.createBuffer(); g.bindBuffer(g.PIXEL_PACK_BUFFER, pbo); g.bufferData(g.PIXEL_PACK_BUFFER, hard.byteLength, g.STREAM_READ); g.bindBuffer(g.PIXEL_PACK_BUFFER, null); }
    if (fence) { const r = g.clientWaitSync(fence, 0, 0); if (r === g.TIMEOUT_EXPIRED) return; g.deleteSync(fence); fence = null; if (r !== g.WAIT_FAILED) { g.bindBuffer(g.PIXEL_PACK_BUFFER, pbo); g.getBufferSubData(g.PIXEL_PACK_BUFFER, 0, hard); g.bindBuffer(g.PIXEL_PACK_BUFFER, null); me.hardAt = was; } }
    pass(hardM, hardT); const o = renderer.getRenderTarget(); renderer.setRenderTarget(hardT); g.bindBuffer(g.PIXEL_PACK_BUFFER, pbo); g.readPixels(0, 0, M4, M4, g.RGBA, g.FLOAT, 0); g.bindBuffer(g.PIXEL_PACK_BUFFER, null); fence = g.fenceSync(g.SYNC_GPU_COMMANDS_COMPLETE, 0); renderer.setRenderTarget(o); was = [cx, cy]; };
  const me = { N, cell, texture: show.texture, bed, get wet() { return damp[dc].texture; }, hard, M4, hardAt: null, clock: 0, surf: null, on: false, flow: null, bodies: [], U, half: H * cell, at: new THREE.Vector4(1e9, 1e9, 1, 0), stones: null,
    refresh() { cx = cy = null; }, relay() { queue.push(1); },
    update(dt, x, y, active) { if (!active) { me.on = false; me.at.w = 0; return; } const q = 4, nx = Math.round(x / cell / q) * q, ny = Math.round(y / cell / q) * q; let moved = false;
      if (cx === null || Math.abs(nx - cx) >= N || Math.abs(ny - cy) >= N) { cx = nx; cy = ny; seen = 0; for (let j = cy - H; j < cy + H; j++) for (let i = cx - H; i < cx + H; i++) put(i, j); U.uOldC.value.set(1e9, 1e9); moved = true; }
      else if (nx !== cx || ny !== cy) { const ox = cx, oy = cy; cx = nx; cy = ny; for (let j = cy - H; j < cy + H; j++) { const row = j < oy - H || j >= oy + H; if (row) for (let i = cx - H; i < cx + H; i++) put(i, j); else if (nx > ox) for (let i = ox + H; i < cx + H; i++) put(i, j); else for (let i = cx - H; i < ox - H; i++) put(i, j); } U.uOldC.value.set(ox, oy); moved = true; }
      if (moved || queue.length) { queue.length = 0; for (let k = 0; k < N * N; k++) data[k * 4] = base[k]; for (const s of me.stones?.(cx * cell, cy * cell, H * cell) || []) lay(s); bed.needsUpdate = true; }
      U.uC.value.set(cx, cy); me.at.set(cx * cell, cy * cell, H * cell, 1); me.on = true;
      const n = Math.min(4, me.bodies.length); U.uBn.value = n; for (let i = 0; i < n; i++) { const b = me.bodies[i]; U.uB.value[i].set(b.x, b.y, Math.sin(b.heading), Math.cos(b.heading)); U.uB2.value[i].set(b.length / 2, b.width / 2, 0, 0); U.uBv.value[i].set(b.vx, b.vy); U.uSink.value[i] = Math.max(0, b.sink || 0); }
      if (me.surf) { U.uSea.value = me.surf.sea; U.uSurfLen.value = me.surf.len; U.uSurfT.value = me.surf.T; } acc = Math.min(acc + dt, .085); const h = cell * .021; let k = 0; const first = U.uOldC.value.x > 1e8, ox0 = U.uOldC.value.x, oy0 = U.uOldC.value.y; if (first) acc = .02; while (acc > h * .6 && k < 5) { const d = Math.min(h, acc); U.uDt.value = d; clock += d; U.uTime.value = me.clock - acc + d; U.uT.value = clock; U.tS.value = S2[cur].texture; cur ^= 1; pass(step, S2[cur]); U.uOldC.value.set(cx, cy); acc -= d; k++; } if (!k && moved) { U.uDt.value = 1e-4; U.tS.value = S2[cur].texture; cur ^= 1; pass(step, S2[cur]); U.uOldC.value.set(cx, cy); }
      U.tS.value = S2[cur].texture; pass(out, show); U.uDt.value = Math.min(dt, .1); U.uOldC.value.set(ox0, oy0); U.tOld.value = damp[dc].texture; dc ^= 1; pass(dampM, damp[dc]); U.uOldC.value.set(cx, cy); peek(); },
    dispose() { for (const t of [...S2, ...damp, show, bed]) t.dispose(); hardT?.dispose(); if (pbo) gl.deleteBuffer(pbo); dampM.dispose(); hardM.dispose(); step.dispose(); out.dispose(); } };
  return me; }

/* ============ Water ========================================================================================================= */
// Living water for any land: lake, city river, slow green river, rapids. See README.md.
//   const water = await createWater({ THREE, renderer, env, land, quality });  scene.add(water.group);  each frame: water.update(dt, camera)
// x east, y north, z up in feet; three.js point = (x, z, -y). Draws linear light and leaves haze and tone to the sky's last pass.

const LEVELS = [   // 0 phone and built-in graphics, 1 good, 2 best.  rays across x rings outward, shore map size, ripple pool
  { rays: 150, rings: 130, map: 128, pool: 128, mirror: .34, mirrorEvery: 2, taps: 4, lamps: 10 },
  { rays: 260, rings: 230, map: 256, pool: 256, mirror: .5, mirrorEvery: 2, taps: 9, lamps: 28 },
  { rays: 380, rings: 330, map: 256, pool: 256, mirror: 1, mirrorEvery: 1, taps: 13, lamps: 40 }];

/** What water can be like. Everything can be blended while the game runs. body = colour it scatters back, clear = feet you can see into it, ripple = steepness of small waves on rivers, shelter unused on the lake */
const KINDS = {
  lake:    { body: [.014, .088, .090], deep: [.006, .040, .052], clear: 9, ripple: 0, chop: 0, foam: 1, scum: 0 },
  city:    { body: [.040, .043, .024], deep: [.020, .024, .016], clear: 1.6, ripple: .075, chop: .062, foam: .55, scum: .35 },
  green:   { body: [.040, .066, .019], deep: [.022, .042, .014], clear: 2.2, ripple: .012, chop: .016, foam: .3, scum: .0 },
  rushing: { body: [.085, .105, .062], deep: [.040, .060, .040], clear: 3.5, ripple: .055, chop: .02, foam: 1, scum: 0 },
};

// sunlight that comes through the clouds, as the ground has it: never quite dark, and clear sky where the map of the clouds ends
// What stands on the banks, seen in the water. The same for the living water and for the rivers from afar
const BANKS = /* glsl */`uniform vec4 uStreak, uLamp[LAMPS]; uniform vec2 uLampAt[LAMPS]; 
// Ripples too small to see lean toward you and away more than to the sides, so a lamp becomes a long streak; the slopes that face you count most and draw it down to you. far = how far off the banks are
vec4 banks(vec3 at,vec3 V,vec3 n,float sg,float shore){ vec2 vh=normalize(V.xz+1e-5), size=vec2(textureSize(tMirror,0)), mu, mv; float face, s1=uStreak.x+uStreak.y*sg, W=0., cap=.12+6.*max(uSky.r,max(uSky.g,uSky.b)), far=clamp(20.+shore*2.2,40.,uStreak.z); vec4 M=vec4(0.);
  #define SEEN(t) { vec3 ni=normalize(n+vec3(vh.x,0.,vh.y)*(t)*2.*s1); face=max(dot(ni,-V),0.); vec3 ri=reflect(V,ni); ri.y=abs(ri.y)+.002; vec4 m=uMirrorM*vec4(at+ri*far,1.); mu=m.xy/m.w; }
  SEEN(-.1) mv=mu; SEEN(.1) float lod=clamp(log2(max(length((mu-mv)*size)*uStreak.w/float(TAPS),1.)),0.,5.);
  for(int i=0;i<TAPS;i++){ float t=(float(i)+.5)/float(TAPS)*2.-1.; SEEN(t) float w=exp(-2.*t*t)*face; vec4 tap=textureLod(tMirror,clamp(mu,.002,.998),lod); tap.rgb*=min(1.,cap/max(max(tap.r,max(tap.g,tap.b)),1e-5)); M+=w*tap; W+=w; }
  M/=max(W,1e-4); return vec4(M.rgb/max(M.a,.01),clamp(M.a,0.,1.)); }
// The street lamps along the banks, each a small sun: every ripple that happens to face it flashes, by the same law and the same waves as the sun's own glitter. uLamp: place and candlepower
// (the light it also throws on the pavement, night.js); uLampAt.x: the steepest ray that still clears the wall and the dock below the lamp, traced against what really stands there
vec3 lamplight(vec3 P,vec3 V,vec3 n,float nv,float s2){ float a=2.*s2, g=0.; for(int i=0;i<LAMPS;i++){ vec4 l=uLamp[i]; if(l.w<=0.) break; vec3 to=l.xyz-P; float d2=dot(to,to), k=uLampAt[i].x, see=smoothstep(k*1.04,k*.96,to.y/max(length(to.xz),1.)); if(see<=0.) continue;
  vec3 H=normalize(to*inversesqrt(d2)-V); float c=max(dot(n,H),1e-3), c2=c*c, t=(1.-c2)/(c2*a); if(t>16.) continue; g+=see*l.w/d2*exp(-t)/(3.1416*a*c2*c2)*(.02+.98*pow(1.-max(dot(H,-V),0.),5.)); } return vec3(1.845,.826,.233)*g/(4.*max(nv,.06)); }`;      // tungsten at 2,856 K, brightness 1
// The wind's short waves on a river, 4 to 23 ft long: two layers of the lake's own, turned against each other so that no pattern repeats. xy: slope, z: what is too small to see from here
const CHOP = `vec3 chop(vec2 q){ vec4 a=texture(tS1,q/uLen.y); mat2 R=mat2(.79,.61,-.61,.79); vec4 b=texture(tS1,R*q/(uLen.y*.71)+.37); return vec3(a.xy*.72+(b.xy*R)*.72,(max(a.z-dot(a.xy,a.xy),0.)+max(b.z-dot(b.xy,b.xy),0.))*.52); }
// mud and clay drift in the water in clouds and streaks
float silt(vec2 q){ float s=texture(tFoam,q/790.+.11).g*.6+texture(tFoam,q/337.+.6).b*.4; return mix(1.,1.35,(texture(tFoam,q/61.).g-.5)*.5+.25)*(.55+.9*smoothstep(.2,.8,s)); }`;
const CLOUDOVER = `float cloudOver(vec3 w){ if(uShadeOn<.5) return uKeyShade; vec2 u=(uShadeM*vec4(w,1.)).xy, e=abs(u-.5); return mix(.26,1.,mix(textureLod(tShade,u,0.).r,1.,smoothstep(.44,.5,max(e.x,e.y)))); }`;
const COMMON = /* glsl */`precision highp float; precision highp int; precision highp sampler2D; precision highp sampler2DArray;
uniform sampler2DArray tMap[3]; /* Windows and Android read 16 textures at most in one shader: each window's two maps are two layers of one texture */ uniform vec4 uWin[3]; uniform float uMapN;
uniform sampler2D tD0,tD1,tD2,tS0,tS1,tS2,tPool,tFoam; uniform vec3 uLen; uniform vec4 uPoolAt; uniform float uTime, uRip, uSea, uSurfLen, uSurfT, uLakeGain; uniform vec3 uEye; uniform sampler2D tRun; uniform vec4 uRun; uniform float uRipOne;
struct Shore { float d, level, deep, lake, foam; vec2 v; float show; }; // show: 1 = all here, less where the ribbon of section "Rivers from afar" takes over
vec4 rA(int l, vec2 p){ vec2 u=p/(uWin[l].z*uMapN); return l==0?textureLod(tMap[0],vec3(u,0.),0.):l==1?textureLod(tMap[1],vec3(u,0.),0.):textureLod(tMap[2],vec3(u,0.),0.); }
vec4 rB(int l, vec2 p){ vec2 u=p/(uWin[l].z*uMapN); return l==0?textureLod(tMap[0],vec3(u,1.),0.):l==1?textureLod(tMap[1],vec3(u,1.),0.):textureLod(tMap[2],vec3(u,1.),0.); }
float inW(int l, vec2 p){ vec2 d=abs(p-uWin[l].xy); return 1.-smoothstep(.74,.92,max(d.x,d.y)/uWin[l].w); }
Shore shore(vec2 p){ vec4 a,b; float k=inW(0,p), m=inW(1,p), F=1.; if(m<=0.&&k<=0.){ vec2 o=abs(p-uWin[2].xy); if(max(o.x,o.y)>uWin[2].w-uWin[2].z*2.) return Shore(-2000.,-4.*(1.-smoothstep(3000.,6000.,distance(p,uEye.xy))),60.,1.,0.,vec2(0.),1.); }
  if(k>=1.){ a=rA(0,p); b=rB(0,p); } else {
    if(m>=1.){ a=rA(1,p); b=rB(1,p); } else { a=rA(2,p); b=rB(2,p); if(m>0.){ vec4 a1=rA(1,p), b1=rB(1,p); if(a.x>30.&&b1.w<.5){ a=a1; b=b1; F=smoothstep(0.,.5,m); } else { a=mix(a,a1,m); b=mix(b,b1,m); } } }
    if(k>0.){ vec4 a0=rA(0,p), b0=rB(0,p); if(a.x>30.&&b0.w<.5){ a=a0; b=b0; F=smoothstep(0.,.5,k); } else { a=mix(a,a0,k); b=mix(b,b0,k); F=mix(F,1.,k); } } }
  return Shore(a.x,a.y+a.z,a.w,b.w,b.z,b.xy,F); }
// the river solved round you: height, current, foam; k = how far to trust it here
vec4 run(vec2 p, float lod, out float k){ vec2 d=abs(p-uRun.xy); k=uRun.w*(1.-smoothstep(.80,.93,max(d.x,d.y)/uRun.z)); return k>0.?textureLod(tRun,p/(uRun.z*2.),lod):vec4(0.); }
${SURF}`;
const VERTWater = COMMON + /* glsl */`
uniform vec4 uFan; uniform vec2 uGrid; uniform float uRunN; out vec2 vP; out vec3 vW; out float vCrest;
void main(){ float a=uFan.x, R=uFan.y; float r=a*(exp(position.x*log(R/a+1.))-1.), th=uFan.z+position.y*uFan.w; vec2 dir=vec2(sin(th),cos(th)); vec2 p=uEye.xy+dir*r; vP=p;
  float sp=max((r+a)*log(R/a+1.)/uGrid.x, r*2.*uFan.w/uGrid.y); Shore s=shore(p); vec2 q=vec2(p.x,-p.y); vec3 o=vec3(0.); float lod0=log2(max(sp/(uLen.x/128.),1.)), lod1=log2(max(sp/(uLen.y/128.),1.)), lod2=log2(max(sp/(uLen.z/128.),1.));
  float dep=max(s.deep,0.); vec3 w=textureLod(tD0,q/uLen.x,lod0).xyz*smoothstep(0.,uSea*2.2+.2,dep)+textureLod(tD1,q/uLen.y,lod1).xyz*smoothstep(0.,uSea*.9+.15,dep); o+=w*s.lake*uLakeGain;
  if(sp<2.) o+=textureLod(tD2,q/uLen.z,lod2).xyz*mix(uRip,1.,s.lake)*smoothstep(0.,.6,dep);
  float rk; vec4 rn=run(p,log2(max(sp*uRunN,1.)),rk); if(sp<9.) o.y+=rn.x*rk;
  if(s.foam>.02&&sp<6.) o.y+=(1.-rk)*textureLod(tD2,(q-vec2(s.v.x,-s.v.y)*.10*uTime)/(uLen.z*2.6),max(lod2-1.4,0.)).y*uRip*(1.-s.lake)*s.foam*17.;
  if(s.lake>.3&&s.d>-900.&&sp<uSurfLen*.25){ float A; vec3 b=surf(p,s.d,s.deep,A); o.y+=(b.x+(s.d>-20.?swash(p).x*smoothstep(-16.,-1.,s.d):0.))*s.lake*(1.-rk); } o.y+=.05*rk*s.lake*smoothstep(1.,.0,s.deep);
  if(rk>0.&&sp<3.&&rn.w>.05) o.y+=(textureLod(tFoam,(p-rn.yz*uTime*.6)/9.,1.).g-.45)*min(rn.w,1.)*rk*(1.-s.lake)*.55;
  vec2 u=(p-uPoolAt.xy)/uPoolAt.z+.5; if(all(lessThan(abs(u-.5),vec2(.49)))) o.y+=textureLod(tPool,u,0.).x*step(sp,1.5);
  vCrest=o.y; vec4 W=vec4(p.x+o.x,s.level+o.y,-p.y+o.z,1.); vW=W.xyz; gl_Position=projectionMatrix*viewMatrix*W; }`;
const FRAGWater = COMMON + /* glsl */`
in vec2 vP; in vec3 vW; in float vCrest; out vec4 O; uniform sampler2D tDome, tMirror, tShade, tBed, tWet; uniform float uRunN; uniform int uDbg; uniform mat4 uMirrorM, uShadeM; uniform float uMirrorOn, uShadeOn, uClear, uFoamK, uScum, uRough, uDomeW, uWetEdge, uKeyShade; uniform vec3 uKeyDir, uKey, uSky, uHorizon, uBody, uDeep, uLakeBody, uLakeDeep; uniform vec2 uWind; uniform float uLakeClear, uChop;
${CHOP}
vec3 dome(vec3 d, float lod){ float el=asin(clamp(d.y,0.,1.)); return textureLod(tDome,vec2(atan(d.z,d.x)/6.2831853+.5,clamp(sqrt(el/1.5707963),.015,.98)),lod).rgb; }
${CLOUDOVER}
${BANKS}
// depth over the real bed and its stones, blended between cells
vec2 bedAt(vec2 p){ int n=int(uRun.z*2.*uRunN+.5); vec2 g=p*uRunN-.5, f=fract(g); ivec2 i=ivec2(floor(g)); vec2 a[4]; for(int k=0;k<4;k++){ ivec2 q=i+ivec2(k&1,k>>1); q=ivec2((q.x%n+n)%n,(q.y%n+n)%n); vec2 t=texelFetch(tBed,q,0).xw; if(t.y>50.) t.y-=100.; a[k]=t; } return -mix(mix(a[0],a[1],f.x),mix(a[2],a[3],f.x),f.y); }
void main(){ Shore s=shore(vP); float dist=length(vW-cameraPosition); vec3 V=(vW-cameraPosition)/dist; vec2 q=vec2(vP.x,-vP.y); float px=dist*uRough; float lake=s.lake;
  float rk; vec4 rn=run(vP,log2(max(px*uRunN,1.)),rk); float over=9., kL=rk*step(.5,s.lake), film=0.; if(rk>0.){ vec2 bd=bedAt(vP); if(kL>0.) film=bd.x+rn.x; float w=rk*(1.-smoothstep(3.6,4.3,s.deep)); over=mix(9.,bd.x+vCrest,step(.5,w)*step(bd.x+.04,bd.y)); s.deep=mix(s.deep,max(bd.y,kL>0.?-6.:-.4),w); }
  if(rk>0.){ s.v=mix(s.v,rn.yz,rk); s.foam=mix(s.foam,rn.w,rk*(1.-s.lake)); }
  float edge=1.-smoothstep(-.4,.8+px*1.5,s.d-s.lake*34.); if(s.d>10.+s.lake*34.+px||edge<=0.&&px>3.) discard; float dep=s.deep+vCrest; if(kL>.5&&s.deep<3.) dep=mix(dep,film,smoothstep(3.,1.5,s.deep)); float wet=kL>.02?texture(tWet,vP/(uRun.z*2.)).x*kL:0.; if(dep<=0.&&px<3.&&wet<.02) discard;
  float D=max(min(s.deep,max(over,.12)),0.), k0=smoothstep(0.,uSea*2.2+.2,D)*lake*uLakeGain, k1=smoothstep(0.,uSea*.9+.15,D)*lake*uLakeGain, foam=0.; vec2 sl=vec2(0.); float var=0.;
  if(lake>.01){ vec4 a=texture(tS0,q/uLen.x), b=texture(tS1,q/uLen.y); sl+=a.xy*k0+b.xy*k1; var+=max(a.z-dot(a.xy,a.xy),0.)*k0*k0+max(b.z-dot(b.xy,b.xy),0.)*k1*k1; foam+=texture(tD0,q/uLen.x).w*k0+texture(tD1,q/uLen.y).w*k1*(.25+1.1*smoothstep(-.02,.30,vCrest/uSea)); }
  // gusts: cat's paws roughen one patch while the next stays smooth
  vec2 wd=uWind; float gust=textureLod(tFoam,(q-wd*uTime*.9)/430.,2.).g*.6+textureLod(tFoam,(q-wd*uTime*1.2)/131.+.37,1.).g*.4; gust=smoothstep(.30,.70,gust);
  float amp=mix(uRip*mix(.35,1.5,gust),mix(mix(.10,1.35,gust),1.,smoothstep(.4,3.,uSea)),lake)*smoothstep(0.,.5,D);
  // the current carries the ripples along: two copies in turn, so they never stretch
  float sp2=dot(s.v,s.v), swift=smoothstep(.7,5.,sqrt(sp2))*(1.-lake); amp=max(amp,uRipOne*.10*swift*smoothstep(.0,.3,D)*mix(.75,1.2,gust)); vec2 vq=vec2(s.v.x,-s.v.y); float t=uTime/2.6, p0=fract(t), p1=fract(t+.5), wt=abs(2.*p0-1.); vec4 c;
  if(sp2>.0025){ vec4 a=texture(tS2,(q-vq*(p0-.5)*2.6)/uLen.z), b=texture(tS2,(q-vq*(p1-.5)*2.6)/uLen.z+.43); c=mix(a,b,wt); } else c=texture(tS2,q/uLen.z);
  float ck=uChop*mix(.45,1.35,gust)*(1.-lake)*smoothstep(.3,2.5,D)*smoothstep(4.,34.,-s.d); vec2 cs=vec2(0.); if(ck>.0001){ vec3 h=chop(q)*vec3(ck,ck,ck*ck); cs=h.xy; sl+=cs; var+=h.z; }
  sl+=c.xy*amp; var+=max(c.z-dot(c.xy,c.xy),0.)*amp*amp; float near=1.-smoothstep(20.,130.,dist);
  if(near>0.){ vec2 r=mat2(.8,.6,-.6,.8)*(q-vq*(p0-.5)*2.6*.0)/(uLen.z*.23); vec2 m=texture(tS2,r).xy; sl+=(mat2(.8,-.6,.6,.8)*m)*amp*.55*near; } var+=(1.-near)*amp*amp*.0016;
  // fast broken water: humps that stand still while the river runs through them
  float tb=s.foam*(1.-lake); if(rk>0.){ float c1=1./uRunN*(1.+px*uRunN), k1; vec2 g=vec2(run(vP+vec2(c1,0.),log2(max(px*uRunN,1.)),k1).x-run(vP-vec2(c1,0.),log2(max(px*uRunN,1.)),k1).x, run(vP+vec2(0.,c1),log2(max(px*uRunN,1.)),k1).x-run(vP-vec2(0.,c1),log2(max(px*uRunN,1.)),k1).x)/(2.*c1); g*=1./(1.+.35*length(g)); sl+=vec2(g.x,-g.y)*rk;
    float rough=clamp(tb*.9+swift*.7,0.,1.2)*rk; if(rough>.02&&near>0.){ vec4 a=texture(tS2,(q-vq*(p0-.5)*1.3)/(uLen.z*1.7)), b=texture(tS2,(q-vq*(p1-.5)*1.3)/(uLen.z*1.7)+.37); sl+=mix(a,b,wt).xy*uRipOne*.30*rough; var+=.004*rough*rough; } }
  if(tb*(1.-rk)>.02){ tb*=1.-rk; vec4 h=texture(tS2,(q-vq*.10*uTime)/(uLen.z*2.6)); sl+=h.xy*uRip*tb*5.5; var+=max(h.z-dot(h.xy,h.xy),0.)*uRip*uRip*tb*tb*13.; tb=s.foam*(1.-lake); }
  float A=0.; if(lake>.3&&s.d>-900.&&dist<4000.&&kL<.98){ vec3 b=surf(vP,s.d,s.deep,A); vec2 e=vec2(1.5,0.); float A2; vec2 gd=vec2(shore(vP+e.xy*2.).d-shore(vP-e.xy*2.).d,shore(vP+e.yx*2.).d-shore(vP-e.yx*2.).d); gd/=max(length(gd),.01); float h2=surf(vP+gd*1.5,s.d+1.5,s.deep,A2).x; float g=(h2-b.x)/1.5; sl+=vec2(gd.x,-gd.y)*clamp(g,-.7,.7)*lake*(1.-kL)*(1.-smoothstep(500.,2500.,dist)); float br=textureLod(tFoam,q/23.+.13,0.).b*.9+.35; foam+=(b.y*1.05*br*smoothstep(.12,1.,A)+b.z*.55*br*smoothstep(.10,1.6,A))*lake*(1.-kL); }
  if(kL>0.) foam+=rn.w*kL*.95;
  vec2 u=(vP-uPoolAt.xy)/uPoolAt.z+.5; if(all(lessThan(abs(u-.5),vec2(.48)))){ float e=1./uPoolAt.w, f=e*uPoolAt.z; vec2 g=vec2(textureLod(tPool,u+vec2(e,0.),0.).x-textureLod(tPool,u-vec2(e,0.),0.).x, textureLod(tPool,u+vec2(0.,e),0.).x-textureLod(tPool,u-vec2(0.,e),0.).x)/(2.*f); sl+=vec2(g.x,-g.y)*(1.-smoothstep(.40,.48,max(abs(u.x-.5),abs(u.y-.5)))); foam+=textureLod(tPool,u,0.).z; }
  // light
  vec3 n=normalize(vec3(-sl.x,1.,-sl.y)); float sg=sqrt(var*.5+.00002); if(dot(n,V)>-.02) n=normalize(n-V*(dot(n,V)+.02)); float nv=max(-dot(n,V),.02);
  float F=.02+.98*pow(1.-nv,5.*exp(-2.69*sg*1.4))/(1.+22.7*pow(sg*1.4,1.5));
  float shade=cloudOver(vW); vec3 key=uKey*shade;
  vec3 r=reflect(V,n); r.y=abs(r.y); r.y+=sg*.9*(1.-r.y)*smoothstep(.0,.25,sg+.05); r=normalize(r); float lod=log2(max(sg*2.2*uDomeW/6.2832,1.)); vec3 sky=dome(r,lod);
  if(uMirrorOn>.5){ vec4 M=banks(vec3(vW.x,vW.y-vCrest,vW.z),V,n,sg,-s.d); sky=mix(sky,M.rgb,M.a*(1.-lake*.6)); }
  float ndl=max(uKeyDir.y,0.), sunny=max(ndl-dot(sl,uKeyDir.xz)*(1.-lake),0.); vec3 light=key*(sunny*.3183)+uSky;      // muddy water gives back the light that enters right there, so every slope toward the sun is lighter
  // what comes back out of the water: its own colour, brighter where the sun shines through a thin crest
  vec3 cB=mix(uBody,uLakeBody,lake), cD=mix(uDeep,uLakeDeep,lake); float clr=mix(uClear*(1.+1.5*rk),uLakeClear,lake), scum=uScum*(1.-lake), foamK=mix(mix(uFoamK,1.,rk),1.,lake); vec3 body=mix(cD,cB,mix(1.,.55+.45*exp(-D/24.),lake))*light*1.5*mix(silt(q),1.,lake); float thin=clamp(vCrest/(uSea*.8+.4),0.,1.)*lake; body+=cB*key*(.9*thin*thin*pow(max(dot(V,uKeyDir),0.),3.)+.16*thin*max(dot(n,-V),0.));
  vec3 H=normalize(uKeyDir-V); float nh=max(dot(n,H),1e-3), al=2.*(sg*sg+.00006), t2=(1.-nh*nh)/(nh*nh), pd=exp(-min(t2/al,40.))/(3.1416*al*nh*nh*nh*nh); vec3 sun=key*pd*(.02+.98*pow(1.-max(dot(H,-V),0.),5.))/(4.*max(nv,.06)); sun=min(sun,vec3(60.)*max(key,vec3(.0)));
  float look=max(min(dep,max(over,.12)),0.)/max(-V.y*.8+.25,.3), T=exp(-look*2.6/clr); vec3 col=sky*F+body*(1.-F)*(1.-T)+sun*smoothstep(0.,.02,uKeyDir.y); if(uLamp[0].w>0.) col+=lamplight(vW,V,n,nv,sg*sg+.0003); vec3 Tc=exp(-look*vec3(.40,.105,.125)); col+=(1.-F)*vec3(.44,.43,.33)*light*1.05*max(Tc-vec3(T),0.)*smoothstep(.2,1.6,D)*lake; /* pale sand seen through the water: red goes first, so shoals and sand bars shine turquoise */ float al2=1.-(1.-F)*T;
  // air beaten into the water: a pale cloud under the surface, seen through it, so it slides against the foam on top as you move
  float air=0.; if(tb>.02&&rk>0.){ vec2 pv=vec2(V.x,V.z)/max(-V.y,.30); for(int i=0;i<3;i++){ float dz=.18+.34*float(i); vec2 qa=q+pv*dz*.75; float a0=texture(tFoam,(qa-vq*(p0-.5)*2.6)/(9.-2.*float(i))+.17*float(i)).g, a1=texture(tFoam,(qa-vq*(p1-.5)*2.6)/(9.-2.*float(i))+.41+.17*float(i)).g, bb=mix(texture(tFoam,(qa-vq*(p0-.5)*2.6)/2.3+.3*float(i)).r,texture(tFoam,(qa-vq*(p1-.5)*2.6)/2.3+.7+.3*float(i)).r,wt); air+=(1.-air)*smoothstep(.62-tb*.62,1.25-tb*.55,mix(a0,a1,wt)*.75+bb*.45)*exp(-dz*.9)*.62*smoothstep(dz*.4,dz*1.3+.1,max(dep,0.)); }
    air*=rk*smoothstep(.04,.45,tb); vec3 ac=vec3(.50,.60,.53)*(light*.62+key*.05); col=mix(col,sky*F+ac*(1.-F),air); al2=mix(al2,1.,air*.92); }
  // foam: lace that tears as it thins, stretched along the wind or carried by the current
  float bump=1.; float fr=0., lace=1., tbx=clamp(tb*2.,0.,1.); { vec2 fw=normalize(wd+vec2(1e-4)); mat2 fm=mat2(fw.x,-fw.y,fw.y,fw.x); vec2 fp=fm*q*vec2(.62,1.); vec4 tx; float f2=max(foam,0.)*foamK;
    if(tb>.01||scum>0.){ vec4 a=texture(tFoam,(q-vq*(p0-.5)*2.6)/21.), b=texture(tFoam,(q-vq*(p1-.5)*2.6)/21.+.31), a2=texture(tFoam,(q-vq*(p0-.5)*2.6)/6.1), b2=texture(tFoam,(q-vq*(p1-.5)*2.6)/6.1+.31); tx=mix(a,b,wt)*.6+mix(a2,b2,wt)*.4; if(rk>0.&&near>0.){ vec2 qn=q/1.7; float fine=mix(texture(tFoam,qn-vq*(p0-.5)*1.53).r,texture(tFoam,qn-vq*(p1-.5)*1.53+.6).r,wt); tx.r=mix(tx.r,tx.r*.80+fine*.24,rk*near); vec2 ld=vec2(uKeyDir.x,uKeyDir.z)*.22; float hi=mix(texture(tFoam,(q+ld-vq*(p0-.5)*2.6)/6.1).r,texture(tFoam,(q+ld-vq*(p1-.5)*2.6)/6.1+.31).r,wt), h0=mix(a2,b2,wt).r; bump=clamp(1.+(h0-hi)*1.5,.55,1.3); } f2+=tb*mix(1.15,.92,rk)*foamK; float sc=textureLod(tFoam,(q-vq*uTime)/160.,1.).b; f2+=scum*smoothstep(.66,.80,sc)*.55; }
    else tx=texture(tFoam,fp/37.)*.55+texture(tFoam,fp/9.3+.2)*.45; f2=clamp(f2,0.,mix(1.35,1.02,tbx)); lace=smoothstep(.25,.75,tx.r*.6+tx.g*.5); float ft=tx.r*.78+tx.b*.40; fr=smoothstep(.98-f2*.62-.10*tbx*rk,1.30-f2*.62+.10*tbx*rk,ft+f2*.12)*smoothstep(.02,.25,f2)*(.72+.28*tx.g); fr=mix(fr,f2*.45,smoothstep(700.,3500.,dist)); fr=mix(fr,smoothstep(.12,1.,f2)*(.5+.35*lace),.38*tbx*(1.-.75*rk)); }
  float climb=lake>.5&&s.d>-30.?swash(vP).y:0.; float wash=uWetEdge*(1.-kL)*mix(1.,.12+.88*climb,lake)*(1.-smoothstep(0.,.16+.25*min(uSea,1.6)*lake,dep))*smoothstep(.42,.62,texture(tFoam,q/7.).r)*(1.-smoothstep(60.,400.,dist)); fr=max(fr,rk*swift*(1.-smoothstep(.0,.42,abs(over-.05)))*smoothstep(.30,.62,texture(tFoam,(q-vq*(p0-.5)*1.2)/4.3).r+.12)*.75*(1.-smoothstep(60.,220.,dist))); fr=max(fr,wash*mix(.10,.9*smoothstep(.25,1.6,uSea),lake)*foamK);
  vec3 nF=normalize(vec3(-sl.x*mix(1.,.30,tbx),1.,-sl.y*mix(1.,.30,tbx))); vec3 fL=key*(max(dot(nF,uKeyDir),0.)*.7+.3*ndl)*.3183+uSky*.9; fL+=uSky*(.45+.6*(1.-shade))*tbx; fL=mix(fL,vec3(dot(fL,vec3(.2126,.7152,.0722))),.88); vec3 fc=mix(vec3(.80)*mix(1.,bump,.8)*(1.-.34*tbx*(1.-lace)),vec3(.62,.60,.50),scum)*fL; col=mix(col,fc,fr); al2=mix(al2,1.,fr*mix(1.,.93,tbx)); float e2=smoothstep(0.,mix(.05,.10,kL)+px*.02,dep+step(3.,px)*4.)*edge*mix(s.show,1.,smoothstep(.3,.7,lake)); O=vec4(col*e2,al2*e2);
  // sand the last wave left behind: dark and shining first, then matt, then dry
  if(wet>.02){ float gl=smoothstep(.70,1.,wet), n2=texture(tFoam,q/11.).g; vec3 nf=normalize(vec3(-sl.x*.12,1.,-sl.y*.12)); float ff=.02+.98*pow(1.-max(-dot(nf,V),0.),5.); vec3 rr=reflect(V,nf); vec3 fs=dome(normalize(vec3(rr.x,abs(rr.y),rr.z)),4.)*ff*gl*(.55+.45*n2); float dk=.50*smoothstep(.12,.62,wet+(n2-.5)*.34*(1.-gl)+(texture(tFoam,q/2.7).b-.5)*.22*(1.-gl)); O=vec4(O.rgb+fs*(1.-O.a),O.a+(1.-O.a)*clamp(dk+ff*gl*.5,0.,.9)); } if(uDbg==1) O=vec4(sky,1.); if(uDbg==2) O=vec4(sun,1.); if(uDbg==3) O=vec4(vec3(foam),1.); if(uDbg==4) O=vec4(vec3(F),1.); if(uDbg==5) O=vec4(vec3(sg*4.),1.); if(uDbg==6) O=vec4(n*.5+.5,1.); if(uDbg==7) O=vec4(vec3(D*.1),1.); if(uDbg==8) O=vec4(abs(s.v)*.2,tb,1.); }`;

const POOL = /* glsl */`precision highp float; precision highp sampler2D; out vec4 O; uniform sampler2D tOld; uniform vec2 uShift; uniform vec4 uDrop[8]; uniform float uN, uSize, uDamp, uC; uniform vec2 uFlow;
// the wave equation on a small window that follows you: x height, y speed, z foam. Rings, wakes and rain live here
void main(){ vec2 e=vec2(1./uN,0.), u=gl_FragCoord.xy/uN+uShift-uFlow; bool out_=any(lessThan(u,vec2(0.)))||any(greaterThan(u,vec2(1.))); vec4 c=out_?vec4(0.):textureLod(tOld,u,0.); float a=out_?0.:textureLod(tOld,u+e.xy,0.).x+textureLod(tOld,u-e.xy,0.).x+textureLod(tOld,u+e.yx,0.).x+textureLod(tOld,u-e.yx,0.).x;
  float v=(c.y+(a*.25-c.x)*uC)*uDamp, h=(c.x+v)*.9992, f=c.z*.985; vec2 p=(gl_FragCoord.xy/uN-.5)*uSize; for(int i=0;i<8;i++){ vec4 d=uDrop[i]; if(d.w==0.) continue; float r=length(p-d.xy)/d.z; float g=exp(-r*r*2.); h+=d.w*g*(1.-1.0*r*r); if(d.w>.35) f=max(f,g*.5); }
  vec2 b=abs(gl_FragCoord.xy/uN-.5); float k=1.-smoothstep(.40,.5,max(b.x,b.y)); O=vec4(clamp(h,-1.5,1.5)*mix(.9,1.,k),v*mix(.9,1.,k),f,1.); }`;
// foam picture, tiling: R bubbles and lace, G soft cloud, B streaks
const FOAMTEX = /* glsl */`precision highp float; precision highp int; out vec4 O; uniform float uN;
vec2 h2(ivec2 p,int n,int s){ p=((p%n)+n)%n; uvec2 v=uvec2(p)*uvec2(1664525u,1013904223u)+uint(s)*uvec2(374761393u,668265263u); v.x+=v.y*1664525u; v.y+=v.x*1664525u; v^=v>>16u; v.x+=v.y*1664525u; v.y+=v.x*1664525u; v^=v>>16u; return vec2(v)/4294967295.; }
float vn(vec2 u,int n,int s){ u*=float(n); ivec2 i=ivec2(floor(u)); vec2 f=fract(u); f=f*f*(3.-2.*f); return mix(mix(h2(i,n,s).x,h2(i+ivec2(1,0),n,s).x,f.x),mix(h2(i+ivec2(0,1),n,s).x,h2(i+1,n,s).x,f.x),f.y); }
float fb(vec2 u,int n,int s){ float a=.5,r=0.; for(int i=0;i<5;i++){ r+=a*vn(u,n,s+i); a*=.5; n*=2; } return r/.97; }
float cell(vec2 u,int n,int s){ u*=float(n); ivec2 i=ivec2(floor(u)); vec2 f=fract(u); float a=9.,b=9.; for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ vec2 d=vec2(x,y)+h2(i+ivec2(x,y),n,s)-f; float l=dot(d,d); if(l<a){ b=a; a=l; } else b=min(b,l); } return sqrt(b)-sqrt(a); }
void main(){ vec2 u=gl_FragCoord.xy/uN; vec2 w=u+(vec2(fb(u,5,11),fb(u,5,31))-.5)*.16; float l=1.-smoothstep(0.,.42,cell(w,7,1)), m=1.-smoothstep(0.,.5,cell(w+.3,17,2)), s=1.-smoothstep(0.,.6,cell(w+.1,43,3)), g=fb(u,4,5);
  float r=clamp((l*.42+m*.34+s*.24)*(.55+.9*fb(w,9,7)),0.,1.); O=vec4(r, smoothstep(.22,.78,g), fb(w,6,21), 1.); }`;

async function createWater({ renderer, env, land, quality = 1, flow = null, cells = null, reach = 90000 }) {
  /* three.js counts the textures of both shader halves together and warns above 16; the real limit is 16 for each half */ renderer.capabilities.maxTextures = Math.max(renderer.capabilities.maxTextures, renderer.getContext().getParameter(35661));
  const Q = { ...LEVELS[quality] }, group = new THREE.Group(), v = x => ({ value: x }), waves = createWaves({ renderer }), half = THREE.DataUtils.toHalfFloat, MN = Q.map, CELL = cells || (quality ? [2, 14, 120] : [3, 24, 200]);
  group.name = 'water';
  /* ---- where the water is: three windows round the camera, read from the land ---- */
  const win = CELL.map(cell => { const n = MN * MN * 4, data = new Uint16Array(n * 2), t = new THREE.DataArrayTexture(data, MN, MN, 2); t.format = THREE.RGBAFormat; t.type = THREE.HalfFloatType; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = t.magFilter = THREE.LinearFilter; return { cell, map: t, a: data.subarray(0, n), b: data.subarray(n), cx: null, cy: null }; });
  let flowAt = flow; const S = { bend: 0 }, Fl = { vx: 0, vy: 0, up: 0, foam: 0 };
  const put = (w, i, j) => { const x = (i + .5) * w.cell, y = (j + .5) * w.cell, k = (((j % MN) + MN) % MN * MN + ((i % MN) + MN) % MN) * 4, A = w.a, B = w.b; land.sample(x, y, w.cell > 6 ? w.cell : 0, S); Fl.vx = Fl.vy = Fl.up = Fl.foam = 0; Fl.cell = w.cell; if (flowAt && S.d < 30) flowAt(x, y, Fl, S);
    // rivers and ponds too narrow for this window's cells are left to their ribbon
    if (w.cell > 6 && me.ribbons?.(x, y) && S.lake < .5 && (w.cell > 100 || (S.riv > .3 ? S.half < w.cell * 2 : S.man <= .3))) { S.d = Math.max(S.d, 60); S.h = Math.max(S.h, S.level); }
    else if (w.cell > 100 && S.d > -60 && S.d < 110) { S.d -= 70; if (S.d < 0) S.h = Math.min(S.h, S.level - 4); }     // the far window's cells are wider than narrow water; the land hides what is too much
    if (S.calm > 0 && S.man > .5 && S.d > (w.cell > 6 ? -14 : .5)) S.h = Math.max(S.h, S.level + 1.5 * S.d); /* low ground behind a dock wall is dry, and wide cells end their water at the wall */
    const lv = S.level + Fl.up, hi = Math.floor(lv); A[k] = half(Math.max(-3000, Math.min(3000, S.d))); A[k + 1] = half(hi); A[k + 2] = half(lv - hi); A[k + 3] = half(Math.max(-60, Math.min(200, lv - S.h + S.lake * Math.max(0, -S.d - 150) * .06))); B[k] = half(Fl.vx); B[k + 1] = half(Fl.vy); B[k + 2] = half(Fl.foam); B[k + 3] = half(S.lake); };
  // Each window is refilled a few milliseconds a frame and shown only when it is whole. The widest goes first: it is due least often, and when it waited for the near ones it never got its turn in fast flight and old water lay over new land.
  const now = () => performance.now(), where = (w, cx, cy) => U.uWin.value[win.indexOf(w)].set(cx * w.cell, cy * w.cell, w.cell, MN / 2 * w.cell), hide = w => { U.uWin.value[win.indexOf(w)].set(1e9, 1e9, w.cell, MN / 2 * w.cell); w.off = true; };
  const fillWindow = function* (w, cx, cy) { const H = MN / 2, x0 = cx - H, y0 = cy - H, ox = w.cx === null ? 1e9 : w.cx - H, oy = w.cy === null ? 1e9 : w.cy - H; let n = 0; w.cx = w.cy = null;
    for (let j = y0; j < y0 + MN; j++) { const all = j < oy || j >= oy + MN; for (let i = x0; i < x0 + MN; i++) if (all || i < ox || i >= ox + MN) { put(w, i, j); if (!(++n & 31)) yield; } }
    w.cx = cx; w.cy = cy; w.map.needsUpdate = true; w.off = false; where(w, cx, cy); };
  const pull = (x, y, all, high = 0) => { const until = all ? Infinity : now() + (quality ? 4 : 3); for (let k = win.length - 1; k >= 0; k--) { const w = win[k], step = 8, cx = Math.round(x / w.cell / step) * step, cy = Math.round(y / w.cell / step) * step, u = U.uWin.value[k], far = Math.max(Math.abs(x - u.x), Math.abs(y - u.y)) > u.w * .55;
      if (k < win.length - 1 && !all) { if (high > w.cell * 160) { if (!w.off) hide(w); w.job = null; if (w.cx === null) w.cy = null; continue; } if (far && !w.off) hide(w); }
      if (!w.job && (cx !== w.cx || cy !== w.cy)) { w.job = fillWindow(w, cx, cy); w.jx = cx; w.jy = cy; }
      if (w.job) { let d = false; do d = w.job.next().done; while (!d && now() < until); if (d) w.job = null; else return; } } };
  /* ---- small passes ---- */
  const quad = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3))), qs = new THREE.Scene(), qc = new THREE.Camera(); quad.frustumCulled = false; qs.add(quad);
  const flat = (f, u) => new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: 'void main(){ gl_Position=vec4(position.xy,0.,1.); }', fragmentShader: f, uniforms: u, depthTest: false, depthWrite: false, toneMapped: false });
  const pass = (m, t) => { const o = renderer.getRenderTarget(), a = renderer.autoClear; renderer.autoClear = false; quad.material = m; renderer.setRenderTarget(t); renderer.render(qs, qc); renderer.setRenderTarget(o); renderer.autoClear = a; };
  const foamRT = new THREE.WebGLRenderTarget(512, 512, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, anisotropy: 4 }); pass(flat(FOAMTEX, { uN: v(512) }), foamRT);
  const PN = Q.pool, PS = quality ? 80 : 60, pool = [0, 1].map(() => new THREE.WebGLRenderTarget(PN, PN, { type: THREE.HalfFloatType, depthBuffer: false })), pm = flat(POOL, { tOld: v(null), uShift: v(new THREE.Vector2()), uDrop: v(Array.from({ length: 8 }, () => new THREE.Vector4())), uN: v(PN), uSize: v(PS), uDamp: v(.996), uC: v(.09), uFlow: v(new THREE.Vector2()) }); let pf = 0, acc = 0, still = 0; const drops = [], at = { x: 1e9, y: 1e9 };
  /* ---- the surface: one unbroken fan of triangles that follows the eye, so there are no tiles and no cracks between them ---- */
  const g = new THREE.BufferGeometry(), I = Q.rings, J = Q.rays, P = new Float32Array((I + 1) * (J + 1) * 3), X = new Uint32Array(I * J * 6); for (let i = 0, k = 0; i <= I; i++) for (let j = 0; j <= J; j++) { P[k++] = i / I; P[k++] = j / J * 2 - 1; P[k++] = 0; }
  for (let i = 0, k = 0; i < I; i++) for (let j = 0; j < J; j++) { const a = i * (J + 1) + j, b = a + J + 1; X[k++] = a; X[k++] = a + 1; X[k++] = b; X[k++] = b; X[k++] = a + 1; X[k++] = b + 1; } g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setIndex(new THREE.BufferAttribute(X, 1));
  const none = new THREE.DataTexture(new Uint8Array(4), 1, 1); none.needsUpdate = true;
  const U = { tMap: v(win.map(w => w.map)), uWin: v(win.map(() => new THREE.Vector4())), uMapN: v(MN), tD0: waves.height[0], tD1: waves.height[1], tD2: waves.height[2], tS0: waves.slope[0], tS1: waves.slope[1], tS2: waves.slope[2], tPool: v(pool[0].texture), tFoam: v(foamRT.texture), uLen: v(new THREE.Vector3(...LEN)), uPoolAt: v(new THREE.Vector4(1e9, 1e9, PS, PN)),
    tRun: v(null), tBed: v(null), tWet: v(null), uRun: v(new THREE.Vector4(1e9, 1e9, 1, 0)), uRunN: v(1), uRipOne: v(1), uChop: v(0), uChopOne: v(0), uDbg: v(+(new URLSearchParams(location.search).get('dbg') || 0)), uTime: v(0), uRip: v(1), uSea: v(1), uSurfLen: v(40), uSurfT: v(5), uLakeGain: v(1), uEye: v(new THREE.Vector3()), uFan: v(new THREE.Vector4(10, reach, 0, 1)), uGrid: v(new THREE.Vector2(I, J)), tDome: v(env.skyPano || none), tMirror: v(none), uMirrorM: v(new THREE.Matrix4()), uMirrorOn: v(0), uStreak: v(new THREE.Vector4(0, 1, 500, 2)), uLamp: v(Array.from({ length: Q.lamps }, () => new THREE.Vector4())), uLampAt: v(Array.from({ length: Q.lamps }, () => new THREE.Vector2(0, 1))), tShade: v(none), uShadeM: v(new THREE.Matrix4()), uShadeOn: v(0), uKeyShade: v(1),
    uClear: v(4), uLakeBody: v(new THREE.Vector3(...KINDS.lake.body)), uLakeDeep: v(new THREE.Vector3(...KINDS.lake.deep)), uLakeClear: v(KINDS.lake.clear), uFoamK: v(1), uScum: v(0), uRough: v(.001), uDomeW: v(256), uWetEdge: v(1), uKeyDir: v(new THREE.Vector3(0, 1, 0)), uKey: v(new THREE.Vector3()), uSky: v(new THREE.Vector3()), uHorizon: v(new THREE.Vector3()), uBody: v(new THREE.Vector3()), uDeep: v(new THREE.Vector3()), uWind: v(new THREE.Vector2(1, 0)) };
  const mat = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: U, vertexShader: VERTWater, fragmentShader: FRAGWater, defines: { TAPS: Q.taps, LAMPS: Q.lamps }, side: THREE.DoubleSide, transparent: true, depthWrite: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor, toneMapped: false });
  const mesh = new THREE.Mesh(g, mat); mesh.frustumCulled = false; mesh.renderOrder = 3; group.add(mesh);
  /* ---- the river near you, solved ---- */
  const stream = createStream({ renderer, land, quality, noise: foamRT.texture, pass, flat }); stream.flow = flowAt; U.tRun.value = stream.texture; U.tBed.value = stream.bed; U.uRun.value = stream.at; U.uRunN.value = 1 / stream.cell; const run = { d: 0, level: 0 };
  /* ---- the mirror for banks, trees and walls: a small second picture from under the water. The sky does not need it ---- */
  const mc = new THREE.PerspectiveCamera(); let mrt = null, mk = 0; const plane = new THREE.Plane(), v4 = new THREE.Vector4(), q4 = new THREE.Vector4(), bias = new THREE.Matrix4().set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1);
  const me = {
    /** (x, y) -> true where section "Rivers from afar" draws the rivers */ ribbons: null, cells: CELL, group, mesh, waves, stream, noise: foamRT.texture, poolRT: pool, uniforms: U, quality, triangles: I * J * 2, kind: null, params: { fetch: 3e5, windScale: 1, mirror: true },
    /** kind = name from KINDS or your own numbers; fetch = feet of open water upwind; swell = leftover long waves { hs, length, dir:[x,z] } */
    set({ kind = 'lake', fetch, swell = null, spread = 1, windScale = 1, mirror = kind !== 'lake', flow: fl = flowAt, chop = 1.35 } = {}) { const K = typeof kind === 'string' ? KINDS[kind] : kind; me.kind = K; Object.assign(me.params, { fetch: fetch ?? 3e5, swell, spread, windScale, mirror }); waves.chop = chop; U.uBody.value.set(...K.body); U.uDeep.value.set(...K.deep); U.uClear.value = K.clear; U.uFoamK.value = K.foam; U.uScum.value = K.scum; if (fl !== flowAt) { flowAt = stream.flow = fl; me.refresh(); } },
    refresh() { for (const w of win) { w.cx = w.cy = w.job = null; } stream.refresh(); },
    /** ring on the water at map x, y: radius ft, push ft */ drop(x, y, r = .5, a = .25) { drops.push([x, y, r, a]); still = 0; },
    /** keep the ripple window here instead of in front of the camera */ focus: null,
    /** surface at a map point: { level, h, d, sx, sy, vx, vy, foam }. For boats, floats, wheels in a ford */
    at(x, y, o = {}) { land.sample(x, y, 0, S); Fl.vx = Fl.vy = Fl.up = Fl.foam = 0; Fl.cell = 0; if (flowAt) flowAt(x, y, Fl, S); const D = Math.max(S.level - S.h, 0), k = S.lake * Math.min(1, D / (U.uSea.value * 1.6 + .2)); waves.at(x, -y, o); o.h *= k; o.sx *= k; o.sy = -o.sz * k; o.d = S.d; o.level = S.level + Fl.up + o.h; o.vx = Fl.vx; o.vy = Fl.vy; o.foam = Fl.foam; o.depth = D; return o; },
    update(dt, camera) { const slow = env.sea || env.wind, wx = slow.x, wz = slow.y, W0 = Math.hypot(wx, wz) || 1, wind = Math.max(.6, W0) * me.params.windScale, p = me.params; if (Math.abs(wind - (me.w ?? -9)) > .15 * (me.w || 1) || p.key !== p.swell) { me.w = wind; p.key = p.swell; waves.set({ wind, dirX: wx / W0, dirZ: wz / W0, fetch: p.fetch, swell: p.swell, spread: p.spread }); me.rip = waves.ripple(); me.chop = waves.chop_(); } waves.update(dt);
      const x = camera.position.x, y = -camera.position.z; me.level = land.sample(x, y, 16, S).level; const h = Math.max(1, camera.position.y - me.level); pull(x, y, !me.ready, h); me.ready = true;
      const e = camera.matrixWorld.elements, yaw = Math.atan2(-e[8], e[10]), down = Math.asin(Math.max(-1, Math.min(1, e[9]))), hf = Math.atan(Math.tan(camera.fov * Math.PI / 360) * camera.aspect), vf = camera.fov * Math.PI / 360, steep = Math.max(0, down + vf); const span = steep > 1.35 ? Math.PI : Math.min(Math.PI, Math.atan(Math.tan(hf) / Math.max(.12, Math.cos(steep))) * 1.12 + .12);
      U.uEye.value.set(x, y, camera.position.y); U.uFan.value.set(Math.max(quality ? 9 : 12, h * 1.4), reach, yaw, span); U.uTime.value = waves.clock; U.uRough.value = 2 * Math.tan(vf) / (renderer.getRenderTarget()?.height || me.pixels || 720); U.uRip.value = (me.kind?.ripple || 0) / me.rip; U.uRipOne.value = 1 / me.rip; U.uChopOne.value = 1 / me.chop; U.uChop.value = (me.kind?.chop || 0) / me.chop;
      { const b = stream.bodies[0], r = stream.half * .5, fx = b ? b.x + b.vx * .5 : x + Math.sin(yaw) * r * .9, fy = b ? b.y + b.vy * .5 : y + Math.cos(yaw) * r * .9; land.sample(fx, fy, 0, run); stream.clock = waves.clock; stream.surf = { sea: U.uSea.value, len: U.uSurfLen.value, T: U.uSurfT.value }; stream.update(dt, fx, fy, h < 140 && (b ? run.d < 60 : run.d < 70 && (run.lake < .5 || run.d > -115))); U.tWet.value = stream.wet; }
      const hs = Math.max(waves.sea.hs, p.swell?.hs || 0); U.uSea.value = Math.max(.12, hs); U.uSurfLen.value = 13 + 8.5 * hs; U.uSurfT.value = U.uSurfLen.value / Math.sqrt(32.2 * (.5 + .9 * hs)); U.uKeyDir.value.copy(env.keyDir); U.uKey.value.set(env.keyColor.r, env.keyColor.g, env.keyColor.b); U.uSky.value.set(env.skyColor.r, env.skyColor.g, env.skyColor.b); U.uWind.value.set(env.wind.x, env.wind.y); U.uKeyShade.value = env.keyShade; if (env.skyPano) { U.tDome.value = env.skyPano; U.uDomeW.value = env.skyPano.image?.width || 256; }
      if (env.cloudShadow?.texture) { U.tShade.value = env.cloudShadow.texture; U.uShadeM.value.copy(env.cloudShadow.matrix); U.uShadeOn.value = 1; }
      ripples(dt, x, y, yaw, h); },
    /** call before drawing the scene when banks or buildings should show in the water. skip = things to leave out */
    reflect(scene, camera, width, height, skip = []) { if (!me.params.mirror) { U.uMirrorOn.value = 0; return; } if (mk++ % Q.mirrorEvery && U.uMirrorOn.value) return; const w = Math.max(64, Math.round(width * Q.mirror)), hh = Math.max(64, Math.round(height * Q.mirror)); if (!mrt || mrt.width !== w || mrt.height !== hh) { mrt?.dispose(); mrt = new THREE.WebGLRenderTarget(w, hh, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }); U.tMirror.value = mrt.texture; }
      const L = me.level + .02; mc.fov = camera.fov; mc.aspect = camera.aspect; mc.near = camera.near; mc.far = camera.far; mc.updateProjectionMatrix(); const pos = camera.position, f = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion), u = new THREE.Vector3(0, 1, 0).applyQuaternion(camera.quaternion); mc.position.set(pos.x, 2 * L - pos.y, pos.z); mc.up.set(u.x, -u.y, u.z); mc.lookAt(pos.x + f.x, mc.position.y - f.y, pos.z + f.z); mc.updateMatrixWorld(); mc.matrixWorldInverse.copy(mc.matrixWorld).invert(); U.uMirrorM.value.copy(bias).multiply(mc.projectionMatrix).multiply(mc.matrixWorldInverse);
      plane.set(new THREE.Vector3(0, 1, 0), -L + .25).applyMatrix4(mc.matrixWorldInverse); v4.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant); const pr = mc.projectionMatrix.elements; q4.set((Math.sign(v4.x) + pr[8]) / pr[0], (Math.sign(v4.y) + pr[9]) / pr[5], -1, (1 + pr[10]) / pr[14]); v4.multiplyScalar(2 / v4.dot(q4)); pr[2] = v4.x; pr[6] = v4.y; pr[10] = v4.z + 1; pr[14] = v4.w; mc.projectionMatrixInverse.copy(mc.projectionMatrix).invert();
      const was = skip.map(o => o.visible), o = renderer.getRenderTarget(), cc = new THREE.Color(), ca = renderer.getClearAlpha(), sh = renderer.shadowMap.autoUpdate; renderer.getClearColor(cc); group.visible = false; skip.forEach(s => { s.visible = false; }); renderer.shadowMap.autoUpdate = false; renderer.setRenderTarget(mrt); renderer.setClearColor(0, 0); renderer.clear(); renderer.patient ? renderer.patient(() => renderer.render(scene, mc)) : renderer.render(scene, mc); renderer.setRenderTarget(o); renderer.setClearColor(cc, ca); renderer.shadowMap.autoUpdate = sh; group.visible = true; skip.forEach((s, i) => { s.visible = was[i]; }); U.uMirrorOn.value = 1; },
    dispose() { waves.dispose(); stream.dispose(); for (const w of win) w.map.dispose(); for (const t of [...pool, foamRT, mrt]) t?.dispose(); g.dispose(); mat.dispose(); },
  };
  function ripples(dt, x, y, yaw, h) { const F = me.focus || { x: x + Math.sin(yaw) * PS * .42, y: y + Math.cos(yaw) * PS * .42 }, c = PS / PN, nx = Math.round(F.x / c / 4) * c * 4, ny = Math.round(F.y / c / 4) * c * 4; if (!drops.length && ++still > 900 && !(nx - at.x || ny - at.y)) return; if (h > 160 && !me.focus) return; acc = Math.min(acc + dt, .1); const u = pm.uniforms, sx = at.x > 1e8 ? 9 : (nx - at.x) / PS, sy = at.x > 1e8 ? 9 : (ny - at.y) / PS; let moved = false; if (!sx && !sy && acc < 1 / 60) return; at.x = nx; at.y = ny; U.uPoolAt.value.set(nx, ny, PS, PN);
    land.sample(nx, ny, 0, S); Fl.vx = Fl.vy = 0; if (flowAt) flowAt(nx, ny, Fl, S);
    while (acc >= 1 / 60 || !moved) { const d = u.uDrop.value; for (let i = 0; i < 8; i++) { const q = drops.length ? drops.shift() : null; if (q) d[i].set(q[0] - nx, q[1] - ny, q[2], q[3]); else d[i].w = 0; } u.uShift.value.set(moved ? 0 : sx, moved ? 0 : sy); u.uFlow.value.set(Fl.vx / 60 / PS, Fl.vy / 60 / PS); u.tOld.value = pool[pf].texture; pf ^= 1; pass(pm, pool[pf]); U.tPool.value = pool[pf].texture; moved = true; acc -= 1 / 60; if (acc < 0) { acc = 0; break; } } }
  me.set({ kind: 'lake' }); return me;
}

/* ============ Stone shapes ================================================================================================== */
// Stones, clods and acorns: one shape function, used by the scattered stones and by anything that wants a stone of its own (stepping-stone paths, walls, hearths).
const ico = new Map(); // detail -> {v: Float32Array dirs, ix: indices with the buried underside removed, full: all indices}
function sphere(detail) { if (ico.has(detail)) return ico.get(detail); // indexed icosphere: 12, 42, 162, 642 vertices for detail 0..3
  const g = (1 + Math.sqrt(5)) / 2, v = [[-1, g, 0], [1, g, 0], [-1, -g, 0], [1, -g, 0], [0, -1, g], [0, 1, g], [0, -1, -g], [0, 1, -g], [g, 0, -1], [g, 0, 1], [-g, 0, -1], [-g, 0, 1]].map(p => { const l = Math.hypot(...p); return p.map(a => a / l); });
  let f = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
  for (let d = 0; d < detail; d++) { const m = new Map(), mid = (a, b) => { const k = a < b ? a * 1e5 + b : b * 1e5 + a; if (!m.has(k)) { const p = v[a].map((q, i) => q + v[b][i]), l = Math.hypot(...p); m.set(k, v.push(p.map(q => q / l)) - 1); } return m.get(k); };
    f = f.flatMap(([a, b, c]) => { const x = mid(a, b), y = mid(b, c), z = mid(c, a); return [[a, x, z], [b, y, x], [c, z, y], [x, y, z]]; }); }
  const cut = f.filter(t => Math.max(...t.map(i => v[i][1])) > -.42), r = { v, ix: cut.flat(), full: f.flat() }; ico.set(detail, r); return r; }
const rng = s => () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const H3 = (x, y, z, s) => { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 1274126177) ^ s; h = Math.imul(h ^ h >>> 13, 1103515245); return ((h ^ h >>> 16) >>> 0) / 4294967296; };
const n3 = (x, y, z, s) => { const a = Math.floor(x), b = Math.floor(y), c = Math.floor(z), q = t => t * t * (3 - 2 * t), u = q(x - a), v = q(y - b), w = q(z - c), L = (p, r, t) => p + (r - p) * t; const e = k => L(L(H3(a, b, c + k, s), H3(a + 1, b, c + k, s), u), L(H3(a, b + 1, c + k, s), H3(a + 1, b + 1, c + k, s), u), v); return L(e(0), e(1), w) * 2 - 1; };
/** Settings for every stone on the map. Sizes are radii in feet. */
const STONES = {
  kinds: { cobble: [0, 9], slab: [10, 12], clod: [13, 14], acorn: [15, 15] }, shapes: 16, // rows of the baked shape table
  rocks: ['granite', 'dolomite', 'basalt', 'gneiss'], mix: [.40, .27, .14, .19],          // glacial drift around Chicago: mostly igneous erratics plus local dolomite
  pebble: { cell: .5, r: [.016, .075], range: 26 }, cobble: { cell: 1.5, r: [.09, .34], range: 95 }, fieldstone: { cell: 4, r: [.28, .85], boulder: [1.0, 2.3], boulderShare: .045, range: 230 },
  stepping: { r: [.55, .95], flat: .32, sink: .55, kind: 'slab' },                       // suggestion for placed stepping stones: flat tops standing about 1-2 inches proud
};
/** (dir) -> point on a unit-ish stone, y up. kind: 'cobble' | 'slab' | 'clod' | 'acorn' */
function stoneShape(seed, kind = 'cobble', flat = 0) {
  if (kind === 'acorn') return (x, y, z) => { const cap = x < -.18 ? 1.13 : 1, r = .62 * cap * (1 + (x < -.18 ? .05 * n3(x * 9, y * 9, z * 9, 3) : 0)); return [x * .95 + (x > .9 ? .16 : 0), y * r, z * r]; };
  const R = rng(seed * 7919 + 13), slab = kind === 'slab', clod = kind === 'clod', h = flat || (slab ? .34 + R() * .12 : clod ? .7 + R() * .2 : .58 + R() * .24), wz = .66 + R() * .3, pl = [];
  for (let i = 0, n = slab ? 7 : clod ? 9 : 4 + (R() * 5 | 0); i < n; i++) { const a = R() * 6.283, u = slab ? (R() - .5) * .5 : R() * 1.3 - .45, c = Math.sqrt(Math.max(0, 1 - u * u)); pl.push([Math.cos(a) * c, u, Math.sin(a) * c, .58 + R() * .28]); }
  if (slab) pl.push([R() * .12, 1, R() * .12, .62]); const s = seed * 101 | 0, amp = clod ? .34 : slab ? .09 : .15, hard = slab ? .96 : clod ? .75 : .9, f2 = clod ? 5 : 3.4;
  return (x, y, z) => { for (const p of pl) { const t = x * p[0] + y * p[1] + z * p[2] - p[3]; if (t > 0) { const k = t * hard * Math.min(1, t * 9 + .25); x -= p[0] * k; y -= p[1] * k; z -= p[2] * k; } }
    const m = 1 + amp * n3(x * 1.5 + 9, y * 1.5, z * 1.5, s) + amp * .42 * n3(x * f2, y * f2 + 5, z * f2, s) + amp * .2 * n3(x * 8, y * 8, z * 8 + 3, s); return [x * m, y * m * h, z * m * wz]; }; }
function sample(fn, d, P, N, o) { const l = Math.hypot(...d), e = .035; let [x, y, z] = d.map(a => a / l); const ax = Math.abs(y) < .9 ? [0, 1, 0] : [1, 0, 0]; // tangent frame, then the normal from two small steps on the surface
  let tx = ax[1] * z - ax[2] * y, ty = ax[2] * x - ax[0] * z, tz = ax[0] * y - ax[1] * x; const tl = Math.hypot(tx, ty, tz); tx /= tl; ty /= tl; tz /= tl; const bx = y * tz - z * ty, by = z * tx - x * tz, bz = x * ty - y * tx;
  const at = (u, v) => { const X = x + tx * u + bx * v, Y = y + ty * u + by * v, Z = z + tz * u + bz * v, m = Math.hypot(X, Y, Z); return fn(X / m, Y / m, Z / m); };
  const p = at(0, 0), a = at(e, 0), a2 = at(-e, 0), b = at(0, e), b2 = at(0, -e), u = a.map((q, i) => q - a2[i]), v = b.map((q, i) => q - b2[i]); let n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; const nl = Math.hypot(...n) * (n[0] * x + n[1] * y + n[2] * z < 0 ? -1 : 1);
  P[o] = p[0]; P[o + 1] = p[1]; P[o + 2] = p[2]; N[o] = n[0] / nl; N[o + 1] = n[1] / nl; N[o + 2] = n[2] / nl; }
/** A stone of radius `size` feet from a seed. Origin at its middle, y up, `flat` 0 = natural height ratio. detail 1..3 = 80, 320, 1280 triangles (fewer without the underside). */
function buildStone(seed, { size = 1, kind = 'cobble', flat = 0, detail = 2, underside = false } = {}) { const s = sphere(detail), fn = stoneShape(seed, kind, flat), P = new Float32Array(s.v.length * 3), N = new Float32Array(P.length);
  s.v.forEach((d, i) => sample(fn, d, P, N, i * 3)); for (let i = 0; i < P.length; i++) P[i] *= size; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setIndex(underside ? s.full : s.ix); g.computeBoundingSphere(); return g; }
/** All 16 shapes at one detail as a float texture (rows 0-15 position, 16-31 normal) plus the shared index list, so one draw shows every shape. */
function shapeTable(detail) { const s = sphere(detail), W = s.v.length, D = new Float32Array(W * STONES.shapes * 2 * 4), p = [0, 0, 0], n = [0, 0, 0];
  for (let k = 0; k < STONES.shapes; k++) { const kind = k < 10 ? 'cobble' : k < 13 ? 'slab' : k < 15 ? 'clod' : 'acorn', fn = stoneShape(k + 1, kind); s.v.forEach((d, i) => { sample(fn, d, p, n, 0); D.set(p, (k * W + i) * 4); D.set(n, ((k + 16) * W + i) * 4); }); }
  const t = new THREE.DataTexture(D, W, STONES.shapes * 2, THREE.RGBAFormat, THREE.FloatType); t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true; return { tex: t, ix: s.ix, count: W, dirs: s.v }; }

/* ============ River stones ================================================================================================== */
// The stones a river leaves behind, laid by rule: where, how big and how high follow the slope, the speed and the depth of the stretch.
// Fast streams are full of them, creeks have some on their riffles, slow rivers a few, marshes and the city river none. The same place always has the same stones.
//   const R = createRiverStones({ land, rivers, quality, keepOut(x, y) });  R.update(camera);  R.near(x, y, r) -> stones;  R.top(x, y) -> feet or -Infinity
const B = 32, hash = (i, j, k) => { let h = Math.imul(i | 0, 374761393) ^ Math.imul(j | 0, 668265263) ^ Math.imul(k, 1274126177); h = Math.imul(h ^ h >>> 13, 1103515245); return ((h ^ h >>> 16) >>> 0) / 4294967296; };
const ss = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const bump = (x, y, k) => { const i = Math.floor(x), j = Math.floor(y); let u = x - i, v = y - j; u *= u * (3 - 2 * u); v *= v * (3 - 2 * v); return (hash(i, j, k) * (1 - u) + hash(i + 1, j, k) * u) * (1 - v) + (hash(i, j + 1, k) * (1 - u) + hash(i + 1, j + 1, k) * u) * v; };
const LOTS = { 'fast stream': 1, creek: .55, 'slow river': .16 };
/** 0 deep pool .. 1 riffle, the shallow stony places every five to seven widths */
const riffle = (run, k, width) => { const u = run / Math.max(60, width * 6) + hash(k, 5, 1) * 9, i = Math.floor(u), f = u - i, w = .34 + .2 * hash(i, k, 2); return ss(0, .16, f) * (1 - ss(w, w + .16, f)); };
// clay, muck and lake plain carry no stones; the North Branch only a few field stones up in the moraine (from the land thread's soil notes)
const BARE = /^(Mud Lake|Portage|Chicago River|South Branch|South Fork|West Fork South|Sag slough|Calumet|Little Calumet|Grand Calumet|Deep River|Stony Creek|.*(Canal|Channel))/, FEW = /^(North Branch|West Fork North|Skokie)/;
/** how stony a stretch is, 0..1 */
const stony = s => (BARE.test(s.name) ? 0 : LOTS[s.kind] || 0) * (.35 + .65 * ss(.0002, .004, s.slope)) * (FEW.test(s.name) ? .3 : 1);
const canoe = s => /^Des Plaines/.test(s.name) && s.kind !== 'fast stream';      // the canoe route: stones only along its edges
/** gravel piled up under a riffle; for land.bar(x, y, z, level), so ground, stones, water and wheels all agree on it */
const riverBar = (rivers, before, keepOut) => (x, y, z, level) => { if (before) z = before(x, y, z, level); const p = rivers.place(x, y); if (!p) return z; const s = p.stretch, q = stony(s); if (q < .1 || canoe(s) || keepOut?.(x, y)) return z; const w = riffle(p.run, p.index, s.width) * ss(.1, .4, q); if (w <= 0) return z;
  const top = level - (.50 + .45 * bump(x / 7, y / 7, 3) + .75 * bump(x / 19, y / 19, 4)); return top > z ? z + (top - z) * w : z; };

function createRiverStones({ land, rivers, quality = 0, keepOut = null, noise = null, shade = null }) {
  const cells = new Map(), group = new THREE.Group(), o = { bend: 0 }, far = quality ? 260 : 170, fine = quality ? 130 : 60, close = quality ? 60 : 38; group.name = 'river stones';
  const lay = (i, j) => { const key = (i + 4096) * 8192 + j + 4096; let L = cells.get(key); if (L) return L; cells.set(key, L = []); if (cells.size > 9000) cells.delete(cells.keys().next().value); const X = i * B, Y = j * B; if (!rivers.place(X + B / 2, Y + B / 2, 34)) return shore(i, j, L);
    for (const [step, big] of [[6.4, true], [2.9, false]]) { const n = Math.ceil(B / step), c = B / n; for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) { const I = i * n + a, J = j * n + b, h = k => hash(I, J, k + (big ? 100 : 200)), x = X + (a + h(1)) * c, y = Y + (b + h(2)) * c, p = rivers.place(x, y, 14); if (!p) continue;
      const s = p.stretch, q = stony(s); if (q < .03 || canoe(s) && p.d < -9) continue; const rif = riffle(p.run, p.index, s.width), herd = ss(.3, .68, bump(x / 15, y / 15, 6)), want = q * (big ? .12 + .55 * rif + .35 * herd : .20 + .65 * rif + .40 * herd); if (h(3) > want) continue;
      land.sample(x, y, 0, o); if (o.lake > .5 || o.d > 3 + 5 * h(4) * q || keepOut?.(x, y)) continue; const bank = ss(-1, 3, o.d), size = h(5), r = big ? (.95 + 2.3 * size ** 2.2 * (.45 + .55 * q)) * (1 - .3 * bank) : .22 + .5 * size * size, slab = p.slab && h(6) < .6, tallest = r * (slab ? .8 : 1.5), depth = o.level - o.h, pick = h(7);
      // a third drowned, a third just under or just breaking the surface, a third dry on top; none stands taller than its own size allows
      const goal = depth > .2 ? o.level + (pick < .30 ? -.35 - .9 * h(8) : pick < .55 ? -.25 + .40 * h(8) : .20 + 1.05 * h(8) * Math.min(1.3, r)) : o.h + r * (.35 + .4 * h(8)), top = Math.max(o.h + r * .28, Math.min(goal, o.h + tallest)), base = o.h - Math.min(.35 * r, .5);
      L.push({ x, y, base, top, r, l: r * (1.08 + .45 * h(9)), tall: top - base, yaw: Math.atan2(p.dx, p.dy) + (h(10) - .5) * 1.5, tilt: (h(11) - .5) * .3, level: o.level, tone: h(12), big, shape: slab ? 6 + (h(13) * 2 | 0) : h(13) * 6 | 0, wetland: 0 }); } }
    return L; };
  // boulders the lake has washed out of the bank: only where the bank is clay. Sand beaches have none
  const shore = (i, j, L) => { const X = i * B, Y = j * B; land.sample(X + B / 2, Y + B / 2, 0, o); if (o.lake < .5 || Math.abs(o.d) > 45) return L; const clay = 1 - ss(.25, .6, o.sand), herd = ss(.45, .80, bump(X / 120 + 7, Y / 120, 8)), want = .20 * clay * (.05 + herd); if (want < .015) return L;
    for (let a = 0; a < 5; a++) for (let b = 0; b < 5; b++) for (const big of [true, false]) { const I = i * 5 + a, J = j * 5 + b, h = k => hash(I, J, k + (big ? 300 : 400)), x = X + (a + h(1)) * B / 5, y = Y + (b + h(2)) * B / 5; if (h(3) > want * (big ? .8 : 1.6)) continue; land.sample(x, y, 0, o); if (o.lake < .5 || o.d < -16 || o.d > 8 || keepOut?.(x, y)) continue;
      const r = big ? 1 + 2.1 * h(5) ** 2 : .3 + .55 * h(5), top = o.h + r * (.55 + .55 * h(8)), base = o.h - .4 * r; L.push({ x, y, base, top, r, l: r * (1.05 + .4 * h(9)), tall: top - base, yaw: h(10) * 6.28, tilt: (h(11) - .5) * .3, level: o.level + .12, tone: h(12), big, shape: h(13) * 6 | 0 }); }
    return L; };
  const near = (x, y, r) => { const out = []; for (let i = Math.floor((x - r) / B); i <= Math.floor((x + r) / B); i++) for (let j = Math.floor((y - r) / B); j <= Math.floor((y + r) / B); j++) for (const s of lay(i, j)) out.push(s); return out; };
  /* ---- drawing: eight shapes, one draw call each at two levels of detail ---- */
  const mat = new THREE.MeshStandardMaterial({ roughness: .9, metalness: 0 }); mat.customProgramCacheKey = () => 'river-stone-1'; mat.onBeforeCompile = s => { s.uniforms.nz = { value: noise }; if (shade) Object.assign(s.uniforms, shade);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 mark; varying vec2 vMark; varying vec3 vO, vN2, vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vMark=mark; vN2=normal; vO=position*vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz)); vW=(modelMatrix*instanceMatrix*vec4(position,1.)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D nz; ' + (shade ? 'uniform sampler2D tShade; uniform mat4 uShadeM; uniform float uShadeOn; ' : '') + 'varying vec2 vMark; varying vec3 vO, vN2, vW; float gR; vec3 gB; vec4 tri(vec3 p, vec3 w){ return texture2D(nz,p.zy)*w.x+texture2D(nz,p.xz)*w.y+texture2D(nz,p.xy)*w.z; }')
      .replace('#include <map_fragment>', `{ vec3 n=normalize(vN2), w=pow(abs(n),vec3(4.)); w/=w.x+w.y+w.z; vec3 p=vO+vMark.x*17.; vec4 a=tri(p*.13,w), b=tri(p*.41,w), c=tri(p*1.3,w); float k=vMark.x;
        vec3 q=k<.30?vec3(.185,.182,.172):k<.55?vec3(.235,.215,.175):k<.72?vec3(.255,.190,.158):k<.86?vec3(.105,.108,.106):vec3(.285,.272,.236); q*=.62+.42*a.g+.42*b.b; q*=.80+.45*c.r; q=mix(q,q*1.5,smoothstep(.72,.86,c.b)*.4);
        float ab=vW.y-vMark.y+(b.g-.5)*.14, wet=1.-smoothstep(.03,.26,ab), algae=(1.-smoothstep(-.35,.05,ab))*(.35+.5*b.b), line=smoothstep(.16,.0,abs(ab-.02)); float moss=smoothstep(.62,.8,a.b*.6+b.g*.5)*smoothstep(.1,.7,n.y)*smoothstep(.1,.4,ab)*smoothstep(1.4,.5,ab);
        q=mix(q,vec3(.085,.105,.032),moss*.7); q=mix(q,vec3(.074,.078,.036),algae*.75); q=mix(q,vec3(.06,.062,.04),line*.35); q*=mix(1.,.5,wet); ${shade ? 'if(uShadeOn>.5) q*=mix(.52,1.,texture2D(tShade,(uShadeM*vec4(vW,1.)).xy).r);' : ''} diffuseColor.rgb=q; gR=mix(.92,.24,wet); vec2 e=vec2(.03,0.); gB=vec3(tri((p+e.xyy)*.8,w).r,tri((p+e.yxy)*.8,w).r,tri((p+e.yyx)*.8,w).r)-tri(p*.8,w).r; }`)
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n normal=normalize(normal-gB*1.3/(1.+.04*length(vViewPosition)));').replace('#include <roughnessmap_fragment>', 'float roughnessFactor=gR;'); };
  const max = quality ? 700 : 260, kinds = []; for (let k = 0; k < 8; k++) for (const lod of [0, 1]) { const g = buildStone(k + 11, { kind: k > 5 ? 'slab' : 'cobble', detail: (quality ? 2 : 2) - lod }), pos = g.attributes.position; g.computeBoundingBox(); const bb = g.boundingBox, half = Math.max(bb.max.x, bb.max.z), mark = new THREE.InstancedBufferAttribute(new Float32Array(max * 2), 2); g.setAttribute('mark', mark);
    const m = new THREE.InstancedMesh(g, mat, max); m.count = 0; m.frustumCulled = false; m.castShadow = m.receiveShadow = !!quality; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); group.add(m); kinds.push({ m, mark, up: bb.max.y, down: Math.max(.3, -bb.min.y * .8), half, tris: g.index.count / 3, pos }); }
  /* the bigger ones farther off and from the air: one plain shape, gathered a few cells a frame, so flying over a creek costs nothing at once */
  const OUT = quality ? 1500 : 1000, MANY = quality ? 5000 : 1800, dg = buildStone(12, { kind: 'cobble', detail: 0 }); dg.computeBoundingBox(); const db = dg.boundingBox, dhalf = Math.max(db.max.x, db.max.z), dup = db.max.y, ddown = Math.max(.3, -db.min.y * .8), dmark = new THREE.InstancedBufferAttribute(new Float32Array(MANY * 2), 2); dg.setAttribute('mark', dmark);
  const distant = new THREE.InstancedMesh(dg, mat, MANY); distant.count = 0; distant.frustumCulled = false; distant.instanceMatrix.setUsage(THREE.DynamicDrawUsage); distant.name = 'river stones far off'; group.add(distant); let job = null, dx = 1e9, dy = 1e9;
  function* gather(x, y, inner) { const got = [], n = Math.ceil(OUT / B), I = Math.floor(x / B), J = Math.floor(y / B); for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i++) { const d = Math.hypot(i, j) * B; if (d > OUT) continue; if (!(i & 3)) yield; for (const s of lay(I + i, J + j)) if (s.big && s.top > s.level - .3 && s.r > 1.15 + 1.1 * ss(300, OUT, d)) got.push(s); }
    const skip = Math.max(1, got.length / MANY); let c = 0; for (let k = 0; k < got.length && c < MANY; k += skip) { const s = got[k | 0]; if (Math.hypot(s.x - x, s.y - y) < inner) continue; const H = s.tall / (dup + ddown); E.set(s.tilt, -s.yaw, s.tilt * .6); M.compose(P.set(s.x, s.top - H * dup, -s.y), Q.setFromEuler(E), Z.set(s.r / dhalf, H, s.l / dhalf)); distant.setMatrixAt(c, M); dmark.setXY(c++, s.tone, s.level); }
    distant.count = c; distant.visible = c > 0; distant.instanceMatrix.needsUpdate = dmark.needsUpdate = true; }
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(0, 0, 0, 'YXZ'), P = new THREE.Vector3(), Z = new THREE.Vector3(); let cx = 1e9, cy = 1e9, high = false;
  const me = { group, near, triangles: 0, count: 0, refresh() { cells.clear(); cx = dx = 1e9; job = null; },
    top(x, y) { let z = -Infinity; for (let i = Math.floor((x - 3) / B); i <= Math.floor((x + 3) / B); i++) for (let j = Math.floor((y - 3) / B); j <= Math.floor((y + 3) / B); j++) for (const s of lay(i, j)) { if (s.top <= z) continue; const X = x - s.x, Y = y - s.y, c = Math.cos(s.yaw), n = Math.sin(s.yaw), a = (X * n + Y * c) / s.l, b = (X * c - Y * n) / s.r, e = a * a + b * b; if (e < 1) z = Math.max(z, s.base + (s.top - s.base) * Math.sqrt(1 - e * e)); } return z; },
    update(camera) { const x = camera.position.x, y = -camera.position.z; land.sample(x, y, 0, o); const up = camera.position.y - Math.max(o.h, o.level || -1e9); group.visible = up < OUT * 1.2; if (!group.visible) return; if (!job && Math.hypot(x - dx, y - dy) > 60) { dx = x; dy = y; job = gather(x, y, far - 60); } if (job) { const t = performance.now(); do if (job.next().done) { job = null; break; } while (performance.now() - t < (quality ? 2.5 : 1.5)); }
      if (Math.hypot(x - cx, y - cy) < 14 && high === up > 90) return; cx = x; cy = y; high = up > 90; for (const k of kinds) k.m.count = 0; me.triangles = me.count = 0;
      for (const s of near(x, y, far)) { if (!quality && s.big && s.r < 1.3 && Math.hypot(s.x - x, s.y - y) > 110) continue; const d = Math.hypot(s.x - x, s.y - y); if (d > far || !s.big && (d > fine || up > 60)) continue; const k = kinds[s.shape * 2 + (s.big && d < close && up < 60 ? 0 : 1)]; if (k.m.count >= max) continue; const n = k.m.count++, H = s.tall / (k.up + k.down); E.set(s.tilt, -s.yaw, s.tilt * .6); M.compose(P.set(s.x, s.top - H * k.up, -s.y), Q.setFromEuler(E), Z.set(s.r / k.half, H, s.l / k.half)); k.m.setMatrixAt(n, M); k.mark.setXY(n, s.tone, s.level); me.count++; me.triangles += k.tris; }
      for (const k of kinds) { k.m.visible = k.m.count > 0; k.m.instanceMatrix.needsUpdate = k.mark.needsUpdate = true; } },
    dispose() { group.removeFromParent(); for (const k of kinds) { k.m.geometry.dispose(); k.m.dispose(); } dg.dispose(); distant.dispose(); mat.dispose(); } };
  return me; }

/* ============ Splashes ====================================================================================================== */
// What flies off when something heavy hits water. One draw call; the graphics card works out every drop's path from where, when and how fast it left.
//   const S = createSplash({ quality, noise, env });  S.throw_(x, y, z, vx, vy, vz, size, life, kind, level)   kind 0 drop, 1 torn sheet, 2 mist;  S.update(dt)
const VERT = /* glsl */`precision highp float; uniform float uT, uPx; uniform vec2 uAir; in vec4 a, b, c; out vec2 vU; out vec4 vK; out vec3 vP;
vec3 path(float t, float k){ float e=(1.-exp(-k*t))/k; return a.xyz+vec3(b.xy*e+uAir*(t-e)*step(k,4.)*step(2.,k), b.z*e-32.2*(t-e)/k); }
void main(){ float t=uT-a.w, life=c.y, kind=c.z; vec3 z=vec3(0.); if(t<0.||t>life||c.x<=0.){ gl_Position=vec4(2.,2.,2.,1.); return; } float k=kind>1.5?2.4:kind>.5?1.1:.45; vec3 p=path(t,k), v=(path(t+.012,k)-p)/.012; float f=t/life; if(p.z<c.w-.12&&v.z<0.){ gl_Position=vec4(2.,2.,2.,1.); return; }
  float s=c.x*(kind>1.5?.6+2.6*sqrt(f):kind>.5?.45+1.5*sqrt(f):1.); vec4 q=viewMatrix*vec4(p.x,p.z,-p.y,1.); vec3 w=(viewMatrix*vec4(v.x,v.z,-v.y,0.)).xyz; float sp=length(w.xy); vec2 d=sp>.5?w.xy/sp:vec2(0.,1.); float st=kind>1.5?1.:1.+min(sp*(kind>.5?.022:.055),kind>.5?1.1:5.);
  s=max(s,-q.z*uPx*.55); q.xy+=(d*position.y*st+vec2(d.y,-d.x)*position.x)*s; gl_Position=projectionMatrix*q; vU=position.xy; vK=vec4(f,kind,b.w,min(1.,c.x/max(-q.z*uPx*.55,1e-4))); vP=p; }`;
const FRAG = /* glsl */`precision highp float; uniform sampler2D tN; uniform vec3 uKey, uSky, uDir; in vec2 vU; in vec4 vK; in vec3 vP; out vec4 O; void main(){ float r=length(vU); if(r>1.) discard; float f=vK.x, k=vK.y, A;
  vec3 V=normalize(cameraPosition-vec3(vP.x,vP.z,-vP.y)); float glow=pow(max(dot(-V,uDir),0.),4.); vec3 L=uKey*(.15+.42*glow)+uSky*.62; L=mix(L,vec3(dot(L,vec3(.2126,.7152,.0722))),.8)*vec3(.97,1.,1.02);
  if(k>1.5){ float n=texture(tN,vU*.18+vK.z).g; A=(1.-r*r)*(1.-r)*.34*n*(1.-f)*smoothstep(0.,.08,f); L*=.85; }
  else if(k>.5){ vec4 n=texture(tN,vU*.20+vK.z*7.), m=texture(tN,vU*.62+vK.z*3.); float body=(n.r*.55+m.r*.65)*(1.25-r*r); float e=.30+.50*f; A=smoothstep(e,e+.30,body)*(1.-smoothstep(.6,1.,f))*(1.-smoothstep(.55,1.,r))*.58; L*=(.62+.62*vK.z)*(.38+1.15*m.b*n.b+.35*(1.-A));L*=1.+.35*smoothstep(.4,-.9,vU.y*.4-.2); }
  else { A=(1.-smoothstep(.35,1.,r))*.85*(1.-smoothstep(.8,1.,f)); L*=.75+.6*smoothstep(.6,0.,length(vU-vec2(-.3,.35))); }
  A*=vK.w; if(A<.01) discard; O=vec4(L*A,A); }`;
function createSplash({ quality = 0, noise, env }) {
  const N = quality ? 3600 : 2000, g = new THREE.InstancedBufferGeometry(), at = k => { const a = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); return a; }; g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); const A = at('a'), B = at('b'), C = at('c'); g.instanceCount = N;
  const v = x => ({ value: x }), U = { uT: v(0), uPx: v(.002), uAir: v(new THREE.Vector2()), tN: v(noise), uKey: v(new THREE.Vector3()), uSky: v(new THREE.Vector3()), uDir: v(new THREE.Vector3(0, 1, 0)) }, m = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: VERT.replace('precision highp float;', ''), fragmentShader: FRAG, uniforms: U, transparent: true, depthWrite: false, toneMapped: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor });
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 6; mesh.visible = false; mesh.name = 'splash'; let i = 0, T = 0, until = 0, dirty = false;
  return { mesh, max: N, throw_(x, y, z, vx, vy, vz, size, life, kind, level) { A.setXYZW(i, x, y, z, T); B.setXYZW(i, vx, vy, vz, Math.random()); C.setXYZW(i, size, life, kind, level); i = (i + 1) % N; until = Math.max(until, T + life); dirty = true; },
    update(dt, camera, height = 720) { T += dt; if (T > 4000 && T > until) { T = until = 0; C.array.fill(0); dirty = true; } mesh.visible = T < until; U.uT.value = T; if (dirty) { A.needsUpdate = B.needsUpdate = C.needsUpdate = true; dirty = false; } if (!mesh.visible) return; U.uPx.value = 2 * Math.tan(camera.fov * Math.PI / 360) / height; U.uAir.value.set(env.wind.x * .7, -env.wind.y * .7); const s = env.keyShade ?? 1; U.uKey.value.set(env.keyColor.r, env.keyColor.g, env.keyColor.b).multiplyScalar(s); U.uSky.value.set(env.skyColor.r, env.skyColor.g, env.skyColor.b); U.uDir.value.copy(env.keyDir); },
    dispose() { mesh.removeFromParent(); g.dispose(); m.dispose(); } }; }

/* ============ Car in the water ============================================================================================== */
// A car (or anything about that shape) in deep water: what the water does to it, and what it does to the water.
//   const out = car({ x, y, z, heading, vx, vy, length, width, wheels: [{ x, y, z, r }] }, dt)  -> { ax, ay, yaw, depth, wet, lift }      feet, seconds; heading clockwise from north; z = underside
// Every side of the body that moves against the water throws it: a car nosing in splashes ahead and to both sides, one sliding in sideways splashes sideways, one reversing splashes behind.
const G = 32.2, RHO = 62.4, WEIGHT = 2600;
function createCar({ surface, stream, splash, drop, quality = 0 }) {
  const many = quality ? 1 : .55, W = {}, out = { ax: 0, ay: 0, yaw: 0, depth: 0, wet: 0, lift: 0 }, body = { x: 0, y: 0, heading: 0, vx: 0, vy: 0, length: 13, width: 5, sink: 0 }; let was = 0, owe = 0, ring = 0, idle = 9, clock = 0; const R = Math.random, spread = a => (R() + R() - 1) * a;
  // n = outward side, (px, py) = a place on that side, hit = speed of the water against it, strong = how much water
  const fling = (px, py, z, nx, ny, hit, vx, vy, kind, strong = 1) => { const tx = -ny, ty = nx, up = hit * (.24 + .42 * R()) * strong + 1.5 + 2.5 * R(), out_ = hit * (.10 + .50 * R()), side = hit * spread(.42), carry = .55 + .3 * R(), s = (quality ? 1 : 1.3) * (kind > 1.5 ? .6 + R() * .8 : kind > .5 ? .17 + .009 * hit + .34 * R() * R() : .022 + .055 * R() * R());
    me.thrown++; splash.throw_(px, py, z + .1, vx * carry + nx * out_ + tx * side, vy * carry + ny * out_ + ty * side, kind > 1.5 ? up * .7 : kind > .5 ? up * .82 : up * (1 + .5 * R()), s, kind > 1.5 ? .9 + R() * .9 : kind > .5 ? .55 + .016 * hit + .4 * R() : 2.2, kind, z); };
  const me = { thrown: 0, body, out, near: () => idle < 3, drive(c, dt) { const L = c.length || 13, w = c.width || 5, fx = Math.sin(c.heading), fy = Math.cos(c.heading), rx = fy, ry = -fx; idle = 0; clock += dt; Object.assign(out, { ax: 0, ay: 0, yaw: 0, depth: 0, wet: 0, lift: 0 });
      // the water at both ends and in the middle
      let depth = 0, belly = 0, ux = 0, uy = 0, lv = 0, ends = [0, 0], n = 0; for (const t of [.42, 0, -.42]) { surface(c.x + fx * L * t, c.y + fy * L * t, W); if (W.d > 1 || W.depth < .02) continue; const h = Math.max(0, W.level - c.z); depth = Math.max(depth, W.depth); belly += h; ux += W.vx; uy += W.vy; lv += W.level; n++; if (t > 0) ends[0] = h; if (t < 0) ends[1] = h; }
      let wheels = 0, wheelWet = 0; for (const q of c.wheels || []) { surface(q.x, q.y, W); q.wet = W.d < 1 && W.depth > .02 ? Math.max(0, Math.min(2 * q.r, W.level - q.z)) : 0; q.lv = W.level; if (q.wet > .05) { wheels++; wheelWet += q.wet; if (!n) { ux += W.vx; uy += W.vy; lv += W.level; } } }
      const m = n || wheels; if (!m || (!belly && !wheelWet) || (depth < .33 && !belly)) { was = Math.max(0, was - dt * 4); body.sink = 0; return out; } ux /= m; uy /= m; lv /= m; belly /= 3; const dx = c.vx - ux, dy = c.vy - uy, v = Math.hypot(dx, dy), along = dx * fx + dy * fy, across = dx * rx + dy * ry;
      // drag: a flat front pushes more water than a wheel; sideways a car is a barn door
      const front = Math.min(belly, 4) * w * .85, flank = Math.min(belly, 4) * L * .9, k = .5 * RHO / WEIGHT, wa = wheelWet * .45; const da = k * (front * .95 + wa * .8) * Math.abs(along) + belly * .25, ds = k * (flank * 1.1 + wa * 2.2) * Math.abs(across) + belly * .35, lim = Math.min(1, 45 / Math.max(45, Math.hypot(da * along, ds * across)));
      out.ax = -(da * along * fx + ds * across * rx) * lim; out.ay = -(da * along * fy + ds * across * ry) * lim; out.depth = Math.max(depth, wheelWet / 4); out.lift = Math.min(.9, belly * L * w * RHO * .30 / WEIGHT); out.wet = Math.min(1, belly / 4.5); out.yaw = 0;
      // the water feels the car
      Object.assign(body, { x: c.x, y: c.y, heading: c.heading, vx: c.vx, vy: c.vy, length: L, width: w, sink: Math.min(2.2, belly + wheelWet * .06) });
      // the moment it goes in, and then as long as it moves
      const now = Math.min(1.6, belly + wheelWet * .10), slam = Math.max(0, now - was) * Math.max(0, v - 3); was += (now - was) * Math.min(1, dt * 9);
      if (v > 2.5 && belly < 5.5) { const rate = slam * 95 * dt * 9 + Math.min(1.2, now) * Math.max(0, v - 4) ** 1.35 * 9 * dt; owe = Math.min(owe + rate * many, 220); const faces = [[fx, fy, L / 2, w / 2, along], [-fx, -fy, L / 2, w / 2, -along], [rx, ry, w / 2, L / 2, across], [-rx, -ry, w / 2, L / 2, -across]], tot = faces.reduce((a, f) => a + Math.max(0, f[4]) * f[3], 0) || 1;
        while (owe >= 1) { owe--; let r = R() * tot, f = faces[0]; for (const q of faces) { r -= Math.max(0, q[4]) * q[3]; if (r <= 0) { f = q; break; } } let s = (R() * 2 - 1); s = Math.sign(s) * Math.abs(s) ** .6; const hit = Math.max(2, f[4]), tx = -f[1], ty = f[0], out_ = Math.abs(s) * .75, nx = f[0] * (1 - out_ * .55) + tx * s * 1.25, ny = f[1] * (1 - out_ * .55) + ty * s * 1.25, q = R();
          fling(c.x + f[0] * f[2] + tx * f[3] * s, c.y + f[1] * f[2] + ty * f[3] * s, lv, nx, ny, hit, c.vx, c.vy, q < .62 ? 0 : q < .90 ? 1 : 2, Math.min(1.35, .55 + slam * .12 + now * .35)); }
        // wheels throw a fan to their own side and a tail behind
        for (const q of c.wheels || []) if (q.wet > .08 && v > 5) { const side = Math.sign((q.x - c.x) * rx + (q.y - c.y) * ry) || 1, r = Math.min(1, q.wet) * v * .85 * many * dt * (belly > .5 ? .35 : 1); for (let i = r + R() | 0; i > 0; i--) { const back = R() < .35, nx = back ? -fx * .5 : rx * side + fx * .35, ny = back ? -fy * .5 : ry * side + fy * .35; fling(q.x + rx * side * .3, q.y + ry * side * .3, q.lv, nx, ny, v * .62, c.vx * (back ? .4 : .8), c.vy * (back ? .4 : .8), R() < .6 ? 0 : 1, .8); } }
        if ((ring += dt) > .09) { ring = 0; const s = spread(L * .5); drop(c.x + fx * s + rx * w * .5 * Math.sign(R() - .5), c.y + fy * s + ry * w * .5 * Math.sign(R() - .5), .7, Math.min(.3, v * .012)); } }
      return out; },
    update(dt) { idle += dt; stream.bodies.length = 0; if (idle < .25 && body.sink > .01) stream.bodies.push(body); } };
  return me; }

/* ============ Rivers from afar ============================================================================================== */
// Every river and creek as a ribbon along its own line, with its true width, bends and forks, so it is one unbroken water from any height. Ponds, docks and the city's river get the same water inside their traced outline.
// The living water (section Water) lies over it near the eye: creeks inside its narrowest window, wide rivers inside the middle one; the two fade over each other there.
//   const A = createFarRivers({ land, rivers, water });  scene.add(A.group);  for (const _ of A.lay()) pause();     lay() again after the land has changed
// One vertex: position = map x, y and the still level; edge = feet to the left and right bank (minus = on land), half width, feet run since the line began; side = unit vector to the left bank, tree height on the left and right bank;
// kind = city, rushing, white water, free; more = current ft/s, how much of it belongs to other water already (0..1), wading depth only (0..1), bend;
// rock = how stony (minus = only along the banks), how much of a riffle
const VERTRibbon = /* glsl */`precision highp float; precision highp int; in vec4 edge, side, kind, more; in vec2 rock; out vec2 vR; uniform vec4 uWin[3]; uniform float uPixel; uniform sampler2D uFarH; uniform vec4 uFarBox, uFarAt; uniform vec2 uCellW; uniform vec3 uEyeW;
out vec4 vE, vS, vK, vM; out vec3 vW; out vec2 vP; out float vNear;
float inW(int l, vec2 p){ vec2 d=abs(p-uWin[l].xy); return 1.-smoothstep(.74,.92,max(d.x,d.y)/uWin[l].w); }
void main(){ vec2 p=position.xy; float z=position.z; vec3 w=vec3(p.x,z,-p.y); float dist=length(w-uEyeW), up=max(uEyeW.y-z,1.), grow=0.;
  if(edge.z>0.){ grow=min(1.5+uPixel*dist/max(up/dist,.08),160.); p+=side.xy*(edge.x<edge.y?1.:-1.)*grow; }        // a hair wider than the water, so that a creek thinner than a pixel still leaves its trace
  vE=vec4(edge.x+(edge.x<edge.y?-grow:grow), edge.y+(edge.x<edge.y?grow:-grow), abs(edge.z), edge.w); vS=side; vK=kind; vM=more; vP=p; vW=vec3(p.x,z,-p.y);
  float n=abs(edge.z)<uCellW.y*2.1?inW(0,position.xy):max(inW(0,position.xy),inW(1,position.xy)); vNear=1.-smoothstep(.5,1.,n); vR=rock;
  // the ground far off is coarser than a river bed. So the water keeps its place in the picture and only its depth is that of a surface a few feet higher
  vec2 o=abs(p-uFarAt.xy); float lift=9.; if(max(o.x,o.y)>uFarAt.z*.88) lift+=max(0.,texture(uFarH,(p-uFarBox.xy)/uFarBox.zw).r-z);
  if(edge.z>12.) lift+=44.*smoothstep(1500.,5000.,dist);        // and far off a wide river shows over the crowns of its near bank, so that its course can be followed to the horizon
  float k=min(lift/up,.05)*smoothstep(250.,1100.,dist); k=max(k,min(.5/up,.03)); vec4 v=viewMatrix*vec4(vW,1.); gl_Position=projectionMatrix*v; vec4 q=projectionMatrix*vec4(v.xyz*(1.-k),1.); gl_Position.z=q.z/q.w*gl_Position.w; }`;
const FRAGRibbon = /* glsl */`precision highp float; precision highp int; precision highp sampler2D; in vec4 vE, vS, vK, vM; in vec3 vW; in vec2 vP; in float vNear; in vec2 vR; out vec4 O;
uniform sampler2D tS1, tS2, tFoam, tDome, tShade, tMirror; uniform mat4 uMirrorM, uShadeM; uniform vec3 uLen, uKeyDir, uKey, uSky; uniform vec2 uWind; uniform float uTime, uRough, uDomeW, uShadeOn, uMirrorOn, uKeyShade, uRipOne, uChopOne;
${CHOP}
${CLOUDOVER}
${BANKS}
uint mul_(int a, int b){ return uint(a)*uint(b); }
float hash(ivec2 c, int k){ uint h=mul_(c.x,374761393)^mul_(c.y,668265263)^mul_(k,1274126177); h=(h^(h>>13))*1103515245u; return float((h^(h>>16))>>8)/16777216.; }   // the same numbers as hash() above
float bump(vec2 p, int k){ ivec2 i=ivec2(floor(p)); vec2 f=fract(p); f*=f*(3.-2.*f); return mix(mix(hash(i,k),hash(i+ivec2(1,0),k),f.x),mix(hash(i+ivec2(0,1),k),hash(i+1,k),f.x),f.y); }
const vec3 LEAF=vec3(.042,.066,.020);
// the decks of the nearest bridges: middle and direction; half length, half width, height, 1 = there is one. Water that a deck hides from the eye is left out, because the water is drawn over the land far off
uniform vec4 uDeckA[8], uDeckB[8];
float underDeck(float fw){ float a=0.; for(int i=0;i<8;i++){ vec4 B=uDeckB[i]; if(B.w<.5) break; float t=(cameraPosition.y-B.z)/max(cameraPosition.y-vW.y,.01); if(t<=0.||t>1.) continue; vec4 A=uDeckA[i]; vec2 e=vec2(cameraPosition.x,-cameraPosition.z), q=e+(vP-e)*t-A.xy, k=abs(vec2(dot(q,A.zw),dot(q,vec2(-A.w,A.z)))); if(max(k.x-B.x,k.y-B.y)>fw*2.+2.) continue; a=max(a,clamp((B.x-k.x)/fw+.5,0.,1.)*clamp((B.y-k.y)/fw+.5,0.,1.)); } return a; }
vec3 dome(vec3 d, float lod){ float el=asin(clamp(d.y,0.,1.)); return textureLod(tDome,vec2(atan(d.z,d.x)/6.2831853+.5,clamp(sqrt(el/1.5707963),.015,.98)),lod).rgb; }
// how much of the ray that leaves the water here in direction d (map x, y and up) ends in the trees of the bank it runs to
float trees(vec2 h, float up, float soft_){ float a=dot(h,vS.xy), l=length(h); if(l<1e-4) return 0.; float to=max(a>0.?vE.x:vE.y,0.)*l/max(abs(a),.06*l), tall=a>0.?vS.z:vS.w; float some=smoothstep(3.,22.,tall); if(some<=0.) return 0.;
  vec2 b=(vP+h/l*to); float ragged=texture(tFoam,b/173.).g*.55+texture(tFoam,b/47.+.3).b*.45; tall*=.45+.95*ragged; float reach=tall*l/max(up,.02); soft_+=reach*.16; return some*(1.-smoothstep(reach-soft_,reach+soft_+2.,to)); }
void main(){ float w=vE.x+vE.y, fw=max(length(vec2(dFdx(vE.x),dFdy(vE.x))),1e-3), cov=clamp(vE.x/fw+.5,0.,1.)+clamp(vE.y/fw+.5,0.,1.)-1.; cov*=vNear*(1.-vM.y); if(cov<=.004) discard;
  vec3 V=vW-cameraPosition; float dist=length(V); V/=dist; float px=dist*uRough; cov*=1.-underDeck(max(px,.3)); if(cov<=.004) discard; float e=max(min(vE.x,vE.y),0.), hw=max(vE.z,1.); vec2 q=vec2(vP.x,-vP.y), fl=normalize(vec2(vS.y,-vS.x)+1e-5), vq=vec2(fl.x,-fl.y)*vM.x;
  // the same ripples and cat's paws as the living water
  float gust=textureLod(tFoam,(q-uWind*uTime*.9)/430.,2.).g*.6+texture(tFoam,(q-uWind*uTime*1.2)/131.+.37).g*.4; gust=smoothstep(.30,.70,gust); float open_=smoothstep(15.,110.,hw);
  float rip=mix(.012,.075,vK.x); rip=mix(rip,.055,vK.y)*uRipOne; float swift=smoothstep(.7,5.,vM.x), amp=rip*mix(.35,1.6,gust)*mix(.7,1.25,open_); amp=max(amp,uRipOne*.10*swift*mix(.75,1.2,gust));
  float t=uTime/2.6, p0=fract(t), p1=fract(t+.5), wt=abs(2.*p0-1.); vec4 c=mix(texture(tS2,(q-vq*(p0-.5)*2.6)/uLen.z),texture(tS2,(q-vq*(p1-.5)*2.6)/uLen.z+.43),wt); float high=smoothstep(.02,.09,px/uLen.z); vec2 sl=c.xy*amp*(1.-high); float var=max(c.z-dot(c.xy,c.xy)*(1.-high),0.)*amp*amp+amp*amp*.0016; { float ck=uChopOne*mix(mix(.016,.062,vK.x),.02,vK.y)*mix(.45,1.35,gust)*smoothstep(4.,34.,e)*(1.-smoothstep(3.,12.,px)*.5); vec3 h=chop(q)*vec3(ck,ck,ck*ck); sl+=h.xy; var+=h.z; }
  vec3 n=normalize(vec3(-sl.x,1.,-sl.y)); if(dot(n,V)>-.02) n=normalize(n-V*(dot(n,V)+.02)); float sg=sqrt(var*.5+.00002), nv=max(-dot(n,V),.02), F=.02+.98*pow(1.-nv,5.*exp(-2.69*sg*1.4))/(1.+22.7*pow(sg*1.4,1.5));
  float shade=cloudOver(vW), under=trees(vec2(uKeyDir.x,-uKeyDir.z),uKeyDir.y,fw+3.); vec3 key=uKey*shade*(1.-under);
  vec3 r=reflect(V,n); r.y=abs(r.y); r.y+=sg*.9*(1.-r.y)*smoothstep(.0,.25,sg+.05); r=normalize(r); vec3 sky=dome(r,log2(max(sg*2.2*uDomeW/6.2832,1.))), leaf=LEAF*(uKey*shade*.34+uSky*.9);
  float wood=trees(vec2(r.x,-r.z),r.y,fw+sg*60.); if(uMirrorOn>.5){ vec4 M=banks(vW,V,n,sg,e); sky=mix(mix(sky,leaf,wood),M.rgb,M.a); } else sky=mix(sky,leaf,wood);
  // the bed: shallow along the banks, shelving far out on the inner side of a bend, deep under the outer one
  float deep=mix(1.6+hw*.085,.9,vM.z), inner=clamp(vM.w,-1.,1.)*(vE.x<vE.y?1.:-1.), m=.20*(1.+1.2*max(-inner,0.)-.72*max(inner,0.)), D=deep*(1.-exp(-max(m,.02)*e/deep)); vec4 g1=texture(tFoam,q/61.), g2=texture(tFoam,q/19.+.2);
  float bar=smoothstep(.05,.45,inner)*(1.-vM.z); D*=mix(1.,.55+.9*g1.g,.6*smoothstep(2.,10.,e)); vec3 light=key*(max(uKeyDir.y-dot(sl,uKeyDir.xz),0.)*.3183)+uSky;
  vec3 body=mix(mix(vec3(.052,.070,.026),vec3(.046,.050,.028),vK.x),vec3(.085,.105,.062),vK.y); body*=silt(q); float clr=mix(mix(2.2,1.6,vK.x),3.5,vK.y);
  vec3 bed=mix(vec3(.098,.080,.050),vec3(.235,.195,.130),max(bar,.55*abs(vR.x)*vR.y))*(.7+.6*g2.r); float look=D/max(-V.y*.8+.25,.3), T=exp(-look*2.6/clr); vec3 col=sky*F+(1.-F)*light*(body*1.5*(1.-T)+bed*T);
  vec3 H=normalize(uKeyDir-V); float nh=max(dot(n,H),1e-3), wide=smoothstep(1.,14.,px), al=2.*(sg*sg+.00006+.004*wide), t2=max(1.-nh*nh,0.)/(nh*nh), pd=exp(-min(t2/al,40.))/(3.1416*al*nh*nh*nh*nh); vec3 sun=key*pd*(.02+.98*pow(1.-max(dot(H,-V),0.),5.))/(4.*max(nv,.06)); col+=min(sun,vec3(mix(60.,2.5,wide))*max(key,vec3(0.)))*smoothstep(0.,.02,uKeyDir.y); if(uLamp[0].w>0.) col+=lamplight(vW,V,n,nv,sg*sg+.0003);
  // white water: streaks along the current, thickest over the stony places
  if(vK.z>.02){ vec2 f=vec2(vE.w,vE.x); vec2 s0=f-vec2(vM.x*(p0-.5)*2.6,0.), s1=f-vec2(vM.x*(p1-.5)*2.6,0.); float z=clamp(vK.z,0.,1.), a=mix(texture(tFoam,s0/vec2(47.,19.)).r,texture(tFoam,s1/vec2(47.,19.)+.31).r,wt), b=texture(tFoam,f/vec2(163.,71.)).g, grain=texture(tFoam,s0/vec2(13.,7.)).b, fr=smoothstep(.58,1.0,a*.50+b*.42+grain*.22+z*.12)*z*smoothstep(0.,.3*hw,e); fr=mix(fr,.10*z,smoothstep(3.,14.,px)); col=mix(col,vec3(.80)*(key*(max(uKeyDir.y,0.)*.3183+.05)+uSky*.9),fr*.75); }
  // the very stones of section "River stones", painted where they lie: same rule, same place, same size. Smaller than a pixel they melt into one tone
  float q0=abs(vR.x); if(q0>.03&&(vR.x>0.||e<9.)){ float want=q0*(.12+.55*vR.y+.35*smoothstep(.3,.68,bump(vP/15.,6))); vec3 tone=vec3(.17,.165,.145); float mean=want*.09;
    if(px<5.){ ivec2 C=ivec2(floor(vP/6.4)); float f=0., wake=0.; if(hash(C,103)<=want){ vec2 c=(vec2(C)+vec2(hash(C,101),hash(C,102)))*6.4, d=vP-c; float h5=hash(C,105), R=.95+2.3*pow(h5,2.2)*(.45+.55*q0), pick=hash(C,107), al=dot(d,fl), ac=dot(d,vec2(-fl.y,fl.x)), l=length(vec2(al/(1.08+.45*hash(C,109)),ac)); f=1.-smoothstep(R-px*.6-.12,R+px*.6+.12,l); float up=dot(d,vec2(uKeyDir.x,-uKeyDir.z))/R; float k=hash(C,112);
        tone=(k<.30?vec3(.185,.182,.172):k<.55?vec3(.235,.215,.175):k<.72?vec3(.255,.190,.158):k<.86?vec3(.105,.108,.106):vec3(.285,.272,.236))*(1.45+.55*clamp(up,-1.,1.)); if(pick<.55){ f*=pick<.30?.18:.5; tone*=.42; } wake=(1.-smoothstep(0.,R*.45+px*.5,abs(l-R*1.12)))*smoothstep(-.1,-.9,al/max(l,.1))+.7*(1.-smoothstep(R*.3,R*.9,abs(abs(ac)-R*.8)))*smoothstep(0.,R,al)*(1.-smoothstep(R,R*3.,al)); wake*=vK.z*step(.55,pick)*.55; }
      col=mix(col,vec3(.75)*light,wake*(1.-f)); mean=mix(f,mean,smoothstep(1.5,5.,px)); tone=mix(tone,vec3(.17,.165,.145),smoothstep(1.5,5.,px)); }
    col=mix(col,tone*light,mean*smoothstep(-2.,2.,e)); }
  O=vec4(max(col,vec3(0.))*cov,cov); }`;      // never below black: at the rim of a creek thinner than a pixel the numbers run past their ends

function createFarRivers({ land, rivers, water, quality = 0 }) {
  const U = water.uniforms, v = x => ({ value: x }), group = new THREE.Group(), PART = 9000; group.name = 'rivers from afar';
  const none = new THREE.DataTexture(new Uint8Array(4), 1, 1); none.needsUpdate = true;
  const pick = n => Object.fromEntries(n.split(' ').map(k => [k, U[k]])), uniforms = { ...pick('uWin tS1 tS2 tFoam tDome tShade tMirror uMirrorM uShadeM uLen uKeyDir uKey uSky uWind uTime uRough uDomeW uShadeOn uMirrorOn uKeyShade uRipOne uChopOne uStreak uLamp uLampAt'), uPixel: v(.001), uFarH: v(none), uFarBox: v(new THREE.Vector4(0, 0, 1, 1)), uFarAt: v(new THREE.Vector4(0, 0, 1e9, 0)), uCellW: v(new THREE.Vector2(...water.cells)), uEyeW: v(new THREE.Vector3()), uDeckA: v(Array.from({ length: 8 }, () => new THREE.Vector4())), uDeckB: v(Array.from({ length: 8 }, () => new THREE.Vector4())) };
  const mat = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms, vertexShader: VERTRibbon, fragmentShader: FRAGRibbon, defines: { TAPS: LEVELS[quality].taps, LAMPS: LEVELS[quality].lamps }, side: THREE.DoubleSide, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor, toneMapped: false }); mat.name = 'rivers from afar';
  const S = { bend: 0 }, Fl = { vx: 0, vy: 0, up: 0, foam: 0, cell: 200 }, clamp = (a, b, x) => Math.min(b, Math.max(a, x)), NAMES = ['position', 'edge', 'side', 'kind', 'more', 'rock'], SIZE = [3, 4, 4, 4, 4, 2], W = land.world, wood = (x, y) => land.canopy ? 62 * land.canopy(x, y, 64) : 0;
  const parts = new Map(), part = (x, y) => { const k = Math.floor(x / PART) + ',' + Math.floor(y / PART); return parts.get(k) || parts.set(k, { A: NAMES.map(() => []), I: [], n: 0 }).get(k); }, put = (P, ...a) => { a.forEach((q, i) => P.A[i].push(...q)); return P.n++; };
  const facts = (x, y) => { const p = rivers.place(x, y, 60), s = p?.stretch, city = s?.kind === 'city river' || S.man > .3 ? 1 : 0, q = s ? stony(s) : 0; Fl.vx = Fl.vy = Fl.foam = 0; rivers.flow(x, y, Fl, S); return { kind: [city, s?.kind === 'fast stream' ? 1 : 0, Math.sqrt(Fl.foam / .42) || 0, 0], rock: p ? [canoe(s) ? -q : q, q > .03 ? riffle(p.run, p.index, s.width) : 0] : [0, 0], speed: Math.hypot(Fl.vx, Fl.vy), marsh: s?.kind === 'marsh' ? 1 : 0 }; };
  /* a line of the map -> a ribbon. Each bank is moved to where the finished land really has its water's edge, so near and far water agree to the foot */
  function* ribbon(p, joins) { const n = p.length / 5, keep = [0]; for (let i = 1, l = 0; i < n - 1; i++) { const a = keep.at(-1) * 5, b = i * 5, c = b + 5, d = Math.hypot(p[b] - p[a], p[b + 1] - p[a + 1]), ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], vx = p[c] - p[b], vy = p[c + 1] - p[b + 1], turn = Math.abs(ux * vy - uy * vx) / (Math.hypot(ux, uy) * Math.hypot(vx, vy) || 1); if (d > clamp(18, quality ? 60 : 80, p[b + 2] * 1.2) || turn > .22 && d > 9) keep.push(i); } if (n > 1) keep.push(n - 1);
    let last = null, run = 0; for (let k = 0; k < keep.length; k++) { const i = keep[k] * 5, a = keep[Math.max(0, k - 1)] * 5, b = keep[Math.min(keep.length - 1, k + 1)] * 5, x = p[i], y = p[i + 1], hw = p[i + 2], tx = p[b] - p[a], ty = p[b + 1] - p[a + 1], tl = Math.hypot(tx, ty) || 1, lx = -ty / tl, ly = tx / tl; if (k) { const o = keep[k - 1] * 5; run += Math.hypot(x - p[o], y - p[o + 1]); } if (!(k & 15)) yield;
      if (x < W.x0 || x > W.x1 || y < W.y0 || y > W.y1) { last = null; continue; }
      land.sample(x, y, 0, S); const mid = S.d, level = S.level, lake = S.lake, bend = clamp(-1, 1, p[i + 4]), man = S.man || 0, f = facts(x, y), wide = [0, 0], tall = [0, 0]; let gone = Math.max(ss(.35, .65, lake), ss(.2, .5, man), mid > -.3 ? 1 : 0, ss(2, 12, -mid - hw));      // inside wider water, in the city's surveyed river, or filled in by this year
      for (let j = 0; j < joins.length; j += 3) { const g = joins[j + 2]; gone = Math.max(gone, ss(0, .7 * Math.min(g, hw), g - Math.hypot(joins[j] - x, joins[j + 1] - y))); }
      for (const s of [0, 1]) { const sg = s ? -1 : 1; let q = hw; for (let t = 0; t < 2; t++) { land.sample(x + lx * sg * q, y + ly * sg * q, 0, S, true); q = clamp(Math.min(hw * .55, hw - 2), hw + Math.min(26, hw * .5 + 6), q - clamp(-20, 20, S.d)); } wide[s] = q; tall[s] = wood(x + lx * sg * (q + 16), y + ly * sg * (q + 16)); }
      const w = wide[0] + wide[1], P = last?.P || part(x, y), row = (sg, l, r) => put(P, [x + lx * sg * (sg > 0 ? wide[0] : wide[1]), y + ly * sg * (sg > 0 ? wide[0] : wide[1]), level], [l, r, hw, run], [lx, ly, tall[0], tall[1]], f.kind, [f.speed, gone, f.marsh, bend], f.rock), l = row(1, 0, w), r = row(-1, w, 0);
      if (last && (gone < 1 || last.gone < 1)) P.I.push(last.l, last.r, l, l, last.r, r);
      last = { P, l, r, gone, x, y }; if (part(x, y) !== P) { const Q = part(x, y), again = j => put(Q, ...NAMES.map((_, a) => P.A[a].slice(j * SIZE[a], (j + 1) * SIZE[a]))); last = { ...last, P: Q, l: again(l), r: again(r) }; } } }
  // where a line ends inside another river it melts into it: the other river's points round both ends
  const mouths = s => { const out = [], p = s.p, n = p.length; for (const o of land.streams) { if (o === s) continue; const q = o.p; for (let i = 0; i < q.length; i += 5) for (const e of [0, n - 5]) if (Math.abs(q[i] - p[e]) < 350 && Math.abs(q[i + 1] - p[e + 1]) < 350) { const c = i + 5 < q.length ? i + 5 : i; for (const t of [0, .33, .67]) out.push(q[i] + (q[c] - q[i]) * t, q[i + 1] + (q[c + 1] - q[i + 1]) * t, q[i + 2]); } } return out; };
  // a line's end is round, like the water the land gives it
  const rounded = p => { const n = p.length - 5, end = (i, j) => { const x = p[i], y = p[i + 1], hw = p[i + 2], l = Math.hypot(x - p[j], y - p[j + 1]) || 1; return [.45, .8, .97].map(s => [x + (x - p[j]) / l * hw * s, y + (y - p[j + 1]) / l * hw * s, hw * Math.sqrt(1 - s * s), p[i + 3], 0]); }; return n < 5 ? p : [...end(0, 5).reverse().flat(), ...p, ...end(n, n - 5).flat()]; };
  /* ponds, slips, docks and the surveyed river of the city: squares of 80 ft that lie in the water whole, and finer ones cut along the water's edge */
  function* outline() { const wet = (g, x0, y0, x1, y1) => { const a = clamp(0, g.w - 1, Math.floor((x0 - g.x0) / g.cell - .5)), b = clamp(0, g.w - 1, Math.ceil((x1 - g.x0) / g.cell - .5)), c = clamp(0, g.h - 1, Math.floor((g.y1 - y1) / g.cell - .5)), d = clamp(0, g.h - 1, Math.ceil((g.y1 - y0) / g.cell - .5)); let m = 255; for (let j = c; j <= d; j++) for (let i = a; i <= b; i++) m = Math.min(m, g.Q[j * g.w + i]); return (m - 128) * 4; };
    const T = land.town, inT = (x, y) => T && x > T.x0 && x < T.x1 && y > T.y0 && y < T.y1, B = 80, sheets = land.sheets || [], at = (x, y, early = true) => { land.sample(x, y, 10, S, early); let f = S.d; return { x, y, d: f, level: S.level, lake: S.lake, man: S.man || 0, fade: S.calm > 0 && S.calm < 1 ? ss(.5, .97, S.lake) : -1 };      /* where the city's river runs out between its piers it melts into the lake: the living water below begins at one half */ }; let count = 0;
    // where a river leaves for the lake its brown water spreads out and thins: the places it leaves from
    const outs = []; for (const s of land.streams) for (let i = 0; i < s.p.length; i += 10) { const x = s.p[i], y = s.p[i + 1]; if (land.lake(x, y) < .15) continue; const o = at(x, y); if (o.d > 0 || o.lake > .5) continue; for (let a = 0; a < 6.2; a += .785) { const go = r => at(x + r * Math.cos(a), y + r * Math.sin(a)), q = go(160); if (q.d < 0 && q.lake > .5 && go(45).d < 0 && go(85).d < 0 && go(125).d < 0) { outs.push([x, y]); break; } } yield; }
    const thin = (x, y) => { let d = 1e9; for (const o of outs) d = Math.min(d, Math.hypot(o[0] - x, o[1] - y)); return ss(90, 430, d); };
    for (let Y = W.y0; Y < W.y1; Y += B) { yield; for (let X = W.x0; X < W.x1; X += B) { if (land.lake(X + 40, Y + 40) > .9 && !inT(X, Y) && !sheets.some(s => X > s.x0 && X < s.x1 && Y > s.y0 && Y < s.y1)) continue; const g = inT(X, Y) ? T : W; if (wet(g, X, Y, X + B, Y + B) > 14 && !(g === T && wet(W, X, Y, X + B, Y + B) < 0) && !sheets.some(s => X > s.x0 && X < s.x1 && Y > s.y0 && Y < s.y1)) continue;
      if (!(++count & 3)) yield; const mid = at(X + 40, Y + 40); if (mid.d > 90 || mid.lake > .5 && (mid.fade >= 0 ? mid.fade > .995 : thin(X + 40, Y + 40) > .97)) continue; const own = rivers.place(X + 40, Y + 40, 60); if (own && thin(X + 40, Y + 40) > .6 && !(mid.man > .05) && wet(g, X, Y, X + B, Y + B) > -2) continue; // a river of the list, drawn above
      const N = mid.d < -75 ? 1 : mid.man > .3 ? 4 : 7, c = B / N, G = []; for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) G.push(at(X + i * c, Y + j * c, i < N || j < N /* facts() below reads the last one whole */)); if (G.every(o => o.d >= 0)) continue; const P = part(X, Y), f = facts(X + 40, Y + 40), id = new Map();
      const vert = o => { const key = o.x + ',' + o.y; let k = id.get(key); if (k === undefined) { const far = clamp(-900, 40, o.d); id.set(key, k = put(P, [o.x, o.y, o.level], [-far, -far, o.man > .3 ? -60 : -40, 0], [0, 0, 0, 0], [Math.max(f.kind[0], ss(.1, .4, o.man)), 0, 0, 0], [f.speed, o.fade >= 0 ? o.fade : o.lake > .5 ? thin(o.x, o.y) : 0, f.marsh, 0], [0, 0])); } return k; };
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const a = j * (N + 1) + i, ring = [G[a], G[a + 1], G[a + N + 2], G[a + N + 1]]; if (ring.every(o => o.d > 0)) continue; const cut = []; ring.forEach((o, k) => { const q = ring[(k + 1) & 3]; if (o.d <= 0) cut.push(o); if ((o.d <= 0) !== (q.d <= 0)) { const t = o.d / (o.d - q.d), z = {}; for (const n in o) z[n] = o[n] + (q[n] - o[n]) * t; z.d = 0; cut.push(z); } }); const V = cut.map(vert); for (let k = 2; k < V.length; k++) P.I.push(V[0], V[k - 1], V[k]); } } } }
  let job = null; const me = { group, uniforms, triangles: 0, ready: false,
    *shapes() { parts.clear(); for (const s of land.streams) { yield; yield* ribbon(rounded(s.p), mouths(s)); } yield* outline(); me.shaped = []; for (const P of parts.values()) if (P.I.length) { let top = 0; for (const i of P.I) if (i > top) top = i; me.shaped.push({ A: P.A.map(a => new Float32Array(a)), I: new (top > 65534 ? Uint32Array : Uint16Array)(P.I) }); P.A = P.I = null; yield; } parts.clear(); },
    *lay() { if (!me.shaped) yield* me.shapes(); const made = [], all = me.shaped; me.shaped = null; me.triangles = 0;
      for (const P of all) { const g = new THREE.BufferGeometry(); NAMES.forEach((n, i) => g.setAttribute(n, new THREE.BufferAttribute(P.A[i], SIZE[i]))); g.setIndex(new THREE.BufferAttribute(P.I, 1)); g.computeBoundingSphere(); const s = g.boundingSphere, c = s.center; s.center = new THREE.Vector3(c.x, c.z, -c.y); s.radius += 200; const m = new THREE.Mesh(g, mat); m.userData.true_ = false; m.matrixAutoUpdate = false; m.renderOrder = 5; m.name = 'river from afar'; made.push(m); me.triangles += P.I.length / 3; yield; }
      for (const m of [...group.children]) { group.remove(m); m.geometry.dispose(); } made.forEach(m => group.add(m)); parts.clear(); job = null; me.ready = true; },
    /** the far ground this water lies on: { uFarH, uFarBox } and the ground cover's windows uFc */
    ground(shared, uFc) { uniforms.uFarH = mat.uniforms.uFarH = shared.uFarH; uniforms.uFarBox = mat.uniforms.uFarBox = shared.uFarBox; me.fc = uFc; },
    /** the banks' trees as they really stand: near parts first, a moment a frame, because each piece of wood has to be planted to know */
    *crowns(m) { const g = m.geometry.attributes, P = g.position, E = g.edge, N = g.side, at = (x, y, nx, ny) => { let t = 0; for (const o of [-22, 0, 22]) t += land.canopy(x + nx * 16 - ny * o, y + ny * 16 + nx * o, 4); return t / 3 * 62; };
      for (let i = 0; i + 1 < P.count; i += 2) { if (E.getZ(i) < 0) break; const nx = N.getX(i), ny = N.getY(i), l = at(P.getX(i), P.getY(i), nx, ny), r = at(P.getX(i + 1), P.getY(i + 1), -nx, -ny); for (const k of [i, i + 1]) { N.setZ(k, l); N.setW(k, r); } yield; } N.needsUpdate = true; m.userData.true_ = true; },
    update(camera, height) { const low = land.inTown?.(camera.position.x, -camera.position.z) && camera.position.y - land.height(camera.position.x, -camera.position.z) < 60; for (const m of group.children) m.visible = !low || m.geometry.boundingSphere.center.distanceTo(camera.position) - m.geometry.boundingSphere.radius < 1500;      /* in a street the houses hide the farther rivers */
      if (land.canopy) { if (!job) { let best = 9000; for (const m of group.children) if (!m.userData.true_) { const s = m.geometry.boundingSphere, d = s.center.distanceTo(camera.position) - s.radius * .7; if (d < best) { best = d; job = m; } } if (job) job = me.crowns(job); } if (job) { const t = performance.now(); do if (job.next().done) { job = null; break; } while (performance.now() - t < (quality ? 2 : 1)); } }
      const D = land.decks?.(camera.position.x, -camera.position.z) || []; for (let i = 0; i < 8; i++) { const d = D[i]; if (d) uniforms.uDeckA.value[i].set(d.x, d.y, d.ux, d.uy); uniforms.uDeckB.value[i].set(d?.half || 0, d?.wide || 0, d?.z || 0, d ? 1 : 0); }
      uniforms.uEyeW.value.copy(camera.position); uniforms.uPixel.value = 2 * Math.tan(camera.fov * Math.PI / 360) / Math.max(200, height); if (me.fc) { const c = me.fc.value[2]; uniforms.uFarAt.value.set(c.x, c.y, c.w, 0); } },
    dispose() { group.removeFromParent(); group.children.forEach(m => m.geometry.dispose()); mat.dispose(); } };
  return me; }

/* ============ Water, joined to the land ===================================================================================== */
// One call to put this water on the whole map. Reads the land thread's water_stretches.json, so every river gets its own speed, foam and colour.
//   const w = await joinWater({ renderer, scene, land, env, quality, stretches });     stretches = the parsed json (or its .stretches)
//   each frame, after the sky has updated env:  w.update(dt, camera);  just before drawing the scene:  w.reflect(scene, camera, widthPx, heightPx, grassNodes)
/** the look that goes with each kind of stretch */
const LOOK = { 'city river': 'city', 'slow river': 'green', marsh: 'green', creek: 'green', 'fast stream': 'rushing' };

/** current anywhere on the rivers: flow(x, y, out) -> out.vx, out.vy ft/s, out.foam 0..1; near(x, y, reach) -> the closest stretch */
function riverFlow(stretches) {
  const L = Array.isArray(stretches) ? stretches : stretches.stretches, C = 256, cells = new Map(), segs = [];
  // how broken the water is at every point of every line: from slope and speed, then carried downstream so white water thins out instead of stopping, also past the end of a stretch
  const key = p => Math.round(p[0] / 4) + ',' + Math.round(p[1] / 4), heads = new Map(); L.forEach((s, k) => { if (s.line.length) { const h = key(s.line[0]); (heads.get(h) || heads.set(h, []).get(h)).push(k); } });
  const len = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]), wild = L.map(s => s.line.map((p, i) => { const a = s.line[Math.max(0, i - 1)], b = s.line[Math.min(s.line.length - 1, i + 1)], steep = Math.max(s.slope, Math.max(0, a[3] - b[3]) / Math.max(1, len(a, b))); return Math.min(1, Math.max(0, (steep - .002) / .007)) * Math.min(1, s.speed / 4); })), pace = L.map(s => s.line.map(() => s.speed));
  const next = L.map(s => s.line.length ? [-1, 0, 1].flatMap(i => [-1, 0, 1].flatMap(j => { const e = s.line.at(-1); return heads.get(Math.round(e[0] / 4) + i + ',' + (Math.round(e[1] / 4) + j)) || []; })) : []);
  for (let pass = 0; pass < 3; pass++) L.forEach((s, k) => { const w = wild[k], v = pace[k]; for (let i = 1; i < w.length; i++) { const l = len(s.line[i - 1], s.line[i]); w[i] = Math.max(w[i], w[i - 1] * Math.exp(-l / 160)); } for (let i = w.length - 2; i >= 0; i--) w[i] = Math.max(w[i], w[i + 1] * Math.exp(-len(s.line[i], s.line[i + 1]) / 45)); // eases in quickly upstream
    for (const n of next[k]) if (n !== k) { const g = wild[n], j = w.length - 1; g[0] = Math.max(g[0], w[j]); w[j] = Math.max(w[j], g[0]); const m = (v[j] + pace[n][0]) / 2; v[j] = pace[n][0] = m; } });
  L.forEach((s, k) => { let run = 0; for (let i = 0; i + 1 < s.line.length; i++) { const a = s.line[i], b = s.line[i + 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < .01) continue; const n = segs.length, w = Math.max(a[2], b[2]) + 30; segs.push([a[0], a[1], (b[0] - a[0]) / l, (b[1] - a[1]) / l, l, a[2], b[2], k, wild[k][i], wild[k][i + 1], pace[k][i], pace[k][i + 1], run]); run += l;
    for (let j = Math.floor((Math.min(a[1], b[1]) - w) / C); j <= Math.floor((Math.max(a[1], b[1]) + w) / C); j++) for (let i2 = Math.floor((Math.min(a[0], b[0]) - w) / C); i2 <= Math.floor((Math.max(a[0], b[0]) + w) / C); i2++) { const key = i2 + j * 65536; let c = cells.get(key); if (!c) cells.set(key, c = []); c.push(n); } } });
  const hash = (x, y) => { const n = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453; return n - Math.floor(n); }, bump = (x, y) => { const i = Math.floor(x), j = Math.floor(y); let u = x - i, v = y - j; u *= u * (3 - 2 * u); v *= v * (3 - 2 * v); return (hash(i, j) * (1 - u) + hash(i + 1, j) * u) * (1 - v) + (hash(i, j + 1) * (1 - u) + hash(i + 1, j + 1) * u) * v; };
  const flow = (x, y, o) => { const c = cells.get(Math.floor(x / C) + Math.floor(y / C) * 65536); if (!c) return; let W = 0, vx = 0, vy = 0, foam = 0;
    for (const n of c) { const s = segs[n], px = x - s[0], py = y - s[1], t = Math.min(s[4], Math.max(0, px * s[2] + py * s[3])), hw = s[5] + (s[6] - s[5]) * t / s[4], e = Math.hypot(px - s[2] * t, py - s[3] * t) / Math.max(2, hw); if (e > 1.6) continue;
      // nearest segments count most, so bends turn smoothly; the middle runs fastest and the edges almost stand still
      const w = 1 / (.02 + e * e) ** 2, f = t / s[4], v = 1.45 * (s[10] + (s[11] - s[10]) * f) * Math.max(0, 1 - e * e); W += w; vx += w * v * s[2]; vy += w * v * s[3]; const wl = s[8] + (s[9] - s[8]) * f; if (wl > .02) { const edge = Math.max(0, 1 - e * e * .8); if (o.cell > 6) foam += w * wl * wl * .42 * edge; // far away the patches are finer than the map, so use their average
        else { const u = (s[12] + t) / 62 + bump(x / 21 + 3.1, y / 21) * .9, c = Math.floor(u), r = u - c; // each small drop breaks at once, then the white thins out downstream
          foam += w * Math.min(1, 1.9 * wl) * (.45 + .9 * hash(c, s[7])) * Math.min(1, r / .1) * (1 - r) ** 1.4 * (.6 + .9 * bump(x / 6, y / 6 + 9)) * edge; } } }
    if (W) { o.vx = vx / W; o.vy = vy / W; o.foam = foam / W; } };
  const near = (x, y, reach = 2500) => { let b = reach * reach, r = null; for (const s of segs) { const px = x - s[0], py = y - s[1], t = Math.min(s[4], Math.max(0, px * s[2] + py * s[3])), q = (px - s[2] * t) ** 2 + (py - s[3] * t) ** 2; if (q < b) { b = q; r = L[s[7]]; } } return r; };
  // where a point lies on its river: stretch, feet along it, direction; null when farther than `out` feet from the water's edge
  const spot = {}, place = (x, y, out = 0) => { const c = cells.get(Math.floor(x / C) + Math.floor(y / C) * 65536); if (!c) return null; let b = 1e9, r = null; for (const n of c) { const s = segs[n], px = x - s[0], py = y - s[1], t = Math.min(s[4], Math.max(0, px * s[2] + py * s[3])), e = Math.hypot(px - s[2] * t, py - s[3] * t) - (s[5] + (s[6] - s[5]) * t / s[4]); if (e < b) { b = e; r = s; spot.run = s[12] + t; } } if (!r || b > out + 3) return null; const s = L[r[7]]; spot.stretch = s; spot.index = r[7]; spot.dx = r[2]; spot.dy = r[3]; spot.d = b; spot.slab = /^Des Plaines/.test(s.name) && y < -22260 || /^Salt Creek/.test(s.name) && y < -11200 || /^(Sawmill|Long Run|Flag|Sugar Run|Spring Creek$|Marley)/.test(s.name) && x < -28400; return spot; }; // dolomite: the Des Plaines from Lemont down with its side streams, and Salt Creek near its mouth
  return { flow, near, place, segments: segs.length };
}

/** keepOut(x, y) -> true where another part of the page lays its own stones; other(x, y, r) -> those stones, so the water runs round them too */
async function joinWater({ renderer, scene, land, env, quality = 0, stretches = null, reach, stones: withStones = true, keepOut = null, other = null }) {
  const R = stretches ? riverFlow(stretches) : null; if (!keepOut && land.trails?.fords) { const F = land.trails.stoned || land.trails.fords; keepOut = (x, y) => { for (const f of F) if (Math.abs(f.x - x) < f.half + 65 && Math.abs(f.y - y) < f.half + 65) return true; return false; }; }
  if (!other && land.trails?.stones) { const T = land.trails; other = T.stonesNear ? (x, y, r) => T.stonesNear(x, y, r) : (x, y, r) => T.stones.filter(s => Math.abs(s.x - x) < r && Math.abs(s.y - y) < r); }
  if (R && withStones) land.bar = riverBar(R, land.bar, keepOut);
  // nothing with leaves roots where the current runs over stones; the plants read this as bare, trodden ground
  if (R && withStones) { const wear = land.wear; land.wear = (x, y, c = 0) => { const w = wear ? wear(x, y, c) : 0; if (w > .85 || c > 8) return w; const p = R.place(x, y); return p && p.d < -1.5 && (p.stretch.kind === 'fast stream' || stony(p.stretch) > .15) ? .88 : w; }; }
  const water = await createWater({ renderer, env, land, quality, flow: R?.flow || null, ...(reach ? { reach } : {}) }), now = structuredClone(KINDS.green), S = {}; let goal = KINDS.green, t = 9, first = true; scene.add(water.group);
  const rocks = R && withStones ? createRiverStones({ land, rivers: R, quality, keepOut, noise: water.noise, shade: (({ tShade, uShadeM, uShadeOn }) => ({ tShade, uShadeM, uShadeOn }))(water.uniforms) }) : null, splash = createSplash({ quality, noise: water.noise, env }), afar = R ? createFarRivers({ land, rivers: R, water, quality }) : null, car = createCar({ surface: water.at.bind(water), stream: water.stream, splash, drop: water.drop.bind(water), quality }); if (rocks) scene.add(rocks.group); if (afar) scene.add(afar.group); scene.add(splash.mesh);
  // over a gravel bar the same water has less room, so it runs faster: a crossing or a riffle rushes, the pool below it does not
  if (R) water.stream.flow = (x, y, o, S) => { R.flow(x, y, o, S); const p = R.place(x, y); if (!p) return; const dep = Math.max(.35, S.level - S.h), hw = Math.max(4, p.stretch.width / 2), e = Math.max(0, 1 + p.d / hw); let f = Math.min(2.1, Math.max(1, 1.15 * p.stretch.depth * (1 - e * e) / dep)) ** .85; const v = Math.hypot(o.vx, o.vy); if (v * f > 6.6) f = Math.max(Math.min(1, 7.8 / v), 6.6 / v); o.vx *= f; o.vy *= f; };
  water.stream.stones = (x, y, r) => [...(rocks ? rocks.near(x, y, r) : []), ...(other?.(x, y, r) || [])];
  // spray where the solved water is thrown together: against stones, in the drop behind them, in the break on the beach
  const P = {}, st = water.stream, T3 = Math.random; const spray = (dt, cam) => { const at = st.hardAt; if (!at || !st.on) return; const M = st.M4, N = st.N, x0 = cam.position.x, y0 = -cam.position.z; let left = quality ? 34 : 20;
    for (let tries = 0; tries < M * M && left > 0; tries++) { const n = tries, k = st.hard[n * 4 + 3]; if (k < .45) continue; if (T3() > Math.min(.9, (k - .3) * dt * (quality ? 13 : 10))) continue; const c = q => (q % M) * 4 + 2, i = c(n), j = (n / M | 0) * 4 + 2, gx = i + N * Math.floor((at[0] - i) / N + .5), gy = j + N * Math.floor((at[1] - j) / N + .5), x = (gx + (T3() - .5) * 3) * st.cell, y = (gy + (T3() - .5) * 3) * st.cell; const far = Math.hypot(x - x0, y - y0); if (far > 90 || far < 6) continue;
      land.sample(x, y, 0, P); const z = P.level + st.hard[n * 4], vx = st.hard[n * 4 + 1], vy = st.hard[n * 4 + 2], v = Math.hypot(vx, vy), up = Math.min(15, 2.2 + v * .62 + k * 1.7); left--;
      for (let q = 0, m = 4 + (k * 3 | 0); q < Math.min(m, 11); q++) { const r = T3(), a = T3() * 6.283, out = (.5 + v * .22) * T3(); const kind = r < .86 ? 0 : r < .975 ? 1 : 2; splash.throw_(x + Math.cos(a) * .4, y + Math.sin(a) * .4, z + .05, vx * .45 + Math.cos(a) * out, vy * .45 + Math.sin(a) * out, up * (.25 + .85 * T3()) * (kind > 1 ? .4 : 1), kind > 1 ? .5 + T3() * .5 : kind ? .10 + .02 * v * T3() + .10 * T3() : .018 + .036 * T3() ** 3, kind > 1 ? 1 : kind ? .45 + .3 * T3() : 1.3, kind, z); } } };
  const mix = (a, b, k) => { for (const i in b) if (Array.isArray(b[i])) b[i].forEach((v, j) => { a[i][j] += (v - a[i][j]) * k; }); else a[i] += (b[i] - a[i]) * k; };
  const W = land.world; if (afar) land.ribbons = water.ribbons = (x, y) => x > W.x0 && x < W.x1 && y > W.y0 && y < W.y1;
  return { water, rivers: R, afar, group: water.group,
    /** once the woods stand: lays all rivers as they look from afar. shared = farLand(), uFc = the ground cover's windows. Call it again when a year has changed the land */
    async layRivers(shared, uFc, pause) { if (!afar) return; if (shared) afar.ground(shared, uFc); let t = performance.now(); const go = async g => { for (const _ of g) if (performance.now() - t > 30) { await pause?.(); t = performance.now(); } }; if (shared) afar.shaped = await kept('rivers', `${quality}`, async () => { await go(afar.shapes()); return afar.shaped; }); await go(afar.lay()); }, stones: rocks, splash, at: water.at.bind(water), drop: water.drop.bind(water),
    /** a car in the water: see car.js for what goes in and what comes back */ car: (c, dt) => car.drive(c, dt), thrown: () => car.thrown,
    /** walkable top of a river stone here, or -Infinity */ top: (x, y) => rocks ? rocks.top(x, y) : -Infinity,
    update(dt, cam) { if ((t += dt) > .5) { t = 0; const x = cam.position.x, y = -cam.position.z, s = R?.near(x, y); if (s) goal = KINDS[LOOK[s.kind] || 'green']; land.sample(x, y, 0, S); mix(now, goal, first ? 1 : .25); // the mirror is a second drawing of the scene, so it is used only near rivers and never high up
        const low = cam.position.y - (S.level || 0) < 90, river = !!s && !(S.lake > .5 && S.d < -200); water.set({ kind: now, fetch: 3e5, mirror: low && river && S.d < 160 }); first = false; } car.update(dt); rocks?.update(cam); water.update(dt, cam); afar?.update(cam, renderer.domElement.height); spray(dt, cam); splash.update(dt, cam, renderer.getRenderTarget()?.height || renderer.domElement.height); },
    reflect: (s, c, w, h, skip = []) => water.reflect(s, c, w, h, [...skip, splash.mesh, ...(afar ? [afar.group] : [])]), refresh: () => { rocks?.refresh(); water.refresh(); }, dispose() { rocks?.dispose(); afar?.dispose(); splash.dispose(); scene.remove(water.group); water.dispose(); } };
}

export { STONES, buildStone, joinWater, shapeTable, stoneShape };

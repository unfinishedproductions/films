// Walk-in passenger cars: the day coach, the "L" car and the streetcar of the old Taxi Wars, made light enough for a laptop and a phone.
// Sections: 1 what each car is, 2 loading, 3 the look, 4 drawing near and far, 5 floors, walls and seats, 6 the player as a passenger.
//
//   const walkIn = await walkInCars({ THREE, sky, quality, phone, kinds: ['coach'] });
//   scene.add(walkIn.group);
//   every picture:  walkIn.begin(camera, dt);  walkIn.add(car, 'coach', cx, cy, cz);  ...  walkIn.end();
//     car: { x, y, z, hx, hy, hz, f, r, flip }   middle of the car on the rail, its direction, front and rear truck { x, y, z, hx, hy }
//     add() gives back true when it drew the car, false when the car is so far off that the caller's plain box will do
//   walkIn.top(car, kind, x, y, z)    height of the floor, step or platform there, or -1e9
//   walkIn.solid(car, kind, x, y, z)  true inside a wall, a bench, a railing
//   walkIn.seat(car, kind, x, y)      the seat nearest to x, y or null
//
//   const people = passenger(walkIn, () => [[car, 'coach'], ...]);     lets the player walk, sit and travel in these cars, see section 6
//
// Everything is in feet. Inside a car: x to the left, y up from the top of the rail, z to the front.

import { loadModel, modelFile, textureFile } from './files.js';
import { GLTFLoader } from './lib/addons/loaders/GLTFLoader.js';

/* ============ 1 What each car is ============================================================================================ */
// len: coupler to coupler less the gap the trains leave; h: height; doors: 'swing' at the ends or 'slide' in the sides, how far
const CARS = {
  coach: { row: 0, len: 70.1, h: 14.1, doors: 'swing' },
  'l-car': { row: 1, len: 50.4, h: 12.9, doors: 'slide' },
  streetcar: { row: 2, len: 50.6, h: 12.6, doors: 'slide' }
};
const PICTURES = ['enamel', 'canvas', 'brass', 'mahogany', 'oak', 'floor', 'rubber', 'headliner', 'mohair', 'rattan']; // layers 0 to 9 of the picture stack
const CARDS = 10, CARD_LAYERS = 4;             // the strip of advertising cards is cut into 8 pieces, two on each further layer
const MASK = { w: 256, h: 32 };                // which part of a side wall is window: one small picture for each car
const NOTHING = -1e9;

/* ============ 2 Loading ===================================================================================================== */
const picture = async (name, w, h) => {
  const image = await createImageBitmap(await (await fetch(textureFile(`trains/${name}.webp`))).blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high'; g.drawImage(image, 0, 0, w, h); image.close();
  return g.getImageData(0, 0, w, h).data;
};

/** all surface pictures in two stacks: color, and direction + roughness of the surface */
async function loadPictures(THREE, size, sizeB) {
  const stack = (n, s) => new Uint8Array(n * s * s * 4), color = stack(CARDS + CARD_LAYERS, size), surface = stack(PICTURES.length, sizeB);
  await Promise.all([...PICTURES.map(async (name, i) => {
    const [a, b] = await Promise.all([picture(name, size, size), picture(name + '-surface', sizeB, sizeB)]);
    color.set(a, i * size * size * 4); surface.set(b, i * sizeB * sizeB * 4);
  }), (async () => { // 8 cards wide strip -> 4 layers of two
    const w = size * 8, h = size / 2, strip = await picture('car-cards', w, h);
    for (let k = 0; k < 8; k++) for (let y = 0; y < h; y++) {
      const from = (y * w + k * size) * 4; color.set(strip.subarray(from, from + size * 4), ((CARDS + (k >> 1)) * size * size + ((k & 1) * h + y) * size) * 4);
    }
  })()]);
  const make = (data, s, n, space) => {
    const t = new THREE.DataArrayTexture(data, s, s, n);
    t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.colorSpace = space; t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
  };
  return { color: make(color, size, CARDS + CARD_LAYERS, THREE.SRGBColorSpace), surface: make(surface, sizeB, PICTURES.length, THREE.NoColorSpace) };
}

/** run-length numbers back into a full grid */
const unroll = (runs, n) => { const a = new Uint8Array(n); let o = 0; for (let i = 0; i < runs.length; i += 2) { a.fill(runs[i], o, o + runs[i + 1]); o += runs[i + 1]; } return a; };

/** one car: its meshes by name, and what one needs to know to walk in it */
async function loadCar(kind) {
  const file = await loadModel(new GLTFLoader(), modelFile(`trains/${kind}.glb`)), info = file.scene.userData, parts = {};
  file.scene.traverse(o => {
    if (!o.isMesh) return; const g = o.geometry, k = g.attributes._k;
    if (o.name.startsWith('door')) for (let i = 0; i < k.count; i++) k.setX(i, k.getX(i) + 128);      // the shader moves what carries this mark
    g.setAttribute('kind', k); g.setAttribute('tint', g.attributes.color); g.deleteAttribute('_k'); g.deleteAttribute('color'); parts[o.name] = g; o.material.dispose();
  });
  const G = info.grid, nx = G.hx * 2, nz = G.hz * 2;
  return { ...CARS[kind], kind, parts, c: info.truck, floor: info.floor, room: info.room, windows: info.windows, seats: info.seats, grid: { step: G.step, hx: G.hx, hz: G.hz, nx, nz, top: unroll(G.top, nx * nz), full: unroll(G.full, nx * nz) } };
}

/* ============ 3 The look ==================================================================================================== */
// In the models every corner carries: tint (color, and how much open air it sees) and kind (picture and glow, roughness and metal, inside or outside, light of the room).
const VERTEX_HEAD = /* glsl */`
attribute vec4 kind, tint, ia;                       // ia: how much of it is drawn, which car + its lamps, doors on the left, doors on the right
varying vec3 cP, cN; varying vec4 cTint; varying vec2 cUv; varying vec2 cRoom; flat varying vec3 cEye, cSun; flat varying vec4 cIa; flat varying vec2 cK;
uniform vec3 sunDir;
vec3 carP, carN;
void carVertex(){
  carP = position / 512.; carN = normal; float k = kind.x;
  if(k > 127.5){ k -= 128.; float open = carP.x >= 0. ? ia.z : ia.w;
    if(ia.y < .95){ float s = sign(carP.z), a = open * 1.5, c = cos(a), n = sin(a) * s; vec2 h = vec2(-1.51, 29.74 * s), q = vec2(carP.x, carP.z) - h;      // end door of the coach, opens into the car
      carP.xz = h + vec2(c * q.x + n * q.y, -n * q.x + c * q.y); carN.xz = vec2(c * carN.x + n * carN.z, -n * carN.x + c * carN.z); }
    else carP.z -= sign(carP.z) * open * 3.5; }      // side door, slides toward the middle
  mat4 W = modelMatrix * instanceMatrix; mat3 R = mat3(W) * 512.;
  cP = carP; cN = carN; cTint = tint; cUv = uv / 1024.; cIa = ia; cK = vec2(k, kind.y); cRoom = kind.zw / 255.;
  cSun = normalize(sunDir * R); cEye = (cameraPosition - W[3].xyz) * R;
}`;

const FRAGMENT_HEAD = /* glsl */`
varying vec3 cP, cN; varying vec4 cTint; varying vec2 cUv; varying vec2 cRoom; flat varying vec3 cEye, cSun; flat varying vec4 cIa; flat varying vec2 cK;
uniform sampler2D carWall; uniform vec4 carRoom[3]; uniform float carNight;
#ifdef CAR_SKY
uniform sampler2D skyLUT; uniform float skyDip;
vec3 carAir(vec3 d){ float el = asin(clamp(d.y, -1., 1.)) + skyDip; return texture2D(skyLUT, vec2(atan(d.z, d.x) / 6.2831853 + .5, .5 + .5 * sign(el) * sqrt(abs(el) / 1.5707963))).rgb; }
#else
vec3 carAir(vec3 d){ return vec3(.35, .42, .5) * 2.; }
#endif
/** what the open air shows in a direction: the sky, and darker ground and houses low down */
vec3 carView(vec3 d){ vec3 c = carAir(vec3(d.x, max(d.y, .02), d.z)); return mix(c * .30, c, smoothstep(-.03, .24, d.y)); }
float carDither(){ return fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(.06711056, .00583715)))); }
/** how open the side wall is at height y, place z along the car: 1 in a window, 0 in the wall */
float carWindow(int car, float y, float z){ vec4 R = carRoom[car]; float v = (y - R.z) / (R.w - R.z); if(v < .02 || v > .98 || abs(z) > R.y) return 0.; return texture2D(carWall, vec2(z / (2. * R.y) + .5, (float(car) + v) / 3.)).r; }
/** daylight that comes in: from here toward the sun, does the line leave through a window? */
float carSunIn(int car){ vec4 R = carRoom[car]; if(abs(cSun.x) < .01) return 0.; float t = ((cSun.x > 0. ? R.x : -R.x) - cP.x) / cSun.x; vec3 q = cP + cSun * max(t, 0.); return carWindow(car, q.y, q.z); }
void carShow(){ float d = carDither(); if(cIa.x < 1.5 ? d >= cIa.x : d < cIa.x - 2.) discard; }
/** through a pane from outside: the far windows with the daylight behind them, or the dark room */
vec3 carInside(int car, vec3 world, out vec3 paint){ vec4 R = carRoom[car]; vec3 d = normalize(cP - cEye); float t = 1e3; vec3 q; paint = vec3(.10, .042, .022);
  if(abs(d.x) > .001){ t = ((d.x > 0. ? R.x : -R.x) - cP.x) / d.x; if(t < .5) t = 1e3; }
  if(d.y > .001){ float u = (R.w - .6 - cP.y) / d.y; if(u < t){ t = u; paint = vec3(.42, .37, .27); return vec3(0.); } }
  if(d.y < -.001){ float u = (R.z + 2.6 - cP.y) / d.y; if(u < t){ paint = car == 0 ? vec3(.035, .045, .025) : vec3(.20, .14, .06); return vec3(0.); } }      // the backs of the benches
  q = cP + d * t; return carView(world) * .72 * carWindow(car, q.y, q.z); }`;

const FRAGMENT_COLOR = /* glsl */`
carShow();
int carNo = int(cIa.y), carGlow = int(cK.x + .5) >> 4, carPic = int(cK.x + .5) & 15; float carLamp = fract(cIa.y) / .9 * (abs(cEye.x) < carRoom[int(cIa.y)].x && abs(cEye.z) < carRoom[int(cIa.y)].y ? 1. : 2.2), carIn = step(.5, cRoom.x);
vec3 carWorld = normalize(vToCar), carAdd = vec3(0.); vec4 carBump = vec4(.5, .5, .5, 1.); float carNear = 1. - smoothstep(18., 40., length(vViewPosition));
vec3 carTint = pow(cTint.rgb, vec3(carPic < 2 ? 1.95 : 2.2)); vec2 carUv = cUv, carDx = dFdx(cUv), carDy = dFdy(cUv); diffuseColor.rgb = carTint;
if(carPic < 11){ float layer = float(carPic);
  if(carPic == 10){ float s = fract(carUv.x) * 8., i = floor(s); layer = 10. + floor(i * .5); carUv = vec2(clamp(s - i, .004, .996), (mod(i, 2.) + clamp(carUv.y, .01, .99)) * .5); carDx *= vec2(8., .5); carDy *= vec2(8., .5); }
  vec3 c = textureGrad(carColor, vec3(carUv, layer), carDx, carDy).rgb; diffuseColor.rgb = carTint * c * (carPic < 2 ? 2. : carPic == 3 ? 1.7 : carPic == 4 ? 1.3 : 1.);
  #ifdef CAR_FINE
  if(carPic < 10 && carNear > 0.) carBump = mix(carBump, textureGrad(carSurface, vec3(carUv, layer), carDx, carDy), vec4(vec3(carNear), 0.));
  #endif
}
float carAir_ = cTint.a, carSun = 1., carAO, carRough = floor(cK.y / 16.) / 15. * (.5 + carBump.b), carMetal = mod(cK.y, 16.) / 15.;
if(carIn > .5){ carSun = carSunIn(carNo); carAO = carAir_ * 3.4 + 1.9 * cRoom.y; }
else { carSun = smoothstep(.06, .30, carAir_); carAO = min(1., carAir_ / .75); if(carPic < 2){ carAO = mix(.85, 1.3, carAO); carSun = max(carSun, .6);
    float side = smoothstep(.5, .9, abs(cN.x)) * smoothstep(-.4, .4, cP.y - carRoom[carNo].z) * step(abs(cP.z), carRoom[carNo].y + .3); carAO = mix(carAO, 1.25, side); carSun = mix(carSun, 1., side); } }      // the long sides stand free: even light, no blotches from corner to corner
bool carPane = carGlow == 5; if(carPane){ vec3 room; carAdd = carInside(carNo, carWorld, room); diffuseColor.rgb = room; carAO = .30; carSun = 0.; carRough = .06; carMetal = 0.; carAdd += room * vec3(1., .72, .42) * carLamp * .13; }`;

const FRAGMENT_NORMAL = /* glsl */`
#ifdef CAR_FINE
if(carNear > 0. && carPic < 10){ vec3 a = dFdx(-vViewPosition), b = dFdy(-vViewPosition), A = cross(b, normal), B = cross(normal, a); vec3 T = A * carDx.x + B * carDy.x, Bt = A * carDx.y + B * carDy.y; float m = max(dot(T, T), dot(Bt, Bt));
  if(m > 0.){ m = inversesqrt(m); vec2 k = (carBump.xy - .5) * 1.5; normal = normalize(normal + (T * k.x + Bt * k.y) * m); } }
#endif`;

const FRAGMENT_GLOW = /* glsl */`
{ vec3 warm = vec3(1., .72, .42);
  if(carGlow == 1) carAdd += warm * (.10 + .75 * carLamp); else if(carGlow == 2) carAdd += vec3(1., .86, .62) * (.12 + 1.6 * carLamp); else if(carGlow == 3) carAdd += vec3(1., .10, .05) * (.05 + .9 * carLamp);
  else if(carGlow == 4) carAdd += carIn > .5 ? diffuseColor.rgb * carView(vec3(cN.x, .3, cN.z)) * .6 : diffuseColor.rgb * warm * carLamp;
  else if(carIn > .5) carAdd += diffuseColor.rgb * warm * carLamp * (.04 + .15 * cRoom.y); }
totalEmissiveRadiance += carAdd;`;

// no picture of the surroundings is kept for reflections: polished paint, brass and glass mirror the sky's own color, inside they mirror the room
const FRAGMENT_LIGHT = /* glsl */`
#include <lights_fragment_end>
reflectedLight.indirectDiffuse *= carAO;
{ vec3 V = normalize(vViewPosition), N = normal; float nv = max(dot(N, V), 0.); vec3 r = reflect(-V, N) * mat3(viewMatrix), f0 = mix(vec3(carPic == 0 ? .065 : .04), diffuseColor.rgb, metalnessFactor); if(carPane) f0 = vec3(.045);
  vec3 F = f0 + (max(vec3(1. - roughnessFactor), f0) - f0) * pow(1. - nv, 5.); vec3 room = irradiance * .16 * carAO + vec3(1., .72, .42) * .06 * carLamp, sky = mix(carView(r), carView(vec3(r.x, .35, r.z)) * .6, roughnessFactor);
  float gloss = carPane ? 1. : 1. - .65 * roughnessFactor; reflectedLight.indirectSpecular += F * gloss * (carIn > .5 ? room + carView(r) * .12 * cTint.a : sky * min(1., .15 + carAO));
  #if NUM_DIR_LIGHTS > 0
  if(carIn > .5) reflectedLight.indirectDiffuse += diffuseColor.rgb * directionalLights[0].color * .030 * cRoom.y * abs(cSun.x) * smoothstep(0., .1, cSun.y);      // sun on the floor and the benches lights the room
  #endif
}`;

const GLASS_COLOR = /* glsl */`
carShow();
{ vec3 w = normalize(vToCar), n = cN * (dot(cN, cEye - cP) < 0. ? -1. : 1.), d = normalize(cP - cEye); vec4 R = carRoom[int(cIa.y)]; float nv = abs(dot(d, n)), F = .045 + .955 * pow(1. - nv, 5.);
  bool within = abs(cEye.x) < R.x && abs(cEye.z) < R.y; vec3 r = reflect(d, n), side = vec3(w.x, 0., w.z); float turn = dot(d, n); vec3 rw = w - 2. * turn * normalize(carNormalWorld);
  float dust = .035 + .05 * smoothstep(.3, 0., abs(fract(cP.z * .37) - .5)); vec3 m = carView(rw);
  diffuseColor = within ? vec4(carView(vec3(w.x, .2, w.z)) * .5, dust) : vec4(mix(m, carView(vec3(w.x, .3, w.z)) * .4, dust / (F + dust)), min(1., F + dust)); }`;

function materials(THREE, U, sky, fine) {
  const patch = (m, glass) => {
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, U); if (sky) { s.uniforms.skyLUT = sky.uniforms.skyLUT; s.uniforms.skyDip = sky.uniforms.skyDip; s.uniforms.sunDir = sky.uniforms.sunDir; }
      const defs = `${sky ? '#define CAR_SKY\n' : ''}${fine ? '#define CAR_FINE\n' : ''}`;
      s.vertexShader = defs + VERTEX_HEAD.replace('uniform vec3 sunDir;', 'uniform vec3 sunDir; varying vec3 vToCar, carNormalWorld;') + '\n' + s.vertexShader
        .replace('void main() {', 'void main() { carVertex();').replace('#include <beginnormal_vertex>', 'vec3 objectNormal = carN;').replace('#include <begin_vertex>', 'vec3 transformed = carP * 512.;')
        .replace('#include <fog_vertex>', '#include <fog_vertex>\nvToCar = (modelMatrix * instanceMatrix * vec4(transformed, 1.)).xyz - cameraPosition; carNormalWorld = mat3(modelMatrix) * mat3(instanceMatrix) * carN;');
      s.fragmentShader = defs + 'precision highp sampler2DArray; uniform sampler2DArray carColor, carSurface; varying vec3 vToCar, carNormalWorld;\n' + FRAGMENT_HEAD + '\n' + s.fragmentShader;
      if (glass) { s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', () => GLASS_COLOR); return; }
      const sun = 'getDirectionalLightInfo( directionalLight, directLight );', begin = THREE.ShaderChunk.lights_fragment_begin.replace(sun, sun + ' directLight.color *= carSun;');
      s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', () => FRAGMENT_COLOR).replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(carRough, .05, 1.);')
        .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = carMetal;').replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal); if(dot(normal, vViewPosition) < 0.) normal = -normal; vec3 nonPerturbedNormal = normal;').replace('#include <normal_fragment_maps>', () => FRAGMENT_NORMAL)
        .replace('#include <emissivemap_fragment>', () => FRAGMENT_GLOW).replace('#include <lights_fragment_begin>', () => begin).replace('#include <lights_fragment_end>', () => FRAGMENT_LIGHT);
    };
    m.customProgramCacheKey = () => `walk-in cars ${glass ? 'glass' : 'solid'} ${sky ? 1 : 0}${fine ? 1 : 0}`; return m;
  };
  const solid = patch(new THREE.MeshStandardMaterial({ side: THREE.DoubleSide }), false); solid.name = 'walk-in cars';
  const glass = patch(new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, transparent: true, depthWrite: false }), true); glass.name = 'walk-in cars, glass';
  return { solid, glass };
}

/** pictures and models are loaded once, however many railroads use them */
const shared = { pictures: null, cars: {} };

/* ============ 4 Drawing near and far ======================================================================================== */
// Distances in feet from the car's nearest end or side: the full car with its room, the outside with panes that show the room, the plain outside.
const LEVELS = {
  phone: { near: 22, rooms: 1, out: 85, shells: 4, far: 420, plain: 14, size: 256, sizeB: 128, fine: false },
  0: { near: 32, rooms: 2, out: 130, shells: 5, far: 650, plain: 24, size: 512, sizeB: 256, fine: false },
  1: { near: 60, rooms: 3, out: 240, shells: 8, far: 1500, plain: 36, size: 512, sizeB: 512, fine: true },
  2: { near: 95, rooms: 4, out: 400, shells: 12, far: 2600, plain: 48, size: 512, sizeB: 512, fine: true }
};
const SPARE = 2; // room for cars that are just fading out
const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export async function walkInCars({ THREE, sky = null, quality = 1, phone = false, kinds = Object.keys(CARS) }) {
  const L = LEVELS[phone ? 'phone' : quality], pictures = await (shared.pictures ??= loadPictures(THREE, L.size, L.sizeB));
  const cars = Object.fromEntries(await Promise.all(kinds.map(async k => [k, await (shared.cars[k] ??= loadCar(k))])));

  // the windows of the side walls as a picture, one band for each car
  const wall = new Uint8Array(MASK.w * MASK.h * 3), rooms = [0, 1, 2].map(() => new THREE.Vector4(4, 20, 4, 12));
  for (const c of Object.values(cars)) {
    const [w, l, y0, y1] = c.room; rooms[c.row].set(w, l, y0, y1);
    for (let j = 0; j < MASK.h; j++) for (let i = 0; i < MASK.w; i++) {
      const z = ((i + .5) / MASK.w * 2 - 1) * l, y = y0 + (j + .5) / MASK.h * (y1 - y0);
      if (c.windows.some(q => (z > q[0] && z < q[1] || -z > q[0] && -z < q[1]) && y > q[2] && y < q[3])) wall[(c.row * MASK.h + j) * MASK.w + i] = 255;
    }
  }
  const mask = new THREE.DataTexture(wall, MASK.w, MASK.h * 3, THREE.RedFormat); mask.minFilter = mask.magFilter = THREE.LinearFilter; mask.unpackAlignment = 1; mask.needsUpdate = true;
  const U = { carColor: { value: pictures.color }, carSurface: { value: pictures.surface }, carWall: { value: mask }, carRoom: { value: rooms }, carNight: { value: 0 }, sunDir: { value: new THREE.Vector3(.4, .6, .3).normalize() } };
  const M = materials(THREE, U, sky, L.fine), group = new THREE.Group(); group.name = 'walk-in cars';

  const mesh = (geometry, material, n, shadow, name) => {
    const g = new THREE.BufferGeometry(); g.index = geometry.index; Object.assign(g.attributes, geometry.attributes); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);
    const ia = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4); ia.setUsage(THREE.DynamicDrawUsage); g.setAttribute('ia', ia);
    const m = new THREE.InstancedMesh(g, material, n); m.name = name; m.count = 0; m.visible = false; m.frustumCulled = false; m.castShadow = shadow; m.receiveShadow = shadow; m.userData.tris = g.index.count / 3; group.add(m); return m;
  };
  const draws = {}; // for each car: a mesh for every part of the model
  for (const [k, c] of Object.entries(cars)) {
    const P = c.parts, D = draws[k] = {}, at = (name, part, n, material = M.solid, shadow = false) => { D[name] = mesh(P[part], material, n, shadow, `${k}, ${name}`); };
    at('near', 'near', L.rooms + SPARE); at('truck', 'truck', (L.rooms + SPARE) * 2); at('doors', 'doors', L.rooms + SPARE); at('out', 'out', L.shells + SPARE, M.solid, quality > 0); at('far', 'far', L.plain); at('truckFar', 'truckFar', (L.shells + SPARE + L.plain) * 2);
    at('glass', 'glass', L.rooms + SPARE, M.glass); at('doorGlass', 'doorGlass', L.rooms + SPARE, M.glass); D.glass.renderOrder = D.doorGlass.renderOrder = 6;
  }

  const X = new THREE.Matrix4(), eye = { x: 0, y: 0, z: 0 }; let step = 0, clock = 0, lamps = 0, waiting = [];
  /** matrix that puts a model on the track; the models are in 1/512 of a foot */
  const place = (x, y, z, hx, hy, hz) => {
    const e = X.elements, f = Math.hypot(hx, hy, hz) || 1, a = hx / f, b = hz / f, c = -hy / f, h = Math.hypot(a, c) || 1, rx = c / h, rz = -a / h, s = 1 / 512;
    e[0] = rx * s; e[1] = 0; e[2] = rz * s; e[4] = b * rz * s; e[5] = (c * rx - a * rz) * s; e[6] = -b * rx * s; e[8] = a * s; e[9] = b * s; e[10] = c * s; e[12] = x; e[13] = z; e[14] = -y; e[3] = e[7] = e[11] = 0; e[15] = 1; return X;
  };
  const put = (m, x, y, z, hx, hy, hz, show, code, left, right) => {
    if (m.count >= m.instanceMatrix.count) return false;
    m.setMatrixAt(m.count, place(x, y, z, hx, hy, hz)); m.geometry.attributes.ia.setXYZW(m.count, show, code, left, right); m.count++; return true;
  };

  const api = {
    group, cars, material: M.solid, far: L.far, stats: { triangles: 0, calls: 0 },
    /** feet from the eye to the nearest point of the car */
    distance(car, kind, x, y, z) { const h = cars[kind].len / 2, a = Math.max(-h, Math.min(h, (x - car.x) * car.hx + (y - car.y) * car.hy)); return Math.max(0, Math.hypot(x - car.x - car.hx * a, y - car.y - car.hy * a, z - car.z - 7) - 6); },
    begin(camera, dt) {
      clock += dt || 0; if (Math.hypot(eye.x - camera.position.x, eye.y + camera.position.z, eye.z - camera.position.y) > 80) clock += 1;      // a jump: nothing fades, all is there at once
      eye.x = camera.position.x; eye.y = -camera.position.z; eye.z = camera.position.y; step = Math.min(.1, dt || 0); waiting.length = 0;
      const sun = sky?.env?.sunDir?.y ?? 1; lamps = Math.max(.16, 1 - smooth(-.06, .10, sun)) * Math.min(1, 2.9 / (sky?.env?.exposure || 1));      // the eye opens at night, the lamps stay what they are
      for (const D of Object.values(draws)) for (const m of Object.values(D)) m.count = 0;
    },
    /** car.v: speed in ft/s, car.side: which doors open at a stop, 1 left, -1 right, 0 or nothing both */
    add(car, kind) { const d = api.distance(car, kind, eye.x, eye.y, eye.z); if (d > L.far) return false; waiting.push([d, car, kind]); return true; },
    end() {
      waiting.sort((a, b) => a[0] - b[0]); let rooms = 0, shells = 0;
      for (const [d, car, kind] of waiting) {
        const c = cars[kind], D = draws[kind], s = car.flip ? -1 : 1, hx = car.hx * s, hy = car.hy * s, hz = car.hz * s;
        // doors: open when the car stands, or for someone who is at them
        const want = Math.abs(car.v || 0) < .4 || c.doors === 'swing' && d < 3 ? 1 : 0; car.door = car.door === undefined ? want : car.door + Math.max(-step * .9, Math.min(step * .9, want - car.door));
        const open = car.door * car.door * (3 - 2 * car.door), side = (car.side || 0) * s, left = side >= 0 ? open : 0, right = side <= 0 ? open : 0, code = c.row + .9 * lamps;
        // one model turns into the next within a third of a second, never by distance: a car that stands still is never half dotted
        const v = car.level ??= { near: 0, out: 0, at: -9 }, snap = clock - v.at > .5, toNear = rooms < L.rooms && d < L.near * (v.near > .5 ? 1 : .85) ? 1 : 0, toOut = shells < L.shells && d < L.out * (v.out > .5 ? 1 : .88) ? 1 : 0;
        const turn = (now, to) => snap ? to : now + Math.max(-step * 3, Math.min(step * 3, to - now)); v.at = clock; rooms += toNear; shells += toOut;
        v.near = D.near.count < D.near.instanceMatrix.count ? turn(v.near, toNear) : 0; v.out = D.out.count < D.out.instanceMatrix.count ? turn(v.out, toOut) : 0;
        const near = v.near, out = v.out, at = (name, show) => put(D[name], car.x, car.y, car.z, hx, hy, hz, show, code, left, right);
        const trucks = (name, show) => { for (const t of [car.f, car.r]) put(D[name], t.x, t.y, t.z, t.hx * s, t.hy * s, 0, show, code, 0, 0); };
        if (near > 0) { at('near', near); at('doors', near); at('glass', near); at('doorGlass', near); trucks('truck', near); }
        if (near < 1) {
          if (out > 0) { at('out', near > 0 ? 2 + near : out); if (out < 1) at('far', 2 + out); } else at('far', near > 0 ? 2 + near : 1);
          trucks('truckFar', near > 0 ? 2 + near : 1);
        }
      }
      let tris = 0, calls = 0;
      for (const D of Object.values(draws)) for (const m of Object.values(D)) { m.visible = m.count > 0; if (m.count) { m.instanceMatrix.needsUpdate = true; m.geometry.attributes.ia.needsUpdate = true; tris += m.userData.tris * m.count; calls++; } }
      api.stats.triangles = tris; api.stats.calls = calls;
    },

    /* ========== 5 Floors, walls and seats ===================================================================================== */
    /** a place on the map as the car sees it: x to its left, z to its front, y over the rail */
    local(car, x, y, o = {}) { const s = car.flip ? -1 : 1, dx = x - car.x, dy = y - car.y, along = dx * car.hx + dy * car.hy; o.z = along * s; o.x = (dy * car.hx - dx * car.hy) * s; o.rail = car.z + (car.hz || 0) * along; return o; },
    world(car, x, z, o = {}) { const s = car.flip ? -1 : 1, a = z * s, b = x * s; o.x = car.x + car.hx * a - car.hy * b; o.y = car.y + car.hy * a + car.hx * b; o.rail = car.z + (car.hz || 0) * a; return o; },
    /** what is under a foot at x, z inside the car; 0 where one would step off it */
    floorAt(kind, x, z) { const g = cars[kind].grid, i = Math.floor(x / g.step) + g.hx, j = Math.floor(z / g.step) + g.hz; return i < 0 || j < 0 || i >= g.nx || j >= g.nz ? 0 : g.top[j * g.nx + i] / 20; },
    /** true where a body of radius r does not fit: walls, benches, railings, posts */
    fullAt(kind, x, z, r = .45) {
      const g = cars[kind].grid, i0 = Math.floor((x - r) / g.step) + g.hx, i1 = Math.floor((x + r) / g.step) + g.hx, j0 = Math.floor((z - r) / g.step) + g.hz, j1 = Math.floor((z + r) / g.step) + g.hz;
      for (let j = Math.max(0, j0); j <= Math.min(g.nz - 1, j1); j++) for (let i = Math.max(0, i0); i <= Math.min(g.nx - 1, i1); i++) { if (!g.full[j * g.nx + i]) continue; const u = Math.max(0, Math.abs((i - g.hx + .5) * g.step - x) - g.step / 2), v = Math.max(0, Math.abs((j - g.hz + .5) * g.step - z) - g.step / 2); if (u * u + v * v < r * r) return true; }
      return false;
    },
    /** the same, and a foot of floor beyond the sill, so that one steps over the gap between platform and car */
    stepAt(kind, x, z) { return api.floorAt(kind, x, z) || Math.abs(x) > 3.6 && api.floorAt(kind, x - Math.sign(x) * .95, z) || 0; },
    /** a closed side door is a wall */
    shutAt(car, kind, x, z) { const c = cars[kind]; return c.doors === 'slide' && (car.door || 0) < .55 && Math.abs(x) > c.room[0] - .5 && Math.abs(z) > 17 && Math.abs(z) < 24; },
    top(car, kind, x, y, z) { const c = cars[kind]; if (Math.hypot(x - car.x, y - car.y) > c.len / 2 + 3) return NOTHING; const p = api.local(car, x, y), h = api.stepAt(kind, p.x, p.z); return h && p.rail + h < z + 1.3 ? p.rail + h : NOTHING; },
    solid(car, kind, x, y, z, r = .45) { const c = cars[kind]; if (Math.hypot(x - car.x, y - car.y) > c.len / 2 + 3) return false; const p = api.local(car, x, y), up = z - p.rail; return up > -2 && up < c.h + 1 && (api.fullAt(kind, p.x, p.z, Math.min(r, .45)) || api.shutAt(car, kind, p.x, p.z)); },
    /** is this place in the car, on its steps or platforms? */
    within(car, kind, x, y, z) { const c = cars[kind]; if (Math.hypot(x - car.x, y - car.y) > c.len / 2 + 3) return null; const p = api.local(car, x, y), up = z - p.rail; if (up < .5 || up > 11) return null; p.floor = api.floorAt(kind, p.x, p.z); return p.floor ? p : null; },
    /** the nearest place to sit within an arm's length: { x, z, y } in the car, y = the top of the seat; at a window where there is one */
    seat(car, kind, x, y) {
      const c = cars[kind], p = api.local(car, x, y); let best = null, d = 3.4;
      for (const [x0, x1, z0, z1, top] of c.seats) { const across = x1 - x0 < z1 - z0, zs = Math.max(z0 + .8, Math.min(z1 - .8, p.z)), q = { x: (x0 + x1) / 2 + (across ? 0 : Math.sign(x0 + x1) * .75), z: across ? zs : (z0 + z1) / 2, y: top, across }; const e = Math.hypot(Math.max(0, Math.abs(p.x - (x0 + x1) / 2) - (x1 - x0) / 2), p.z - q.z); if (e < d) { d = e; best = q; } }
      return best;
    },
    dispose() { for (const D of Object.values(draws)) for (const m of Object.values(D)) m.dispose(); mask.dispose(); M.solid.dispose(); M.glass.dispose(); group.removeFromParent(); }
  };
  return api;
}

/* ============ 6 The player as a passenger =================================================================================== */
// While the car stands the player walks in it as anywhere else, on top() and against solid(). As soon as it moves, or the player sits, ride() carries them along:
// it gets the walking keys { f: forward, s: to the right, run } and gives back where the eye is.
//   list(): [[car, kind], ...]   car.v = speed of the car along its own direction, ft/s
const EYE = 5.5, SEATED = 2.9, WALK = 5.2, RUN = 9;

/** runs move() and shifts the eyes of whoever rides in the car by as much as the car moved in this picture: the car stays still around them */
export function keepWith(camera, car, move) {
  const x = car?.x, y = car?.y, z = car?.z; move(); if (!car) return;
  camera.position.x += car.x - x; camera.position.y += car.z - z; camera.position.z -= car.y - y; camera.updateMatrixWorld();
}

export function passenger(walkIn, list) {
  let me = null, last = null, clock = 0; const view = { x: 0, y: 1 }, spot = {};
  const inside = (x, y, z) => { for (const [car, kind] of list()) { const p = walkIn.within(car, kind, x, y, z); if (p && Math.abs(p.rail + p.floor - z) < 1.6) return { car, kind, x: p.x, z: p.z }; } return null; };
  const eye = (heading = 0) => {
    const { car, kind } = me, v = car.v || 0, want = me.seat ? me.seat.y + SEATED : walkIn.stepAt(kind, me.x, me.z) + EYE; me.up += (want - me.up) * (me.first ? 1 : .25); me.first = false;
    const sway = Math.min(.045, Math.abs(v) * .0011), p = walkIn.world(car, me.x, me.z, spot), angle = Math.atan2(car.hy, car.hx), turn = me.angle === undefined ? 0 : Math.atan2(Math.sin(angle - me.angle), Math.cos(angle - me.angle)); me.angle = angle;
    return me.eye = { x: p.x + Math.sin(clock * 5.3) * sway * .5, y: p.y, z: p.rail + me.up + Math.sin(clock * 9.1) * sway, heading, turn, pitch: 0, speed: Math.abs(v), dirx: car.hx, diry: car.hy };
  };
  return {
    get on() { return !!me; }, get car() { return me?.car; }, inside,
    /** where the player looks: the walking keys go that way */
    look(camera) { const e = camera.matrixWorld.elements, l = Math.hypot(e[8], e[10]) || 1; view.x = -e[8] / l; view.y = e[10] / l; },
    /** from the platform straight to a seat, looking ahead */
    board(car, kind, x, y) { const p = walkIn.local(car, x, y), seats = walkIn.cars[kind].seats, q = walkIn.seat(car, kind, x, y) || (([x0, x1, z0, z1, top]) => ({ x: (x0 + x1) / 2 + Math.sign(x0 + x1) * .75, z: (z0 + z1) / 2, y: top }))([...seats].sort((a, b) => Math.hypot((a[0] + a[1]) / 2 - p.x, (a[2] + a[3]) / 2 - p.z) - Math.hypot((b[0] + b[1]) / 2 - p.x, (b[2] + b[3]) / 2 - p.z))[0]); me = { car, kind, x: q.x, z: q.z, seat: q, up: q.y + SEATED, ahead: true, first: true }; },
    /** what can be done here; undefined: not in a car */
    use(x, y, z) {
      last = { x, y, z }; if (me && me.eye && Math.hypot(x - me.eye.x, y - me.eye.y, z + 5.5 - me.eye.z) > 1) me = null;      // the game has put the player somewhere else
      if (me?.seat) return { label: 'Stand up', act: () => { const side = Math.sign(me.seat.x) || 1; let ax = 0, az = me.seat.z; for (let d = 0; d < 3 && walkIn.fullAt(me.kind, ax, az); d += .25) az = me.seat.z + d; me = { ...me, eye: null, x: walkIn.fullAt(me.kind, ax, az) ? side * .3 : ax, z: az, seat: null, ahead: false }; } };
      const at = me || inside(x, y, z); if (!at) return undefined; const w = walkIn.world(at.car, at.x, at.z, {}), q = walkIn.seat(at.car, at.kind, w.x, w.y);
      return q ? { label: 'Sit down', act: () => { me = { car: at.car, kind: at.kind, x: q.x, z: q.z, seat: q, up: me?.up ?? walkIn.floorAt(at.kind, at.x, at.z) + EYE }; } } : null;
    },
    ride(dt = 1 / 60, keys = {}) {
      clock += dt; if (!me) { const at = last && inside(last.x, last.y, last.z); last = null; if (!at || Math.abs(at.car.v || 0) < .05) return null; me = { ...at, seat: null, up: 0, first: true }; }
      const { car, kind } = me; if (!list().some(q => q[0] === car)) { me = null; return null; }
      if (!me.seat) {
        if (Math.abs(car.v || 0) < .02) { const e = eye(); me = null; return e; }      // it stands: the player walks by themselves again
        const f = keys.f || 0, s = keys.s || 0, l = Math.max(1, Math.hypot(f, s)), v = (keys.run ? RUN : WALK) * dt / l, wx = (view.x * f + view.y * s) * v, wy = (view.y * f - view.x * s) * v, t = car.flip ? -1 : 1;
        const dz = (wx * car.hx + wy * car.hy) * t, dx = (wy * car.hx - wx * car.hy) * t, stuck = walkIn.fullAt(kind, me.x, me.z), free = (x, z) => (stuck || !walkIn.fullAt(kind, x, z)) && !walkIn.shutAt(car, kind, x, z);
        const fast = Math.abs(car.v || 0) > 7, go = (x, z) => { if (!free(x, z)) return false; const h = walkIn.stepAt(kind, x, z); if (!h && fast) return false; me.x = x; me.z = z; return !h; };      // nobody walks off a fast train
        if (dx && go(me.x + dx, me.z) || dz && go(me.x, me.z + dz)) { const p = walkIn.world(car, me.x, me.z, {}), e = { x: p.x, y: p.y, z: p.rail + me.up, heading: 0, turn: 0, pitch: 0, speed: 0 }; me = null; return e; }
      }
      return eye(me.ahead ? Math.atan2(car.hy * (car.back ? -1 : 1), car.hx * (car.back ? -1 : 1)) || 1e-6 : 0);
    },
    top(x, y, z) { let t = NOTHING; for (const [car, kind] of list()) t = Math.max(t, walkIn.top(car, kind, x, y, z)); return t; },
    solid(x, y, z, r) { for (const [car, kind] of list()) if (walkIn.solid(car, kind, x, y, z, r)) return true; return false; }
  };
}

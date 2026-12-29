// Going from one place to another without a cut: the eye floats up, the cloud closes round it, the new place is made ready
// meanwhile, and it comes down where it was asked to go. No window over the picture and no text.
//
// Sections:  The cloud round the eye  |  The flight  |  A cloud over a page that starts again
//
//   const travel = mountTravel({ ... });  travel.go(place);  while (travel.on) travel.step(dt) in place of walking
//
// All lengths are game feet. "Depth" is how far the eye is above the underside of the travel cloud (below it: negative).
import * as THREE from 'three';

const { min, max, hypot, sin, cos, exp, PI } = Math, rad = PI / 180, clamp = (v, a = 0, b = 1) => min(b, max(a, v)), ss = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); }, mix = (a, b, t) => a + (b - a) * t, soft = t => t * t * t * (t * (t * 6 - 15) + 10);
const turn = (a, b) => ((b - a) % 360 + 540) % 360 - 180;      // the shorter way round, in degrees

/* ============ The cloud round the eye ====================================================================================== */
// A piece of cloud that is only there while you travel. It is marched in a small picture, stops at what stands in front of it, and is laid
// over the finished sky before the film tone. Its place is given apart from the eye's, so the land below can be changed inside it unseen.
const REACH = 3000;
function createTravelCloud({ renderer, sky, level }) {
  const u = v => ({ value: v }), quadOf = m => { const q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m); q.frustumCulled = false; return q; };
  const VS = 'varying vec2 vU; void main(){ vU=position.xy*.5+.5; gl_Position=vec4(position.xy,1.,1.); }';
  const U = { tVol: sky.dome.uniforms.tVol, tDepth: u(null), inv: u(new THREE.Matrix4()), at: u(new THREE.Vector3()), key: u(new THREE.Vector3()), keyCol: u(new THREE.Vector3()), up: u(new THREE.Vector3()), down: u(new THREE.Vector3()), amount: u(0), solid: u(0), frame: u(0) };
  const march = new THREE.ShaderMaterial({ uniforms: U, vertexShader: VS, depthTest: false, depthWrite: false, toneMapped: false, defines: { STEPS: level ? 22 : 14 }, fragmentShader: /* glsl */`precision highp float; precision highp sampler3D;
  varying vec2 vU; uniform sampler3D tVol; uniform highp sampler2D tDepth; uniform mat4 inv; uniform vec3 at, key, keyCol, up, down; uniform float amount, solid, frame;
  float body(vec3 p){ vec4 a=textureLod(tVol,p/2300.,0.), b=textureLod(tVol,p.zxy/610.+.37,0.); float n=a.r*.45+a.g*.35+a.b*.20, m=b.g*.6+b.b*.4;
    float under=smoothstep(-80.,520.,p.y+(n-.55)*1700.+(m-.5)*420.);          // ragged underside
    return under*mix(.07,1.,smoothstep(.42,.66,n*.5+m*.5)); }
  void main(){ vec4 q=inv*vec4(vU*2.-1.,1.,1.); vec3 rd=normalize(q.xyz/q.w); float z=texture2D(tDepth,vU).r, far=${REACH}.; if(z<.999999){ vec4 h=inv*vec4(vec3(vU,z)*2.-1.,1.); far=mix(min(far,length(h.xyz/h.w)),far,solid); }
    float j=fract(52.9829189*fract(dot(gl_FragCoord.xy+frame*5.588238,vec2(.06711056,.00583715)))), T=1., t0=0., c=dot(rd,key); vec3 L=vec3(0.);
    float glow=.55+1.9*pow(max(c,0.),6.)+.35*c;                                // the side towards the sun or the moon is the bright one
    for(int i=0;i<STEPS;i++){ float k=(float(i)+1.)/float(STEPS), t1=${REACH}.*k*k*(.35+.65*k); if(t0>=far||T<.004) break; float d=min(t1,far)-t0, t=t0+d*j; vec3 p=at+rd*t; float r=body(p)*amount;
      if(r>.002){ float s=body(p+key*170.), high=smoothstep(-300.,1500.,p.y), fold=mix(1.,.45,smoothstep(.0,.9,r)), lit=exp(-s*2.2)*mix(.42,1.,high), a=exp(-r*d/230.); vec3 S=keyCol*1.5*lit*glow+fold*mix(down,up,clamp(.35+.4*high+.35*(r-s)+.2*rd.y,0.,1.)); L+=T*(1.-a)*S; T*=a; }
      t0=t1; }
    vec3 deep=keyCol*.42*glow+mix(down,up,.55+.3*rd.y); L+=T*solid*deep; gl_FragColor=vec4(L,1.-T*(1.-solid)); }` });
  const lay = new THREE.ShaderMaterial({ uniforms: { t: u(null), px: u(new THREE.Vector2()) }, vertexShader: VS, depthTest: false, depthWrite: false, transparent: true, toneMapped: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
    fragmentShader: 'varying vec2 vU; uniform sampler2D t; uniform vec2 px; void main(){ vec4 c=vec4(0.); for(int i=0;i<4;i++) for(int k=0;k<4;k++) c+=texture2D(t,vU+(vec2(float(i),float(k))-1.5)*px); gl_FragColor=c/16.; if(gl_FragColor.a>.998) gl_FragColor.a=1.; }' });
  const flat = new THREE.Scene(), cam = new THREE.Camera(); flat.add(quadOf(march)); const sheet = quadOf(lay); sheet.renderOrder = 1e4; sheet.visible = false; sky.over.add(sheet); let rt = null; const M = new THREE.Matrix4(), N = new THREE.Matrix4(), col = { key: null, up: null, down: null };
  /** Colors follow the light slowly and as the eye sees them, so a new hour or a new weather at the other end doesn't flash inside the cloud. */
  const light = dt => { const e = sky.env, x = e.exposure || 1, K = e.keyColor, A = e.skyColor, H = e.horizonColor, G = e.groundColor, k = col.key ? 1 - exp(-dt * .9) : 1;
    const want = { key: [K.r, K.g, K.b].map(v => v * .20 * x), up: [A.r * .75 + H.r * .35, A.g * .75 + H.g * .35, A.b * .75 + H.b * .35].map((v, i) => (v + [K.r, K.g, K.b][i] * .045) * x), down: [G.r * .3 + H.r * .45, G.g * .3 + H.g * .45, G.b * .3 + H.b * .45].map(v => v * x) };
    { const g = min(1, 2 * Math.sqrt(sky.dome.glow?.here || 0)), t = [1, .62, .30], low = .075 * (1 - g) * (1 - ss(.10, .22, .2126 * want.up[0] + .7152 * want.up[1] + .0722 * want.up[2])); for (let i = 0; i < 3; i++) { want.down[i] += t[i] * .42 * g + low * [.55, .72, 1][i]; want.up[i] += t[i] * .24 * g + low * [.8, 1, 1.3][i]; } }      // never black: over the town its lamps light the cloud from below, elsewhere the moon and the stars do
    for (const n in want) { col[n] = want[n].map((v, i) => col[n] ? mix(col[n][i], v, k) : v); const u3 = n === 'key' ? U.keyCol : U[n]; u3.value.set(...col[n].map(v => v / x)); } U.key.value.copy(e.keyDir); };
  const before = sky.after; sky.after = (target, camera) => { before?.(target, camera); if (!sheet.visible) return; const w = Math.ceil(target.width / 4), h = Math.ceil(target.height / 4); if (!rt || rt.width !== w || rt.height !== h) { rt?.dispose(); rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: false }); }
    U.tDepth.value = target.depthTexture; M.copy(camera.matrixWorld).setPosition(0, 0, 0).premultiply(N.makeRotationY(api.around * rad)); U.inv.value.multiplyMatrices(M, camera.projectionMatrixInverse); U.frame.value = (U.frame.value + 1) % 8;
    const a = renderer.autoClear; renderer.autoClear = false; renderer.setRenderTarget(rt); renderer.render(flat, cam); renderer.setRenderTarget(target); renderer.autoClear = a; lay.uniforms.t.value = rt.texture; lay.uniforms.px.value.set(1 / w, 1 / h); };
  const api = { uniforms: U, /** degrees the camera is turned away from where the player looks, while nobody can see it */ around: 0,
    /** at: place inside the cloud in feet [east, depth, south]; amount 0..1; solid 0..1: 1 hides everything behind it for certain */
    set(dt, at, amount, solid) { sheet.visible = amount > .001; if (!sheet.visible) { col.key = null; return; } U.at.value.set(...at); U.amount.value = amount; U.solid.value = solid; light(dt); } };
  return api;
}

/* ============ The flight =================================================================================================== */
const DEEP = 1100, NEAR = 1500, KEYS = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyF', 'KeyQ', 'KeyC', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space']);
/**
 * me: the eye; ground(): height of what it stands on; roof(x, y): the highest thing there; aim(): puts the camera on the eye
 * year: the one shown; reload(year, at): start the page again in another year; wears(): { light, weather } now, dress(p): put them on
 * onLeave(): get out of what is being driven, returns what to do with it at the new place (it moves the eye to the seat) or null; onLand(p, tookOver, drive)
 *
 * The parts of a flight:  hop (short way, low, no cloud)  or  rise > in (until the new place is worked out) > swap > load (low, then high) > down.
 * If the year can't be changed in the running page: rise > in > again, and the next page goes on at load.
 */
function mountTravel({ renderer, scene, camera, sky, land, city, me, mods, year, level, ground, roof, aim, stick, reload, wears, dress, onLeave, onLand }) {
  const cloud = createTravelCloud({ renderer, sky, level }); let s = null, trip = 0, asked = false;
  addEventListener('keydown', e => { if (s && !e.repeat && KEYS.has(e.code) && e.target.tagName !== 'SELECT') asked = true; });
  const under = z => max(land.height(me.x, me.y) + clamp(sky.weather.now.low.base, 2600, 4000), z + 700);      // the cloud's underside: where the day's own clouds are, if they are neither very low nor very high
  /** The head turns by itself, on top of whatever the player does with the mouse. */
  const head = (yaw, pitch) => { s.dy += turn(s.yaw, me.yaw); s.dp = clamp(s.dp + me.pitch - s.pitch, -89 - pitch, 89 - pitch); s.hy = yaw; s.hp = pitch; me.yaw = s.yaw = (yaw + s.dy + 720) % 360; me.pitch = s.pitch = pitch + s.dp; };
  const ease = (yaw, pitch, dt, rate) => { const k = 1 - exp(-dt * rate); return [s.hy + turn(s.hy, yaw) * k, mix(s.hp, pitch, k)]; };
  /** Puts the eye where it stands at a place. Asked from a little above, so it finds the street and not the roof over it. */
  const spot = p => { const L = land.sample(p.x, p.y), z = p.z ?? 5.5; me.x = p.x; me.y = p.y; me.z = (L.d < 0 ? max(L.h, L.level) : L.h) + z + 9; return me.z = ground() + z; };
  /** What the place still has to fetch or build. */
  const waits = () => { const o = [], F = mods.trees?.forest?.stats; if (me.z - land.height(me.x, me.y) < 200) { if (mods.cover?.field?.lv?.some(l => l.work || l.anew || l.cx === null)) o.push('ground'); if (F?.pending) o.push('trees'); } for (const m of city?.mods || []) if (m.busy || m.stats?.loading || m.ready === false) o.push(m.group?.name || 'city'); return o; };
  /** Nothing but cloud is drawn, so the parts that build a little every frame may take more of it. */
  const hurry = () => { const t = performance.now(); for (const m of city?.mods || []) while (m.ready === false && performance.now() - t < 14) { const a = performance.now(); m.update(0, camera); if (performance.now() - a < .4) break; } };
  const field = at => { const c = mods.cover; if (c?.field) c.field.stay = at && { x: at.x, y: at.y }; };      // the ground round the landing stays ready while the eye is up
  /** The one way of loading: a promise of a function that switches over in one frame; null: this can't be done in the running page. */
  const ready = p => mods.change?.ready ? mods.change.ready(p) : p.year && p.year !== year ? null : (async () => { const C = mods.cover; let go = await C?.prepare?.(p.x, p.y); return async () => { for (let i = 0; go && !go() && i < 3; i++) go = await C.prepare(p.x, p.y); }; })();
  const start = (p, phase) => { asked = false; const d = hypot(p.x - me.x, p.y - me.y); return { id: ++trip, p: { yaw: 0, pitch: 0, ...p }, phase, t: 0, x: me.x, y: me.y, z: me.z, yaw: me.yaw, pitch: me.pitch, yaw0: me.yaw, pitch0: me.pitch, hy: me.yaw, hp: me.pitch, dy: 0, dp: 0, d, way: d > 1 ? Math.atan2(p.x - me.x, p.y - me.y) / rad : me.yaw, air: s?.air, v: s?.v || 0, amount: s?.amount || 0, drive: s?.drive || null, ready: false, quiet: 0, shown: 0, high: false, kept: [] }; };
  const flying = on => document.body.classList.toggle('flying', on);      // the hint and the dot step aside (css)
  const end = took => { const o = s; s = null; flying(false); field(null); cloud.around = 0; cloud.set(0, null, 0, 0); if (!took) { me.x = o.p.x; me.y = o.p.y; me.z = o.end; } me.vx = me.vy = me.vz = me.bob = 0; onLand(o.p, took, o.drive); };
  const above = k => { const r = 1 - soft(k), w = 1500 * r * r, a = s.p.yaw * rad; me.x = s.p.x - sin(a) * w; me.y = s.p.y - cos(a) * w; me.z = s.end + s.h * r; };      // the way down: from behind, forward into the view

  const phases = {
    hop(o, dt) { const p = o.p, k = clamp(o.t / o.T), e = soft(k), up = sin(PI * k) ** .7, z = mix(o.z, o.end, e); me.x = mix(o.x, p.x, e); me.y = mix(o.y, p.y, e); me.z = z + max(0, o.top - z) * up; head(o.yaw0 + turn(o.yaw0, p.yaw) * e, mix(o.pitch0, p.pitch, e) - 14 * up * (1 - e)); return k >= 1; },
    rise(o, dt) { const k = clamp(o.t / o.T), h = (o.up + DEEP) * soft(k), w = min(o.d * .3, 1700) * min(1, h / o.up) ** 2, a = o.way * rad, z = me.z; me.x = o.x + sin(a) * w; me.y = o.y + cos(a) * w; me.z = o.z + h; if (dt) o.v = (me.z - z) / dt;
      o.air[0] += sin(a) * 60 * k * dt; o.air[2] -= cos(a) * 60 * k * dt; o.air[1] = me.z - o.base; o.amount = max(o.amount, ss(1.5, 5, o.t)); head(o.yaw0 + turn(o.yaw0, o.way) * ss(.1, .6, k), mix(mix(o.pitch0, -44, ss(.08, .4, k)), -4, ss(.66, .95, k))); if (o.air[1] > 950) { o.phase = 'in'; o.t = 0; } },
    /** Floating on inside, turning to the way it will come down. */
    float(o, dt) { o.v = mix(o.v, 25, 1 - exp(-dt * .8)); const a = o.hy * rad; o.air[0] += sin(a) * 170 * dt; o.air[2] -= cos(a) * 170 * dt; o.air[1] = mix(o.air[1] + o.v * dt, DEEP, 1 - exp(-dt * .25)); o.amount = 1; head(...ease(o.p.yaw, -4 + 3 * sin(o.air[0] / 300), dt, .5)); },
    in(o, dt) { phases.float(o, dt); if (!o.ready || o.t < 1.5) return; if (o.again) { if (o.kept.length < 3) { if (o.t > (o.next || 0)) { o.next = o.t + .9; o.take = true; } } else { o.phase = 'again'; keepCloud(o.kept, { p: { ...wears(), ...o.p }, air: o.air }); reload(o.p.year, [o.p.x, o.p.y, o.p.z ?? 5.5, o.p.yaw, o.p.pitch]); } return; }
      o.phase = 'swap'; o.end = spot(o.p); dress(o.p); aim(); Promise.resolve().then(() => o.arrive?.()).catch(e => { console.warn('travel:', e); mods.cover?.refresh?.(); }).then(() => { if (s === o) phases.arrived(o); }); },
    swap(o, dt) { phases.float(o, dt); }, again(o, dt) { phases.float(o, dt); },
    /** Finds the place to stand, or parks the car there and takes the driver's view as the place. Asked again once the streets are loaded. */
    stand(o) { const p = o.to ||= o.p; o.end = spot(o.p = p); if (!o.drive) return; const { yaw, pitch } = me; me.yaw = p.yaw; try { o.drive(); o.p = { ...p, x: me.x, y: me.y, yaw: me.yaw, pitch: me.pitch }; o.end = me.z; } catch (e) { console.warn('travel:', e); o.drive = null; o.end = spot(p); } me.yaw = yaw; me.pitch = pitch; },
    arrived(o) { phases.stand(o); o.phase = 'load'; o.t = o.quiet = 0; field(null); },
    /** Everything is made ready twice: as it is on the ground, then as it is from the air. Drawn a few times behind the cloud, all round, so that nothing has to be sent to the graphics card once it can be seen. */
    load(o, dt) { phases.float(o, dt); if (!cloud.around) hurry(); o.quiet = waits().length ? 0 : o.quiet + 1; if (o.quiet > 6 || o.t > 20) { o.shown++; cloud.around = o.shown % 5 * 72; } if (o.shown < 12) return; o.quiet = o.shown = o.t = 0; cloud.around = 0;
      if (!o.high) { phases.stand(o); o.high = true; field({ x: o.p.x, y: o.p.y }); o.base = under(o.end); o.h = o.base + o.air[1] - o.end; above(0); } else { o.phase = 'down'; o.base = o.end + o.h - o.air[1]; o.T = clamp(17 * Math.sqrt(o.h / 5000), 9, 18); } },
    down(o, dt) { const k = clamp(o.t / o.T), a = o.p.yaw * rad, p = o.p; above(k); o.air[0] += sin(a) * 90 * (1 - k) * dt; o.air[2] -= cos(a) * 90 * (1 - k) * dt; o.air[1] = me.z - o.base; o.amount = 1 - ss(.55, .9, k); const q = mix(min(p.pitch, -44), p.pitch, ss(.45, .97, k)), [y, t] = ease(p.yaw, q, dt, 1.2), e = ss(.4, .95, k); head(y + turn(y, p.yaw) * e, mix(t, q, e)); return k >= 1; } };

  const api = { cloud, waits, get on() { return !!s; }, get phase() { return s?.phase || ''; }, get state() { return s; }, /** degrees to turn the camera on, while a place is drawn unseen */ get around() { return cloud.around; }, /** false: only cloud can be seen, the land needs no drawing */ get seen() { return !s || !/in|swap|again|load/.test(s.phase) || s.phase === 'load' && s.shown > 0; },
    /** p: { x, y, z (feet above ground), yaw, pitch, year, weather, light } */
    go(p) { const drive = s ? s.drive : onLeave(), far = hypot(p.x - me.x, p.y - me.y) > NEAR || !!p.year && p.year !== year, was = s; field(null); cloud.around = 0; s = start(p, far ? 'rise' : 'hop'); s.drive = drive; me.fly = true; flying(true);
      if (!far) { let top = me.z; for (let i = 1; i < 14; i++) top = max(top, roof(mix(me.x, p.x, i / 14), mix(me.y, p.y, i / 14)) + 40); s.top = top + min(60, s.d * .15); const { x, y, z } = me; s.end = spot(p); Object.assign(me, { x, y, z }); s.T = clamp(2.2 + s.d / 260 + (s.top - min(z, s.end)) / 260, 2.4, 11); dress(p); return; }
      s.base = under(me.z); s.up = s.base - me.z; s.T = clamp(17 * Math.sqrt((s.up + DEEP) / 5000), 9, 18); if (was?.air?.[1] > 350) { s.phase = 'in'; s.air = was.air; } /* another place chosen inside the cloud: stay in it */ else s.air = [was?.air?.[0] ?? me.x % 9000, -s.up, was?.air?.[2] ?? -me.y % 9000];
      const o = s; Promise.resolve(ready(o.p)).catch(e => { console.warn('travel:', e); return () => mods.cover?.refresh?.(); }).then(a => { o.arrive = a; o.again = a === null; o.ready = true; }); },
    /** The page has just started again inside the cloud: go on from there. */
    begin({ p, air }) { spot(p); s = start(p, 'load'); s.air = air; s.v = 25; s.amount = 1; s.hy = s.yaw = me.yaw = s.p.yaw; s.hp = s.pitch = me.pitch = -4; me.fly = true; s.end = me.z; dress(p); flying(true); },
    /** Something the ground stands on has changed: wait until it is quiet again. */ stir() { if (s) s.quiet = 0; },
    /** Once a frame, instead of walking, before the picture is drawn. */
    step(dt) { const o = s; o.t += dt; if (stick && hypot(stick.x, stick.y) > .5) asked = true; if (asked) { asked = false; if (o.phase === 'hop' || /rise|down/.test(o.phase) && o.air[1] < 100) return end(true); }      // a movement key takes over, as soon as there is something to see
      if (phases[o.phase](o, dt)) return end(false); if (o.phase !== 'hop') cloud.set(dt, o.air, o.amount, /rise|down/.test(o.phase) ? ss(350, 900, o.air[1]) : 1); },
    /** After the picture is drawn: keeps three of them for a page that has to start again. */
    drawn() { if (!s?.take) return; s.take = false; const w = renderer.domElement, c = document.createElement('canvas'); c.width = 640; c.height = Math.round(640 * w.height / w.width); c.getContext('2d').drawImage(w, 0, 0, c.width, c.height); s.kept.push(c.toDataURL('image/jpeg', .8)); } };
  return api;
}

/* ============ A cloud over a page that starts again ======================================================================== */
// Some years still need the whole page to start again. The last pictures from inside the cloud are kept for the next page, which
// shows them drifting past until its own cloud is there. The line in index.html paints the first of them before anything else loads.
const keepCloud = (pictures, state) => { try { sessionStorage.setItem('cloud', pictures[0]); sessionStorage.setItem('cloud-more', JSON.stringify({ pictures, state })); } catch { /* no storage: the plain start */ } };
/** At the very start of a page: null, or { state, off() } while the kept cloud drifts by. */
function cloudAgain() { let k = null; try { if (sessionStorage.getItem('cloud')) k = JSON.parse(sessionStorage.getItem('cloud-more')); sessionStorage.removeItem('cloud'); sessionStorage.removeItem('cloud-more'); } catch { /* none kept */ } if (!k) return null;
  const root = document.documentElement, box = document.createElement('div'), n = k.pictures.length, T = 5 * n; root.classList.add('in-cloud'); box.id = 'cloud';
  k.pictures.forEach((p, i) => { const d = document.createElement('div'); d.style.cssText = `background-image:url(${p});animation-duration:${T}s;animation-delay:${-T + i * 5 - 2.5}s`; box.append(d); }); document.body.append(box);
  return { state: k.state, off() { box.style.opacity = 0; root.style.background = ''; setTimeout(() => { box.remove(); root.classList.remove('in-cloud'); }, 1500); } }; }

export { mountTravel, cloudAgain };

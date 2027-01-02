// Mouse look and the menu. Fingers are in js/touch.js.
// Sections (search for the name): Menu and thumb stick | Mouse look

/* ============ Menu and thumb stick ========================================================================================== */
// The page's own menus and thumb stick. A phone's app may not open the system's list for a <select>, or may take a drag away for itself; these need nothing but plain touches.
/** Each select in the bar stays as it is, hidden, and still answers with value and onchange. A button in its place opens a list of our own. Options with data-group are shown under that heading. */
function menus(bar, { ids = null } = {}) {
  const css = document.createElement('style'); css.textContent = `.pick{max-width:min(340px,calc(100vw - 24px));white-space:nowrap;overflow:hidden;text-overflow:ellipsis;text-align:left}.pick::after{content:" \\25BE";opacity:.8}
#menu{position:fixed;inset:0;z-index:60;background:#0006;display:grid;place-items:start center;touch-action:none}#menu>div{margin:8px;width:min(460px,calc(100vw - 16px));max-height:calc(100% - 16px);box-sizing:border-box;overflow-y:auto;overscroll-behavior:contain;-webkit-overflow-scrolling:touch;touch-action:pan-y;background:#1d2a2ef5;border:1px solid #ffffff40;border-radius:12px;padding:6px 0 12px}
#menu h4{margin:14px 16px 4px;font-size:13px;font-weight:600;color:#ffd58a}#menu button{display:block;width:100%;min-height:46px;padding:10px 16px;border:0;border-radius:0;background:none;text-align:left;font:inherit;color:#fff;touch-action:pan-y}#menu button:hover,#menu button:active{background:#ffffff1c}#menu button.now{color:#ffd58a}#menu header{position:sticky;top:-6px;background:#1d2a2e;display:flex;align-items:center;justify-content:space-between;padding:4px 6px 4px 16px;font-weight:600}#menu header button{width:auto;font-size:20px;line-height:1}`; document.head.append(css);
  const all = []; let open = null; const shut = () => { open?.remove(); open = null; };
  for (const s of bar.querySelectorAll('select')) { if (ids && !ids.includes(s.id)) continue; const b = document.createElement('button'); b.type = 'button'; b.className = 'pick'; b.setAttribute('aria-label', s.getAttribute('aria-label') || ''); b.setAttribute('aria-haspopup', 'listbox'); b.dataset.for = s.id; s.style.display = 'none'; s.before(b);
    const name = () => { const t = s.selectedOptions[0]?.textContent || s.options[0]?.textContent || ''; if (b.textContent !== t) b.textContent = t; b.hidden = s.hidden; }; all.push(name); name();
    b.onclick = () => { shut(); b.blur(); open = document.createElement('div'); open.id = 'menu'; const box = document.createElement('div'); box.setAttribute('role', 'listbox'); const head = document.createElement('header'), x = document.createElement('button'); head.textContent = s.getAttribute('aria-label') || ''; x.textContent = '×'; x.setAttribute('aria-label', 'Close'); x.onclick = shut; head.append(x); box.append(head); let group = null, now = null;
      for (const o of s.options) { if (s.id === 'place' && o.value === '') continue; const g = o.dataset.group || ''; if (g && g !== group) { const h = document.createElement('h4'); h.textContent = g; box.append(h); } group = g; const e = document.createElement('button'); e.type = 'button'; e.setAttribute('role', 'option'); e.textContent = o.textContent; if (o.value === s.value && s.value !== '') { e.className = 'now'; now = e; } e.onclick = () => { shut(); s.value = o.value; s.dispatchEvent(new Event('change', { bubbles: true })); name(); }; box.append(e); }
      open.append(box); open.addEventListener('click', e => { if (e.target === open) shut(); }); document.body.append(open); now?.scrollIntoView({ block: 'center' }); }; }
  addEventListener('keydown', e => { if (e.code === 'Escape') shut(); });
  /** after something else changed a value or a list */ return { refresh() { for (const f of all) f(); }, close: shut, get open() { return !!open; } };
}
/** A round stick under one thumb: out.x right, out.y down, -1..1. Touches are kept from the page and the app round it, so a drag is never taken for a scroll or a swipe. */
function thumb(el, knob, out) {
  let id = null; const set = (x, y) => { out.x = x; out.y = y; knob.style.transform = x || y ? `translate(${x * 36}px,${y * 36}px)` : ''; }, at = p => { const r = el.getBoundingClientRect(), a = (p.clientX - r.left - r.width / 2) / (r.width * .42), b = (p.clientY - r.top - r.height / 2) / (r.height * .42), l = Math.max(1, Math.hypot(a, b)); set(a / l, b / l); }, off = () => { id = null; set(0, 0); };
  const mine = e => [...e.changedTouches].find(t => t.identifier === id), hard = { passive: false }; let touch = false;
  el.addEventListener('touchstart', e => { e.preventDefault(); touch = true; if (id === null) { const t = e.changedTouches[0]; id = t.identifier; at(t); } }, hard); el.addEventListener('touchmove', e => { e.preventDefault(); const t = mine(e); if (t) at(t); }, hard); for (const k of ['touchend', 'touchcancel']) el.addEventListener(k, e => { e.preventDefault(); if (mine(e)) off(); }, hard);
  el.addEventListener('pointerdown', e => { if (touch || e.pointerType === 'touch') return; id = 'p' + e.pointerId; try { el.setPointerCapture(e.pointerId); } catch { /* gone already */ } at(e); }); el.addEventListener('pointermove', e => { if (id === 'p' + e.pointerId) at(e); }); for (const k of ['pointerup', 'pointercancel']) el.addEventListener(k, e => { if (id === 'p' + e.pointerId) off(); });
  addEventListener('blur', off); document.addEventListener('visibilitychange', () => { if (document.hidden) off(); });
}

/* ============ Mouse look ==================================================================================================== */
// Looking around. With a mouse: moving it turns your head, no button to press, a dot marks the middle of the picture. A click or a movement key hands the
// mouse to the game completely; until then, or where a page isn't allowed to have it, the game follows the pointer and keeps turning when it nears an edge.
// Esc gives the mouse back and opens the menu, where all this can be switched off; then you click and drag. A finger always drags.
const CHOICES = { normal: 'Mouse look: on', slow: 'Mouse look: on, slower', fast: 'Mouse look: on, faster', off: 'Mouse look: off, click and drag' }, SPEED = { slow: .055, normal: .1, fast: .18 }, DRAG = .18;
const MOVES = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'ShiftLeft', 'KeyF', 'KeyE']);
const EDGE = { x: .62, y: .7, right: 150, up: 70 };      // from here to the rim of the picture (1) the view keeps turning, at most this many degrees a second
const store = { get: () => { try { return localStorage.mouseLook; } catch { return null; } }, set: v => { try { localStorage.mouseLook = v; } catch { /* private window */ } } };

/** me: { yaw, pitch } in degrees, turned here. select: the setting. dot, hint: elements. onEscape: the player asked for the mouse back */
function createLook({ canvas, me, select, dot, hint, onEscape }) {
  let choice = CHOICES[store.get()] ? store.get() : 'normal', drag = null, finger = matchMedia('(pointer:coarse)').matches, given = false, asking = -1e4, refused = 0, paused = false, freed = -1e4;
  select.innerHTML = Object.entries(CHOICES).map(([v, t]) => `<option value="${v}">${t}</option>`).join(''); select.value = choice;
  const held = () => document.pointerLockElement === canvas, wanted = () => choice !== 'off' && !finger;
  const turn = (right, up) => { me.yaw = (me.yaw + right + 360) % 360; me.pitch = Math.max(-88, Math.min(88, me.pitch + up)); };
  const show = () => { const on = wanted() && !paused; dot.hidden = !on; canvas.classList.toggle('look', on); canvas.classList.toggle('drag', !wanted()); hint.textContent = wanted() ? 'Move the mouse to look, Esc opens the menu.' : 'Drag to look.'; };
  /** take the mouse; browsers allow it only right after a click or a key */
  const ask = () => { if (!wanted() || paused || held() || !canvas.requestPointerLock || performance.now() - asking < 400) return; asking = performance.now(); try { canvas.requestPointerLock()?.catch?.(() => { /* pointerlockerror tells it */ }); } catch { /* the same */ } };
  const take = () => { paused = false; show(); ask(); }, free = () => { paused = true; at = null; show(); if (held()) { given = true; document.exitPointerLock(); } };
  document.addEventListener('pointerlockchange', () => { asking = -1e4; at = null; if (held()) { drag = null; refused = 0; given = false; } else { freed = performance.now(); if (!given && document.hasFocus()) onEscape?.(); given = false; } show(); });
  document.addEventListener('pointerlockerror', () => { asking = -1e4; refused++; });      // right after Esc a browser says no for a second, some pages always do; following the pointer works meanwhile

  // the mouse belongs to the game
  document.addEventListener('mousemove', e => { if (!held() || Math.abs(e.movementX) > 700 || Math.abs(e.movementY) > 700) return; const k = SPEED[choice] || SPEED.normal; turn(e.movementX * k, -e.movementY * k); });      // some browsers report a wild jump now and then

  // the game follows the pointer. at: where it is, -1 to 1; inner: it has been in the middle since it came in, so that resting at a rim on the way in turns nothing
  let at = null, turning = false;
  const past = (v, from) => Math.sign(v) * Math.max(0, (Math.abs(v) - from) / (1 - from));
  const spin = last => requestAnimationFrame(now => { if (!at?.inner || held() || !wanted() || paused) { turning = false; return; } const r = past(at.x, EDGE.x), u = past(at.y, EDGE.y); if (!r && !u) { turning = false; return; } const dt = Math.min(.1, (now - last) / 1000), k = (SPEED[choice] || SPEED.normal) / SPEED.normal; if (dt > 0) turn(r * EDGE.right * k * dt, -u * EDGE.up * k * dt); spin(now); });
  canvas.addEventListener('mousemove', e => {
    if (held() || !wanted() || paused) return; const x = e.clientX, y = e.clientY, k = SPEED[choice] || SPEED.normal, was = at;
    at = { px: x, py: y, x: x / innerWidth * 2 - 1, y: y / innerHeight * 2 - 1, inner: was?.inner }; at.inner ||= Math.abs(at.x) < EDGE.x && Math.abs(at.y) < EDGE.y; if (!was) return;
    turn((x - was.px) * k, (was.py - y) * k); if (!turning && at.inner && (past(at.x, EDGE.x) || past(at.y, EDGE.y))) { turning = true; spin(performance.now()); } });
  canvas.addEventListener('mouseleave', () => { at = null; }); addEventListener('blur', () => { at = null; });

  // dragging: a finger, or the setting
  const kind = e => { const f = e.pointerType === 'touch'; if (f !== finger) { finger = f; show(); } }; addEventListener('pointerdown', kind, true); addEventListener('pointermove', kind, true);
  canvas.addEventListener('pointerdown', e => { document.activeElement?.blur(); if (wanted() || drag || e.pointerType === 'touch') return; /* fingers: js/touch.js */ drag = { id: e.pointerId, x: e.clientX, y: e.clientY }; try { canvas.setPointerCapture(e.pointerId); } catch { /* gone already */ } });
  canvas.addEventListener('pointermove', e => { if (drag?.id !== e.pointerId || held()) return; turn((drag.x - e.clientX) * DRAG, (e.clientY - drag.y) * DRAG); drag.x = e.clientX; drag.y = e.clientY; });
  for (const k of ['pointerup', 'pointercancel']) canvas.addEventListener(k, e => { if (drag?.id === e.pointerId) drag = null; });

  for (const k of ['mousedown', 'click']) canvas.addEventListener(k, ask);
  addEventListener('keydown', e => { if (e.repeat || e.target.tagName === 'SELECT') return; if (MOVES.has(e.code)) { if (refused < 3) ask(); } else if (e.code === 'Escape' && !held() && performance.now() - freed > 300) onEscape?.(); });
  select.onchange = () => { choice = select.value; store.set(choice); refused = 0; show(); select.blur(); };
  show(); return { take, free, get held() { return held(); } };
}

export { createLook, menus, thumb };

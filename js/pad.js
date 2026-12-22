'use strict';
// Controller and touch controls. Both feed the game the way the keyboard and mouse do: held keys and one-off
// presses go out as key events, looking and firing go straight into G.input.

const pad = (() => {
  const P = { active: false, el: null };
  const key = (code, down) => window.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code }));
  const held = {};
  const hold = (code, on) => { if (!!held[code] !== !!on) { held[code] = !!on; key(code, !!on); } };
  const tap = code => { key(code, true); key(code, false); };
  const click = id => { const b = document.getElementById(id); if (b && !b.disabled && b.offsetParent) b.click(); };

  // ---- controller (standard layout: Xbox, PlayStation and the like) -------------------------------------------
  // Buttons that act once when pressed: [button, key]. X reload, Y use, LB skill 1, RB skill 2, Back skill tree,
  // right stick shove, d-pad up ultimate, d-pad down skill 3.
  const TAPS = [[2, 'KeyR'], [3, 'KeyE'], [4, 'Digit1'], [5, 'Digit2'], [8, 'KeyL'], [11, 'KeyV'], [12, 'Digit4'], [13, 'Digit3']];
  let was = [];

  function gamepad(dt) {
    const gp = Array.from(navigator.getGamepads ? navigator.getGamepads() : []).find(g => g && g.mapping === 'standard');
    if (!gp) return;
    const b = i => !!(gp.buttons[i] && gp.buttons[i].pressed), hit = i => b(i) && !was[i], dz = v => Math.abs(v) < 0.18 ? 0 : v;
    const lx = dz(gp.axes[0]), ly = dz(gp.axes[1]), rx = dz(gp.axes[2]), ry = dz(gp.axes[3]), inp = G.input;
    if (lx || ly || rx || ry || gp.buttons.some(x => x.pressed)) P.active = true;
    if (G.state === 'playing') {
      // Left stick moves (pushed all the way: sprint), right stick looks, A jumps, B crouches or slides.
      hold('KeyW', ly < -0.35); hold('KeyS', ly > 0.35); hold('KeyA', lx < -0.35); hold('KeyD', lx > 0.35);
      hold('ShiftLeft', ly < -0.9 || b(10)); hold('Space', b(0)); hold('KeyC', b(1));
      inp.dx += rx * Math.abs(rx) * 1100 * dt; inp.dy += ry * Math.abs(ry) * 800 * dt;
      if (b(7) !== !!was[7]) inp.fire = b(7);   // right trigger fires, left trigger aims; written only on a change,
      if (b(6) !== !!was[6]) inp.ads = b(6);    // so a mouse in the other hand keeps working
      for (const [i, code] of TAPS) if (hit(i)) tap(code);
      if (hit(14)) weapons.cycle(-1);
      if (hit(15)) weapons.cycle(1);
      if (hit(9)) tap('KeyP');
      // Aim assist: while aiming or firing, the view drifts toward the nearest of the dead close to the crosshair.
      if (b(6) || b(7)) {
        const p = player;
        let best = null, off = 0.14;
        for (const e of enemies.list) {
          if (e.dead || e.dist > 45) continue;
          const want = Math.atan2(p.pos.x - e.pos.x, p.pos.z - e.pos.z), d = Math.atan2(Math.sin(want - p.yaw), Math.cos(want - p.yaw));
          if (Math.abs(d) < off) { off = Math.abs(d); best = d; }
        }
        if (best !== null) p.yaw += best * Math.min(1, dt * 5);
      }
    } else {
      for (const code in held) hold(code, false);
      if ((G.state === 'trader' || G.state === 'tree') && (hit(1) || hit(9))) tap('Escape');   // B or Start closes a screen
      else if (hit(0) || hit(9)) click({ menu: 'btn-start', paused: 'btn-resume', dead: 'btn-retry', won: 'btn-again' }[G.state]);
    }
    was = gp.buttons.map(x => x.pressed);
  }

  // ---- touch: a stick under the left thumb, drag anywhere else to look, and round buttons --------------------
  // [label, action]: a key code (held while the finger is down), or fire, or next weapon.
  const BTNS = [['FIRE', 'fire'], ['JUMP', 'Space'], ['SLIDE', 'KeyC'], ['RELOAD', 'KeyR'], ['USE', 'KeyE'], ['1', 'Digit1'], ['2', 'Digit2'], ['3', 'Digit3'], ['ULT', 'Digit4'], ['TREE', 'KeyL'], ['GUN', 'next'], ['II', 'KeyP']];

  function touchUI() {
    if (P.el) return;
    G.touch = G.noLock = true;   // no pointer to lock on a phone
    const el = P.el = document.createElement('div');
    el.id = 'touch'; el.hidden = true;
    el.innerHTML = '<div id="t-stick"><i></i></div>' + BTNS.map(([label, act]) => `<button type="button" data-act="${act}" class="t-${act}">${label}</button>`).join('');
    document.body.appendChild(el);
    const stick = el.firstChild, knob = stick.firstChild, looks = new Map(), inp = G.input;   // looks: touch id -> last position
    let moveId = null, ox = 0, oy = 0;
    const act = (name, down) => {
      if (name === 'fire') inp.fire = down;
      else if (name === 'next') { if (down) weapons.cycle(1); }
      else key(name, down);
    };
    const move = (x, y) => {
      const dx = clamp((x - ox) / 50, -1, 1), dy = clamp((y - oy) / 50, -1, 1);
      hold('KeyW', dy < -0.3); hold('KeyS', dy > 0.3); hold('KeyA', dx < -0.3); hold('KeyD', dx > 0.3); hold('ShiftLeft', dy < -0.95);
      knob.style.transform = `translate(${dx * 34}px, ${dy * 34}px)`;
    };
    el.addEventListener('touchstart', e => {
      e.preventDefault();   // also stops the browser from sending made-up mouse events
      for (const t of e.changedTouches) {
        const name = t.target.dataset.act;
        if (name) { act(name, true); t.target.dataset.id = t.identifier; if (name !== 'fire') continue; }
        if (!name && t.clientX < innerWidth * 0.42 && moveId === null) {
          moveId = t.identifier; ox = t.clientX; oy = t.clientY;
          stick.style.left = ox - 55 + 'px'; stick.style.top = oy - 55 + 'px'; stick.style.bottom = 'auto';
        } else looks.set(t.identifier, [t.clientX, t.clientY]);   // the firing thumb can still drag the view
      }
    }, { passive: false });
    el.addEventListener('touchmove', e => {
      e.preventDefault();
      for (const t of e.changedTouches) {
        if (t.identifier === moveId) move(t.clientX, t.clientY);
        const l = looks.get(t.identifier);
        if (l) { inp.dx += (t.clientX - l[0]) * 2.4; inp.dy += (t.clientY - l[1]) * 2.4; l[0] = t.clientX; l[1] = t.clientY; }
      }
    }, { passive: false });
    const end = e => {
      for (const t of e.changedTouches) {
        if (t.identifier === moveId) { moveId = null; move(ox, oy); }
        looks.delete(t.identifier);
        for (const b of el.querySelectorAll('button')) if (b.dataset.id === String(t.identifier)) { act(b.dataset.act, false); delete b.dataset.id; }
      }
    };
    el.addEventListener('touchend', end); el.addEventListener('touchcancel', end);
  }

  addEventListener('touchstart', touchUI, { once: true, passive: true });

  P.update = dt => {
    gamepad(dt);
    if (P.el) P.el.hidden = G.state !== 'playing';
  };
  P.touchUI = touchUI;   // for tests

  return P;
})();

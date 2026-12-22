'use strict';
// Agents: each has two abilities on a cooldown (Q, E) and an ultimate (X) that kills charge up.
// Every ability has four levels. Skill points (one to start, one per wave survived, one per event won) buy levels
// between waves: nine are needed to max all three, so a run has to choose.
// Each level makes the ability stronger and quicker to recharge, and levels 3 and 4 add a new effect.

const abilities = (() => {
  // Each slot: [name, cooldown in seconds (or kills needed for the ultimate), function, what levels 2, 3 and 4 add].
  const AGENTS = {
    surge: {
      name: 'SURGE', blurb: 'Mobility: dash through the crowd, stun it, then overdrive your guns.',
      q: ['Dash', 6, dash, ['Longer, hits harder', 'Leaves a trail of lightning', 'Ends in a stunning burst', 'Mastery: it casts a second time on its own']],
      e: ['Shockwave', 13, shockwave, ['Wider, hits harder', 'A second wave follows', 'The stunned take +50% damage', 'Mastery: it casts a second time on its own']],
      x: ['Overdrive', 60, overdrive, ['Lasts longer', 'Your shots hit 50% harder', 'Every kill heals you', 'Mastery: lasts 60% longer']],
    },
    cinder: {
      name: 'CINDER', blurb: 'Area denial: a burning line, firebombs, and a firestorm around you.',
      q: ['Fire Line', 15, fireLine, ['Longer and hotter', 'Three lines side by side', 'Holds them in the flames', 'Mastery: it casts a second time on its own']],
      e: ['Firebomb', 10, firebomb, ['Bigger blast', 'Scatters four bomblets', 'Napalm: burns twice as long', 'Mastery: it casts a second time on its own']],
      x: ['Firestorm', 75, firestorm, ['A fourth, wider ring', 'A second storm follows', 'Every ring keeps burning', 'Mastery: it casts a second time on its own']],
    },
    bulwark: {
      name: 'BULWARK', blurb: 'Hold the line: a sentry gun, field dressing, and a bombardment.',
      q: ['Sentry', 22, sentry, ['Lasts longer, hits harder', 'Fires rockets as well', 'A second sentry', 'Mastery: lasts 60% longer']],
      e: ['Field Dressing', 18, dressing, ['Heals more, more armour', 'Throws the crowd back', 'Briefly untouchable, magazine refilled', 'Mastery: lasts 60% longer']],
      x: ['Bombardment', 80, bombardment, ['More shells, heavier', 'Three lines of shells', 'Leaves the ground burning', 'Mastery: it casts a second time on its own']],
    },
    wraith: {
      name: 'WRAITH', blurb: 'Trickery: vanish from the horde, lead it to a decoy, crush it in a singularity.',
      q: ['Vanish', 16, vanish, ['Lasts longer', 'Leaves a decoy behind', 'Reappear with a stunning burst', 'Mastery: lasts 60% longer']],
      e: ['Decoy', 14, decoy, ['Bigger blast', 'Blows up twice', 'Drags them in before it blows', 'Mastery: it casts a second time on its own']],
      x: ['Singularity', 70, singularity, ['Wider, heavier collapse', 'Grinds what it holds', 'An aftershock ring', 'Mastery: it casts a second time on its own']],
    },
    tempest: {
      name: 'TEMPEST', blurb: 'Control: freeze everything near you, chain lightning through the crowd, call a storm.',
      q: ['Flash Freeze', 15, freeze, ['Wider and longer', 'The frozen shatter when killed', 'Hurts, and leaves a field of ice', 'Mastery: it casts a second time on its own']],
      e: ['Chain Lightning', 9, chain, ['More targets, hits harder', 'Stuns what it strikes', 'Strikes twice', 'Mastery: it casts a second time on its own']],
      x: ['Storm', 80, storm, ['Lasts longer', 'Strikes faster', 'Every strike leaves a stunning field', 'Mastery: lasts 60% longer']],
    },
  };
  // The second choice for Q and E, picked per agent on the title screen. Same level rules as the first.
  const GEN = ['Stronger', 'Wider reach', 'Stronger still, recharges faster', 'Mastery: it casts a second time on its own'];
  const ALT = {
    surge: { q: ['Blink Strike', 9, blink, GEN], e: ['Tether', 15, tether, GEN] },
    cinder: { q: ['Fire Ring', 16, fireRing, GEN], e: ['Flare', 12, flare, GEN] },
    bulwark: { q: ['Bulwark', 20, bulwarkBars, GEN], e: ['Ammo Cache', 28, ammoCache, GEN] },
    wraith: { q: ['Shadow Step', 9, shadowStep, GEN], e: ['Mark', 12, mark, GEN] },
    tempest: { q: ['Gale', 11, gale, GEN], e: ['Ball Lightning', 14, orb, GEN] },
  };

  // Upgrade cards between waves change these (see the UPGRADES list in main.js).
  const MODS = { dashCd: 1, shock: 1, fireT: 1, fireDps: 1, sentries: 1, heal: 1, vanish: 0, decoy: 1, freeze: 0, chain: 1, ultGain: 1 };
  const MAXLV = 5;

  const A = {
    AGENTS, MAXLV, agent: 'surge', cd: { q: 0, e: 0 }, cdMult: 1, ult: 0,
    ALT, pick: { q: 0, e: 0 },   // 0 = the agent's first ability in that slot, 1 = the second choice
    orbs: [],
    lv: { q: 1, e: 1, x: 1 },   // level of each ability this run
    sp: 1,                      // skill points to spend
    over: 0,          // seconds of Overdrive left
    overBoost: 1,     // damage multiplier while Overdrive runs
    overHeal: 0,      // health per kill while Overdrive runs
    iframes: 0,       // seconds of invulnerability left (dash, second wind)
    healT: 0, zones: [], sentries: [], queue: [],
    mod: Object.assign({}, MODS),
    hidden: 0,        // seconds the horde cannot see the player (Vanish)
    lure: null,       // decoy the horde walks to: { x, z, t, mesh, ... }
    pull: null,       // singularity dragging the horde in: { x, z, r, t, boom, mesh }
    shatter: false,   // frozen enemies burst when killed
    stormT: 0,
  };
  let scene = null, stormAcc = 0, wasHidden = false;
  const DISC = new THREE.CircleGeometry(1, 18), BOX = new THREE.BoxGeometry(1, 1, 1), ICO = new THREE.IcosahedronGeometry(1, 0);
  const glow = color => new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.45, blending: THREE.AdditiveBlending, depthWrite: false });
  const ZONE = { fire: glow(0xff6a1a), shock: glow(0x4aa0ff), ice: glow(0xbfe8ff) };
  const GUN = new THREE.MeshStandardMaterial({ color: 0x3a4a3a, roughness: 0.6, metalness: 0.4, flatShading: true });
  const EYE = new THREE.MeshBasicMaterial({ color: 0x6ac0ff });
  const VOID = new THREE.MeshBasicMaterial({ color: 0x7a3aff, transparent: true, opacity: 0.75, blending: THREE.AdditiveBlending, depthWrite: false });

  // Strength of an ability at its level: +30% per level above the first.
  const pow = slot => 1 + 0.3 * (A.lv[slot] - 1);
  const wide = slot => (A.lv[slot] >= 3 ? 1.25 : 1);       // second-choice abilities reach further from level 3
  const long = slot => (A.lv[slot] >= 5 ? 1.6 : 1);        // mastery of an ability that lasts: 60% longer
  // The ability in a slot right now: [name, cooldown or kills, function, level texts].
  A.def = slot => (slot !== 'x' && A.pick[slot] ? ALT[A.agent][slot] : AGENTS[A.agent][slot]);

  // Point on the floor under the crosshair, at most `max` metres away.
  function aimPoint(max) {
    const eye = player.eye(), b = player.basis(), h = level.raycast(eye, b.f, max), t = h ? Math.max(0, h.t - 0.5) : max;
    return { x: eye[0] + b.f[0] * t, z: eye[2] + b.f[2] * t };
  }

  // Calls fn(enemy, distance) for every living enemy within r of (x, z).
  function around(x, z, r, fn) {
    for (const e of enemies.list) {
      if (e.dead) continue;
      const d = Math.hypot(e.pos.x - x, e.pos.z - z);
      if (d < r + e.d.r) fn(e, d);
    }
  }
  const flat = () => ({ x: -Math.sin(player.yaw), z: -Math.cos(player.yaw) });   // view direction on the ground
  const later = (t, fn) => A.queue.push({ t, fn });

  // A patch of ground that keeps acting on whoever stands in it.
  // kind: fire burns; shock burns a little and stuns; ice holds them in place. hold: fire that also slows.
  function zone(x, z, r, t, dps, kind = 'fire', hold = false) {
    const mesh = new THREE.Mesh(DISC, ZONE[kind]);
    mesh.rotation.x = -Math.PI / 2; mesh.position.set(x, 0.05, z); mesh.scale.setScalar(r);
    scene.add(mesh);
    const fire = kind === 'fire';
    // Rain puts fires out sooner (outdoors only).
    A.zones.push({ x, z, r, kind, hold, t: t * (fire ? A.mod.fireT * (level.open ? G.wx.fire : 1) : 1), dps: dps * (fire ? A.mod.fireDps : 1), tick: 0, mesh });
  }

  // One burst around a point: damage, a shove outward and a stun, with a ring of sparks.
  function pulse(x, z, r, dmg, stun, color, brittle) {
    fx.sprite('light_02', x, 1.1, z, { size: r * 0.6, grow: r * 5, life: 0.3, add: true, color });
    fx.sprite('magic_03', x, 1.1, z, { size: r * 0.5, grow: r * 2.5, life: 0.5, add: true, color, spin: 3 });
    around(x, z, r, e => {
      enemies.damage(e, dmg, { dx: e.pos.x - x, dz: e.pos.z - z, boom: true });
      if (!e.d.boss && stun) { e.stag = Math.max(e.stag, stun); if (brittle) e.frozen = Math.max(e.frozen || 0, stun); }
    });
    for (let a = 0; a < 6.28; a += 0.3) fx.burst(x + Math.cos(a) * r * 0.35, 0.6, z + Math.sin(a) * r * 0.35, { n: 2, color, speed: 7, life: 0.4, size: 0.12, grav: 0 });
    fx.flash('boom', [x, 1.5, z], color, 400, 0.3);
    audio.thud({ x, z });
    G.shake = Math.max(G.shake, 0.4);
  }

  // ---- SURGE ------------------------------------------------------------------

  function dash() {
    const p = player, k = G.input.keys, sy = Math.sin(p.yaw), cy = Math.cos(p.yaw), seen = new Set(), lv = A.lv.q;
    let mx = (k.KeyD ? 1 : 0) - (k.KeyA ? 1 : 0), mz = (k.KeyW ? 1 : 0) - (k.KeyS ? 1 : 0);
    if (!mx && !mz) mz = 1;
    const l = Math.hypot(mx, mz), dx = (cy * mx - sy * mz) / l, dz = (-sy * mx - cy * mz) / l;
    for (let i = 0; i < 12 + 2 * (lv - 1); i++) {
      // Short steps, each one checked: the dash ends at the first wall or prop instead of slipping through it.
      const px = p.pos.x, pz = p.pos.z;
      p.pos.x += dx * 0.8; p.pos.z += dz * 0.8;
      level.resolve(p.pos, 0.4, 1.8);
      if (level.blocked[level.cell(p.pos.x, p.pos.z)] || !level.los([px, 1, pz], [p.pos.x, 1, p.pos.z])) { p.pos.x = px; p.pos.z = pz; break; }
      fx.burst(p.pos.x, 1, p.pos.z, { n: 2, color: 0x8ad4ff, speed: 1.5, life: 0.35, size: 0.1, grav: 0 });
      if (lv >= 3 && i % 2 === 0) zone(p.pos.x, p.pos.z, 1.6, 3, 40, 'shock');
      around(p.pos.x, p.pos.z, 1.5, e => {
        if (seen.has(e)) return;
        seen.add(e);
        enemies.damage(e, 60 * pow('q'), { dx, dz, boom: true, x: e.pos.x, y: e.d.h * 0.6, z: e.pos.z });
      });
    }
    if (lv >= 4) pulse(p.pos.x, p.pos.z, 4.5, 40, 2, 0x8ad4ff);
    p.vel.x = dx * 8; p.vel.z = dz * 8;
    A.iframes = Math.max(A.iframes, 0.5);
    G.shake = Math.max(G.shake, 0.25);
  }

  function shockwave() {
    const p = player, lv = A.lv.e, r = 9 * A.mod.shock * (1 + 0.15 * (lv - 1)), stun = 3 * A.mod.shock;
    pulse(p.pos.x, p.pos.z, r, 20 * pow('e'), stun, 0x6ac0ff, lv >= 4);
    if (lv >= 3) later(0.6, () => pulse(player.pos.x, player.pos.z, r * 1.15, 20 * pow('e'), stun, 0x6ac0ff, lv >= 4));
  }

  function overdrive() {
    const lv = A.lv.x;
    A.over = (9 + 2 * (lv - 1)) * long('x'); A.overBoost = lv >= 3 ? 1.5 : 1; A.overHeal = lv >= 4 ? 1.5 : 0;
  }

  // ---- CINDER -----------------------------------------------------------------

  function fireLine() {
    const p = player, f = flat(), lv = A.lv.q;
    for (const side of lv >= 3 ? [-2.8, 0, 2.8] : [0]) {
      for (let i = 0; i < 7 + 2 * (lv - 1); i++) {
        zone(p.pos.x + f.x * (3 + i * 2.3) - f.z * side, p.pos.z + f.z * (3 + i * 2.3) + f.x * side, 1.8, lv >= 4 ? 11 : 7, 70 * pow('q'), 'fire', lv >= 4);
      }
    }
  }

  function firebomb() {
    const p = player, eye = p.eye(), at = aimPoint(22), lv = A.lv.e, r = 4.2 * (1 + 0.12 * (lv - 1));
    fx.tracer(eye, [at.x, 0.3, at.z], 0xff8a2a);
    later(0.3, () => { G.explode(at.x, 0.5, at.z, r + 0.8, 90 * pow('e'), true); zone(at.x, at.z, r, lv >= 4 ? 12 : 6, 55 * pow('e')); });
    if (lv >= 3) for (let i = 0; i < 4; i++) {
      const a = i * 1.571 + 0.6, x = at.x + Math.cos(a) * (r + 1), z = at.z + Math.sin(a) * (r + 1);
      later(0.7 + i * 0.12, () => { G.explode(x, 0.5, z, 3.5, 70, true); zone(x, z, 2, 4, 45); });
    }
  }

  function firestorm() {
    const p = player, x0 = p.pos.x, z0 = p.pos.z, lv = A.lv.x;
    const rings = [[5, 6], [10, 10], [15, 14]].concat(lv >= 2 ? [[20, 18]] : []);
    for (let pass = 0; pass < (lv >= 3 ? 2 : 1); pass++) {
      rings.forEach(([r, n], ring) => {
        for (let i = 0; i < n; i++) {
          const a = i / n * 6.283 + ring + pass * 0.4, x = x0 + Math.cos(a) * r, z = z0 + Math.sin(a) * r;
          later(pass * 1.6 + ring * 0.35, () => { G.explode(x, 0.5, z, 5.5, 160 * pow('x'), true); if (ring < 2 || lv >= 4) zone(x, z, 2.4, 4, 50); });
        }
      });
    }
  }

  // ---- BULWARK ----------------------------------------------------------------

  function sentry() {
    const lv = A.lv.q;
    for (let i = 0; i < A.mod.sentries + (lv >= 4 ? 1 : 0); i++) oneSentry(i, (20 + 5 * (lv - 1)) * long('q'), 16 * pow('q'), lv >= 3);
  }
  // The shop's turret: same gun, three times as long; turret upgrades make it hit harder, last longer and fire rockets.
  A.turret = lv => oneSentry(0, 60 + 30 * lv, 16 * (1 + 0.5 * lv), lv >= 2);
  function oneSentry(i, life, dmg, rockets) {
    const p = player, f = flat(), side = i * 1.4, pos = { x: p.pos.x + f.x * 1.6 - f.z * side, y: 0, z: p.pos.z + f.z * 1.6 + f.x * side };
    level.resolve(pos, 0.4, 1.2);
    const g = new THREE.Group(), part = (w, h, d, m, x, y, z) => { const b = new THREE.Mesh(BOX, m); b.scale.set(w, h, d); b.position.set(x, y, z); g.add(b); };
    part(0.5, 0.7, 0.5, GUN, 0, 0.35, 0); part(0.34, 0.26, 0.4, GUN, 0, 0.9, 0); part(0.08, 0.08, 0.5, GUN, 0, 0.92, 0.4); part(0.2, 0.06, 0.02, EYE, 0, 0.98, 0.21);
    if (rockets) part(0.16, 0.16, 0.34, GUN, 0.26, 0.95, 0.05);
    g.position.set(pos.x, 0, pos.z);
    scene.add(g);
    A.sentries.push({ x: pos.x, z: pos.z, t: life, cool: 0, dmg, rockets, rocketT: 1.5, mesh: g });
  }

  function dressing() {
    const p = player, lv = A.lv.e;
    A.healT = 3 * A.mod.heal * pow('e') * long('e');
    p.armor = Math.min(p.maxArmor, p.armor + 25 + 10 * (lv - 1));
    if (lv >= 3) pulse(p.pos.x, p.pos.z, 5.5, 10, 1.5, 0x9dff6a);
    if (lv >= 4) { A.iframes = Math.max(A.iframes, 2); const s = weapons.inv[weapons.cur]; s.mag = weapons.magSize(weapons.cur); }
  }

  function bombardment() {
    const p = player, f = flat(), x0 = p.pos.x, z0 = p.pos.z, lv = A.lv.x;
    for (const side of lv >= 3 ? [-7, 0, 7] : [0]) {
      for (let i = 0; i < 8 + 2 * (lv - 1); i++) {
        const x = x0 + f.x * (9 + i * 6) - f.z * side, z = z0 + f.z * (9 + i * 6) + f.x * side;
        later(0.5 + i * 0.16 + Math.abs(side) * 0.03, () => { G.explode(x, 0.6, z, 7.5, 260 * pow('x'), true); if (lv >= 4) zone(x, z, 3, 5, 50); });
      }
    }
  }

  // ---- WRAITH ------------------------------------------------------------------

  function placeLure(x, z, t, blast, opt) {
    const mesh = new THREE.Mesh(BOX, EYE);
    mesh.scale.set(0.4, 1.7, 0.4); mesh.position.set(x, 0.85, z);
    scene.add(mesh);
    if (A.lure) scene.remove(A.lure.mesh);
    A.lure = Object.assign({ x, z, t, blast, mesh }, opt);
  }

  function vanish() {
    const p = player, lv = A.lv.q;
    A.hidden = (5 + A.mod.vanish + 1.5 * (lv - 1)) * long('q');
    if (lv >= 3) placeLure(p.pos.x, p.pos.z, 4, 150, { r: 6 });   // something for them to keep chasing
  }

  function decoy() {
    const at = aimPoint(12), lv = A.lv.e;
    placeLure(at.x, at.z, 7 * A.mod.decoy, 220 * A.mod.decoy * pow('e'), { r: 7 + (lv - 1), twice: lv >= 3, drag: lv >= 4 });
  }

  function singularity() {
    const at = aimPoint(22), mesh = new THREE.Mesh(ICO, VOID), lv = A.lv.x;
    mesh.position.set(at.x, 1.6, at.z);
    scene.add(mesh);
    if (A.pull) scene.remove(A.pull.mesh);
    A.pull = { x: at.x, z: at.z, r: 15 + 2 * (lv - 1), t: 3.5, boom: 420 * pow('x'), grind: lv >= 3, ring: lv >= 4, tick: 0, mesh };
  }

  // ---- TEMPEST -----------------------------------------------------------------

  function freeze() {
    const p = player, lv = A.lv.q, t = 4 + A.mod.freeze + 0.7 * (lv - 1), r = 11 + 1.5 * (lv - 1);
    A.shatter = lv >= 3;
    around(p.pos.x, p.pos.z, r, e => {
      if (lv >= 4) enemies.damage(e, 40, {});
      if (!e.d.boss && !e.dead) { e.stag = t; e.frozen = t; }
    });
    if (lv >= 4) zone(p.pos.x, p.pos.z, 8, 6, 0, 'ice');
    for (let a = 0; a < 6.28; a += 0.25) fx.burst(p.pos.x + Math.cos(a) * 4, 1, p.pos.z + Math.sin(a) * 4, { n: 2, color: 0xbfe8ff, speed: 6, life: 0.5, size: 0.12, grav: 1 });
    fx.flash('boom', [p.pos.x, 1.5, p.pos.z], 0xbfe8ff, 300, 0.3);
  }

  function chain(again) {
    const p = player, eye = p.eye(), b = p.basis(), mid = e => [e.pos.x, e.pos.y + e.d.h * 0.6, e.pos.z], seen = new Set(), lv = A.lv.e;
    let cur = null, bd = 0.9, from = eye;
    for (const e of enemies.list) {   // start with whatever is nearest the crosshair
      if (e.dead) continue;
      const c = mid(e), v = [c[0] - eye[0], c[1] - eye[1], c[2] - eye[2]], l = Math.hypot(v[0], v[1], v[2]);
      if (l > 26) continue;
      const dot = (v[0] * b.f[0] + v[1] * b.f[1] + v[2] * b.f[2]) / l;
      if (dot > bd) { bd = dot; cur = e; }
    }
    for (let n = 0; n < (12 + 4 * (lv - 1)) * A.mod.chain && cur; n++) {
      const c = mid(cur);
      fx.tracer(from, c, 0xbfe8ff);
      seen.add(cur);
      enemies.damage(cur, 120 * pow('e'), { dx: c[0] - from[0], dz: c[2] - from[2], x: c[0], y: c[1], z: c[2] });
      if (lv >= 3 && !cur.dead && !cur.d.boss) cur.stag = Math.max(cur.stag, 1.5);
      from = c;
      let nd = 7, next = null;
      for (const e of enemies.list) {
        if (e.dead || seen.has(e)) continue;
        const d = Math.hypot(e.pos.x - c[0], e.pos.z - c[2]);
        if (d < nd) { nd = d; next = e; }
      }
      cur = next;
    }
    if (lv >= 4 && again !== true) later(0.35, () => chain(true));
  }

  function storm() { A.stormT = (8 + 2 * (A.lv.x - 1)) * long('x'); }

  // ---- second choices -----------------------------------------------------------

  // A walkable point under the crosshair (the nearest free tile if the crosshair is on something solid).
  function landing(max) {
    const at = aimPoint(max), c = level.cell(at.x, at.z);
    return level.blocked[c] ? level.center(level.nearestFree(c, at)) : at;
  }

  function blink() {   // SURGE: appear where you aim, in a burst
    const p = player, at = landing(14 + 2 * (A.lv.q - 1));
    fx.burst(p.pos.x, 1, p.pos.z, { n: 10, color: 0x8ad4ff, speed: 3, life: 0.4, size: 0.12, grav: 0 });
    p.pos.x = at.x; p.pos.z = at.z; p.vel.x = p.vel.z = 0;
    A.iframes = Math.max(A.iframes, 0.4);
    pulse(at.x, at.z, 4.5 * wide('q'), 50 * pow('q'), 1.5, 0x8ad4ff);
  }

  function tether() {   // SURGE: drag everything near you to your feet, stunned
    const p = player;
    around(p.pos.x, p.pos.z, 12 * wide('e'), (e, d) => {
      if (e.d.boss || d < 2.6) return;
      const k = 2.4 / d, x = p.pos.x + (e.pos.x - p.pos.x) * k, z = p.pos.z + (e.pos.z - p.pos.z) * k;
      if (!level.blocked[level.cell(x, z)]) { e.pos.x = x; e.pos.z = z; }
      e.stag = Math.max(e.stag, 2 * pow('e'));
    });
    fx.flash('boom', [p.pos.x, 1.5, p.pos.z], 0x6ac0ff, 300, 0.25);
    audio.thud(null);
  }

  function fireRing() {   // CINDER: a ring of fire around you
    const p = player, r = 6 * wide('q');
    for (let i = 0; i < 12; i++) zone(p.pos.x + Math.cos(i * 0.5236) * r, p.pos.z + Math.sin(i * 0.5236) * r, 1.9, 7, 60 * pow('q'));
  }

  function flare() {   // CINDER: one wide patch of fire where you aim
    const at = aimPoint(24);
    fx.tracer(player.eye(), [at.x, 0.3, at.z], 0xff8a2a);
    later(0.25, () => { G.explode(at.x, 0.5, at.z, 4, 60, true); zone(at.x, at.z, 6 * wide('e'), 5, 80 * pow('e')); });
  }

  function bulwarkBars() {   // BULWARK: three barricades in front of you, at once
    const p = player, f = flat();
    for (const side of [-2, 0, 2]) {
      const c = level.cell(p.pos.x + f.x * 3 - f.z * side, p.pos.z + f.z * 3 + f.x * side);
      if (c !== level.cell(p.pos.x, p.pos.z)) level.addBarricade(c, 300 * pow('q'), false, Math.abs(f.x) > Math.abs(f.z));
    }
    audio.clang(p.pos);
  }

  function ammoCache() {   // BULWARK: every weapon and grenade refilled, and a little health
    pickups.fillAmmo();
    weapons.grenades = weapons.maxGrenades;
    player.hp = Math.min(player.maxHp, player.hp + 15 * pow('e'));
  }

  function shadowStep() {   // WRAITH: step to where you aim, unseen for a moment
    const p = player, at = landing(18 + 2 * (A.lv.q - 1));
    fx.burst(p.pos.x, 1, p.pos.z, { n: 10, color: 0x9a6aff, speed: 3, life: 0.4, size: 0.12, grav: 0 });
    p.pos.x = at.x; p.pos.z = at.z; p.vel.x = p.vel.z = 0;
    A.hidden = Math.max(A.hidden, 1.5 + 0.5 * (A.lv.q - 1));
  }

  function mark() {   // WRAITH: everything near the point you aim at takes +50% damage for a while
    const at = aimPoint(26), t = 6 * pow('e');
    around(at.x, at.z, 10 * wide('e'), e => { e.frozen = Math.max(e.frozen || 0, t); });
    for (let a = 0; a < 6.28; a += 0.4) fx.burst(at.x + Math.cos(a) * 4, 1, at.z + Math.sin(a) * 4, { n: 2, color: 0x9a6aff, speed: 4, life: 0.5, size: 0.12, grav: 0 });
  }

  function gale() {   // TEMPEST: a blast of wind that throws back everything in front of you
    const p = player, f = flat();
    around(p.pos.x, p.pos.z, 13 * wide('q'), (e, d) => {
      if (((e.pos.x - p.pos.x) * f.x + (e.pos.z - p.pos.z) * f.z) / (d || 1) < 0.45) return;
      enemies.damage(e, 25 * pow('q'), { dx: f.x, dz: f.z, boom: true });
      if (!e.d.boss && !e.dead) { e.vx += f.x * 14; e.vz += f.z * 14; e.stag = Math.max(e.stag, 1.2); }
    });
    for (let i = 0; i < 14; i++) fx.burst(p.pos.x + f.x * (2 + i * 0.7) + rand(-2, 2), rand(0.4, 1.8), p.pos.z + f.z * (2 + i * 0.7) + rand(-2, 2), { n: 1, color: 0xdfeaf0, speed: 9, life: 0.35, size: 0.1, grav: 0 });
    audio.thud(null);
  }

  function orb() {   // TEMPEST: a slow ball of lightning that zaps what it passes
    const p = player, f = flat(), mesh = new THREE.Mesh(ICO, EYE);
    mesh.scale.setScalar(0.45);
    scene.add(mesh);
    A.orbs.push({ x: p.pos.x + f.x * 1.5, z: p.pos.z + f.z * 1.5, vx: f.x * 4, vz: f.z * 4, t: 5 + (A.lv.e - 1), r: 4 * wide('e'), dmg: 22 * pow('e'), tick: 0, mesh });
  }

  // ---- shared -----------------------------------------------------------------

  const LASTING = new Set([overdrive, sentry, dressing, vanish, storm]);

  A.init = sc => { scene = sc; };

  A.reset = () => {
    for (const z of A.zones) scene.remove(z.mesh);
    for (const s of A.sentries) scene.remove(s.mesh);
    if (A.lure) scene.remove(A.lure.mesh);
    if (A.pull) scene.remove(A.pull.mesh);
    for (const o of A.orbs) scene.remove(o.mesh);
    Object.assign(A, {
      orbs: [],
      cd: { q: 0, e: 0 }, ult: 0, over: 0, overBoost: 1, overHeal: 0, iframes: 0, healT: 0, zones: [], sentries: [], queue: [],
      hidden: 0, lure: null, pull: null, stormT: 0, shatter: false, mod: Object.assign({}, MODS), lv: { q: 1, e: 1, x: 1 }, sp: 1,
    });
    wasHidden = false;
  };

  // Spend a skill point on an ability. Returns false when there is no point or the ability is at its top level.
  A.levelUp = slot => {
    if (A.sp <= 0 || !A.lv[slot] || A.lv[slot] >= MAXLV) return false;
    A.sp--; A.lv[slot]++;
    return true;
  };
  // What the next level of an ability adds, or null at the top.
  A.nextPerk = slot => (A.lv[slot] >= MAXLV ? null : A.def(slot)[3][A.lv[slot] - 1]);

  // Kills needed for the ultimate: hordes fill it quickly, so classic maps ask for far fewer.
  A.ultCost = () => { const c = AGENTS[A.agent].x[1]; return level.horde ? c : Math.ceil(c / 6); };
  A.onKill = e => {
    A.ult = Math.min(A.ultCost(), A.ult + (e.d.boss ? 20 : 1) * A.mod.ultGain);
    if (A.over > 0 && A.overHeal) player.hp = Math.min(player.maxHp, player.hp + A.overHeal);
  };

  A.cast = slot => {
    if (G.state !== 'playing' || player.dead) return false;
    const [name, cost, fn] = A.def(slot);
    if (slot === 'x') {
      if (A.ult < A.ultCost()) { audio.empty(); return false; }
      A.ult = 0;
    } else {
      if (A.cd[slot] > 0) { audio.empty(); return false; }
      A.cd[slot] = cost * A.cdMult * (fn === dash ? A.mod.dashCd : 1) * (1 - 0.08 * (A.lv[slot] - 1));   // each level recharges 8% faster
    }
    fn();
    // Mastery: an ability that does not simply last fires again a moment later (the ones that last, last longer instead).
    if (A.lv[slot] >= 5 && !LASTING.has(fn)) later(1.3, () => { if (!player.dead) fn(); });
    audio.ability(slot === 'x');
    hud.feed(name.toUpperCase() + (A.lv[slot] > 1 ? '  LV ' + A.lv[slot] : ''), 'good');
    return true;
  };

  A.update = dt => {
    const p = player;
    A.cd.q = Math.max(0, A.cd.q - dt); A.cd.e = Math.max(0, A.cd.e - dt);
    A.over = Math.max(0, A.over - dt); A.iframes = Math.max(0, A.iframes - dt);
    if (A.healT > 0) { A.healT -= dt; p.hp = Math.min(p.maxHp, p.hp + 20 * dt); }
    A.hidden = Math.max(0, A.hidden - dt);
    if (wasHidden && A.hidden <= 0 && A.lv.q >= 4 && A.agent === 'wraith') pulse(p.pos.x, p.pos.z, 6, 30, 2.5, 0x9a6aff);   // step out of the dark with a bang
    wasHidden = A.hidden > 0;

    if (A.lure) {   // the decoy beeps, then blows up in the crowd it gathered
      const l = A.lure;
      l.t -= dt; l.mesh.rotation.y += dt * 4;
      if (l.drag && l.t <= 2 && !l.dragging) {   // level 4: haul them in for the last two seconds
        l.dragging = true;
        if (!A.pull) { const mesh = new THREE.Mesh(ICO, VOID); mesh.position.set(l.x, 1.2, l.z); scene.add(mesh); A.pull = { x: l.x, z: l.z, r: 10, t: 2, boom: 0, tick: 0, mesh }; }
      }
      if (l.t <= 0) {
        scene.remove(l.mesh); A.lure = null;
        G.explode(l.x, 0.8, l.z, l.r, l.blast, true);
        if (l.twice) later(1, () => G.explode(l.x, 0.8, l.z, l.r + 1, l.blast * 0.7, true));
      }
    }
    if (A.pull) {
      const q = A.pull;
      q.t -= dt; q.tick -= dt;
      q.mesh.scale.setScalar(0.6 + Math.max(0, 3.5 - q.t) * 0.35); q.mesh.rotation.y += dt * 9;
      around(q.x, q.z, q.r, e => { if (!e.inst && !e.d.boss) { const d = Math.hypot(q.x - e.pos.x, q.z - e.pos.z) || 1; e.vx += (q.x - e.pos.x) / d * 30 * dt; e.vz += (q.z - e.pos.z) / d * 30 * dt; } });   // zombies are pulled in their own update
      if (q.grind && q.tick <= 0) { q.tick = 0.35; around(q.x, q.z, q.r * 0.4, e => enemies.damage(e, 40, {})); }
      if (q.t <= 0) {
        scene.remove(q.mesh); A.pull = null;
        if (q.boom) G.explode(q.x, 1, q.z, 9, q.boom, true);
        if (q.ring) for (let i = 0; i < 8; i++) { const a = i * 0.785, x = q.x + Math.cos(a) * 7, z = q.z + Math.sin(a) * 7; later(0.4, () => G.explode(x, 0.8, z, 5, 200, true)); }
      }
    }
    if (A.stormT > 0) {   // lightning keeps striking random enemies nearby
      const lv = A.lv.x, gap = lv >= 3 ? 0.1 : 0.15;
      A.stormT -= dt; stormAcc += dt;
      while (stormAcc >= gap) {
        stormAcc -= gap;
        const near = enemies.list.filter(e => !e.dead && e.dist < 18);
        if (!near.length) break;
        const e = pick(near);
        fx.tracer([e.pos.x + rand(-1, 1), Math.min(level.ceil, 18), e.pos.z + rand(-1, 1)], [e.pos.x, 0.5, e.pos.z], 0xbfe8ff);
        G.explode(e.pos.x, 0.6, e.pos.z, 4, 220 * pow('x'), true);
        if (lv >= 4 && A.zones.length < 40) zone(e.pos.x, e.pos.z, 2.5, 2, 20, 'shock');
      }
    }

    for (let i = A.orbs.length - 1; i >= 0; i--) {
      const o = A.orbs[i];
      o.t -= dt; o.tick -= dt;
      o.x += o.vx * dt; o.z += o.vz * dt;
      o.mesh.position.set(o.x, 1.3, o.z); o.mesh.rotation.y += dt * 7;
      if (o.t <= 0 || level.blocked[level.cell(o.x, o.z)]) { scene.remove(o.mesh); A.orbs.splice(i, 1); pulse(o.x, o.z, 3, 30, 0.8, 0x8ad4ff); continue; }
      if (o.tick > 0) continue;
      o.tick = 0.2;
      let n = 0;
      around(o.x, o.z, o.r, e => {
        if (n++ < 6) fx.tracer([o.x, 1.3, o.z], [e.pos.x, e.pos.y + e.d.h * 0.6, e.pos.z], 0xbfe8ff);
        enemies.damage(e, o.dmg, {});
      });
    }

    for (let i = A.queue.length - 1; i >= 0; i--) {
      const q = A.queue[i];
      q.t -= dt;
      if (q.t <= 0) { A.queue.splice(i, 1); q.fn(); }
    }

    for (let i = A.zones.length - 1; i >= 0; i--) {
      const z = A.zones[i];
      z.t -= dt; z.tick -= dt;
      if (z.t <= 0) { scene.remove(z.mesh); A.zones.splice(i, 1); continue; }
      z.mesh.scale.setScalar(z.r * (0.92 + Math.random() * 0.12));
      const col = z.kind === 'fire' ? (Math.random() < 0.5 ? 0xff7a1a : 0xffc03a) : z.kind === 'shock' ? 0x8ad4ff : 0xeaf6ff;
      if (Math.random() < dt * 9) {   // flames, frost or sparks standing in the zone
        const sx = z.x + rand(-z.r, z.r) * 0.7, sz = z.z + rand(-z.r, z.r) * 0.7;
        if (z.kind === 'fire') fx.sprite(Math.random() < 0.5 ? 'flame_03' : 'fire_01', sx, 0.7, sz, { size: 1.3, grow: 0.8, life: 0.55, rise: 1.6, add: true, color: 0xffb060 });
        else if (z.kind === 'shock') fx.sprite('spark_04', sx, 0.9, sz, { size: 1.5, life: 0.2, add: true, color: 0x9adcff });
        else fx.sprite('star_06', sx, 0.6, sz, { size: 0.9, grow: 0.6, life: 0.5, rise: 0.5, add: true, color: 0xcfefff });
      }
      fx.burst(z.x + rand(-z.r, z.r) * 0.7, 0.1, z.z + rand(-z.r, z.r) * 0.7, { n: 1, color: col, speed: 0.8, life: 0.55, size: z.kind === 'fire' ? 0.2 : 0.1, grav: -3.5 });
      if (z.tick > 0) continue;
      z.tick = 0.35;   // act in ticks, not every frame
      around(z.x, z.z, z.r, e => {
        if (z.dps) enemies.damage(e, z.dps * 0.35, {});
        if (!e.d.boss && !e.dead && (z.kind !== 'fire' || z.hold)) e.stag = Math.max(e.stag, z.kind === 'shock' ? 0.5 : 0.28);   // shock stuns; ice and hot fire slow to a crawl
      });
    }

    for (let i = A.sentries.length - 1; i >= 0; i--) {
      const s = A.sentries[i];
      s.t -= dt; s.cool -= dt; s.rocketT -= dt;
      if (s.t <= 0) { scene.remove(s.mesh); A.sentries.splice(i, 1); fx.burst(s.x, 0.6, s.z, { n: 10, color: 0x555555, speed: 3, life: 0.5, size: 0.12 }); continue; }
      if (s.cool > 0) continue;
      s.cool = 0.11;
      let best = null, bd = 22;
      around(s.x, s.z, 22, (e, d) => { if (d < bd) { bd = d; best = e; } });
      if (!best) continue;
      const from = [s.x, 0.92, s.z], to = [best.pos.x, best.pos.y + best.d.h * 0.6, best.pos.z];
      s.mesh.rotation.y = Math.atan2(to[0] - from[0], to[2] - from[2]);
      if (!level.los(from, to)) continue;
      fx.tracer(from, to, 0xffe2a0);
      audio.sentry({ x: s.x, z: s.z });
      if (s.rockets && s.rocketT <= 0 && bd > 5) { s.rocketT = 2.5; fx.tracer(from, to, 0xff8a2a); G.explode(to[0], 0.6, to[2], 4, 150, true); }
      enemies.damage(best, s.dmg, { dx: to[0] - from[0], dz: to[2] - from[2], x: to[0], y: to[1], z: to[2] });
    }
  };

  return A;
})();

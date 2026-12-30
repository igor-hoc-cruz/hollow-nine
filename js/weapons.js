'use strict';
// Weapons: definitions, first-person models, firing, reloading, grenades and explosions.
// The view model lives in its own small scene drawn over the world, so it never clips into walls.

const weapons = (() => {
  // hip / ads: view-model position (camera space) at the hip and aiming down sights.
  // zoom: field-of-view factor when aiming. spread and kick are in radians.
  // BASE holds the stock values; DEFS is the copy for the current run, which upgrade cards may change.
  const BASE = {
    pistol: { name: 'PILOT', slot: 1, auto: false, dmg: 28, rpm: 360, mag: 12, reserve: Infinity, max: Infinity, reload: 1.15, spread: 0.006, bloom: 0.012, kick: 0.02, pellets: 1, range: 40, zoom: 0.82, hip: [0.2, -0.17, -0.42], ads: [0, -0.105, -0.3], muzzle: -0.19 },
    smg: { name: 'RATTLE', slot: 2, auto: true, dmg: 16, rpm: 800, mag: 32, reserve: 128, max: 256, reload: 1.7, spread: 0.014, bloom: 0.006, kick: 0.011, pellets: 1, range: 30, zoom: 0.78, hip: [0.21, -0.19, -0.4], ads: [0, -0.118, -0.3], muzzle: -0.4 },
    shotgun: { name: 'GRAVEDIGGER', slot: 3, auto: false, dmg: 12, rpm: 72, mag: 6, reserve: 18, max: 42, reload: 2.3, spread: 0.07, bloom: 0, kick: 0.075, pellets: 9, range: 13, zoom: 0.9, hip: [0.21, -0.2, -0.42], ads: [0, -0.105, -0.34], muzzle: -0.56 },
    rifle: { name: 'NEEDLE', slot: 4, auto: false, dmg: 140, rpm: 48, mag: 5, reserve: 15, max: 30, reload: 2.6, spread: 0.035, bloom: 0, kick: 0.085, pellets: 1, range: 90, zoom: 0.28, scope: true, pierce: true, hip: [0.21, -0.2, -0.45], ads: [0, -0.15, -0.3], muzzle: -0.68 },
    // Arc thrower: no aiming needed. It locks onto whatever is near the crosshair and jumps to `chains` more targets.
    arc: { name: 'ARCLIGHT', slot: 5, auto: true, arc: true, dmg: 9, rpm: 900, mag: 100, reserve: 100, max: 300, reload: 2.2, spread: 0, bloom: 0, kick: 0.002, pellets: 1, range: 15, chains: 2, zoom: 0.85, hip: [0.21, -0.2, -0.42], ads: [0, -0.12, -0.3], muzzle: -0.42 },
  };
  // Crowd weapons, bought between waves with points.
  Object.assign(BASE, {
    flamer: { name: 'SCORCH', slot: 6, auto: true, flame: true, dmg: 9, rpm: 1200, mag: 150, reserve: 150, max: 450, reload: 2.4, spread: 0, bloom: 0, kick: 0.001, pellets: 1, range: 9, zoom: 0.9, hip: [0.21, -0.2, -0.42], ads: [0, -0.13, -0.3], muzzle: -0.5 },
    minigun: { name: 'HAILSTORM', slot: 7, auto: true, spin: true, dmg: 14, rpm: 1800, mag: 250, reserve: 250, max: 750, reload: 3.2, spread: 0.03, bloom: 0, kick: 0.004, pellets: 1, range: 35, zoom: 0.9, hip: [0.2, -0.24, -0.42], ads: [0, -0.16, -0.32], muzzle: -0.62 },
    launcher: { name: 'KNOCKER', slot: 8, auto: false, rocket: true, dmg: 280, rpm: 50, mag: 3, reserve: 9, max: 18, reload: 2.8, spread: 0.005, bloom: 0, kick: 0.09, pellets: 1, range: 60, zoom: 0.85, hip: [0.22, -0.16, -0.4], ads: [0.05, -0.1, -0.3], muzzle: -0.6 },
  });
  // Blades. rpm: swings a minute. reach in metres. cleave: how many one swing can hit. arc: how far off the view
  // a target may be (the cosine: 1 is dead ahead). They never run out.
  Object.assign(BASE, {
    knife: { name: 'COMBAT KNIFE', melee: true, auto: true, dmg: 50, rpm: 150, reach: 2.1, cleave: 1, arc: 0.7, mag: 1, reserve: Infinity, max: Infinity, reload: 0, spread: 0, bloom: 0, kick: 0, pellets: 1, range: 2, zoom: 1, hip: [0.22, -0.2, -0.42], ads: [0.22, -0.2, -0.42], muzzle: -0.3 },
    axe: { name: 'HATCHET', melee: true, auto: true, dmg: 120, rpm: 75, reach: 2.4, cleave: 2, arc: 0.5, stun: 0.6, mag: 1, reserve: Infinity, max: Infinity, reload: 0, spread: 0, bloom: 0, kick: 0, pellets: 1, range: 2, zoom: 1, hip: [0.22, -0.2, -0.42], ads: [0.22, -0.2, -0.42], muzzle: -0.3 },
  });
  Object.assign(BASE.launcher, { name: 'THUMPER', dmg: 200, mag: 4, reserve: 12, max: 24, R: 5 });
  // The eight weapon lines. Each has three tiers; buying the next tier replaces the weapon you hold with the better one.
  // A tier is [name, price, what is new, the values it changes]. Tier 1 is the stock weapon above.
  const ORDER = ['knife', 'axe', 'pistol', 'smg', 'shotgun', 'rifle', 'arc', 'launcher'];
  const TIERS = {
    knife: [['COMBAT KNIFE', 0, 'A fast blade for one target', {}],
      ['MACHETE', 300, 'A long blade that cuts through three at once', { dmg: 95, reach: 2.7, cleave: 3, arc: 0.45 }],
      ['KATANA', 1050, 'A wide, faster sweep through seven', { dmg: 190, reach: 3.3, cleave: 7, arc: 0.1, rpm: 190 }]],
    axe: [['HATCHET', 200, 'Slow, heavy, staggers what it hits', {}],
      ['FIRE AXE', 550, 'A heavier head that cleaves four and knocks them down', { dmg: 250, reach: 2.8, cleave: 4, stun: 1.2 }],
      ['WAR AXE', 1650, 'Twin heads: every blow lands with a shockwave', { dmg: 480, reach: 3.2, cleave: 8, stun: 1.5, slam: [4, 120] }]],
    pistol: [['PILOT', 0, 'A light sidearm with endless ammunition', {}],
      ['HAND CANNON', 400, 'Nearly three times the punch per round', { dmg: 75, mag: 8, rpm: 240, kick: 0.045 }],
      ['EXECUTIONER', 1350, 'Explosive rounds that go through bodies', { dmg: 150, mag: 8, rpm: 240, kick: 0.05, pierce: true, boom: 1.8 }]],
    smg: [['RATTLE', 400, 'A fast submachine gun', {}],
      ['SAW', 1050, 'A belt-fed machine gun: bigger rounds, 60 in the belt', { dmg: 26, mag: 60, reserve: 240, max: 480, rpm: 850, range: 45 }],
      ['HAILSTORM', 2850, 'A minigun: spins up, then 1,800 rounds a minute', { dmg: 30, mag: 250, reserve: 500, max: 1000, rpm: 1800, range: 40, spread: 0.03, spin: true }]],
    shotgun: [['GRAVEDIGGER', 500, 'A pump shotgun', {}],
      ['AUTO-12', 1300, 'Fully automatic, ten shells', { auto: true, rpm: 220, mag: 10, dmg: 14, reserve: 40, max: 80 }],
      ["DRAGON'S BREATH", 3150, 'Twelve burning pellets that set the ground alight', { auto: true, rpm: 240, mag: 12, pellets: 12, dmg: 16, reserve: 48, max: 96, burn: true }]],
    rifle: [['NEEDLE', 700, 'A scoped rifle that goes through a line of them', {}],
      ['ANTI-MATERIEL', 1650, 'Nearly three times the damage', { dmg: 380, kick: 0.11 }],
      ['RAILGUN', 3900, 'A beam of 900 damage through everything in line', { dmg: 900, mag: 4, kick: 0.14, range: 140 }]],
    arc: [['ARCLIGHT', 1150, 'Lightning that locks on and jumps to two more', {}],
      ['STORM COIL', 2650, 'Jumps to five, further, harder', { dmg: 16, chains: 5, range: 20 }],
      ['TEMPEST CANNON', 5250, 'Jumps to nine and reaches 26 metres', { dmg: 26, chains: 9, range: 26, mag: 150, reserve: 300, max: 600 }]],
    launcher: [['THUMPER', 1650, 'A grenade launcher', {}],
      ['KNOCKER', 3400, 'Rockets: nearly twice the blast, wider', { dmg: 380, R: 6.5 }],
      ['CLUSTER', 6750, 'Three rockets with every pull of the trigger', { dmg: 420, R: 6.5, cluster: 3, mag: 3 }]],
  };
  const DEFS = {};
  const restore = () => { for (const k of ORDER) DEFS[k] = Object.assign({}, BASE[k]); };
  restore();

  const W = {
    DEFS, ORDER, TIERS, inv: {}, cur: 'pistol', last: 'knife', next: null,
    cool: 0, reloadT: 0, reloadMax: 1, switchT: 0, bloom: 0, ads: 0, held: false,
    burst: 0, meleeT: 0,          // pistol burst shots still to fire; melee swing time left
    spinT: 0,                     // minigun barrel spin, 0 to 1
    mines: 0, maxMines: 6, placed: [],
    grenades: 2, maxGrenades: 4, live: [],
    scene: null, camera: null,
  };
  const models = {};
  let world = null, root = null, flash = null, hemi = null, flashT = 0, swayX = 0, swayY = 0, tilt = 0;
  let cyc = 0, cycMax = 1, ejectN = 0, ph0 = 0;            // the pump or bolt worked after a shot, the cases it will throw, last frame's reload phase
  let cutT = 0, stopT = 0, swingMax = 0.5, sweep = false;  // a blade's swing: time until it lands, the hold when it does, its length, blade or shove
  // Springs of the view model as [position, velocity] pairs: kick back, muzzle rise, side yaw, roll, landing dip.
  const SP = new Float32Array(10), KZ = 0, KR = 2, KY = 4, KT = 6, DIP = 8;
  const spring = (i, k, c, dt) => { SP[i + 1] += (-k * SP[i] - c * SP[i + 1]) * dt; SP[i] += SP[i + 1] * dt; };
  const smooth = x => x * x * (3 - 2 * x);
  const hump = (x, a, b) => (x <= a || x >= b ? 0 : Math.sin(Math.PI * (x - a) / (b - a)));   // 0 outside a..b, one rise and fall inside
  // How each line kicks: [back, muzzle rise, side jitter, roll jitter, spring stiffness, damping], all scaled by the weapon's own `kick`.
  const FEEL = {
    pistol: [1.5, 3.4, 0.4, 0.5, 260, 17],     // snaps up at the wrist and is back at once
    smg: [1.3, 1.2, 1.6, 2.2, 340, 15],        // chatters: small, loose, side to side
    shotgun: [1.7, 2.6, 0.3, 0.6, 110, 13],    // one long shove
    rifle: [1.6, 2.4, 0.2, 0.5, 90, 12],
    arc: [3, 0, 5, 8, 300, 18],                // buzzes in the hands
    launcher: [1.5, 3, 0.3, 0.8, 70, 11],
  };
  const ROCKET_GEO = new THREE.BoxGeometry(0.09, 0.09, 0.42), MINE_GEO = new THREE.CylinderGeometry(0.22, 0.26, 0.09, 8);
  const GREN_GEO = new THREE.IcosahedronGeometry(0.09, 0), GREN_MAT = new THREE.MeshStandardMaterial({ color: 0x2a3326, emissive: 0x551100, flatShading: true });

  // ---- view models -------------------------------------------------------------

  function buildModels() {
    const BOX = new THREE.BoxGeometry(1, 1, 1);
    const mat = (color, o) => new THREE.MeshStandardMaterial(Object.assign({ color, roughness: 0.55, metalness: 0.2, flatShading: true }, o));
    const metal = mat(0x41464d), dark = mat(0x1e2226), olive = mat(0x4b5a3a, { metalness: 0.1 }), wood = mat(0x4a3122, { metalness: 0 });
    const glow = new THREE.MeshBasicMaterial({ color: 0x9dff6a }), lens = new THREE.MeshBasicMaterial({ color: 0x3a9dff });
    const glove = mat(0x1a1a1a, { metalness: 0 }), sleeve = mat(0x20251d, { metalness: 0 });
    W.hands = { glove, sleeve };   // recoloured per operator at the start of a run
    const b = (g, w, h, d, m, x, y, z, rx) => {
      const p = new THREE.Mesh(BOX, m);
      p.scale.set(w, h, d); p.position.set(x, y, z); if (rx) p.rotation.x = rx;
      p.userData.hand = inHands;
      g.add(p);
      return p;
    };
    let inHands = false;   // true while hands() is adding parts, so a model can later replace the gun but keep the hands
    // Right hand on the grip with the forearm running off the bottom right of the screen.
    const hands = (g, gz, fz) => {
      inHands = true; g.userData.gz = gz;
      b(g, 0.07, 0.08, 0.09, glove, 0, -0.06, gz);
      for (let i = 0; i < 3; i++) b(g, 0.026, 0.022, 0.03, glove, 0.036, -0.035 - i * 0.026, gz - 0.03);   // fingers round the grip
      b(g, 0.03, 0.025, 0.05, glove, -0.04, -0.03, gz - 0.02);                                                // thumb
      const arm = b(g, 0.085, 0.085, 0.34, sleeve, 0.03, -0.21, gz + 0.12); arm.rotation.set(1.1, -0.2, 0);   // drops out of view before reaching the camera
      if (fz !== undefined) {
        const h2 = b(g, 0.07, 0.07, 0.09, glove, 0, -0.05, fz);
        const a2 = b(g, 0.085, 0.085, 0.34, sleeve, -0.04, -0.2, fz + 0.1); a2.rotation.set(1.1, 0.35, 0);
        g.userData.lh = [h2, a2];   // the left hand: reloads and the pump move it (W.update)
        for (const q of g.userData.lh) { q.userData.py = q.position.y; q.userData.pz = q.position.z; }
      }
      inHands = false;
    };

    let g = new THREE.Group();   // PILOT pistol
    b(g, 0.045, 0.055, 0.25, metal, 0, 0.03, -0.06);
    b(g, 0.04, 0.035, 0.2, dark, 0, -0.01, -0.05);
    b(g, 0.04, 0.12, 0.055, dark, 0, -0.06, 0.05, 0.25);
    b(g, 0.012, 0.014, 0.012, glow, 0, 0.066, -0.17); b(g, 0.03, 0.014, 0.012, dark, 0, 0.064, 0.05);
    g.userData.mag = b(g, 0.032, 0.1, 0.04, metal, 0, -0.075, 0.055, 0.25);
    hands(g, 0.06);
    models.pistol = g;

    g = new THREE.Group();       // RATTLE submachine gun
    b(g, 0.055, 0.075, 0.34, metal, 0, 0.02, -0.08);
    b(g, 0.035, 0.035, 0.16, dark, 0, 0.025, -0.32);
    g.userData.mag = b(g, 0.03, 0.17, 0.045, dark, 0, -0.1, -0.1, -0.1);
    b(g, 0.04, 0.1, 0.05, dark, 0, -0.06, 0.07, 0.3);
    b(g, 0.045, 0.05, 0.16, olive, 0, 0.0, 0.16);
    b(g, 0.012, 0.02, 0.012, glow, 0, 0.068, -0.22); b(g, 0.03, 0.02, 0.012, dark, 0, 0.066, 0.06);
    hands(g, 0.08, -0.24);
    models.smg = g;

    g = new THREE.Group();       // GRAVEDIGGER shotgun
    b(g, 0.05, 0.05, 0.62, metal, 0, 0.035, -0.25);
    b(g, 0.04, 0.035, 0.4, dark, 0, -0.012, -0.3);
    g.userData.pump = b(g, 0.062, 0.055, 0.17, wood, 0, -0.015, -0.3);
    b(g, 0.055, 0.075, 0.22, metal, 0, 0.01, 0.05);
    b(g, 0.05, 0.09, 0.26, wood, 0, -0.03, 0.24, 0.18);
    b(g, 0.012, 0.014, 0.012, glow, 0, 0.066, -0.54);
    hands(g, 0.1, -0.3);
    models.shotgun = g;

    g = new THREE.Group();       // NEEDLE marksman rifle
    b(g, 0.05, 0.065, 0.6, metal, 0, 0.02, -0.2);
    b(g, 0.03, 0.03, 0.3, dark, 0, 0.03, -0.55);
    b(g, 0.045, 0.045, 0.08, dark, 0, 0.03, -0.68);
    b(g, 0.05, 0.05, 0.26, dark, 0, 0.09, -0.08);
    b(g, 0.04, 0.04, 0.012, lens, 0, 0.09, -0.212);
    g.userData.mag = b(g, 0.03, 0.14, 0.05, dark, 0, -0.08, -0.12);
    b(g, 0.05, 0.1, 0.3, olive, 0, -0.02, 0.24, 0.12);
    hands(g, 0.1, -0.34);
    models.rifle = g;

    g = new THREE.Group();       // ARCLIGHT arc thrower
    b(g, 0.07, 0.08, 0.3, metal, 0, 0.02, -0.06);
    b(g, 0.05, 0.05, 0.2, dark, 0, 0.02, -0.3);
    for (let i = 0; i < 3; i++) b(g, 0.085, 0.085, 0.025, lens, 0, 0.02, -0.24 - i * 0.06);   // coils
    b(g, 0.012, 0.012, 0.1, lens, 0.03, 0.02, -0.44); b(g, 0.012, 0.012, 0.1, lens, -0.03, 0.02, -0.44);   // prongs
    g.userData.mag = b(g, 0.09, 0.1, 0.12, olive, 0, -0.02, 0.12);
    b(g, 0.04, 0.1, 0.05, dark, 0, -0.06, 0.05, 0.3);
    hands(g, 0.06, -0.2);
    models.arc = g;

    const hot = new THREE.MeshBasicMaterial({ color: 0xff8a2a });
    g = new THREE.Group();       // SCORCH flamethrower
    b(g, 0.06, 0.07, 0.36, metal, 0, 0.02, -0.1);
    b(g, 0.035, 0.035, 0.26, dark, 0, 0.03, -0.38);
    b(g, 0.02, 0.02, 0.03, hot, 0, 0.005, -0.5);                                  // pilot light
    g.userData.mag = b(g, 0.1, 0.1, 0.22, mat(0x8c2a1a), 0, -0.07, -0.04);       // fuel tank
    b(g, 0.04, 0.1, 0.05, dark, 0, -0.06, 0.1, 0.3);
    hands(g, 0.11, -0.26);
    models.flamer = g;

    g = new THREE.Group();       // HAILSTORM minigun
    b(g, 0.11, 0.12, 0.3, metal, 0, 0, 0.02);
    const barrels = new THREE.Group();
    for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283; b(barrels, 0.022, 0.022, 0.42, dark, Math.cos(a) * 0.04, Math.sin(a) * 0.04, 0); }
    barrels.position.set(0, 0, -0.38); g.add(barrels);
    g.userData.barrels = barrels;
    b(g, 0.1, 0.1, 0.02, metal, 0, 0, -0.58);
    g.userData.mag = b(g, 0.13, 0.12, 0.13, olive, 0.09, -0.05, 0.02);            // ammo box
    b(g, 0.04, 0.05, 0.16, dark, 0, 0.09, 0.0);                                    // carry handle
    hands(g, 0.14, -0.14);
    models.minigun = g;

    g = new THREE.Group();       // KNOCKER rocket launcher
    b(g, 0.1, 0.1, 0.78, olive, 0, 0.03, -0.18);
    b(g, 0.12, 0.12, 0.06, dark, 0, 0.03, -0.57); b(g, 0.12, 0.12, 0.06, dark, 0, 0.03, 0.2);
    b(g, 0.03, 0.05, 0.08, metal, 0, 0.11, -0.2); b(g, 0.012, 0.014, 0.012, glow, 0, 0.14, -0.2);
    b(g, 0.04, 0.1, 0.05, dark, 0, -0.06, -0.02, 0.25);
    hands(g, 0.0, -0.3);
    models.launcher = g;

    // Blades: one group per tier, only the owned tier is shown (W.dress).
    const steel = mat(0xb8c0c8, { metalness: 0.85, roughness: 0.25 }), haft = mat(0x5a3a22), red = mat(0x8c1a14), edge = new THREE.MeshBasicMaterial({ color: 0x9adcff }), ember = new THREE.MeshBasicMaterial({ color: 0xff6a2a });
    g = new THREE.Group();       // knife, machete, katana
    let t = new THREE.Group(); b(t, 0.03, 0.03, 0.11, dark, 0, 0, 0.05); b(t, 0.008, 0.034, 0.2, steel, 0, 0.004, -0.1); g.add(t);
    t = new THREE.Group(); b(t, 0.032, 0.032, 0.13, haft, 0, 0, 0.06); b(t, 0.008, 0.07, 0.46, steel, 0, 0.012, -0.24); b(t, 0.009, 0.012, 0.46, dark, 0, 0.05, -0.24); g.add(t);
    t = new THREE.Group(); b(t, 0.028, 0.028, 0.2, dark, 0, 0, 0.09); b(t, 0.09, 0.05, 0.012, metal, 0, 0, -0.015); b(t, 0.007, 0.036, 0.82, steel, 0, 0.004, -0.43); b(t, 0.008, 0.006, 0.82, edge, 0, -0.016, -0.43); g.add(t);
    g.userData.tiers = g.children.slice(); hands(g, 0.06);
    g.rotation.z = -0.5;
    models.knife = g;
    g = new THREE.Group();       // hatchet, fire axe, war axe
    t = new THREE.Group(); b(t, 0.028, 0.028, 0.42, haft, 0, 0, -0.1); b(t, 0.014, 0.1, 0.09, steel, 0, 0.05, -0.28); g.add(t);
    t = new THREE.Group(); b(t, 0.03, 0.03, 0.62, red, 0, 0, -0.2); b(t, 0.016, 0.16, 0.13, steel, 0, 0.08, -0.46); b(t, 0.03, 0.05, 0.05, steel, 0, -0.04, -0.46); g.add(t);
    t = new THREE.Group(); b(t, 0.034, 0.034, 0.72, dark, 0, 0, -0.25); b(t, 0.018, 0.2, 0.17, steel, 0, 0.1, -0.56); b(t, 0.018, 0.2, 0.17, steel, 0, -0.1, -0.56); b(t, 0.02, 0.012, 0.17, ember, 0, 0.2, -0.56); b(t, 0.02, 0.012, 0.17, ember, 0, -0.2, -0.56); g.add(t);
    g.userData.tiers = g.children.slice(); hands(g, 0.08);
    g.rotation.z = -0.35;
    models.axe = g;

    for (const k of ORDER) { models[k].visible = false; root.add(models[k]); }

    // Muzzle flash: two crossed additive planes, shown for a few frames after each shot.
    const fm = new THREE.MeshBasicMaterial({ color: 0xffc060, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    flash = new THREE.Group();
    const pg = new THREE.PlaneGeometry(0.13, 0.13);
    const a = new THREE.Mesh(pg, fm), c = new THREE.Mesh(pg, fm), d = new THREE.Mesh(pg, fm);
    c.rotation.y = Math.PI / 2; d.rotation.x = Math.PI / 2;
    flash.add(a, c, d); flash.visible = false;
    flash.userData.mat = fm;
    root.add(flash);
  }

  // Lengths of the blaster models in the hand, in metres.
  const LEN = { pistol: 0.24, smg: 0.4, shotgun: 0.62, rifle: 0.7, arc: 0.4, flamer: 0.46, minigun: 0.58, launcher: 0.64 };
  // Files that do not point down -Z as they come, and the turn that fixes each.
  const TURNED = new Map([['pistol', Math.PI], ['smg', Math.PI], ['shotgun', Math.PI], ['rifle', Math.PI], ['launcher1', -Math.PI / 2], ['launcher2', -Math.PI / 2]]);
  // Once the model pack has loaded: each gun's boxes give way to a model, the hands stay where they were.
  // The model each tier of a line wears, and how long each blade is in the hand.
  const TM = { knife: ['knife1', 'knife2', 'knife3'], axe: ['axe1', 'axe2', 'axe3'], pistol: ['pistol', 'pistol2', 'pistol3'], smg: ['smg', 'smg2', 'smg3'],
    shotgun: ['shotgun', 'shotgun2', 'shotgun3'], rifle: ['rifle', 'rifle2', 'rifle3'], arc: ['arc', 'flamer', 'minigun'], launcher: ['launcher1', 'launcher2', 'launcher'] };
  const BLADE = { knife: [0.3, 0.52, 0.8], axe: [0.4, 0.6, 0.82] };
  W.useModels = () => {
    for (const k of ORDER) {
      const g = models[k], tm = [];
      TM[k].forEach((name, i) => {
        const len = BLADE[k] ? BLADE[k][i] : LEN[k] * [1, 1.12, 1.26][i], m = assets.clone(name, len);
        if (!m) { tm.push(tm[i - 1] || null); return; }   // a missing file: the tier below stands in
        const h = new THREE.Box3().setFromObject(m).getSize(new THREE.Vector3()).y;
        if (TURNED.has(name)) m.rotation.y = TURNED.get(name);
        if (BLADE[k]) m.position.set(0, k === 'axe' ? 0.03 - h : 0.012 - h / 2, 0.13 - len / 2);   // handle in the fist, blade ahead (an axe's haft is the top of it)
        else m.position.set(0, 0.02 - h * 0.55, g.userData.gz - len * 0.3);  // grip over the right hand
        m.traverse(o => { if (o.isMesh) o.castShadow = false; });
        m.userData.mag = m.getObjectByName('magazine');
        g.add(m); tm.push(m);
      });
      if (!tm[0]) continue;
      for (const c of g.children) if (!c.userData.hand && !tm.includes(c)) c.visible = false;
      g.userData.tm = tm; g.userData.tiers = null;
      if (W.inv[k]) W.dress(k);
    }
    if (assets.tex.muzzle_02) { flash.userData.mat.map = assets.tex.muzzle_02; flash.userData.mat.needsUpdate = true; }
  };

  W.init = sc => {
    world = sc;
    W.scene = new THREE.Scene();
    W.camera = new THREE.PerspectiveCamera(58, 1, 0.01, 5);
    hemi = new THREE.HemisphereLight(0xbfd0e0, 0x30363c, 3.2);
    const key = new THREE.DirectionalLight(0xfff0dd, 3);
    key.position.set(-0.5, 1, 0.6);
    W.scene.add(hemi, key);
    root = new THREE.Group();
    W.scene.add(root);
    buildModels();
    G.explode = explode;
  };

  const magSize = d => Math.round(d.mag * G.mods.mag);
  W.magSize = k => magSize(DEFS[k]);
  W.zoom = () => DEFS[W.cur].zoom;
  W.busy = () => W.switchT > 0 || W.reloadT > 0 || W.meleeT > 0.2;

  // Show a weapon as its tier: the right blade, or a bigger gun with a glowing rail (amber, then blue).
  W.dress = k => {
    const g = models[k], tier = W.inv[k].tier || 1, tm = g.userData.tm;
    if (tm) { for (const m of tm) m.visible = m === tm[tier - 1]; g.userData.mag = tm[tier - 1].userData.mag; }   // with the model pack: a different model per tier
    if (g.userData.tiers) { g.userData.tiers.forEach((t, i) => { t.visible = i === tier - 1; }); return; }
    if (g.userData.rail) g.remove(g.userData.rail);
    g.userData.rail = null;
    g.scale.setScalar(tm ? 1 : [1, 1.1, 1.22][tier - 1]);
    if (tier < 2 || DEFS[k].melee) return;
    const rail = new THREE.Mesh(new THREE.BoxGeometry(tier === 3 ? 0.016 : 0.01, 0.01, 0.3), new THREE.MeshBasicMaterial({ color: tier === 3 ? 0x6ad8ff : 0xffb040 }));
    rail.position.set(0, 0.085, -0.12);
    g.add(rail); g.userData.rail = rail;
  };

  // Rebuild a weapon's values from its tier and fill it. G.mods.ammo is how deep the pockets are this run.
  W.stock = k => {
    const s = W.inv[k], t = Math.max(1, s.tier), d = Object.assign(DEFS[k], BASE[k], ...TIERS[k].slice(0, t).map(x => x[3]), { name: TIERS[k][t - 1][0] });
    if (d.max !== Infinity) { d.max = Math.round(d.max * G.mods.ammo); d.reserve = Math.round(d.reserve * G.mods.ammo); }
    s.mag = magSize(d); s.reserve = d.reserve;
  };

  // Deeper pockets from the skill tree: every weapon carries f times as much from now on (nothing is refilled).
  // Worked out again from each weapon's own numbers, so that a 1% step is not lost to rounding on a small reserve.
  W.pockets = f => {
    G.mods.ammo *= f;
    for (const k of ORDER) {
      const b = Object.assign({}, BASE[k], ...TIERS[k].slice(0, Math.max(1, W.inv[k].tier)).map(x => x[3]));
      if (b.max !== Infinity) { DEFS[k].max = Math.round(b.max * G.mods.ammo); DEFS[k].reserve = Math.round(b.reserve * G.mods.ammo); }
    }
  };

  // Price of the next step on a weapon's line (buying it, or its next tier), or null at the top.
  W.price = k => { const t = W.inv[k].tier; return t >= 3 ? null : TIERS[k][t][1]; };
  // Buy that step: the old version is gone, the new one is in your hands with a full load.
  W.upgrade = k => {
    const s = W.inv[k];
    if (s.tier >= 3) return false;
    s.tier++; s.owned = true;
    W.stock(k);
    s.reserve = DEFS[k].max;
    W.dress(k);
    if (W.cur !== k) W.select(k);
    return true;
  };

  W.reset = () => {
    restore();
    for (const k of ORDER) {
      const own = k === 'pistol' || k === 'knife';   // everything else comes from the shop
      W.inv[k] = { owned: own, tier: own ? 1 : 0, mag: magSize(DEFS[k]), reserve: DEFS[k].reserve };
      models[k].visible = false;
      W.dress(k);
    }
    for (const g of W.live) world.remove(g.mesh);
    Object.assign(W, { cur: 'pistol', last: 'knife', next: null, cool: 0, reloadT: 0, switchT: 0, bloom: 0, ads: 0, held: false, burst: 0, meleeT: 0, spinT: 0, mines: 0, grenades: 2, maxGrenades: 4, live: [] });
    for (const m of W.placed) world.remove(m.mesh);
    W.placed = [];
    models.pistol.visible = true;
    SP.fill(0); cyc = ejectN = cutT = stopT = ph0 = tilt = 0;
  };

  // ---- actions ------------------------------------------------------------------

  W.give = k => (W.inv[k] && !W.inv[k].owned ? W.upgrade(k) : false);

  W.select = k => {
    if (!W.inv[k] || !W.inv[k].owned || k === W.cur || k === W.next) return;
    W.reloadT = 0; W.next = k; W.switchT = 0.36;
    audio.swap();
  };
  W.cycle = dir => {
    const owned = ORDER.filter(k => W.inv[k].owned), i = owned.indexOf(W.next || W.cur);
    W.select(owned[(i + dir + owned.length) % owned.length]);
  };

  W.reload = () => {
    const d = DEFS[W.cur], s = W.inv[W.cur];
    if (W.busy() || s.mag >= magSize(d) || s.reserve <= 0) return;
    W.reloadT = W.reloadMax = d.reload * G.mods.reload;
    const k = W.cur, mag = k === 'pistol' || k === 'smg' || k === 'arc';
    audio.reload(W.reloadMax, !mag);   // shells, bolts and breeches sound as the hands move (W.update)
    if (!mag && k !== 'rifle') return;
    // The spent magazine drops to the floor.
    const p = player, e = p.eye(), b = p.basis();
    fx.casing(e[0] + b.f[0] * 0.4 + b.r[0] * 0.15, e[1] - 0.3, e[2] + b.f[2] * 0.4 + b.r[2] * 0.15, p.vel.x, -0.5, p.vel.z, 2.6, 0x22262a);
  };

  function finishReload() {
    const d = DEFS[W.cur], s = W.inv[W.cur], n = Math.min(magSize(d) - s.mag, s.reserve);
    s.mag += n; s.reserve -= n;
  }

  // ---- shooting -------------------------------------------------------------------

  // The kick of one shot: the view model jumps back and up and springs home (W.update), and the view rocks.
  // The rock is a roll only: it leaves the crosshair where it is, so recoil on the aim is what it always was (recoilP, recoilY).
  function recoil(d, mult) {
    const f = FEEL[W.cur], k = d.kick * mult * lerp(1, 0.6, W.ads);
    SP[KZ] = Math.min(0.14, SP[KZ] + k * f[0]); SP[KR] = Math.min(0.32, SP[KR] + k * f[1]);
    SP[KY] += (Math.random() - 0.5) * k * f[2]; SP[KT] += (Math.random() - 0.5) * k * f[3];
    player.punch(0, (Math.random() - 0.5) * k * 14);
  }

  // A spent case out of the port on the right: brass, longer for the rifle line, a fat red hull for the shotgun line.
  function eject() {
    const p = player, sy = Math.sin(p.yaw), cy = Math.cos(p.yaw), v = rand(1.5, 2.6), sg = W.cur === 'shotgun';
    fx.casing(p.pos.x - sy * 0.45 + cy * 0.22, p.pos.y + p.eyeH - 0.16, p.pos.z - cy * 0.45 - sy * 0.22,
      cy * v + p.vel.x, rand(1.6, 2.6), -sy * v + p.vel.z, sg ? 1.7 : W.cur === 'rifle' ? 1.5 : 1, sg ? 0x8c1a14 : undefined);
    audio.casing();
  }

  // After a round is spent: under a fifth of the magazine every shot ticks, and the last one rings (fast guns tick every other round).
  function spent(d, s) {
    const m = magSize(d);
    if (s.mag <= m * 0.2 && !(d.rpm > 700 && s.mag & 1 && s.mag > 1)) audio.low(s.mag / m);
  }

  function hitscan(o, dir, d) {
    const max = d.range * 2.5, wh = level.raycast(o, dir, max), wt = wh ? wh.t : max;
    let hit = false, through = level.horde ? 2 : 0;   // against a horde every bullet passes through two bodies
    const dmg = d.dmg * G.mods.dmg;
    for (const h of enemies.raycast(o, dir, wt)) {
      const fall = h.t > d.range ? Math.max(0.3, 1 - (h.t - d.range) / d.range) : 1;   // damage fades past the rated range
      const pt = [o[0] + dir[0] * h.t, o[1] + dir[1] * h.t, o[2] + dir[2] * h.t];
      const killed = enemies.damage(h.e, dmg * fall, { head: h.head, dx: dir[0], dz: dir[2], x: pt[0], y: pt[1], z: pt[2] });
      hud.hit(killed, h.head);
      hit = true;
      if (d.burn && Math.random() < 0.25) G.ignite(pt[0], pt[2]);
      if (!d.pierce && through-- <= 0) return { end: pt, hit };
    }
    const end = [o[0] + dir[0] * wt, o[1] + dir[1] * wt, o[2] + dir[2] * wt];
    if (wh) {
      fx.burst(end[0], end[1], end[2], { n: 4, color: 0xffd080, speed: 3.5, life: 0.22, size: 0.045 });
      fx.burst(end[0], end[1], end[2], { n: 3, color: 0x4a4a48, speed: 1.2, life: 0.5, size: 0.1, grav: 2 });
      fx.decal(end[0], end[1], end[2], wh.n[0], wh.n[1], wh.n[2], d.pierce ? 0.22 : 0.13, 0x070707);
      if (wh.box && wh.box.barrel) level.damageBarrel(wh.box.barrel, d.dmg);
      else if (Math.random() < 0.3) audio.ricochet({ x: end[0], z: end[2] });
    }
    return { end, hit };
  }

  // Jagged lightning between two points, drawn as three short tracers.
  function bolt(a, b) {
    let prev = a;
    for (let i = 1; i <= 3; i++) {
      const pt = i === 3 ? b : [0, 1, 2].map(j => a[j] + (b[j] - a[j]) * i / 3 + rand(-0.22, 0.22));
      fx.tracer(prev, pt, 0x8ad4ff);
      prev = pt;
    }
  }

  function zap(d, s) {
    const p = player, eye = p.eye(), b = p.basis(), mid = e => [e.pos.x, e.pos.y + e.d.h * 0.6, e.pos.z];
    s.mag--; W.cool = 60 / d.rpm; G.stats.shots++;
    if (abilities.over > 0) { s.mag++; W.cool *= 0.6; } else spent(d, s);
    const muzzle = [0, 1, 2].map(i => eye[i] + b.f[i] * 0.7 + b.r[i] * 0.18 * (1 - W.ads) - b.u[i] * 0.12);
    // Lock onto the living enemy closest to the crosshair, inside a cone of about 20 degrees.
    let cur = null, bd = 0.94;
    for (const e of enemies.list) {
      if (e.dead) continue;
      const c = mid(e), v = [c[0] - eye[0], c[1] - eye[1], c[2] - eye[2]], l = Math.hypot(v[0], v[1], v[2]);
      if (l > d.range) continue;
      const dot = (v[0] * b.f[0] + v[1] * b.f[1] + v[2] * b.f[2]) / l;
      if (dot > bd && level.los(eye, c)) { bd = dot; cur = { e, c }; }
    }
    if (cur) {
      const seen = new Set();
      let from = muzzle, dmg = d.dmg;
      for (let n = 0; n <= d.chains && cur; n++) {
        bolt(from, cur.c); seen.add(cur.e);
        const killed = enemies.damage(cur.e, dmg, { dx: cur.c[0] - eye[0], dz: cur.c[2] - eye[2], x: cur.c[0], y: cur.c[1], z: cur.c[2] });
        if (n === 0 || killed) hud.hit(killed, false);
        from = cur.c; dmg *= 0.7;
        // Jump to the nearest enemy within 6 m that has not been hit by this bolt.
        let nd = 6;
        cur = null;
        for (const e of enemies.list) {
          if (e.dead || seen.has(e)) continue;
          const c = mid(e), dd = Math.hypot(c[0] - from[0], c[1] - from[1], c[2] - from[2]);
          if (dd < nd && level.los(from, c)) { nd = dd; cur = { e, c }; }
        }
      }
      G.stats.hits++;
    } else {
      const wh = level.raycast(eye, b.f, d.range), t = wh ? wh.t : d.range, end = [0, 1, 2].map(i => eye[i] + b.f[i] * t);
      bolt(muzzle, end);
      if (wh) {
        fx.burst(end[0], end[1], end[2], { n: 2, color: 0x8ad4ff, speed: 3, life: 0.2, size: 0.05 });
        if (wh.box && wh.box.barrel) level.damageBarrel(wh.box.barrel, d.dmg);
      }
    }
    p.recoilP += d.kick; recoil(d, 1);
    fx.flash('muzzle', muzzle, 0x6ac0ff, 40, 0.06);
    audio.arc();
    enemies.noise(p.pos.x, p.pos.z, 20);
  }

  // mult 2 = the shotgun's double blast: two shells at once, wider and harder to hold.
  // Flamethrower: every tick burns whatever stands in a short cone, walls permitting.
  function flame(d, s) {
    const p = player, eye = p.eye(), b = p.basis();
    s.mag--; W.cool = 60 / d.rpm; G.stats.shots++;
    if (abilities.over > 0) s.mag++;
    const muzzle = [0, 1, 2].map(i => eye[i] + b.f[i] * 0.8 + b.r[i] * 0.16 - b.u[i] * 0.12);
    let hit = false;
    for (const e of enemies.list) {
      if (e.dead) continue;
      const c = [e.pos.x, e.pos.y + e.d.h * 0.55, e.pos.z], v = [c[0] - eye[0], c[1] - eye[1], c[2] - eye[2]], l = Math.hypot(v[0], v[1], v[2]);
      if (l > d.range + e.d.r || (v[0] * b.f[0] + v[1] * b.f[1] + v[2] * b.f[2]) / l < 0.86) continue;
      if (l > 3 && !level.los(eye, c)) continue;
      enemies.damage(e, d.dmg, { dx: b.f[0], dz: b.f[2] });
      hit = true;
    }
    if (hit) { hud.hit(false, false); G.stats.hits++; }
    for (let i = 0; i < 2; i++) {
      const t = rand(0.5, d.range * 0.9);
      fx.burst(muzzle[0] + b.f[0] * t, muzzle[1] + b.f[1] * t, muzzle[2] + b.f[2] * t, { n: 1, color: Math.random() < 0.5 ? 0xff7a1a : 0xffc03a, speed: 1.2 + t * 0.2, life: 0.3, size: 0.12 + t * 0.05, grav: -3 });
    }
    fx.flash('muzzle', muzzle, 0xff8a2a, 30, 0.08);
    audio.flame();
    enemies.noise(p.pos.x, p.pos.z, 16);
  }

  function rocket(d, s) {
    const p = player, eye = p.eye(), b = p.basis();
    s.mag--; W.cool = 60 / d.rpm; G.stats.shots++;
    if (abilities.over > 0) s.mag++; else spent(d, s);
    for (let i = 0, n = d.cluster || 1; i < n; i++) {   // a cluster fans its rockets out sideways
      const side = (i - (n - 1) / 2) * 0.07, dir = [0, 1, 2].map(k => b.f[k] + b.r[k] * side), mesh = new THREE.Mesh(ROCKET_GEO, GREN_MAT);
      mesh.lookAt(dir[0], dir[1], dir[2]);
      world.add(mesh);
      W.live.push({ p: [0, 1, 2].map(k => eye[k] + dir[k] * 0.9 + b.r[k] * 0.15 - b.u[k] * 0.1), v: dir.map(x => x * 36), t: 4, rocket: d.dmg * G.mods.dmg, R: d.R || 5, mesh });
    }
    p.recoilP += d.kick; recoil(d, 1);
    flashT = 0.07; flash.scale.setScalar(1.8);
    fx.flash('muzzle', eye, 0xffa040, 90, 0.1);
    audio.shot('shotgun');
    enemies.noise(p.pos.x, p.pos.z, 32);
  }

  // T: a mine at your feet. It arms after a second and goes off when anything walks onto it.
  W.placeMine = () => {
    const p = player;
    if (W.mines <= 0 || p.dead || G.state !== 'playing') return;
    W.mines--;
    const mesh = new THREE.Mesh(MINE_GEO, GREN_MAT);
    mesh.position.set(p.pos.x, 0.05, p.pos.z);
    world.add(mesh);
    W.placed.push({ x: p.pos.x, z: p.pos.z, t: 0, scan: 0, mesh });
    audio.click();
  };

  // A blade's swing starts: it is drawn back, and lands a moment later (strike, called from W.update). The view leans into the wind-up.
  function swing(d) {
    W.cool = 60 / d.rpm * (abilities.over > 0 ? 0.6 : 1); W.meleeT = swingMax = Math.min(0.5, W.cool); G.stats.shots++;
    cutT = swingMax * 0.3; sweep = true;
    audio.swing(W.cur === 'axe');
    if (W.cur === 'axe') player.punch(0.5, 0); else player.punch(0, -0.6);
  }

  // The cut lands: the nearest `cleave` enemies within reach, inside the arc in front of you.
  function strike(d) {
    const p = player, fx0 = -Math.sin(p.yaw), fz0 = -Math.cos(p.yaw), hits = [];
    if (W.cur === 'axe') p.punch(-1.2, 0.3); else p.punch(-0.2, 1.4);
    fx.sprite('slash_02', p.pos.x + fx0 * 1.3, p.pos.y + 1.35, p.pos.z + fz0 * 1.3, { size: d.reach * 0.75, life: 0.14, add: true, color: d.slam ? 0xff8a3a : d.cleave > 4 ? 0x9adcff : 0xffffff });
    for (const e of enemies.list) {
      if (e.dead) continue;
      const dx = e.pos.x - p.pos.x, dz = e.pos.z - p.pos.z, l = Math.hypot(dx, dz) || 0.01;
      if (l < d.reach + e.d.r && (dx * fx0 + dz * fz0) / l > d.arc && Math.abs(e.pos.y - p.pos.y) < 1.8) hits.push([l, e]);
    }
    hits.sort((a, b) => a[0] - b[0]);
    for (const [, e] of hits.slice(0, d.cleave)) {
      const killed = enemies.damage(e, d.dmg * G.mods.dmg * G.mods.melee, { dx: fx0, dz: fz0, x: e.pos.x, y: e.pos.y + e.d.h * 0.6, z: e.pos.z });
      hud.hit(killed, false);
      if (!killed && !e.d.boss && d.stun) { e.stag = Math.max(e.stag || 0, d.stun); e.vx += fx0 * 6; e.vz += fz0 * 6; }
    }
    if (hits.length) { G.stats.hits++; G.shake = Math.max(G.shake, d.stun ? 0.22 : 0.12); stopT = d.stun ? 0.07 : 0.035; audio.melee(); }
    if (d.slam && hits.length) G.explode(p.pos.x + fx0 * 2, 0.6, p.pos.z + fz0 * 2, d.slam[0], d.slam[1] * G.mods.dmg, true);
  }

  function shoot(d, s, mult = 1) {
    if (d.melee) { swing(d); return; }
    if (d.arc) { zap(d, s); return; }
    if (d.flame) { flame(d, s); return; }
    if (d.rocket) { rocket(d, s); return; }
    const p = player, eye = p.eye(), b = p.basis();
    s.mag -= mult; W.cool = 60 / d.rpm * (mult > 1 ? 1.3 : 1); G.stats.shots++;
    if (abilities.over > 0) { s.mag += mult; W.cool *= 0.6; } else spent(d, s);   // Overdrive: free ammo, faster fire
    let spread = (d.spread + W.bloom + Math.hypot(p.vel.x, p.vel.z) / 8 * 0.03 + (p.onGround ? 0 : 0.04)) * G.mods.spread * (mult > 1 ? 1.5 : 1);
    spread *= lerp(1, d.scope ? 0.02 : 0.35, W.ads) * lerp(1, 0.75, p.crouch);
    const side = 0.18 * (1 - W.ads);
    const muzzle = [0, 1, 2].map(i => eye[i] + b.f[i] * 0.7 + b.r[i] * side - b.u[i] * 0.12);
    let any = false;
    for (let i = 0; i < d.pellets * mult; i++) {
      const a = Math.random() * 6.283, r = Math.sqrt(Math.random()) * spread, sx = Math.cos(a) * r, sy = Math.sin(a) * r;
      const dir = [0, 1, 2].map(k => b.f[k] + b.r[k] * sx + b.u[k] * sy), l = Math.hypot(dir[0], dir[1], dir[2]);
      dir[0] /= l; dir[1] /= l; dir[2] /= l;
      const res = hitscan(eye, dir, d);
      any = any || res.hit;
      if (d.boom && res.hit) G.explode(res.end[0], res.end[1], res.end[2], d.boom, d.dmg * 0.5 * G.mods.dmg, true);   // explosive rounds
      if (i % 3 === 0) fx.tracer(muzzle, res.end, d.pierce ? 0x9ad0ff : 0xffe2a0);
    }
    if (any) G.stats.hits++;
    W.bloom = Math.min(0.06, W.bloom + d.bloom);

    const k = d.kick * G.mods.spread * lerp(1, 0.7, W.ads) * (mult > 1 ? 1.6 : 1);
    p.recoilP += k; p.recoilY += (Math.random() - 0.5) * k * 0.7;
    recoil(d, mult > 1 ? 1.6 : 1);
    flashT = 0.05; flash.rotation.z = Math.random() * 6.283; flash.scale.setScalar(rand(0.7, 1.2) * (d.pellets > 1 ? 1.6 : d.pierce ? 1.5 : 1));
    fx.flash('muzzle', muzzle, 0xffc060, 55 * (1 + d.kick * 12), 0.06 + d.kick * 0.4);   // heavy guns light more of the street, for longer
    // A pump or a bolt keeps the case until the action is worked (W.update); the rest throw it at once. The railgun has none.
    if (W.cur === 'rifle' || (W.cur === 'shotgun' && !d.auto)) { cyc = cycMax = Math.min(W.cur === 'rifle' ? 0.9 : 0.62, W.cool * 0.75); ejectN = W.cur === 'rifle' && s.tier === 3 ? 0 : mult; }
    else for (let i = 0; i < mult; i++) eject();
    audio.shot(W.cur, s.tier);
    enemies.noise(p.pos.x, p.pos.z, 32);
  }

  // Alternate fire: the shotgun empties two shells at once, the pistol fires a three-round burst.
  W.alt = () => {
    const d = DEFS[W.cur], s = W.inv[W.cur];
    if (W.busy() || W.cool > 0 || player.dead || G.state !== 'playing') return;
    if (W.cur === 'shotgun' && s.mag >= 2) shoot(d, s, 2);
    else if (W.cur === 'pistol' && s.mag > 0) W.burst = 3;
    else audio.dry();
  };

  // Shove: hits and throws back everything within arm's reach in front of the player.
  W.melee = () => {
    const p = player;
    if (W.meleeT > 0 || p.dead || G.state !== 'playing') return;
    W.meleeT = swingMax = 0.55; sweep = false; W.reloadT = 0;
    audio.melee(); p.punch(-0.6, 0.4);
    const fx0 = -Math.sin(p.yaw), fz0 = -Math.cos(p.yaw);
    for (const e of enemies.list) {
      if (e.dead) continue;
      const dx = e.pos.x - p.pos.x, dz = e.pos.z - p.pos.z, l = Math.hypot(dx, dz) || 0.01;
      if (l > 2.3 + e.d.r || (dx * fx0 + dz * fz0) / l < 0.35 || Math.abs(e.pos.y - p.pos.y) > 1.6) continue;
      const killed = enemies.damage(e, 40 * G.mods.melee, { dx: fx0, dz: fz0, x: e.pos.x, y: e.pos.y + e.d.h * 0.6, z: e.pos.z });
      hud.hit(killed, false);
      if (!killed && !e.d.boss && e.type !== 'brute') { e.vx += fx0 * 9; e.vz += fz0 * 9; e.stag = 0.5; e.leap = false; e.pos.y = 0; }
    }
    G.shake = Math.max(G.shake, 0.15);
  };

  // One round from a mounted heavy gun (vehicle.js decides when).
  const HEAVY = { dmg: 34, range: 80, pierce: false };
  W.heavyShot = () => {
    const p = player, eye = p.eye(), b = p.basis(), sx = rand(-0.012, 0.012), sy = rand(-0.012, 0.012);
    const dir = [0, 1, 2].map(i => b.f[i] + b.r[i] * sx + b.u[i] * sy), l = Math.hypot(dir[0], dir[1], dir[2]);
    dir[0] /= l; dir[1] /= l; dir[2] /= l;
    const muzzle = [0, 1, 2].map(i => eye[i] + b.f[i] * 1.6 - b.u[i] * 0.3), res = hitscan(eye, dir, HEAVY);
    G.stats.shots++;
    if (res.hit) G.stats.hits++;
    fx.tracer(muzzle, res.end, 0xffd070);
    fx.flash('muzzle', muzzle, 0xffc060, 70, 0.05);
    p.recoilP += 0.004; G.shake = Math.max(G.shake, 0.12);
    audio.shot('minigun');
    enemies.noise(p.pos.x, p.pos.z, 32);
  };

  W.throwGrenade = () => {
    if (W.grenades <= 0 || G.state !== 'playing' || player.dead) return;
    W.grenades--;
    const p = player, eye = p.eye(), b = p.basis(), mesh = new THREE.Mesh(GREN_GEO, GREN_MAT);
    world.add(mesh);
    W.live.push({
      p: [0, 1, 2].map(i => eye[i] + b.f[i] * 0.5 - b.u[i] * 0.1),
      v: [b.f[0] * 15 + p.vel.x * 0.5, b.f[1] * 15 + 3.5, b.f[2] * 15 + p.vel.z * 0.5], t: 2.2, mesh,
    });
    audio.swap();
  };

  // Blast at a point: hurts enemies and the player in line of sight, sets off nearby barrels.
  // friendly: true = the player takes nothing (own abilities); a number scales what the player takes.
  function explode(x, y, z, R, dmg, friendly) {
    const self = friendly === true ? 0 : friendly || 1;
    const p = player, src = [x, Math.max(y, 0.5), z];
    blast(x, y, z, R);
    net.boom(x, y, z, R, dmg, self);   // co-op: the others see it too
    enemies.noise(x, z, 45);
    for (const e of enemies.list) {
      if (e.dead) continue;
      const c = [e.pos.x, e.pos.y + e.d.h * 0.5, e.pos.z], dist = Math.hypot(c[0] - x, c[1] - y, c[2] - z);
      if (dist < R && level.los(src, c) && enemies.damage(e, dmg * (1 - dist / R * 0.8), { boom: true, dx: c[0] - x, dz: c[2] - z, x: c[0], y: c[1], z: c[2] })) hud.hit(true, false);
    }
    const pc = [p.pos.x, p.pos.y + 0.9, p.pos.z], pd = Math.hypot(pc[0] - x, pc[1] - y, pc[2] - z);
    if (self && pd < R && level.los(src, pc)) p.damage(dmg * 0.45 * self * (1 - pd / R), { x, z });
    for (const bar of level.barrels) if (!bar.dead && Math.hypot(bar.x - x, bar.z - z) < R * 0.8) level.damageBarrel(bar, 999);
  }

  // What a blast looks and sounds like, without the damage (in co-op, another player's explosion is only this).
  function blast(x, y, z, R) {
    fx.burst(x, y, z, { n: 36, color: 0xffa030, speed: 11, life: 0.6, size: 0.14, grav: 9 });
    fx.burst(x, y, z, { n: 14, color: 0x3a3632, speed: 4, life: 1.1, size: 0.28, grav: -1.5 });
    fx.flash('boom', [x, y + 0.4, z], 0xff8030, 700, 0.35);
    fx.sprite('explosion00', x, y + 0.8, z, { size: R * 0.5, grow: R * 1.6, life: 0.45, add: true });
    fx.sprite('blackSmoke12', x, y + 1.2, z, { size: R * 0.5, grow: R * 0.5, life: 1.6, rise: 1.6, opacity: 0.7 });
    fx.decal(x, 0, z, 0, 1, 0, 3.4, 0x050505);
    audio.explosion({ x, z });
    const p = player, dx = x - p.pos.x, dz = z - p.pos.z, k = clamp(1.4 - Math.hypot(dx, p.pos.y + 0.9 - y, dz) / 14, 0, 1);
    G.shake = Math.max(G.shake, k);
    if (k > 0.2) {   // close enough to feel: the view is thrown away from the blast and the HUD jumps
      const l = Math.hypot(dx, dz) || 1, sy = Math.sin(p.yaw), cy = Math.cos(p.yaw);
      p.punch(k * (1 - 1.6 * (dx * sy + dz * cy) / l), k * 2.5 * (dx * cy - dz * sy) / l);
      hud.punch(k);
    }
  }
  W.blast = blast;

  function updateGrenades(dt) {
    for (let i = W.live.length - 1; i >= 0; i--) {
      const g = W.live[i];
      g.t -= dt;
      if (!g.rocket) g.v[1] -= 18 * dt;
      const sp = Math.hypot(g.v[0], g.v[1], g.v[2]), d = [g.v[0] / sp, g.v[1] / sp, g.v[2] / sp];
      const h = level.raycast(g.p, d, sp * dt + 0.1);
      if (g.rocket) {   // straight flight; bursts on a wall, on a body, or when its fuel runs out
        let near = !!h || g.t <= 0;
        if (!near) for (const e of enemies.list) if (!e.dead && Math.hypot(e.pos.x - g.p[0], e.pos.z - g.p[2]) < e.d.r + 0.7 && g.p[1] < e.d.h + 0.4) { near = true; break; }
        if (near) { world.remove(g.mesh); W.live.splice(i, 1); explode(g.p[0], g.p[1], g.p[2], g.R || 6.5, g.rocket, 0.5); continue; }
        for (let a = 0; a < 3; a++) g.p[a] += g.v[a] * dt;
        g.mesh.position.set(g.p[0], g.p[1], g.p[2]);
        fx.burst(g.p[0], g.p[1], g.p[2], { n: 1, color: 0x8a8580, speed: 0.6, life: 0.5, size: 0.14, grav: -1 });
        continue;
      }
      if (h) {
        // Bounce: reflect off the surface, lose energy.
        for (let a = 0; a < 3; a++) g.p[a] += d[a] * Math.max(0, h.t - 0.1);
        const vn = g.v[0] * h.n[0] + g.v[1] * h.n[1] + g.v[2] * h.n[2];
        for (let a = 0; a < 3; a++) g.v[a] = (g.v[a] - 1.45 * vn * h.n[a]) * 0.75;
        if (sp > 3) audio.bounce({ x: g.p[0], z: g.p[2] });
      } else for (let a = 0; a < 3; a++) g.p[a] += g.v[a] * dt;
      g.mesh.position.set(g.p[0], g.p[1], g.p[2]); g.mesh.rotation.x += dt * 8;
      if (g.t <= 0) { world.remove(g.mesh); W.live.splice(i, 1); explode(g.p[0], g.p[1], g.p[2], 7, 170); }
    }
  }

  function updateMines(dt) {
    for (let i = W.placed.length - 1; i >= 0; i--) {
      const m = W.placed[i];
      m.t += dt; m.scan -= dt;
      if (m.t < 1 || m.scan > 0) continue;
      m.scan = 0.1;
      let trip = false;
      for (const e of enemies.list) if (!e.dead && Math.hypot(e.pos.x - m.x, e.pos.z - m.z) < e.d.r + 1.3) { trip = true; break; }
      if (!trip) continue;
      world.remove(m.mesh); W.placed.splice(i, 1);
      explode(m.x, 0.4, m.z, 6, 240, 0.3);
    }
  }

  // ---- frame update ------------------------------------------------------------------

  W.update = dt => {
    const p = player, inp = G.input;
    updateGrenades(dt); updateMines(dt);
    W.cool -= dt;
    root.visible = !p.dead && !vehicle.driving && !vehicle.mount;   // no hand weapon when dead, driving or on a gun
    if (!root.visible) { W.ads = 0; W.spinT = 0; cutT = 0; return; }

    if (W.switchT > 0) {
      W.switchT -= dt;
      if (W.next && W.switchT <= 0.18) {   // swap models at the bottom of the lower/raise motion
        models[W.cur].visible = false; W.last = W.cur; W.cur = W.next; W.next = null; models[W.cur].visible = true; W.cool = 0; W.burst = 0; cyc = ejectN = 0;   // the old weapon's cooldown does not carry over
      }
    }
    if (W.reloadT > 0) { W.reloadT -= dt; if (W.reloadT <= 0) finishReload(); }

    const d = DEFS[W.cur], s = W.inv[W.cur], busy = W.busy();
    W.ads = approach(W.ads, inp.ads && !busy && !p.sprinting ? 1 : 0, dt * 7);

    const firing = inp.fire || inp.tap;
    inp.tap = false;
    if (!firing) W.held = false;
    // The minigun has to spin up before it fires, and its barrels keep turning as it winds down.
    W.spinT = d.spin && firing && !busy && s.mag > 0 ? Math.min(1, W.spinT + dt / 0.55) : Math.max(0, W.spinT - dt * 1.5);
    if (models.minigun.userData.barrels) models.minigun.userData.barrels.rotation.z += W.spinT * dt * 30;
    if (firing && !busy && W.cool <= 0 && (d.auto || !W.held) && (!d.spin || W.spinT >= 1 || s.mag === 0)) {
      W.held = true; W.burst = 0;
      if (s.mag > 0) shoot(d, s);
      else { audio.dry(); SP[KR] += 0.012; W.cool = 0.25; W.reload(); }
    }
    if (W.burst > 0 && !busy && W.cool <= 0) {   // pistol burst in progress
      if (W.cur === 'pistol' && s.mag > 0) { shoot(d, s); W.cool = 0.075; W.burst--; } else W.burst = 0;
    }
    if (stopT > 0) stopT -= dt; else W.meleeT = Math.max(0, W.meleeT - dt);   // a blow that lands holds the blade for an instant
    if (cutT > 0 && (cutT -= dt) <= 0 && d.melee) strike(d);
    if (s.mag === 0 && s.reserve > 0 && !busy && W.cool <= 0) W.reload();   // auto-reload on empty
    W.bloom = Math.max(0, W.bloom - dt * 0.05);

    // View-model pose: hip/ADS blend, sway behind the mouse, walk bob, strafe tilt, landing dip, recoil springs, reload, switch drop, sprint tilt.
    const t = W.ads, k = W.cur, hs = Math.min(1, Math.hypot(p.vel.x, p.vel.z) / 5), run = p.sprinting ? 1 : 0, bobK = (p.onGround ? hs : 0) * (1 - t * 0.85) * (1 + run * 0.5);
    swayX = lerp(swayX, clamp(-p.lookDX * 0.0012, -0.04, 0.04), Math.min(1, dt * 10));
    swayY = lerp(swayY, clamp(p.lookDY * 0.0012, -0.04, 0.04), Math.min(1, dt * 10));
    tilt = lerp(tilt, clamp((p.vel.x * Math.cos(p.yaw) - p.vel.z * Math.sin(p.yaw)) / 5, -1.6, 1.6) * (1 - t * 0.7), Math.min(1, dt * 8));   // sideways speed: the weapon leans with the strafe
    const f = FEEL[k] || FEEL.pistol;
    if (p.landV) SP[DIP + 1] -= Math.min(1.1, p.landV * 0.09);   // touching down drives the weapon low, and it springs back
    spring(KZ, f[4], f[5], dt); spring(KR, f[4], f[5], dt); spring(KY, f[4], f[5], dt); spring(KT, f[4], f[5], dt); spring(DIP, 120, 13, dt);

    // Reload, by family. ry rx rz rp: the weapon drops, tips up, rolls, is tugged back. lh lz: the left hand drops, slides back. pz: pump travel. mo: magazine out.
    const ph = W.reloadT > 0 ? 1 - W.reloadT / W.reloadMax : 0;
    let ry = 0, rx = 0, rz = 0, rp = 0, lh = 0, lz = 0, pz = 0, mo = 0;
    if (ph > 0) {
      const hold = smooth(Math.min(1, ph / 0.12, (1 - ph) / 0.12));
      if (k === 'shotgun') {           // rolled on its side, four shells thumbed in, then the pump is racked
        const u = (ph - 0.14) / 0.62, feed = u > 0 && u < 1 ? Math.abs(Math.sin(Math.PI * 4 * u)) : 0;
        ry = feed * 0.012 - hold * 0.05; rx = hold * 0.3; rz = hold * 0.7; lz = feed * 0.14; lh = hold * 0.15 * (1 - feed);
        pz = hump(ph, 0.8, 0.96) * 0.11;
        if (u > 0 && u < 1 && Math.floor(u * 4 + 0.5) > Math.floor((ph0 - 0.14) / 0.62 * 4 + 0.5)) audio.shell();
        if (ph0 < 0.82 && ph >= 0.82) audio.rack();
      } else if (k === 'launcher') {   // muzzle up, a round pushed in at the breech, snapped shut
        ry = -hold * 0.1; rx = hold * 0.6 - hump(ph, 0.8, 0.95) * 0.18; rz = hold * 0.3; lz = hump(ph, 0.22, 0.72) * 0.22;
        if (ph0 < 0.5 && ph >= 0.5) audio.shell();
        if (ph0 < 0.84 && ph >= 0.84) audio.rack();
      } else {                         // magazine out, a fresh one brought up and slapped home; the rifle line then works its bolt
        mo = lh = ph < 0.1 || ph > 0.55 ? 0 : ph < 0.24 ? ((ph - 0.1) / 0.14) ** 2 : ph < 0.38 ? 1 : 1 - smooth((ph - 0.38) / 0.17);
        ry = hump(ph, 0.52, 0.64) * 0.02 - hold * 0.09; rx = hold * 0.42; rz = hold * 0.5;
        if (k === 'rifle') {
          const bolt = hump(ph, 0.68, 0.94);
          rz -= bolt * 0.25; rp = bolt * 0.04;
          if (ph0 < 0.55 && ph >= 0.55) audio.shell();
          if (ph0 < 0.72 && ph >= 0.72) audio.rack();
        } else rp = hump(ph, 0.8, 0.95) * 0.035;
      }
    }
    ph0 = ph;
    // The action after a shot: the pump is racked or the bolt is worked, and that is when the empty case leaves.
    let act = 0;
    if (cyc > 0) {
      const q0 = 1 - cyc / cycMax;
      cyc = Math.max(0, cyc - dt);
      const q = 1 - cyc / cycMax;
      if (q0 < 0.3 && q >= 0.3) { audio.rack(); for (; ejectN > 0; ejectN--) eject(); }
      act = hump(q, 0.3, 1);
      if (k === 'rifle') { rz += act * 0.2; rx += act * 0.08; rp += act * 0.03; ry -= act * 0.015; } else { pz += act * 0.11; rp += act * 0.012; }
    }
    const sw = W.switchT > 0 ? Math.sin(Math.PI * (1 - W.switchT / 0.36)) : 0;
    root.position.set(
      lerp(d.hip[0], d.ads[0], t) + swayX + Math.cos(p.bob) * 0.014 * bobK - run * 0.05 - tilt * 0.008,
      lerp(d.hip[1], d.ads[1], t) + swayY - Math.abs(Math.sin(p.bob)) * 0.016 * bobK + ry - sw * 0.3 - p.vel.y * 0.004 - run * 0.03 + SP[DIP] + SP[KR] * 0.05 + Math.sin(G.time * 1.7) * 0.0025 * (1 - hs) * (1 - t),
      lerp(d.hip[2], d.ads[2], t) + SP[KZ] + rp);
    root.rotation.set(SP[KR] + rx - sw * 0.9 - run * 0.25 + SP[DIP] * 1.4, swayX * 2 + run * 0.5 + SP[KY], -swayX * 3 + rz + SP[KT] - tilt * 0.07 + Math.cos(p.bob) * 0.01 * bobK);
    const mg = models[k].userData.mag, hand = models[k].userData.lh;
    if (mg) {
      if (mg.userData.y === undefined) mg.userData.y = mg.position.y;
      mg.position.y = mg.userData.y - mo * 0.32;
    }
    if (hand) for (let i = 0; i < hand.length; i++) { hand[i].position.y = hand[i].userData.py - lh * 0.3; hand[i].position.z = hand[i].userData.pz + lz + pz; }
    if (models.shotgun.userData.pump) models.shotgun.userData.pump.position.z = pz - 0.3;
    if (W.meleeT > 0) {
      const q = 1 - W.meleeT / swingMax, o = root.position, r = root.rotation;
      if (sweep) {
        // A blade: drawn back (a falls to -1), cut through (rises to +1), then a slow follow-through home. The knife line slashes across, the axe line chops down.
        const a = q < 0.2 ? -Math.sin(q * 7.854) : q < 0.42 ? -Math.cos((q - 0.2) * 14.28) : 1 - smooth((q - 0.42) / 0.58), w = Math.max(0, -a), c = Math.max(0, a);
        if (k === 'axe') { o.x -= c * 0.06; o.y += w * 0.1 - c * 0.14; o.z += w * 0.08 - c * 0.22; r.x += w * 0.9 - c * 0.95; r.z += c * 0.25 - w * 0.15; }
        else { o.x += w * 0.09 - c * 0.24; o.y += w * 0.03 - c * 0.05; o.z += w * 0.05 - c * 0.16; r.x -= c * 0.2; r.y += c * 0.9 - w * 0.5; r.z += c * 0.7 - w * 0.4; }
      } else {   // shove: the weapon punches forward and across
        const ml = Math.sin(Math.PI * q);
        o.x -= ml * 0.12; o.z -= ml * 0.2; r.x -= ml * 0.3; r.z += ml * 0.7;
      }
    }

    flashT -= dt;
    flash.visible = flashT > 0;
    flash.position.set(0, 0.03, d.muzzle - 0.08);
    models[W.cur].visible = !(d.scope && t > 0.9);   // the scope overlay replaces the rifle model
    hemi.intensity = (p.lightOn ? 3.2 : 1.6) + (flashT > 0 ? 3 : 0);   // the flash lights the weapon and the hands too
  };

  return W;
})();

'use strict';
// Main: renderer, input, game states, waves, upgrades, settings, and the window.FPS test hook.

(() => {
  const $ = id => document.getElementById(id);
  const canvas = $('view');
  const SAVE = 'hollow-nine';
  let sunBase = 1, boltT = 6, boltFlash = 0;   // lightning: time to the next strike, and how long the flash lasts
  // Weather and time of day: multipliers on the map's own light and fog, and what they do to the dead.
  // speed: how fast they walk. ring: how near they may rise on the huge maps. fire: how long flames last outdoors.
  const WX = {
    clear: { amb: 1, sun: 1, fog: 1, torch: 1, speed: 1, ring: [30, 55], fire: 1 },
    night: { amb: 0.3, sun: 0.12, fog: 1.3, torch: 2.6, bg: 0x05070c, speed: 1.1, ring: [24, 45], fire: 1 },
    fog: { amb: 0.85, sun: 0.45, fog: 4.2, torch: 1.2, bg: 0x9aa4a8, speed: 1, ring: [16, 30], fire: 1 },
    rain: { amb: 0.7, sun: 0.45, fog: 1.9, torch: 1.4, bg: 0x4a545c, rain: 1, speed: 0.92, ring: [26, 48], fire: 0.5 },
    storm: { amb: 0.4, sun: 0.2, fog: 2.3, torch: 2.2, bg: 0x161b21, rain: 2, lightning: true, speed: 1.15, ring: [22, 42], fire: 0.5 },
  };
  let ready = null, kiosk = null;   // kiosk: the trader's stall, moved to level.shop at the start of every run   // resolves once the model pack has loaded or failed
  // In a co-op room the host's choices (map, difficulty, weather) rule the run for everyone; alone, the settings do.
  const cfg = () => net.cfg || G.settings;
  let renderer, scene, camera, ambient, sun, last = 0, menuT = 0, fpsN = 0, fpsT = 0;
  const mouse = { x: window.innerWidth / 2, y: window.innerHeight / 2 };   // last pointer position, for free-mouse mode

  // Enemy counts per wave (scaled by difficulty). Wave 4 brings the Brood Mother, the last one the Warden.
  const WAVES = [
    { crawler: 5 },
    { crawler: 5, husk: 3 },
    { crawler: 5, husk: 3, spitter: 2 },
    { matron: 1, crawler: 3, husk: 3 },
    { stalker: 3, husk: 5, spitter: 2, brute: 1 },
    { crawler: 8, husk: 6, brute: 2, spitter: 3, stalker: 2 },
    { crawler: 9, husk: 7, brute: 3, spitter: 3, stalker: 4 },
    { warden: 1, husk: 3, crawler: 4, spitter: 2 },
  ];
  // Horde mode (The Depot): zombies per wave, and how many may be alive at once for each graphics quality.
  // The first horde wave has HORDE_N of the dead; every wave after it has 1.2 times the one before.
  const HORDE_N = 185, HORDE_WAVES = 8;
  const HORDE_CAP = { low: 400, medium: 800, high: 1200 };
  const HORDE_BOSS = { 2: 'butcher', 4: 'maw', 5: 'hive', 6: 'bloom', 7: 'shepherd', 8: 'titan' };   // six bosses over the eight waves
  const RUSH = ['butcher', 'maw', 'hive', 'bloom', 'shepherd', 'titan'];                               // boss rush order; endless cycles through them
  // Missions (settings.rules) replace the waves on the huge maps. rate: zombies rising per second, cap: most alive at once.
  const MISSIONS = {
    hold: { title: 'HOLD THE BASE', text: 'Four minutes. Do not let the fence fall.', rate: 26, cap: 500 },
    clear: { title: 'CLEAR THE DISTRICT', text: 'A nest of them sleeps at the beacon. Wipe it out.', rate: 5, cap: 120 },
    escort: { title: 'ESCORT THE TRUCK', text: 'Drive the pickup to the beacon. Lose it and the mission is over.', rate: 16, cap: 350 },
    beacons: { title: 'LIGHT THE BEACONS', text: 'Three beacons, each further out. Stand by one for twenty seconds to light it.', rate: 12, cap: 300 },
  };
  const BOSS_INTRO = {
    butcher: 'The Butcher is coming. It lunges: keep your distance.',
    hive: 'The Hive is coming. It breeds draggers and bursts when it dies.',
    shepherd: 'The Shepherd is coming. Thin its flock or your bullets barely hurt it.',
    maw: 'The Gravemaw hunts with them. Leave the lane on the ground before it runs.',
    bloom: 'The Rotbloom is coming. Near it, spores swell where you are heading: keep moving.',
    titan: 'The Titan walks with them. Jump when the red ring appears.',
  };

  // Permanent unlocks, bought in the armoury with credits (earned from score at the end of every run).
  const UNLOCKS = [
    { id: 'skin', name: 'Thick Skin', desc: '+25 max health', cost: 150 },
    { id: 'pockets', name: 'Deep Pockets', desc: '+50% reserve ammo', cost: 200 },
    { id: 'shotgun', name: 'Head Start', desc: 'Begin with the GRAVEDIGGER', cost: 250 },
    { id: 'rifle', name: 'Marksman', desc: 'Begin with the NEEDLE', cost: 300 },
    { id: 'study', name: 'Quick Study', desc: 'Skills recharge 20% faster', cost: 350 },
    { id: 'arc', name: 'Spark', desc: 'Begin with the ARCLIGHT', cost: 500 },
    { id: 'wind', name: 'Second Wind', desc: 'Once per run, survive a killing blow', cost: 600 },
  ];

  // Daily challenge: two of these, chosen by the date; a daily run pays double credits.
  const DAILY = [
    { name: 'Glass', desc: 'max health 60', set: d => { d.maxHp = 60; } },
    { name: 'Swarm', desc: '40% more enemies', set: d => { d.count = 1.4; } },
    { name: 'Thick Hides', desc: 'enemies have 50% more health', set: d => { d.ehp = 1.5; } },
    { name: 'Scarce', desc: 'pickups give half', set: d => { d.loot = 0.5; } },
    { name: 'Brawl', desc: 'shove hits x3, half the reserve ammo', set: d => { d.melee = 3; d.ammo = 0.5; } },
    { name: 'Dim', desc: 'the lights are failing', set: d => { d.dim = 0.35; } },
  ];
  const today = () => new Date().toISOString().slice(0, 10);
  function dailyFor(date) {
    let h = 0;
    for (const c of date) h = (h * 31 + c.charCodeAt(0)) >>> 0;
    const a = h % DAILY.length, b = (a + 1 + (h >>> 8) % (DAILY.length - 1)) % DAILY.length;
    const d = { date, names: DAILY[a].name + ' + ' + DAILY[b].name, desc: DAILY[a].desc + '; ' + DAILY[b].desc, maxHp: 0, count: 1, ehp: 1, loot: 1, melee: 1, ammo: 1, dim: 1 };
    DAILY[a].set(d); DAILY[b].set(d);
    return d;
  }

  const BOSS_LINES = {
    matron: ['THE BROOD MOTHER', 'She breeds while she lives. Kill her fast.'],
    warden: ['FINAL WAVE', 'The Warden is awake. Shoot the core. Jump the shockwave.'],
  };
  G.totalWaves = WAVES.length;

  // The trader's supplies (the weapon lines come from weapons.TIERS). Money comes from kills.
  const SUPPLIES = [
    { id: 'ammo', name: 'Ammunition', desc: 'Every weapon and grenade filled', cost: 150 },
    { id: 'med', name: 'Medkit', desc: '+60 health', cost: 200 },
    { id: 'armor', name: 'Armour plate', desc: '+50 armour', cost: 250 },
    { id: 'mines', name: '3 mines', desc: 'T to place', cost: 300 },
    { id: 'bars', name: '3 barricades', desc: 'H to build', cost: 250 },
    { id: 'turret', name: 'Turret', desc: 'Y to place, lasts a minute', cost: 600 },
    { id: 'turretUp', name: 'Turret upgrade', desc: 'Harder hits, longer life, then rockets', cost: 800 },
    { id: 'repair', name: 'Repair the walls', desc: 'Every fence and wall segment rebuilt', cost: 500, wall: true },
    { id: 'service', name: 'Service the vehicles', desc: 'Fuel and repairs', cost: 300, cars: true },
  ];
  // Each operator's look in first person: [gloves, sleeves].
  const SKINS = { pyro: [0x2a1a14, 0xb0401c], volt: [0x1c2230, 0x2e6ad0], mech: [0x2a2d31, 0x6a7078], frost: [0x22303a, 0x9fd8ff], medic: [0xe8e8e0, 0x2f8a5a],
    shade: [0x0c0c10, 0x2a1a3a], breaker: [0x3a2a1a, 0xc8a020], warden: [0x1a2a1a, 0x4b5a3a], hunter: [0x4a3a26, 0x6a4a2a], oracle: [0xe8dcc0, 0xd0a040] };
  // Pictures (assets/icons) for the trader's rows; the tree's nodes name their own (abilities.nodeInfo).
  const ICON = n => `assets/icons/${n}.png`;
  const SHOP_ICON = { knife: 'sword', axe: 'dice_sword', pistol: 'target', smg: 'tokens_stack', shotgun: 'card_target', rifle: 'zoomIn', arc: 'power', launcher: 'exploding',
    ammo: 'pouch', med: 'suit_hearts', armor: 'shield', mines: 'warning', bars: 'structure_wall', turret: 'structure_tower', turretUp: 'wrench', repair: 'resource_iron', service: 'gear' };
  const TRADER = 50;   // seconds the trader stays open between waves
  const WKEYS = ['Digit5', 'Digit6', 'Digit7', 'Digit8', 'Digit9', 'Digit0', 'Minus', 'Equal'];   // the eight weapon lines
  // An item the shop does not sell here, or that is used up.
  const unsold = it => (it.wall && !level.wallCells.length) || (it.cars && !vehicle.cars.length) || (it.id === 'turretUp' && G.build.turretLv >= 3);

  // ---- settings ------------------------------------------------------------------

  function load() {
    try { return JSON.parse(localStorage.getItem(SAVE)) || {}; } catch (e) { return {}; }
  }
  function save(patch) {
    try { localStorage.setItem(SAVE, JSON.stringify(Object.assign(load(), patch))); } catch (e) { /* private mode: play without saving */ }
  }

  // Frame-rate guard: when a run stays under 40 frames a second the picture is drawn at a lower resolution, and it
  // comes back once there has been room for a while. Counted in the half-second samples of the FPS counter.
  let basePR = 1, resScale = 1, slowN = 0, fastN = 0, waitN = 0, topFps = 0, probe = 0, probeFps = 0, guardOff = false;
  function guard(fps) {
    if (guardOff || G.state !== 'playing' || document.hidden || G.time < 5) { slowN = fastN = 0; return; }   // the first seconds of a run stutter on their own
    topFps = Math.max(topFps, Math.min(60, fps));   // "fast" is measured against the best this screen has shown: not every screen runs at 60
    let to = resScale;
    if (probe && --probe === 0 && fps < probeFps * 1.1) { to = Math.min(1, resScale + 0.15); guardOff = true; }   // the drop bought nothing: the limit is not the graphics card, so the picture is left alone from here on
    else {
      slowN = fps < 40 ? slowN + 1 : 0; fastN = fps > topFps * 0.93 ? fastN + 1 : 0; waitN--;
      if (slowN >= 4 && resScale > 0.55 && !probe) { to = resScale - 0.15; waitN = 120; probe = 4; probeFps = fps; }   // two slow seconds: step down, and stay down for a minute
      else if (fastN >= 12 && resScale < 1 && waitN <= 0) to = Math.min(1, resScale + 0.15);
    }
    if (to === resScale) return;
    resScale = to; slowN = fastN = 0;
    renderer.setPixelRatio(Math.max(0.5, basePR * resScale));
  }

  function applySettings() {
    const s = G.settings, dpr = window.devicePixelRatio || 1;
    basePR = { low: 0.6, medium: Math.min(dpr, 1), high: Math.min(dpr, 1.5) }[s.quality] || 1;
    renderer.setPixelRatio(Math.max(0.5, basePR * resScale));
    renderer.setSize(window.innerWidth, window.innerHeight);
    player.spot.castShadow = s.quality === 'high';
    camera.aspect = weapons.camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix(); weapons.camera.updateProjectionMatrix();
    audio.setVolume(s.volume); audio.setMusic(s.music);
    for (const el of document.querySelectorAll('[data-set]')) {
      if (el.type === 'checkbox') el.checked = !!s[el.dataset.set]; else el.value = s[el.dataset.set];
    }
  }

  // Each mode has its own light: the horde map is floodlit, the classic maps stay moody but readable.
  function relight() {
    const h = level.horde, t = {
      indoor: { amb: h ? 3.2 : 3, sun: h ? 1.5 : 0.6, bg: h ? 0x0b0f14 : 0x030405, fog: h ? 0.011 : 0.026, torch: h ? 7 : 14 },
      city: { amb: 4.2, sun: 2.4, bg: 0x8a97a3, fog: 0.007, torch: 4 },      // overcast daylight
      forest: { amb: 3.0, sun: 1.5, bg: 0x25353a, fog: 0.016, torch: 8 },    // dusk under the trees
      harbour: { amb: 3.7, sun: 2.1, bg: 0x6c7b86, fog: 0.006, torch: 5 },   // sea haze under a low grey sky
      field: { amb: 3.9, sun: 2.3, bg: 0x7c8a94, fog: 0.0055, torch: 4 },    // open ground: see them coming from far off
    }[level.theme] || {};
    // Under a roof there is no rain: rain and storm become a power cut there.
    const out = level.open, pickWx = WX[cfg().weather] || WX.clear, w = !out && pickWx.rain ? WX.night : pickWx;
    G.wx = { speed: w.speed, fire: w.fire, ring: w.ring, rain: out ? w.rain || 0 : 0, lightning: out && !!w.lightning };
    G.ambientBase = t.amb * w.amb * 0.7; sun.intensity = sunBase = t.sun * w.sun * 0.85;   // a darker, harsher world
    player.spot.userData.base = t.torch * w.torch;
    scene.background.set(out && w.bg !== undefined ? w.bg : t.bg);
    if (!out && w !== WX.clear) scene.background.multiplyScalar(w.amb);
    scene.fog.color.copy(scene.background); scene.fog.density = t.fog * w.fog;
  }

  // Title screen: the chosen operator, turning slowly. Three bodies and ten colour schemes make the ten skins.
  let opView = null;
  function opPreview() {
    const cv = $('op-view'), i = Math.max(0, Object.keys(abilities.OPS).indexOf(G.settings.op)), src = assets.models['op' + i % 3], skin = SKINS[G.settings.op] || SKINS.pyro;
    cv.hidden = !src;
    if (!src) { assets.late('op' + i % 3).then(g => { if (g) opPreview(); }); return; }   // each body is fetched the first time its operator is picked
    if (!opView) {
      const r = new THREE.WebGLRenderer({ canvas: cv, alpha: true, antialias: true }), sc = new THREE.Scene(), cam = new THREE.PerspectiveCamera(28, cv.width / cv.height, 0.1, 20);
      const key = new THREE.DirectionalLight(0xfff0dd, 2.6);
      key.position.set(1.5, 2.5, 2);
      sc.add(new THREE.HemisphereLight(0xdfe6ee, 0x2a2024, 2.4), key);
      cam.position.set(0, 1.05, 4.6); cam.lookAt(0, 0.95, 0);
      opView = { sc, body: null, mixer: null };
      const spin = () => {
        requestAnimationFrame(spin);
        if (G.state !== 'menu' || !opView.body) return;
        opView.body.rotation.y += 0.012; opView.mixer.update(1 / 60);
        r.render(sc, cam);
      };
      spin();
    }
    if (!src.shown) {   // first time this body is shown: size it and remember its colours
      assets.fit(src.scene, 1.85);
      src.scene.traverse(o => { for (const m of o.isMesh ? [].concat(o.material) : []) if (!m.userData.base) m.userData.base = m.color.clone(); });
      src.shown = { mixer: new THREE.AnimationMixer(src.scene) };
      const idle = THREE.AnimationClip.findByName(src.animations, 'Idle');
      if (idle) src.shown.mixer.clipAction(idle).play();
    }
    // The body comes holding every weapon at once: each operator keeps one.
    const held = ['ShortCannon', 'Sniper', 'SMG', 'Shotgun', 'Pistol', 'Knife_1', 'RocketLauncher', 'AK', 'Sniper_2', 'Revolver'][i];
    src.scene.traverse(o => { if (o.isMesh && !o.isSkinnedMesh && /^(AK|GrenadeLauncher|Knife|Pistol|Revolver|RocketLauncher|ShortCannon|Shotgun|Shovel|SMG|Sniper)/.test(o.parent.name)) o.visible = o.parent.name === held; });
    src.scene.traverse(o => { for (const m of o.isMesh ? [].concat(o.material) : []) m.color.copy(/Main|Enemy_Red/.test(m.name) ? new THREE.Color(skin[1]) : /Pants|^Grey$/.test(m.name) ? new THREE.Color(skin[0]).lerp(m.userData.base, 0.35) : m.userData.base); });
    if (opView.body !== src.scene) { if (opView.body) opView.sc.remove(opView.body); opView.sc.add(src.scene); opView.body = src.scene; }
    opView.mixer = src.shown.mixer;
  }

  // Title screen: record for the chosen map and difficulty, credits, agent blurb, today's challenge.
  function menuInfo() {
    const sv = load(), rec = (sv.records || {})[G.settings.map + '/' + G.settings.difficulty], d = dailyFor(today());
    $('best').textContent = (rec ? `Record here: score ${rec.score}, wave ${rec.wave}` : 'No record here yet') + `  ·  Credits ${sv.credits || 0}`;
    // Operator and subclass: the subclass list follows the operator; the tip lists the four skills.
    opPreview();
    const ops = abilities.OPS, op = ops[G.settings.op] ? G.settings.op : 'pyro', subs = ops[op].subs, sel = $('sel-sub');
    const sub = subs[(G.settings.subs || {})[op]] ? G.settings.subs[op] : Object.keys(subs)[0];
    sel.textContent = '';
    for (const k in subs) { const o = document.createElement('option'); o.value = k; o.textContent = subs[k].name; sel.appendChild(o); }
    sel.value = sub;
    $('agent-info').textContent = `${ops[op].name}, ${subs[sub].name}: ${subs[sub].blurb}   ` + subs[sub].skills.map((r, i) => `[${i + 1}] ${r[0]}: ${abilities.describe(r)}`).join('   ');
    $('daily-info').textContent = `Today: ${d.names} (${d.desc}). Double credits.` + ((sv.daily || {})[d.date] ? `  Best today ${sv.daily[d.date]}.` : '');
    $('btn-armoury').textContent = `ARMOURY (${sv.credits || 0})`;
  }

  function shop() {
    const sv = load(), own = sv.unlocks || {}, box = $('unlocks');
    box.textContent = '';
    $('credits').textContent = `Credits: ${sv.credits || 0}`;
    for (const u of UNLOCKS) {
      const b = document.createElement('button');
      b.className = 'card' + (own[u.id] ? ' owned' : '');
      b.disabled = !!own[u.id] || (sv.credits || 0) < u.cost;
      for (const [tag, text] of [['b', u.name], ['span', u.desc], ['kbd', own[u.id] ? 'OWNED' : String(u.cost)]]) {
        const el = document.createElement(tag);
        el.textContent = text;
        b.appendChild(el);
      }
      b.addEventListener('click', () => {
        const now = load();
        if ((now.credits || 0) < u.cost) return;
        save({ credits: now.credits - u.cost, unlocks: Object.assign({}, now.unlocks, { [u.id]: true }) });
        audio.init(); audio.pickup();
        shop(); menuInfo();
      });
      box.appendChild(b);
    }
  }

  // ---- states ----------------------------------------------------------------------

  function setState(s) {
    G.state = s;
    if (s !== 'playing') { G.input.fire = G.input.ads = false; audio.engine(-1); }
    if (s !== 'playing' && net.running) G.input.keys = {};   // a co-op run goes on behind the menu: do not keep walking
    hud.screen(s);
  }

  // Pointer lock hides and captures the mouse; fullscreen keeps it from ever reaching another window.
  // The lock is asked for first: entering fullscreen uses up the click, and a lock asked for afterwards can be refused.
  function lock() {
    capture();
    if (G.settings.fullscreen && !document.fullscreenElement && !G.testing) {
      try { const f = document.documentElement.requestFullscreen(); if (f && f.catch) f.catch(() => {}); } catch (e) { /* not allowed here */ }
    }
  }

  function capture() {
    if (G.noLock || document.pointerLockElement === canvas) return;
    try {
      const r = canvas.requestPointerLock();
      // "WrongDocumentError" / "NotSupportedError" mean this window can never lock; other refusals are temporary (re-lock right after Esc).
      if (r && r.catch) r.catch(e => { if (e && (e.name === 'WrongDocumentError' || e.name === 'NotSupportedError')) freeMouse(); });
    } catch (e) { freeMouse(); }
  }

  // Some hosts (embedded previews) refuse pointer lock. Then the game switches to free-mouse mode:
  // mouse movement still turns the view, screen edges and arrow keys keep turning, Esc pauses.
  function freeMouse() {
    if (G.freeMouse) return;
    if (G.touch || pad.active) { G.noLock = true; return; }   // no mouse to follow on a phone or with a controller
    G.freeMouse = G.noLock = true;
    canvas.style.cursor = 'crosshair';
    $('notice').hidden = false;
  }

  function startGame() {
    // Co-op: the host's choices go to everyone. The horde maps, standard rules, no daily challenge.
    if (net.host) net.start({ map: net.MAPS.includes(G.settings.map) ? G.settings.map : 'depot', difficulty: G.settings.difficulty, weather: G.settings.weather, rules: 'standard', daily: false });
    const S = cfg();
    resetMods();
    G.stats = { score: 0, kills: 0, heads: 0, shots: 0, hits: 0, taken: 0, time: 0 };
    G.time = 0; G.shake = 0;
    G.wave = { n: 0, queue: [], spawnT: 0, breakT: 3, t: 0, blackAt: 0 };
    G.diff = G.DIFFS[S.difficulty] || G.DIFFS.normal;
    G.objective = null;
    G.input.keys = {}; G.input.dx = G.input.dy = 0;
    level.load(S.map); hud.buildMap(); relight();
    fx.reset(); enemies.reset(); player.reset(); weapons.reset(); pickups.reset(); abilities.reset(); vehicle.reset(); allies.reset();
    // Rules of the run. Missions need a huge map; the wall only knows standard and endless.
    if (net.on) player.pos.x += (net.me - 1) * 1.4;   // co-op: side by side, not inside each other
    const want = S.rules || 'standard';
    G.rules = !level.horde || (level.wallZ && want !== 'endless') || (MISSIONS[want] && !level.big) ? 'standard' : want;
    G.totalWaves = !level.horde ? WAVES.length : G.rules === 'endless' ? Infinity : G.rules === 'bossrush' ? RUSH.length : MISSIONS[G.rules] ? 1 : HORDE_WAVES;
    G.mission = null; G.missionLine = '';
    G.points = 0;
    G.build = { bars: 0, turrets: 0, turretLv: 0 };   // barricades and turrets waiting to be placed; turret upgrades bought
    events.clear();

    // Agent, permanent unlocks, horde supplies and the daily challenge shape the run.
    const un = load().unlocks || {}, d = G.daily = S.daily ? dailyFor(today()) : null;
    abilities.choose(G.settings.op, (G.settings.subs || {})[G.settings.op]);
    abilities.cdMult = un.study ? 0.8 : 1;
    weapons.hands.glove.color.set(SKINS[abilities.op][0]); weapons.hands.sleeve.color.set(SKINS[abilities.op][1]);
    G.perks = { secondWind: !!un.wind };
    if (un.skin) player.maxHp += 25;
    if (d && d.maxHp) player.maxHp = d.maxHp;
    player.hp = player.maxHp;
    if (level.horde) player.armor = 50;
    G.mods.ammo = (un.pockets ? 1.5 : 1) * (level.horde ? 5 : 1) * (d ? d.ammo : 1);   // how deep the pockets are
    for (const k of weapons.ORDER) { if (un[k]) weapons.give(k); weapons.stock(k); }
    if (level.wallZ) { weapons.give('rifle'); G.build.bars = 2; }   // the wall is a long-range fight
    weapons.select('pistol');
    // The trader: a walk away on the huge maps, beside the start everywhere else.
    level.shop = level.big ? farSpot(28, 46) : level.center(level.nearestFree(level.cell(level.start.x + 5, level.start.z + 3)));
    kiosk.position.set(level.shop.x, 0, level.shop.z);
    if (d) { G.mods.loot *= d.loot; G.mods.melee *= d.melee; }

    setState('playing');
    if (MISSIONS[G.rules]) hud.banner('SITE HOLLOW-9', `${level.name}. ${MISSIONS[G.rules].title}.`);
    else hud.banner('SITE HOLLOW-9', level.wallZ ? `${level.name}. They come from the north. Do not let them through. ${G.totalWaves} waves.` : level.horde ? `${level.name}. ${G.totalWaves} waves of the dead. Keys 1 to 4 are your skills, L is your skill tree.` : `${level.name}. ${G.totalWaves} waves. Something is in the vents.`);
  }

  // Pays credits for the run and keeps the record for this map and difficulty. Scripted test runs save nothing.
  function bank(won) {
    const sv = load(), score = Math.round(G.stats.score), earned = Math.round(score / (level.horde ? 400 : 50)) * (G.daily ? 2 : 1);   // horde scores run far higher
    const key = level.key + '/' + cfg().difficulty + (G.rules === 'standard' ? '' : '/' + G.rules) + (net.on ? '/coop' : ''), old = (sv.records || {})[key] || { score: 0, wave: 0 };
    const rec = { score: Math.max(old.score, score), wave: Math.max(old.wave, G.wave.n) };
    const daily = Object.assign({}, sv.daily);
    if (G.daily) daily[G.daily.date] = Math.max(daily[G.daily.date] || 0, score);
    if (!G.testing) save({ credits: (sv.credits || 0) + earned, records: Object.assign({}, sv.records, { [key]: rec }), daily });
    return { earned, best: rec.score };
  }

  function statsText(won) {
    const s = G.stats, acc = s.shots ? Math.round(s.hits / s.shots * 100) : 0, b = bank(won);
    return `${level.name}, ${cfg().difficulty}${net.on ? ', co-op' : ''}${G.daily ? ', daily: ' + G.daily.names : ''}  ·  ${won ? 'Cleared' : 'Reached wave ' + G.wave.n + ' of ' + G.totalWaves}  ·  Score ${Math.round(s.score)}  ·  Record ${b.best}\n` +
      `Kills ${s.kills}  ·  Headshots ${s.heads}  ·  Accuracy ${acc}%  ·  Time ${Math.floor(s.time / 60)}:${String(Math.floor(s.time % 60)).padStart(2, '0')}  ·  +${b.earned} credits`;
  }

  // The run is lost. reason: what ended it, when it was not simply the player's death.
  function fail(reason) {
    $('dead-stats').textContent = (reason ? reason + '  ·  ' : '') + statsText(false);
    setState('dead');
    if (document.exitPointerLock) document.exitPointerLock();
  }
  G.lose = fail;

  // Co-op: a downed player watches a team mate and gets up again after DOWN seconds; the run is only lost when
  // everyone is down at the same moment (the host decides that, in net.js).
  const DOWN = 30;
  G.downT = 0;
  G.onDeath = () => {
    if (!net.running) return fail('');
    G.downT = DOWN;
    hud.banner('YOU ARE DOWN', `Back on your feet in ${DOWN} seconds, unless everyone falls.`);
  };
  function revive() {
    const p = player, at = net.anyPos();   // beside someone who is still standing
    Object.assign(p, { dead: false, hp: Math.round(p.maxHp / 2), roll: 0, onGround: true });
    Object.assign(p.pos, { x: at.x, y: 0, z: at.z });
    Object.assign(p.vel, { x: 0, y: 0, z: 0 });
    abilities.iframes = 3;
    hud.banner('BACK ON YOUR FEET', 'Half health. Stay close to the others.');
    audio.pickup();
  }

  G.winRun = () => win();   // called by the extraction event, and in co-op by the host's word

  // ---- co-op: what the host tells a guest (see net.js) ---------------------------------------

  // The host started a run. No click led here, so the mouse is taken on the first click in the game.
  G.begin = () => {
    $('armoury').hidden = true;
    startGame();
    if (!G.noLock && document.pointerLockElement !== canvas) hud.banner('THE HOST STARTED THE RUN', 'Click in the game to take the mouse.');
  };
  G.onWave = m => {
    G.wave.n = m.n; G.wave.str = strength(m.n);
    if (m.n > 1) pickups.refill();
    waveBanner(m.n, m.boss, m.left);
  };
  G.onClear = n => {
    G.stats.score += 500 * n;
    audio.waveClear();
    trader();
  };
  // The host is gone: whoever is still standing carries on alone, with the horde as it was.
  G.hostLeft = () => {
    if (G.state === 'menu' || G.state === 'dead' || G.state === 'won') return;
    if (player.dead) return fail('The host left.');
    Object.assign(G.wave, { acc: 0, t: 0, boss: null, eventAt: 0, escape: false });
    events.clear();   // an event the host was running went with it
    hud.banner('THE HOST LEFT', 'You carry on alone.');
  };

  // A point between lo and hi metres from the start that the player can actually walk to.
  function farSpot(lo, hi) {
    const s = level.start, dist = level.field(level.cell(s.x, s.z));
    for (let i = 0; i < 600; i++) {
      const a = rand(6.28), d = rand(lo, hi), c = level.nearestFree(level.cell(s.x + Math.cos(a) * d, s.z + Math.sin(a) * d)), p = level.center(c);
      if (dist[c] >= 0 && Math.hypot(p.x - s.x, p.z - s.z) > lo * 0.8) return p;
    }
    return { x: s.x, z: s.z };
  }

  function startMission() {
    const def = MISSIONS[G.rules], m = G.mission = Object.assign({ kind: G.rules, t: 240 }, def);
    if (m.kind === 'clear') {
      Object.assign(m, farSpot(90, 130), { sleepers: [], awake: false });
      for (let i = 0; i < 220; i++) {   // the nest: asleep until someone comes close
        const a = rand(6.28), d = rand(26), c = level.center(level.nearestFree(level.cell(m.x + Math.cos(a) * d, m.z + Math.sin(a) * d))), e = enemies.spawn(enemies.rollType(5));
        e.pos.x = c.x + rand(-0.6, 0.6); e.pos.z = c.z + rand(-0.6, 0.6); e.rise = 0; e.stag = 1e6;
        m.sleepers.push(e);
      }
    } else if (m.kind === 'escort') Object.assign(m, farSpot(210, 280));
    else if (m.kind === 'beacons') { m.spots = [farSpot(60, 90), farSpot(130, 170), farSpot(200, 260)]; m.lit = 0; m.hold = 0; Object.assign(m, m.spots[0]); }
    if (m.x !== undefined) events.mark(m.x, m.z);
    hud.banner(def.title, def.text);
    audio.waveStart();
  }

  function missionTick(dt) {
    const m = G.mission, w = G.wave, p = player.pos, asleep = m.sleepers ? m.sleepers.filter(e => !e.dead).length : 0;
    const dist = m.x === undefined ? 0 : Math.round(Math.hypot(m.x - p.x, m.z - p.z));
    // The dead keep rising round the player for as long as the mission lasts.
    w.acc = Math.min(w.acc + m.rate * (1 + (m.lit || 0) * 0.6) * dt, 3);   // every lit beacon draws more of them
    while (w.acc >= 1 && enemies.list.length < Math.min(HORDE_CAP[G.settings.quality] || 800, m.cap + asleep)) { enemies.spawn(enemies.rollType(m.kind === 'hold' ? 4 + Math.floor((240 - m.t) / 60) : 4 + (m.lit || 0) * 2)); w.acc--; }
    if (m.kind === 'hold') {
      m.t -= dt;
      const b = level.wallHp(), pct = Math.round(b.hp / b.max * 100);
      G.missionLine = `HOLD THE BASE  ·  ${Math.floor(m.t / 60)}:${String(Math.floor(m.t % 60)).padStart(2, '0')}  ·  fence ${pct}%`;
      if (pct < 25) fail('The base fell.');
      else if (m.t <= 0) { G.stats.score += 5000; win(); }
    } else if (m.kind === 'clear') {
      if (!m.awake && dist < 55) { m.awake = true; for (const e of m.sleepers) e.stag = 0; hud.banner('THEY ARE AWAKE', asleep + ' in the nest'); }
      G.missionLine = `CLEAR THE DISTRICT  ·  ${asleep} left  ·  ${dist} m`;
      if (!asleep) { G.stats.score += 5000; win(); }
    } else if (m.kind === 'beacons') {
      m.hold = dist < 7 ? m.hold + dt : Math.max(0, m.hold - dt * 0.5);   // leaving lets it die down, slowly
      G.missionLine = `LIGHT THE BEACONS  ·  ${m.lit + 1} of 3  ·  ` + (dist < 7 ? `${Math.ceil(20 - m.hold)} s` : `${dist} m`);
      if (m.hold >= 20) {
        m.lit++; m.hold = 0; G.stats.score += 1500; audio.pickup();
        if (m.lit === 3) { G.stats.score += 5000; win(); }
        else { Object.assign(m, m.spots[m.lit]); events.mark(m.x, m.z); hud.banner('BEACON LIT', `${3 - m.lit} to go. They saw it too.`); }
      }
    } else {
      const t = vehicle.cars.find(c => c.kind === 'truck');
      G.missionLine = `ESCORT THE TRUCK  ·  ${dist} m  ·  truck ${Math.max(0, Math.round(t.hp / t.d.hp * 100))}%`;
      if (t.hp <= 0) fail('The truck is lost.');
      else if (vehicle.car === t && Math.hypot(t.x - m.x, t.z - m.z) < 9) { G.stats.score += 5000; win(); }
    }
  }

  function win() {
    if (net.host) net.over(true);
    $('won-stats').textContent = statsText(true);
    setState('won');
    if (document.exitPointerLock) document.exitPointerLock();
  }

  G.onKill = (e, head) => {
    if (net.by) return net.credit(e, head);   // co-op host: a guest's kill; it is scored on that guest's PC
    const s = G.stats, pts = Math.round(e.d.score * (head ? 1.5 : 1));
    s.kills++; s.score += pts; G.points += Math.round((4 + e.d.score * 0.38) * G.mods.cash * (head ? 1.25 : 1));
    if (head) s.heads++;
    abilities.onKill(e);
    if (e.inst) {   // horde: no line per kill, and drops are rare because there are so many bodies
      if (e.d.score >= 150) hud.feed(`${e.d.name} +${pts}`, 'head');
      if (Math.random() < 0.012 * G.mods.loot) pickups.drop(pick(['ammo', 'ammo', 'health', 'grenade']), e.pos.x, e.pos.z);
      return;
    }
    hud.feed(`${head ? (e.type === 'warden' ? 'CORE KILL  ' : 'HEADSHOT  ') : ''}${e.d.name} +${pts}`, head ? 'head' : '');
    if (e.type === 'brute') pickups.drop('armor', e.pos.x, e.pos.z);
    else if (e.type === 'matron') pickups.drop('arc', e.pos.x, e.pos.z);   // the Brood Mother carries the arc thrower
    else if (!e.d.boss && Math.random() < 0.28 * G.mods.loot) pickups.drop(pick(['ammo', 'ammo', 'ammo', 'health', 'health', 'grenade']), e.pos.x, e.pos.z);
  };

  // ---- waves and upgrades ----------------------------------------------------------------

  function waveBanner(n, boss, left) {
    hud.banner(n === G.totalWaves ? 'THE LAST HORDE' : 'WAVE ' + n, Object.hasOwn(BOSS_INTRO, boss) ? BOSS_INTRO[boss] : left + ' of the dead are coming');
    audio.waveStart();
  }

  // How strong the dead are on wave n: it climbs from 1 to 5 over the first twenty waves and stays there.
  const strength = G.strength = n => 1 + 4 * Math.pow(Math.min(1, (n - 1) / 19), 1.1);   // G.strength: a co-op guest works it out from the wave number

  function nextWave() {
    G.wave.str = strength(G.wave.n + 1);
    if (level.horde) {
      const w = G.wave;
      w.n++; w.queue = []; w.spawnT = 1; w.t = 0; w.blackAt = 0; w.acc = 0;
      w.eventAt = w.n >= 2 ? rand(10, 25) : 0;   // from wave 2 on, one event per wave
      if (MISSIONS[G.rules]) return startMission();
      // Past the eighth wave (endless) the horde keeps growing and every wave brings a boss.
      w.left = Math.round(HORDE_N * Math.pow(1.2, w.n - 1) * (level.wallZ ? 0.6 : 1) * G.diff.count * (G.daily ? G.daily.count : 1));
      w.boss = HORDE_BOSS[w.n] || (w.n > 8 && !level.wallZ ? RUSH[w.n % RUSH.length] : null);
      if (G.rules === 'bossrush') { w.left = 60 * w.n; w.boss = RUSH[w.n - 1]; }
      if (level.wallZ || G.rules === 'bossrush') w.eventAt = 0;   // the wall, or the boss, is the only objective there
      if (w.n > 1) pickups.refill();
      waveBanner(w.n, w.boss, w.left);
      if (net.host) net.wave(w.n, w.left, w.boss);
      return;
    }
    const w = G.wave, def = WAVES[++w.n - 1], T = enemies.TYPES;
    let q = [];
    for (const k in def) {
      const n = T[k].boss ? def[k] : Math.max(1, Math.round(def[k] * G.diff.count * (G.daily ? G.daily.count : 1)));
      for (let i = 0; i < n; i++) q.push(k);
    }
    q.sort(() => Math.random() - 0.5);
    const boss = q.find(k => T[k].boss);
    q = q.filter(k => T[k].boss).concat(q.filter(k => !T[k].boss));   // a boss arrives first
    w.queue = q; w.spawnT = 1; w.t = 0;
    // From wave 3 on the power may fail once, some seconds into the fight.
    w.blackAt = w.n >= 3 && Math.random() < 0.6 ? rand(10, 28) : 0;
    if (w.n > 1) pickups.refill();
    hud.banner(boss ? BOSS_LINES[boss][0] : 'WAVE ' + w.n, boss ? BOSS_LINES[boss][1] : q.length + ' hostiles in the vents');
    audio.waveStart();
  }

  // A wave is over: the trader opens for a while, then the next wave comes. Enter calls it sooner.
  function trader() {
    const w = G.wave;
    if (!net.running) w.breakT = TRADER;   // co-op: the host keeps the clock
    hud.banner('WAVE CLEARED', `The trader ($$$ on the map) is open for ${TRADER} seconds. Enter: next wave.`);
    // Some maps want a power switch thrown before the next wave comes.
    const o = level.objectives.find(x => x.after === w.n);
    if (o && level.switches[o.sw] && !level.switches[o.sw].done) {
      G.objective = o;
      level.switches[o.sw].beacon.visible = true;
      hud.banner('OBJECTIVE', o.text);
    }
  }
  // The trader sells between waves, and at any time during a mission.
  const shopOpen = () => G.wave.breakT > 0 || !!G.mission || !!G.objective;
  const nearShop = () => level.shop && Math.hypot(level.shop.x - player.pos.x, level.shop.z - player.pos.z) < 4;

  // One row of a screen: a button with a title, a line of text and a price or state on the right.
  function row(box, title, text, right, off, done, act, icon) {
    const b = document.createElement('button');
    b.className = 'card' + (done ? ' owned' : '') + (icon ? ' ico' : '');
    b.disabled = off;
    if (icon) { const im = document.createElement('img'); im.src = ICON(icon); im.alt = ''; b.appendChild(im); }
    for (const [tag, t] of [['b', title], ['span', text], ['i', right]]) { const el = document.createElement(tag); el.textContent = t; b.appendChild(el); }
    b.addEventListener('click', act);
    box.appendChild(b);
  }
  // Leaves the game for one of the screens that needs the mouse; closeScreen comes back.
  function openScreen(state, draw) {
    if (G.state !== 'playing' || player.dead) return;
    draw();
    setState(state);
    if (document.exitPointerLock) document.exitPointerLock();
  }
  function closeScreen() { setState('playing'); lock(); }

  function shopView() {
    const box = $('trade-list'), w = weapons;
    box.textContent = '';
    $('cash').textContent = `$ ${Math.floor(G.points)}`;
    for (const k of w.ORDER) {
      const t = w.inv[k].tier, next = w.TIERS[k][t], cost = w.price(k);
      if (!next) { row(box, w.DEFS[k].name, 'The best of its line', 'MAX', true, true, () => {}, SHOP_ICON[k]); continue; }
      row(box, (t ? w.DEFS[k].name + '  →  ' : '') + next[0], next[2] + (t ? '. Replaces your ' + w.DEFS[k].name : ''), '$ ' + cost, G.points < cost, false, () => buy(k), SHOP_ICON[k]);
    }
    for (const it of SUPPLIES) if (!unsold(it)) row(box, it.id === 'turretUp' ? `${it.name} ${G.build.turretLv + 1} of 3` : it.name, it.desc, '$ ' + it.cost, G.points < it.cost, false, () => buy(it.id), SHOP_ICON[it.id]);
  }

  // Buy a weapon line's next step, or a supply. Works from the trader screen (and from the test hook).
  function buy(id) {
    const w = weapons, it = SUPPLIES.find(x => x.id === id), cost = it ? it.cost : w.inv[id] ? w.price(id) : null;
    if (cost === null || G.points < cost || (it && unsold(it))) return false;
    G.points -= cost;
    if (!it) { w.upgrade(id); hud.banner(w.DEFS[id].name, w.TIERS[id][w.inv[id].tier - 1][2]); }
    else if (id === 'service') vehicle.service();
    else if (id === 'turretUp') G.build.turretLv++;
    else if (id === 'bars') G.build.bars += 3;
    else if (id === 'turret') G.build.turrets++;
    else if (id === 'repair') level.repairWall();
    else if (id === 'mines') w.mines = Math.min(w.maxMines, w.mines + 3);
    else if (id === 'med') player.hp = Math.min(player.maxHp, player.hp + 60);
    else if (id === 'armor') player.armor = Math.min(player.maxArmor, player.armor + 50);
    else { pickups.fillAmmo(); w.grenades = w.maxGrenades; }
    audio.pickup();
    if (G.state === 'trader') shopView();
    return true;
  }

  // The skill tree drawn as a graph: a root at the bottom, three coloured branches, and the last node at the top.
  // A node can take a point when the node below it is owned. Click a lit node to spend a point; hover for what it does.
  function treeView() {
    const ab = abilities, svg = $('tree-svg'), NS = 'http://www.w3.org/2000/svg';
    const el = (parent, tag, attrs, text) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); if (text !== undefined) e.textContent = text; parent.appendChild(e); return e; };
    const skills = ab.skills().map((r, i) => `[${i + 1}] ${r[0]}: ${ab.unlocked(i + 1) ? 'unlocked' : 'at ' + (i + 1) * ab.UNLOCK + ' points'}`).join('   ·   ');
    svg.textContent = '';
    $('tree-head').textContent = `${ab.OPS[ab.op].name}, ${ab.OPS[ab.op].subs[ab.sub].name}  ·  level ${ab.level}  ·  ${Math.floor(ab.xp)} / ${ab.need} XP  ·  ${ab.sp} to spend, ${ab.spent} spent   |   ${skills}`;
    ab.BRANCHES.forEach(([name, color], b) => el(svg, 'text', { x: [170, 500, 830][b], y: 636, fill: color, class: 'branch' }, name));
    for (const n of ab.TREE) for (const m of n.needs) {
      const a = ab.TREE[m], lit = ab.own.has(n.id) || (n.id === 50 && ab.inf > 0);
      el(svg, 'line', { x1: a.x, y1: a.y, x2: n.x, y2: n.y, stroke: ab.BRANCHES[n.branch][1], 'stroke-width': lit ? 6 : 3, opacity: lit ? 1 : 0.28 });
    }
    for (const n of ab.TREE) {
      const info = ab.nodeInfo(n), color = ab.BRANCHES[n.branch][1], last = n.id === 50, owned = last ? ab.inf > 0 : ab.own.has(n.id), open = ab.open(n), big = n.id === 0 || n.id >= 49;
      const g = el(svg, 'g', { class: 'node' + (owned ? ' owned' : '') + (open ? ' open' : ''), transform: `translate(${n.x} ${n.y})` });
      el(g, 'circle', { r: big ? 23 : 16, fill: owned ? color : '#0b0f0d', stroke: color });
      const pic = info.icon, sz = big ? 28 : 20, skill = /^([sS]\d|m\d:)/.test(n.eff);   // every node has a picture; a skill's nodes also say which skill
      el(g, 'image', { href: ICON(pic), x: -sz / 2, y: -sz / 2 - ((last && ab.inf) || skill ? 4 : 0), width: sz, height: sz });
      if (skill) el(g, 'text', { y: 15, class: 'count' }, info.sign);   // "2", "2+" (a modifier), "2★" (mastery)
      if (last && ab.inf) el(g, 'text', { y: 15, class: 'count' }, ab.inf);
      el(g, 'title', {}, `${info.name}: ${info.text}`);
      const tip = `${info.name}  ·  ${info.text}  ·  ` + (open ? (ab.sp > 0 ? 'CLICK TO SPEND A POINT' : 'no points to spend') : owned ? 'OWNED' : n.id === 50 ? 'LOCKED: needs every other node' : 'LOCKED: needs the node it grows from');
      g.addEventListener('mouseenter', () => { $('tree-tip').textContent = tip; });
      g.addEventListener('click', () => { $('tree-tip').textContent = tip; spend(n.id); });
    }
  }
  function spend(node) { if (abilities.buy(node)) { audio.pickup(); if (G.state === 'tree') treeView(); return true; } return false; }

  // H: a barricade two metres ahead. Y: a turret at your feet. Both come from the shop or from events.
  function build(kind) {
    const p = player, b = G.build;
    if (G.state !== 'playing' || p.dead) return;
    if (kind === 'turret') { if (b.turrets > 0) { b.turrets--; abilities.turret(b.turretLv); audio.click(); } return; }
    const cell = level.cell(p.pos.x - Math.sin(p.yaw) * 2.4, p.pos.z - Math.cos(p.yaw) * 2.4);
    if (b.bars > 0 && cell !== level.cell(p.pos.x, p.pos.z) && level.addBarricade(cell, 350)) { b.bars--; audio.clang(p.pos); }
  }

  // E: throw the objective's switch when standing next to it. Returns false when there is nothing to use.
  function interact() {
    if (nearShop()) {   // the trader
      if (shopOpen()) openScreen('trader', shopView); else hud.feed('THE TRADER OPENS BETWEEN WAVES', 'head');
      return true;
    }
    const o = G.objective, sw = o && level.switches[o.sw];
    if (!sw || Math.hypot(sw.x - player.pos.x, sw.z - player.pos.z) > 2.4) return false;
    level.useSwitch(o.sw, o.door);
    audio.switchOn();
    G.objective = null;
    G.stats.score += 150;
    G.wave.breakT = 7;
    hud.banner('POWER RESTORED', 'A sealed door is opening. Next wave soon.');
    return true;
  }

  function waves(dt) {
    const w = G.wave;
    if (net.guest) return;     // co-op: the waves are the host's
    if (G.objective) return;   // the next wave waits for the switch
    if (w.breakT > 0) { w.breakT -= dt; if (w.breakT <= 0) nextWave(); return; }
    w.t += dt;
    if (G.mission) return missionTick(dt);
    if (level.horde) {
      if (w.boss) { enemies.spawn(w.boss); w.boss = null; audio.warden(null); }
      if (w.escape) {   // extraction: they keep coming until the player gets out
        w.acc = Math.min(w.acc + 30 * dt, 3);
        while (w.acc >= 1 && enemies.list.length < 300) { enemies.spawn(Math.random() < 0.12 ? 'dragger' : 'zombie'); w.acc--; }
        return;
      }
      if (w.eventAt && w.t > w.eventAt && !events.cur) {
        w.eventAt = 0;
        // No rescue in co-op: the survivors' three bodies are what the other players wear there.
        events.start(pick(['supply', 'hold', 'generator'].concat(!net.on && allies.list.length < allies.MAX ? ['rescue', 'rescue'] : [])));
      }
      // Pour them in, about 45 a second, up to the cap for this graphics quality.
      w.acc += 45 * dt;
      const cap = HORDE_CAP[G.settings.quality] || 800;
      while (w.acc >= 1 && w.left > 0 && enemies.list.length < cap) {
        const r = Math.random();
        enemies.spawn(enemies.rollType(w.n));
        w.left--; w.acc--;
      }
      w.acc = Math.min(w.acc, 3);
      if (w.left <= 0 && enemies.alive() === 0) {
        G.stats.score += 500 * w.n;
        audio.waveClear();
        events.clear();
        if (w.n >= G.totalWaves && (!level.exit || G.rules === 'bossrush' || net.on)) win();   // co-op ends on the last kill, without the run to the exit
        else if (w.n >= G.totalWaves) { w.escape = true; w.acc = 0; events.start('escape'); }   // the last wave ends with a run for the exit
        else { if (net.host) { net.clear(w.n); w.breakT = TRADER; } trader(); }
      }
      return;
    }
    if (w.blackAt && w.t > w.blackAt) {
      w.blackAt = 0;
      level.blackout = rand(10, 15);
      audio.powerDown();
      G.shake = Math.max(G.shake, 0.3);
      hud.banner('POWER FAILURE', 'Emergency lighting only');
    }
    if (w.queue.length) {
      w.spawnT -= dt;
      if (w.spawnT <= 0 && enemies.alive() < 10) {
        const type = w.queue.shift();
        const boss = enemies.TYPES[type].boss;
        enemies.spawn(type, null, boss);
        if (boss) audio[type](null);
        w.spawnT = boss ? 3 : rand(0.8, 1.8);
      }
    } else if (enemies.alive() === 0) {
      G.stats.score += 250 * w.n;
      audio.waveClear();
      if (w.n >= G.totalWaves) win(); else trader();
    }
  }

  // ---- loop ------------------------------------------------------------------------------

  function tick(dt) {
    if (G.state === 'playing') {
      const inp = G.input, k = inp.keys;
      inp.dx += ((k.ArrowRight ? 1 : 0) - (k.ArrowLeft ? 1 : 0)) * 750 * dt;
      inp.dy += ((k.ArrowDown ? 1 : 0) - (k.ArrowUp ? 1 : 0)) * 450 * dt;
      if (G.freeMouse) {   // pointer near a screen edge keeps the view turning
        const ex = mouse.x / window.innerWidth, ey = mouse.y / window.innerHeight;
        inp.dx += (ex > 0.84 ? (ex - 0.84) / 0.16 : ex < 0.16 ? -(0.16 - ex) / 0.16 : 0) * 950 * dt;
        inp.dy += (ey > 0.88 ? (ey - 0.88) / 0.12 : ey < 0.12 ? -(0.12 - ey) / 0.12 : 0) * 500 * dt;
      }
    }
    // A co-op run never stops for one player's pause menu or card.
    const run = G.state === 'playing' || (net.running && ['paused', 'trader', 'tree'].includes(G.state));
    if (run || G.state === 'dead') {
      G.time += dt;
      if (G.state === 'playing') G.stats.time += dt;
      player.update(dt); weapons.update(dt); abilities.update(dt); enemies.update(dt); vehicle.update(dt); allies.update(dt); pickups.update(dt);
      level.update(dt, G.time); fx.update(dt);
      if (run) { waves(dt); events.update(dt); }
      // Home: between waves, standing inside the base mends you.
      if (level.big && G.wave.breakT > 0 && !player.dead && Math.hypot(player.pos.x - level.start.x, player.pos.z - level.start.z) < 13) player.hp = Math.min(player.maxHp, player.hp + 6 * dt);
      audio.update(dt);
      if (G.wx.lightning) {   // a storm: now and then the whole sky goes white, and thunder follows
        boltT -= dt; boltFlash -= dt;
        if (boltT <= 0) { boltT = rand(5, 13); boltFlash = 0.22; audio.thunder(); }
      } else boltFlash = 0;
      const bolt = boltFlash > 0 ? 6 : 1;
      sun.intensity = sunBase * bolt;
      ambient.intensity = G.ambientBase * bolt * lerp(0.3, 1, level.dim) * (G.daily ? G.daily.dim : 1);
      player.applyCamera(camera, dt);
      if (player.dead && net.running && run) {   // co-op: down, watching through a team mate's eyes until the count runs out
        const others = net.spectate(camera);
        if ((G.downT -= dt) <= 0 && others) revive();
      }
    } else if (G.state === 'menu') {
      // Slow orbit around the arena behind the title screen.
      menuT += dt;
      const c = level.start;
      camera.position.set(c.x + Math.cos(menuT * 0.12) * 9, 2.6, c.z + Math.sin(menuT * 0.12) * 9);
      camera.lookAt(c.x, 1.6, c.z);
      ambient.intensity = G.ambientBase;
      level.update(dt, menuT);
      player.spot.intensity = 0;
    }
    net.update(dt);
    hud.update(dt);
  }

  function render() {
    const fov = G.settings.fov * lerp(1, weapons.zoom(), weapons.ads) + (player.sprinting ? 4 : 0);
    if (Math.abs(camera.fov - fov) > 0.01) { camera.fov = lerp(camera.fov, fov, 0.35); camera.updateProjectionMatrix(); }
    renderer.clear();
    renderer.render(scene, camera);
    if (G.state !== 'menu') { renderer.clearDepth(); renderer.render(weapons.scene, weapons.camera); }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    pad.update(dt);
    tick(dt);
    render();
    // Frames per second, averaged over half a second.
    fpsN++; fpsT += dt;
    if (fpsT >= 0.5) { guard(fpsN / fpsT); $('fps').textContent = G.settings.showFps ? Math.round(fpsN / fpsT) + ' FPS  ·  ' + enemies.list.length + ' alive' + (resScale < 1 ? '  ·  picture ' + Math.round(resScale * 100) + '%' : '') : ''; fpsN = fpsT = 0; }
  }

  // ---- input -------------------------------------------------------------------------------

  function bindInput() {
    const inp = G.input;
    addEventListener('keydown', e => {
      if (e.repeat) return;
      if ((G.state === 'trader' || G.state === 'tree') && ['Escape', 'KeyL', 'KeyE'].includes(e.code)) { closeScreen(); return; }
      if (G.state === 'paused' && G.noLock && (e.code === 'Escape' || e.code === 'KeyP')) { setState('playing'); return; }
      if (G.state !== 'playing') return;
      inp.keys[e.code] = true;
      if (e.code === 'Space' || e.code === 'Tab' || e.code.startsWith('Arrow')) e.preventDefault();
      if (/^Digit[1-4]$/.test(e.code)) abilities.cast(+e.code[5]);   // the four skills
      else if (WKEYS.includes(e.code)) weapons.select(weapons.ORDER[WKEYS.indexOf(e.code)]);
      else if (e.code === 'KeyL') openScreen('tree', treeView);
      else if (e.code === 'Enter') { if (G.wave.breakT > 3 && G.wave.n > 0 && !net.guest) G.wave.breakT = 3; }   // call the next wave
      else if (e.code === 'KeyT') weapons.placeMine();
      else if (e.code === 'KeyH') build('bar');
      else if (e.code === 'KeyY') build('turret');
      else if (e.code === 'KeyV') weapons.melee();
      else if (e.code === 'KeyB') weapons.alt();
      else if (e.code === 'KeyE') { if (!interact()) vehicle.use(); }   // trader or switch, then a vehicle or a gun
      else if (e.code === 'KeyR') weapons.reload();
      else if (e.code === 'KeyQ') weapons.select(weapons.last);   // back to the weapon you held before
      else if (e.code === 'KeyF') player.toggleLight();
      else if (e.code === 'KeyG') weapons.throwGrenade();
      else if (e.code === 'KeyP' || e.code === 'Escape') { if (document.pointerLockElement) document.exitPointerLock(); else setState('paused'); }
    });
    addEventListener('keyup', e => { inp.keys[e.code] = false; });
    addEventListener('blur', () => { inp.keys = {}; inp.fire = inp.ads = false; });
    addEventListener('contextmenu', e => e.preventDefault());
    addEventListener('resize', applySettings);
    canvas.addEventListener('mousedown', e => {
      audio.init();   // a co-op guest's run starts without a click of its own
      if (G.state !== 'playing') return;
      if (document.pointerLockElement !== canvas && !G.noLock) { lock(); return; }
      if (e.button === 0) inp.fire = inp.tap = true; else if (e.button === 2) inp.ads = true;
      else if (e.button === 1) { e.preventDefault(); weapons.alt(); }
    });
    addEventListener('mouseup', e => { if (e.button === 0) inp.fire = false; else if (e.button === 2) inp.ads = false; });
    addEventListener('mousemove', e => {
      mouse.x = e.clientX; mouse.y = e.clientY;
      if ((document.pointerLockElement === canvas || G.freeMouse) && G.state === 'playing') { inp.dx += e.movementX; inp.dy += e.movementY; }
    });
    // Free-mouse mode: a pointer that leaves the window counts as resting on that edge, so the view keeps turning.
    document.documentElement.addEventListener('mouseleave', e => {
      mouse.x = clamp(e.clientX, 0, window.innerWidth); mouse.y = clamp(e.clientY, 0, window.innerHeight);
    });
    addEventListener('wheel', e => { if (G.state === 'playing') weapons.cycle(e.deltaY > 0 ? 1 : -1); }, { passive: true });
    // Browsers without a promise from requestPointerLock only report refusals here. A refusal after a
    // successful lock is temporary (re-lock right after Esc), so only repeated failures with no success count.
    let everLocked = false, lockErrors = 0;
    document.addEventListener('pointerlockerror', () => { if (!everLocked && ++lockErrors >= 3) freeMouse(); });
    // If the lock was lost while going fullscreen, take it again once the switch has finished.
    document.addEventListener('fullscreenchange', () => { if (document.fullscreenElement && G.state === 'playing') capture(); });
    document.addEventListener('pointerlockchange', () => {
      const locked = document.pointerLockElement === canvas;
      if (locked) everLocked = true;
      if (!locked && G.state === 'playing' && !G.noLock) setState('paused');
      else if (locked && G.state === 'paused') setState('playing');
    });

    const begin = () => { if (net.guest) return; audio.init(); audio.ui(); startGame(); lock(); };   // in a co-op room only the host starts a run
    for (const id of ['btn-start', 'btn-retry', 'btn-again', 'btn-restart']) $(id).addEventListener('click', begin);
    // Back to the title screen, to change agent, map or difficulty or to visit the armoury.
    const toMenu = G.toMenu = () => {
      if (document.exitPointerLock) document.exitPointerLock();
      if (document.fullscreenElement) document.exitFullscreen();
      enemies.reset(); abilities.reset(); events.clear(); allies.reset();
      setState('menu'); menuInfo();
    };
    for (const el of document.querySelectorAll('.to-menu')) el.addEventListener('click', () => { net.menu(); toMenu(); });
    // Co-op room: host one or join one by its code. An invite link (…?room=code) joins on its own.
    const code = () => $('room-code').value;
    $('btn-host').addEventListener('click', () => { audio.init(); net.join(code(), true); });
    $('btn-join').addEventListener('click', () => { audio.init(); net.join(code(), false); });
    $('btn-leave').addEventListener('click', () => net.leave());
    const invited = new URLSearchParams(location.search).get('room');
    if (invited) { $('room-code').value = invited; net.join(invited, false); }
    $('sel-sub').addEventListener('change', e => {
      G.settings.subs = Object.assign({}, G.settings.subs, { [G.settings.op]: e.target.value });
      save({ settings: G.settings });
      menuInfo();
    });
    for (const id of ['btn-trade-close', 'btn-tree-close']) $(id).addEventListener('click', closeScreen);
    $('btn-armoury').addEventListener('click', () => { shop(); $('armoury').hidden = false; });
    $('btn-armoury-close').addEventListener('click', () => { $('armoury').hidden = true; });
    $('btn-resume').addEventListener('click', () => { audio.init(); if (G.noLock) setState('playing'); else lock(); });
    for (const el of document.querySelectorAll('[data-set]')) {
      el.addEventListener('input', () => {
        const k = el.dataset.set;
        G.settings[k] = el.type === 'checkbox' ? el.checked : el.type === 'range' ? +el.value : el.value;
        save({ settings: G.settings });
        applySettings();
        if (k === 'map' && G.state === 'menu') { level.load(el.value); hud.buildMap(); relight(); }   // show the chosen map behind the menu
        if (k === 'weather') relight();
        menuInfo();
      });
    }
  }

  // The room line and buttons on the title screen; net.js calls this whenever the room changes.
  function roomUi() {
    $('room-info').textContent = net.info();
    $('btn-host').hidden = $('btn-join').hidden = net.on;
    $('btn-leave').hidden = !net.on;
    $('room-code').disabled = net.on;
    document.body.classList.toggle('guest', net.guest);   // a guest has no start button: the host starts the run
  }

  // ---- boot -----------------------------------------------------------------------------------

  function init() {
    const saved = load().settings || {};
    if (!('op' in saved)) saved.map = 'depot';   // settings from before version 2: start in the horde mode
    Object.assign(G.settings, saved);
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    renderer.autoClear = false;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.3;

    scene = new THREE.Scene();
    scene.background = new THREE.Color(0x030405);
    scene.fog = new THREE.FogExp2(0x030405, 0.03);
    camera = new THREE.PerspectiveCamera(G.settings.fov, 1, 0.08, 340);   // far enough for the open maps
    scene.add(camera);
    ambient = new THREE.HemisphereLight(0x8494a2, 0x2a241e, 3.4);
    sun = new THREE.DirectionalLight(0xdfe8f2, 0.7);   // soft overhead fill, no shadows
    sun.position.set(0.4, 1, 0.25);
    scene.add(ambient, sun);

    // Flashlight rides on the camera.
    const spot = new THREE.SpotLight(0xdfeaff, 0, 46, 0.5, 0.5, 0.8);
    spot.userData.base = 14;   // shallow falloff: reaches far without whiting out nearby walls
    spot.position.set(0.18, -0.12, 0);
    spot.target.position.set(0, 0, -1);
    spot.shadow.mapSize.set(1024, 1024);
    spot.shadow.camera.near = 0.4; spot.shadow.camera.far = 46; spot.shadow.bias = -0.002;
    camera.add(spot, spot.target);
    player.spot = spot;

    net.init(scene, roomUi);
    // Film grain: a small tile of noise, drawn once and laid over the view.
    const grain = document.createElement('canvas'), gg = grain.getContext('2d'), noise = gg.createImageData(128, 128);
    grain.width = grain.height = 128;
    for (let i = 0; i < noise.data.length; i += 4) { noise.data[i] = noise.data[i + 1] = noise.data[i + 2] = Math.random() * 255; noise.data[i + 3] = 255; }
    gg.putImageData(noise, 0, 0);
    $('grain').style.backgroundImage = `url(${grain.toDataURL()})`;
    // The operator list comes from the table; the trader's stall is a hut with a lit $$$ sign.
    for (const k in abilities.OPS) { const o = document.createElement('option'); o.value = k; o.textContent = abilities.OPS[k].name; document.querySelector('[data-set="op"]').appendChild(o); }
    kiosk = new THREE.Group();
    const sign = document.createElement('canvas'), sg = sign.getContext('2d');
    sign.width = 256; sign.height = 96;
    sg.fillStyle = '#06140a'; sg.fillRect(0, 0, 256, 96); sg.fillStyle = '#7dff8a'; sg.font = 'bold 76px sans-serif'; sg.textAlign = 'center'; sg.fillText('$$$', 128, 76);
    for (const [w, h, d, x, y, z, mat] of [[2.6, 2.2, 1.6, 0, 1.1, 0, new THREE.MeshStandardMaterial({ color: 0x2b3a30, roughness: 0.8, flatShading: true })], [3, 0.2, 2, 0, 2.3, 0, new THREE.MeshStandardMaterial({ color: 0x151c18, flatShading: true })],
      [2.4, 0.9, 0.06, 0, 2.95, 0.82, new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(sign) })], [2.4, 0.9, 0.06, 0, 2.95, -0.82, new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(sign) })]]) {
      const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); b.position.set(x, y, z); kiosk.add(b);
    }
    const lamp = new THREE.PointLight(0x7dff8a, 30, 14, 2); lamp.position.set(0, 3.4, 0); kiosk.add(lamp);
    scene.add(kiosk);
    level.init(scene); level.load(G.settings.map); relight(); abilities.init(scene); events.init(scene); vehicle.init(scene); allies.init(scene); fx.init(scene); enemies.init(scene); weapons.init(scene); pickups.init(scene); hud.init();
    resetMods();
    G.stats = { score: 0, kills: 0, heads: 0, shots: 0, hits: 0, taken: 0, time: 0 };
    player.reset(); weapons.reset();
    // The model pack loads in the background; the start button waits until it has loaded (or failed to).
    const startBtn = $('btn-start'), startText = startBtn.textContent;
    startBtn.disabled = true;
    ready = assets.load((n, of) => { startBtn.textContent = `LOADING ${Math.round(n / of * 100)}%`; }).then(() => {
      enemies.useModels(); weapons.useModels(); opPreview();
      for (const k of ['surv0', 'surv1', 'surv2', 'mech']) assets.late(k);   // not needed to start: they arrive while the title screen is up
      const tower = assets.clone('tower', 11);   // a landmark beside the trader, to find the stall from far off
      if (tower) { tower.position.set(4.5, 0, -3); kiosk.add(tower); }
      startBtn.disabled = false; startBtn.textContent = startText;
    });
    bindInput();
    applySettings();
    setState('menu');
    menuInfo();
    requestAnimationFrame(frame);
  }

  // ---- test hook: drive the game without pointer lock or real time -------------------------------

  window.FPS = {
    get ready() { return ready; },
    G, player, weapons, enemies, level, pickups, fx, net,
    get camera() { return camera; },
    start() { G.noLock = G.testing = true; startGame(); return this.info(); },
    use: interact, cast: abilities.cast, abilities, events, vehicle, allies, pad, buy, build, spend, trader, openShop: () => openScreen('trader', shopView), openTree: () => openScreen('tree', treeView), closeScreen, relight,
    // Advance the simulation by `sec` seconds in fixed steps, then draw one frame.
    step(sec = 1, dt = 1 / 60) { for (let t = 0; t < sec - 1e-9; t += dt) tick(dt); render(); return this.info(); },
    // One simulation step without drawing (for long scripted runs).
    sim(dt = 1 / 60) { tick(dt); },
    key(code, down = true) { G.input.keys[code] = down; },
    fire(down = true) { G.input.fire = down; },
    ads(down = true) { G.input.ads = down; },
    look(yaw, pitch = 0) { player.yaw = yaw; player.pitch = pitch; },
    // Point the view at a living enemy (by default the nearest); head = aim for the weak spot.
    aimAt(e, head = false) {
      const p = player;
      if (!e) e = enemies.list.filter(x => !x.dead).sort((a, b) => Math.hypot(a.pos.x - p.pos.x, a.pos.z - p.pos.z) - Math.hypot(b.pos.x - p.pos.x, b.pos.z - p.pos.z))[0];
      if (!e) return null;
      const eye = p.eye(), k = 1 - e.crouch * 0.38;
      const tx = e.pos.x + (head ? Math.sin(e.yaw) * e.d.headF : 0), tz = e.pos.z + (head ? Math.cos(e.yaw) * e.d.headF : 0);
      const ty = e.pos.y + (head ? e.d.headY : e.d.h * 0.5) * k;
      const dx = tx - eye[0], dy = ty - eye[1], dz = tz - eye[2];
      p.yaw = Math.atan2(-dx, -dz) - p.recoilY; p.pitch = Math.atan2(dy, Math.hypot(dx, dz)) - p.recoilP - (p.punchP || 0);
      return e;
    },
    teleport(x, z) { player.pos.x = x; player.pos.z = z; player.pos.y = 0; },
    killAll() { for (const e of enemies.list) enemies.damage(e, 1e6); },
    info() {
      const w = weapons, s = w.inv[w.cur], p = player;
      return {
        state: G.state, map: level.key, op: abilities.op, sub: abilities.sub, level: abilities.level, sp: abilities.sp, cash: G.points, ult: abilities.ult, left: G.wave.left || 0, objective: G.objective && G.objective.sw, wave: G.wave.n, queue: G.wave.queue.length, alive: enemies.alive(), hunting: enemies.hunting(),
        hp: Math.round(p.hp), armor: Math.round(p.armor), pos: [+p.pos.x.toFixed(2), +p.pos.y.toFixed(2), +p.pos.z.toFixed(2)],
        weapon: w.cur, mag: s.mag, reserve: s.reserve, grenades: w.grenades, score: Math.round(G.stats.score), kills: G.stats.kills,
      };
    },
  };

  init();
})();

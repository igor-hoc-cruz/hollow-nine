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
  let ready = null;   // resolves once the model pack has loaded or failed
  // In a co-op room the host's choices (map, difficulty, weather) rule the run for everyone; alone, the settings do.
  const cfg = () => net.cfg || G.settings;
  let renderer, scene, camera, ambient, sun, last = 0, menuT = 0, choices = [], fpsN = 0, fpsT = 0;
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
  const HORDE = [200, 350, 500, 700, 900, 1100, 1300, 1500];
  const HORDE_CAP = { low: 400, medium: 800, high: 1200 };
  const HORDE_BOSS = { 2: 'butcher', 4: 'hive', 6: 'shepherd', 8: 'titan' };   // a boss every second wave
  const RUSH = ['butcher', 'hive', 'shepherd', 'titan'];                        // boss rush order; endless cycles through them
  // Missions (settings.rules) replace the waves on the huge maps. rate: zombies rising per second, cap: most alive at once.
  const MISSIONS = {
    hold: { title: 'HOLD THE BASE', text: 'Four minutes. Do not let the fence fall.', rate: 26, cap: 500 },
    clear: { title: 'CLEAR THE DISTRICT', text: 'A nest of them sleeps at the beacon. Wipe it out.', rate: 5, cap: 120 },
    escort: { title: 'ESCORT THE TRUCK', text: 'Drive the pickup to the beacon. Lose it and the mission is over.', rate: 16, cap: 350 },
  };
  const BOSS_INTRO = {
    butcher: 'The Butcher is coming. It lunges: keep your distance.',
    hive: 'The Hive is coming. It breeds draggers and bursts when it dies.',
    shepherd: 'The Shepherd is coming. Thin its flock or your bullets barely hurt it.',
    titan: 'The Titan walks with them. Jump when the red ring appears.',
  };

  // Permanent unlocks, bought in the armoury with credits (earned from score at the end of every run).
  const UNLOCKS = [
    { id: 'skin', name: 'Thick Skin', desc: '+25 max health', cost: 150 },
    { id: 'pockets', name: 'Deep Pockets', desc: '+50% reserve ammo', cost: 200 },
    { id: 'shotgun', name: 'Head Start', desc: 'Begin with the GRAVEDIGGER', cost: 250 },
    { id: 'rifle', name: 'Marksman', desc: 'Begin with the NEEDLE', cost: 300 },
    { id: 'study', name: 'Quick Study', desc: 'Abilities recharge 20% faster', cost: 350 },
    { id: 'arc', name: 'Spark', desc: 'Begin with the ARCLIGHT', cost: 500 },
    { id: 'wind', name: 'Second Wind', desc: 'Once per run, survive a killing blow', cost: 600 },
    // Training: skill levels that carry into every run.
    { id: 'trainQ', name: 'Drilled: Q', desc: 'Your Q ability starts every run at level 2', cost: 400 },
    { id: 'trainE', name: 'Drilled: E', desc: 'Your E ability starts every run at level 2', cost: 400 },
    { id: 'trainX', name: 'Drilled: X', desc: 'Your ultimate starts every run at level 2', cost: 500 },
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

  const UPGRADES = [
    { name: 'Hollow Points', desc: '+20% damage with every weapon', apply() { G.mods.dmg *= 1.2; } },
    { name: 'Extended Mags', desc: '+30% magazine size', apply() { G.mods.mag *= 1.3; } },
    { name: 'Quick Hands', desc: 'Reload 25% faster', apply() { G.mods.reload *= 0.75; } },
    { name: 'Adrenal Graft', desc: '+25 max health, fully healed', apply() { player.maxHp += 25; player.hp = player.maxHp; } },
    { name: 'Plate Carrier', desc: '+50 max armour, armour refilled', apply() { player.maxArmor += 50; player.armor = player.maxArmor; } },
    { name: 'Bandolier', desc: '+1 grenade slot, grenades refilled', apply() { weapons.maxGrenades++; weapons.grenades = weapons.maxGrenades; } },
    { name: 'Runner', desc: 'Move 12% faster', apply() { G.mods.speed *= 1.12; } },
    { name: 'Steady Aim', desc: '30% less spread and recoil', apply() { G.mods.spread *= 0.7; } },
    { name: 'Scavenger', desc: 'Pickups give 50% more, enemies drop more', apply() { G.mods.loot *= 1.5; } },
    { name: 'Field Surgery', desc: 'Heal 70 health and fill all ammo now', apply() { player.hp = Math.min(player.maxHp, player.hp + 70); pickups.fillAmmo(); } },
    { name: 'Brawler', desc: 'Your shove hits twice as hard', apply() { G.mods.melee *= 2; } },
    // Weapon cards are only offered once you own the weapon (need).
    { name: 'Hair Trigger', desc: 'PILOT: +40% damage and faster fire', need: 'pistol', apply() { const d = weapons.DEFS.pistol; d.dmg *= 1.4; d.rpm *= 1.25; } },
    { name: 'Drum Magazine', desc: 'RATTLE: +50% magazine', need: 'smg', apply() { const d = weapons.DEFS.smg; d.mag = Math.round(d.mag * 1.5); } },
    { name: 'Tight Choke', desc: 'GRAVEDIGGER: 35% tighter spread, longer reach', need: 'shotgun', apply() { const d = weapons.DEFS.shotgun; d.spread *= 0.65; d.range *= 1.4; } },
    { name: 'Match Barrel', desc: 'NEEDLE: +40% damage', need: 'rifle', apply() { weapons.DEFS.rifle.dmg *= 1.4; } },
    { name: 'Overcharge', desc: 'ARCLIGHT: the bolt jumps to 2 more targets', need: 'arc', apply() { weapons.DEFS.arc.chains += 2; } },
    // Ability cards are only offered to the agent they belong to (agent).
    { name: 'Blink Coil', desc: 'SURGE: Dash recharges twice as fast', agent: 'surge', apply() { abilities.mod.dashCd *= 0.5; } },
    { name: 'Aftershock', desc: 'SURGE: Shockwave reaches 50% further and stuns longer', agent: 'surge', apply() { abilities.mod.shock *= 1.5; } },
    { name: 'Long Burn', desc: 'CINDER: fire lasts twice as long', agent: 'cinder', apply() { abilities.mod.fireT *= 2; } },
    { name: 'White Heat', desc: 'CINDER: fire burns 60% hotter', agent: 'cinder', apply() { abilities.mod.fireDps *= 1.6; } },
    { name: 'Twin Sentries', desc: 'BULWARK: Sentry deploys one more gun', agent: 'bulwark', apply() { abilities.mod.sentries++; } },
    { name: 'Triage', desc: 'BULWARK: Field Dressing heals twice as much', agent: 'bulwark', apply() { abilities.mod.heal *= 2; } },
    { name: 'Long Fade', desc: 'WRAITH: Vanish lasts 3 seconds longer', agent: 'wraith', apply() { abilities.mod.vanish += 3; } },
    { name: 'Loud Decoy', desc: 'WRAITH: Decoy lasts longer and blows harder', agent: 'wraith', apply() { abilities.mod.decoy *= 1.5; } },
    { name: 'Deep Freeze', desc: 'TEMPEST: Flash Freeze holds 2 seconds longer', agent: 'tempest', apply() { abilities.mod.freeze += 2; } },
    { name: 'Forked', desc: 'TEMPEST: Chain Lightning hits twice as many', agent: 'tempest', apply() { abilities.mod.chain *= 2; } },
    { name: 'Adrenaline', desc: 'Your ultimate charges 30% faster', apply() { abilities.mod.ultGain *= 1.3; } },
  ];

  // Between waves, points (earned with score) buy crowd weapons and supplies. Keys 4 to 8, or click.
  const SHOP = [
    { id: 'flamer', name: 'SCORCH flamethrower', cost: 1500 },
    { id: 'minigun', name: 'HAILSTORM minigun', cost: 2500 },
    { id: 'launcher', name: 'KNOCKER rocket launcher', cost: 3500 },
    { id: 'mines', name: '3 mines (T to place)', cost: 600 },
    { id: 'ammo', name: 'Full ammo and grenades', cost: 400 },
    { id: 'bars', name: '3 barricades (H to build)', cost: 500 },
    { id: 'turret', name: 'Turret, 60 s (Y to place)', cost: 1200 },
    { id: 'repair', name: 'Repair the walls', cost: 800, wall: true },       // only where there is a wall or a base
    { id: 'service', name: 'Refuel and repair vehicles', cost: 400, cars: true },
    { id: 'turretUp', name: 'Turret upgrade', cost: 800 },                     // up to three: harder hits, longer life, rockets
  ];
  const SHOP_KEYS = ['Digit4', 'Digit5', 'Digit6', 'Digit7', 'Digit8', 'Digit9', 'Digit0', 'Minus', 'Equal', 'BracketLeft'];
  const KEY_LABEL = { Minus: '-', Equal: '=', BracketLeft: '[' };
  // An item the shop does not sell here, or that is used up.
  const unsold = it => (it.wall && !level.wallCells.length) || (it.cars && !vehicle.cars.length) || (it.id === 'turretUp' && G.build.turretLv >= 3);

  // ---- settings ------------------------------------------------------------------

  function load() {
    try { return JSON.parse(localStorage.getItem(SAVE)) || {}; } catch (e) { return {}; }
  }
  function save(patch) {
    try { localStorage.setItem(SAVE, JSON.stringify(Object.assign(load(), patch))); } catch (e) { /* private mode: play without saving */ }
  }

  function applySettings() {
    const s = G.settings, dpr = window.devicePixelRatio || 1;
    renderer.setPixelRatio({ low: 0.6, medium: Math.min(dpr, 1), high: Math.min(dpr, 1.5) }[s.quality] || 1);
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
      field: { amb: 3.9, sun: 2.3, bg: 0x7c8a94, fog: 0.0055, torch: 4 },    // open ground: see them coming from far off
    }[level.theme] || {};
    // Under a roof there is no rain: rain and storm become a power cut there.
    const out = level.open, pickWx = WX[cfg().weather] || WX.clear, w = !out && pickWx.rain ? WX.night : pickWx;
    G.wx = { speed: w.speed, fire: w.fire, ring: w.ring, rain: out ? w.rain || 0 : 0, lightning: out && !!w.lightning };
    G.ambientBase = t.amb * w.amb; sun.intensity = sunBase = t.sun * w.sun;
    player.spot.userData.base = t.torch * w.torch;
    scene.background.set(out && w.bg !== undefined ? w.bg : t.bg);
    if (!out && w !== WX.clear) scene.background.multiplyScalar(w.amb);
    scene.fog.color.copy(scene.background); scene.fog.density = t.fog * w.fog;
  }

  // Title screen: record for the chosen map and difficulty, credits, agent blurb, today's challenge.
  function menuInfo() {
    const sv = load(), rec = (sv.records || {})[G.settings.map + '/' + G.settings.difficulty], d = dailyFor(today());
    $('best').textContent = (rec ? `Record here: score ${rec.score}, wave ${rec.wave}` : 'No record here yet') + `  ·  Credits ${sv.credits || 0}`;
    const agent = abilities.AGENTS[G.settings.agent] ? G.settings.agent : 'surge', lo = Object.assign({ q: 0, e: 0 }, (G.settings.loadout || {})[agent]);
    $('agent-info').textContent = abilities.AGENTS[agent].blurb;
    for (const k of ['q', 'e']) {   // the two choices this agent has for the slot
      const sel = $('sel-' + k);
      sel.textContent = '';
      [abilities.AGENTS[agent][k], abilities.ALT[agent][k]].forEach((d, i) => {
        const o = document.createElement('option');
        o.value = i; o.textContent = d[0];
        sel.appendChild(o);
      });
      sel.value = lo[k];
    }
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
    G.totalWaves = !level.horde ? WAVES.length : G.rules === 'endless' ? Infinity : G.rules === 'bossrush' ? RUSH.length : MISSIONS[G.rules] ? 1 : HORDE.length;
    G.mission = null; G.missionLine = '';
    G.points = 0;
    G.build = { bars: 0, turrets: 0, turretLv: 0 };   // barricades and turrets waiting to be placed; turret upgrades bought
    events.clear();

    // Agent, permanent unlocks, horde supplies and the daily challenge shape the run.
    const un = load().unlocks || {}, d = G.daily = S.daily ? dailyFor(today()) : null;
    abilities.agent = abilities.AGENTS[G.settings.agent] ? G.settings.agent : 'surge';
    abilities.cdMult = un.study ? 0.8 : 1;
    abilities.pick = Object.assign({ q: 0, e: 0 }, (G.settings.loadout || {})[abilities.agent]);   // which Q and E this agent brings
    for (const k of ['q', 'e', 'x']) if (un['train' + k.toUpperCase()]) abilities.lv[k] = 2;
    G.perks = { secondWind: !!un.wind };
    if (un.skin) player.maxHp += 25;
    if (d && d.maxHp) player.maxHp = d.maxHp;
    player.hp = player.maxHp;
    if (level.horde) player.armor = 50;
    if (level.wallZ) { weapons.inv.rifle.owned = true; G.build.bars = 2; }   // the wall is a long-range fight
    const ammo = (un.pockets ? 1.5 : 1) * (level.horde ? 5 : 1) * (d ? d.ammo : 1);
    for (const k of weapons.ORDER) {
      const w = weapons.DEFS[k];
      if (un[k]) weapons.inv[k].owned = true;
      if (w.max === Infinity) continue;
      w.max = Math.round(w.max * ammo); w.reserve = Math.round(w.reserve * ammo);
      weapons.inv[k].reserve = w.reserve;
    }
    if (d) { G.mods.loot *= d.loot; G.mods.melee *= d.melee; }

    setState('playing');
    if (MISSIONS[G.rules]) hud.banner('SITE HOLLOW-9', `${level.name}. ${MISSIONS[G.rules].title}.`);
    else hud.banner('SITE HOLLOW-9', level.wallZ ? `${level.name}. They come from the north. Do not let them through. ${G.totalWaves} waves.` : level.horde ? `${level.name}. ${G.totalWaves} waves of the dead. Q, E and X are your abilities.` : `${level.name}. ${G.totalWaves} waves. Something is in the vents.`);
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
    if (G.state === 'upgrade') pickUpgrade(0);   // out of time: the first card
    G.wave.n = m.n;
    if (m.n > 1) pickups.refill();
    waveBanner(m.n, m.boss, m.left);
  };
  G.onClear = n => {
    G.stats.score += 500 * n;
    abilities.sp++;
    audio.waveClear();
    offerUpgrades();
  };
  // The host is gone: whoever is still standing carries on alone, with the horde as it was.
  G.hostLeft = () => {
    if (G.state === 'menu' || G.state === 'dead' || G.state === 'won') return;
    if (player.dead) return fail('The host left.');
    Object.assign(G.wave, { acc: 0, t: 0, boss: null, eventAt: 0, escape: false });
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
    if (m.x !== undefined) events.mark(m.x, m.z);
    hud.banner(def.title, def.text);
    audio.waveStart();
  }

  function missionTick(dt) {
    const m = G.mission, w = G.wave, p = player.pos, asleep = m.sleepers ? m.sleepers.filter(e => !e.dead).length : 0;
    const dist = m.x === undefined ? 0 : Math.round(Math.hypot(m.x - p.x, m.z - p.z));
    // The dead keep rising round the player for as long as the mission lasts.
    w.acc = Math.min(w.acc + m.rate * dt, 3);
    while (w.acc >= 1 && enemies.list.length < Math.min(HORDE_CAP[G.settings.quality] || 800, m.cap + asleep)) { enemies.spawn(enemies.rollType(m.kind === 'hold' ? 4 + Math.floor((240 - m.t) / 60) : 4)); w.acc--; }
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
    s.kills++; s.score += pts; G.points += pts;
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

  function nextWave() {
    if (G.state === 'upgrade') pickUpgrade(0);   // co-op: the wave did not wait any longer for this player's card
    if (level.horde) {
      const w = G.wave;
      w.n++; w.queue = []; w.spawnT = 1; w.t = 0; w.blackAt = 0; w.acc = 0;
      w.eventAt = w.n >= 2 ? rand(10, 25) : 0;   // from wave 2 on, one event per wave
      if (MISSIONS[G.rules]) return startMission();
      // Past the eighth wave (endless) the horde keeps growing and every wave brings a boss.
      w.left = Math.round((HORDE[w.n - 1] || 1500 + (w.n - 8) * 150) * (level.wallZ ? 0.6 : 1) * G.diff.count * (G.daily ? G.daily.count : 1));
      w.boss = HORDE_BOSS[w.n] || (w.n > 8 && !level.wallZ ? RUSH[w.n % 4] : null);
      if (G.rules === 'bossrush') { w.left = 60 * w.n; w.boss = RUSH[w.n - 1]; }
      if (level.wallZ || G.rules === 'bossrush' || net.on) w.eventAt = 0;   // the wall, or the boss, is the only objective there; co-op has no events yet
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

  function offerUpgrades() {
    choices = UPGRADES.filter(u => (!u.need || weapons.inv[u.need].owned) && (!u.agent || u.agent === abilities.agent)).sort(() => Math.random() - 0.5).slice(0, 3);
    shopView(); skillView();
    const box = $('cards');
    box.textContent = '';
    choices.forEach((u, i) => {
      const b = document.createElement('button');
      b.className = 'card';
      for (const [tag, text] of [['kbd', String(i + 1)], ['b', u.name], ['span', u.desc]]) {
        const el = document.createElement(tag);
        el.textContent = text;
        b.appendChild(el);
      }
      b.addEventListener('click', () => pickUpgrade(i));
      box.appendChild(b);
    });
    setState('upgrade');
  }

  // The skills row: spend skill points to level the agent's three abilities. Keys Q, E and X, or click.
  function skillView() {
    const box = $('skills'), ab = abilities;
    box.textContent = '';
    $('sp').textContent = `${ab.sp} skill point${ab.sp === 1 ? '' : 's'}`;
    for (const k of ['q', 'e', 'x']) {
      const next = ab.nextPerk(k), b = document.createElement('button');
      b.className = 'card' + (next ? '' : ' owned');
      b.disabled = !next || ab.sp <= 0;
      for (const [tag, text] of [['kbd', k.toUpperCase()], ['b', `${ab.def(k)[0]}  ·  level ${ab.lv[k]}`], ['span', next ? 'Next level: ' + next : 'At its top level']]) {
        const el = document.createElement(tag);
        el.textContent = text;
        b.appendChild(el);
      }
      b.addEventListener('click', () => levelUp(k));
      box.appendChild(b);
    }
  }

  function levelUp(k) {
    if (G.state !== 'upgrade' || !abilities.levelUp(k)) return;
    audio.pickup();
    skillView();
  }

  function shopView() {
    const box = $('shop');
    box.textContent = '';
    $('points').textContent = `${Math.floor(G.points)} points`;
    SHOP.forEach((it, i) => {
      if (unsold(it)) return;
      const owned = weapons.inv[it.id] && weapons.inv[it.id].owned, b = document.createElement('button');
      b.className = 'card' + (owned ? ' owned' : '');
      b.disabled = owned || G.points < it.cost;
      for (const [tag, text] of [['kbd', KEY_LABEL[SHOP_KEYS[i]] || SHOP_KEYS[i].replace('Digit', '')], ['b', it.id === 'turretUp' ? `${it.name} ${G.build.turretLv + 1} of 3` : it.name], ['span', owned ? 'OWNED' : it.cost + ' points']]) {
        const el = document.createElement(tag);
        el.textContent = text;
        b.appendChild(el);
      }
      b.addEventListener('click', () => buy(i));
      box.appendChild(b);
    });
  }

  function buy(i) {
    const it = SHOP[i], w = weapons;
    if (G.state !== 'upgrade' || !it || G.points < it.cost || (w.inv[it.id] && w.inv[it.id].owned) || unsold(it)) return;
    G.points -= it.cost;
    if (it.id === 'service') vehicle.service();
    else if (it.id === 'turretUp') G.build.turretLv++;
    else if (it.id === 'bars') G.build.bars += 3;
    else if (it.id === 'turret') G.build.turrets++;
    else if (it.id === 'repair') level.repairWall();
    else if (it.id === 'mines') w.mines = Math.min(w.maxMines, w.mines + 3);
    else if (it.id === 'ammo') { pickups.fillAmmo(); w.grenades = w.maxGrenades; }
    else w.give(it.id);
    audio.pickup();
    shopView();
  }

  // H: a barricade two metres ahead. Y: a turret at your feet. Both come from the shop or from events.
  function build(kind) {
    const p = player, b = G.build;
    if (G.state !== 'playing' || p.dead) return;
    if (kind === 'turret') { if (b.turrets > 0) { b.turrets--; abilities.turret(b.turretLv); audio.click(); } return; }
    const cell = level.cell(p.pos.x - Math.sin(p.yaw) * 2.4, p.pos.z - Math.cos(p.yaw) * 2.4);
    if (b.bars > 0 && cell !== level.cell(p.pos.x, p.pos.z) && level.addBarricade(cell, 350)) { b.bars--; audio.clang(p.pos); }
  }

  function pickUpgrade(i) {
    if (G.state !== 'upgrade' || !choices[i]) return;
    choices[i].apply();
    hud.feed('UPGRADE  ' + choices[i].name, 'good');
    audio.ui();
    choices = [];
    if (net.running) net.picked(); else G.wave.breakT = 4;   // co-op: the host starts the wave once everyone has picked
    setState('playing');
    lock();
    // Some maps want a power switch thrown before the next wave comes.
    const o = level.objectives.find(x => x.after === G.wave.n);
    if (o && level.switches[o.sw] && !level.switches[o.sw].done) {
      G.objective = o;
      level.switches[o.sw].beacon.visible = true;
      hud.banner('OBJECTIVE', o.text);
    }
  }

  // E: throw the objective's switch when standing next to it. Returns false when there is nothing to use.
  function interact() {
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
        events.start(pick(['supply', 'hold', 'generator'].concat(allies.list.length < allies.MAX ? ['rescue', 'rescue'] : [])));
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
        abilities.sp++;   // a skill point for every wave survived
        audio.waveClear();
        events.clear();
        if (w.n >= G.totalWaves && (!level.exit || G.rules === 'bossrush' || net.on)) win();   // co-op ends on the last kill, without the run to the exit
        else if (w.n >= G.totalWaves) { w.escape = true; w.acc = 0; events.start('escape'); }   // the last wave ends with a run for the exit
        else if (net.host) { net.clear(w.n); w.breakT = 40; offerUpgrades(); }   // co-op: everyone picks a card; the wave starts once all have, or after 40 s
        else offerUpgrades();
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
      abilities.sp++;
      audio.waveClear();
      if (w.n >= G.totalWaves) win(); else offerUpgrades();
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
    const run = G.state === 'playing' || (net.running && (G.state === 'paused' || G.state === 'upgrade'));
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
    if (fpsT >= 0.5) { $('fps').textContent = G.settings.showFps ? Math.round(fpsN / fpsT) + ' FPS  ·  ' + enemies.list.length + ' alive' : ''; fpsN = fpsT = 0; }
  }

  // ---- input -------------------------------------------------------------------------------

  function bindInput() {
    const inp = G.input;
    addEventListener('keydown', e => {
      if (e.repeat) return;
      if (G.state === 'upgrade' && /^Digit[123]$/.test(e.code)) { pickUpgrade(+e.code[5] - 1); return; }
      if (G.state === 'upgrade' && SHOP_KEYS.includes(e.code)) { buy(SHOP_KEYS.indexOf(e.code)); return; }
      if (G.state === 'upgrade' && ['KeyQ', 'KeyE', 'KeyX'].includes(e.code)) { levelUp(e.code[3].toLowerCase()); return; }
      if (G.state === 'paused' && G.noLock && (e.code === 'Escape' || e.code === 'KeyP')) { setState('playing'); return; }
      if (G.state !== 'playing') return;
      inp.keys[e.code] = true;
      if (e.code === 'Space' || e.code === 'Tab' || e.code.startsWith('Arrow')) e.preventDefault();
      if (/^Digit[1-8]$/.test(e.code)) weapons.select(weapons.ORDER[+e.code[5] - 1]);
      else if (e.code === 'KeyT') weapons.placeMine();
      else if (e.code === 'KeyH') build('bar');
      else if (e.code === 'KeyY') build('turret');
      else if (e.code === 'KeyV') weapons.melee();
      else if (e.code === 'KeyB') weapons.alt();
      else if (e.code === 'KeyE') { if (!interact() && !vehicle.use()) abilities.cast('e'); }   // switch, then truck or gun, then the ability
      else if (e.code === 'KeyX') abilities.cast('x');
      else if (e.code === 'KeyR') weapons.reload();
      else if (e.code === 'KeyQ') abilities.cast('q');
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
    for (const k of ['q', 'e']) {
      $('sel-' + k).addEventListener('change', e => {
        const all = Object.assign({}, G.settings.loadout), agent = G.settings.agent;
        all[agent] = Object.assign({ q: 0, e: 0 }, all[agent], { [k]: +e.target.value });
        G.settings.loadout = all;
        save({ settings: G.settings });
      });
    }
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
    if (!('agent' in saved)) saved.map = 'depot';   // settings from before round 3: start in the new horde mode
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
    level.init(scene); level.load(G.settings.map); relight(); abilities.init(scene); events.init(scene); vehicle.init(scene); allies.init(scene); fx.init(scene); enemies.init(scene); weapons.init(scene); pickups.init(scene); hud.init();
    resetMods();
    G.stats = { score: 0, kills: 0, heads: 0, shots: 0, hits: 0, taken: 0, time: 0 };
    player.reset(); weapons.reset();
    // The model pack loads in the background; the start button waits until it has loaded (or failed to).
    const startBtn = $('btn-start'), startText = startBtn.textContent;
    startBtn.disabled = true;
    ready = assets.load((n, of) => { startBtn.textContent = `LOADING ${Math.round(n / of * 100)}%`; }).then(() => {
      enemies.useModels(); weapons.useModels();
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
    use: interact, cast: abilities.cast, abilities, events, vehicle, allies, pad, buy, build, levelUp, relight,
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
      p.yaw = Math.atan2(-dx, -dz) - p.recoilY; p.pitch = Math.atan2(dy, Math.hypot(dx, dz)) - p.recoilP;
      return e;
    },
    teleport(x, z) { player.pos.x = x; player.pos.z = z; player.pos.y = 0; },
    pickUpgrade,
    killAll() { for (const e of enemies.list) enemies.damage(e, 1e6); },
    info() {
      const w = weapons, s = w.inv[w.cur], p = player;
      return {
        state: G.state, map: level.key, agent: abilities.agent, ult: abilities.ult, left: G.wave.left || 0, objective: G.objective && G.objective.sw, wave: G.wave.n, queue: G.wave.queue.length, alive: enemies.alive(), hunting: enemies.hunting(),
        hp: Math.round(p.hp), armor: Math.round(p.armor), pos: [+p.pos.x.toFixed(2), +p.pos.y.toFixed(2), +p.pos.z.toFixed(2)],
        weapon: w.cur, mag: s.mag, reserve: s.reserve, grenades: w.grenades, score: Math.round(G.stats.score), kills: G.stats.kills,
      };
    },
  };

  init();
})();

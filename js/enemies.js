'use strict';
// Enemies: models, senses, behaviour, damage, plus the boss and its projectiles.
// Models face +z; group rotation order is YXZ so tilts stay local to the facing.

const enemies = (() => {
  const TYPES = {
    crawler: { name: 'Crawler', hp: 45, speed: 6.4, r: 0.45, h: 0.8, headY: 0.58, headF: 0.6, headR: 0.3, score: 50, dmg: 12, stride: 2.2, skin: 0x8a7b6a },
    husk: { name: 'Husk', hp: 95, speed: 3.7, r: 0.4, h: 1.85, headY: 1.68, headF: 0, headR: 0.25, score: 100, dmg: 7, stride: 1.6, skin: 0x5d6b58 },
    brute: { name: 'Brute', hp: 450, speed: 2.7, r: 0.75, h: 2.4, headY: 2.2, headF: 0.2, headR: 0.34, score: 300, dmg: 28, stride: 0.9, armor: 0.55, skin: 0x6b4a42 },
    warden: { name: 'The Warden', hp: 2800, speed: 2.3, r: 1.0, h: 3.7, headY: 2.5, headF: 0.75, headR: 0.5, score: 2500, dmg: 30, stride: 0.6, armor: 0.7, boss: true, skin: 0x3d3a44 },
    // Round 2: a ranged acid lobber, a hunter that fears the flashlight, and a mid-run boss that breeds crawlers.
    spitter: { name: 'Spitter', hp: 70, speed: 3.2, r: 0.45, h: 1.5, headY: 1.38, headF: 0.15, headR: 0.32, score: 150, dmg: 14, stride: 1.4, skin: 0x6f7a4a },
    stalker: { name: 'Stalker', hp: 80, speed: 7.2, r: 0.4, h: 2.0, headY: 1.86, headF: 0, headR: 0.24, score: 200, dmg: 18, stride: 1.9, skin: 0x15121a },
    // Round 3, horde mode: slow, melee-only zombies in huge numbers, drawn with instancing (inst).
    // look: which model a kind wears once the models have loaded (see E.useModels: 0 to 5 the dead, 6 to 13 the big ones)
    // Hounds: low, fast and fragile. They come in packs (see spawnZombie).
    dog: { look: 4, name: 'Hound', inst: true, dog: true, hp: 22, speed: 4.4, r: 0.4, h: 0.95, headY: 0.78, headF: 0.5, headR: 0.3, score: 15, dmg: 8, scale: 0.5, wide: 1, skin: 0x7a6a5a },
    zombie: { name: 'Zombie', inst: true, hp: 30, speed: 1.9, r: 0.36, h: 1.85, headY: 1.72, headF: 0, headR: 0.25, score: 10, dmg: 9, scale: 1, wide: 1, skin: 0x7d8f6c },
    // Legless: drags itself along the floor, slower still, and easy to miss under the crowd.
    dragger: { name: 'Dragger', inst: true, crawl: true, hp: 22, speed: 1.1, r: 0.36, h: 0.6, headY: 0.42, headF: 0.8, headR: 0.25, score: 10, dmg: 9, scale: 1, wide: 1, skin: 0x7d8f6c },
    bloater: { look: 1, name: 'Bloater', inst: true, boom: true, hp: 70, speed: 1.4, r: 0.5, h: 2.05, headY: 1.92, headF: 0, headR: 0.27, score: 30, dmg: 15, scale: 1.12, wide: 1.6, skin: 0x8fb04a },
    hulk: { look: 8, name: 'Hulk', inst: true, hp: 600, speed: 1.7, r: 0.7, h: 3.1, headY: 2.92, headF: 0, headR: 0.42, score: 150, dmg: 30, scale: 1.7, wide: 1.25, armor: 0.8, skin: 0x6a6472 },
    titan: { look: 7, name: 'The Titan', inst: true, boss: true, stomp: true, hp: 10800, speed: 1.5, r: 1.2, h: 4.7, headY: 4.45, headF: 0, headR: 0.6, score: 3000, dmg: 40, scale: 2.6, wide: 1.3, armor: 0.8, skin: 0x5a4a4a },
    // Round 5: more kinds of dead. Still slow, still melee only; each asks for a different answer.
    shambler: { look: 1, name: 'Shambler', inst: true, hp: 75, speed: 1.3, r: 0.48, h: 1.9, headY: 1.75, headF: 0, headR: 0.27, score: 20, dmg: 12, scale: 1.04, wide: 1.5, skin: 0x8a8f6c },
    lanky: { look: 2, name: 'Lanky', inst: true, hp: 40, speed: 2.1, r: 0.34, h: 2.3, headY: 2.15, headF: 0, headR: 0.25, score: 15, dmg: 11, scale: 1.25, wide: 0.85, reach: 0.5, skin: 0x9aa27c },
    soldier: { name: 'Dead Soldier', inst: true, hp: 60, speed: 1.9, r: 0.38, h: 1.9, headY: 1.76, headF: 0, headR: 0.26, score: 20, dmg: 11, scale: 1.03, wide: 1.1, cloth: [0.2, 0.25, 0.14], skin: 0x7d8f6c },
    // Body armour shrugs off most of a bullet: aim for the head, or burn and blast it.
    riot: { look: 6, name: 'Riot Zombie', inst: true, hp: 80, speed: 1.7, r: 0.4, h: 1.9, headY: 1.76, headF: 0, headR: 0.27, score: 35, dmg: 12, scale: 1.03, wide: 1.2, armor: 0.3, cloth: [0.07, 0.09, 0.17], headCol: 0x1a2236, skin: 0x7d8f6c },
    // On fire: its touch burns badly and it leaves flames where it falls.
    burner: { look: 5, name: 'Burning One', inst: true, burn: true, hp: 35, speed: 2.0, r: 0.36, h: 1.85, headY: 1.72, headF: 0, headR: 0.25, score: 25, dmg: 18, scale: 1, wide: 1, cloth: [1.5, 0.55, 0.08], skin: 0xff9a3a },
    // Drips a trail of acid that burns anyone who walks through it.
    leaker: { look: 5, name: 'Leaker', inst: true, leak: true, hp: 55, speed: 1.5, r: 0.42, h: 1.9, headY: 1.76, headF: 0, headR: 0.26, score: 30, dmg: 11, scale: 1.05, wide: 1.3, cloth: [0.22, 0.5, 0.12], skin: 0x8ad04a },
    // Its scream raises more dead around it and whips the ones nearby into a frenzy: kill it first.
    screamer: { look: 9, name: 'Screamer', inst: true, scream: true, hp: 45, speed: 1.6, r: 0.34, h: 1.95, headY: 1.82, headF: 0, headR: 0.25, score: 60, dmg: 10, scale: 1.08, wide: 0.8, cloth: [0.55, 0.55, 0.55], headCol: 0xaa1c1c, skin: 0xd8d8d0 },
    // Bosses, one every second horde wave, each with its own trick.
    butcher: { look: 6, name: 'The Butcher', inst: true, boss: true, lunge: 3, hp: 3600, speed: 1.6, r: 0.9, h: 3.3, headY: 3.12, headF: 0, headR: 0.45, score: 1500, dmg: 34, scale: 1.82, wide: 1.5, armor: 0.8, cloth: [0.5, 0.08, 0.08], skin: 0x8a7a6a },
    hive: { look: 11, name: 'The Hive', inst: true, boss: true, brood: true, boom: 9, hp: 4200, speed: 1.2, r: 1.1, h: 3.6, headY: 3.4, headF: 0, headR: 0.45, score: 1800, dmg: 28, scale: 2.0, wide: 1.9, armor: 0.85, cloth: [0.3, 0.45, 0.12], skin: 0x9ab04a },
    shepherd: { look: 10, name: 'The Shepherd', inst: true, boss: true, aura: true, hp: 3400, speed: 1.5, r: 0.8, h: 3.4, headY: 3.2, headF: 0, headR: 0.42, score: 2000, dmg: 26, scale: 1.9, wide: 1, armor: 0.8, cloth: [0.12, 0.1, 0.16], headCol: 0xd8d8d0, skin: 0xb0b0b8 },
    matron: { name: 'The Brood Mother', hp: 1000, speed: 3.8, r: 0.95, h: 1.7, headY: 1.25, headF: 1.3, headR: 0.5, score: 1200, dmg: 22, stride: 1.2, armor: 0.75, boss: true, scale: 2.1, skin: 0x7a5a5a },
    // Round 9: two bosses with attacks to read and step out of (act: what each does, see mawAct and bloomAct).
    // New kinds go at the end: a kind's place in this list is its number in co-op packets.
    maw: { look: 12, name: 'The Gravemaw', inst: true, boss: true, act: mawAct, hp: 5200, speed: 1.7, r: 1.0, h: 3.5, headY: 3.3, headF: 0, headR: 0.48, score: 2200, dmg: 36, scale: 1.9, wide: 1.3, armor: 0.8, cloth: [0.16, 0.3, 0.14], skin: 0x7a9a4a },
    bloom: { look: 13, name: 'The Rotbloom', inst: true, boss: true, act: bloomAct, boom: 11, fuse: 1.8, hp: 7200, speed: 1.0, r: 1.15, h: 3.9, headY: 3.65, headF: 0, headR: 0.55, score: 2600, dmg: 30, scale: 2.1, wide: 1.5, armor: 0.85, cloth: [0.45, 0.2, 0.4], skin: 0xb86aa8 },
  };
  Object.keys(TYPES).forEach((k, i) => { TYPES[k].ix = i; });   // a kind's number, for co-op packets
  const KINDS = Object.keys(TYPES);
  const ICHOR = 0x3f7a2a;
  const BOX = new THREE.BoxGeometry(1, 1, 1), ICO = new THREE.IcosahedronGeometry(1, 0);
  const DARK = new THREE.MeshStandardMaterial({ color: 0x16181a, roughness: 0.6, metalness: 0.5, flatShading: true });
  const GROWTH = new THREE.MeshStandardMaterial({ color: 0x2c5a1c, emissive: 0x1d4a10, roughness: 0.5, flatShading: true });
  const EYES = {
    crawler: new THREE.MeshBasicMaterial({ color: 0xffe14d }), husk: new THREE.MeshBasicMaterial({ color: 0xff2a2a }),
    brute: new THREE.MeshBasicMaterial({ color: 0xff8a1a }), warden: new THREE.MeshBasicMaterial({ color: 0x7dff6a }),
    spitter: new THREE.MeshBasicMaterial({ color: 0x9dff4a }), stalker: new THREE.MeshBasicMaterial({ color: 0xb06aff }),
    matron: new THREE.MeshBasicMaterial({ color: 0xffe14d }),
  };
  const SPIT = new THREE.MeshBasicMaterial({ color: 0x9dff4a });

  let scene = null, flow = null, flowT = 0, ring = null;
  const E = { list: [], shots: [], pools: [], dying: [], booms: [], warns: [], TYPES };
  E.drag = 0;   // how much the crowd or the spores slow this PC's player right now (0 to 0.4; see drag)
  // Reach of a claw past the body, how near counts as hanging on to you, and the two bosses' numbers.
  const REACH = 1, GRAB = 1.3, CHARGE = 15, FLY = 1.1, LAND = 5.5, SPORE = 2.6;
  const acts = [], NONE = {}, SHOVE = { boom: true, dx: 0, dz: 0 };   // bosses to run this step; an empty hit; the hit a trampling boss deals
  let tick = 0, mire = 0, solo = null;   // tick: the step's number, so the pellets of one shell can be added up
  // Ground warnings (a charge lane, a landing ring, a spore pool): flat shapes, asked for again every frame.
  const marks = [], RING = new THREE.RingGeometry(0.93, 1, 40), DISC = new THREE.CircleGeometry(1, 32), LANE = new THREE.PlaneGeometry(1, 1);
  let markN = 0, markUp = 0;
  const ZMAX = 1500;                 // instance capacity: living zombies plus falling bodies
  const zNext = new Int32Array(ZMAX);
  // Without the model pack every zombie is six instanced boxes (zSets[0]: torso, head, two arms, two legs; zN
  // counts the instances). With it, `looks` holds the baked poses of each zombie model: see E.useModels.
  let zSets = [], zN = [0], looks = null;
  const CAP = 700;                   // instances per baked pose
  let zHead = null, nextCell = null, nextB = null, flowB = null, flowBT = 0, mask = null, maskT = 0;
  E.goalB = null;   // a second target for part of the horde (the generator event): { x, z, r, hit(dmg) }
  // Co-op (see net.js): every zombie has a number both sides know it by. gone: zombies a guest has shot down
  // itself, and when, so a snapshot that is a moment behind does not bring them back.
  const byId = new Map(), gone = new Map();
  let zid = 0;
  // Where the dead rise and what they walk to: the player, or in co-op any living player.
  const anyone = () => (net.host ? net.anyPos() : player.pos);
  function goalCells() {
    const l = abilities.lure;   // a decoy pulls the whole field toward itself
    if (l) return level.cell(l.x, l.z);
    const t = net.host ? net.targets() : [];
    return t.length ? t.map(q => level.cell(q.pos.x, q.pos.z)) : level.cell(player.pos.x, player.pos.z);
  }

  // Mutations: any horde kind may rise as one of these. [id, name, first wave, what it changes].
  // hp, dmg, speed and score multiply the base kind's; big scales the body; the rest are behaviours:
  // burn sets fire where it dies, leak drips acid, boom bursts, scream calls more, regen heals itself,
  // helm shrugs off headshots, rage speeds up when hurt, chill cannot be stunned, drain heals on every bite.
  const MUTS = [
    ['armored', 'Armoured', 2, { hp: 1.8, armor: 0.5, skin: 0x6a7078 }],
    ['burning', 'Burning', 2, { burn: true, dmg: 1.3, skin: 0xff8a3a }],
    ['toxic', 'Toxic', 3, { leak: true, skin: 0x8ad04a }],
    ['frost', 'Frostbitten', 3, { hp: 1.5, speed: 0.8, chill: true, skin: 0x9fd8ff }],
    ['giant', 'Giant', 4, { hp: 2.6, dmg: 1.5, big: 1.35, score: 2.5, skin: 0x8a7a6a }],
    ['volatile', 'Volatile', 4, { boom: true, skin: 0xd0a040 }],
    ['rabid', 'Rabid', 5, { speed: 1.35, hp: 0.8, skin: 0xb04a4a }],
    ['regen', 'Regenerating', 5, { regen: 0.08, skin: 0x5ab07a }],
    ['shrieking', 'Shrieking', 6, { scream: true, skin: 0xd8d8d0 }],
    ['plated', 'Plate-headed', 6, { helm: true, hp: 1.3, skin: 0x4a5560 }],
    ['leech', 'Leeching', 7, { dmg: 1.2, drain: true, skin: 0x8a2a4a }],
    ['berserk', 'Berserk', 8, { rage: true, dmg: 1.4, skin: 0xc03020 }],
    ['elite', 'Elite', 10, { hp: 3, dmg: 1.6, speed: 1.15, armor: 0.35, big: 1.15, score: 4, skin: 0x7a4ab0 }],
  ];
  // A mutant is a kind of its own, made once from the base kind and kept: "Burning Shambler", "Elite Hound".
  const mutants = new Map();
  function mutant(type, m) {
    const key = type + '/' + m[0];
    if (!mutants.has(key)) {
      const b = TYPES[type], c = m[3], big = c.big || 1;
      mutants.set(key, Object.assign(Object.create(b), c, {
        name: m[1] + ' ' + b.name, mut: m[0], mi: MUTS.indexOf(m) + 1, hp: b.hp * (c.hp || 1), dmg: b.dmg * (c.dmg || 1), speed: b.speed * (c.speed || 1), score: Math.round(b.score * (c.score || 1.6)),
        scale: b.scale * big, r: b.r * big, h: b.h * big, headY: b.headY * big, headR: b.headR * big, armor: Math.max(b.armor || 0, c.armor || 0), boom: b.boom || c.boom,
      }));
    }
    return mutants.get(key);
  }
  // The later the wave, the more of them are mutants, and the nastier the mutations on offer.
  function rollMut(wave) {
    if (Math.random() > Math.min(0.5, 0.04 + 0.025 * wave)) return null;
    const open = MUTS.filter(m => m[2] <= wave);
    return open.length ? pick(open) : null;
  }
  E.MUTS = MUTS;
  // The kind a co-op packet names: a base kind of the horde and a mutation number (0 = none). null when unknown.
  E.kind = (type, mi) => (!Object.hasOwn(TYPES, type) || !TYPES[type].inst ? null : MUTS[mi - 1] && !TYPES[type].boss ? mutant(type, MUTS[mi - 1]) : TYPES[type]);
  E.kinds = () => Object.keys(TYPES).filter(k => TYPES[k].inst && !TYPES[k].boss).length * (MUTS.length + 1);   // how many kinds the horde can field

  // Which kind rises next, by wave: the later the wave, the wider the mix.
  const MIX = [
    ['dog', 3, 0.022],
    ['hulk', 3, 0.012], ['screamer', 4, 0.015], ['burner', 4, 0.04], ['leaker', 3, 0.04], ['riot', 3, 0.06], ['bloater', 2, 0.06],
    ['soldier', 2, 0.08], ['lanky', 2, 0.08], ['shambler', 1, 0.08], ['dragger', 1, 0.1],
  ];
  E.rollType = wave => {
    let r = Math.random();
    for (const [type, from, chance] of MIX) { if (wave < from) continue; if (r < chance) return type; r -= chance; }
    return 'zombie';
  };

  // ---- models ---------------------------------------------------------------

  function part(g, w, h, d, mat, x, y, z) {
    const m = new THREE.Mesh(BOX, mat);
    m.scale.set(w, h, d); m.position.set(x, y, z); m.castShadow = true;
    g.add(m);
    return m;
  }
  // A limb hangs from a pivot at (x, y, z), so rotating the pivot swings it.
  function limb(g, w, h, d, mat, x, y, z) {
    const p = new THREE.Group();
    p.position.set(x, y, z);
    part(p, w, h, d, mat, 0, -h / 2, 0);
    g.add(p);
    return p;
  }

  function build(type, skin) {
    const g = new THREE.Group(), legs = [], arms = [], eye = EYES[type];
    let core = null;
    g.rotation.order = 'YXZ';
    if (type === 'crawler' || type === 'matron') {
      if (type === 'matron') for (const [x, z] of [[0.2, -0.3], [-0.22, 0], [0.1, 0.25]]) part(g, 0.3, 0.3, 0.3, GROWTH, x, 0.72, z);   // egg sacs
      part(g, 0.7, 0.35, 1.1, skin, 0, 0.45, 0);
      part(g, 0.42, 0.3, 0.42, skin, 0, 0.58, 0.62);
      part(g, 0.08, 0.06, 0.03, eye, 0.11, 0.62, 0.84); part(g, 0.08, 0.06, 0.03, eye, -0.11, 0.62, 0.84);
      for (let i = 0; i < 3; i++) part(g, 0.08, 0.2, 0.08, DARK, 0, 0.7, -0.35 + i * 0.3);
      for (const [x, z] of [[0.42, 0.38], [-0.42, -0.38], [-0.42, 0.38], [0.42, -0.38]]) {
        const l = limb(g, 0.1, 0.55, 0.1, skin, x, 0.5, z);
        l.rotation.z = x > 0 ? 0.5 : -0.5; legs.push(l);
      }
    } else if (type === 'spitter') {
      legs.push(limb(g, 0.12, 0.7, 0.12, skin, 0.2, 0.7, 0), limb(g, 0.12, 0.7, 0.12, skin, -0.2, 0.7, 0));
      part(g, 0.72, 0.62, 0.72, skin, 0, 1.0, 0);                                   // bloated body
      core = new THREE.Mesh(ICO, eye); core.scale.setScalar(0.3); core.position.set(0, 1.38, 0.15); g.add(core);   // acid sac: weak spot
      part(g, 0.18, 0.18, 0.4, DARK, 0, 1.0, 0.5);                                  // spout
      part(g, 0.14, 0.14, 0.14, GROWTH, 0.3, 1.2, -0.2);
    } else if (type === 'stalker') {
      legs.push(limb(g, 0.12, 1.0, 0.14, skin, 0.12, 1.0, 0), limb(g, 0.12, 1.0, 0.14, skin, -0.12, 1.0, 0));
      part(g, 0.36, 0.7, 0.22, skin, 0, 1.35, 0);
      part(g, 0.24, 0.28, 0.24, skin, 0, 1.86, 0);
      part(g, 0.05, 0.04, 0.03, eye, 0.06, 1.9, 0.125); part(g, 0.05, 0.04, 0.03, eye, -0.06, 1.9, 0.125);
      for (const x of [0.26, -0.26]) { const a = limb(g, 0.1, 1.05, 0.1, skin, x, 1.66, 0); a.rotation.x = -0.55; arms.push(a); }
      skin.transparent = true; skin.opacity = 0.16;                                  // nearly invisible until the flashlight finds it
    } else if (type === 'husk') {
      legs.push(limb(g, 0.17, 0.9, 0.19, DARK, 0.14, 0.9, 0), limb(g, 0.17, 0.9, 0.19, DARK, -0.14, 0.9, 0));
      part(g, 0.52, 0.66, 0.3, skin, 0, 1.23, 0);
      part(g, 0.56, 0.3, 0.34, DARK, 0, 1.4, 0);              // torn vest
      part(g, 0.3, 0.3, 0.3, skin, 0, 1.7, 0);
      part(g, 0.24, 0.07, 0.04, eye, 0, 1.73, 0.15);
      part(g, 0.16, 0.14, 0.16, GROWTH, 0.24, 1.6, -0.05);    // infection growths
      part(g, 0.1, 0.1, 0.1, GROWTH, -0.2, 1.1, 0.14);
      for (const x of [0.33, -0.33]) { const a = limb(g, 0.13, 0.6, 0.13, skin, x, 1.5, 0); a.rotation.x = -1.25; arms.push(a); }
      part(g, 0.08, 0.11, 0.62, DARK, 0.12, 1.36, 0.5);       // rifle
    } else if (type === 'brute') {
      legs.push(limb(g, 0.36, 1.0, 0.42, skin, 0.36, 1.0, 0), limb(g, 0.36, 1.0, 0.42, skin, -0.36, 1.0, 0));
      part(g, 1.4, 1.1, 0.85, skin, 0, 1.55, 0);
      part(g, 1.5, 0.35, 0.95, DARK, 0, 1.95, 0);             // shoulder plating
      part(g, 0.42, 0.36, 0.42, skin, 0, 2.2, 0.2);
      part(g, 0.26, 0.14, 0.04, eye, 0, 2.2, 0.42);
      part(g, 0.3, 0.3, 0.3, GROWTH, 0.5, 1.3, 0.4);
      for (const x of [0.92, -0.92]) arms.push(limb(g, 0.4, 1.3, 0.42, skin, x, 2.0, 0));
    } else {
      legs.push(limb(g, 0.6, 1.5, 0.65, skin, 0.62, 1.5, 0), limb(g, 0.6, 1.5, 0.65, skin, -0.62, 1.5, 0));
      part(g, 2.3, 1.6, 1.25, skin, 0, 2.3, 0);
      part(g, 2.5, 0.4, 1.4, DARK, 0, 3.0, 0);
      core = new THREE.Mesh(ICO, eye); core.scale.setScalar(0.45); core.position.set(0, 2.5, 0.68); g.add(core);   // weak spot
      part(g, 0.62, 0.5, 0.62, skin, 0, 3.4, 0.15);
      for (const [x, y] of [[0.16, 3.48], [-0.16, 3.48], [0.2, 3.32], [-0.2, 3.32]]) part(g, 0.09, 0.07, 0.04, eye, x, y, 0.47);
      for (const x of [1.5, -1.5]) arms.push(limb(g, 0.62, 2.1, 0.65, skin, x, 3.05, 0));
      for (let i = 0; i < 4; i++) part(g, 0.2, 0.6, 0.2, DARK, -0.75 + i * 0.5, 3.35, -0.5);
    }
    return { g, legs, arms, core };
  }

  // ---- spawning --------------------------------------------------------------

  E.init = sc => {
    scene = sc;
    ring = new THREE.Mesh(new THREE.RingGeometry(0.9, 1, 40),
      new THREE.MeshBasicMaterial({ color: 0xff3030, transparent: true, opacity: 0.7, side: THREE.DoubleSide, depthWrite: false }));
    ring.rotation.x = -Math.PI / 2; ring.visible = false;
    scene.add(ring);
    for (let i = 0; i < 24; i++) {
      const m = new THREE.Mesh(DISC, new THREE.MeshBasicMaterial({ transparent: true, side: THREE.DoubleSide, depthWrite: false }));
      m.rotation.order = 'YXZ'; m.rotation.x = -Math.PI / 2; m.visible = false;
      scene.add(m); marks.push(m);
    }
    // Six instanced box meshes draw every zombie: torso, head, two arms, two legs.
    const zm = new THREE.MeshLambertMaterial();
    zSets = [zSet([BOX, BOX, BOX, BOX, BOX, BOX], zm)];
  };

  function zSet(geos, mat) {
    return geos.map(g => {
      const m = new THREE.InstancedMesh(g, mat, ZMAX);
      m.frustumCulled = false; m.count = 0;
      m.setColorAt(0, new THREE.Color(0xffffff));
      scene.add(m);
      return m;
    });
  }

  // The zombie models are skinned, which cannot be instanced as it is. So a few poses of each walk cycle are baked
  // into plain geometry, and every zombie is drawn as an instance of the pose its stride is in: a handful of draw
  // calls for the whole horde. norm: reuse another bake's size and footing (the crawl lies where the walk stands).
  // A grimmer skin for the dead: the model's bright colours pulled most of the way to grey, darkened and stained.
  const grims = new Map();
  function grim(map) {
    if (grims.has(map)) return grims.get(map);
    const img = map.image, c = document.createElement('canvas'), g = c.getContext('2d');
    c.width = img.width; c.height = img.height;
    g.drawImage(img, 0, 0);
    const d = g.getImageData(0, 0, c.width, c.height), a = d.data;
    for (let i = 0; i < a.length; i += 4) {
      const l = a[i] * 0.3 + a[i + 1] * 0.59 + a[i + 2] * 0.11;
      a[i] = (a[i] * 0.3 + l * 0.7) * 0.74 + 10; a[i + 1] = (a[i + 1] * 0.3 + l * 0.7) * 0.66; a[i + 2] = (a[i + 2] * 0.3 + l * 0.7) * 0.62;
    }
    g.putImageData(d, 0, 0);
    const t = new THREE.CanvasTexture(c);
    Object.assign(t, { flipY: map.flipY, colorSpace: map.colorSpace, magFilter: map.magFilter, minFilter: map.minFilter, wrapS: map.wrapS, wrapT: map.wrapT });
    grims.set(map, t);
    return t;
  }

  function bake(name, clipName, nFrames, norm) {
    const g = assets.models[name], clip = g && THREE.AnimationClip.findByName(g.animations, clipName);
    if (!clip) return null;
    const skinned = [], v = new THREE.Vector3(), uv = [], index = [];
    g.scene.traverse(o => { if (o.isSkinnedMesh) skinned.push(o); });
    let base = 0;
    for (const m of skinned) {   // one index and uv list for all the model's meshes; they share one texture sheet
      const a = m.geometry.attributes, ix = m.geometry.index;
      for (let i = 0; i < a.uv.count; i++) uv.push(a.uv.getX(i), a.uv.getY(i));
      for (let i = 0; i < ix.count; i++) index.push(base + ix.getX(i));
      base += a.position.count;
    }
    const mixer = new THREE.AnimationMixer(g.scene), action = mixer.clipAction(clip), mat = new THREE.MeshLambertMaterial({ map: grim(skinned[0].material.map) });
    action.play();
    const look = { frames: [], n: new Int32Array(nFrames), norm };
    for (let f = 0; f < nFrames; f++) {
      mixer.setTime(clip.duration * f / nFrames);
      g.scene.updateMatrixWorld(true);
      const pos = [];
      for (const m of skinned) for (let i = 0; i < m.geometry.attributes.position.count; i++) { m.getVertexPosition(i, v).applyMatrix4(m.matrixWorld); pos.push(v.x, v.y, v.z); }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      geo.setIndex(index);
      if (!look.norm) {   // first pose of the walk: feet on the ground at the origin, one unit tall
        geo.computeBoundingBox();
        const bb = geo.boundingBox;
        look.norm = { x: -(bb.min.x + bb.max.x) / 2, y: -bb.min.y, z: -(bb.min.z + bb.max.z) / 2, k: 1 / (bb.max.y - bb.min.y) };
      }
      geo.translate(look.norm.x, look.norm.y, look.norm.z).scale(look.norm.k, look.norm.k, look.norm.k);
      geo.computeVertexNormals();
      const mesh = new THREE.InstancedMesh(geo, mat, CAP);
      mesh.frustumCulled = false; mesh.count = 0;
      mesh.setColorAt(0, new THREE.Color(0xffffff));
      scene.add(mesh); look.frames.push(mesh);
    }
    mixer.stopAllAction(); mixer.uncacheRoot(g.scene);
    return look;
  }

  // Called once the model pack has loaded. Looks: 0 basic, 1 chubby, 2 one-armed, 3 basic crawling.
  E.useModels = () => {
    const basic = bake('zBasic', 'Walk', 8), chubby = bake('zChubby', 'Walk', 8), arm = bake('zArm', 'Walk', 8);
    if (!basic || !chubby || !arm) return;   // a model is missing: stay with the boxes
    looks = [basic, chubby, arm, bake('zBasic', 'Crawl', 8, basic.norm) || basic, bake('hound', 'Run', 6) || basic, bake('zRib', 'Walk', 8) || basic,   // 5: the bare-ribbed one
      ...['mOrc', 'mDemon', 'mYeti', 'mAlien', 'mTribal', 'mBlue', 'mDino', 'mKing'].map(n => bake(n, 'Walk', 8) || chubby)];   // 6 to 13: the big ones
    for (const m of zSets[0]) m.count = 0;
  };

  // How far a hit has rocked a body, in radians (back is negative). hitK: how hard and which way; hitT runs down
  // from hitT0. A body knocked flat (hitK under -2) lies there a moment, then gets up.
  const lean = e => Math.max(-1.45, e.hitK * Math.min(e.hitT, (e.hitT0 - e.hitT) * 6 + 0.06));

  function drawBaked(e, tilt, sink) {
    const L = looks[e.d.crawl && !e.d.dog ? 3 : e.d.look || 0], N = L.frames.length;
    const f = Math.floor((e.walk / 6.2832 % 1 + 1) % 1 * N), k = L.n[f];
    if (k >= CAP) return;
    L.n[f]++;
    const M = L.frames[f], h = 1.85 * e.s, w = 1 + (e.d.wide - 1) * 0.5;
    if (!tilt) tilt = e.hitT > 0 ? lean(e) : 0;   // a hit rocks the whole body: back, or forward when it was the legs
    box(M.instanceMatrix.array, k, e.pos.x, e.pos.y - sink, e.pos.z, Math.cos(e.yaw), Math.sin(e.yaw), 0, 0, 0, Math.cos(tilt), Math.sin(tilt), 0, 0, 0, h * w, h, h);
    // The model keeps its own colours; each kind tints it half way to its skin colour, and a hit flashes it.
    const sk = e.d.skin, fl = e.flash > 0 ? 2.2 : 1, ice = e.frozen > 0 ? 0.5 : 0;
    const r = sk >> 16 & 255, g = sk >> 8 & 255, b = sk & 255, mx = Math.max(r, g, b, 1), a = M.instanceColor.array, o = k * 3;
    a[o] = (0.5 + 0.5 * r / mx - ice * 0.3) * fl; a[o + 1] = (0.5 + 0.5 * g / mx) * fl; a[o + 2] = (0.5 + 0.5 * b / mx + ice) * fl;
  }

  E.reset = () => {
    for (const e of E.list) if (!e.inst) { scene.remove(e.g); e.skin.dispose(); }   // zombies have no model of their own
    for (const s of E.shots) scene.remove(s.mesh);
    E.list.length = E.shots.length = E.pools.length = E.dying.length = E.booms.length = E.warns.length = acts.length = 0;
    flow = null; ring.visible = false;
    for (const m of marks) m.visible = false;
    markN = markUp = mire = E.drag = 0;
    byId.clear(); gone.clear(); zid = 0;
    for (const m of zSets[0]) m.count = 0;
    if (looks) for (const L of looks) for (const m of L.frames) m.count = 0;
  };

  // A vent the player can walk to (sealed wings do not count): far away, preferably out of sight.
  function vent() {
    const p = player.pos, reach = level.field(level.cell(p.x, p.z));
    const open = level.spawns.filter(s => reach[level.cell(s.x, s.z)] >= 0);
    const far = open.filter(s => Math.hypot(s.x - p.x, s.z - p.z) > 12);
    const hidden = far.filter(s => !level.los([s.x, 1, s.z], player.eye()));
    return pick(hidden.length ? hidden : far.length ? far : open.length ? open : level.spawns);
  }

  E.spawn = (type, at, alerted) => {
    const d = TYPES[type];
    if (d.inst) return spawnZombie(type, at);
    if (!at) at = vent();
    const skin = new THREE.MeshStandardMaterial({ color: d.skin, roughness: 0.8, flatShading: true });
    const hp = d.hp * G.diff.hp * (G.daily ? G.daily.ehp : 1) * (d.boss ? 1 : 1 + 0.06 * Math.max(0, G.wave.n - 1));
    const e = Object.assign(build(type, skin), {
      type, d, skin, hp, maxHp: hp,
      pos: { x: at.x + rand(-0.5, 0.5), y: 0, z: at.z + rand(-0.5, 0.5) }, vx: 0, vy: 0, vz: 0, yaw: rand(6.28),
      alert: false, mode: 'patrol', t: 0, cool: rand(0.5, 1.5), age: 0,
      senseT: rand(0.2), sees: false, clear: false, dist: 99, dx: 0, dz: 1,
      wx: 0, wz: 0, sp: 1, fx: 0, fz: 1,                   // wish direction, speed factor, facing
      walk: rand(6), flash: 0, stag: 0, crouch: 0, rise: 1, phase: rand(6.28),
      dead: false, deadT: 0, field: null, flanker: Math.random() < 0.45,
      leap: false, bit: false, blocked: false, shots: 0, side: 1, stuckT: 0, lostT: 0,
      summoned: 0, volT: 2, slamT: 3, lit: false, gib: false,
    });
    scene.add(e.g);
    E.list.push(e);
    if (alerted) alert(e, false);
    return e;
  };

  E.alive = () => E.list.reduce((n, e) => n + (e.dead ? 0 : 1), 0);
  E.hunting = () => E.list.some(e => !e.dead && e.alert);

  // ---- senses ----------------------------------------------------------------

  function alert(e, shout) {
    if (e.alert || e.dead) return;
    e.alert = true; e.mode = 'advance'; e.t = 0; e.field = null;
    if (e.type === 'husk' && e.flanker) flank(e);
    if (!shout) return;
    audio[e.type](e.pos);
    for (const o of E.list) if (!o.alert && Math.hypot(o.pos.x - e.pos.x, o.pos.z - e.pos.z) < 16) alert(o, false);
  }

  // Gunfire, explosions and footsteps wake every idle enemy in range.
  E.noise = (x, z, radius) => {
    for (const e of E.list) if (!e.alert && Math.hypot(e.pos.x - x, e.pos.z - z) < radius) alert(e, false);
  };

  function sense(e, dt) {
    const p = player, dx = p.pos.x - e.pos.x, dz = p.pos.z - e.pos.z;
    e.dist = Math.hypot(dx, dz);
    e.dx = dx / (e.dist || 1); e.dz = dz / (e.dist || 1);
    // A stalker is "lit" while it stands in the flashlight cone.
    e.lit = e.type === 'stalker' && p.lightOn && e.sees && e.dist < 20 && Math.sin(p.yaw) * e.dx + Math.cos(p.yaw) * e.dz > 0.9;
    e.senseT -= dt;
    if (e.senseT > 0) return;
    e.senseT = rand(0.14, 0.24);
    const eye = [e.pos.x, e.pos.y + e.d.h * 0.85 * (1 - e.crouch * 0.38), e.pos.z];
    e.sees = e.dist < 45 && abilities.hidden <= 0 && level.los(eye, p.eye());
    // "clear" also needs an open path at knee height, so nobody runs straight into a crate.
    e.clear = e.sees && level.los([e.pos.x, 0.4, e.pos.z], [p.pos.x, p.pos.y + 0.4, p.pos.z]);
    if (e.alert) return;
    // The flashlight doubles how far away you are spotted; crouching shortens it.
    const range = (p.lightOn ? 24 : 12) * lerp(1, 0.6, p.crouch);
    const facing = Math.sin(e.yaw) * e.dx + Math.cos(e.yaw) * e.dz;
    if ((e.sees && e.dist < range && (facing > 0.2 || e.dist < 4)) || e.age > 25) alert(e, e.age <= 25);
  }

  // ---- steering ---------------------------------------------------------------

  // Walk along a distance field; false once its goal cell is reached.
  function follow(e, f, speed = 1) {
    const s = level.step(f, e.pos.x, e.pos.z);
    if (!s) { e.wx = e.wz = 0; return false; }
    const dx = s.x - e.pos.x, dz = s.z - e.pos.z, l = Math.hypot(dx, dz) || 1;
    e.wx = e.fx = dx / l; e.wz = e.fz = dz / l; e.sp = speed;
    return true;
  }
  // Toward the player: straight when the way is open, otherwise along the shared flow field.
  function chase(e, speed = 1) {
    if (e.clear && e.dist < 10) { e.wx = e.fx = e.dx; e.wz = e.fz = e.dz; e.sp = speed; }
    else follow(e, flow, speed);
  }
  function hold(e) { e.wx = e.wz = 0; e.fx = e.dx; e.fz = e.dz; }

  // Best walkable cell by score(cellCentre, distToEnemy, distToPlayer); null scores are skipped.
  function findCell(e, score) {
    const p = player.pos;
    let best = -1, bs = 1e9;
    for (let i = 0; i < level.W * level.H; i++) {
      if (level.blocked[i]) continue;
      const c = level.center(i), s = score(c, Math.hypot(c.x - e.pos.x, c.z - e.pos.z), Math.hypot(c.x - p.x, c.z - p.z));
      if (s !== null && s < bs) { bs = s; best = i; }
    }
    return best;
  }

  // Nearest spot the player cannot see.
  function takeCover(e) {
    const eye = player.eye();
    const i = findCell(e, (c, de, dp) => (de > 14 || de < 1 || dp < 5 || level.los([c.x, 1, c.z], eye) ? null : de + Math.random() * 2));
    if (i < 0) return false;
    e.field = level.field(i); e.mode = 'cover'; e.t = 5;
    return true;
  }

  // A firing spot on the far side of the player from where this enemy stands.
  function flank(e) {
    const p = player.pos, eye = player.eye();
    const ex = e.pos.x - p.x, ez = e.pos.z - p.z, el = Math.hypot(ex, ez) || 1;
    const i = findCell(e, (c, de, dp) => {
      if (dp < 6 || dp > 13) return null;
      if (((c.x - p.x) * ex + (c.z - p.z) * ez) / (dp * el) > -0.1) return null;
      return level.los([c.x, 1.5, c.z], eye) ? Math.random() : null;
    });
    if (i < 0) return false;
    e.field = level.field(i); e.mode = 'flank'; e.t = 9;
    return true;
  }

  function patrol(e, dt) {
    e.t -= dt;
    if (!e.field || e.t <= 0) {
      // Drift toward the player's part of the facility so a wave never stalls.
      let c = 0;
      for (let k = 0; k < 6; k++) {
        c = level.nearestFree((Math.random() * level.W * level.H) | 0);
        const q = level.center(c);
        if (Math.hypot(q.x - player.pos.x, q.z - player.pos.z) < 20) break;
      }
      e.field = level.field(c); e.t = rand(5, 10);
    }
    follow(e, e.field, 0.45);
  }

  // ---- attacks ----------------------------------------------------------------

  function shoot(e) {
    const p = player, eye = p.eye(), k = 1 - e.crouch * 0.38;
    const mz = [e.pos.x + Math.sin(e.yaw) * 0.6, e.pos.y + 1.36 * k, e.pos.z + Math.cos(e.yaw) * 0.6];
    const target = [eye[0], eye[1] - 0.35, eye[2]];
    audio.enemyShot(e.pos);
    fx.burst(mz[0], mz[1], mz[2], { n: 3, color: 0xffb060, speed: 2, life: 0.08, size: 0.12, grav: 0 });
    const moving = Math.hypot(p.vel.x, p.vel.z);
    const chance = clamp(0.62 + G.diff.acc - e.dist * 0.014 - (moving > 6 ? 0.2 : moving > 2 ? 0.1 : 0) - p.crouch * 0.1, 0.12, 0.8);
    if (level.los(mz, target) && Math.random() < chance) {
      fx.tracer(mz, target, 0xff6a4a);
      p.damage((e.d.dmg * (e.pow || 1)), e.pos);
      return;
    }
    const off = 0.5 + e.dist * 0.05;
    const d = [target[0] - mz[0] + rand(-off, off), target[1] - mz[1] + rand(-off * 0.4, off), target[2] - mz[2] + rand(-off, off)];
    const l = Math.hypot(d[0], d[1], d[2]);
    d[0] /= l; d[1] /= l; d[2] /= l;
    const h = level.raycast(mz, d, 70), t = h ? h.t : 70, end = [mz[0] + d[0] * t, mz[1] + d[1] * t, mz[2] + d[2] * t];
    fx.tracer(mz, end, 0xff6a4a);
    if (h) {
      fx.burst(end[0], end[1], end[2], { n: 4, color: 0xffc070, speed: 3, life: 0.25, size: 0.05 });
      fx.decal(end[0], end[1], end[2], h.n[0], h.n[1], h.n[2], 0.16, 0x0a0a0a);
      audio.ricochet({ x: end[0], z: end[2] });
    }
  }

  function afterBurst(e) {
    const r = Math.random(), hurt = e.hp < e.maxHp * 0.5;
    if (r < (hurt ? 0.7 : 0.3) && takeCover(e)) return;
    if (e.flanker && r > 0.5 && flank(e)) return;
    e.mode = 'strafe'; e.side = Math.random() < 0.5 ? 1 : -1; e.t = rand(0.7, 1.5);
  }

  function spit(e) {
    const p = player, eye = p.eye();
    const o = [e.pos.x + Math.sin(e.yaw) * 1.1, 2.5, e.pos.z + Math.cos(e.yaw) * 1.1];
    const lead = e.dist / 16 * 0.6;
    const d = [eye[0] + p.vel.x * lead - o[0], eye[1] - 0.3 - o[1], eye[2] + p.vel.z * lead - o[2]], l = Math.hypot(d[0], d[1], d[2]);
    const mesh = new THREE.Mesh(ICO, SPIT);
    mesh.scale.setScalar(0.22); mesh.position.set(o[0], o[1], o[2]);
    scene.add(mesh);
    E.shots.push({ p: o, v: [d[0] / l * 16, d[1] / l * 16, d[2] / l * 16], life: 4, mesh });
    audio.spit(e.pos);
  }

  function slam(e) {
    const p = player;
    audio.thud(e.pos);
    G.shake = Math.max(G.shake, clamp(1.3 - e.dist / 14, 0.2, 1));
    for (let a = 0; a < 6.28; a += 0.4) fx.burst(e.pos.x + Math.cos(a) * 5, 0.2, e.pos.z + Math.sin(a) * 5, { n: 3, color: 0x6a5a4a, speed: 3, life: 0.7, size: 0.3, grav: 2, up: 2 });
    if (e.dist < 7.5 && p.onGround) { p.damage((e.d.dmg * (e.pow || 1)), e.pos); p.vel.y = 6; }   // jump to dodge the shockwave
  }

  // ---- behaviour per type -------------------------------------------------------

  // Acid lobbed in an arc at where the player is heading; it leaves a burning pool.
  function lob(e) {
    const p = player, g = 12, o = [e.pos.x + Math.sin(e.yaw) * 0.7, 1.1, e.pos.z + Math.cos(e.yaw) * 0.7];
    const T = clamp(e.dist / 11, 0.7, 1.6), tx = p.pos.x + p.vel.x * T * 0.5, tz = p.pos.z + p.vel.z * T * 0.5;
    const mesh = new THREE.Mesh(ICO, SPIT);
    mesh.scale.setScalar(0.18); mesh.position.set(o[0], o[1], o[2]);
    scene.add(mesh);
    E.shots.push({ p: o, v: [(tx - o[0]) / T, (p.pos.y + 0.2 - o[1] + 0.5 * g * T * T) / T, (tz - o[2]) / T], g, pool: true, life: 4, mesh });
    audio.spit(e.pos);
  }

  const BRAIN = {
    spitter(e, dt) {
      e.t -= dt;
      if (e.mode === 'aim') {
        hold(e);
        if (e.t <= 0) { lob(e); e.mode = 'advance'; e.cool = rand(1.8, 2.6); }
      } else {
        if (e.sees && e.dist < 7) { e.wx = -e.dx; e.wz = -e.dz; e.sp = 1; e.fx = e.dx; e.fz = e.dz; }   // too close: back away
        else if (e.sees && e.dist < 16) hold(e);
        else chase(e);
        if (e.sees && e.dist < 18 && e.cool <= 0) { e.mode = 'aim'; e.t = 0.6; }
      }
    },

    // Rushes in the dark; caught in the flashlight beam it recoils and is easier to kill.
    stalker(e) {
      if (e.lit) { e.wx = -e.dx; e.wz = -e.dz; e.sp = 0.3; e.fx = e.dx; e.fz = e.dz; }
      else if (e.dist < 1.7) {
        hold(e);
        if (e.cool <= 0 && e.sees) { player.damage((e.d.dmg * (e.pow || 1)), e.pos); e.cool = 1; audio.stalker(e.pos); }
      } else chase(e);
    },

    // The mid-run boss hunts like a huge crawler and gives birth to more of them.
    matron(e, dt) {
      BRAIN.crawler(e, dt);
      e.volT -= dt;
      if (e.volT > 0 || e.leap) return;
      e.volT = 7;
      if (E.list.filter(o => o.type === 'crawler' && !o.dead).length >= 6) return;
      for (let i = 0; i < 2; i++) E.spawn('crawler', { x: e.pos.x, z: e.pos.z }, true).rise = 0.4;
      audio.matron(e.pos);
      fx.burst(e.pos.x, 0.8, e.pos.z, { n: 12, color: ICHOR, speed: 4, life: 0.6, size: 0.14 });
    },

    crawler(e, dt) {
      const p = player;
      if (e.leap) {
        e.vy -= 20 * dt; e.pos.y += e.vy * dt;
        if (e.pos.y <= 0) { e.pos.y = 0; e.leap = false; e.vx *= 0.3; e.vz *= 0.3; }
        if (!e.bit && Math.hypot(p.pos.x - e.pos.x, p.pos.y + 0.5 - e.pos.y, p.pos.z - e.pos.z) < e.d.r + 0.8) { e.bit = true; p.damage((e.d.dmg * (e.pow || 1)), e.pos); }
        return;
      }
      if (e.clear && e.dist < 7 && e.dist > 2 && e.cool <= 0) {
        e.leap = true; e.bit = false; e.cool = rand(1.6, 2.6);
        e.vx = e.dx * 11.5; e.vz = e.dz * 11.5; e.vy = 5.2; e.fx = e.dx; e.fz = e.dz;
        audio.crawler(e.pos);
      } else if (e.dist < e.d.r + 1.05) {
        hold(e);
        if (e.cool <= 0 && e.sees) { p.damage((e.d.dmg * (e.pow || 1)) * 0.7, e.pos); e.cool = 0.9; }
      } else {
        chase(e);
        if (e.clear && e.dist < 12) {   // weave while closing in
          const s = Math.sin(G.time * 5 + e.phase) * 0.7;
          e.wx -= e.dz * s; e.wz += e.dx * s;
        }
      }
    },

    husk(e, dt) {
      e.t -= dt;
      if (e.mode === 'advance') {
        chase(e);
        if (e.sees && e.dist < 22) { e.mode = 'aim'; e.t = rand(0.4, 0.75); }
      } else if (e.mode === 'aim') {
        hold(e);
        if (!e.sees) e.mode = 'advance';
        else if (e.t <= 0) { e.mode = 'burst'; e.shots = 3; e.t = 0; }
      } else if (e.mode === 'burst') {
        hold(e);
        if (e.t <= 0) { shoot(e); e.t = 0.13; if (--e.shots <= 0) afterBurst(e); }
      } else if (e.mode === 'strafe') {
        e.wx = -e.dz * e.side; e.wz = e.dx * e.side; e.sp = 0.7; e.fx = e.dx; e.fz = e.dz;
        if (e.t <= 0) { e.mode = e.sees ? 'aim' : 'advance'; e.t = rand(0.3, 0.6); }
      } else if (e.mode === 'cover') {
        if (!follow(e, e.field, 1.15) || e.t <= 0) { e.mode = 'hide'; e.t = rand(1.2, 2.6); }
      } else if (e.mode === 'hide') {
        hold(e);
        if (e.t <= 0 || (e.sees && e.dist < 5)) e.mode = 'advance';
      } else if (e.mode === 'flank') {
        if (!follow(e, e.field, 1.15) || e.t <= 0 || (e.sees && e.dist < 8)) { e.mode = 'aim'; e.t = 0.3; }
      }
      e.crouch = approach(e.crouch, e.mode === 'hide' ? 1 : 0, dt * 5);
    },

    brute(e, dt) {
      const p = player;
      e.t -= dt;
      if (e.mode === 'advance') {
        chase(e);
        if (e.cool <= 0 && e.dist < 2.6) { e.mode = 'swing'; e.t = 0.45; }
        else if (e.cool <= 0 && e.clear && e.dist < 11 && e.dist > 4) { e.mode = 'windup'; e.t = 0.75; audio.brute(e.pos); }
      } else if (e.mode === 'windup') {
        hold(e);
        if (e.t <= 0) { e.mode = 'charge'; e.t = 1.2; e.fx = e.dx; e.fz = e.dz; e.vx = e.dx * 13; e.vz = e.dz * 13; }
      } else if (e.mode === 'charge') {
        if (e.dist < e.d.r + 0.9) {
          const l = Math.hypot(e.vx, e.vz) || 1;
          p.damage(36, e.pos); p.vel.x += e.vx / l * 9; p.vel.z += e.vz / l * 9; p.vel.y = 4.5;
          e.mode = 'advance'; e.cool = 2.2;
        } else if (e.blocked) {   // ran into a wall: stunned and open to attack
          e.mode = 'stun'; e.t = 1.3; e.vx = e.vz = 0;
          audio.thud(e.pos); G.shake = Math.max(G.shake, clamp(1 - e.dist / 12, 0, 0.6));
          fx.burst(e.pos.x, 1.2, e.pos.z, { n: 14, color: 0x6a6a66, speed: 4, life: 0.6, size: 0.2, grav: 6 });
        } else if (e.t <= 0) { e.mode = 'advance'; e.cool = 1.8; }
      } else if (e.mode === 'stun') {
        e.wx = e.wz = 0;
        if (e.t <= 0) { e.mode = 'advance'; e.cool = 1; }
      } else if (e.mode === 'swing') {
        hold(e);
        if (e.t <= 0) { if (e.dist < 3) p.damage((e.d.dmg * (e.pow || 1)), e.pos); e.mode = 'advance'; e.cool = 1.3; }
      }
    },

    warden(e, dt) {
      e.t -= dt; e.volT -= dt; e.slamT -= dt;
      const rage = e.hp < e.maxHp * 0.34;
      // Calls crawlers twice: at two thirds and at one third of its health.
      if (e.mode === 'advance' && e.summoned < 2 && e.hp < e.maxHp * (e.summoned ? 0.33 : 0.66)) {
        e.summoned++; e.mode = 'roar'; e.t = 1.4;
        audio.warden(e.pos); G.shake = Math.max(G.shake, 0.7);
        hud.banner('THE WARDEN CALLS', 'crawlers incoming');
      }
      if (e.mode === 'advance') {
        chase(e, rage ? 1.5 : 1);
        if (e.slamT <= 0 && e.dist < 6.5) { e.mode = 'slam'; e.t = 1; audio.brute(e.pos); }
        else if (e.volT <= 0 && e.sees) { e.mode = 'volley'; e.shots = rage ? 5 : 3; e.t = 0.35; }
      } else if (e.mode === 'volley') {
        hold(e);
        if (e.t <= 0) { spit(e); e.t = 0.28; if (--e.shots <= 0) { e.mode = 'advance'; e.volT = rand(2.2, 3.4) * (rage ? 0.7 : 1); } }
      } else if (e.mode === 'slam') {
        e.wx = e.wz = 0;
        ring.visible = true; ring.position.set(e.pos.x, 0.06, e.pos.z); ring.scale.setScalar(7.5 * (1 - clamp(e.t, 0, 1)) + 0.1);
        if (e.t <= 0) { slam(e); ring.visible = false; e.mode = 'advance'; e.slamT = rand(4.5, 6); }
      } else if (e.mode === 'roar') {
        hold(e);
        if (e.t <= 0) { for (let i = 0; i < 3 + e.summoned; i++) E.spawn('crawler', null, true); e.mode = 'advance'; }
      }
    },
  };

  // ---- movement, pose, death -------------------------------------------------------

  function move(e, dt) {
    const free = e.leap || e.mode === 'charge';   // committed motion: no steering
    if (!free) {
      const l = Math.max(1, Math.hypot(e.wx, e.wz)), sp = e.d.speed * e.sp, a = Math.min(1, 8 * dt);
      e.vx += (e.wx / l * sp - e.vx) * a; e.vz += (e.wz / l * sp - e.vz) * a;
    }
    const ox = e.pos.x, oz = e.pos.z;
    e.pos.x += e.vx * dt; e.pos.z += e.vz * dt;
    level.resolve(e.pos, e.d.r, e.d.h);
    const moved = Math.hypot(e.pos.x - ox, e.pos.z - oz), meant = Math.hypot(e.vx, e.vz) * dt;
    e.blocked = free && moved < meant * 0.4;
    if (e.leap && e.blocked) { e.vx *= 0.2; e.vz *= 0.2; }
    // Watchdog: walking but going nowhere for a second means wedged on something, so shove sideways.
    e.stuckT = !free && meant > 0.01 && moved < meant * 0.25 ? e.stuckT + dt : 0;
    if (e.stuckT > 1) { const s = Math.random() < 0.5 ? 4 : -4; e.vx = -e.wz * s; e.vz = e.wx * s; e.stuckT = 0; }
  }

  function pose(e, dt) {
    let da = Math.atan2(e.fx, e.fz) - e.yaw;
    da = Math.atan2(Math.sin(da), Math.cos(da));
    e.yaw += da * Math.min(1, dt * 9);
    const sp = Math.hypot(e.vx, e.vz);
    e.walk += sp * dt * e.d.stride;
    const s = Math.sin(e.walk) * Math.min(1, sp / 1.5) * 0.7;
    e.legs.forEach((l, i) => { l.rotation.x = s * (e.legs.length === 4 ? (i < 2 ? 1.2 : -1.2) : i ? -1 : 1); });
    if (e.type === 'brute' || e.type === 'warden') {
      const up = { windup: -2.5, slam: -2.7, swing: -2.2, charge: -1.2, roar: -3 }[e.mode] || 0;
      e.arms.forEach((a, i) => { a.rotation.x = approach(a.rotation.x, up || (i ? s : -s) * 0.6, dt * 9); });
    }
    e.g.position.set(e.pos.x, e.pos.y - e.rise * e.d.h, e.pos.z);
    e.g.rotation.set(e.leap ? -0.4 : e.mode === 'stun' ? 0.3 : e.flash > 0 ? -0.22 : 0, e.yaw, 0);   // flinch back when hit
    const sc = e.d.scale || 1;
    e.g.scale.set(sc, sc * (1 - e.crouch * 0.38), sc);
    if (e.flash > 0) { e.flash -= dt; if (e.flash <= 0) e.skin.emissive.setHex(0); }
    if (e.core) e.core.scale.setScalar((e.type === 'warden' ? 0.45 : 0.3) * (1 + Math.sin(G.time * 6) * 0.1));
    if (e.type === 'stalker') e.skin.opacity = approach(e.skin.opacity, e.lit || e.flash > 0 ? 1 : 0.16, dt * 4);
  }

  // Returns true once the body can be removed.
  function corpse(e, dt) {
    e.deadT += dt;
    const k = Math.min(1, e.deadT / 0.4), sink = Math.max(0, e.deadT - 5) * 0.5;
    if (e.gib) { scene.remove(e.g); e.skin.dispose(); return true; }                               // blown apart: nothing left
    if (e.type === 'crawler' || e.type === 'matron') { e.g.rotation.z = k * Math.PI; e.g.position.y = k * 0.9 * (e.d.scale || 1) - sink; }   // flips onto its back
    else { e.g.rotation.x = -k * 1.5; e.g.position.y = k * 0.15 - sink; }                          // falls backward
    if (e.deadT < 7.5) return false;
    scene.remove(e.g); e.skin.dispose();
    return true;
  }

  function kill(e, info) {
    e.dead = true; e.deadT = 0; e.skin.emissive.setHex(0); e.skin.opacity = 1;
    if (e.mode === 'slam') ring.visible = false;
    const big = e.type === 'brute' || !!e.d.boss;
    // Explosions tear the smaller ones to pieces.
    e.gib = !!info.boom && !big;
    if (e.gib) {
      fx.burst(e.pos.x, e.d.h * 0.5, e.pos.z, { n: 16, color: e.d.skin, speed: 8, life: 1.6, size: 0.26, up: 3 });
      fx.burst(e.pos.x, e.d.h * 0.5, e.pos.z, { n: 22, color: 0x2a5a1a, speed: 7, life: 1.1, size: 0.16, up: 2 });
    }
    audio.death(e.pos, big);
    fx.burst(e.pos.x, e.d.h * 0.5, e.pos.z, { n: big ? 40 : 14, color: ICHOR, speed: big ? 7 : 4.5, life: 0.8, size: big ? 0.22 : 0.12 });
    fx.decal(e.pos.x, 0, e.pos.z, 0, 1, 0, e.d.r * 4, 0x1c3a12);
    G.onKill(e, !!info.head);
  }

  // info: { head, boom, dx, dz (push direction), x, y, z (hit point) }
  E.damage = (e, amt, info = {}) => {
    if (e.dead) return false;
    const mult = info.head ? (e.d.armor ? 2 : 2.5) : info.boom ? 0.9 : e.d.armor || 1;   // armoured types: weak spot x2
    amt *= abilities.boost;   // a skill that makes every hit harder
    if (e.inst && net.guest) return claim(e, amt * mult * G.mods.dmg * (e.frozen > 0 ? 1.5 : 1), info);
    if (e.inst) return hurtZombie(e, amt * mult * G.mods.dmg * (e.frozen > 0 ? 1.5 : 1), info);
    e.hp -= amt * mult * G.mods.dmg * (e.lit ? 1.5 : 1);
    e.flash = 0.09; e.skin.emissive.setHex(info.head ? 0xaa2a10 : 0x555555);
    if (!e.leap && e.mode !== 'charge') {
      const l = Math.hypot(info.dx || 0, info.dz || 0) || 1, k = (info.boom ? 5 : 1.4) / (e.d.r * e.d.r * 6);
      e.vx += (info.dx || 0) / l * k; e.vz += (info.dz || 0) / l * k;
      if (e.d.r < 0.5) e.stag = 0.16;   // small enemies flinch
    }
    if (info.x !== undefined) fx.burst(info.x, info.y, info.z, { n: info.head ? 9 : 5, color: ICHOR, speed: 3.5, life: 0.5, size: 0.09 });
    audio.flesh(e.pos);
    alert(e, true);
    if (e.hp <= 0) { kill(e, info); return true; }
    if (e.type === 'husk' && Math.random() < 0.3 && (e.mode === 'advance' || e.mode === 'aim' || e.mode === 'strafe')) takeCover(e);
    return false;
  };

  // ---- hit tests -------------------------------------------------------------------

  function raySphere(o, d, cx, cy, cz, r) {
    const x = o[0] - cx, y = o[1] - cy, z = o[2] - cz, b = x * d[0] + y * d[1] + z * d[2], disc = b * b - (x * x + y * y + z * z - r * r);
    if (disc < 0) return null;
    const t = -b - Math.sqrt(disc);
    return t >= 0 ? t : null;
  }
  function rayBox(o, d, lo, hi) {
    let t0 = 0, t1 = 1e9;
    for (let a = 0; a < 3; a++) {
      if (Math.abs(d[a]) < 1e-9) { if (o[a] < lo[a] || o[a] > hi[a]) return null; continue; }
      let ta = (lo[a] - o[a]) / d[a], tb = (hi[a] - o[a]) / d[a];
      if (ta > tb) { const tmp = ta; ta = tb; tb = tmp; }
      if (ta > t0) t0 = ta;
      if (tb < t1) t1 = tb;
      if (t0 > t1) return null;
    }
    return t0;
  }

  // All living enemies the ray passes through before maxT, nearest first: [{ t, e, head }].
  E.raycast = (o, d, maxT) => {
    const hits = [];
    for (const e of E.list) {
      if (e.dead) continue;
      const k = 1 - e.crouch * 0.38, r = e.d.r;
      const th = raySphere(o, d, e.pos.x + Math.sin(e.yaw) * e.d.headF, e.pos.y + e.d.headY * k, e.pos.z + Math.cos(e.yaw) * e.d.headF, e.d.headR);
      const tb = rayBox(o, d, [e.pos.x - r, e.pos.y, e.pos.z - r], [e.pos.x + r, e.pos.y + e.d.h * k * 0.92, e.pos.z + r]);
      if (th === null && tb === null) continue;
      const head = th !== null && (tb === null || th <= tb + 0.35);
      const t = head ? th : tb;
      if (t < maxT) hits.push({ t, e, head });
    }
    return hits.sort((a, b) => a.t - b.t);
  };

  // ---- horde ------------------------------------------------------------------------------
  // Zombies are plain objects in E.list (so weapons, HUD and abilities treat them like any enemy), but they
  // skip the per-enemy senses and models: they follow one shared flow field, collide with the tile grid,
  // keep apart through a spatial hash, and are drawn as instances.

  // Huge maps have no vents: the dead rise all around the player, 30 to 55 m out, wherever they can walk to him.
  function ringSpot() {
    const p = anyone();
    for (let k = 0; k < 16; k++) {
      const a = rand(6.283), d = rand(G.wx.ring[0], G.wx.ring[1]), x = p.x + Math.cos(a) * d, z = p.z + Math.sin(a) * d;   // fog and night let them rise closer
      if (x < 3 || z < 3 || x > level.W * CELL - 3 || z > level.H * CELL - 3) continue;
      const c = level.cell(x, z);
      if (!level.blocked[c] && (!flow || flow[c] >= 0)) return { x, z };
    }
    return { x: p.x, z: p.z };
  }

  // mut: the mutation it carries; rolled here unless given. id: its number; the next free one unless given.
  // A co-op guest is told both by the host. It must never number a zombie itself: its own count drifts from the
  // host's, and a number taken twice would knock another zombie out of byId.
  function spawnZombie(type, at, mut = TYPES[type].boss ? null : rollMut(G.wave.n), id = zid = zid + 1 & 0xffff) {
    const d = mut ? mutant(type, mut) : TYPES[type], p = anyone(), pack = d.dog && !at;
    // Defend the wall: far up the field (the first wave starts part of the way down, so the wait is short).
    if (!at && level.wallZ) at = { x: rand(4, level.W * CELL - 4), z: rand(5, 18) + (G.wave.n <= 1 ? rand(0, 60) : 0) };
    if (!at && level.big) at = ringSpot();
    // A spot asked for by a screamer or a brood may be inside a wall or a walled-off pocket: use the ring instead.
    if (at && flow && level.horde && !level.wallZ && flow[level.cell(at.x, at.z)] < 0) at = level.big ? ringSpot() : null;
    if (!at) {   // the nearest of a few random breaches that are still a fair walk away
      let bd = 1e9;
      for (let k = 0; k < 4; k++) {
        const s = pick(level.spawns), d = Math.hypot(s.x - p.x, s.z - p.z);
        if (d > 22 && d < bd) { bd = d; at = s; }
      }
      at = at || pick(level.spawns);
    }
    // Strength by wave (G.wave.str, 1 to 5): all of it on health, part of it on damage; bosses feel half of it.
    const str = d.boss ? Math.sqrt(G.wave.str || 1) : G.wave.str || 1;
    const hp = d.hp * G.diff.hp * (G.daily ? G.daily.ehp : 1) * str;
    if (pack) for (let i = 0; i < 3; i++) spawnZombie('dog', { x: at.x + rand(-2, 2), z: at.z + rand(-2, 2) });   // the rest of the pack
    const shade = rand(0.55, 1);
    const e = {
      type, d, inst: true, hp, maxHp: hp, pow: 1 + (str - 1) * 0.375, s: d.scale * rand(0.93, 1.07), speed: d.speed * rand(0.8, 1.2),
      pos: { x: at.x + rand(-0.8, 0.8), y: 0, z: at.z + rand(-0.8, 0.8) }, vx: 0, vz: 0, yaw: rand(6.28),
      ox: rand(-0.7, 0.7), oz: rand(-0.7, 0.7),          // personal offset inside a cell, so streams do not form single files
      cloth: d.cloth || (Math.random() < 0.2 ? [rand(0.3, 0.45), 0.06, 0.05] : [rand(0.25, 0.6) * shade, rand(0.25, 0.55) * shade, rand(0.25, 0.6) * shade]),   // some are soaked in blood
      alt: Math.random() < 0.4,          // takes the second route, so the horde arrives from more than one street
      ang: rand(6.283),                  // its place in the ring when the horde closes round the player
      lost: 0, lungeT: -rand(1, 4), rage: 0, timer: rand(2, 6), shield: false, stompT: 0, slow: 0,   // stompT > 0: the Titan's foot is up
      noArm: Math.random() < 0.18 ? (Math.random() < 0.5 ? 1 : 2) : 0,   // 1 or 2: that arm is gone
      hunch: rand(0, 0.4), noHead: false, frozen: 0,
      hitK: -1.2, hitT0: 0.25, hitF: 0, hitSum: 0, limp: 0, trod: 0,   // how the last hit rocks it (see react); limp: a leg hit slows it
      // A boss's attack (see mawAct, bloomAct). atk: its stage, 0 when it only walks; free: it moves itself;
      // pose: the lean it is drawn with; cx, cz: the way it runs, or where it lands; sx, sz: where a leap began.
      atk: 0, atkT: 0, free: false, pose: 0, cx: 0, cz: 0, sx: 0, sz: 0, run: 0, bit: 0, shed: 0, leapT: 0,
      alert: true, sees: true, clear: true, lit: false, leap: false, crouch: 0, mode: 'advance',
      dist: 99, dx: 0, dz: 1, cell: 0, cool: rand(1), stag: 0, flash: 0, hitT: 0, walk: rand(6), rise: 0.6, dead: false,
    };
    e.id = id;
    byId.set(id, e);
    E.list.push(e);
    return e;
  }

  // For every cell, the neighbour that leads toward the player (-1 where there is no way).
  function buildNext(f = flow, second = false) {
    const W = level.W, n = W * level.H, bl = level.blocked;
    if (!nextCell || nextCell.length !== n) { nextCell = new Int32Array(n); nextB = new Int32Array(n).fill(-1); zHead = new Int32Array(n); }
    const out = second ? nextB : nextCell;
    for (let i = 0; i < n; i++) {
      if (f[i] <= 0) { out[i] = f[i] === 0 ? i : -1; continue; }
      let best = i, bd = f[i];
      for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
        const j = i + dx + dz * W;
        if ((!dx && !dz) || f[j] < 0 || f[j] >= bd) continue;
        if (dx && dz && (bl[i + dx] || bl[i + dz * W])) continue;
        bd = f[j]; best = j;
      }
      out[i] = best;
    }
  }

  // The second field: toward the generator while one is under attack; otherwise a different way to the player,
  // found by pretending a random scatter of cells is closed.
  function buildSecond(dt) {
    flowBT -= dt; maskT -= dt;
    if (flowBT > 0) return;
    flowBT = 0.5;
    const p = player.pos, n = level.W * level.H;
    if (E.goalB) flowB = level.field(level.cell(E.goalB.x, E.goalB.z));
    else {
      if (!mask || mask.length !== n || maskT <= 0) {
        maskT = 5;
        mask = new Uint8Array(n);
        for (let i = 0; i < n; i++) mask[i] = level.blocked[i] || Math.random() < 0.07 ? 1 : 0;
      }
      flowB = level.field(net.host ? goalCells() : level.cell(p.x, p.z), mask);
    }
    buildNext(flowB, true);
  }

  // Acid or fire left on the ground (in co-op the guests get it too).
  function pool(x, z, fire) {
    if (E.pools.length >= 70) return;
    const q = { x, z, t: 6, tick: 0, fire };
    E.pools.push(q); net.pool(q);
  }

  // How a body takes a hit, by where and how hard: the flash and the way it rocks. Returns 1 for a hit in the
  // legs (it stumbles forward), 2 for a heavy one that floors it (a shell at close range, a blast, a big blade:
  // 40 damage or more and 45% of its health within one step, or a blast worth 15% of it), 0 for the rest.
  // The frostbitten cannot be floored, and a boss only flinches.
  function react(e, dmg, info) {
    const d = e.d;
    e.flash = info.head ? 0.12 : 0.08;
    if (e.hitF !== tick) { e.hitF = tick; e.hitSum = 0; }
    e.hitSum += dmg;
    if (d.boss) { if (!(e.hitT > 0)) { e.hitK = info.head ? -0.9 : -0.5; e.hitT = e.hitT0 = 0.2; } return 0; }
    if (!d.chill && ((e.hitSum >= 40 && e.hitSum >= e.maxHp * 0.45) || (info.boom && dmg >= e.maxHp * 0.15))) {
      e.hitT0 = e.hitK < -2 && e.hitT > 0 ? 2 : 1;   // already down: it stays down
      e.hitK = -3.2; e.hitT = 1;
      return 2;
    }
    if (e.hitK < -2 && e.hitT > 0) return 0;
    const leg = !info.head && !info.boom && !d.crawl && info.y !== undefined && info.y - e.pos.y < d.h * 0.32;
    e.hitK = leg ? 1.8 : info.head ? -2.6 : -1.2; e.hitT = e.hitT0 = leg ? 0.32 : info.head ? 0.3 : 0.25;
    return leg ? 1 : 0;
  }

  // A body starts to fall: away from the hit (on its face when the hit came from behind), sliding the way it was
  // going. hop: how high a thrown one leaves the ground, in metres. ft: how long the fall takes.
  function drop(e, info, hop, ft) {
    const dx = info.dx || 0, dz = info.dz || 0, v = Math.hypot(e.vx, e.vz), k = v > 9 ? 9 / v : 1;
    const fwd = !e.d.crawl && !e.d.dog && Math.sin(e.yaw) * dx + Math.cos(e.yaw) * dz > 0.3 * Math.hypot(dx, dz);
    E.dying.push({ e, t: 0, dir: fwd ? 1 : -1, vx: e.vx * k, vz: e.vz * k, hop, ft: ft * rand(0.85, 1.2) });
    if (E.dying.length > 160) E.dying.shift();
  }

  function hurtZombie(e, dmg, info) {
    if (e.d.helm) info.head = false;   // plate over the skull
    if (e.shield) dmg *= 0.3;   // the Shepherd is hard to hurt while its flock stands close
    e.hp -= dmg;
    const how = react(e, dmg, info), boss = e.d.boss, l = Math.hypot(info.dx || 0, info.dz || 0);
    if (l > 0 && !e.free) {   // the push: the more of its health a hit takes, the further it goes
      const k = (info.boom ? 4 : 1.2) / (e.d.r * 4) * (boss ? 1 : clamp(0.6 + 2 * dmg / e.maxHp, 0.6, 3));
      e.vx += info.dx / l * k; e.vz += info.dz / l * k;
      const v = Math.hypot(e.vx, e.vz);
      if (v > 10) { e.vx *= 10 / v; e.vz *= 10 / v; }
    }
    if (info.x !== undefined) fx.burst(info.x, info.y, info.z, { n: info.head ? 10 : 4, color: 0x6a0a0a, speed: 3.6, life: 0.5, size: 0.1 });
    audio.flesh(e.pos);
    if (e.hp > 0) {
      if (how === 1) { e.stag = Math.max(e.stag, 0.3); e.limp = 2.5; }   // a leg: it stumbles, then limps
      else if (how === 2) e.stag = Math.max(e.stag, 0.9);                 // floored
      else if (info.head && !boss) e.stag = Math.max(e.stag, 0.15);       // the head snaps back
      return false;
    }
    e.dead = true; e.pos.y = 0;
    const sk = e.d.skin, over = e.hitSum / e.maxHp;   // this step's damage against its whole health
    if (info.boom && !boss && over >= 1.2) {   // in the middle of a blast: pieces instead of a body
      fx.burst(e.pos.x, e.d.h * 0.5, e.pos.z, { n: 7, color: sk, speed: 7, life: 1.4, size: 0.24 * e.s, up: 3 });
      fx.burst(e.pos.x, e.d.h * 0.5, e.pos.z, { n: 8, color: 0x6a0c0c, speed: 6, life: 0.9, size: 0.14 });
    } else {
      // Thrown off its feet: by the edge of a blast, or by a hit far heavier than it took to kill it.
      const thrown = !boss && (info.boom || (e.hitSum >= 60 && over >= 1.5));
      if (info.head && !boss) {   // the head comes off
        e.noHead = true;
        fx.burst(e.pos.x, e.d.headY, e.pos.z, { n: 1, color: sk, speed: 4, life: 1.6, size: 0.3 * e.s, up: 4 });
        fx.burst(e.pos.x, e.d.headY, e.pos.z, { n: 6, color: 0x7a0c0c, speed: 3.5, life: 0.7, size: 0.1, up: 3 });
      } else if (!e.noArm && Math.random() < 0.3) {   // or an arm
        e.noArm = 1 + (Math.random() * 2 | 0);
        fx.burst(e.pos.x, e.d.h * 0.75, e.pos.z, { n: 1, color: sk, speed: 4, life: 1.4, size: 0.22 * e.s, up: 2 });
      }
      drop(e, info, thrown ? (info.boom ? 1 : 0.5) : 0, info.boom ? 0.45 : thrown ? 0.3 : info.head ? 0.24 : 0.35);
      fx.burst(e.pos.x, e.d.h * 0.55, e.pos.z, { n: boss ? 60 : thrown ? 10 : 5, color: 0x6a0c0c, speed: boss ? 9 : thrown ? 6 : 4, life: 0.7, size: boss ? 0.3 : 0.11 });
    }
    fx.blood(e.pos.x + rand(-0.3, 0.3), e.pos.z + rand(-0.3, 0.3), e.d.r * rand(2.5, 4.5));
    if (e.frozen > 0 && abilities.shatter && !boss) E.booms.push({ x: e.pos.x, z: e.pos.z, t: 0.06, ice: true });   // Flash Freeze level 3: the frozen burst
    // Bloaters burst a moment later: chain reactions. The Rotbloom takes longer, and the ground shows how far it will reach.
    if (e.d.boom) E.booms.push({ x: e.pos.x, z: e.pos.z, t: e.d.fuse || 0.12, big: e.d.boom > 1 ? e.d.boom : 0 });
    if (e.d.fuse) warn(e.pos.x, e.pos.z, e.d.boom, e.d.fuse, 2);
    if (e.d.leak || e.d.burn) pool(e.pos.x, e.pos.z, !!e.d.burn);
    if (e.d.boss) audio.death(e.pos, true);
    G.onKill(e, !!info.head);
    return true;
  }

  // Writes one box instance: position (x,y,z), yaw (c,s), pivot p, tilt about the pivot (ca,sa), offset l, size.
  function box(a, k, x, y, z, c, s, px, py, pz, ca, sa, lx, ly, lz, sx, sy, sz) {
    const o = k * 16;
    a[o] = c * sx; a[o + 1] = 0; a[o + 2] = -s * sx; a[o + 3] = 0;
    a[o + 4] = s * sa * sy; a[o + 5] = ca * sy; a[o + 6] = c * sa * sy; a[o + 7] = 0;
    a[o + 8] = s * ca * sz; a[o + 9] = -sa * sz; a[o + 10] = c * ca * sz; a[o + 11] = 0;
    a[o + 12] = x + c * px + s * pz + c * lx + s * sa * ly + s * ca * lz;
    a[o + 13] = y + py + ca * ly - sa * lz;
    a[o + 14] = z - s * px + c * pz - s * lx + c * sa * ly + c * ca * lz;
    a[o + 15] = 1;
  }

  function drawZombie(e, tilt, sink) {
    if (looks) return drawBaked(e, tilt, sink);
    const M = zSets[0], k = zN[0];
    if (k >= ZMAX) return;
    zN[0]++;
    const hw = 0.28, hh = 0.3, hy = 1.72, lw = 0.17, ld = 0.19;   // head and leg sizes
    const s = e.s, w = e.d.wide, c = Math.cos(e.yaw), sn = Math.sin(e.yaw), x = e.pos.x, y = e.pos.y - sink, z = e.pos.z;
    const f = e.flash > 0 ? 2.2 : 1, sk = e.d.skin, cl = e.cloth, ice = e.frozen > 0 ? 0.45 : 0;
    const sr = (sk >> 16 & 255) / 255 * f, sg = (sk >> 8 & 255) / 255 * f + ice * 0.5, sb = (sk & 255) / 255 * f + ice;
    const hs = e.noHead ? 0 : 1, a1 = e.noArm === 1 ? 0 : 1, a2 = e.noArm === 2 ? 0 : 1;   // a missing part is drawn with no size
    if (e.d.crawl) tilt = 1.38;                 // draggers lie forward on the floor, alive or dead, with no legs
    if (tilt) {   // one rigid tilt about the feet: backward for a falling body, forward for a dragger
      const ca = Math.cos(tilt), sa = Math.sin(tilt);
      const yy = y, pz0 = e.d.crawl ? -s : 0, lg = e.d.crawl ? 0 : 1, reach = e.d.crawl ? Math.sin(e.walk) * 0.25 : 0;
      box(M[0].instanceMatrix.array, k, x, yy, z, c, sn, 0, 0, pz0, ca, sa, 0, 1.2 * s, 0, 0.5 * s * w, 0.7 * s, 0.28 * s * w);
      box(M[1].instanceMatrix.array, k, x, yy, z, c, sn, 0, 0, pz0, ca, sa, 0, hy * s, 0, hw * s * hs, hh * s * hs, hw * s * hs);
      for (let i = 0; i < 2; i++) {
        const sd = i ? -1 : 1, on = i ? a2 : a1;
        box(M[2 + i].instanceMatrix.array, k, x, yy, z, c, sn, 0, 0, pz0, ca, sa, sd * 0.31 * s * w, (1.3 + reach * sd) * s, 0.2 * s, 0.12 * s * on, 0.12 * s * on, 0.6 * s * on);
        box(M[4 + i].instanceMatrix.array, k, x, yy, z, c, sn, 0, 0, pz0, ca, sa, sd * 0.13 * s, 0.42 * s, 0, lw * s * lg, 0.85 * s * lg, ld * s * lg);
      }
    } else {
      const bend = e.hunch + (e.hitT > 0 ? lean(e) * 1.3 : 0), sw = Math.sin(e.walk) * 0.5, reach = e.cool > 0.8 ? -1.75 : -1.35 + Math.sin(e.walk * 0.5) * 0.12;
      box(M[0].instanceMatrix.array, k, x, y, z, c, sn, 0, 1.2 * s, 0, Math.cos(bend), Math.sin(bend), 0, 0, 0, 0.5 * s * w, 0.7 * s, 0.28 * s * w);
      box(M[1].instanceMatrix.array, k, x, y, z, c, sn, 0, hy * s, (0.02 + bend * 0.5) * s, Math.cos(bend * 1.5), Math.sin(bend * 1.5), 0, 0, 0, hw * s * hs, hh * s * hs, hw * s * hs);
      for (let i = 0; i < 2; i++) {
        const sd = i ? -1 : 1, la = sw * sd, on = i ? a2 : a1;
        box(M[2 + i].instanceMatrix.array, k, x, y, z, c, sn, sd * 0.31 * s * w, 1.45 * s, bend * 0.3 * s, Math.cos(reach), Math.sin(reach), 0, -0.31 * s, 0, 0.12 * s * on, 0.62 * s * on, 0.12 * s * on);
        box(M[4 + i].instanceMatrix.array, k, x, y, z, c, sn, sd * 0.13 * s, 0.85 * s, 0, Math.cos(la), Math.sin(la), 0, -0.425 * s, 0, lw * s, 0.85 * s, ld * s);
      }
    }
    const o = k * 3;
    let a = M[0].instanceColor.array; a[o] = cl[0] * f; a[o + 1] = cl[1] * f; a[o + 2] = cl[2] * f;
    for (let i = 1; i < 4; i++) { a = M[i].instanceColor.array; a[o] = sr; a[o + 1] = sg; a[o + 2] = sb; }
    const hc = e.d.headCol;   // helmets and the like
    if (hc) { a = M[1].instanceColor.array; a[o] = (hc >> 16 & 255) / 255 * f; a[o + 1] = (hc >> 8 & 255) / 255 * f; a[o + 2] = (hc & 255) / 255 * f; }
    for (let i = 4; i < 6; i++) { a = M[i].instanceColor.array; a[o] = 0.09 * f; a[o + 1] = 0.09 * f; a[o + 2] = 0.11 * f; }
  }

  function updateHorde(dt) {
    const p = player, W = level.W, bl = level.blocked, list = E.list;
    // Drop the dead (kills only mark them, so loops elsewhere never see the list change under them).
    let n = 0;
    for (let i = 0; i < list.length; i++) if (!list[i].dead) list[n++] = list[i]; else byId.delete(list[i].id);
    list.length = n;

    zHead.fill(-1);
    for (let i = 0; i < n; i++) {
      const e = list[i], c = (e.pos.z / CELL | 0) * W + (e.pos.x / CELL | 0);
      e.cell = c; zNext[i] = zHead[c]; zHead[c] = i;
    }

    // Agent abilities that bend the horde: a decoy to walk to, a player it cannot see, a point that drags it in.
    const lure = abilities.lure, hid = abilities.hidden > 0, pull = abilities.pull;
    const bars = level.barricades.size > 0, wallZ = level.wallZ * CELL;
    const tgs = net.host ? net.targets() : null;   // co-op: every living player; each zombie goes for the nearest
    let grab = 0;   // how many of the dead hang on to this PC's player (see drag)
    for (let i = 0; i < n; i++) {
      const e = list[i], r = e.d.r;
      let t = p;   // whom this one is after
      if (tgs) {
        let bd = 1e18;
        for (const q of tgs) { const d2 = (q.pos.x - e.pos.x) ** 2 + (q.pos.z - e.pos.z) ** 2; if (d2 < bd) { bd = d2; t = q; } }
      }
      const me = t === p, hidT = hid && me, px = t.pos.x, pz = t.pos.z, reachY = t.pos.y < 1.6, gx = lure ? lure.x : px, gz = lure ? lure.z : pz;
      let dx = px - e.pos.x, dz = pz - e.pos.z;
      const dist = Math.hypot(dx, dz) || 0.01;
      dx /= dist; dz /= dist;
      e.dist = me ? dist : Math.hypot(p.pos.x - e.pos.x, p.pos.z - e.pos.z);   // e.dist is always the distance to this PC's player
      e.dx = dx; e.dz = dz;
      e.cool -= dt; e.flash -= dt; e.hitT -= dt; e.frozen -= dt; e.rise = Math.max(0, e.rise - dt * 1.5);

      // Steering: toward the next cell of the flow field, or straight at the player when close.
      let wx = 0, wz = 0;
      if (e.d.mut) {   // what the mutations do while alive
        if (e.d.regen && e.hp < e.maxHp) e.hp = Math.min(e.maxHp, e.hp + e.maxHp * e.d.regen * dt);
        if (e.d.chill) e.stag = Math.min(e.stag, 0.1);
        if (e.d.rage && e.hp < e.maxHp * 0.5 && !e.raged) { e.raged = true; e.speed *= 1.6; }
      }
      if (e.stag > 0) e.stag -= dt;
      else if (e.atk) wx = 0;   // a boss in the middle of its attack moves itself (see mawAct, bloomAct)
      else if (hidT && !lure) {   // lost the scent: shuffle about
        wx = Math.sin(e.walk * 0.3 + e.ox * 9) * 0.4; wz = Math.cos(e.walk * 0.3 + e.oz * 9) * 0.4;
      } else if (!t.dead) {
        const gen = e.alt && E.goalB;                       // part of the horde goes for the generator
        const tgx = gen ? E.goalB.x : gx, tgz = gen ? E.goalB.z : gz;
        let nc = e.alt && nextB[e.cell] >= 0 ? nextB[e.cell] : nextCell[e.cell];
        const hx = tgx - e.pos.x, hz = tgz - e.pos.z, hd = Math.hypot(hx, hz) || 0.01;
        if (gen && hd < E.goalB.r + r + 0.6) { E.goalB.hit((e.d.dmg * (e.pow || 1)) * 0.5 * dt); e.cool = 0.9; }   // clawing at the generator
        else if (nc < 0 && wallZ && e.pos.z < wallZ) { wx = e.sideT > 0 ? e.side : e.ox * 0.12; wz = e.sideT > 0 ? 0.3 : 1; }   // no way through yet: straight at the wall (sidestepping a rock or tree in the way)
        else if (hd < 3 || nc < 0 || nc === e.cell) { wx = hx / hd; wz = hz / hd; }
        else if (!gen && !lure && hd < 15 && e.slow <= 0) {
          // Close in like a pack: head for where the player is going, each from its own side, so the ring closes.
          const lead = Math.min(1.2, hd / 5), ring = Math.min(5, hd * 0.4);
          const ax = px + t.vel.x * lead + Math.cos(e.ang) * ring - e.pos.x, az = pz + t.vel.z * lead + Math.sin(e.ang) * ring - e.pos.z, l = Math.hypot(ax, az) || 1;
          wx = ax / l; wz = az / l;
        } else {
          const tx = (nc % W + 0.5) * CELL + e.ox - e.pos.x, tz = ((nc / W | 0) + 0.5) * CELL + e.oz - e.pos.z, l = Math.hypot(tx, tz) || 1;
          wx = tx / l; wz = tz / l;
        }
        // A stray with no way to the player, or left far behind on a huge map, sinks and rises again nearer.
        e.lost = (nc < 0 && !wallZ) || (level.big && dist > 95) || e.jam > 8 ? e.lost + dt : 0;
        if (e.lost > 5 && !gen) { const at = level.big ? ringSpot() : pick(level.spawns); e.pos.x = at.x; e.pos.z = at.z; e.vx = e.vz = 0; e.rise = 1; e.lost = 0; }
        // A lunge when the prey is nearly in reach: a short burst, then a long recovery. Still slow overall.
        e.lungeT -= dt;
        if (e.lungeT < -(e.d.lunge ? 5 : 4) && dist < (e.d.lunge ? 9 : 3.2) && !hidT) e.lungeT = e.d.lunge ? 1.2 : 0.6;
      }
      e.rage -= dt; e.slow -= dt; e.limp -= dt;
      const sp = e.speed * G.wx.speed * (e.lungeT > 0 ? (e.d.lunge || 2.3) : 1) * (e.rage > 0 ? 1.3 : 1) * (e.limp > 0 ? 0.5 : 1), a = e.free ? 0 : Math.min(1, 6 * dt);
      e.vx += (wx * sp - e.vx) * a; e.vz += (wz * sp - e.vz) * a;
      if (pull) {
        const qx = pull.x - e.pos.x, qz = pull.z - e.pos.z, qd = Math.hypot(qx, qz);
        if (qd < pull.r && qd > 0.6 && !e.d.boss) { e.vx += qx / qd * 34 * dt; e.vz += qz / qd * 34 * dt; }
      }
      const bx = e.pos.x, bz = e.pos.z;
      e.pos.x += e.vx * dt; e.pos.z += e.vz * dt;

      // Keep apart from neighbours (each pair once: only against higher indexes).
      const cx = e.cell % W, cz = e.cell / W | 0;
      for (let zz = cz - 1; zz <= cz + 1; zz++) for (let xx = cx - 1; xx <= cx + 1; xx++) {
        for (let j = zHead[zz * W + xx]; j >= 0; j = zNext[j]) {
          if (j <= i) continue;
          const b = list[j], ex = b.pos.x - e.pos.x, ez = b.pos.z - e.pos.z, d2 = ex * ex + ez * ez, min = r + b.d.r;
          if (d2 >= min * min || d2 < 1e-6) continue;
          const d = Math.sqrt(d2), k = (min - d) / d * 0.5;
          e.pos.x -= ex * k; e.pos.z -= ez * k; b.pos.x += ex * k; b.pos.z += ez * k;
        }
      }

      // Walls and props: every blocked tile is a solid 2 m square.
      // The giants are treated as 0.9 m wide here, or they could not pass a gap one tile wide (between two trees, say).
      const rc = r > 0.9 ? 0.9 : r;
      let tearing = false;
      const x0 = (e.pos.x - rc) / CELL | 0, x1 = (e.pos.x + rc) / CELL | 0, z0 = (e.pos.z - rc) / CELL | 0, z1 = (e.pos.z + rc) / CELL | 0;
      for (let tz = z0; tz <= z1; tz++) for (let tx = x0; tx <= x1; tx++) {
        if (!bl[tz * W + tx]) continue;
        const lx = tx * CELL, lz = tz * CELL, qx = clamp(e.pos.x, lx, lx + CELL), qz = clamp(e.pos.z, lz, lz + CELL);
        const ex = e.pos.x - qx, ez = e.pos.z - qz, d2 = ex * ex + ez * ez;
        if (d2 >= rc * rc) continue;
        if (bars && level.barricades.has(tz * W + tx)) { level.hitBarricade(tz * W + tx, (e.d.dmg * (e.pow || 1)) * 0.6 * dt); tearing = true; }   // at a barricade or the wall
        if (d2 > 1e-8) { const d = Math.sqrt(d2), k = (rc - d) / d; e.pos.x += ex * k; e.pos.z += ez * k; }
        else {
          const m1 = e.pos.x - lx, m2 = lx + CELL - e.pos.x, m3 = e.pos.z - lz, m4 = lz + CELL - e.pos.z, m = Math.min(m1, m2, m3, m4);
          if (m === m1) e.pos.x = lx - rc; else if (m === m2) e.pos.x = lx + CELL + rc; else if (m === m3) e.pos.z = lz - rc; else e.pos.z = lz + CELL + rc;
        }
      }

      // The player: bodies block each other (the crowd shoves you a little), and a zombie in reach claws.
      if (reachY && dist < r + 0.45 && !e.free) {
        const k = r + 0.45 - dist;
        e.pos.x -= dx * k * 0.7; e.pos.z -= dz * k * 0.7;
        if (me) { p.pos.x += dx * k * 0.3; p.pos.z += dz * k * 0.3; }
      }
      if (me && reachY && dist < r + GRAB && e.stag <= 0 && !hidT && !e.d.boss) grab++;
      if (!hidT && reachY && dist < r + REACH + (e.d.reach || 0) && e.cool <= 0 && e.stag <= 0 && !t.dead) {
        if (e.d.drain) e.hp = Math.min(e.maxHp, e.hp + e.maxHp * 0.25);
        if (me) p.damage((e.d.dmg * (e.pow || 1)), e.pos); else net.hurt(t, (e.d.dmg * (e.pow || 1)), e.pos);   // a guest takes its own damage on its own PC
        e.cool = 1.05;
      }
      // Pack steering walks straight at the player; if a wall stops it for a moment, go back to the path.
      const still = Math.hypot(e.pos.x - bx, e.pos.z - bz) < sp * dt * 0.25 && (wx || wz) && dist > 4 && !tearing;
      // On the wall field a zombie stopped by a rock or tree steps to one side for a moment, then walks on.
      e.sideT = (e.sideT || 0) - dt;
      if (wallZ && still) { if ((e.stopT = (e.stopT || 0) + dt) > 0.4) { e.sideT = 1.4; e.side = Math.random() < 0.5 ? -1 : 1; e.stopT = 0; } } else e.stopT = 0;
      const jammed = still && !wallZ;
      if (jammed) { if ((e.stuckT = (e.stuckT || 0) + dt) > 0.6) { e.slow = 2.5; e.stuckT = 0; } } else e.stuckT = 0;
      e.jam = jammed ? (e.jam || 0) + dt : Math.max(0, (e.jam || 0) - dt * 2);   // jammed for many seconds: it will be moved (see e.lost)

      // What the special kinds do.
      const d = e.d;
      if (d.act) acts.push(e);   // the Gravemaw and the Rotbloom: after this loop, where a kill cannot upset it
      if (d.leak || d.scream || d.brood || d.aura || d.stomp || d.burn) {
        e.timer -= dt;
        if (d.burn && Math.random() < 0.12) fx.burst(e.pos.x, d.h * 0.7, e.pos.z, { n: 1, color: 0xff7a1a, speed: 0.8, life: 0.4, size: 0.16, grav: -3 });
        if (e.timer <= 0) {
          if (d.leak) { e.timer = 2.5; pool(e.pos.x, e.pos.z, false); }
          else if (d.scream) {
            e.timer = 9;
            if (dist < 45) {
              audio.stalker(e.pos);
              fx.burst(e.pos.x, d.headY, e.pos.z, { n: 10, color: 0xffffff, speed: 6, life: 0.4, size: 0.1, grav: 0 });
              for (let q = 0; q < 6 && list.length < 1300; q++) E.spawn('zombie', { x: e.pos.x + rand(-4, 4), z: e.pos.z + rand(-4, 4) }).rise = 1;
              for (let q = 0; q < n; q++) { const o = list[q]; if (Math.hypot(o.pos.x - e.pos.x, o.pos.z - e.pos.z) < 20) o.rage = 6; }
            }
          } else if (d.brood) { e.timer = 5; for (let q = 0; q < 3 && list.length < 1300; q++) E.spawn('dragger', { x: e.pos.x + rand(-2, 2), z: e.pos.z + rand(-2, 2) }).rise = 0.5; }
          else if (d.aura) {
            // The Shepherd drives its flock on, and the flock shields it.
            e.timer = 1;
            let close = 0;
            for (let q = 0; q < n; q++) { const o = list[q], od = Math.hypot(o.pos.x - e.pos.x, o.pos.z - e.pos.z); if (od < 25) o.rage = 1.5; if (od < 12) close++; }
            e.shield = close > 20;
          } else if (d.stomp) {
            // The Titan raises a foot (the red ring warns), then the ground jumps: be in the air when it lands.
            if (e.stompT > 0) {
              e.stompT = 0; e.timer = 6;
              ring.visible = false;
              audio.thud(e.pos); G.shake = Math.max(G.shake, clamp(1.3 - e.dist / 16, 0.2, 1));
              for (const q of tgs && tgs.length ? tgs : [p]) {   // everyone standing near the foot
                if (q.dead || Math.hypot(q.pos.x - e.pos.x, q.pos.z - e.pos.z) >= 9) continue;
                if (q !== p) net.hurt(q, 30, e.pos, true);
                else if (p.onGround) { p.damage(30, e.pos); p.vel.y = 6; }
              }
            } else if (dist < 10) { e.stompT = 1; e.timer = 1; ring.visible = true; ring.position.set(e.pos.x, 0.06, e.pos.z); ring.scale.setScalar(9); }
            else e.timer = 0.5;
          } else e.timer = 1;
        }
      }

      let da = Math.atan2(wx || dx, wz || dz) - e.yaw;
      da = Math.atan2(Math.sin(da), Math.cos(da));
      e.yaw += da * Math.min(1, dt * 6);
      e.walk += Math.hypot(e.vx, e.vz) * dt * 2.4;
    }

    for (let i = 0; i < acts.length; i++) if (!acts[i].dead) acts[i].d.act(acts[i], dt, tgs);
    acts.length = 0;
    runWarns(dt);
    burnPools(dt);
    drag(grab, dt);
    net.env = true;   // these blasts are the horde's own: in co-op they hurt every player
    for (let i = E.booms.length - 1; i >= 0; i--) {
      const b = E.booms[i];
      b.t -= dt;
      if (b.t > 0) continue;
      E.booms.splice(i, 1);
      fx.burst(b.x, 1, b.z, { n: 14, color: 0x8fb04a, speed: 6, life: 0.6, size: 0.16 });
      if (b.ice) { fx.burst(b.x, 1, b.z, { n: 10, color: 0xeaf6ff, speed: 7, life: 0.5, size: 0.12 }); G.explode(b.x, 0.8, b.z, 3.6, 80, true); continue; }
      if (b.big) G.explode(b.x, 1, b.z, b.big, 320, 0.35);   // a boss going up
      else G.explode(b.x, 0.8, b.z, 4.6, 140, 0.35);         // strong enough to set off the next bloater; mild on the player
    }
    net.env = false;
    drawHorde(dt);
    endMarks();
  }

  // Acid and fire left on the ground burn the player who stands in them. Spores (the Rotbloom's) cover more
  // ground, hurt more and slow whoever stands in them; the disc on the ground shows how far they reach.
  function burnPools(dt) {
    const p = player;
    for (let i = E.pools.length - 1; i >= 0; i--) {
      const q = E.pools[i], R = q.spore ? SPORE : 1.5;
      q.t -= dt; q.tick -= dt;
      if (q.t <= 0) { E.pools.splice(i, 1); continue; }
      if (q.spore) mark(DISC, q.x, q.z, R, R, 0, 0x8a2aa8, Math.min(0.32, q.t * 0.32));
      if (Math.random() < (q.spore ? 0.5 : 0.3)) fx.burst(q.x + rand(-R, R) * 0.67, 0.05, q.z + rand(-R, R) * 0.67, { n: 1, color: q.spore ? 0xc86adf : q.fire ? 0xff7a1a : 0x9dff4a, speed: 0.6, life: q.spore ? 0.9 : 0.5, size: q.fire ? 0.16 : q.spore ? 0.13 : 0.08, grav: -2.5 });
      if (p.pos.y >= 0.5 || Math.hypot(p.pos.x - q.x, p.pos.z - q.z) >= R) continue;
      if (q.spore) mire = 0.4;
      if (q.tick <= 0) { p.damage(q.spore ? 8 : 5, q); q.tick = 0.5; }
    }
  }

  // The crowd drags at you: three or more of the dead within arm's reach slow you down, 5% each (15% for three,
  // 35% at most); standing in spores slows by 40%. Off the ground, or in a slide, you tear free.
  // shortcut: it bleeds the player's speed from here, so that player.js need not know; 11 is that file's ground
  // acceleration, and k undoes just enough of it each step to hold the speed at 1 - s. Move it there if that changes.
  function drag(n, dt) {
    const p = player, a = Math.min(1, 11 * dt);
    const s = p.dead || !p.onGround || p.slideT > 0 || vehicle.driving || vehicle.mount ? 0 : Math.max(mire, n >= 3 ? Math.min(0.35, 0.05 * n) : 0);
    mire = 0; E.drag = s;
    if (s <= 0 || a >= 0.6) return;
    const k = (1 - a / (1 - s)) / (1 - a);
    p.vel.x *= k; p.vel.z *= k;
  }

  // ---- ground warnings ------------------------------------------------------------------------

  function mark(geo, x, z, sx, sy, yaw, color, op) {
    if (markN >= marks.length) return;
    const m = marks[markN++];
    m.geometry = geo; m.position.set(x, 0.07, z); m.rotation.y = yaw; m.scale.set(sx, sy, 1);
    m.material.color.setHex(color); m.material.opacity = op; m.visible = true;
  }
  // The frame's marks are out: hide the ones left over from the frame before.
  function endMarks() {
    for (let i = markN; i < markUp; i++) marks[i].visible = false;
    markUp = markN; markN = 0;
  }
  // The strip a charge will run: from the boss, len metres along (cx, cz).
  const laneMark = (e, cx, cz, len, color, op) => mark(LANE, e.pos.x + cx * len / 2, e.pos.z + cz * len / 2, 2 * (e.d.r + 0.8), len, Math.atan2(cx, cz), color, op);

  // A warning with a clock: a ring as wide as what is coming, and a disc that fills it as the moment nears.
  // kind 0: the Gravemaw lands here (red); 1: spores swell here and stay as a pool (violet); 2: the Rotbloom's
  // body bursts (amber). The damage itself is dealt by whoever raised the warning, except the pool of kind 1.
  const WARN = [0xff3030, 0xb04ad0, 0xffa020];
  function warn(x, z, r, t, kind) { E.warn(x, z, r, t, kind); if (net.mark) net.mark(x, z, r, t, kind); }   // net.mark: not in net.js yet; with it the guests see them too
  E.warn = (x, z, r, t, kind) => { if (E.warns.length < 24 && t > 0) E.warns.push({ x, z, r, t, max: t, kind }); };
  function runWarns(dt) {
    for (let i = E.warns.length - 1; i >= 0; i--) {
      const w = E.warns[i], c = WARN[w.kind] || WARN[0];
      w.t -= dt;
      const k = clamp(1 - w.t / w.max, 0, 1);
      mark(RING, w.x, w.z, w.r, w.r, 0, c, 0.9);
      mark(DISC, w.x, w.z, w.r * k, w.r * k, 0, c, 0.15 + 0.25 * k);
      if (w.t > 0) continue;
      E.warns.splice(i, 1);
      if (w.kind !== 1 || E.pools.length >= 70) continue;
      const q = { x: w.x, z: w.z, t: 7, tick: 0, fire: false, spore: true };
      E.pools.push(q);
      if (!net.mark) net.pool(q);   // until guests are told of warnings, they get it as plain acid
      fx.burst(w.x, 0.3, w.z, { n: 14, color: 0xc86adf, speed: 3, life: 0.8, size: 0.16, grav: -1, up: 1.5 });
    }
  }

  // ---- the two bosses with attack patterns -----------------------------------------------------

  // Out of bounds, a wall, a prop or a barricade.
  const solid = (x, z) => x < 2 || z < 2 || x > level.W * CELL - 2 || z > level.H * CELL - 2 || !!level.blocked[level.cell(x, z)];
  // How far a straight run from (x, z) gets before something solid, up to max metres.
  function lane(x, z, dx, dz, max) {
    let d = 1;
    while (d < max && !solid(x + dx * d, z + dz * d)) d++;
    return d;
  }
  // Whom a boss goes for: the nearest living player; nobody while a decoy holds it or the player is hidden.
  function prey(e, tgs) {
    if (abilities.lure) return null;
    if (!tgs) return player.dead || abilities.hidden > 0 ? null : player;
    let t = null, bd = 1e18;
    for (const q of tgs) { const d2 = (q.pos.x - e.pos.x) ** 2 + (q.pos.z - e.pos.z) ** 2; if (d2 < bd) { bd = d2; t = q; } }
    return t;
  }
  // Everyone an area attack may catch (the dead among them are skipped by the caller).
  const everyone = tgs => (tgs && tgs.length ? tgs : solo || (solo = [player]));
  // A boss ploughs through the horde: the dead within R of it are hurt and thrown clear, once per pass.
  // Kills count for the player, who lured it there. Uses this step's spatial hash (zHead, zNext).
  function trample(e, R, dmg) {
    const W = level.W, cx = e.pos.x / CELL | 0, cz = e.pos.z / CELL | 0, list = E.list;
    for (let zz = cz - 1; zz <= cz + 1; zz++) for (let xx = cx - 1; xx <= cx + 1; xx++) {
      for (let j = zHead[zz * W + xx]; j >= 0; j = zNext[j]) {
        const b = list[j], dx = b.pos.x - e.pos.x, dz = b.pos.z - e.pos.z;
        if (b === e || b.dead || b.d.boss || b.trod > tick || dx * dx + dz * dz > (R + b.d.r) ** 2) continue;
        b.trod = tick + 45; SHOVE.dx = dx; SHOVE.dz = dz;
        hurtZombie(b, dmg, SHOVE);
      }
    }
  }

  // The Gravemaw. It stalks like the rest of the dead. Then it stops and lowers its head, and a lane on the ground
  // shows where it will run: amber while it still turns with its prey (0.6 s), red once the lane is fixed (0.5 s).
  // It runs the lane at 15 m/s; whoever is in it is hit once and thrown aside, the dead are trampled, and a wall
  // at the end leaves it dazed and hurt. Under 40% health it also leaps at where its prey stands: the red ring
  // is where it comes down 1.65 s later. Stages (e.atk): 1 wind-up, 2 charge, 3 gathering for the leap, 4 in the air.
  function mawAct(e, dt, tgs) {
    const p = player, d = e.d, t = prey(e, tgs);
    e.atkT -= dt; e.leapT -= dt;
    if (!e.atk) {
      e.pose = e.stag > 0 ? 0.4 : 0;   // dazed: slumped forward
      e.timer -= dt;
      if (e.timer > 0 || e.stag > 0 || e.rise > 0 || !t) return;
      e.timer = 0.4;   // nothing to do yet: look again in a moment
      const dx = t.pos.x - e.pos.x, dz = t.pos.z - e.pos.z, dist = Math.hypot(dx, dz) || 1;
      if (dist < 6 || dist > 28) return;
      // Something solid between them: it waits, unless that is a barricade or the fence, which it runs at.
      const far = lane(e.pos.x, e.pos.z, dx / dist, dz / dist, 28), open = far >= dist - 1.5;
      if (!open && !level.barricades.has(level.cell(e.pos.x + dx / dist * far, e.pos.z + dz / dist * far))) return;
      if (open && e.hp < e.maxHp * 0.4 && e.leapT <= 0) {
        e.atk = 3; e.atkT = 0.55; e.cx = t.pos.x; e.cz = t.pos.z;
        warn(e.cx, e.cz, LAND, 0.55 + FLY, 0);
        audio.matron(e.pos);
      } else { e.atk = 1; e.atkT = 1.1; e.cx = dx / dist; e.cz = dz / dist; e.stompT = 1; audio.brute(e.pos); }   // stompT: the one flag co-op guests are sent (see guestHorde)
      return;
    }
    e.cool = Math.max(e.cool, 0.5);   // no clawing in the middle of this
    if (e.atk === 1) {
      if (e.atkT > 0.5 && t) { const dx = t.pos.x - e.pos.x, dz = t.pos.z - e.pos.z, l = Math.hypot(dx, dz) || 1; e.cx = dx / l; e.cz = dz / l; }
      e.run = lane(e.pos.x, e.pos.z, e.cx, e.cz, 26);
      e.yaw = Math.atan2(e.cx, e.cz); e.pose = e.atkT > 0.5 ? -0.25 : 0.3;
      laneMark(e, e.cx, e.cz, e.run, e.atkT > 0.5 ? 0xffa020 : 0xff3030, 0.25 + 0.25 * Math.abs(Math.sin(e.atkT * 12)));
      if (e.atkT <= 0) { e.atk = 2; e.free = true; e.bit = 0; }
      return;
    }
    if (e.atk === 2) {
      e.vx = e.cx * CHARGE; e.vz = e.cz * CHARGE; e.run -= CHARGE * dt;
      e.yaw = Math.atan2(e.cx, e.cz); e.pose = 0.4;
      laneMark(e, e.cx, e.cz, Math.max(0.5, e.run), 0xff3030, 0.4);
      if (Math.random() < 0.6) fx.burst(e.pos.x, 0.2, e.pos.z, { n: 2, color: 0x6a5a4a, speed: 3, life: 0.5, size: 0.25, grav: 2, up: 1.5 });
      for (const q of everyone(tgs)) {
        const bit = q === p ? 1 : 2 << q.seat, qx = q.pos.x - e.pos.x, qz = q.pos.z - e.pos.z;
        if (q.dead || e.bit & bit || q.pos.y > 2.5 || Math.hypot(qx, qz) > d.r + 0.8) continue;
        e.bit |= bit;
        if (q !== p) { net.hurt(q, 44 * e.pow, e.pos); continue; }
        p.damage(44 * e.pow, e.pos);
        if (p.dead || vehicle.driving) continue;
        const side = qz * e.cx - qx * e.cz < 0 ? -1 : 1;   // thrown out of the lane, to the side it was on
        p.vel.x += -e.cz * side * 10 + e.cx * 4; p.vel.z += e.cx * side * 10 + e.cz * 4; p.vel.y = 6.5;
      }
      trample(e, d.r + 0.5, 120);
      const ax = e.pos.x + e.cx * 1.4, az = e.pos.z + e.cz * 1.4, wall = solid(ax, az);
      if (!wall && e.run > 0) return;
      e.atk = 0; e.free = false; e.stompT = 0; e.vx = e.vz = 0; e.timer = rand(3, 4.5) * (e.hp < e.maxHp * 0.5 ? 0.7 : 1);
      if (!wall) { e.stag = 0.7; return; }   // the lane ran out: a moment to turn round
      // Head first into something solid: dazed, hurt, and wide open. A barricade in the way takes the blow.
      const c = level.cell(ax, az);
      if (level.barricades.has(c)) level.hitBarricade(c, 250);
      e.stag = 1.8;
      audio.thud(e.pos); G.shake = Math.max(G.shake, clamp(1.1 - e.dist / 14, 0, 0.7));
      fx.burst(ax, 1.4, az, { n: 16, color: 0x6a6a66, speed: 5, life: 0.7, size: 0.22, grav: 6 });
      hurtZombie(e, e.maxHp * 0.03, {});
      return;
    }
    if (e.atk === 3) {
      e.yaw = Math.atan2(e.cx - e.pos.x, e.cz - e.pos.z); e.pose = -0.3;
      if (e.atkT <= 0) { e.atk = 4; e.atkT = FLY; e.free = true; e.sx = e.pos.x; e.sz = e.pos.z; }
      return;
    }
    const u = clamp(1 - e.atkT / FLY, 0, 1);
    e.vx = e.vz = 0; e.pos.x = lerp(e.sx, e.cx, u); e.pos.z = lerp(e.sz, e.cz, u); e.pos.y = (level.open ? 20 : 6) * u * (1 - u); e.pose = 0.5 - u;   // 5 m up under the sky, 1.5 m under a roof
    if (e.atkT > 0) return;
    e.atk = 0; e.free = false; e.pos.y = 0; e.pose = 0; e.stag = 1.3; e.leapT = rand(7, 9); e.timer = rand(2.5, 3.5);
    audio.thud(e.pos); G.shake = Math.max(G.shake, clamp(1.4 - e.dist / 16, 0.2, 1));
    for (let a = 0; a < 6.28; a += 0.4) fx.burst(e.pos.x + Math.cos(a) * LAND * 0.7, 0.2, e.pos.z + Math.sin(a) * LAND * 0.7, { n: 3, color: 0x6a5a4a, speed: 3, life: 0.7, size: 0.3, grav: 2, up: 2 });
    for (const q of everyone(tgs)) {   // everyone still in the ring, and on the ground, is hit and thrown outward
      const qx = q.pos.x - e.pos.x, qz = q.pos.z - e.pos.z, l = Math.hypot(qx, qz) || 1;
      if (q.dead || l >= LAND) continue;
      if (q !== p) net.hurt(q, 40 * e.pow, e.pos, true);
      else if (p.onGround) { p.damage(40 * e.pow, e.pos); if (!p.dead && !vehicle.driving) { p.vel.x += qx / l * 7; p.vel.z += qz / l * 7; p.vel.y = 6.5; } }
    }
    for (let i = 0; i < E.list.length; i++) {
      const b = E.list[i], bx = b.pos.x - e.pos.x, bz = b.pos.z - e.pos.z;
      if (b === e || b.dead || b.d.boss || bx * bx + bz * bz > LAND * LAND) continue;
      SHOVE.dx = bx; SHOVE.dz = bz;
      hurtZombie(b, 90, SHOVE);
    }
  }

  // The Rotbloom. Slow and very hard to kill. Every 8 s (5 s under half health) it roots itself and seeds the
  // ground where its prey is heading, three times (five under half health), 0.9 s apart: a violet disc swells for
  // 1.2 s, then spores hang there for 7 s, hurting and slowing whoever stands in them (see burnPools). Each quarter
  // of its health it sheds eight of the plain dead, and its body bursts 1.8 s after it falls (boom and fuse in TYPES).
  function bloomAct(e, dt, tgs) {
    const d = e.d, low = e.hp < e.maxHp * 0.5;
    while (e.shed < 3 && e.hp < e.maxHp * (0.75 - 0.25 * e.shed)) {
      e.shed++;
      for (let q = 0; q < 8 && E.list.length < 1300; q++) spawnZombie(q < 6 ? 'zombie' : 'dragger', { x: e.pos.x + rand(-3.5, 3.5), z: e.pos.z + rand(-3.5, 3.5) }, null).rise = 1;
      audio.stalker(e.pos); hud.feed(d.name.toUpperCase() + ' SHEDS ITS DEAD', 'head');
      fx.burst(e.pos.x, d.h * 0.6, e.pos.z, { n: 30, color: 0xc86adf, speed: 7, life: 0.9, size: 0.2, up: 2 });
    }
    e.timer -= dt; e.atkT -= dt;
    if (!e.atk) {
      if (e.timer > 0 || e.rise > 0) return;
      const t = prey(e, tgs);
      if (!t || Math.hypot(t.pos.x - e.pos.x, t.pos.z - e.pos.z) > 20) { e.timer = 1; return; }
      e.atk = 1; e.atkT = 0.7; e.run = low ? 5 : 3;   // run: seeds left
      audio.matron(e.pos);
      return;
    }
    e.rise = 0.1;   // rooted: sunk a little into the ground, breathing spores
    if (Math.random() < 0.5) fx.burst(e.pos.x + rand(-1.5, 1.5), d.h * rand(0.3, 0.9), e.pos.z + rand(-1.5, 1.5), { n: 1, color: 0xc86adf, speed: 1, life: 1, size: 0.15, grav: -2 });
    if (e.atkT > 0) return;
    if (e.run <= 0) { e.atk = 0; e.timer = low ? 5 : 8; return; }
    const who = everyone(tgs), q = who[e.run-- % who.length];   // in co-op, each player in turn
    e.atkT = 0.9;
    if (q.dead) return;
    let x = q.pos.x + clamp(q.vel.x, -6, 6) * 1.1 + rand(-0.8, 0.8), z = q.pos.z + clamp(q.vel.z, -6, 6) * 1.1 + rand(-0.8, 0.8);
    if (solid(x, z)) { x = q.pos.x; z = q.pos.z; }
    const bx = x - e.pos.x, bz = z - e.pos.z, bl = Math.hypot(bx, bz);
    if (bl > 16) {   // spores grow from its roots, never further than 16 m from it: out of that reach you are safe from them
      x = e.pos.x + bx / bl * 16; z = e.pos.z + bz / bl * 16;
      if (solid(x, z)) return;
    }
    warn(x, z, SPORE, 1.2, 1);
  }

  // Draw: the living, then bodies still falling or sinking.
  function drawHorde(dt) {
    const list = E.list;
    zN[0] = 0;
    if (looks) for (const L of looks) L.n.fill(0);
    // A boss holds its pose; a body knocked flat lies back as one piece; the rest flinch inside drawZombie.
    for (let i = 0; i < list.length; i++) { const e = list[i]; if (!e.dead) drawZombie(e, e.pose || (e.hitT > 0 && e.hitK < -2 ? lean(e) : 0), e.rise * e.d.h); }
    for (let i = E.dying.length - 1; i >= 0; i--) {
      const d = E.dying[i], e = d.e;
      d.t += dt;
      if (d.t > 2.4) { E.dying.splice(i, 1); continue; }
      e.flash = 0;
      const k = Math.min(1, d.t / d.ft);   // 0 to 1: how far down it is
      if (k < 1 && (d.vx || d.vz)) {   // it slides on the way down, unless something solid is there
        const x = e.pos.x + d.vx * (1 - k) * dt, z = e.pos.z + d.vz * (1 - k) * dt;
        if (!level.blocked[level.cell(x, z)]) { e.pos.x = x; e.pos.z = z; }
      }
      drawZombie(e, d.dir * (k * 1.5 + 0.001), Math.max(0, d.t - 1.2) * 0.5 - k * 0.15 - d.hop * 4 * k * (1 - k));
    }
    for (const m of zSets[0]) { m.count = zN[0]; m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; }
    if (looks) for (const L of looks) for (let f = 0; f < L.frames.length; f++) {
      const m = L.frames[f], k = L.n[f];
      m.count = k; m.visible = k > 0;
      if (k) { m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; }   // a pose nobody is in is not drawn, and uploads nothing
    }
  }

  // ---- co-op ---------------------------------------------------------------------------------
  // The host runs updateHorde as always (zombies go for the nearest living player) and applies the hits its
  // guests report. A guest runs none of it: the host's zombies arrive through E.sync and are only drawn here.

  // Guest: show the hit at once and tell the host, who decides what it did. The health kept here is a guess, so
  // that a kill feels instant; the host's next packets confirm it or bring the zombie back.
  function claim(e, dmg, info) {
    e.hurtAt = performance.now();
    info.leg = react(e, dmg, info) === 1;   // it rocks here at once; the stumble itself is the host's to give (see E.hit)
    if (info.x !== undefined) fx.burst(info.x, info.y, info.z, { n: info.head ? 5 : 2, color: 0x7a1010, speed: 3, life: 0.4, size: 0.08 });
    audio.flesh(e.pos);
    net.claim(e.id, dmg, info);
    e.hp -= dmg;
    if (e.hp > 0) return false;
    gone.set(e.id, e.hurtAt);
    fall(e, !!info.head, info);
    return true;
  }

  // Guest: a zombie drops (my own kill, or the host no longer has it).
  function fall(e, head, info = NONE) {
    e.dead = true;
    if (head && !e.d.boss) e.noHead = true;
    drop(e, info, 0, head ? 0.24 : 0.35);
    fx.burst(e.pos.x, e.d.h * 0.55, e.pos.z, { n: e.d.boss ? 60 : 5, color: 0x6a0c0c, speed: e.d.boss ? 9 : 4, life: 0.7, size: e.d.boss ? 0.3 : 0.11 });
    fx.blood(e.pos.x + rand(-0.3, 0.3), e.pos.z + rand(-0.3, 0.3), e.d.r * rand(2.5, 4.5));
    if (e.d.boss) audio.death(e.pos, true);
  }

  // Host: a guest hit zombie `id`. flags: 1 head, 2 blast, 4 legs (once net.js sends it: until then a guest's
  // leg hits count as body hits). stun and freeze: seconds, from that guest's abilities.
  E.hit = (id, dmg, flags, dx, dz, stun, freeze) => {
    const e = byId.get(id);
    if (!e || e.dead) return;
    if (!e.d.boss) { e.stag = Math.max(e.stag, stun); e.frozen = Math.max(e.frozen, freeze); }
    if (dmg > 0) hurtZombie(e, dmg, { head: !!(flags & 1), boom: !!(flags & 2), dx, dz, x: e.pos.x, y: flags & 4 ? e.pos.y : e.d.h * 0.6, z: e.pos.z });
  };

  // Guest: one zombie of the host's packet. hp is a fraction of full health; mark is the packet's number.
  // mi: its mutation's number, 0 for none.
  E.sync = (id, kind, x, z, yaw, hp, frozen, stomp, mark, mi) => {
    const type = KINDS[kind];
    if (!type || !TYPES[type].inst) return;
    let e = byId.get(id);
    if (!e || e.dead) {
      const t = gone.get(id);   // I shot it down a moment ago: the host has not heard yet
      if (t && performance.now() - t < 1500) return;
      gone.delete(id);
      e = spawnZombie(type, { x, z }, (!TYPES[type].boss && MUTS[mi - 1]) || null, id);
      e.pos.x = x; e.pos.z = z; e.yaw = yaw; e.hurtAt = 0;
    }
    e.tx = x; e.tz = z; e.tyaw = yaw; e.mark = mark; e.up = stomp;
    if (performance.now() - e.hurtAt > 500) e.hp = hp * e.maxHp;   // right after my own hit, my guess stands
    e.frozen = Math.max(frozen ? 0.5 : 0, e.frozen > 0.5 ? e.frozen : 0);
  };
  // Guest: the packet is read. Whatever it did not name has died on the host.
  E.syncEnd = mark => {
    for (const e of E.list) if (!e.dead && e.mark !== mark) fall(e, false);
    if (gone.size > 400) { const old = performance.now() - 3000; for (const [id, t] of gone) if (t < old) gone.delete(id); }
  };

  function guestHorde(dt) {
    const p = player, list = E.list, k = 1 - Math.exp(-10 * dt);
    let n = 0, foot = null, grab = 0;
    for (let i = 0; i < list.length; i++) if (!list[i].dead) list[n++] = list[i]; else if (byId.get(list[i].id) === list[i]) byId.delete(list[i].id);
    list.length = n;
    for (let i = 0; i < n; i++) {
      const e = list[i], ox = e.pos.x, oz = e.pos.z;
      if (Math.abs(e.tx - ox) + Math.abs(e.tz - oz) > 8) { e.pos.x = e.tx; e.pos.z = e.tz; e.rise = 1; }   // the host moved a stray: it rises again there
      else { e.pos.x += (e.tx - ox) * k; e.pos.z += (e.tz - oz) * k; }
      const da = e.tyaw - e.yaw;
      e.yaw += Math.atan2(Math.sin(da), Math.cos(da)) * k;
      e.walk += Math.hypot(e.pos.x - ox, e.pos.z - oz) * 2.4;
      const dx = p.pos.x - e.pos.x, dz = p.pos.z - e.pos.z;
      e.dist = Math.hypot(dx, dz) || 0.01; e.dx = dx / e.dist; e.dz = dz / e.dist;
      e.flash -= dt; e.hitT -= dt; e.cool = 0; e.rise = Math.max(0, e.rise - dt * 1.5);
      // My abilities stunned or froze it: the host has to hear, or the horde would not notice.
      if (e.stag > 0 || e.frozen > 0.5) { net.claim(e.id, 0, {}, e.stag, e.frozen > 0.5 ? e.frozen : 0); e.stag = 0; e.frozen = Math.min(e.frozen, 0.5); }
      if (e.dist < e.d.r + GRAB && p.pos.y < 1.6 && !e.d.boss) grab++;
      // The host's one flag: the Titan's foot is up, or the Gravemaw is about to run, or running, the way it faces.
      if (e.up && e.d.act) { const cx = Math.sin(e.yaw), cz = Math.cos(e.yaw); laneMark(e, cx, cz, lane(e.pos.x, e.pos.z, cx, cz, 26), 0xff3030, 0.35); }
      else if (e.up) foot = e;
    }
    ring.visible = !!foot;   // the Titan's foot is up: the red ring warns
    if (foot) { ring.position.set(foot.pos.x, 0.06, foot.pos.z); ring.scale.setScalar(9); }
    runWarns(dt);
    burnPools(dt);
    drag(grab, dt);
    drawHorde(dt);
    endMarks();
  }

  // ---- frame update --------------------------------------------------------------------

  E.update = dt => {
    const p = player;
    tick++;
    if (net.guest && level.horde) { guestHorde(dt); return; }   // co-op guest: the host runs the horde
    flowT -= dt;
    if (flowT <= 0 || !flow) {
      flowT = 0.25; flow = level.field(goalCells());
      if (level.horde) buildNext();
    }
    if (level.horde) { buildSecond(dt); updateHorde(dt); return; }

    for (let i = E.list.length - 1; i >= 0; i--) {
      const e = E.list[i];
      if (e.dead) { if (corpse(e, dt)) E.list.splice(i, 1); continue; }
      e.age += dt; e.cool -= dt; e.rise = Math.max(0, e.rise - dt * 2);
      sense(e, dt);
      // Last resort against a stalled wave: a hunter that has not seen the player for 45 s crawls back into
      // the vents and comes out of another one.
      e.lostT = e.alert && !e.sees && !p.dead ? e.lostT + dt : 0;
      if (e.lostT > 45 && !e.d.boss) {
        const at = vent();
        Object.assign(e.pos, { x: at.x, y: 0, z: at.z });
        Object.assign(e, { lostT: 0, rise: 1, vx: 0, vz: 0, leap: false, mode: 'advance', field: null });
      }
      const committed = e.leap || e.mode === 'charge';
      if (e.stag > 0 && !committed) { e.stag -= dt; e.wx = e.wz = 0; }
      else if (p.dead && !committed) { e.wx = e.wz = 0; }
      else if (!e.alert) patrol(e, dt);
      else BRAIN[e.type](e, dt);
      move(e, dt);
      pose(e, dt);
    }

    // Keep bodies from overlapping each other and the player.
    const L = E.list;
    for (let i = 0; i < L.length; i++) {
      const a = L[i];
      if (a.dead) continue;
      for (let j = i + 1; j < L.length; j++) {
        const b = L[j];
        if (b.dead) continue;
        const dx = b.pos.x - a.pos.x, dz = b.pos.z - a.pos.z, d = Math.hypot(dx, dz) || 0.01, min = a.d.r + b.d.r;
        if (d < min) { const k = (min - d) / d * 0.5; a.pos.x -= dx * k; a.pos.z -= dz * k; b.pos.x += dx * k; b.pos.z += dz * k; }
      }
      const dx = a.pos.x - p.pos.x, dz = a.pos.z - p.pos.z, d = Math.hypot(dx, dz) || 0.01, min = a.d.r + 0.35;
      if (d < min && !a.leap && Math.abs(p.pos.y - a.pos.y) < a.d.h) { a.pos.x += dx / d * (min - d); a.pos.z += dz / d * (min - d); }
    }

    // Acid pools burn whoever stands in them.
    for (let i = E.pools.length - 1; i >= 0; i--) {
      const q = E.pools[i];
      q.t -= dt; q.tick -= dt;
      if (q.t <= 0) { E.pools.splice(i, 1); continue; }
      if (Math.random() < 0.25) fx.burst(q.x + rand(-1, 1), 0.05, q.z + rand(-1, 1), { n: 1, color: 0x9dff4a, speed: 0.6, life: 0.5, size: 0.07, grav: -2 });
      if (q.tick <= 0 && p.pos.y < 0.5 && Math.hypot(p.pos.x - q.x, p.pos.z - q.z) < 1.6) { p.damage(5, q); q.tick = 0.5; }
    }

    // Enemy projectiles: the Warden's straight bolts and the spitter's arcs.
    for (let i = E.shots.length - 1; i >= 0; i--) {
      const s = E.shots[i];
      if (s.g) s.v[1] -= s.g * dt;
      const sp = Math.hypot(s.v[0], s.v[1], s.v[2]), d = [s.v[0] / sp, s.v[1] / sp, s.v[2] / sp];
      const h = level.raycast(s.p, d, sp * dt + 0.2), eye = p.eye();
      const near = Math.hypot(s.p[0] - eye[0], s.p[1] - eye[1] + 0.5, s.p[2] - eye[2]);
      s.life -= dt;
      if (h || near < 0.9 || s.life <= 0) {
        fx.burst(s.p[0], s.p[1], s.p[2], { n: 16, color: 0x9dff4a, speed: 5, life: 0.5, size: 0.12 });
        if (h) fx.decal(s.p[0] + d[0] * h.t, s.p[1] + d[1] * h.t, s.p[2] + d[2] * h.t, h.n[0], h.n[1], h.n[2], 1.2, 0x2c5a1c);
        audio.flesh({ x: s.p[0], z: s.p[2] });
        if (near < 2.3) p.damage(s.pool ? 12 : 16, { x: s.p[0] - d[0], z: s.p[2] - d[2] });
        if (s.pool) { E.pools.push({ x: s.p[0], z: s.p[2], t: 4, tick: 0 }); fx.decal(s.p[0], 0, s.p[2], 0, 1, 0, 3.2, 0x3f7a1a); }
        scene.remove(s.mesh); E.shots.splice(i, 1);
        continue;
      }
      for (let a = 0; a < 3; a++) s.p[a] += s.v[a] * dt;
      s.mesh.position.set(s.p[0], s.p[1], s.p[2]); s.mesh.rotation.x += dt * 9;
      if (Math.random() < 0.5) fx.burst(s.p[0], s.p[1], s.p[2], { n: 1, color: 0x6dbf3a, speed: 0.5, life: 0.3, size: 0.08, grav: 1 });
    }
  };

  return E;
})();

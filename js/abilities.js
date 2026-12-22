'use strict';
// Operators: ten of them, three subclasses each, four skills per subclass on keys 1 to 4.
// Skill 1 is light and quick, 2 hits hard on a longer cooldown, 3 is support, 4 is the ultimate (charged by kills).
// Every skill is one row of data, [name, cooldown, primitive, parameters], run by a primitive further down.
// XP from kills fills a bar; each time it fills you get a skill point for the tree (L) and the next bar is 1.2x longer.

const abilities = (() => {
  const FIRE = 0xff7a1a, BOLT = 0x8ad4ff, ICE = 0xbfe8ff, TOX = 0x7cff4a, LIGHT = 0xffe9a0, DARK = 0x9a5aff, STEEL = 0xd0d6dc;
  const ULT = 200;   // kills that charge an ultimate

  const OPS = {
    pyro: { name: 'PYRO', blurb: 'Fire.', subs: {
      ember: { name: 'Ember', blurb: 'Fire that burns around you.', skills: [
        ['Cinders', 3.5, 'nova', { r: 4.5, dmg: 45, color: FIRE, zone: ['fire', 2.5, 25, 3] }],
        ['Fire Ring', 14, 'ring', { n: 10, d: 6, r: 2.4, t: 7, dps: 70, kind: 'fire' }],
        ['Heat Shield', 20, 'aura', { t: 8, r: 4, dps: 30, kind: 'fire', guard: 0.5 }],
        ['Firestorm', ULT, 'aura', { t: 14, r: 11, dps: 160, kind: 'fire', guard: 0.6, speed: 1.2 }]] },
      lance: { name: 'Lance', blurb: 'Fire thrown as a projectile.', skills: [
        ['Firebolt', 3, 'bolt', { dmg: 70, pierce: 2, burn: 3, color: FIRE }],
        ['Dragon Lance', 13, 'bolt', { dmg: 320, pierce: 8, width: 1.4, burn: 5, color: FIRE }],
        ['Flame Dash', 16, 'dash', { steps: 12, dmg: 50, trail: 'fire' }],
        ['Sun Spear', ULT, 'bolt', { dmg: 2200, pierce: 60, width: 3, range: 70, burn: 8, boom: [6, 600], color: 0xffd070 }]] },
      blast: { name: 'Blast', blurb: 'Explosions.', skills: [
        ['Firecracker', 4, 'blast', { range: 22, R: 3.5, dmg: 110 }],
        ['Firebomb', 14, 'blast', { range: 30, R: 6.5, dmg: 420, zone: ['fire', 6, 60, 5] }],
        ['Blast Jump', 15, 'dash', { steps: 14, dmg: 0, end: [5, 160, 1.5], color: FIRE }],
        ['Carpet Bomb', ULT, 'rain', { range: 35, r: 14, n: 22, R: 6, dmg: 900, t: 3.5 }]] },
    } },
    volt: { name: 'VOLT', blurb: 'Lightning.', subs: {
      rail: { name: 'Railbolt', blurb: 'One bolt, a great deal of damage.', skills: [
        ['Spark', 2.5, 'bolt', { dmg: 85, pierce: 1, stun: 0.6, color: BOLT }],
        ['Railbolt', 12, 'bolt', { dmg: 650, pierce: 12, width: 1.1, range: 80, stun: 1.2, color: BOLT }],
        ['Static Step', 14, 'dash', { steps: 14, dmg: 40, trail: 'shock' }],
        ['Thunder Lance', ULT, 'bolt', { dmg: 3000, pierce: 99, width: 3.5, range: 90, stun: 4, boom: [5, 500], color: BOLT }]] },
      dynamo: { name: 'Dynamo', blurb: 'A field that speeds you up and stings whatever is near.', skills: [
        ['Jolt', 3, 'nova', { r: 5, dmg: 35, stun: 0.5, color: BOLT }],
        ['Overcharge', 15, 'aura', { t: 9, r: 6, dps: 60, kind: 'shock', speed: 1.3, rapid: true }],
        ['Battery', 20, 'aura', { t: 10, speed: 1.4, heal: 4 }],
        ['Living Storm', ULT, 'aura', { t: 18, r: 10, dps: 140, kind: 'shock', speed: 1.5, rapid: true, boost: 1.5 }]] },
      tempest: { name: 'Tempest', blurb: 'Storms called down on the ground you point at.', skills: [
        ['Strike', 3.5, 'blast', { range: 35, R: 3, dmg: 100, stun: 0.8, color: BOLT }],
        ['Thunderhead', 15, 'storm', { range: 35, r: 8, t: 7, gap: 0.28, dmg: 150, R: 3 }],
        ['Static Field', 18, 'zone', { r: 6, t: 8, dps: 15, kind: 'shock' }],
        ['Supercell', ULT, 'storm', { range: 45, r: 18, t: 16, gap: 0.1, dmg: 260, R: 4 }]] },
    } },
    mech: { name: 'MECH', blurb: 'Machines that fight for you.', subs: {
      swarm: { name: 'Swarm', blurb: 'Drones: a far-seeing scout, a shotgun drone, and flame hunters that fly out on their own.', skills: [
        ['Scout Drone', 5, 'drone', { type: 'scout', cap: 2, life: 20, dmg: 70, rate: 1.5, range: 46 }],
        ['Combat Drone', 16, 'drone', { type: 'combat', cap: 2, life: 24, dmg: 16, rate: 0.7, range: 13, blast: 3.2 }],
        ['Repair Drone', 20, 'aura', { t: 10, heal: 6, guard: 0.8 }],
        ['Hunter Wing', ULT, 'drone', { type: 'hunter', n: 3, cap: 3, life: 30, dmg: 110, range: 3.6 }]] },
      bastion: { name: 'Bastion', blurb: 'Turrets: far more damage, but they stay where you put them.', skills: [
        ['Pop-up Gun', 6, 'turret', { n: 1, life: 12, dmg: 26 }],
        ['Heavy Turret', 20, 'turret', { n: 1, life: 30, dmg: 60, rockets: true }],
        ['Barricade', 16, 'bars', { n: 3, hp: 400 }],
        ['Kill Zone', ULT, 'turret', { n: 4, life: 45, dmg: 80, rockets: true }]] },
      titan: { name: 'Titan', blurb: 'A big android that walks into the crowd, shoots and punches.', skills: [
        ['Servo Punch', 3.5, 'bolt', { dmg: 90, range: 5, width: 1.6, pierce: 4, shove: true, color: STEEL }],
        ['Android', 22, 'android', { life: 25, dmg: 90, r: 3.2, guns: 18 }],
        ['Overclock', 18, 'aura', { t: 8, guard: 0.6, speed: 1.15 }],
        ['Colossus', ULT, 'android', { life: 45, dmg: 320, r: 5, guns: 50, big: 1.8 }]] },
    } },
    frost: { name: 'FROST', blurb: 'Ice.', subs: {
      glacier: { name: 'Glacier', blurb: 'Cold that freezes everything around you.', skills: [
        ['Frost Nova', 4, 'nova', { r: 5, dmg: 30, stun: 1.6, brittle: true, color: ICE }],
        ['Deep Freeze', 15, 'zone', { r: 8, t: 7, dps: 40, kind: 'ice' }],
        ['Ice Armour', 18, 'aura', { t: 9, guard: 0.45, r: 3, dps: 15, kind: 'ice' }],
        ['Absolute Zero', ULT, 'nova', { r: 20, dmg: 500, stun: 9, brittle: true, color: ICE, zone: ['ice', 10, 60, 12] }]] },
      shard: { name: 'Shard', blurb: 'Ice thrown as projectiles.', skills: [
        ['Ice Shard', 2.8, 'bolt', { dmg: 75, pierce: 3, freeze: 1.2, color: ICE }],
        ['Shard Fan', 12, 'bolt', { n: 7, fan: 0.1, dmg: 190, pierce: 4, freeze: 2, color: ICE }],
        ['Glide', 14, 'dash', { steps: 13, dmg: 30, trail: 'ice' }],
        ['Glacial Spike', ULT, 'bolt', { dmg: 2600, pierce: 80, width: 3.2, range: 70, freeze: 6, color: ICE }]] },
      avalanche: { name: 'Avalanche', blurb: 'Bursts of ice that shatter the frozen.', skills: [
        ['Snowball', 4, 'blast', { range: 25, R: 3.5, dmg: 95, freeze: 1, color: ICE }],
        ['Avalanche', 15, 'rain', { range: 30, r: 7, n: 7, R: 4.5, dmg: 260, t: 1.2, freeze: 2 }],
        ['Ice Wall', 16, 'bars', { n: 4, hp: 500 }],
        ['Shatterstorm', ULT, 'storm', { follow: true, r: 16, t: 12, gap: 0.12, dmg: 300, R: 4, freeze: 2 }]] },
    } },
    medic: { name: 'MEDIC', blurb: 'Keeps you alive.', subs: {
      surgeon: { name: 'Surgeon', blurb: 'Healing, and a sharp saw.', skills: [
        ['Dart', 3, 'bolt', { dmg: 55, pierce: 1, leech: 6, color: TOX }],
        ['Bone Saw', 12, 'nova', { r: 4.5, dmg: 260, color: STEEL }],
        ['Field Dressing', 16, 'heal', { hp: 45, t: 6, regen: 8 }],
        ['Miracle', ULT, 'heal', { hp: 999, armor: 100, t: 15, regen: 15, shield: 4 }]] },
      plague: { name: 'Plague', blurb: 'Poison clouds that eat the crowd.', skills: [
        ['Toxic Vial', 4, 'blast', { range: 22, R: 3, dmg: 40, color: TOX, zone: ['toxic', 5, 45, 3.5] }],
        ['Miasma', 15, 'zone', { range: 28, r: 8, t: 10, dps: 110, kind: 'toxic' }],
        ['Antidote', 18, 'heal', { hp: 30, t: 8, regen: 6 }],
        ['Pandemic', ULT, 'ring', { n: 14, d: 11, r: 5, t: 16, dps: 200, kind: 'toxic', centre: true }]] },
      stims: { name: 'Stims', blurb: 'Chemistry that makes your guns and legs faster.', skills: [
        ['Scalpel', 2.5, 'bolt', { dmg: 60, range: 6, width: 1.4, pierce: 3, color: STEEL }],
        ['Combat Stim', 16, 'aura', { t: 8, boost: 1.8, rapid: true }],
        ['Second Skin', 18, 'heal', { hp: 25, armor: 50 }],
        ['Berserk', ULT, 'aura', { t: 16, boost: 2.5, rapid: true, speed: 1.4, guard: 0.5, heal: 8 }]] },
    } },
    shade: { name: 'SHADE', blurb: 'Shadows.', subs: {
      ghost: { name: 'Ghost', blurb: 'Unseen, with decoys that go off in the crowd.', skills: [
        ['Throwing Knife', 2.5, 'bolt', { dmg: 80, pierce: 2, color: STEEL }],
        ['Decoy Bomb', 14, 'lure', { range: 25, t: 5, blast: 420, r: 7 }],
        ['Vanish', 18, 'vanish', { t: 6 }],
        ['Nightfall', ULT, 'vanish', { t: 14, end: [12, 900, 4], boost: 2 }]] },
      reaper: { name: 'Reaper', blurb: 'Close work: slashes, and dashes through them.', skills: [
        ['Slash', 2.2, 'bolt', { dmg: 95, range: 5, width: 2, pierce: 5, color: DARK }],
        ['Reap', 11, 'dash', { steps: 14, dmg: 260 }],
        ['Blood Pact', 16, 'aura', { t: 8, leech: 3 }],
        ['Harvest', ULT, 'nova', { r: 14, dmg: 1800, color: DARK, heal: 60 }]] },
      rift: { name: 'Rift', blurb: 'Holes in the world that drag them in.', skills: [
        ['Void Bolt', 3.5, 'bolt', { dmg: 60, pierce: 3, stun: 0.8, color: DARK }],
        ['Singularity', 16, 'pull', { range: 28, r: 10, t: 3.5, boom: 500 }],
        ['Blink', 12, 'blink', { range: 18 }],
        ['Black Hole', ULT, 'pull', { range: 30, r: 20, t: 6, boom: 2400, grind: 120 }]] },
    } },
    breaker: { name: 'BREAKER', blurb: 'Explosives.', subs: {
      grenadier: { name: 'Grenadier', blurb: 'Thrown bombs.', skills: [
        ['Frag', 4, 'blast', { range: 24, R: 4, dmg: 130 }],
        ['Cluster Bomb', 14, 'rain', { range: 28, r: 6, n: 6, R: 4.5, dmg: 300, t: 0.8 }],
        ['Concussion', 14, 'nova', { r: 7, dmg: 20, stun: 3, color: STEEL }],
        ['Big One', ULT, 'blast', { range: 40, R: 18, dmg: 3500 }]] },
      rocketeer: { name: 'Rocketeer', blurb: 'Rockets in a straight line.', skills: [
        ['Mini Rocket', 3.2, 'bolt', { dmg: 60, pierce: 1, boom: [3, 90], color: FIRE }],
        ['Salvo', 13, 'bolt', { n: 5, fan: 0.09, dmg: 80, boom: [3.5, 220], color: FIRE }],
        ['Rocket Jump', 14, 'dash', { steps: 16, dmg: 0, end: [4.5, 140, 1], color: FIRE }],
        ['Barrage', ULT, 'rain', { range: 40, r: 16, n: 30, R: 6, dmg: 800, t: 4 }]] },
      sapper: { name: 'Sapper', blurb: 'Mines, charges and walls.', skills: [
        ['Tripmine', 5, 'mine', {}],
        ['Satchel', 15, 'lure', { range: 14, t: 3, blast: 700, r: 8 }],
        ['Fortify', 16, 'bars', { n: 4, hp: 600 }],
        ['Minefield', ULT, 'rain', { r: 13, n: 26, R: 5.5, dmg: 1000, t: 2.5 }]] },
    } },
    warden: { name: 'WARDEN', blurb: 'Takes the hits.', subs: {
      bulwark: { name: 'Bulwark', blurb: 'A shield arm and a heavy boot.', skills: [
        ['Shield Bash', 3, 'bolt', { dmg: 70, range: 4.5, width: 2.2, pierce: 6, stun: 1, shove: true, color: STEEL }],
        ['Ground Slam', 13, 'nova', { r: 7, dmg: 300, stun: 2, color: STEEL }],
        ['Iron Skin', 18, 'aura', { t: 8, guard: 0.3 }],
        ['Unbreakable', ULT, 'aura', { t: 16, guard: 0.1, r: 6, dps: 120, kind: 'light', heal: 6 }]] },
      sentinel: { name: 'Sentinel', blurb: 'Beacons that pull the horde off you.', skills: [
        ['Warning Shot', 3, 'bolt', { dmg: 65, pierce: 2, stun: 0.5, color: LIGHT }],
        ['Beacon', 15, 'lure', { range: 22, t: 6, blast: 500, r: 8 }],
        ['Rally', 18, 'heal', { hp: 35, armor: 40 }],
        ['Last Stand', ULT, 'aura', { t: 15, guard: 0.2, boost: 2, rapid: true }]] },
      fortress: { name: 'Fortress', blurb: 'Ground that holds them, and walls.', skills: [
        ['Tar Trap', 5, 'zone', { range: 12, r: 3.5, t: 6, dps: 30, kind: 'toxic', hold: true }],
        ['Spike Field', 15, 'ring', { n: 8, d: 5, r: 2.6, t: 9, dps: 90, kind: 'toxic', hold: true }],
        ['Bunker', 18, 'bars', { n: 5, hp: 700 }],
        ['Citadel', ULT, 'turret', { n: 3, life: 40, dmg: 70, rockets: true, bars: 5 }]] },
    } },
    hunter: { name: 'HUNTER', blurb: 'Patience.', subs: {
      sharpshooter: { name: 'Sharpshooter', blurb: 'One shot, one line of bodies.', skills: [
        ['Quick Shot', 2.5, 'bolt', { dmg: 110, pierce: 1, color: STEEL }],
        ['Piercing Round', 11, 'bolt', { dmg: 480, pierce: 20, range: 90, width: 0.8, color: STEEL }],
        ['Focus', 16, 'aura', { t: 7, boost: 1.7 }],
        ['Kill Shot', ULT, 'bolt', { dmg: 9000, pierce: 6, range: 120, width: 1.2, boom: [4, 400], color: LIGHT }]] },
      trapper: { name: 'Trapper', blurb: 'Snares and traps on the ground.', skills: [
        ['Snare', 4.5, 'zone', { range: 16, r: 3.5, t: 5, dps: 25, kind: 'ice' }],
        ['Bear Trap', 13, 'blast', { range: 14, R: 4, dmg: 380, stun: 3, color: STEEL }],
        ['Smoke', 16, 'vanish', { t: 4 }],
        ['Killing Field', ULT, 'ring', { n: 12, d: 8, r: 3.5, t: 14, dps: 220, kind: 'ice', centre: true }]] },
      houndmaster: { name: 'Houndmaster', blurb: 'Hounds of your own that run them down.', skills: [
        ['Whistle', 4, 'nova', { r: 6, dmg: 25, stun: 1.2, color: STEEL }],
        ['Hounds', 18, 'android', { n: 2, life: 22, dmg: 70, r: 2, speed: 8, hound: true }],
        ['Pack Bond', 18, 'heal', { hp: 30, t: 8, regen: 5 }],
        ['The Pack', ULT, 'android', { n: 6, life: 35, dmg: 160, r: 2.4, speed: 9, hound: true }]] },
    } },
    oracle: { name: 'ORACLE', blurb: 'Light and time.', subs: {
      radiance: { name: 'Radiance', blurb: 'Light that burns them and mends you.', skills: [
        ['Sunbeam', 3, 'bolt', { dmg: 65, pierce: 4, color: LIGHT }],
        ['Halo', 14, 'aura', { t: 8, r: 6, dps: 110, kind: 'light', heal: 3 }],
        ['Blessing', 16, 'heal', { hp: 40, t: 6, regen: 6 }],
        ['Daybreak', ULT, 'nova', { r: 22, dmg: 1500, stun: 5, color: LIGHT, heal: 100, zone: ['light', 12, 120, 12] }]] },
      chrono: { name: 'Chrono', blurb: 'Time: theirs stops, yours runs.', skills: [
        ['Time Skip', 3.5, 'nova', { r: 5, dmg: 30, stun: 1.5, color: DARK }],
        ['Stasis Field', 15, 'zone', { range: 22, r: 9, t: 8, dps: 30, kind: 'rift' }],
        ['Haste', 16, 'aura', { t: 8, speed: 1.45, rapid: true }],
        ['Time Stop', ULT, 'nova', { r: 40, dmg: 100, stun: 12, color: DARK }]] },
      judgement: { name: 'Judgement', blurb: 'Pillars of light from above.', skills: [
        ['Smite', 3.5, 'blast', { range: 35, R: 3, dmg: 105, color: LIGHT }],
        ['Pillar of Light', 14, 'storm', { range: 35, r: 5, t: 5, gap: 0.2, dmg: 200, R: 3.5 }],
        ['Sanctuary', 18, 'zone', { r: 6, t: 9, dps: 40, kind: 'light', heal: 8 }],
        ['Judgement Day', ULT, 'storm', { follow: true, r: 24, t: 14, gap: 0.08, dmg: 420, R: 4.5 }]] },
    } },
  };

  // ---- the skill tree --------------------------------------------------------------
  // 51 nodes, the same shape for every subclass: a root, three branches of sixteen (a trunk of ten with six twigs),
  // a crown where the branches meet, and a last node that takes points for ever. A node needs the node below it.
  // Skills are not there from the start: the first comes with 10 points spent, then 20, 30 and 40.
  // An effect is [name, what it says, what it does, the sign drawn on its node].
  const EFF = {
    hp: ['Vitality', '+10 maximum health', () => { player.maxHp += 10; player.hp += 10; }, '+'],
    armor: ['Plating', '+10 maximum armour', () => { player.maxArmor += 10; player.armor += 10; }, '▣'],
    tough: ['Hardened', '3% less damage taken', () => { A.tough *= 0.97; }, '◆'],
    regen: ['Mending', '+0.5 health a second, always', () => { A.mend += 0.5; }, '✚'],
    cash: ['Scavenger', '+8% money from kills', () => { G.mods.cash *= 1.08; }, '$'],
    xp: ['Quick Study', '+6% XP from kills', () => { A.xpGain *= 1.06; }, '★'],
    speed: ['Fleet Foot', '+3% movement speed', () => { G.mods.speed *= 1.03; }, '»'],
    cd: ['Tempo', 'Skills recharge 4% faster', () => { A.cdTree *= 0.96; }, '↻'],
    reach: ['Reach', 'Skills reach 6% further and last 6% longer', () => { A.reach *= 1.06; }, '↔'],
    ammo: ['Deep Pockets', '+10% reserve ammunition for every weapon', () => weapons.pockets(1.1), '▤'],
    ult: ['Momentum', 'The ultimate charges 10% faster', () => { A.ultGain *= 1.1; }, '⚡'],
    wdmg: ['Deadeye', '+4% weapon damage', () => { G.mods.dmg *= 1.04; }, '✦'],
    spow: ['Attunement', '+5% skill power', () => { A.power *= 1.05; }, '✧'],
    reload: ['Quick Hands', '8% faster reload', () => { G.mods.reload *= 0.92; }, '⟳'],
    melee: ['Butcher', '+15% blade and shove damage', () => { G.mods.melee *= 1.15; }, '⚔'],
    aim: ['Steady', '10% tighter spread and recoil', () => { G.mods.spread *= 0.9; }, '◎'],
    root: ['Recruit', '+10 maximum health. Every branch starts here.', () => { player.maxHp += 10; player.hp += 10; }, '●'],
    apex: ['Apex', '+10% weapon damage and skill power. Needs the top of all three branches.', () => { G.mods.dmg *= 1.1; A.power *= 1.1; }, '▲'],
    // The last node: it never fills.
    inf: ['Ascension', 'Takes points for ever. Each: +1% maximum health, armour and ammunition, +0.5% weapon damage and skill power (healing, shields and buffs included). Needs every other node.',
      () => { player.maxHp *= 1.01; player.hp *= 1.01; player.maxArmor *= 1.01; weapons.pockets(1.01); G.mods.dmg *= 1.005; A.inf++; }, '∞'],
  };
  // The two nodes each skill has: s = stronger, S = mastered.
  for (const n of [1, 2, 3, 4]) {
    EFF['s' + n] = [null, '+20% power', () => { A.pw[n] *= 1.2; }, String(n)];
    EFF['S' + n] = [null, 'Mastered: +25% reach and duration, and whatever it summons stays until it is destroyed or replaced', () => { A.max[n] = true; }, n + '★'];
  }
  // Branch: its name and colour, the ten effects up its trunk, and six on its twigs (two pairs and two singles).
  const BRANCHES = [
    ['SURVIVAL', '#5fe08a', ['hp', 'armor', 'tough', 'hp', 'regen', 'armor', 'tough', 'hp', 'armor', 'tough'], ['s3', 'S3', 'hp', 'regen', 'cash', 'xp']],
    ['TACTICS', '#ffd24a', ['speed', 'cd', 'reach', 'ammo', 'cd', 'speed', 'reach', 'cd', 'ammo', 'speed'], ['s4', 'S4', 'ult', 'ult', 'cash', 'xp']],
    ['ASSAULT', '#ff5a4a', ['wdmg', 'spow', 'reload', 'wdmg', 'spow', 'melee', 'wdmg', 'spow', 'aim', 'wdmg'], ['s1', 'S1', 's2', 'S2', 'melee', 'aim']],
  ];
  // The nodes: { id, x, y, eff, branch, needs: [ids] }, laid out on a 1000 x 650 sheet with the root at the bottom.
  const TREE = [{ id: 0, x: 500, y: 585, eff: 'root', branch: 1, needs: [] }];
  const tips = [];
  BRANCHES.forEach(([, , trunk, twigs], b) => {
    const dir = b - 1, at = [];
    trunk.forEach((eff, j) => {
      const id = TREE.length;
      TREE.push({ id, x: 500 + dir * (110 + 210 * Math.sin(Math.PI * j / 9)), y: 535 - j * 50, eff, branch: b, needs: [j ? at[j - 1] : 0] });
      at.push(id);
    });
    tips.push(at[9]);
    // Twigs hang off trunk nodes 1, 3, 5 and 7: a pair, a single, a pair, a single.
    [[1, [0, 1]], [3, [4]], [5, [2, 3]], [7, [5]]].forEach(([j, list], g) => {
      const out = dir || (g % 2 ? 1 : -1);
      let from = at[j];
      list.forEach((t, k) => { const id = TREE.length; TREE.push({ id, x: TREE[at[j]].x + out * 60 * (k + 1), y: TREE[at[j]].y - 8, eff: twigs[t], branch: b, needs: [from] }); from = id; });
    });
  });
  TREE.push({ id: 49, x: 500, y: 40, eff: 'apex', branch: 1, needs: tips });
  TREE.push({ id: 50, x: 500, y: -14, eff: 'inf', branch: 1, needs: [49] });
  const UNLOCK = 10;   // points spent per skill unlocked

  const A = {
    OPS, TREE, BRANCHES, EFF, UNLOCK, op: 'pyro', sub: 'ember', cdMult: 1,
    cd: { 1: 0, 2: 0, 3: 0 }, ult: 0,
    // The tree this run: nodes owned, points spent (the last node counts each time), and what the nodes add up to.
    own: new Set(), spent: 0, inf: 0, sp: 0, xp: 0, need: 10, level: 1,
    pw: { 1: 1, 2: 1, 3: 1, 4: 1 }, max: {}, power: 1, reach: 1, cdTree: 1, ultGain: 1, xpGain: 1, mend: 0,
    // Live effects. speed, guard, boost: what the running auras multiply; tough: the tree's damage reduction.
    speed: 1, guard: 1, boost: 1, tough: 1, leech: 0,
    over: 0,          // seconds of free ammunition and faster fire left
    iframes: 0,       // seconds of invulnerability left
    hidden: 0,        // seconds the horde cannot see the player
    lure: null,       // decoy the horde walks to: { x, z, t, mesh, blast, r }
    pull: null,       // singularity dragging the horde in
    shatter: false,   // frozen enemies burst when killed (FROST)
    zones: [], sentries: [], queue: [], orbs: [], auras: [], drones: [], bots: [], storms: [],
    regen: 0, regenT: 0,
  };
  let scene = null, hideEnd = null;
  const DISC = new THREE.CircleGeometry(1, 18), BOX = new THREE.BoxGeometry(1, 1, 1), ICO = new THREE.IcosahedronGeometry(1, 0);
  const glow = color => new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.4, blending: THREE.AdditiveBlending, depthWrite: false });
  const ZCOL = { fire: FIRE, shock: BOLT, ice: ICE, toxic: TOX, light: LIGHT, rift: DARK };
  const ZONE = {};
  for (const k in ZCOL) ZONE[k] = glow(ZCOL[k]);
  const GUN = new THREE.MeshStandardMaterial({ color: 0x3a4a3a, roughness: 0.6, metalness: 0.4, flatShading: true });
  const EYE = new THREE.MeshBasicMaterial({ color: 0x6ac0ff }), HOT = new THREE.MeshBasicMaterial({ color: 0xff6a2a });
  const VOID = new THREE.MeshBasicMaterial({ color: DARK, transparent: true, opacity: 0.75, blending: THREE.AdditiveBlending, depthWrite: false });

  A.skills = () => OPS[A.op].subs[A.sub].skills;
  A.def = slot => A.skills()[slot - 1];
  A.ultCost = () => (level.horde ? ULT : Math.ceil(ULT / 6));

  // ---- helpers ---------------------------------------------------------------

  // Point on the floor under the crosshair, at most `max` metres away.
  function aimPoint(max) {
    const eye = player.eye(), b = player.basis(), h = level.raycast(eye, b.f, max), t = h ? Math.max(0, h.t - 0.5) : max;
    return { x: eye[0] + b.f[0] * t, z: eye[2] + b.f[2] * t };
  }
  const target = (p, w) => (p.range ? aimPoint(p.range * w) : { x: player.pos.x, z: player.pos.z });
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
  // A small machine built from boxes: [width, height, depth, x, y, z, material].
  // The android wears the mech model. It is skinned, so there is one: a second android at the same time gets the boxes.
  function mech() {
    const src = assets.models.mech;
    if (!src) return null;
    if (!src.rig) {
      const rig = new THREE.Group(), mixer = new THREE.AnimationMixer(src.scene), acts = {};
      assets.fit(src.scene, 3);
      src.scene.traverse(o => { if (o.isMesh) o.castShadow = true; });
      rig.add(src.scene);
      for (const n of ['Idle', 'Run', 'Punch']) { const c = THREE.AnimationClip.findByName(src.animations, n); if (c) acts[n] = mixer.clipAction(c); }
      Object.assign(rig.userData, { mixer, acts, now: null });
      src.rig = rig;
    }
    if (src.rig.parent) return null;
    scene.add(src.rig);
    return src.rig;
  }
  // The picture each kind of skill shows on the skill bar (files in assets/icons).
  A.ICON = { bolt: 'bow', nova: 'exploding', blast: 'star', rain: 'arrow_reserve', zone: 'hexagon', ring: 'spinner', aura: 'campfire', dash: 'fastForward', blink: 'arrow_right', heal: 'suit_hearts',
    turret: 'structure_tower', bars: 'structure_wall', mine: 'warning', drone: 'signal3', android: 'pawns', storm: 'fire', pull: 'hexagon_in', vanish: 'hand', lure: 'flag_triangle' };
  const figure = (parts, mat) => { const g = new THREE.Group(); for (const [w, h, d, x, y, z, m] of parts) { const b = new THREE.Mesh(BOX, m || mat); b.scale.set(w, h, d); b.position.set(x, y, z); g.add(b); } scene.add(g); return g; };

  // What a skill does to one enemy besides damage.
  function touch(e, p, k) {
    if (e.dead || e.d.boss) return;
    if (p.stun) e.stag = Math.max(e.stag || 0, p.stun);
    if (p.freeze) { e.stag = Math.max(e.stag || 0, p.freeze); e.frozen = Math.max(e.frozen || 0, p.freeze); }
    if (p.burn && A.zones.length < 60) zone(e.pos.x, e.pos.z, 1.6, p.burn, 30 * k, 'fire');
  }

  // A patch of ground that keeps acting on whoever stands in it. fire, toxic and light burn; shock stuns;
  // ice and rift hold them in place. hold: a burning kind that also slows. heal: health per second for you inside it.
  function zone(x, z, r, t, dps, kind = 'fire', hold = false, heal = 0) {
    const mesh = new THREE.Mesh(DISC, ZONE[kind]);
    mesh.rotation.x = -Math.PI / 2; mesh.position.set(x, 0.05, z); mesh.scale.setScalar(r);
    scene.add(mesh);
    A.zones.push({ x, z, r, kind, hold, heal, t: t * (kind === 'fire' && level.open ? G.wx.fire : 1), dps, tick: 0, mesh });   // rain puts fires out sooner
  }

  // One burst around a point: damage, a shove outward and a stun, with a ring of sparks.
  function pulse(x, z, r, dmg, stun, color, brittle) {
    fx.sprite('light_02', x, 1.1, z, { size: r * 0.6, grow: r * 5, life: 0.3, add: true, color });
    fx.sprite('magic_03', x, 1.1, z, { size: r * 0.5, grow: r * 2.5, life: 0.5, add: true, color, spin: 3 });
    around(x, z, r, e => {
      enemies.damage(e, dmg, { dx: e.pos.x - x, dz: e.pos.z - z, boom: true });
      if (!e.d.boss && !e.dead && stun) { e.stag = Math.max(e.stag || 0, stun); if (brittle) e.frozen = Math.max(e.frozen || 0, stun); }
    });
    for (let a = 0; a < 6.28; a += 0.4) fx.burst(x + Math.cos(a) * r * 0.35, 0.6, z + Math.sin(a) * r * 0.35, { n: 2, color, speed: 7, life: 0.4, size: 0.12, grav: 0 });
    fx.flash('boom', [x, 1.5, z], color, 400, 0.3);
    audio.thud({ x, z });
    G.shake = Math.max(G.shake, 0.4);
  }

  // Short checked steps along (dx, dz): stops at the first wall or prop. each(i) runs after every step taken.
  function stride(dx, dz, steps, each) {
    const p = player;
    for (let i = 0; i < steps; i++) {
      const px = p.pos.x, pz = p.pos.z;
      p.pos.x += dx * 0.8; p.pos.z += dz * 0.8;
      level.resolve(p.pos, 0.4, 1.8);
      if (level.blocked[level.cell(p.pos.x, p.pos.z)] || !level.los([px, 1, pz], [p.pos.x, 1, p.pos.z])) { p.pos.x = px; p.pos.z = pz; break; }
      if (each) each(i);
    }
  }

  // No more than `most` summons from one skill: casting again retires the oldest.
  function cap(list, src, most) {
    const mine = list.filter(o => o.src === src);
    for (const o of mine.slice(0, Math.max(0, mine.length - most))) { scene.remove(o.mesh); list.splice(list.indexOf(o), 1); }
  }

  function sentry(i, life, dmg, rockets, src) {
    const p = player, f = flat(), side = i * 1.6, pos = { x: p.pos.x + f.x * 1.6 - f.z * side, y: 0, z: p.pos.z + f.z * 1.6 + f.x * side };
    level.resolve(pos, 0.4, 1.2);
    const g = figure([[0.5, 0.7, 0.5, 0, 0.35, 0], [0.34, 0.26, 0.4, 0, 0.9, 0], [0.08, 0.08, 0.5, 0, 0.92, 0.4], [0.2, 0.06, 0.02, 0, 0.98, 0.21, EYE]].concat(rockets ? [[0.16, 0.16, 0.34, 0.26, 0.95, 0.05]] : []), GUN);
    g.position.set(pos.x, 0, pos.z);
    A.sentries.push({ src, x: pos.x, z: pos.z, t: life, cool: 0, dmg, rockets, rocketT: 1.5, mesh: g });
  }
  // The shop's turret: a long-lived gun; turret upgrades make it hit harder, last longer and fire rockets.
  A.turret = lv => sentry(0, 60 + 30 * lv, 16 * (1 + 0.5 * lv), lv >= 2);

  function bars(n, hp) {
    const p = player, f = flat(), vert = Math.abs(f.x) > Math.abs(f.z);
    for (let i = 0; i < n; i++) {
      const s = (i - (n - 1) / 2) * 2, c = level.cell(p.pos.x + f.x * 3 - f.z * s, p.pos.z + f.z * 3 + f.x * s);
      if (!level.blocked[c] && !level.barricades.has(c)) level.addBarricade(c, hp, false, vert);
    }
  }

  // ---- primitives: what a row of the table can be -------------------------------
  // p: the row's parameters, k: strength from the skill's rank, w: reach and duration from the top rank.

  const PRIM = {
    // Lines of force along the view, each hitting the first `pierce` enemies within `width` of it.
    bolt(p, k, w) {
      const eye = player.eye(), f = flat(), n = p.n || 1, range = (p.range || 40) * w;
      for (let i = 0; i < n; i++) {
        const a = (i - (n - 1) / 2) * (p.fan || 0.12), dx = f.x * Math.cos(a) - f.z * Math.sin(a), dz = f.z * Math.cos(a) + f.x * Math.sin(a), hits = [];
        const wall = level.raycast(eye, [dx, 0, dz], range), end = wall ? wall.t : range;
        for (const e of enemies.list) {
          if (e.dead) continue;
          const ex = e.pos.x - eye[0], ez = e.pos.z - eye[2], t = ex * dx + ez * dz;
          if (t > 0 && t < end && Math.abs(ex * dz - ez * dx) < (p.width || 0.9) + e.d.r) hits.push([t, e]);
        }
        hits.sort((x, y) => x[0] - y[0]);
        hits.slice(0, p.pierce || 1).forEach(([, e], j) => {
          enemies.damage(e, p.dmg * k, { dx, dz, boom: p.shove, x: e.pos.x, y: e.pos.y + e.d.h * 0.6, z: e.pos.z });
          touch(e, p, k);
          if (p.leech) player.hp = Math.min(player.maxHp, player.hp + p.leech);
          if (p.boom && j === 0) G.explode(e.pos.x, 0.8, e.pos.z, p.boom[0], p.boom[1] * k, true);
        });
        if (p.boom && !hits.length) G.explode(eye[0] + dx * end, 0.8, eye[2] + dz * end, p.boom[0], p.boom[1] * k, true);
        fx.tracer([eye[0] + dx * 0.6, eye[1] - 0.25, eye[2] + dz * 0.6], [eye[0] + dx * end, eye[1] - 0.25, eye[2] + dz * end], p.color);
      }
      G.shake = Math.max(G.shake, Math.min(0.6, p.dmg / 1500));
    },
    nova(p, k, w) {
      const s = player.pos;
      pulse(s.x, s.z, p.r * w, p.dmg * k, p.stun, p.color, p.brittle);
      if (p.zone) zone(s.x, s.z, p.zone[3] * w, p.zone[1], p.zone[2] * k, p.zone[0]);
      if (p.heal) player.hp = Math.min(player.maxHp, player.hp + p.heal);
    },
    blast(p, k, w) {
      const at = target(p, w);
      G.explode(at.x, 0.8, at.z, p.R * w, p.dmg * k, true);
      if (p.stun || p.freeze) around(at.x, at.z, p.R * w, e => touch(e, p, k));
      if (p.color) fx.sprite('light_02', at.x, 1.2, at.z, { size: p.R, grow: p.R * 4, life: 0.3, add: true, color: p.color });
      if (p.zone) zone(at.x, at.z, p.zone[3] * w, p.zone[1], p.zone[2] * k, p.zone[0]);
    },
    // n explosions scattered over a circle, spread over t seconds.
    rain(p, k, w) {
      const at = target(p, w);
      for (let i = 0; i < p.n; i++) {
        const a = rand(6.28), d = Math.sqrt(Math.random()) * p.r * w, x = at.x + Math.cos(a) * d, z = at.z + Math.sin(a) * d;
        later(p.t * i / p.n, () => { G.explode(x, 0.8, z, p.R, p.dmg * k, true); if (p.freeze) around(x, z, p.R, e => touch(e, p, k)); });
      }
    },
    zone(p, k, w) {
      const at = target(p, w);
      zone(at.x, at.z, p.r * w, p.t * w, p.dps * k, p.kind, p.hold, p.heal);
    },
    // n patches in a circle of radius d round you (centre: one more in the middle).
    ring(p, k, w) {
      const s = player.pos;
      for (let i = 0; i < p.n; i++) zone(s.x + Math.cos(i / p.n * 6.283) * p.d * w, s.z + Math.sin(i / p.n * 6.283) * p.d * w, p.r, p.t * w, p.dps * k, p.kind, p.hold);
      if (p.centre) zone(s.x, s.z, p.r * 1.4, p.t * w, p.dps * k, p.kind, p.hold);
    },
    // An effect that stays on you for t seconds: a damaging field, speed, armour, healing, stronger or faster guns.
    aura(p, k, w) {
      let mesh = null;
      if (p.r) { mesh = new THREE.Mesh(DISC, ZONE[p.kind]); mesh.rotation.x = -Math.PI / 2; mesh.scale.setScalar(p.r * w); scene.add(mesh); }
      A.auras.push(Object.assign({ tick: 0, mesh }, p, { t: p.t * w, r: (p.r || 0) * w, dps: (p.dps || 0) * k, heal: (p.heal || 0) * k }));
    },
    dash(p, k, w) {
      const key = G.input.keys, sy = Math.sin(player.yaw), cy = Math.cos(player.yaw), seen = new Set();
      let mx = (key.KeyD ? 1 : 0) - (key.KeyA ? 1 : 0), mz = (key.KeyW ? 1 : 0) - (key.KeyS ? 1 : 0);
      if (!mx && !mz) mz = 1;
      const l = Math.hypot(mx, mz), dx = (cy * mx - sy * mz) / l, dz = (-sy * mx - cy * mz) / l, s = player.pos;
      stride(dx, dz, Math.round(p.steps * w), i => {
        fx.burst(s.x, 1, s.z, { n: 2, color: p.color || ZCOL[p.trail] || BOLT, speed: 1.5, life: 0.35, size: 0.1, grav: 0 });
        if (p.trail && i % 2 === 0) zone(s.x, s.z, 1.7, 3.5, 40 * k, p.trail);
        if (p.dmg) around(s.x, s.z, 1.5, e => { if (!seen.has(e)) { seen.add(e); enemies.damage(e, p.dmg * k, { dx, dz, boom: true, x: e.pos.x, y: e.d.h * 0.6, z: e.pos.z }); } });
      });
      if (p.end) pulse(s.x, s.z, p.end[0] * w, p.end[1] * k, p.end[2], p.color || BOLT);
      player.vel.x = dx * 8; player.vel.z = dz * 8;
      A.iframes = Math.max(A.iframes, 0.6);
      G.shake = Math.max(G.shake, 0.25);
    },
    blink(p, k, w) {
      const f = flat(), s = player.pos;
      fx.burst(s.x, 1, s.z, { n: 14, color: DARK, speed: 3, life: 0.4, size: 0.12, grav: 0 });
      stride(f.x, f.z, Math.round(p.range * w / 0.8));
      fx.burst(s.x, 1, s.z, { n: 14, color: DARK, speed: 3, life: 0.4, size: 0.12, grav: 0 });
      A.iframes = Math.max(A.iframes, 0.8); A.hidden = Math.max(A.hidden, 1.5 * k);
    },
    heal(p, k) {
      player.hp = Math.min(player.maxHp, player.hp + p.hp * k);
      if (p.armor) player.armor = Math.min(100, player.armor + p.armor * k);
      if (p.regen) { A.regen = p.regen * k; A.regenT = p.t; }
      if (p.shield) A.iframes = Math.max(A.iframes, p.shield);
    },
    turret(p, k, w, m) {
      const life = m ? Infinity : p.life * w;
      for (let i = 0; i < p.n; i++) sentry(i - (p.n - 1) / 2, life, p.dmg * k, p.rockets, p);
      cap(A.sentries, p, p.n * 2);
      if (p.bars) bars(p.bars, 600);
    },
    bars(p, k) { bars(p.n, p.hp * k); },
    mine() { weapons.mines = Math.min(weapons.maxMines, weapons.mines + 1); weapons.placeMine(); },
    // Drones. scout: circles you, one hard shot at long range. combat: circles you, a shotgun blast that hits
    // everything close to its target. hunter: flies off after the nearest of the dead and burns what is under it.
    drone(p, k, w, m) {
      for (let i = 0; i < (p.n || 1); i++) {
        const mesh = figure([[0.34, 0.12, 0.34, 0, 0, 0], [0.5, 0.02, 0.08, 0, 0.08, 0], [0.08, 0.02, 0.5, 0, 0.08, 0], [0.1, 0.05, 0.02, 0, -0.02, 0.18, p.type === 'hunter' ? HOT : EYE]], GUN);
        if (p.type !== 'scout') mesh.scale.setScalar(p.type === 'hunter' ? 1.5 : 1.25);
        A.drones.push({ src: p, type: p.type, ang: rand(6.283), t: m ? Infinity : p.life * w, cool: rand(p.rate || 0.2), rate: p.rate, dmg: p.dmg * k, range: p.range, blast: p.blast, x: player.pos.x, z: player.pos.z, goal: null, seek: 0, mesh });
      }
      cap(A.drones, p, p.cap);
    },
    // Walking machines (or hounds) that go to the nearest of the dead and hit everything round them.
    android(p, k, w, m) {
      const f = flat(), n = p.n || 1;
      for (let i = 0; i < n; i++) {
        const mesh = (!p.hound && mech()) || (p.hound
          ? figure([[0.36, 0.4, 1.0, 0, 0.55, 0], [0.26, 0.26, 0.34, 0, 0.75, 0.6], [0.1, 0.1, 0.04, 0, 0.8, 0.78, EYE], [0.1, 0.5, 0.1, 0.14, 0.25, 0.35], [0.1, 0.5, 0.1, -0.14, 0.25, 0.35], [0.1, 0.5, 0.1, 0.14, 0.25, -0.35], [0.1, 0.5, 0.1, -0.14, 0.25, -0.35]], GUN)
          : figure([[0.9, 1.1, 0.55, 0, 1.75, 0], [0.5, 0.45, 0.45, 0, 2.55, 0], [0.34, 0.1, 0.04, 0, 2.58, 0.24, EYE], [0.3, 1.1, 0.3, 0.62, 1.7, 0], [0.3, 1.1, 0.3, -0.62, 1.7, 0], [0.34, 1.2, 0.36, 0.24, 0.6, 0], [0.34, 1.2, 0.36, -0.24, 0.6, 0]], GUN));
        mesh.scale.setScalar(p.big || 1);
        A.bots.push({ src: p, x: player.pos.x + f.x * 2 + i - n / 2, z: player.pos.z + f.z * 2, t: m ? Infinity : p.life * w, dmg: p.dmg * k, r: p.r, speed: p.speed || 4.5, guns: (p.guns || 0) * k, cool: 0, shot: 0, seek: 0, goal: null, mesh });
      }
      cap(A.bots, p, n);
    },
    // Strikes from above on random enemies inside a circle, for t seconds. follow: the circle moves with you.
    storm(p, k, w) {
      const at = target(p, w);
      A.storms.push({ x: at.x, z: at.z, follow: p.follow, r: p.r * w, t: p.t * w, gap: p.gap, acc: 0, dmg: p.dmg * k, R: p.R, freeze: p.freeze, color: p.freeze ? ICE : p.follow ? LIGHT : BOLT });
    },
    pull(p, k, w) {
      const at = target(p, w), mesh = new THREE.Mesh(ICO, VOID);
      mesh.position.set(at.x, 1.2, at.z); scene.add(mesh);
      if (A.pull) scene.remove(A.pull.mesh);
      A.pull = { x: at.x, z: at.z, r: p.r * w, t: p.t, boom: p.boom * k, grind: (p.grind || 0) * k, tick: 0, mesh };
    },
    vanish(p, k, w) {
      A.hidden = Math.max(A.hidden, p.t * w);
      hideEnd = p.end ? [p.end[0], p.end[1] * k, p.end[2]] : null;
      if (p.boost) PRIM.aura({ t: p.t, boost: p.boost }, k, w);
      fx.sprite('blackSmoke12', player.pos.x, 1.2, player.pos.z, { size: 2, grow: 3, life: 1.2, opacity: 0.8 });
    },
    lure(p, k, w) {
      const at = target(p, w), mesh = new THREE.Mesh(BOX, EYE);
      mesh.scale.set(0.4, 1.7, 0.4); mesh.position.set(at.x, 0.85, at.z); scene.add(mesh);
      if (A.lure) scene.remove(A.lure.mesh);
      A.lure = { x: at.x, z: at.z, t: p.t, blast: p.blast * k, r: p.r * w, mesh };
    },
  };

  // One plain line saying what a skill does, written from its row.
  A.describe = ([, cd, kind, p]) => {
    const what = {
      bolt: () => `${p.n ? p.n + ' bolts' : 'A bolt'} for ${p.dmg}${p.pierce > 1 ? ', through ' + (p.pierce > 50 ? 'everything' : p.pierce) : ''}${p.boom ? ', exploding' : ''}${p.freeze ? ', freezing' : p.stun ? ', stunning' : p.burn ? ', burning' : ''}${p.leech ? ', healing you' : ''}`,
      nova: () => `A burst ${p.r} m round you for ${p.dmg}${p.stun ? `, stun ${p.stun} s` : ''}${p.heal ? ', healing you' : ''}`,
      blast: () => `An explosion ${p.R} m wide for ${p.dmg}${p.zone ? ', leaving ' + p.zone[0] : ''}${p.stun ? ', stunning' : ''}`,
      rain: () => `${p.n} explosions of ${p.dmg} over ${p.r} m`,
      zone: () => `${p.range ? 'Ground you point at' : 'Ground round you'}: ${p.kind}, ${p.r} m, ${p.t} s${p.heal ? ', heals you' : ''}`,
      ring: () => `A ring of ${p.kind} round you for ${p.t} s, ${p.dps} a second`,
      aura: () => `${p.t} s: ` + [p.r && `${p.kind} field ${p.r} m`, p.speed && `+${Math.round(p.speed * 100 - 100)}% speed`, p.guard && `${Math.round(100 - p.guard * 100)}% less damage`, p.boost && `x${p.boost} gun damage`, p.rapid && 'free ammo, faster fire', p.heal && `${p.heal} health a second`, p.leech && `${p.leech} health per kill`].filter(Boolean).join(', '),
      dash: () => `A dash${p.dmg ? ' through them for ' + p.dmg : ''}${p.trail ? ', leaving ' + p.trail : ''}${p.end ? ', ending in a burst' : ''}`,
      blink: () => `Step ${p.range} m ahead, unseen for a moment`,
      heal: () => [`Heal ${p.hp > 500 ? 'fully' : p.hp}`, p.armor && `+${p.armor} armour`, p.regen && `${p.regen} a second for ${p.t} s`, p.shield && `${p.shield} s untouchable`].filter(Boolean).join(', '),
      turret: () => `${p.n > 1 ? p.n + ' turrets' : 'A turret'} for ${p.life} s, ${p.dmg} a shot${p.rockets ? ', with rockets' : ''}`,
      bars: () => `${p.n} barricades in front of you`,
      mine: () => 'A mine at your feet',
      drone: () => ({ scout: `A scout drone (two at most): ${p.dmg} a shot out to ${p.range} m, slowly`, combat: `A shotgun drone (two at most): ${p.dmg} to everything near its target`, hunter: `${p.n} flame drones that fly out and hunt, burning what is under them` }[p.type]) + ` for ${p.life} s`,
      android: () => `${p.hound ? (p.n || 1) + ' hounds' : 'An android'} for ${p.life} s, ${p.dmg} a hit${p.guns ? ', armed' : ''}`,
      storm: () => `Strikes of ${p.dmg} ${p.follow ? 'all round you' : 'where you point'} for ${p.t} s`,
      pull: () => `A hole that drags them in for ${p.t} s, then ${p.boom}`,
      vanish: () => `Unseen for ${p.t} s${p.end ? ', ending in a burst' : ''}`,
      lure: () => `A decoy that draws them for ${p.t} s, then ${p.blast}`,
    }[kind]();
    return `${what}. ${cd === ULT ? ULT + ' kills' : cd + ' s'}`;
  };

  // ---- run state -----------------------------------------------------------------

  A.init = sc => { scene = sc; };
  // Fire from a weapon (burning pellets): a small patch where it lands.
  G.ignite = (x, z) => { if (A.zones.length < 60) zone(x, z, 1.6, 4, 35, 'fire'); };

  A.reset = () => {
    for (const list of [A.zones, A.sentries, A.orbs, A.auras, A.drones, A.bots]) for (const o of list) if (o.mesh) scene.remove(o.mesh);
    if (A.lure) scene.remove(A.lure.mesh);
    if (A.pull) scene.remove(A.pull.mesh);
    Object.assign(A, {
      cd: { 1: 0, 2: 0, 3: 0 }, ult: 0, own: new Set(), spent: 0, inf: 0, sp: 0, xp: 0, need: 10, level: 1,
      pw: { 1: 1, 2: 1, 3: 1, 4: 1 }, max: {}, power: 1, reach: 1, cdTree: 1, ultGain: 1, xpGain: 1, mend: 0,
      speed: 1, guard: 1, boost: 1, tough: 1, leech: 0, over: 0, iframes: 0, hidden: 0, lure: null, pull: null, regen: 0, regenT: 0,
      zones: [], sentries: [], queue: [], orbs: [], auras: [], drones: [], bots: [], storms: [],
    });
    hideEnd = null;
  };

  // Choose the operator and subclass for the run (names that do not exist fall back to the first).
  A.choose = (op, sub) => {
    A.op = OPS[op] ? op : 'pyro';
    A.sub = OPS[A.op].subs[sub] ? sub : Object.keys(OPS[A.op].subs)[0];
    A.shatter = A.op === 'frost';
  };

  // XP from a kill (stronger waves pay more). A full bar is a skill point; the next bar is 1.2 times as long.
  A.onKill = e => {
    A.ult = Math.min(A.ultCost(), A.ult + (e.d.boss ? 20 : 1) * A.ultGain);
    if (A.leech) player.hp = Math.min(player.maxHp, player.hp + A.leech);
    A.xp += Math.max(4, Math.sqrt(e.d.score || 10) * 3) * (G.wave.str || 1) * A.xpGain;
    let ups = 0;
    while (A.xp >= A.need) { A.xp -= A.need; A.need = Math.round(A.need * 1.2); A.level++; A.sp++; ups++; }
    if (ups) { hud.feed(`LEVEL ${A.level}  ·  ${A.sp} skill point${A.sp > 1 ? 's' : ''}: press L`, 'good'); audio.pickup(); }
  };

  // A node's name and text for this subclass (the skill nodes carry the skill's own name).
  A.nodeInfo = node => {
    const e = EFF[node.eff], m = /^[sS]([1-4])$/.exec(node.eff);
    return { name: m ? A.def(+m[1])[0] + (node.eff[0] === 'S' ? ': mastery' : ': power') : e[0], text: e[1], sign: e[3] };
  };
  A.unlocked = slot => A.spent >= slot * UNLOCK;
  // Can this node take a point now? Its lower nodes must be owned; the last node needs all fifty others.
  A.open = node => (node.id === 50 ? A.own.size >= 50 : !A.own.has(node.id) && node.needs.every(n => A.own.has(n)));
  // Spend a skill point on a node (by id). False when it cannot be bought.
  A.buy = id => {
    const node = TREE[id];
    if (!node || A.sp <= 0 || !A.open(node)) return false;
    const before = [1, 2, 3, 4].filter(A.unlocked).length;
    A.sp--; A.spent++; A.own.add(id);
    EFF[node.eff][2]();
    const now = [1, 2, 3, 4].filter(A.unlocked).length;
    if (now > before) hud.banner(A.def(now)[0].toUpperCase(), `Skill ${now} unlocked: ${A.describe(A.def(now))}`);
    return true;
  };

  A.cast = slot => {
    slot = { q: 1, e: 2, x: 4 }[slot] || +slot;   // the old letters still work for callers that use them
    if (G.state !== 'playing' || player.dead || !A.def(slot)) return false;
    if (!A.unlocked(slot)) { hud.feed(`SKILL ${slot} UNLOCKS AT ${slot * UNLOCK} POINTS SPENT (${A.spent})`, 'head'); return false; }
    const [name, cd, kind, p] = A.def(slot);
    if (slot === 4) {
      if (A.ult < A.ultCost()) { audio.empty(); return false; }
      A.ult = 0;
    } else {
      if (A.cd[slot] > 0) { audio.empty(); return false; }
      A.cd[slot] = cd * A.cdMult * A.cdTree;
    }
    // Strength: the tree's skill power, this skill's own node, and the last node's half percents. Reach likewise.
    PRIM[kind](p, A.power * A.pw[slot] * (1 + 0.005 * A.inf), A.reach * (A.max[slot] ? 1.25 : 1), !!A.max[slot]);
    audio.ability(slot === 4);
    hud.feed(name.toUpperCase(), 'good');
    return true;
  };

  A.update = dt => {
    const p = player, s = p.pos;
    for (const k of [1, 2, 3]) A.cd[k] = Math.max(0, A.cd[k] - dt);
    A.iframes = Math.max(0, A.iframes - dt);
    if (A.regenT > 0) { A.regenT -= dt; p.hp = Math.min(p.maxHp, p.hp + A.regen * dt); }
    if (A.mend && !p.dead) p.hp = Math.min(p.maxHp, p.hp + A.mend * dt);
    const was = A.hidden > 0;
    A.hidden = Math.max(0, A.hidden - dt);
    if (was && A.hidden <= 0 && hideEnd) { pulse(s.x, s.z, hideEnd[0], hideEnd[1], hideEnd[2], DARK); hideEnd = null; }   // step out of the dark with a bang

    // Auras: fold what is running into the multipliers the rest of the game reads.
    A.speed = A.guard = A.boost = 1; A.over = A.leech = 0;
    for (let i = A.auras.length - 1; i >= 0; i--) {
      const a = A.auras[i];
      a.t -= dt; a.tick -= dt;
      if (a.t <= 0) { if (a.mesh) scene.remove(a.mesh); A.auras.splice(i, 1); continue; }
      A.speed *= a.speed || 1; A.guard *= a.guard || 1; A.boost = Math.max(A.boost, a.boost || 1); A.leech += a.leech || 0;
      if (a.rapid) A.over = Math.max(A.over, a.t);
      if (a.heal) p.hp = Math.min(p.maxHp, p.hp + a.heal * dt);
      if (a.mesh) { a.mesh.position.set(s.x, 0.06, s.z); a.mesh.scale.setScalar(a.r * (0.94 + Math.random() * 0.1)); }
      if (a.r && a.tick <= 0) {
        a.tick = 0.35;
        around(s.x, s.z, a.r, e => { enemies.damage(e, a.dps * 0.35, {}); if (a.kind === 'shock' && !e.d.boss && !e.dead) e.stag = Math.max(e.stag || 0, 0.3); });
      }
    }

    if (A.lure) {   // the decoy beeps, then blows up in the crowd it gathered
      const l = A.lure;
      l.t -= dt; l.mesh.rotation.y += dt * 4;
      if (l.t <= 0) { scene.remove(l.mesh); A.lure = null; G.explode(l.x, 0.8, l.z, l.r, l.blast, true); }
    }
    if (A.pull) {
      const q = A.pull;
      q.t -= dt; q.tick -= dt;
      q.mesh.scale.setScalar(0.6 + Math.max(0, 3.5 - q.t) * 0.35); q.mesh.rotation.y += dt * 9;
      around(q.x, q.z, q.r, e => { if (!e.inst && !e.d.boss) { const d = Math.hypot(q.x - e.pos.x, q.z - e.pos.z) || 1; e.vx += (q.x - e.pos.x) / d * 30 * dt; e.vz += (q.z - e.pos.z) / d * 30 * dt; } });   // the horde is pulled by its own update
      if (q.grind && q.tick <= 0) { q.tick = 0.35; around(q.x, q.z, q.r * 0.4, e => enemies.damage(e, q.grind * 0.35, {})); }
      if (q.t <= 0) { scene.remove(q.mesh); A.pull = null; if (q.boom) G.explode(q.x, 1, q.z, 9, q.boom, true); }
    }

    for (let i = A.storms.length - 1; i >= 0; i--) {
      const st = A.storms[i];
      st.t -= dt; st.acc += dt;
      if (st.t <= 0) { A.storms.splice(i, 1); continue; }
      if (st.follow) { st.x = s.x; st.z = s.z; }
      while (st.acc >= st.gap) {
        st.acc -= st.gap;
        const near = enemies.list.filter(e => !e.dead && Math.hypot(e.pos.x - st.x, e.pos.z - st.z) < st.r);
        if (!near.length) break;
        const e = pick(near);
        fx.tracer([e.pos.x + rand(-1, 1), Math.min(level.ceil, 18), e.pos.z + rand(-1, 1)], [e.pos.x, 0.5, e.pos.z], st.color);
        G.explode(e.pos.x, 0.6, e.pos.z, st.R, st.dmg, true);
        if (st.freeze && !e.dead && !e.d.boss) { e.stag = Math.max(e.stag || 0, st.freeze); e.frozen = Math.max(e.frozen || 0, st.freeze); }
      }
    }

    for (let i = A.drones.length - 1; i >= 0; i--) {
      const d = A.drones[i];
      d.t -= dt; d.cool -= dt; d.ang += dt * 1.6;
      if (d.t <= 0) { scene.remove(d.mesh); A.drones.splice(i, 1); continue; }
      const y = s.y + 2.3 + Math.sin(d.ang * 3) * 0.15;
      if (d.type === 'hunter') {   // flies to the nearest of the dead and hangs over it, burning
        d.seek -= dt;
        if (d.seek <= 0 || !d.goal || d.goal.dead) { d.seek = 0.4; d.goal = null; let bd = 60; around(d.x, d.z, 60, (e, dist) => { if (dist < bd) { bd = dist; d.goal = e; } }); }
        const tx = d.goal ? d.goal.pos.x : s.x + Math.cos(d.ang) * 3, tz = d.goal ? d.goal.pos.z : s.z + Math.sin(d.ang) * 3, dx = tx - d.x, dz = tz - d.z, dist = Math.hypot(dx, dz) || 1;
        if (dist > 1) { d.x += dx / dist * 13 * dt; d.z += dz / dist * 13 * dt; }
        d.mesh.position.set(d.x, y, d.z); d.mesh.rotation.y = Math.atan2(dx, dz);
        if (d.cool <= 0 && d.goal && dist < 4) {
          d.cool = 0.25;
          around(d.x, d.z, d.range, e => enemies.damage(e, d.dmg * 0.25, {}));
          fx.sprite(Math.random() < 0.5 ? 'flame_03' : 'fire_01', d.x + rand(-1.5, 1.5), 1, d.z + rand(-1.5, 1.5), { size: 1.6, grow: 1.4, life: 0.45, rise: 1.2, add: true, color: 0xffb060 });
          audio.flame();
        }
        continue;
      }
      const x = s.x + Math.cos(d.ang) * 1.7, z = s.z + Math.sin(d.ang) * 1.7;
      d.mesh.position.set(x, y, z); d.mesh.rotation.y = -d.ang;
      if (d.cool > 0) continue;
      let best = null, bd = d.range;
      around(x, z, d.range, (e, dist) => { if (dist < bd) { bd = dist; best = e; } });
      if (!best) { d.cool = 0.2; continue; }
      d.cool = d.rate;
      const to = [best.pos.x, best.pos.y + best.d.h * 0.6, best.pos.z];
      fx.tracer([x, y, z], to, d.type === 'scout' ? 0x9adcff : 0xffe2a0);
      audio.sentry({ x, z });
      if (d.blast) { around(to[0], to[2], d.blast, e => enemies.damage(e, d.dmg, { dx: e.pos.x - x, dz: e.pos.z - z, boom: true })); fx.burst(to[0], 1, to[2], { n: 8, color: 0xffd080, speed: 5, life: 0.25, size: 0.07 }); }   // a shotgun blast
      else enemies.damage(best, d.dmg, { dx: to[0] - x, dz: to[2] - z, x: to[0], y: to[1], z: to[2] });
    }

    for (let i = A.bots.length - 1; i >= 0; i--) {
      const b = A.bots[i];
      b.t -= dt; b.cool -= dt; b.shot -= dt; b.seek -= dt;
      if (b.t <= 0) { scene.remove(b.mesh); A.bots.splice(i, 1); fx.burst(b.x, 1, b.z, { n: 12, color: 0x555555, speed: 3, life: 0.5, size: 0.14 }); continue; }
      if (b.seek <= 0 || !b.goal || b.goal.dead) {   // pick the nearest of the dead a few times a second
        b.seek = 0.3; b.goal = null;
        let bd = 40;
        around(b.x, b.z, 40, (e, dist) => { if (dist < bd) { bd = dist; b.goal = e; } });
      }
      const g = b.goal, tx = g ? g.pos.x : s.x + 2, tz = g ? g.pos.z : s.z + 2, dx = tx - b.x, dz = tz - b.z, dist = Math.hypot(dx, dz) || 1;
      if (dist > (g ? b.r * 0.6 : 2)) {
        const pos = { x: b.x + dx / dist * b.speed * dt, y: 0, z: b.z + dz / dist * b.speed * dt };
        level.resolve(pos, 0.5, 1.8);
        b.x = pos.x; b.z = pos.z;
      }
      b.mesh.position.set(b.x, Math.abs(Math.sin(G.time * 9)) * 0.06, b.z); b.mesh.rotation.y = Math.atan2(dx, dz);
      const u = b.mesh.userData;
      if (u.mixer) {   // the mech model: run to them, punch when in reach
        const want = b.cool > 0.25 ? 'Punch' : dist > (g ? b.r * 0.6 : 2) ? 'Run' : 'Idle';
        if (u.now !== want && u.acts[want]) { if (u.acts[u.now]) u.acts[u.now].fadeOut(0.15); u.acts[want].reset().fadeIn(0.15).play(); u.now = want; }
        u.mixer.update(dt);
      }
      if (g && dist < b.r && b.cool <= 0) {   // a blow that lands on everything in reach
        b.cool = 0.6;
        around(b.x, b.z, b.r, e => enemies.damage(e, b.dmg, { dx: e.pos.x - b.x, dz: e.pos.z - b.z, boom: true }));
        fx.burst(b.x, 1, b.z, { n: 8, color: STEEL, speed: 5, life: 0.3, size: 0.12, grav: 0 });
        audio.thud({ x: b.x, z: b.z });
      }
      if (g && b.guns && b.shot <= 0 && dist < 24) {
        b.shot = 0.2;
        const to = [g.pos.x, g.pos.y + g.d.h * 0.6, g.pos.z];
        fx.tracer([b.x, 2, b.z], to, 0xffe2a0);
        enemies.damage(g, b.guns, { dx, dz, x: to[0], y: to[1], z: to[2] });
      }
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
      if (Math.random() < dt * 9) {   // flames, frost or sparks standing in the zone
        const sx = z.x + rand(-z.r, z.r) * 0.7, sz = z.z + rand(-z.r, z.r) * 0.7;
        if (z.kind === 'fire') fx.sprite(Math.random() < 0.5 ? 'flame_03' : 'fire_01', sx, 0.7, sz, { size: 1.3, grow: 0.8, life: 0.55, rise: 1.6, add: true, color: 0xffb060 });
        else if (z.kind === 'shock') fx.sprite('spark_04', sx, 0.9, sz, { size: 1.5, life: 0.2, add: true, color: 0x9adcff });
        else if (z.kind === 'toxic') fx.sprite('smoke_05', sx, 0.9, sz, { size: 1.6, grow: 1.2, life: 0.9, rise: 0.6, color: 0x7cff4a, opacity: 0.55 });
        else if (z.kind === 'rift') fx.sprite('twirl_02', sx, 0.9, sz, { size: 1.4, grow: 0.5, life: 0.6, add: true, color: DARK, spin: 5 });
        else if (z.kind === 'light') fx.sprite('flare_01', sx, 1, sz, { size: 1.3, grow: 0.8, life: 0.45, rise: 1, add: true, color: LIGHT });
        else fx.sprite('star_06', sx, 0.6, sz, { size: 0.9, grow: 0.6, life: 0.5, rise: 0.5, add: true, color: ZCOL[z.kind] });
      }
      if (z.heal && Math.hypot(s.x - z.x, s.z - z.z) < z.r) p.hp = Math.min(p.maxHp, p.hp + z.heal * dt);
      if (z.tick > 0) continue;
      z.tick = 0.35;   // act in ticks, not every frame
      const holds = z.hold || z.kind === 'ice' || z.kind === 'rift';
      around(z.x, z.z, z.r, e => {
        if (z.dps) enemies.damage(e, z.dps * 0.35, {});
        if (!e.d.boss && !e.dead && (holds || z.kind === 'shock')) e.stag = Math.max(e.stag || 0, z.kind === 'shock' ? 0.5 : 0.28);   // shock stuns; the holding kinds slow to a crawl
      });
    }

    for (let i = A.sentries.length - 1; i >= 0; i--) {
      const t = A.sentries[i];
      t.t -= dt; t.cool -= dt; t.rocketT -= dt;
      if (t.t <= 0) { scene.remove(t.mesh); A.sentries.splice(i, 1); fx.burst(t.x, 0.6, t.z, { n: 10, color: 0x555555, speed: 3, life: 0.5, size: 0.12 }); continue; }
      if (t.cool > 0) continue;
      t.cool = 0.11;
      let best = null, bd = 22;
      around(t.x, t.z, 22, (e, d) => { if (d < bd) { bd = d; best = e; } });
      if (!best) continue;
      const from = [t.x, 0.92, t.z], to = [best.pos.x, best.pos.y + best.d.h * 0.6, best.pos.z];
      t.mesh.rotation.y = Math.atan2(to[0] - from[0], to[2] - from[2]);
      if (!level.los(from, to)) continue;
      fx.tracer(from, to, 0xffe2a0);
      audio.sentry({ x: t.x, z: t.z });
      if (t.rockets && t.rocketT <= 0 && bd > 5) { t.rocketT = 2.5; fx.tracer(from, to, 0xff8a2a); G.explode(to[0], 0.6, to[2], 4, 150, true); }
      enemies.damage(best, t.dmg, { dx: to[0] - from[0], dz: to[2] - from[2], x: to[0], y: to[1], z: to[2] });
    }
  };

  return A;
})();

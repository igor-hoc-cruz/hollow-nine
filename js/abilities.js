'use strict';
// Operators: ten of them, three subclasses each, four skills per subclass on keys 1 to 4.
// Skill 1 is light and quick, 2 hits hard on a longer cooldown, 3 is support, 4 is the ultimate (charged by kills).
// Every skill is one row of data, [name, cooldown, primitive, parameters], run by a primitive further down.
// XP from kills fills a bar; each time it fills you get a skill point for the tree (L) and the next bar is 1.2x longer.
// Every subclass has its own tree of 51 nodes, and its modifier nodes change what that subclass's four skills do.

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
  // 51 nodes, grown for each subclass from its own name (so a subclass always gets the same tree): a root, three
  // branches whose trunks and twigs differ in length and place, a crown where the trunks meet (49) and a last node
  // that takes points for ever (50). A node needs the nodes in its `needs`; the last one needs all fifty others.
  // Besides the general nodes, a tree holds for each of the four skills a power node, a mastery node and four
  // modifiers picked from the table of that skill's kind (MODS). Skills come with points spent: 10, 20, 30 and 40.
  // An effect is [name, what it says, what it does, the sign drawn on its node, its picture in assets/icons].
  const EFF = {
    hp: ['Vitality', '+10 maximum health', () => { player.maxHp += 10; player.hp += 10; }, '+', 'suit_hearts'],
    armor: ['Plating', '+10 maximum armour', () => { player.maxArmor += 10; player.armor += 10; }, '▣', 'shield'],
    tough: ['Hardened', '3% less damage taken', () => { A.tough *= 0.97; }, '◆', 'dice_shield'],
    regen: ['Mending', '+0.5 health a second, always', () => { A.mend += 0.5; }, '✚', 'flask_full'],
    cash: ['Scavenger', '+8% money from kills', () => { G.mods.cash *= 1.08; }, '$', 'dollar'],
    xp: ['Quick Study', '+6% XP from kills', () => { A.xpGain *= 1.06; }, '★', 'book_open'],
    loot: ['Forager', '+10% loot from the dead, and pickups give 10% more', () => { G.mods.loot *= 1.1; }, '⬡', 'tokens_stack'],
    speed: ['Fleet Foot', '+3% movement speed', () => { G.mods.speed *= 1.03; }, '»', 'fastForward'],
    cd: ['Tempo', 'Skills recharge 4% faster', () => { A.cdTree *= 0.96; }, '↻', 'hourglass'],
    reach: ['Reach', 'Skills reach 6% further and last 6% longer', () => { A.reach *= 1.06; }, '↔', 'arrow_cross'],
    ammo: ['Deep Pockets', '+10% reserve ammunition for every weapon', () => weapons.pockets(1.1), '▤', 'pouch'],
    ult: ['Momentum', 'The ultimate charges 10% faster', () => { A.ultGain *= 1.1; }, '⚡', 'crown_a'],
    wdmg: ['Deadeye', '+4% weapon damage', () => { G.mods.dmg *= 1.04; }, '✦', 'target'],
    spow: ['Attunement', '+5% skill power', () => { A.power *= 1.05; }, '✧', 'fire'],
    reload: ['Quick Hands', '8% faster reload', () => { G.mods.reload *= 0.92; }, '⟳', 'arrow_clockwise'],
    mag: ['Long Magazines', '+8% magazine size, from the next reload', () => { G.mods.mag *= 1.08; }, '▥', 'resource_iron'],
    melee: ['Butcher', '+15% blade and shove damage', () => { G.mods.melee *= 1.15; }, '⚔', 'sword'],
    aim: ['Steady', '10% tighter spread and recoil', () => { G.mods.spread *= 0.9; }, '◎', 'card_target'],
    root: ['Recruit', '+10 maximum health. Every branch starts here.', () => { player.maxHp += 10; player.hp += 10; }, '●', 'character'],
    apex: ['Apex', '+10% weapon damage and skill power. Needs the top of all three branches.', () => { G.mods.dmg *= 1.1; A.power *= 1.1; }, '▲', 'award'],
    // The last node: it never fills.
    inf: ['Ascension', 'Takes points for ever. Each: +1% maximum health, armour and ammunition, +0.5% weapon damage and skill power (healing, shields and buffs included). Needs every other node.',
      () => { player.maxHp *= 1.01; player.hp *= 1.01; player.maxArmor *= 1.01; weapons.pockets(1.01); G.mods.dmg *= 1.005; A.inf++; }, '∞', 'tag_infinite'],
  };

  // Skill modifiers, by the kind of skill: [key, picture, title, what it says (after the skill's name), what it sets, when it fits].
  // What it sets goes into A.mod[slot], which that skill's primitive reads on every cast. The text may be a function of
  // the skill's parameters; so may the last entry, which leaves a modifier out for skills it would do nothing for.
  const GROUND = { [FIRE]: 'fire', [BOLT]: 'shock', [ICE]: 'ice', [TOX]: 'toxic', [LIGHT]: 'light', [DARK]: 'rift' };   // what a skill of that colour leaves on the ground
  const SAYS = { fire: 'burning ground', shock: 'crackling ground that stuns', ice: 'freezing ground that holds them', toxic: 'poisoned ground', light: 'searing ground', rift: 'warped ground that holds them' };
  const ground = p => GROUND[p.color] || (p.freeze ? 'ice' : 'fire');
  const deeper = p => Math.max(3, Math.round((p.pierce || 1) / 2));
  const LONG = (f, text) => ['long', 'hourglass', 'Lasting', text || `lasts ${Math.round(f * 100 - 100)}% longer`, m => { m.dur = f; }];
  const HASTE = ['haste', 'spinner', 'Tempo', (p, row) => (row[1] === ULT ? 'needs 15% fewer kills to charge' : 'recharges 15% faster'), m => { m.cd = 0.85; }];
  const MODS = {
    bolt: [
      ['split', 'bow', 'Split', 'fires two more bolts, one on either side, for half damage', m => { m.n = 2; }],
      ['pierce', 'arrow_right', 'Impale', p => `goes through ${deeper(p)} more enemies`, (m, p) => { m.pierce = deeper(p); }, p => (p.pierce || 1) < 50],
      ['payload', 'exploding', 'Payload', 'explodes on the first enemy it hits: 3 m, 40% of its damage', (m, p) => { m.boom = [3, p.dmg * 0.4]; }, p => !p.boom],
      ['crater', 'exploding', 'Crater', 'explodes 40% wider', m => { m.area = 1.4; }, p => p.boom],
      ['broad', 'zoomIn', 'Broad', 'is 40% wider and reaches 25% further', m => { m.wide = 1; }],
      ['daze', 'hand', 'Daze', 'stuns what it hits for 0.8 s', m => { m.stun = 0.8; }, p => !p.stun && !p.freeze],
      ['grip', 'hand', 'Grip', p => `${p.freeze ? 'freezes' : 'stuns'} half as long again`, m => { m.ctl = 1.5; }, p => p.stun || p.freeze],
      ['scorch', 'fire', 'Scorch', 'leaves fire under what it hits for 3 s', m => { m.burn = 3; }, p => !p.burn && !p.freeze],
      ['drain', 'suit_hearts', 'Drain', 'heals you 3 for every enemy it hits', m => { m.leech = 3; }],
      ['opener', 'target', 'Opener', 'does 60% more damage to the first enemy it hits', m => { m.first = 1.6; }]],
    nova: [
      ['wide', 'zoomIn', 'Wide', 'reaches 30% further', m => { m.area = 1.3; }],
      ['echo', 'arrow_clockwise', 'Echo', 'pulses a second time 0.6 s later for half damage', m => { m.echo = 0.5; }],
      ['ground', 'campfire', 'Scar', p => `leaves ${SAYS[GROUND[p.color]]} for 4 s`, (m, p) => { m.ground = GROUND[p.color]; }, p => !p.zone && GROUND[p.color]],
      ['linger', 'campfire', 'Linger', 'leaves ground that lasts 50% longer and bites 30% harder', m => { m.gdur = 1.5; m.gpow = 1.3; }, p => p.zone],
      ['stun', 'hand', 'Stagger', p => (p.stun ? 'stuns for 1 s longer' : 'stuns for 1 s'), m => { m.stun = 1; }],
      ['siphon', 'suit_hearts', 'Siphon', 'heals you 2 for every enemy it catches, up to 30', m => { m.leech = 2; }]],
    blast: [
      ['wide', 'zoomIn', 'Wide', 'explodes 30% wider', m => { m.area = 1.3; }],
      ['echo', 'arrow_clockwise', 'Aftershock', 'explodes again half a second later for half damage', m => { m.echo = 0.5; }],
      ['cluster', 'tokens_stack', 'Cluster', 'throws out three small bombs round it, 30% damage each', m => { m.n = 3; }],
      ['ground', 'campfire', 'Scar', p => `leaves ${SAYS[ground(p)]} for 4 s`, (m, p) => { m.ground = ground(p); }, p => !p.zone && p.color !== STEEL],
      ['linger', 'campfire', 'Linger', 'leaves ground that lasts 50% longer and bites 30% harder', m => { m.gdur = 1.5; m.gpow = 1.3; }, p => p.zone],
      ['far', 'arrow_cross', 'Long Throw', 'can be thrown 40% further', m => { m.range = 1.4; }, p => p.range],
      ['stun', 'hand', 'Concuss', p => (p.freeze ? 'freezes half as long again' : p.stun ? 'stuns half as long again' : 'stuns for 1.2 s'), (m, p) => { if (p.stun || p.freeze) m.ctl = 1.5; else m.stun = 1.2; }]],
    rain: [
      ['more', 'tokens_stack', 'Payload', 'drops 30% more explosions', m => { m.more = 1.3; }],
      ['wide', 'zoomIn', 'Wide', 'drops explosions 25% wider', m => { m.area = 1.25; }],
      ['fast', 'fastForward', 'Salvo', 'lands in half the time', m => { m.fast = 0.5; }],
      ['ground', 'campfire', 'Scar', p => `leaves ${SAYS[ground(p)]} for 4 s under every fourth explosion`, (m, p) => { m.ground = ground(p); }],
      ['stun', 'hand', 'Concuss', p => (p.freeze ? 'freezes half as long again' : 'stuns for 1 s with every explosion'), (m, p) => { if (p.freeze) m.ctl = 1.5; else m.stun = 1; }],
      ['heavy', 'dice_sword', 'Heavy', 'does 20% more damage with every explosion', m => { m.pow = 1.2; }]],
    zone: [
      LONG(1.4),
      ['wide', 'zoomIn', 'Wide', 'is 30% wider', m => { m.area = 1.3; }],
      ['strong', 'dice_sword', 'Potent', 'does 40% more damage a second', m => { m.pow = 1.4; }],
      ['hold', 'hand', 'Mire', 'also slows those inside to a crawl', m => { m.hold = true; }, p => !p.hold && p.kind !== 'ice' && p.kind !== 'rift' && p.kind !== 'shock'],
      ['twin', 'hexagon', 'Twin', 'lays a second, smaller patch just beyond the first', m => { m.twin = 1; }],
      ['haven', 'suit_hearts', 'Haven', 'heals you 4 a second while you stand in it', m => { m.heal = 4; }, p => !p.heal],
      ['pop', 'exploding', 'Rupture', 'bursts when it ends, for three seconds of its damage', m => { m.pop = 3; }]],
    ring: [
      LONG(1.4),
      ['wide', 'zoomIn', 'Wide', 'is made of patches 30% wider', m => { m.area = 1.3; }],
      ['strong', 'dice_sword', 'Potent', 'does 40% more damage a second', m => { m.pow = 1.4; }],
      ['more', 'tokens_stack', 'Dense', 'has 40% more patches', m => { m.more = 1.4; }],
      ['heart', 'hexagon_in', 'Heart', 'adds a large patch in the middle', m => { m.centre = true; }, p => !p.centre],
      ['hold', 'hand', 'Mire', 'also slows those inside to a crawl', m => { m.hold = true; }, p => !p.hold && p.kind !== 'ice' && p.kind !== 'rift' && p.kind !== 'shock'],
      ['outer', 'arrow_cross', 'Outer Ring', 'adds a second, wider ring of half as many patches', m => { m.outer = 1; }]],
    aura: [
      LONG(1.35),
      ['wide', 'zoomIn', 'Wide', 'has a field 30% wider', m => { m.area = 1.3; }, p => p.r],
      ['strong', 'dice_sword', 'Potent', 'has a field that does 40% more damage', m => { m.pow = 1.4; }, p => p.dps],
      ['mire', 'hand', 'Mire', 'has a field that also slows whatever it touches', m => { m.slow = true; }, p => p.r && p.kind !== 'shock'],
      ['guard', 'shield', 'Guard', p => (p.guard ? 'blocks a further 15% of the damage you take' : 'also blocks 20% of the damage you take'), (m, p) => { m.guard = p.guard ? 0.85 : 0.8; }],
      ['swift', 'fastForward', 'Swift', p => (p.speed ? 'makes you 15% faster still' : 'also makes you 15% faster'), m => { m.speed = 1.15; }],
      ['mend', 'suit_hearts', 'Mend', p => (p.heal ? 'heals 50% more' : 'also heals you 3 a second'), (m, p) => { if (p.heal) m.healx = 1.5; else m.heal = 3; }],
      ['leech', 'flask_full', 'Leech', 'also heals you 2 for every kill while it runs', m => { m.leech = 2; }],
      ['edge', 'card_target', 'Edge', p => (p.boost ? 'makes your guns hit 20% harder still' : 'also makes your guns hit 25% harder'), (m, p) => { m.boost = p.boost ? 1.2 : 1.25; }]],
    dash: [
      ['charge', 'arrow_reserve', 'Second Wind', 'can be used twice before it recharges', (m, p, n) => { m.charges = 1; A.stock[n] = 1; }, (p, row) => row[1] !== ULT],
      ['wake', 'fire', 'Wake', p => `leaves ${SAYS[GROUND[p.color] || 'rift']} behind you`, (m, p) => { m.trail = GROUND[p.color] || 'rift'; }, p => !p.trail],
      ['wakex', 'fire', 'Deep Wake', 'leaves a trail that lasts 60% longer and bites 50% harder', m => { m.tdur = 1.6; m.tpow = 1.5; }, p => p.trail],
      ['brace', 'shield', 'Brace', 'leaves you taking half damage for 2 s', m => { m.shield = 2; }],
      ['stride', 'arrow_cross', 'Long Stride', 'carries you 30% further', m => { m.long = 1.3; }],
      ['cut', 'dice_sword', 'Cutting', 'does 50% more damage to those you pass through', m => { m.pow = 1.5; }, p => p.dmg],
      ['impact', 'exploding', 'Impact', p => (p.end ? 'ends in a burst 30% wider and 40% stronger' : 'ends in a burst: 4 m, 120 damage, 1 s stun'), (m, p) => { if (p.end) { m.earea = 1.3; m.epow = 1.4; } else m.end = [4, 120, 1]; }]],
    blink: [
      ['charge', 'arrow_reserve', 'Second Wind', 'can be used twice before it recharges', (m, p, n) => { m.charges = 1; A.stock[n] = 1; }, (p, row) => row[1] !== ULT],
      ['stride', 'arrow_cross', 'Long Stride', 'carries you 40% further', m => { m.long = 1.4; }],
      ['brace', 'shield', 'Brace', 'leaves you taking half damage for 2 s', m => { m.shield = 2; }],
      ['arrival', 'exploding', 'Arrival', 'bursts where you land: 5 m, 150 damage, 1 s stun', m => { m.burst = 1; }],
      ['image', 'hexagon_in', 'Afterimage', 'leaves a rift where you stood that holds them for 5 s', m => { m.rift = 1; }],
      ['unseen', 'hand', 'Unseen', 'keeps you unseen twice as long', m => { m.hide = 2; }]],
    heal: [
      ['dose', 'suit_hearts', 'Strong Dose', 'heals 35% more', m => { m.pow = 1.35; }, p => p.hp < 500],
      ['drip', 'flask_full', 'Drip', p => (p.regen ? 'keeps mending half as long again' : 'then mends 5 a second for 6 s'), (m, p) => { if (p.regen) m.rdur = 1.5; else m.regen = 5; }],
      ['plates', 'resource_iron', 'Plates', p => (p.armor ? 'gives 50% more armour' : 'also gives 25 armour'), (m, p) => { if (p.armor) m.armx = 1.5; else m.armor = 25; }],
      ['reprieve', 'shield', 'Reprieve', 'makes you untouchable for 1.5 s', m => { m.shield = 1.5; }, p => !p.shield],
      ['clear', 'exploding', 'Clear Out', 'throws back what is round you and stuns it for 1.5 s', m => { m.burst = 1; }]],
    turret: [
      ['extra', 'structure_tower', 'Extra Gun', 'sets up one more turret', m => { m.n = 1; }],
      ['feed', 'fastForward', 'Fast Feed', 'fires a third faster', m => { m.rate = 0.75; }],
      ['sight', 'signal3', 'Long Sight', 'sees 35% further', m => { m.range = 1.35; }],
      ['pod', 'exploding', 'Rocket Pod', p => (p.rockets ? 'fires rockets twice as often' : 'also fires rockets'), (m, p) => { if (p.rockets) m.rgap = 0.5; else m.rockets = true; }],
      ['life', 'hourglass', 'Lasting', 'lasts 40% longer', m => { m.life = 1.4; }],
      ['rounds', 'dice_sword', 'Heavy Rounds', 'does 30% more damage a shot', m => { m.pow = 1.3; }]],
    drone: [
      ['extra', 'signal3', 'Extra Drone', p => (p.n ? 'sends out one more drone' : 'keeps one more drone in the air'), m => { m.n = 1; }],
      ['feed', 'fastForward', 'Fast Feed', 'fires a third faster', m => { m.rate = 0.75; }, p => p.rate],
      ['sight', 'arrow_cross', 'Long Sight', p => (p.type === 'hunter' ? 'burns a patch 35% wider' : 'sees 35% further'), m => { m.range = 1.35; }],
      ['rounds', 'dice_sword', 'Heavy Rounds', 'does 30% more damage', m => { m.pow = 1.3; }],
      ['life', 'hourglass', 'Lasting', 'lasts 40% longer', m => { m.life = 1.4; }],
      ['burst', 'exploding', 'Burst Rounds', p => (p.blast ? 'bursts 30% wider with every shot' : 'hits everything within 2 m of its target'), (m, p) => { if (p.blast) m.blastx = 1.3; else m.blast = 2; }, p => p.type !== 'hunter']],
    android: [
      ['extra', 'pawns', 'Reinforce', p => (p.hound ? 'calls one more hound' : 'builds a second android'), m => { m.n = 1; }],
      ['blows', 'dice_sword', 'Heavy Blows', 'hits 30% harder', m => { m.pow = 1.3; }],
      ['arms', 'zoomIn', 'Long Reach', 'hits everything 30% further out', m => { m.area = 1.3; }],
      ['quick', 'fastForward', 'Quick', 'moves 30% faster', m => { m.speed = 1.3; }],
      ['frenzy', 'arrow_clockwise', 'Frenzy', 'strikes a third more often', m => { m.rate = 0.75; }],
      ['life', 'hourglass', 'Lasting', 'lasts 40% longer', m => { m.life = 1.4; }],
      ['gunnery', 'card_target', 'Gunnery', 'does 50% more damage with its guns', m => { m.guns = 1.5; }, p => p.guns],
      ['knock', 'hand', 'Knockdown', 'stuns what it hits for 0.6 s', m => { m.stun = 0.6; }]],
    storm: [
      LONG(1.3),
      ['more', 'tokens_stack', 'Downpour', 'strikes a quarter more often', m => { m.gap = 0.8; }],
      ['wide', 'zoomIn', 'Wide', 'covers a circle 25% wider', m => { m.area = 1.25; }],
      ['big', 'exploding', 'Heavy Strikes', 'strikes with explosions 30% wider', m => { m.big = 1.3; }],
      ['stun', 'hand', 'Concuss', p => (p.freeze ? 'freezes half as long again' : 'stuns what it strikes for 1 s'), (m, p) => { if (p.freeze) m.ctl = 1.5; else m.stun = 1; }],
      ['charged', 'dice_sword', 'Charged', 'does 25% more damage a strike', m => { m.pow = 1.25; }]],
    pull: [
      LONG(1.4, 'drags them in for 40% longer'),
      ['wide', 'zoomIn', 'Wide', 'drags them in from 30% further', m => { m.area = 1.3; }],
      ['collapse', 'exploding', 'Collapse', 'ends in an explosion 40% stronger and 30% wider', m => { m.pow = 1.4; }],
      ['grind', 'spinner', 'Grinder', p => (p.grind ? 'grinds those at its heart 50% harder' : 'grinds those at its heart for 80 a second'), (m, p) => { if (p.grind) m.grindx = 1.5; else m.grind = 80; }],
      ['scar', 'hexagon_in', 'Scar', 'leaves a rift that holds them for 5 s after it bursts', m => { m.rift = 1; }]],
    vanish: [
      LONG(1.4, 'keeps you unseen 40% longer'),
      ['ambush', 'exploding', 'Ambush', p => (p.end ? 'ends in a burst 40% stronger' : 'ends in a burst: 8 m, 300 damage, 2 s stun'), (m, p) => { if (p.end) m.epow = 1.4; else m.end = [8, 300, 2]; }],
      ['swift', 'fastForward', 'Swift', 'makes you 25% faster while unseen', m => { m.speed = 1.25; }],
      ['edge', 'card_target', 'Edge', p => (p.boost ? 'makes your guns hit 25% harder still' : 'makes your guns hit 40% harder while unseen'), (m, p) => { m.boost = p.boost ? 1.25 : 1.4; }],
      ['mend', 'suit_hearts', 'Mend', 'heals you 6 a second while unseen', m => { m.heal = 6; }],
      ['air', 'campfire', 'Bad Air', 'leaves a poison cloud for 6 s where you vanished', m => { m.smoke = 1; }]],
    lure: [
      LONG(1.4, 'draws them for 40% longer before it bursts'),
      ['packed', 'dice_sword', 'Packed', 'bursts 40% harder', m => { m.pow = 1.4; }],
      ['wide', 'zoomIn', 'Wide', 'bursts 30% wider', m => { m.area = 1.3; }],
      ['scar', 'campfire', 'Scar', 'leaves burning ground for 6 s where it bursts', m => { m.ground = 1; }],
      ['echo', 'arrow_clockwise', 'Aftershock', 'bursts a second time for half damage', m => { m.echo = 0.5; }],
      ['stun', 'hand', 'Concuss', 'stuns what its burst reaches for 2 s', m => { m.stun = 2; }]],
    bars: [
      ['more', 'structure_wall', 'Long Wall', 'builds two more barricades', m => { m.n = 2; }],
      ['iron', 'resource_iron', 'Reinforced', 'builds barricades 50% stronger', m => { m.pow = 1.5; }],
      ['tar', 'hand', 'Tar', 'pours tar before the wall that holds and burns them for 8 s', m => { m.tar = 1; }],
      ['dig', 'shield', 'Dig In', 'leaves you taking 25% less damage for 6 s', m => { m.guard = 6; }],
      ['nest', 'structure_tower', 'Gun Nest', 'also sets up a pop-up gun for 15 s', m => { m.gun = 1; }],
      ['plates', 'dice_shield', 'Plates', 'also gives you 20 armour', m => { m.armor = 20; }]],
    mine: [
      ['pair', 'tokens_stack', 'Pair', 'lays a second mine 2.5 m ahead', m => { m.two = 1; }],
      ['spare', 'pouch', 'Spare', 'also puts a spare mine in your pocket', m => { m.stock = 1; }],
      ['tar', 'hand', 'Tar', 'pours tar round the mine that holds them for 6 s', m => { m.tar = 1; }],
      ['beeper', 'flag_triangle', 'Beeper', 'beeps: the horde walks to it for 3 s', m => { m.beacon = 1; }],
      ['dig', 'shield', 'Dig In', 'leaves you taking 25% less damage for 4 s', m => { m.guard = 4; }]],
  };
  // What mastery says for a kind whose reach and duration mean nothing, and what it keeps for good.
  const MASTER = { heal: 'heals 25% more', bars: 'builds barricades 25% stronger', mine: 'recharges 25% faster' };
  const KEEPS = { turret: 'its turrets stay', drone: 'its drones stay', android: 'what it builds or calls stays' };

  // The effect behind a node's `eff`, for the subclass in play: a general one, or a skill's power (s1..s4),
  // mastery (S1..S4) or modifier (m<slot>:<key>).
  function effect(eff) {
    const s = /^([sS])([1-4])$/.exec(eff), q = !s && /^m([1-4]):(\w+)$/.exec(eff);
    if (!s && !q) return EFF[eff];
    const n = +(s || q)[s ? 2 : 1], row = A.def(n), [name, , kind, p] = row;
    if (q) {
      const r = MODS[kind].find(x => x[0] === q[2]) || HASTE;
      return [`${name}: ${r[2]}`, `${name} ${typeof r[3] === 'function' ? r[3](p, row) : r[3]}`, () => r[4](A.mod[n], p, n), n + '+', r[1]];
    }
    if (s[1] === 's') return [name + ': power', `${name} is 20% stronger`, () => { A.pw[n] *= 1.2; }, String(n), A.ICON[kind] || 'star'];
    return [name + ': mastery', `Mastered: ${name} ${MASTER[kind] || 'reaches 25% further and lasts 25% longer'}${KEEPS[kind] ? `, and ${KEEPS[kind]} until destroyed or replaced` : ''}`, () => { A.max[n] = true; }, n + '★', 'star'];
  }

  const BRANCHES = [['SURVIVAL', '#5fe08a'], ['TACTICS', '#ffd24a'], ['ASSAULT', '#ff5a4a']];
  // The general nodes a branch draws from, and the two each operator gets first (wherever they belong).
  const POOL = [['hp', 'armor', 'tough', 'regen'], ['speed', 'cd', 'reach', 'ammo', 'ult', 'cash', 'xp', 'loot'], ['wdmg', 'spow', 'reload', 'melee', 'aim', 'mag']];
  const FAV = { pyro: ['spow', 'reach'], volt: ['cd', 'spow'], mech: ['ammo', 'armor'], frost: ['reach', 'tough'], medic: ['regen', 'hp'], shade: ['speed', 'melee'], breaker: ['wdmg', 'ammo'], warden: ['armor', 'tough'], hunter: ['aim', 'wdmg'], oracle: ['ult', 'cd'] };
  const UNLOCK = 10;   // points spent per skill unlocked
  const GAP = 40;      // no two nodes nearer than this on the 1000 x 650 sheet (the tree view draws them 16 wide)

  // One try at a subclass's tree. Null when the seeded layout puts two nodes too close or one off the sheet:
  // plant() then tries the next salt, so the result is still the same every time.
  function grow(op, sub, salt) {
    let seed = salt * 7919 + 2166136261;
    for (const c of op + '/' + sub) seed = Math.imul(seed ^ c.charCodeAt(0), 16777619);
    const rnd = () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    const ri = (a, b) => a + Math.floor(rnd() * (b - a + 1));
    const mix = a => { for (let i = a.length - 1; i > 0; i--) { const j = ri(0, i), t = a[i]; a[i] = a[j]; a[j] = t; } return a; };
    const skills = OPS[op].subs[sub].skills, tree = [{ id: 0, x: 500, y: 590, eff: 'root', branch: 1, needs: [] }], tips = [];
    // Each skill's four modifiers, and the branch it lives on: one branch takes two skills and is the biggest.
    const picks = skills.map((row, i) => mix(MODS[row[2]].filter(r => !r[5] || r[5](row[3], row))).concat([HASTE]).slice(0, 4).map(r => `m${i + 1}:${r[0]}`));
    const two = ri(0, 2), home = mix([0, 1, 2, two]), size = [0, 0, 0], rest = [0, 1, 2].filter(b => b !== two);
    size[two] = ri(17, 19); size[rest[0]] = ((48 - size[two]) >> 1) + ri(-1, 1); size[rest[1]] = 48 - size[two] - size[rest[0]];
    for (let b = 0; b < 3; b++) {
      const dir = b - 1, N = size[b], L = clamp(N - (dir ? ri(4, 8) : ri(3, 6)), dir ? 8 : 9, 12), X = [], Y = [], at = [], slots = [], used = {};
      const bulge = ri(130, 185), skew = 0.75 + rnd() * 0.6, sway = ri(-28, 28);
      for (let j = 0; j < L; j++) {   // the trunk: the side branches bow outward, the middle one sways
        const u = j / (L - 1), id = tree.length;
        X[j] = dir ? 500 + dir * (105 + bulge * Math.sin(Math.PI * u ** skew)) : 500 + sway * Math.sin(6.283 * u); Y[j] = 540 - 420 * u;
        tree.push({ id, x: Math.round(X[j]), y: Math.round(Y[j]), eff: '', branch: b, needs: [j ? at[j - 1] : 0] });
        at.push(id); slots.push([j, id]);
      }
      tips.push(at[L - 1]);
      // Twigs: chains of one to three nodes off a trunk node, never on neighbouring rows of the same side. A side
      // branch grows them outward, and now and then a single one inward near its middle.
      const spots = [];
      for (let j = 1; j < L - 1; j++) for (const sd of dir ? [dir, -dir] : [-1, 1]) spots.push([j, sd]);
      let left = N - L;
      for (const [j, sd] of mix(spots)) {
        const inward = dir && sd !== dir;
        if (!left) break;
        if (used[j - 1 + ':' + sd] || used[j + 1 + ':' + sd] || (inward && (j < L * 0.3 || j > L * 0.7 || rnd() < 0.6))) continue;
        // Lean away from whichever trunk neighbour sits on the twig's side.
        const tilt = (X[j + 1] - X[j]) * sd > 12 ? 10 : (X[j - 1] - X[j]) * sd > 12 ? -10 : 0, len = Math.min(left, inward ? 1 : ri(1, dir ? 3 : 2));
        let from = at[j];
        used[j + ':' + sd] = 1; left -= len;
        for (let k = 1; k <= len; k++) { const id = tree.length; tree.push({ id, x: Math.round(X[j] + sd * 50 * k), y: Math.round(Y[j] + tilt * k), eff: '', branch: b, needs: [from] }); slots.push([j + 0.3 * k, id]); from = id; }
      }
      if (left) return null;
      // What sits where, from the bottom up: the skills that live here (the lower skill lower, a late skill
      // starting further up), then general nodes in every gap.
      slots.sort((p, q) => p[0] - q[0]);
      const mine = [1, 2, 3, 4].filter(n => home[n - 1] === b), items = [], free = [];
      for (const n of mine) items.push('s' + n, ...picks[n - 1], 'S' + n);
      for (let i = mine.length > 1 ? 0 : Math.round((mine[0] - 1) / 3 * (N - items.length) * 0.7); i < N; i++) free.push(i);
      mix(free).slice(0, items.length).sort((p, q) => p - q).forEach((s, i) => { tree[slots[s][1]].eff = items[i]; });
      const pool = FAV[op].filter(f => POOL[b].includes(f)).concat(mix(POOL[b].slice()));
      let g = 0;
      for (const [, id] of slots) if (!tree[id].eff) tree[id].eff = pool[g++ % pool.length];
    }
    tree.push({ id: 49, x: 500, y: 72, eff: 'apex', branch: 1, needs: tips }, { id: 50, x: 500, y: 26, eff: 'inf', branch: 1, needs: [49] });
    for (let i = 0; i < tree.length; i++) {
      const a = tree[i];
      if (a.x < 40 || a.x > 960 || a.y < 20 || a.y > 600) return null;
      for (let j = 0; j < i; j++) if (Math.hypot(a.x - tree[j].x, a.y - tree[j].y) < GAP) return null;
    }
    return tree;
  }
  function plant(op, sub) {
    for (let salt = 0; salt < 400; salt++) { const t = grow(op, sub, salt); if (t) return t; }
    throw new Error(`abilities: no skill tree fits ${op}/${sub}`);
  }
  // The nodes of the subclass in play: { id, x, y, eff, branch, needs: [ids] }, the root at the bottom. A.choose refills it.
  const TREE = plant('pyro', 'ember');

  const A = {
    OPS, TREE, BRANCHES, EFF, UNLOCK, op: 'pyro', sub: 'ember', cdMult: 1,
    cd: { 1: 0, 2: 0, 3: 0 }, ult: 0,
    // The tree this run: nodes owned, points spent (the last node counts each time), and what the nodes add up to.
    own: new Set(), spent: 0, inf: 0, sp: 0, xp: 0, need: 10, level: 1,
    pw: { 1: 1, 2: 1, 3: 1, 4: 1 }, max: {}, power: 1, reach: 1, cdTree: 1, ultGain: 1, xpGain: 1, mend: 0,
    mod: { 1: {}, 2: {}, 3: {}, 4: {} },   // what the modifier nodes bought have set for each skill (see MODS)
    stock: { 1: 0, 2: 0, 3: 0 },           // casts left before the cooldown starts (a dash's second charge)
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
  const M0 = {};   // no modifiers: for effects one primitive borrows from another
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
  A.ultCost = () => Math.ceil((level.horde ? ULT : Math.ceil(ULT / 6)) * (A.mod[4].cd || 1));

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
  function touch(e, p, k, m) {
    if (e.dead || e.d.boss) return;
    const c = m.ctl || 1, stun = p.stun ? p.stun * c : m.stun, burn = p.burn || m.burn;
    if (stun) e.stag = Math.max(e.stag || 0, stun);
    if (p.freeze) { e.stag = Math.max(e.stag || 0, p.freeze * c); e.frozen = Math.max(e.frozen || 0, p.freeze * c); }
    if (burn && A.zones.length < 60) zone(e.pos.x, e.pos.z, 1.6, burn, 30 * k, 'fire');
  }

  // A patch of ground that keeps acting on whoever stands in it. fire, toxic and light burn; shock stuns;
  // ice and rift hold them in place. hold: a burning kind that also slows. heal: health per second for you inside it.
  // pop: damage of the burst it ends in.
  function zone(x, z, r, t, dps, kind = 'fire', hold = false, heal = 0, pop = 0) {
    if (A.zones.length >= 120) return;   // modifiers add patches: never more than this at once
    const mesh = new THREE.Mesh(DISC, ZONE[kind]);
    mesh.rotation.x = -Math.PI / 2; mesh.position.set(x, 0.05, z); mesh.scale.setScalar(r);
    scene.add(mesh);
    A.zones.push({ x, z, r, kind, hold, heal, pop, t: t * (kind === 'fire' && level.open ? G.wx.fire : 1), dps, tick: 0, mesh });   // rain puts fires out sooner
  }

  // The ground a nova or an explosion leaves: the skill's own, or the patch a modifier adds.
  function scar(x, z, R, p, k, w, m) {
    if (p.zone) zone(x, z, p.zone[3] * w, p.zone[1] * (m.gdur || 1), p.zone[2] * k * (m.gpow || 1), p.zone[0]);
    else if (m.ground) zone(x, z, R * 0.8, 4, clamp(p.dmg * 0.4, 20, 200) * k, m.ground);
  }

  // One burst around a point: damage, a shove outward and a stun, with a ring of sparks. Returns how many it caught.
  function pulse(x, z, r, dmg, stun, color, brittle) {
    let n = 0;
    fx.sprite('light_02', x, 1.1, z, { size: r * 0.6, grow: r * 5, life: 0.3, add: true, color });
    fx.sprite('magic_03', x, 1.1, z, { size: r * 0.5, grow: r * 2.5, life: 0.5, add: true, color, spin: 3 });
    around(x, z, r, e => {
      n++;
      enemies.damage(e, dmg, { dx: e.pos.x - x, dz: e.pos.z - z, boom: true });
      if (!e.d.boss && !e.dead && stun) { e.stag = Math.max(e.stag || 0, stun); if (brittle) e.frozen = Math.max(e.frozen || 0, stun); }
    });
    for (let a = 0; a < 6.28; a += 0.4) fx.burst(x + Math.cos(a) * r * 0.35, 0.6, z + Math.sin(a) * r * 0.35, { n: 2, color, speed: 7, life: 0.4, size: 0.12, grav: 0 });
    fx.flash('boom', [x, 1.5, z], color, 400, 0.3);
    audio.thud({ x, z });
    G.shake = Math.max(G.shake, 0.4);
    return n;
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

  function sentry(i, life, dmg, rockets, src, m = M0) {
    const p = player, f = flat(), side = i * 1.6, pos = { x: p.pos.x + f.x * 1.6 - f.z * side, y: 0, z: p.pos.z + f.z * 1.6 + f.x * side };
    level.resolve(pos, 0.4, 1.2);
    const g = figure([[0.5, 0.7, 0.5, 0, 0.35, 0], [0.34, 0.26, 0.4, 0, 0.9, 0], [0.08, 0.08, 0.5, 0, 0.92, 0.4], [0.2, 0.06, 0.02, 0, 0.98, 0.21, EYE]].concat(rockets ? [[0.16, 0.16, 0.34, 0.26, 0.95, 0.05]] : []), GUN);
    g.position.set(pos.x, 0, pos.z);
    A.sentries.push({ src, x: pos.x, z: pos.z, t: life, cool: 0, dmg, rockets, rocketT: 1.5, rate: 0.11 * (m.rate || 1), range: 22 * (m.range || 1), rgap: 2.5 * (m.rgap || 1), mesh: g });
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

  // The decoy the horde walks to. m: the modifiers of the skill that set it (what its burst leaves, and so on).
  function decoy(x, z, t, blast, r, m) {
    const mesh = new THREE.Mesh(BOX, EYE);
    mesh.scale.set(0.4, 1.7, 0.4); mesh.position.set(x, 0.85, z); scene.add(mesh);
    if (A.lure) scene.remove(A.lure.mesh);
    A.lure = { x, z, t, blast, r, ground: m.ground, echo: m.echo, stun: m.stun, mesh };
  }
  const brace = (t, guard) => PRIM.aura({ t, guard }, 1, 1);   // a short spell of taking less damage

  // ---- primitives: what a row of the table can be -------------------------------
  // p: the row's parameters, k: strength (skill power, the skill's power node, the last node), w: reach and
  // duration (the tree's Reach and the skill's mastery), mx: mastered, m: the skill's modifiers (A.mod[slot]).

  const PRIM = {
    // Lines of force along the view, each hitting the first `pierce` enemies within `width` of it.
    bolt(p, k, w, mx, m) {
      const eye = player.eye(), f = flat(), n = (p.n || 1) + (m.n || 0), range = (p.range || 40) * w * (m.wide ? 1.25 : 1), width = (p.width || 0.9) * (m.wide ? 1.4 : 1);
      const most = (p.pierce || 1) + (m.pierce || 0), boom = p.boom || m.boom, R = boom && boom[0] * (m.area || 1), leech = (p.leech || 0) + (m.leech || 0);
      for (let i = 0; i < n; i++) {
        const a = (i - (n - 1) / 2) * (p.fan || 0.12), dx = f.x * Math.cos(a) - f.z * Math.sin(a), dz = f.z * Math.cos(a) + f.x * Math.sin(a), hits = [];
        const kk = m.n && (i === 0 || i === n - 1) ? k * 0.5 : k;   // Split: the two outer bolts are the extra ones
        const wall = level.raycast(eye, [dx, 0, dz], range), end = wall ? wall.t : range;
        for (const e of enemies.list) {
          if (e.dead) continue;
          const ex = e.pos.x - eye[0], ez = e.pos.z - eye[2], t = ex * dx + ez * dz;
          if (t > 0 && t < end && Math.abs(ex * dz - ez * dx) < width + e.d.r) hits.push([t, e]);
        }
        hits.sort((x, y) => x[0] - y[0]);
        hits.slice(0, most).forEach(([, e], j) => {
          enemies.damage(e, p.dmg * kk * (j ? 1 : m.first || 1), { dx, dz, boom: p.shove, x: e.pos.x, y: e.pos.y + e.d.h * 0.6, z: e.pos.z });
          touch(e, p, k, m);
          if (leech) player.hp = Math.min(player.maxHp, player.hp + leech);
          if (boom && j === 0) G.explode(e.pos.x, 0.8, e.pos.z, R, boom[1] * kk, true);
        });
        if (p.boom && !hits.length) G.explode(eye[0] + dx * end, 0.8, eye[2] + dz * end, R, p.boom[1] * kk, true);
        fx.tracer([eye[0] + dx * 0.6, eye[1] - 0.25, eye[2] + dz * 0.6], [eye[0] + dx * end, eye[1] - 0.25, eye[2] + dz * end], p.color);
      }
      G.shake = Math.max(G.shake, Math.min(0.6, p.dmg / 1500));
    },
    nova(p, k, w, mx, m) {
      const s = player.pos, r = p.r * w * (m.area || 1), stun = (p.stun || 0) + (m.stun || 0), n = pulse(s.x, s.z, r, p.dmg * k, stun, p.color, p.brittle);
      scar(s.x, s.z, r, p, k, w, m);
      if (p.heal) player.hp = Math.min(player.maxHp, player.hp + p.heal);
      if (m.leech) player.hp = Math.min(player.maxHp, player.hp + Math.min(30, n * m.leech));
      if (m.echo) later(0.6, () => pulse(player.pos.x, player.pos.z, r, p.dmg * k * m.echo, stun / 2, p.color, p.brittle));
    },
    blast(p, k, w, mx, m) {
      const at = target(p, w * (m.range || 1)), R = p.R * w * (m.area || 1);
      G.explode(at.x, 0.8, at.z, R, p.dmg * k, true);
      if (p.stun || p.freeze || m.stun) around(at.x, at.z, R, e => touch(e, p, k, m));
      if (p.color) fx.sprite('light_02', at.x, 1.2, at.z, { size: R, grow: R * 4, life: 0.3, add: true, color: p.color });
      scar(at.x, at.z, R, p, k, w, m);
      if (m.echo) later(0.5, () => G.explode(at.x, 0.8, at.z, R, p.dmg * k * m.echo, true));
      for (let i = 0; i < (m.n || 0); i++) {
        const a = i / m.n * 6.283 + rand(1), x = at.x + Math.cos(a) * R * 0.8, z = at.z + Math.sin(a) * R * 0.8;
        later(0.15 + i * 0.08, () => G.explode(x, 0.8, z, R * 0.6, p.dmg * k * 0.3, true));
      }
    },
    // n explosions scattered over a circle, spread over t seconds.
    rain(p, k, w, mx, m) {
      const at = target(p, w), n = Math.round(p.n * (m.more || 1)), R = p.R * (m.area || 1), dmg = p.dmg * k * (m.pow || 1), t = p.t * (m.fast || 1);
      for (let i = 0; i < n; i++) {
        const a = rand(6.28), d = Math.sqrt(Math.random()) * p.r * w, x = at.x + Math.cos(a) * d, z = at.z + Math.sin(a) * d;
        later(t * i / n, () => {
          G.explode(x, 0.8, z, R, dmg, true);
          if (p.freeze || m.stun) around(x, z, R, e => touch(e, p, k, m));
          if (m.ground && i % 4 === 0 && A.zones.length < 60) zone(x, z, R * 0.7, 4, 40 * k, m.ground);
        });
      }
    },
    zone(p, k, w, mx, m) {
      const at = target(p, w), r = p.r * w * (m.area || 1), t = p.t * w * (m.dur || 1), dps = p.dps * k * (m.pow || 1), f = flat();
      for (let i = 0; i <= (m.twin || 0); i++) zone(at.x + f.x * r * 1.5 * i, at.z + f.z * r * 1.5 * i, i ? r * 0.7 : r, t, dps, p.kind, p.hold || m.hold, p.heal || m.heal, dps * (m.pop || 0));
    },
    // n patches in a circle of radius d round you (centre: one more in the middle).
    ring(p, k, w, mx, m) {
      const s = player.pos, n = Math.round(p.n * (m.more || 1)), r = p.r * (m.area || 1), t = p.t * w * (m.dur || 1), dps = p.dps * k * (m.pow || 1), hold = p.hold || m.hold, out = m.outer ? n >> 1 : 0;
      for (let i = 0; i < n; i++) zone(s.x + Math.cos(i / n * 6.283) * p.d * w, s.z + Math.sin(i / n * 6.283) * p.d * w, r, t, dps, p.kind, hold);
      for (let i = 0; i < out; i++) zone(s.x + Math.cos((i + 0.5) / out * 6.283) * p.d * w * 1.7, s.z + Math.sin((i + 0.5) / out * 6.283) * p.d * w * 1.7, r, t, dps, p.kind, hold);
      if (p.centre || m.centre) zone(s.x, s.z, r * 1.4, t, dps, p.kind, hold);
    },
    // An effect that stays on you for t seconds: a damaging field, speed, armour, healing, stronger or faster guns.
    // The last node's half percents make the three buffs (guard, speed, gun damage) that much stronger.
    aura(p, k, w, mx, m = M0) {
      const r = (p.r || 0) * w * (m.area || 1), u = 1 + 0.005 * A.inf, guard = (p.guard || 1) * (m.guard || 1), speed = (p.speed || 1) * (m.speed || 1), boost = (p.boost || 1) * (m.boost || 1);
      let mesh = null;
      if (r) { mesh = new THREE.Mesh(DISC, ZONE[p.kind]); mesh.rotation.x = -Math.PI / 2; mesh.scale.setScalar(r); scene.add(mesh); }
      A.auras.push(Object.assign({ tick: 0, mesh }, p, { t: p.t * w * (m.dur || 1), r, dps: (p.dps || 0) * k * (m.pow || 1), heal: ((p.heal || 0) * (m.healx || 1) + (m.heal || 0)) * k, leech: (p.leech || 0) + (m.leech || 0),
        slow: m.slow, guard: Math.max(0.05, 1 - (1 - guard) * u), speed: 1 + (speed - 1) * u, boost: 1 + (boost - 1) * u }));
    },
    dash(p, k, w, mx, m) {
      const key = G.input.keys, sy = Math.sin(player.yaw), cy = Math.cos(player.yaw), seen = new Set(), trail = p.trail || m.trail, end = p.end || m.end, color = p.color || ZCOL[trail] || BOLT;
      let mx0 = (key.KeyD ? 1 : 0) - (key.KeyA ? 1 : 0), mz = (key.KeyW ? 1 : 0) - (key.KeyS ? 1 : 0);
      if (!mx0 && !mz) mz = 1;
      const l = Math.hypot(mx0, mz), dx = (cy * mx0 - sy * mz) / l, dz = (-sy * mx0 - cy * mz) / l, s = player.pos, dmg = p.dmg * k * (m.pow || 1);
      stride(dx, dz, Math.round(p.steps * w * (m.long || 1)), i => {
        fx.burst(s.x, 1, s.z, { n: 2, color, speed: 1.5, life: 0.35, size: 0.1, grav: 0 });
        if (trail && i % 2 === 0) zone(s.x, s.z, 1.7, 3.5 * (m.tdur || 1), 40 * k * (m.tpow || 1), trail);
        if (dmg) around(s.x, s.z, 1.5, e => { if (!seen.has(e)) { seen.add(e); enemies.damage(e, dmg, { dx, dz, boom: true, x: e.pos.x, y: e.d.h * 0.6, z: e.pos.z }); } });
      });
      if (end) pulse(s.x, s.z, end[0] * w * (m.earea || 1), end[1] * k * (m.epow || 1), end[2], color);
      if (m.shield) brace(m.shield, 0.5);
      player.vel.x = dx * 8; player.vel.z = dz * 8;
      A.iframes = Math.max(A.iframes, 0.6);
      G.shake = Math.max(G.shake, 0.25);
    },
    blink(p, k, w, mx, m) {
      const f = flat(), s = player.pos, x = s.x, z = s.z;
      fx.burst(s.x, 1, s.z, { n: 14, color: DARK, speed: 3, life: 0.4, size: 0.12, grav: 0 });
      stride(f.x, f.z, Math.round(p.range * w * (m.long || 1) / 0.8));
      fx.burst(s.x, 1, s.z, { n: 14, color: DARK, speed: 3, life: 0.4, size: 0.12, grav: 0 });
      if (m.rift) zone(x, z, 3.5, 5, 30 * k, 'rift');
      if (m.burst) pulse(s.x, s.z, 5, 150 * k, 1, DARK);
      if (m.shield) brace(m.shield, 0.5);
      A.iframes = Math.max(A.iframes, 0.8); A.hidden = Math.max(A.hidden, 1.5 * k * (m.hide || 1));
    },
    // Mastery heals a quarter more (w has nothing else to stretch here).
    heal(p, k, w, mx, m) {
      const pl = player, u = k * (m.pow || 1) * (mx ? 1.25 : 1), armor = ((p.armor || 0) * (m.armx || 1) + (m.armor || 0)) * k, regen = p.regen || m.regen, shield = (p.shield || 0) + (m.shield || 0);
      pl.hp = Math.min(pl.maxHp, pl.hp + p.hp * u);
      if (armor) pl.armor = Math.min(pl.maxArmor, pl.armor + armor);
      if (regen) { A.regen = regen * u; A.regenT = (p.t || 6) * (m.rdur || 1); }
      if (shield) A.iframes = Math.max(A.iframes, shield * (1 + 0.005 * A.inf));
      if (m.burst) pulse(pl.pos.x, pl.pos.z, 5, 20 * k, 1.5, TOX);
    },
    turret(p, k, w, mx, m) {
      const life = mx ? Infinity : p.life * w * (m.life || 1), n = p.n + (m.n || 0);
      for (let i = 0; i < n; i++) sentry(i - (n - 1) / 2, life, p.dmg * k * (m.pow || 1), p.rockets || m.rockets, p, m);
      cap(A.sentries, p, n * 2);
      if (p.bars) bars(p.bars, 600);
    },
    bars(p, k, w, mx, m) {
      const s = player.pos, f = flat(), n = p.n + (m.n || 0);
      bars(n, p.hp * k * (m.pow || 1) * (mx ? 1.25 : 1));
      if (m.tar) zone(s.x + f.x * 4.5, s.z + f.z * 4.5, 1 + n * 0.8, 8, 30 * k, 'toxic', true);
      if (m.guard) brace(m.guard, 0.75);
      if (m.gun) { sentry(0, 15, 20 * k, false, p); cap(A.sentries, p, 2); }
      if (m.armor) player.armor = Math.min(player.maxArmor, player.armor + m.armor);
    },
    mine(p, k, w, mx, m) {
      const W = weapons, s = player.pos, f = flat(), x = s.x, z = s.z;
      W.mines = Math.min(W.maxMines, W.mines + 1); W.placeMine();
      // Pair: weapons.placeMine lays the mine where the player stands, so stand ahead for the length of the call.
      if (m.two && !level.blocked[level.cell(x + f.x * 2.5, z + f.z * 2.5)]) { W.mines++; s.x += f.x * 2.5; s.z += f.z * 2.5; W.placeMine(); s.x = x; s.z = z; }
      if (m.stock) W.mines = Math.min(W.maxMines, W.mines + 1);
      if (m.tar) zone(x, z, 3.5, 6, 20 * k, 'toxic', true);
      if (m.beacon) decoy(x, z, 3, 0, 0, M0);
      if (m.guard) brace(m.guard, 0.75);
    },
    // Drones. scout: circles you, one hard shot at long range. combat: circles you, a shotgun blast that hits
    // everything close to its target. hunter: flies off after the nearest of the dead and burns what is under it.
    drone(p, k, w, mx, m) {
      for (let i = 0; i < (p.n ? p.n + (m.n || 0) : 1); i++) {
        const mesh = figure([[0.34, 0.12, 0.34, 0, 0, 0], [0.5, 0.02, 0.08, 0, 0.08, 0], [0.08, 0.02, 0.5, 0, 0.08, 0], [0.1, 0.05, 0.02, 0, -0.02, 0.18, p.type === 'hunter' ? HOT : EYE]], GUN);
        if (p.type !== 'scout') mesh.scale.setScalar(p.type === 'hunter' ? 1.5 : 1.25);
        A.drones.push({ src: p, type: p.type, ang: rand(6.283), t: mx ? Infinity : p.life * w * (m.life || 1), cool: rand(p.rate || 0.2), rate: p.rate * (m.rate || 1), dmg: p.dmg * k * (m.pow || 1), range: p.range * (m.range || 1),
          blast: p.blast ? p.blast * (m.blastx || 1) : m.blast, x: player.pos.x, z: player.pos.z, goal: null, seek: 0, mesh });
      }
      cap(A.drones, p, p.cap + (m.n || 0));
    },
    // Walking machines (or hounds) that go to the nearest of the dead and hit everything round them.
    android(p, k, w, mx, m) {
      const f = flat(), n = (p.n || 1) + (m.n || 0);
      for (let i = 0; i < n; i++) {
        const mesh = (!p.hound && mech()) || (p.hound
          ? figure([[0.36, 0.4, 1.0, 0, 0.55, 0], [0.26, 0.26, 0.34, 0, 0.75, 0.6], [0.1, 0.1, 0.04, 0, 0.8, 0.78, EYE], [0.1, 0.5, 0.1, 0.14, 0.25, 0.35], [0.1, 0.5, 0.1, -0.14, 0.25, 0.35], [0.1, 0.5, 0.1, 0.14, 0.25, -0.35], [0.1, 0.5, 0.1, -0.14, 0.25, -0.35]], GUN)
          : figure([[0.9, 1.1, 0.55, 0, 1.75, 0], [0.5, 0.45, 0.45, 0, 2.55, 0], [0.34, 0.1, 0.04, 0, 2.58, 0.24, EYE], [0.3, 1.1, 0.3, 0.62, 1.7, 0], [0.3, 1.1, 0.3, -0.62, 1.7, 0], [0.34, 1.2, 0.36, 0.24, 0.6, 0], [0.34, 1.2, 0.36, -0.24, 0.6, 0]], GUN));
        mesh.scale.setScalar(p.big || 1);
        A.bots.push({ src: p, x: player.pos.x + f.x * 2 + i - n / 2, z: player.pos.z + f.z * 2, t: mx ? Infinity : p.life * w * (m.life || 1), dmg: p.dmg * k * (m.pow || 1), r: p.r * (m.area || 1), speed: (p.speed || 4.5) * (m.speed || 1),
          guns: (p.guns || 0) * k * (m.guns || 1), hit: 0.6 * (m.rate || 1), stun: m.stun || 0, cool: 0, shot: 0, seek: 0, goal: null, mesh });
      }
      cap(A.bots, p, n);
    },
    // Strikes from above on random enemies inside a circle, for t seconds. follow: the circle moves with you.
    storm(p, k, w, mx, m) {
      const at = target(p, w);
      A.storms.push({ x: at.x, z: at.z, follow: p.follow, r: p.r * w * (m.area || 1), t: p.t * w * (m.dur || 1), gap: p.gap * (m.gap || 1), acc: 0, dmg: p.dmg * k * (m.pow || 1), R: p.R * (m.big || 1),
        freeze: (p.freeze || 0) * (m.ctl || 1), stun: m.stun || 0, color: p.freeze ? ICE : p.follow ? LIGHT : BOLT });
    },
    pull(p, k, w, mx, m) {
      const at = target(p, w), mesh = new THREE.Mesh(ICO, VOID);
      mesh.position.set(at.x, 1.2, at.z); scene.add(mesh);
      if (A.pull) scene.remove(A.pull.mesh);
      A.pull = { x: at.x, z: at.z, r: p.r * w * (m.area || 1), t: p.t * (m.dur || 1), boom: p.boom * k * (m.pow || 1), R: m.pow ? 11.7 : 9, grind: ((p.grind || 0) * (m.grindx || 1) + (m.grind || 0)) * k, rift: m.rift, tick: 0, mesh };
    },
    vanish(p, k, w, mx, m) {
      const s = player.pos, t = p.t * (m.dur || 1), end = p.end || m.end, boost = (p.boost || 1) * (m.boost || 1);
      A.hidden = Math.max(A.hidden, t * w);
      hideEnd = end ? [end[0], end[1] * k * (m.epow || 1), end[2]] : null;
      if (boost > 1 || m.speed || m.heal) PRIM.aura({ t, boost, speed: m.speed, heal: m.heal }, k, w);
      if (m.smoke) zone(s.x, s.z, 4, 6, 60 * k, 'toxic');
      fx.sprite('blackSmoke12', s.x, 1.2, s.z, { size: 2, grow: 3, life: 1.2, opacity: 0.8 });
    },
    lure(p, k, w, mx, m) {
      const at = target(p, w);
      decoy(at.x, at.z, p.t * (m.dur || 1), p.blast * k * (m.pow || 1), p.r * w * (m.area || 1), m);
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
      mod: { 1: {}, 2: {}, 3: {}, 4: {} }, stock: { 1: 0, 2: 0, 3: 0 },
      speed: 1, guard: 1, boost: 1, tough: 1, leech: 0, over: 0, iframes: 0, hidden: 0, lure: null, pull: null, regen: 0, regenT: 0,
      zones: [], sentries: [], queue: [], orbs: [], auras: [], drones: [], bots: [], storms: [],
    });
    hideEnd = null;
  };

  // Choose the operator and subclass for the run (names that do not exist fall back to the first), and grow its tree.
  // A.TREE stays the same array, so whoever holds it sees the new nodes.
  A.choose = (op, sub) => {
    A.op = OPS[op] ? op : 'pyro';
    A.sub = OPS[A.op].subs[sub] ? sub : Object.keys(OPS[A.op].subs)[0];
    A.shatter = A.op === 'frost';
    TREE.length = 0;
    TREE.push(...plant(A.op, A.sub));
  };

  // XP from a kill (stronger waves pay more). A full bar is a skill point; the next bar is 1.2 times as long.
  A.onKill = e => {
    A.ult = Math.min(A.ultCost(), A.ult + (e.d.boss ? 20 : 1) * A.ultGain);
    if (A.leech) player.hp = Math.min(player.maxHp, player.hp + A.leech);
    A.xp += Math.max(4, Math.sqrt(e.d.score || 10) * 3) * (G.wave.str || 1) * A.xpGain * 1.6;
    let ups = 0;
    while (A.xp >= A.need) { A.xp -= A.need; A.need = Math.round(A.need * 1.2); A.level++; A.sp++; ups++; }
    if (ups) { hud.feed(`LEVEL ${A.level}  ·  ${A.sp} skill point${A.sp > 1 ? 's' : ''}: press L`, 'good'); audio.pickup(); }
  };

  // A node's name, text, sign and picture for this subclass (the skill nodes carry the skill's own name).
  A.nodeInfo = node => { const e = effect(node.eff); return { name: e[0], text: e[1], sign: e[3], icon: e[4] }; };
  A.unlocked = slot => A.spent >= slot * UNLOCK;
  // Can this node take a point now? Its lower nodes must be owned; the last node needs all fifty others.
  A.open = node => (node.id === 50 ? A.own.size >= 50 : !A.own.has(node.id) && node.needs.every(n => A.own.has(n)));
  // Spend a skill point on a node (by id). False when it cannot be bought.
  A.buy = id => {
    const node = TREE[id];
    if (!node || A.sp <= 0 || !A.open(node)) return false;
    const before = [1, 2, 3, 4].filter(A.unlocked).length;
    A.sp--; A.spent++; A.own.add(id);
    effect(node.eff)[2]();
    const now = [1, 2, 3, 4].filter(A.unlocked).length;
    if (now > before) hud.banner(A.def(now)[0].toUpperCase(), `Skill ${now} unlocked: ${A.describe(A.def(now))}`);
    return true;
  };

  A.cast = slot => {
    slot = { q: 1, e: 2, x: 4 }[slot] || +slot;   // the old letters still work for callers that use them
    if (G.state !== 'playing' || player.dead || !A.def(slot)) return false;
    if (!A.unlocked(slot)) { hud.feed(`SKILL ${slot} UNLOCKS AT ${slot * UNLOCK} POINTS SPENT (${A.spent})`, 'head'); return false; }
    const [name, cd, kind, p] = A.def(slot), m = A.mod[slot], mx = !!A.max[slot];
    if (slot === 4) {
      if (A.ult < A.ultCost()) { audio.empty(); return false; }
      A.ult = 0;
    } else {
      if (A.cd[slot] > 0) { audio.empty(); return false; }
      // A second charge: the first cast of the pair costs half a second, the second the whole cooldown.
      if (A.stock[slot] > 0) { A.stock[slot]--; A.cd[slot] = 0.5; }
      else { A.cd[slot] = cd * A.cdMult * A.cdTree * (m.cd || 1) * (mx && kind === 'mine' ? 0.75 : 1); A.stock[slot] = m.charges || 0; }
    }
    // Strength: the tree's skill power, this skill's own node, and the last node's half percents. Reach likewise.
    PRIM[kind](p, A.power * A.pw[slot] * (1 + 0.005 * A.inf), A.reach * (mx ? 1.25 : 1), mx, m);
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
        around(s.x, s.z, a.r, e => { enemies.damage(e, a.dps * 0.35, {}); if ((a.kind === 'shock' || a.slow) && !e.d.boss && !e.dead) e.stag = Math.max(e.stag || 0, a.kind === 'shock' ? 0.3 : 0.15); });
      }
    }

    if (A.lure) {   // the decoy beeps, then blows up in the crowd it gathered
      const l = A.lure;
      l.t -= dt; l.mesh.rotation.y += dt * 4;
      if (l.t <= 0) {
        scene.remove(l.mesh); A.lure = null;
        if (l.blast) G.explode(l.x, 0.8, l.z, l.r, l.blast, true);   // a mine's beeper only draws them
        if (l.stun) around(l.x, l.z, l.r, e => { if (!e.d.boss && !e.dead) e.stag = Math.max(e.stag || 0, l.stun); });
        if (l.ground) zone(l.x, l.z, l.r * 0.7, 6, 60, 'fire');
        if (l.echo) later(0.6, () => G.explode(l.x, 0.8, l.z, l.r, l.blast * l.echo, true));
      }
    }
    if (A.pull) {
      const q = A.pull;
      q.t -= dt; q.tick -= dt;
      q.mesh.scale.setScalar(0.6 + Math.max(0, 3.5 - q.t) * 0.35); q.mesh.rotation.y += dt * 9;
      around(q.x, q.z, q.r, e => { if (!e.inst && !e.d.boss) { const d = Math.hypot(q.x - e.pos.x, q.z - e.pos.z) || 1; e.vx += (q.x - e.pos.x) / d * 30 * dt; e.vz += (q.z - e.pos.z) / d * 30 * dt; } });   // the horde is pulled by its own update
      if (q.grind && q.tick <= 0) { q.tick = 0.35; around(q.x, q.z, q.r * 0.4, e => enemies.damage(e, q.grind * 0.35, {})); }
      if (q.t <= 0) { scene.remove(q.mesh); A.pull = null; if (q.boom) G.explode(q.x, 1, q.z, q.R, q.boom, true); if (q.rift) zone(q.x, q.z, q.r * 0.6, 5, 30, 'rift'); }
    }

    for (let i = A.storms.length - 1; i >= 0; i--) {
      const st = A.storms[i];
      st.t -= dt; st.acc += dt;
      if (st.t <= 0) { A.storms.splice(i, 1); continue; }
      if (st.follow) { st.x = s.x; st.z = s.z; }
      while (st.acc >= st.gap) {
        st.acc -= st.gap;
        let e = null, seen = 0;   // one of those inside, each as likely as the next, without building a list
        for (const q of enemies.list) if (!q.dead && Math.hypot(q.pos.x - st.x, q.pos.z - st.z) < st.r && Math.random() * ++seen < 1) e = q;
        if (!e) break;
        fx.tracer([e.pos.x + rand(-1, 1), Math.min(level.ceil, 18), e.pos.z + rand(-1, 1)], [e.pos.x, 0.5, e.pos.z], st.color);
        G.explode(e.pos.x, 0.6, e.pos.z, st.R, st.dmg, true);
        if (!e.dead && !e.d.boss) { if (st.stun) e.stag = Math.max(e.stag || 0, st.stun); if (st.freeze) { e.stag = Math.max(e.stag || 0, st.freeze); e.frozen = Math.max(e.frozen || 0, st.freeze); } }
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
        b.cool = b.hit;
        around(b.x, b.z, b.r, e => { enemies.damage(e, b.dmg, { dx: e.pos.x - b.x, dz: e.pos.z - b.z, boom: true }); if (b.stun && !e.d.boss && !e.dead) e.stag = Math.max(e.stag || 0, b.stun); });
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
      if (z.t <= 0) { scene.remove(z.mesh); A.zones.splice(i, 1); if (z.pop) G.explode(z.x, 0.8, z.z, z.r, z.pop, true); continue; }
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
      t.cool = t.rate;
      let best = null, bd = t.range;
      around(t.x, t.z, t.range, (e, d) => { if (d < bd) { bd = d; best = e; } });
      if (!best) continue;
      const from = [t.x, 0.92, t.z], to = [best.pos.x, best.pos.y + best.d.h * 0.6, best.pos.z];
      t.mesh.rotation.y = Math.atan2(to[0] - from[0], to[2] - from[2]);
      if (!level.los(from, to)) continue;
      fx.tracer(from, to, 0xffe2a0);
      audio.sentry({ x: t.x, z: t.z });
      if (t.rockets && t.rocketT <= 0 && bd > 5) { t.rocketT = t.rgap; fx.tracer(from, to, 0xff8a2a); G.explode(to[0], 0.6, to[2], 4, 150, true); }
      enemies.damage(best, t.dmg, { dx: to[0] - from[0], dz: to[2] - from[2], x: to[0], y: to[1], z: to[2] });
    }
  };

  // Grows the tree of all thirty subclasses and throws on the first that breaks a rule. Leaves the subclass in play as it was.
  A.selfTest = () => {
    const was = [A.op, A.sub], seen = new Set();
    const ICONS = new Set('arrow_clockwise arrow_cross arrow_reserve arrow_right award book_open bow campfire card_target character crown_a dice_shield dice_sword dollar exploding fastForward fire flag_triangle flask_full gear hand hexagon hexagon_in hourglass pawns pouch power resource_iron shield signal3 spinner star structure_tower structure_wall suit_hearts sword tag_infinite target tokens_stack warning wrench zoomIn'.split(' '));
    try {
      for (const op in OPS) for (const sub in OPS[op].subs) {
        A.choose(op, sub);
        const bad = why => { throw new Error(`abilities.selfTest, ${op}/${sub}: ${why}`); }, count = {}, own = new Set();
        let mods = 0;
        if (TREE.length !== 51) bad(TREE.length + ' nodes');
        TREE.forEach((n, i) => {
          if (n.id !== i) bad(`node ${i} has id ${n.id}`);
          if (!BRANCHES[n.branch]) bad(`node ${i} is on no branch`);
          for (const d of n.needs) if (d === i || !TREE[d] || d === 50) bad(`node ${i} needs ${d}`);
          if (!(n.x >= 40 && n.x <= 960 && n.y >= 20 && n.y <= 600)) bad(`node ${i} is off the sheet at ${n.x}, ${n.y}`);
          for (let j = 0; j < i; j++) if (Math.hypot(n.x - TREE[j].x, n.y - TREE[j].y) < 34) bad(`nodes ${j} and ${i} are closer than 34`);
          if (i && i < 49 && n.y <= TREE[49].y) bad(`node ${i} is above the crown`);
          const info = A.nodeInfo(n), q = /^m([1-4]):(\w+)$/.exec(n.eff);
          if (!info.name || !info.text || !info.sign || /undefined|NaN/.test(info.name + info.text)) bad(`node ${i} (${n.eff}) has no proper name or text`);
          if (!ICONS.has(info.icon)) bad(`node ${i} (${n.eff}) has the icon ${info.icon}`);
          if (q) { mods++; if (q[2] !== 'haste' && !MODS[A.def(+q[1])[2]].some(r => r[0] === q[2])) bad(`node ${i}: ${n.eff} is no modifier of skill ${q[1]}`); }
          else if (!EFF[n.eff] && !/^[sS][1-4]$/.test(n.eff)) bad(`node ${i} has the unknown effect ${n.eff}`);
          count[n.eff] = (count[n.eff] || 0) + 1;
        });
        for (const n of [1, 2, 3, 4]) for (const e of ['s' + n, 'S' + n]) if (count[e] !== 1) bad(`${count[e] || 0} nodes ${e}`);
        for (const e in count) if (/^m\d:/.test(e) && count[e] > 1) bad(`${e} twice`);
        if (count.root !== 1 || count.apex !== 1 || count.inf !== 1 || TREE[0].eff !== 'root' || TREE[0].needs.length || TREE[50].eff !== 'inf') bad('root, crown or last node out of place');
        if (mods < 14) bad(`only ${mods} modifier nodes`);
        // Node 50 needs node 49 in the graph, and A.open asks for all fifty others on top of that (own.size >= 50).
        if (TREE[50].needs.join() !== '49' || TREE[50].x !== TREE[49].x || TREE[50].y >= TREE[49].y) bad('the last node does not sit above the crown and need it');
        // Buy whatever is open until nothing is: the fifty must all fall, and the last node must stay shut until then.
        for (let more = true; more;) {
          more = false;
          for (const n of TREE) if (n.id !== 50 && !own.has(n.id) && n.needs.every(d => own.has(d))) { own.add(n.id); more = true; }
        }
        if (own.size !== 50) bad(`only ${own.size} of the fifty nodes can be reached from the root`);
        const key = TREE.map(n => n.eff + '@' + n.x + ',' + n.y + '<' + n.needs).join('|');
        if (seen.has(key)) bad('the same tree as another subclass');
        seen.add(key);
      }
    } finally { A.choose(was[0], was[1]); }
    return seen.size + ' trees pass';
  };

  return A;
})();

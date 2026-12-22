'use strict';
// Horde events: a supply drop to reach, a zone to hold, and the extraction that ends a run.

const events = (() => {
  const EV = { cur: null };   // cur: { kind, x, z, t, need, progress }
  let scene = null, beacon = null, crate = null, ring = null;

  EV.init = sc => {
    scene = sc;
    const glow = new THREE.MeshBasicMaterial({ color: 0xffd24d, transparent: true, opacity: 0.2, depthWrite: false });
    beacon = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 0.8, WALL_H, 12), glow);
    crate = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.8, 1.1), new THREE.MeshStandardMaterial({ color: 0x3f6a3a, emissive: 0x1a3a16, roughness: 0.6, flatShading: true }));
    ring = new THREE.Mesh(new THREE.RingGeometry(0.94, 1, 40), new THREE.MeshBasicMaterial({ color: 0xffd24d, transparent: true, opacity: 0.8, side: THREE.DoubleSide, depthWrite: false }));
    ring.rotation.x = -Math.PI / 2;
    for (const m of [beacon, crate, ring]) { m.visible = false; scene.add(m); }
  };

  function show(e) {
    beacon.visible = true; beacon.position.set(e.x, WALL_H / 2, e.z);
    crate.visible = e.kind === 'supply' || e.kind === 'generator' || e.kind === 'rescue'; crate.position.set(e.x, 0.4, e.z);
    crate.scale.setScalar(e.kind === 'generator' ? 1.7 : 1);
    ring.visible = e.kind === 'hold' || e.kind === 'escape'; ring.position.set(e.x, 0.06, e.z); ring.scale.setScalar(e.r);
  }

  // A beacon on its own, for a mission's destination.
  EV.mark = (x, z) => { beacon.visible = true; beacon.position.set(x, WALL_H / 2, z); };
  EV.clear = () => { EV.cur = null; enemies.goalB = null; for (const m of [beacon, crate, ring]) m.visible = false; };

  // A walkable spot the player can reach, between lo and hi metres away.
  function spot(lo, hi) {
    const p = player.pos, f = level.field(level.cell(p.x, p.z));
    for (let k = 0; k < 80; k++) {   // sample the ring around the player, which also works on the huge maps
      const a = rand(6.283), d = rand(lo, hi), x = p.x + Math.cos(a) * d, z = p.z + Math.sin(a) * d;
      if (x < 3 || z < 3 || x > level.W * CELL - 3 || z > level.H * CELL - 3) continue;
      const i = level.cell(x, z);
      if (f[i] >= 0) return level.center(i);
    }
    return level.center(level.cell(p.x, p.z));
  }

  EV.start = kind => {
    let e;
    if (kind === 'supply') e = Object.assign(spot(22, 42), { kind, r: 2.2, t: 50, title: 'SUPPLY DROP', text: 'Reach the supply crate' });
    else if (kind === 'hold') e = Object.assign(spot(18, 34), { kind, r: 6, t: 90, need: 18, progress: 0, title: 'HOLD THE ZONE', text: 'Stand in the marked zone' });
    else if (kind === 'rescue') e = Object.assign(spot(24, 44), { kind, r: 2.4, t: 70, title: 'SURVIVOR', text: 'Reach the survivor' });
    else if (kind === 'generator') {
      // Part of the horde turns on a generator near the player: keep it alive for a minute.
      e = Object.assign(spot(8, 14), { kind, r: 1.3, t: 60, hp: 700, title: 'DEFEND THE GENERATOR', text: 'Keep the generator running' });
      enemies.goalB = { x: e.x, z: e.z, r: 1.2, hit: d => { e.hp -= d; } };
    } else e = { kind: 'escape', x: level.exit.x, z: level.exit.z, r: 3.5, t: 0, title: 'EXTRACTION', text: 'Reach the extraction point' };
    EV.cur = e;
    show(e);
    hud.banner(e.title, e.text + (e.t ? `: ${e.t} seconds` : '. They will not stop coming.'));
    audio.switchOn();
  };

  function reward(e) {
    const w = weapons;
    if (e.kind === 'rescue') {
      allies.add(e.x, e.z); G.points += 500;
      hud.banner('SURVIVOR RESCUED', 'They will fight beside you. +500 points');
    } else if (e.kind === 'generator') {
      G.build.bars += 2; G.build.turrets++; G.points += 1000;
      hud.banner('GENERATOR SAVED', '+1000 points, 2 barricades and a turret');
    } else if (e.kind === 'supply') {
      pickups.fillAmmo(); w.grenades = w.maxGrenades; w.mines = Math.min(w.maxMines, w.mines + 2); G.points += 400;
      vehicle.service();
      hud.banner('SUPPLIES SECURED', 'Ammo and grenades filled, 2 mines, vehicles refuelled, +400 points');
    } else {
      abilities.ult = abilities.ultCost(); player.hp = Math.min(player.maxHp, player.hp + 40); G.points += 600;
      hud.banner('ZONE HELD', 'Ultimate charged, +40 health, +600 points');
    }
    G.stats.score += 500;
    G.points += 250;  // and a bonus from the trader
    audio.pickup();
  }

  // Line for the HUD while an event runs.
  EV.line = () => {
    const e = EV.cur;
    if (!e) return '';
    const d = Math.round(Math.hypot(e.x - player.pos.x, e.z - player.pos.z));
    if (e.kind === 'hold') return `${e.text}: ${Math.floor(e.progress)} / ${e.need} s  ·  ${d} m  ·  ${Math.ceil(e.t)} s left`;
    if (e.kind === 'generator') return `${e.text}: ${Math.max(0, Math.round(e.hp / 7))}%  ·  ${d} m  ·  ${Math.ceil(e.t)} s left`;
    return `${e.text}  ·  ${d} m` + (e.t ? `  ·  ${Math.ceil(e.t)} s left` : '');
  };

  EV.update = dt => {
    const e = EV.cur;
    if (!e) return;
    const inside = Math.hypot(e.x - player.pos.x, e.z - player.pos.z) < e.r;
    beacon.material.opacity = 0.14 + 0.1 * Math.sin(G.time * 4);
    if (e.kind === 'escape') { if (inside) { EV.clear(); G.winRun(); } return; }
    e.t -= dt;
    if (e.kind === 'generator') {
      if (e.hp <= 0) { hud.banner('GENERATOR LOST', 'They tore it apart.'); G.explode(e.x, 0.8, e.z, 5, 120, 0.4); EV.clear(); }
      else if (e.t <= 0) { reward(e); EV.clear(); }
      return;
    }
    if (e.kind === 'hold' && inside) e.progress += dt;
    if (e.kind === 'hold' ? e.progress >= e.need : inside) { reward(e); EV.clear(); }
    else if (e.t <= 0) { hud.banner(e.kind === 'supply' ? 'SUPPLIES LOST' : e.kind === 'rescue' ? 'SURVIVOR LOST' : 'ZONE LOST', 'Too slow.'); EV.clear(); }
  };

  return EV;
})();

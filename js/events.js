'use strict';
// Horde events: a supply drop to reach, a zone to hold, and the extraction that ends a run.
// In co-op the host runs the event and shares it: guests show the same beacon, HUD line and timer,
// and every player is rewarded on their own PC when it is won.

const events = (() => {
  const EV = { cur: null };   // cur: { kind, x, z, r, t, need, progress, hp, remote }
  let scene = null, beacon = null, crate = null, ring = null;

  // Title and HUD text of each kind: the host starts from it and a guest rebuilds the event from it.
  const INFO = {
    supply: { title: 'SUPPLY DROP', text: 'Reach the supply crate' },
    hold: { title: 'HOLD THE ZONE', text: 'Stand in the marked zone' },
    rescue: { title: 'SURVIVOR', text: 'Reach the survivor' },
    generator: { title: 'DEFEND THE GENERATOR', text: 'Keep the generator running' },
    escape: { title: 'EXTRACTION', text: 'Reach the extraction point' },
  };

  EV.init = sc => {
    scene = sc;
    const glow = new THREE.MeshBasicMaterial({ color: 0xffd24d, transparent: true, opacity: 0.2, depthWrite: false });
    beacon = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 0.8, WALL_H, 12), glow);
    crate = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.8, 1.1), new THREE.MeshStandardMaterial({ color: 0x3f6a3a, emissive: 0x1a3a16, roughness: 0.6, flatShading: true }));
    ring = new THREE.Mesh(new THREE.RingGeometry(0.94, 1, 40), new THREE.MeshBasicMaterial({ color: 0xffd24d, transparent: true, opacity: 0.8, side: THREE.DoubleSide, depthWrite: false }));
    ring.rotation.x = -Math.PI / 2;
    for (const m of [beacon, crate, ring]) { m.visible = false; scene.add(m); }
  };

  // Beacon, banner and sound of an event that begins, on the host and on a guest alike.
  function announce(e) {
    beacon.visible = true; beacon.position.set(e.x, WALL_H / 2, e.z);
    crate.visible = e.kind === 'supply' || e.kind === 'generator' || e.kind === 'rescue'; crate.position.set(e.x, 0.4, e.z);
    crate.scale.setScalar(e.kind === 'generator' ? 1.7 : 1);
    ring.visible = e.kind === 'hold' || e.kind === 'escape'; ring.position.set(e.x, 0.06, e.z); ring.scale.setScalar(e.r);
    // ceil: a guest who joins late gets the seconds left as a fraction
    hud.banner(e.title, e.text + (e.t ? `: ${Math.ceil(e.t)} seconds` : '. They will not stop coming.'));
    audio.switchOn();
  }

  // Co-op: only the host sends, and only its own supply, hold and generator events (escape and rescue never start in co-op).
  const shared = e => net.host && !e.remote && e.kind !== 'escape' && e.kind !== 'rescue';
  const send = e => net.share({ t: 'ev', k: e.kind, x: e.x, z: e.z, r: e.r, tt: e.t, need: e.need || 0, p: e.progress || 0, hp: Math.max(0, e.hp || 0) });

  // Every ending goes through here, so the host tells the guests exactly once: 1 won, 0 lost, 2 cleared without a result.
  function end(o) {
    if (EV.cur && shared(EV.cur)) net.share({ t: 'evEnd', o });
    EV.cur = null; enemies.goalB = null; for (const m of [beacon, crate, ring]) m.visible = false;
  }

  // A beacon on its own, for a mission's destination.
  EV.mark = (x, z) => { beacon.visible = true; beacon.position.set(x, WALL_H / 2, z); };
  EV.clear = () => end(2);

  // A walkable spot a player can reach, between lo and hi metres away.
  function spot(lo, hi) {
    const p = net.host ? net.anyPos() : player.pos, f = level.field(level.cell(p.x, p.z));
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
    if (kind === 'supply') e = Object.assign(spot(22, 42), { kind, r: 2.2, t: 50 });
    else if (kind === 'hold') e = Object.assign(spot(18, 34), { kind, r: 6, t: 90, need: 18, progress: 0 });
    else if (kind === 'rescue') e = Object.assign(spot(24, 44), { kind, r: 2.4, t: 70 });
    else if (kind === 'generator') {
      // Part of the horde turns on a generator near the player: keep it alive for a minute.
      e = Object.assign(spot(8, 14), { kind, r: 1.3, t: 60, hp: 700 });
      enemies.goalB = { x: e.x, z: e.z, r: 1.2, hit: d => { e.hp -= d; } };
    } else e = { kind: 'escape', x: level.exit.x, z: level.exit.z, r: 3.5, t: 0 };
    EV.cur = Object.assign(e, INFO[e.kind]);
    announce(e);
    if (shared(e)) { e.sync = 1; send(e); }   // sync: seconds until the host sends the state again
  };

  // Co-op guest: the host's event, sent when it starts and then once a second (which is how a late guest learns of it).
  EV.remote = s => {
    const e = EV.cur;
    if (e && e.kind === s.kind && e.x === s.x && e.z === s.z) { e.t = s.t; e.progress = s.progress; e.hp = s.hp; return; }
    EV.cur = Object.assign({ remote: true }, s, INFO[s.kind]);
    announce(EV.cur);
  };

  // Co-op guest: the host's event is over. 1 won, 0 lost, 2 cleared without a result.
  EV.remoteEnd = o => {
    const e = EV.cur;
    if (!e || !e.remote) return;
    if (o === 1) reward(e);
    else if (o === 0) lost(e);
    end(2);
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

  function lost(e) {
    if (e.kind === 'generator') hud.banner('GENERATOR LOST', 'They tore it apart.');
    else hud.banner(e.kind === 'supply' ? 'SUPPLIES LOST' : e.kind === 'rescue' ? 'SURVIVOR LOST' : 'ZONE LOST', 'Too slow.');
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
    beacon.material.opacity = 0.14 + 0.1 * Math.sin(G.time * 4);
    if (e.remote) { e.t = Math.max(0, e.t - dt); return; }   // a guest only counts down for the HUD: the host decides how it ends
    // Co-op host: any living player in the zone counts (a hidden one too: the dead cannot see them, the crate can).
    const near = p => !p.dead && Math.hypot(e.x - p.pos.x, e.z - p.pos.z) < e.r;
    const inside = near(player) || (net.host && [...net.players.values()].some(near));
    if (e.kind === 'escape') { if (inside) { EV.clear(); G.winRun(); } return; }
    // Sent before this frame's changes, so the guests never get the state of an event that has just ended.
    if (shared(e) && (e.sync -= dt) <= 0) { e.sync = 1; send(e); }
    e.t -= dt;
    if (e.kind === 'generator') {
      if (e.hp <= 0) {
        lost(e);
        net.env = true;   // co-op: this blast is the horde's doing, so it hurts every player near it
        G.explode(e.x, 0.8, e.z, 5, 120, 0.4);
        net.env = false;
        end(0);
      }
      else if (e.t <= 0) { reward(e); end(1); }
      return;
    }
    if (e.kind === 'hold' && inside) e.progress += dt;
    if (e.kind === 'hold' ? e.progress >= e.need : inside) { reward(e); end(1); }
    else if (e.t <= 0) { lost(e); end(0); }
  };

  return EV;
})();

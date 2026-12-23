'use strict';
// Pickups: health, armour, ammo, grenades and the two weapons hidden in the side rooms.
// In co-op they are shared: every pickup has an id, and drops and collects are sent to the other players.

const pickups = (() => {
  const KINDS = {
    health: { color: 0x4dff7a, label: '+ HEALTH' }, armor: { color: 0x4db8ff, label: '+ ARMOUR' },
    ammo: { color: 0xffd24d, label: '+ AMMO' }, grenade: { color: 0xff6a3a, label: '+ GRENADE' },
    shotgun: { color: 0xf2f2f2, label: 'GRAVEDIGGER' }, rifle: { color: 0xf2f2f2, label: 'NEEDLE' }, arc: { color: 0x6ac0ff, label: 'ARCLIGHT' },
  };
  const BOX = new THREE.BoxGeometry(1, 1, 1), RING = new THREE.RingGeometry(0.42, 0.52, 20);
  const mats = {};
  const P = { list: [], KINDS };
  let scene = null, seq = 0;   // seq numbers the drops made on this PC

  function model(kind) {
    const c = KINDS[kind].color;
    const m = mats[kind] || (mats[kind] = {
      body: new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 0.55, roughness: 0.5, flatShading: true }),
      ring: new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.5, side: THREE.DoubleSide, depthWrite: false }),
    });
    const g = new THREE.Group(), body = new THREE.Group();
    const b = (w, h, d, x, y, z) => { const p = new THREE.Mesh(BOX, m.body); p.scale.set(w, h, d); p.position.set(x, y, z); body.add(p); };
    if (kind === 'health') { b(0.5, 0.16, 0.16, 0, 0, 0); b(0.16, 0.5, 0.16, 0, 0, 0); }
    else if (kind === 'armor') { const o = new THREE.Mesh(new THREE.OctahedronGeometry(0.3, 0), m.body); o.scale.set(1, 1.2, 0.5); body.add(o); }
    else if (kind === 'ammo') { b(0.42, 0.26, 0.26, 0, 0, 0); b(0.1, 0.3, 0.3, 0, 0, 0); }
    else if (kind === 'grenade') { body.add(new THREE.Mesh(new THREE.IcosahedronGeometry(0.17, 0), m.body)); b(0.06, 0.1, 0.06, 0, 0.2, 0); }
    else { b(kind === 'rifle' ? 1.1 : 0.9, 0.09, 0.09, 0, 0, 0); b(0.3, 0.16, 0.08, -0.4, -0.06, 0); b(0.08, 0.2, 0.07, -0.12, -0.12, 0); }
    const ring = new THREE.Mesh(RING, m.ring);
    ring.rotation.x = -Math.PI / 2; ring.position.y = 0.04;
    g.add(body, ring);
    return { g, body };
  }

  function add(kind, x, z, temp, id) {
    const pk = Object.assign(model(kind), { id, kind, x, z, active: true, temp: !!temp, life: 22, ph: rand(6) });
    pk.g.position.set(x, 0, z);
    scene.add(pk.g);
    P.list.push(pk);
    return pk;
  }

  P.init = sc => { scene = sc; };
  P.reset = () => {
    for (const pk of P.list) scene.remove(pk.g);
    P.list.length = 0;
    seq = 0;
    // level.spots is the same list on every PC, so its index is the shared id of a fixed pickup.
    level.spots.forEach((s, i) => add(s.kind, s.x, s.z, false, i));
  };
  // Enemy drop: disappears after a while. The seat number in the id keeps it unique without asking the host.
  P.drop = (kind, x, z) => {
    const id = 1000 + net.me * 100000 + seq;
    seq = (seq + 1) % 100000;
    net.share({ t: 'drop', id, k: kind, x, z });
    return add(kind, x, z, true, id);
  };

  // A taken pickup: a drop leaves for good, a fixed one hides until the next refill.
  function remove(i) {
    const pk = P.list[i];
    if (pk.temp) { scene.remove(pk.g); P.list.splice(i, 1); } else { pk.active = false; pk.g.visible = false; }
  }
  // shortcut: two players on the same pickup in the same instant both get it, one taken just as a wave starts can
  // stay hidden for the others until the next wave, and a player who joins mid-wave does not know what was already
  // taken until the next refill, upgrade to host-decided pickups if players notice.
  // Co-op, from net.js: another player's kill dropped loot, or another player took a pickup.
  P.remoteDrop = (id, kind, x, z) => { add(kind, x, z, true, id); };
  P.take = id => { const i = P.list.findIndex(pk => pk.id === id); if (i >= 0) remove(i); };
  // New wave: every fixed pickup comes back.
  P.refill = () => { for (const pk of P.list) if (!pk.temp) { pk.active = true; pk.g.visible = true; } };

  function addAmmo(keys, factor) {
    let got = false;
    for (const k of keys) {
      const s = weapons.inv[k], d = weapons.DEFS[k];
      if (!s.owned || s.reserve >= d.max) continue;
      s.reserve = Math.min(d.max, s.reserve + Math.ceil(d.mag * factor * G.mods.loot));
      got = true;
    }
    return got;
  }
  P.fillAmmo = () => { for (const k of weapons.ORDER) { const s = weapons.inv[k]; if (s.owned) s.reserve = weapons.DEFS[k].max; } };

  // Returns true when the pickup was useful and is consumed.
  function collect(pk) {
    const p = player, k = pk.kind;
    if (k === 'health') { if (p.hp >= p.maxHp) return false; p.hp = Math.min(p.maxHp, p.hp + 35 * G.mods.loot); }
    else if (k === 'armor') { if (p.armor >= p.maxArmor) return false; p.armor = Math.min(p.maxArmor, p.armor + 50 * G.mods.loot); }
    else if (k === 'ammo') { if (!addAmmo(weapons.ORDER, 1.5)) return false; }
    else if (k === 'grenade') { if (weapons.grenades >= weapons.maxGrenades) return false; weapons.grenades++; }
    else { G.points += 150; hud.feed('+$150', 'good'); }   // an old weapon crate: guns come from the trader now, so it pays cash
    return true;
  }

  P.update = dt => {
    const p = player;
    for (let i = P.list.length - 1; i >= 0; i--) {
      const pk = P.list[i];
      if (!pk.active) continue;
      pk.body.position.y = 0.75 + Math.sin(G.time * 2.2 + pk.ph) * 0.1;
      pk.body.rotation.y += dt * 1.6;
      if (pk.temp && pk.kind !== 'arc') {   // the boss's weapon drop never expires
        pk.life -= dt;
        pk.g.visible = pk.life > 4 || Math.sin(pk.life * 14) > 0;   // blink before vanishing
        if (pk.life <= 0) { scene.remove(pk.g); P.list.splice(i, 1); continue; }
      }
      if (p.dead || Math.hypot(p.pos.x - pk.x, p.pos.z - pk.z) > 1.3 || p.pos.y > 1.6) continue;
      if (!collect(pk)) continue;
      audio.pickup();
      hud.feed(KINDS[pk.kind].label, 'good');
      net.share({ t: 'pk', id: pk.id });
      remove(i);
    }
  };

  return P;
})();

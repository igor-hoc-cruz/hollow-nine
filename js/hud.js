'use strict';
// HUD: bars, ammo, crosshair, hit markers, damage direction, minimap, banners and menu screens.

const hud = (() => {
  const $ = id => document.getElementById(id);
  const cache = new Map();
  // DOM is only touched when a value really changes.
  const set = (id, text) => { if (cache.get(id) !== text) { cache.set(id, text); $(id).textContent = text; } };
  const style = (id, prop, v) => { const k = id + prop; if (cache.get(k) !== v) { cache.set(k, v); $(id).style.setProperty(prop, v); } };
  const cls = (id, name, on) => { const k = id + '.' + name; if (cache.get(k) !== on) { cache.set(k, on); $(id).classList.toggle(name, on); } };
  const S = 4;   // minimap pixels per tile
  let base = null, mctx = null, bannerT = 0, flashA = 0, pend = 0, jolt = 0, view = 0;

  const H = {
    init() {
      H.buildMap();
      weapons.ORDER.forEach((k, i) => {
        const el = document.createElement('span');
        el.id = 'slot-' + k;
        $('slots').appendChild(el);
      });
    },

    // Redraws the static minimap layer; called whenever a map is loaded.
    buildMap() {
      const c = $('minimap');
      // Huge maps show a radar: a window of the map that follows the player.
      view = level.big ? 56 : 0;
      c.width = (view || level.W) * S; c.height = (view || level.H) * S;
      c.style.aspectRatio = view ? '1' : level.W + ' / ' + level.H;
      mctx = c.getContext('2d');
      base = document.createElement('canvas');
      base.width = level.W * S; base.height = level.H * S;
      const g = base.getContext('2d');
      g.fillStyle = 'rgba(6,10,8,0.85)'; g.fillRect(0, 0, base.width, base.height);
      for (let z = 0; z < level.H; z++) for (let x = 0; x < level.W; x++) {
        const ch = level.MAP[z][x];
        if (ch === '#') g.fillStyle = '#4a5a52'; else if (ch === 'T') g.fillStyle = '#21402a'; else if (ch === 'X') g.fillStyle = '#6a4a34'; else if (ch === 'w') g.fillStyle = '#0c2733'; else if ('cCptdo'.includes(ch)) g.fillStyle = '#26302b'; else continue;
        g.fillRect(x * S, z * S, S, S);
      }
    },

    // Shows the overlay that belongs to a game state and hides the rest.
    screen(state) {
      const id = state === 'paused' ? 'pause' : state;
      for (const o of ['menu', 'pause', 'trader', 'tree', 'dead', 'won']) $(o).hidden = o !== id;
      $('hud').hidden = state === 'menu';
    },

    // Hits are only noted here and shown once per frame: a shotgun into a horde can land dozens at once.
    // 1 body, 2 head, 3 kill, 4 kill by a headshot: the strongest of the frame is the one shown.
    hit(kill, head) { pend = Math.max(pend, kill ? (head ? 4 : 3) : head ? 2 : 1); },
    // A blast close by: the whole HUD jumps, k from 0 to 1 (shown once per frame, like the hits).
    punch(k) { jolt = Math.max(jolt, k); },

    // Red arc pointing at whatever hurt the player.
    damage(from) {
      flashA = 0.6;
      // Blood spatters on the visor and slowly fades.
      for (let i = 0, box = $('blood'); i < 2 && box.children.length < 14; i++) {
        const b = document.createElement('b'), size = rand(60, 190), edge = Math.random() < 0.5;
        b.style.cssText = `width:${size}px;height:${size * rand(0.6, 1.1)}px;left:${edge ? pick([rand(0, 14), rand(80, 94)]) : rand(5, 90)}%;top:${edge ? rand(5, 85) : pick([rand(0, 12), rand(74, 90)])}%;transform:rotate(${rand(360)}deg)`;
        box.appendChild(b);
        setTimeout(() => b.remove(), 3800);
      }
      if (!from) return;
      if ($('dmg').children.length > 4) return;
      const p = player, dx = from.x - p.pos.x, dz = from.z - p.pos.z;
      const sy = Math.sin(p.yaw), cy = Math.cos(p.yaw);
      const ang = Math.atan2(dx * cy - dz * sy, -dx * sy - dz * cy);   // right component, forward component
      const el = document.createElement('i');
      el.style.transform = `rotate(${ang}rad)`;
      $('dmg').appendChild(el);
      setTimeout(() => el.remove(), 900);
    },

    banner(text, sub) {
      $('banner-main').textContent = text;
      $('banner-sub').textContent = sub || '';
      $('banner').classList.add('on');
      bannerT = 3;
    },

    feed(text, kind) {
      const el = document.createElement('div');
      el.textContent = text;
      if (kind) el.className = kind;
      const f = $('feed');
      f.appendChild(el);
      while (f.children.length > 5) f.firstChild.remove();
      setTimeout(() => el.remove(), 2600);
    },

    update(dt) {
      if (G.state === 'menu') return;
      if (pend) {
        const el = $('hit');
        el.className = '';
        void el.offsetWidth;   // restart the CSS animation
        el.className = 'on' + (pend > 2 ? ' kill' : '') + (pend === 2 || pend === 4 ? ' head' : '');
        audio.hit(pend > 2, pend === 2 || pend === 4);
        pend = 0;
      }
      if (jolt) {
        const el = $('hud');
        el.style.setProperty('--jolt', (1 + jolt * 0.03).toFixed(3));
        el.classList.remove('jolt'); void el.offsetWidth; el.classList.add('jolt');
        jolt = 0;
      }
      const p = player, w = weapons, d = w.DEFS[w.cur], s = w.inv[w.cur];

      // Skill bar: three cooldowns and the ultimate's charge; the XP bar and the money.
      const ab = abilities, cost = ab.ultCost();
      for (const k of [1, 2, 3, 4]) { const im = $('ab-' + k + '-i'), src = `assets/icons/${ab.ICON[ab.def(k)[2]] || 'star'}.png`; if (im.getAttribute('src') !== src) im.src = src; }
      for (const k of [1, 2, 3]) {
        set('ab-' + k + '-n', ab.def(k)[0]);
        set('ab-' + k + '-s', !ab.unlocked(k) ? `LOCKED ${ab.spent}/${k * ab.UNLOCK}` : ab.cd[k] > 0 ? Math.ceil(ab.cd[k]) + 's' : 'READY');
        cls('ab-' + k, 'ready', ab.unlocked(k) && ab.cd[k] <= 0);
      }
      set('ab-4-n', ab.def(4)[0]);
      set('ab-4-s', !ab.unlocked(4) ? `LOCKED ${ab.spent}/${4 * ab.UNLOCK}` : ab.ult >= cost ? 'READY' : `${Math.floor(ab.ult)} / ${cost}`);
      cls('ab-4', 'ready', ab.unlocked(4) && ab.ult >= cost);
      cls('hud', 'over', ab.over > 0);
      set('xp-n', `LV ${ab.level}` + (ab.sp ? `  ·  ${ab.sp} POINT${ab.sp > 1 ? 'S' : ''}: L` : ''));
      style('xp-fill', 'width', Math.round(ab.xp / ab.need * 100) + '%');
      set('money', '$ ' + Math.floor(G.points));
      set('kills', level.horde ? G.stats.kills + ' KILLS' + (allies.list.length ? `  ·  ${allies.list.length} survivor${allies.list.length > 1 ? 's' : ''}` : '') : '');
      set('hp-num', String(Math.ceil(p.hp)));
      style('hp-fill', 'width', Math.round(p.hp / p.maxHp * 100) + '%');
      set('ar-num', String(Math.ceil(p.armor)));
      style('ar-fill', 'width', Math.round(p.armor / p.maxArmor * 100) + '%');
      style('bt-fill', 'width', Math.round(p.battery) + '%');
      cls('vitals', 'low', p.hp < 35);

      set('wname', d.name);
      set('mag', d.melee ? 'BLADE' : String(s.mag));
      set('res', s.reserve === Infinity ? '/ ∞' : '/ ' + s.reserve);
      cls('mag', 'low', !d.melee && s.mag <= Math.ceil(w.magSize(w.cur) * 0.25));
      set('nades', '◆'.repeat(w.grenades) + '◇'.repeat(Math.max(0, w.maxGrenades - w.grenades)) + (w.mines ? '  ' + '▲'.repeat(w.mines) : '') +
        (G.build.bars ? `  H×${G.build.bars}` : '') + (G.build.turrets ? `  Y×${G.build.turrets}` : ''));
      w.ORDER.forEach((k, i) => { set('slot-' + k, '567890-='[i] + ' ' + w.DEFS[k].name); cls('slot-' + k, 'own', w.inv[k].owned); cls('slot-' + k, 'cur', k === (w.next || w.cur)); });
      // Objective line with distance, and the prompt when the switch is in reach.
      const o = G.objective, sw = o && level.switches[o.sw], od = sw ? Math.hypot(sw.x - p.pos.x, sw.z - p.pos.z) : 0;
      const ev = events.cur;
      // The wall's health is always shown; the base's only once it is damaged and nothing else needs the line.
      const wh = level.wallCells.length ? level.wallHp() : null, wp = wh ? Math.round(wh.hp / wh.max * 100) : 100;
      const line = level.wallZ ? `THE WALL: ${wp}%` : o ? `${o.text}  ·  ${Math.round(od)} m` : G.missionLine || events.line() || (wp < 100 ? `BASE: ${wp}%` : '');
      set('objective', line);
      cls('objective', 'danger', wp < 40 && (line.startsWith('THE WALL') || line.startsWith('BASE')));
      cls('hud', 'ghost', ab.hidden > 0);
      const vp = vehicle.prompt(), car = vehicle.car, mt = vehicle.mount;
      const shopD = level.shop ? Math.hypot(level.shop.x - p.pos.x, level.shop.z - p.pos.z) : 99;
      set('hint', car ? `${car.d.name} ${Math.max(0, Math.round(car.hp / car.d.hp * 100))}%  ·  ${car.fuel > 0 ? 'fuel ' + Math.ceil(car.fuel) + '%' : 'OUT OF FUEL'}  ·  W S drive, A D steer  ·  E to get out`
        : mt ? `HEAVY GUN  ·  heat ${Math.round(mt.heat * 100)}%${mt.jam ? '  JAMMED, let it cool' : ''}  ·  E to leave`
        : vp === 'gun' ? 'E: take the heavy gun' : vp ? 'E: drive the ' + { truck: 'truck', bike: 'motorbike', apc: 'armoured car' }[vp]
        : p.dead && net.running ? `DOWN  ·  back on your feet in ${Math.max(0, Math.ceil(G.downT))} s`
        : shopD < 4 ? (G.wave.breakT > 0 || G.mission || G.objective ? 'E: trade' : 'The trader opens between waves')
        : sw && od < 2.4 ? 'E: throw the switch' : d.melee ? '' : w.reloadT > 0 ? 'RELOADING' : s.mag === 0 && s.reserve <= 0 ? 'NO AMMO: switch weapon' : s.mag <= Math.ceil(w.magSize(w.cur) * 0.25) && s.reserve > 0 ? 'R to reload' : '');

      const wave = G.wave, left = enemies.alive() + wave.queue.length + (wave.left || 0);
      set('wave', G.mission ? 'MISSION' : wave.n ? `WAVE ${wave.n}` + (isFinite(G.totalWaves) ? ` / ${G.totalWaves}` : '') : 'STAND BY');
      set('team', net.team());
      set('left', ev && ev.kind === 'escape' ? 'get to the exit' : o ? 'objective' : wave.breakT > 0 ? (wave.n ? `trader open: ${Math.ceil(wave.breakT)} s  ·  $$$ ${Math.round(shopD)} m` : `first wave in ${Math.ceil(wave.breakT)}`) : `${left} hostile${left === 1 ? '' : 's'}`);
      const hunted = enemies.hunting();
      set('status', hunted ? 'HUNTED' : 'UNDETECTED');
      cls('status', 'danger', hunted);
      set('score', String(Math.round(G.stats.score)).padStart(6, '0'));

      const boss = enemies.list.find(e => e.d.boss && !e.dead);
      cls('boss', 'on', !!boss);
      if (boss) set('boss-name', boss.d.name.toUpperCase());
      if (boss) style('boss-fill', 'width', Math.max(0, boss.hp / boss.maxHp * 100).toFixed(1) + '%');

      // Crosshair opens with spread; the rifle swaps it for the scope.
      const scoped = d.scope ? clamp((w.ads - 0.8) * 5, 0, 1) : 0;
      const spread = (d.spread + w.bloom + Math.hypot(p.vel.x, p.vel.z) / 8 * 0.03 + (p.onGround ? 0 : 0.04)) * lerp(1, 0.35, w.ads);
      style('cross', '--gap', Math.round(4 + spread * 520) + 'px');
      style('cross', 'opacity', scoped > 0.5 || G.state !== 'playing' ? '0' : '1');
      style('scope', 'opacity', String(scoped));

      flashA = Math.max(0, flashA - dt * 1.5);
      style('vignette', 'opacity', Math.max(flashA, p.hp < 35 ? 0.35 + 0.15 * Math.sin(G.time * 6) : 0).toFixed(2));
      if (bannerT > 0) { bannerT -= dt; if (bannerT <= 0) $('banner').classList.remove('on'); }

      // Minimap: walls, pickups, enemies that are hunting or close, and the player arrow.
      const g = mctx, k = S / CELL;
      g.save();
      if (view) {   // radar: draw the part of the map around the player, then everything else in map coordinates
        const ox = clamp(p.pos.x * k - view * S / 2, 0, base.width - view * S), oz = clamp(p.pos.z * k - view * S / 2, 0, base.height - view * S);
        g.drawImage(base, ox, oz, view * S, view * S, 0, 0, view * S, view * S);
        g.translate(-ox, -oz);
      } else g.drawImage(base, 0, 0);
      for (const b of level.barricades.values()) {   // barricades and the wall, redder as they fail
        g.fillStyle = b.hp > b.max * 0.5 ? '#c9a227' : '#ff5a30';
        g.fillRect((b.cell % level.W) * S, Math.floor(b.cell / level.W) * S + 1, S, S - 2);
      }
      for (const pk of pickups.list) {
        if (!pk.active) continue;
        g.fillStyle = '#' + pickups.KINDS[pk.kind].color.toString(16).padStart(6, '0');
        g.fillRect(pk.x * k - 1.5, pk.z * k - 1.5, 3, 3);
      }
      for (const id in level.doors) {   // sealed doors in amber until they are open
        const d = level.doors[id];
        if (d.t >= 0.9) continue;
        g.fillStyle = '#c9a227';
        for (const q of d.parts) g.fillRect((q.cell % level.W) * S, Math.floor(q.cell / level.W) * S, S, S);
      }
      const mark = sw || ev;   // the switch to throw, or the event to reach
      if (G.mission && G.mission.x !== undefined) { g.fillStyle = '#ffd24a'; g.fillRect(G.mission.x * k - 4, G.mission.z * k - 4, 8, 8); }   // mission beacon
      g.fillStyle = '#e8f0e0';
      for (const c of vehicle.cars) if (c.hp > 0) g.fillRect(c.x * k - 3, c.z * k - 3, 6, 6);          // vehicles
      if (level.shop) { g.fillStyle = '#7dff8a'; g.font = 'bold 11px sans-serif'; g.textAlign = 'center'; g.fillText('$$$', level.shop.x * k, level.shop.z * k + 4); }   // the trader
      g.fillStyle = '#9dff6a';
      for (const a of allies.list) g.fillRect(a.pos.x * k - 2, a.pos.z * k - 2, 4, 4);                 // survivors
      g.fillStyle = '#6ac0ff';
      for (const m of vehicle.mounts) g.fillRect(m.x * k - 2, m.z * k - 2, 4, 4);                        // heavy guns
      g.fillStyle = '#4ad8ff';
      if (net.running) for (const q of net.players.values()) g.fillRect(q.pos.x * k - 3, q.pos.z * k - 3, 6, 6);   // the other players
      if (mark && Math.sin(G.time * 8) > -0.3) { g.fillStyle = '#ffd24d'; g.fillRect(mark.x * k - 3, mark.z * k - 3, 6, 6); }
      for (const e of enemies.list) {
        if (e.dead || (!e.alert && e.dist > 16) || (e.type === 'stalker' && !e.lit)) continue;   // stalkers only show in the beam
        g.fillStyle = e.d.boss ? '#ff9a2a' : '#ff3b30';
        if (e.inst && !e.d.boss) { g.fillRect(e.pos.x * k - 1, e.pos.z * k - 1, 2, 2); continue; }   // hundreds of dots: keep them cheap
        const r = e.d.boss ? 4 : e.type === 'brute' ? 3 : 2;
        g.beginPath(); g.arc(e.pos.x * k, e.pos.z * k, r, 0, 6.283); g.fill();
      }
      g.save();
      g.translate(p.pos.x * k, p.pos.z * k); g.rotate(-p.yaw);
      g.fillStyle = '#9dff6a';
      g.beginPath(); g.moveTo(0, -5); g.lineTo(3.5, 4); g.lineTo(0, 2); g.lineTo(-3.5, 4); g.closePath(); g.fill();
      g.restore();
      g.restore();
    },
  };
  return H;
})();

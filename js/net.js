'use strict';
// Online co-op: two to four players in one horde run, joined by a room code. There is no game server.
// Browsers talk straight to each other (WebRTC data channels); PeerJS's free public server (no account) only
// carries the handshake, a few messages per player.
//
// The player who hosts the room runs the whole simulation. A guest sends where it stands and what it hit; the
// host sends back the horde ten times a second, the wave, and the damage that guest takes. Guests run no zombie
// brains: they draw what the host sends (see guestHorde in enemies.js).
//
// A room code has four seats on the handshake server (hollownine-<code>-1..4). Seat 1 is the host; a guest takes
// the first free seat from 2 to 4 and calls seat 1. Guests are linked to the host only.
//
// Two channels per link: `ev` is reliable and carries small JSON events (a wave started, you were hit, I hit
// that zombie); `st` may lose packets and carries the binary positions, where only the newest one matters.
//
// shortcut: no relay (TURN) server, so two players behind strict networks may fail to connect; add one if that bites.
// shortcut: if the host leaves, each guest carries on alone; nobody takes over as host.

const net = (() => {
  const SIGNAL = 'wss://0.peerjs.com/peerjs?key=peerjs&version=1.5.4', MAX = 4;
  const ICE = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] }];
  const N = {
    on: false, host: false, guest: false,   // in a room, and which side of it
    me: 0, code: '',                        // my seat (1 = host) and the room code
    running: false,                         // a co-op run is on
    cfg: null,                              // the host's choices for the run: { map, difficulty, weather, rules, daily }
    players: new Map(),                     // seat -> the other players: { seat, pos, t, vel, yaw, pitch, hp, dead, mesh }
    by: null,                               // host: the guest whose hits are being applied (the kill is theirs)
    env: false,                             // host: the blast being set off belongs to the horde, so it hurts everyone
    MAPS: ['depot', 'city', 'forest', 'yard', 'depotOld', 'harbour'],   // co-op plays the horde maps
  };
  const links = new Map();     // seat -> { seat, pc, ev, st, open, seen, hurt }
  const claims = new Map();    // guest: zombie id -> [id, damage, flags, dx, dz, stun, freeze], sent once a frame
  let scene = null, ui = () => {}, ws = null, beat = null, base = '', left = true, note = '';
  let sendT = 0, seq = 0, lastSeq = -1, shots = 0, count = 1, watching = null, joins = 0;

  const num = (v, lo, hi) => (Number.isFinite(v) ? clamp(v, lo, hi) : 0);   // a number from another PC, made safe
  const say = text => { note = text || ''; ui(); };
  const send = (l, m) => { if (l && l.ev.readyState === 'open') l.ev.send(JSON.stringify(m)); };
  const all = (m, except) => { for (const l of links.values()) if (l !== except) send(l, m); };
  const room = () => { count = 1 + [...links.values()].filter(l => l.open).length; if (N.host) all({ t: 'room', n: count }); ui(); };

  // ---- handshake ------------------------------------------------------------------

  // The offer is sent once its network routes are known (3 s at most).
  const gathered = pc => new Promise(done => {
    if (pc.iceGatheringState === 'complete') return done();
    pc.addEventListener('icegatheringstatechange', () => pc.iceGatheringState === 'complete' && done());
    setTimeout(done, 3000);
  });
  // The server only relays messages shaped like the PeerJS client's own.
  const sig = (type, seat, sdp) => ws && ws.readyState === 1 && ws.send(JSON.stringify({
    type, dst: base + seat,
    payload: { sdp, type: 'data', connectionId: 'dc_h9', label: 'h9', serialization: 'json', reliable: true, browser: 'chrome' },
  }));

  function link(seat) {
    const pc = new RTCPeerConnection({ iceServers: ICE });
    const ev = pc.createDataChannel('ev', { negotiated: true, id: 0 });
    const st = pc.createDataChannel('st', { negotiated: true, id: 1, ordered: false, maxRetransmits: 0 });
    st.binaryType = 'arraybuffer';
    const l = { seat, pc, ev, st, open: false, seen: performance.now(), hurt: 0, fx: 0, fz: 0 };
    links.set(seat, l);
    ev.onopen = () => { l.open = true; l.seen = performance.now(); opened(l); };
    ev.onclose = () => { if (links.get(seat) === l) drop(seat); };
    ev.onmessage = e => {
      let m;
      try { m = JSON.parse(e.data); } catch (err) { return; }
      l.seen = performance.now();
      if (m && typeof m === 'object') onEvent(l, m);
    };
    st.onmessage = e => {
      l.seen = performance.now();
      try { if (e.data instanceof ArrayBuffer) onState(l, new DataView(e.data)); } catch (err) { /* a cut-off packet: the next one replaces it */ }
    };
    pc.onconnectionstatechange = () => { if (pc.connectionState === 'failed' && links.get(seat) === l) drop(seat); };
    setTimeout(() => { if (!l.open && links.get(seat) === l) drop(seat); }, 25000);
    return l;
  }

  async function call() {   // guest: ring the host
    const l = link(1);
    await l.pc.setLocalDescription(await l.pc.createOffer());
    await gathered(l.pc);
    if (links.get(1) === l) sig('OFFER', 1, l.pc.localDescription.toJSON());
  }

  async function signal(m) {
    const sdp = m.payload && m.payload.sdp, src = typeof m.src === 'string' && m.src.startsWith(base) ? +m.src.slice(base.length) : 0;
    if (N.host && m.type === 'OFFER' && sdp && sdp.type === 'offer' && src >= 2 && src <= MAX) {
      if (links.has(src)) drop(src);   // that seat is calling again: whoever sat there before is gone
      const l = link(src);
      await l.pc.setRemoteDescription(sdp);
      await l.pc.setLocalDescription(await l.pc.createAnswer());
      await gathered(l.pc);
      if (links.get(src) === l) sig('ANSWER', src, l.pc.localDescription.toJSON());
    } else if (N.guest && src === 1 && m.type === 'ANSWER' && sdp && sdp.type === 'answer' && links.has(1)) {
      await links.get(1).pc.setRemoteDescription(sdp);
    } else if (N.guest && src === 1 && (m.type === 'EXPIRE' || m.type === 'LEAVE') && links.has(1) && !links.get(1).open) drop(1);   // nobody in the host's seat
  }

  // Take seat k on the handshake server: true when it is ours, false when someone else has it.
  // stale: true once this attempt has been given up (the player left); the seat is then handed straight back.
  const seat = (k, stale = () => left) => new Promise((resolve, reject) => {
    const s = new WebSocket(`${SIGNAL}&id=${base + k}&token=${Math.random().toString(36).slice(2)}`);
    let opened = false;
    s.onmessage = e => {
      let m;
      try { m = JSON.parse(e.data); } catch (err) { return; }
      if (m.type === 'OPEN' && stale()) { s.close(); resolve(false); }
      else if (m.type === 'OPEN') { opened = true; ws = s; resolve(true); }
      else if (m.type === 'ID-TAKEN') { s.close(); resolve(false); }
      else if (ws === s) signal(m).catch(() => {});
    };
    s.onerror = s.onclose = () => {
      if (!opened) reject(new Error('handshake server unreachable'));
      else if (ws === s && N.host && !left) reopen();   // the host must stay reachable, or nobody new can join
    };
  });
  function reopen() {
    setTimeout(() => { if (!left && N.host) seat(1).then(ok => ok || reopen(), reopen); }, 4000);
  }

  // Host a room (host = true) or join one. The code is letters and digits, up to 12.
  N.join = async (code, host) => {
    if (N.on) return;
    if (typeof RTCPeerConnection !== 'function') return say('This browser cannot connect players directly.');
    code = String(code || '').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 12);
    if (!code) return say('Type a room code first: any word you and your friends agree on.');
    base = 'hollownine-' + code + '-'; left = false;
    Object.assign(N, { on: true, host: !!host, guest: !host, code, me: 0 });
    say('Connecting…');
    const mine = ++joins, stale = () => left || mine !== joins;   // left, or joined again, while this attempt was still waiting
    try {
      let k = host ? 1 : 2;
      if (host) { if (!(await seat(1, stale))) return stale() || N.leave('That room already has a host. Press JOIN to enter it.'); }
      else { while (k <= MAX && !stale() && !(await seat(k, stale))) k++; }
      if (stale()) return;
      if (k > MAX) return N.leave('That room is full (four players).');
      N.me = k;
      let n = 0;
      beat = setInterval(() => {   // tells each side the other is still there; every 20 s it also keeps the handshake socket open
        if (++n % 8 === 0 && ws && ws.readyState === 1) ws.send(JSON.stringify({ type: 'HEARTBEAT' }));
        all({ t: 'ping' });
      }, 2500);
      if (host) say(); else { say('Looking for the host…'); await call(); }
    } catch (e) { if (!stale()) N.leave('The room server could not be reached. Check the connection and try again.'); }
  };

  N.leave = text => {
    left = true;
    const open = [...links.values()];
    links.clear(); claims.clear();   // emptied first: closing a link must not be read as the other side leaving
    for (const l of open) { send(l, { t: 'bye' }); l.pc.close(); }
    clearInterval(beat);
    if (ws) { const s = ws; ws = null; s.close(); }
    for (const q of N.players.values()) hide(q);
    N.players.clear();
    Object.assign(N, { on: false, host: false, guest: false, me: 0, code: '', cfg: null, running: false, by: null });
    count = 1;
    say(text);
  };

  function opened(l) {
    if (N.host) {
      other(l.seat);
      if (N.running) send(l, Object.assign({ t: 'start' }, N.cfg));   // joined in the middle of a run: straight in
    }
    room();
    say();
  }

  function drop(seat) {
    const l = links.get(seat);
    if (!l) return;
    links.delete(seat); l.pc.close();
    if (N.guest) {   // the only link a guest has is the host
      const was = N.running;
      N.leave(l.open ? 'The host left the room.' : 'Nobody answered in that room. Check the code, or press HOST to open it.');
      if (was) G.hostLeft();
      return;
    }
    const q = N.players.get(seat);
    if (q) { hide(q); N.players.delete(seat); if (N.running) hud.feed(`PLAYER ${seat} LEFT`, 'head'); }
    room();
  }

  // ---- the other players ----------------------------------------------------------------

  function other(seat) {
    let q = N.players.get(seat);
    if (q) return q;
    const s = level.start;
    q = { seat, pos: { x: s.x, y: 0, z: s.z }, t: { x: s.x, y: 0, z: s.z }, vel: { x: 0, z: 0 }, yaw: 0, pitch: 0, hp: 100, dead: false, fired: false, fresh: true, mesh: null, slot: 0, shotT: 0 };
    q.slot = [0, 1, 2].find(i => ![...N.players.values()].some(o => o.slot === i)) || 0;   // each takes one of the three survivor models
    N.players.set(seat, q);
    if (N.running) hud.feed(`PLAYER ${seat} JOINED`, 'good');
    return q;
  }
  // The model goes back as it was found: the survivors of a later solo run wear the same three characters.
  function hide(q) {
    if (!q.mesh) return;
    q.mesh.rotation.set(0, 0, 0); q.mesh.visible = true;
    scene.remove(q.mesh); q.mesh = null;
  }

  // 12 bytes per player: seat, flags, x, y, z (centimetres), yaw, pitch, health.
  function putPlayer(v, o, seat, pos, yaw, pitch, hp, dead, fired) {
    v.setUint8(o, seat); v.setUint8(o + 1, (dead ? 1 : 0) | (fired ? 2 : 0));
    v.setUint16(o + 2, num(pos.x, 0, 650) * 100, true); v.setInt16(o + 4, num(pos.y, -300, 300) * 100, true); v.setUint16(o + 6, num(pos.z, 0, 650) * 100, true);
    v.setInt16(o + 8, Math.atan2(Math.sin(yaw), Math.cos(yaw)) * 10000, true); v.setInt8(o + 10, num(pitch, -1.5, 1.5) * 80); v.setUint8(o + 11, num(Math.ceil(hp), 0, 255));
  }
  function getPlayer(v, o, seat) {
    const q = other(seat), f = v.getUint8(o + 1);
    q.t.x = v.getUint16(o + 2, true) / 100; q.t.y = v.getInt16(o + 4, true) / 100; q.t.z = v.getUint16(o + 6, true) / 100;
    q.yaw = v.getInt16(o + 8, true) / 10000; q.pitch = v.getInt8(o + 10) / 80; q.hp = v.getUint8(o + 11);
    q.dead = !!(f & 1);
    if (q.fresh) { Object.assign(q.pos, q.t); q.fresh = false; }
    if (f & 2) { q.fired = true; shot(q); }
  }

  // Another player fired: a tracer along their aim and a crack from where they stand.
  function shot(q) {
    if (!N.running) return;
    const cp = Math.cos(q.pitch), d = [-Math.sin(q.yaw) * cp, Math.sin(q.pitch), -Math.cos(q.yaw) * cp], o = [q.t.x, q.t.y + 1.5, q.t.z];
    const h = level.raycast(o, d, 60), t = h ? h.t : 60;
    fx.tracer([o[0] + d[0] * 0.6, o[1] - 0.1, o[2] + d[2] * 0.6], [o[0] + d[0] * t, o[1] + d[1] * t, o[2] + d[2] * t], 0xffe2a0);
    audio.sentry(q.pos);
    q.shotT = 0.4;
  }

  // ---- what the game asks of the room --------------------------------------------------------

  N.init = (sc, onChange) => { scene = sc; ui = onChange; };

  // Living players the horde can go for: me (unless hidden by an ability) and the others.
  N.targets = () => {
    const out = [];
    if (!player.dead && abilities.hidden <= 0) out.push(player);
    for (const q of N.players.values()) if (!q.dead) out.push(q);
    return out;
  };
  // Where one living player stands, picked at random (the dead rise around it; a downed player comes back beside it).
  N.anyPos = () => { const t = N.targets(); return t.length ? pick(t).pos : player.pos; };

  // Host: the run starts for everyone with these choices.
  N.start = cfg => { N.cfg = cfg; N.running = true; sendT = 0; all(Object.assign({ t: 'start' }, cfg)); };
  N.wave = (n, left, boss) => all({ t: 'wave', n, left, boss });
  N.over = won => all({ t: 'over', won });
  // Host: the wave is cleared; the trader opens for everyone (the host's clock says for how long).
  N.clear = n => all({ t: 'clear', n });
  // A pickup taken or dropped, or the state of a horde event: to everyone else in the run. A guest's word goes to
  // the host, who checks it and passes it on (see loot). Outside a co-op run this does nothing.
  N.share = m => { if (N.running) { if (N.host) all(m); else send(links.get(1), m); } };

  // Back to the title screen: the host takes the room with it, a guest leaves the room.
  N.menu = () => {
    if (N.host) { N.running = false; all({ t: 'menu' }); ui(); } else if (N.guest) N.leave('You left the room.');
  };

  // Host: a zombie clawed a guest. Blows add up and go out once a frame; a stomp goes at once (up: it throws them).
  N.hurt = (q, n, from, up) => {
    const l = links.get(q.seat);
    if (!l) return;
    if (up) send(l, { t: 'dmg', n, x: +from.x.toFixed(1), z: +from.z.toFixed(1), up: 1 });
    else { l.hurt += n; l.fx = from.x; l.fz = from.z; }
  };

  // Guest: I hit that zombie. The host decides what it did. Hits on one zombie in one frame add up.
  N.claim = (id, dmg, info, stun, freeze) => {
    let c = claims.get(id);
    if (!c) claims.set(id, c = [id, 0, 0, 0, 0, 0, 0]);
    c[1] += dmg; c[2] |= (info.head ? 1 : 0) | (info.boom ? 2 : 0) | (info.leg ? 4 : 0);
    if (info.dx || info.dz) { c[3] = +(info.dx || 0).toFixed(2); c[4] = +(info.dz || 0).toFixed(2); }
    c[5] = Math.max(c[5], stun || 0); c[6] = Math.max(c[6], freeze || 0);
  };
  // Host: that kill belongs to a guest; score, points, ultimate charge and loot are theirs.
  N.credit = (e, head) => send(N.by, { t: 'kill', k: e.type, m: e.d.mi || 0, h: head ? 1 : 0, x: +e.pos.x.toFixed(1), z: +e.pos.z.toFixed(1) });

  // An explosion: the others see it. Only the horde's own blasts (bloaters, bosses) hurt them; there is no friendly fire.
  N.boom = (x, y, z, R, dmg, self) => {
    if (!N.running) return;
    const m = { t: 'boom', x: +x.toFixed(1), y: +y.toFixed(1), z: +z.toFixed(1), R };
    if (N.host) all(N.env ? Object.assign(m, { d: dmg, s: self }) : m); else send(links.get(1), m);
  };
  // Host: acid or fire left on the ground burns guests too.
  // A ground warning (a boss's landing ring, a spore about to swell) for the guests to see too.
  N.mark = (x, z, r, t, kind) => { if (N.host && N.running) all({ t: 'mk', x: +x.toFixed(1), z: +z.toFixed(1), r, tt: t, k: kind }); };
  N.pool = q => { if (N.host && N.running) all({ t: 'pool', x: +q.x.toFixed(1), z: +q.z.toFixed(1), f: q.fire ? 1 : 0 }); };

  // A downed player watches through a living one's eyes. Returns false when nobody is left to watch.
  N.spectate = camera => {
    watching = [...N.players.values()].find(q => !q.dead) || null;
    if (!watching) return false;
    camera.position.set(watching.pos.x, watching.pos.y + 1.6, watching.pos.z);
    camera.rotation.set(watching.pitch, watching.yaw, 0, 'YXZ');
    return true;
  };

  // The line under the wave counter: how the others are doing.
  N.team = () => (N.running ? [...N.players.values()].map(q => `P${q.seat} ${q.dead ? 'DOWN' : q.hp}`).join('  ·  ') : '');

  // The line under the room buttons on the title screen.
  N.info = () => {
    if (!N.on || note) return note;
    const who = `${count} player${count === 1 ? '' : 's'}`;
    return N.host ? `Room ${N.code.toUpperCase()}: you host, ${who} in it. Friends join with the same code, or with this link: ${location.origin}${location.pathname}?room=${N.code}  ·  DESCEND starts the run for everyone.`
      : `Room ${N.code.toUpperCase()}: ${who} in it. The host starts the run.`;
  };

  // ---- messages in --------------------------------------------------------------------------

  function onEvent(l, m) {
    if (m.t === 'bye') return drop(l.seat);
    if (N.host) {
      if (m.t === 'hit' && N.running && Array.isArray(m.h)) {
        N.by = l;
        for (const c of m.h.slice(0, 800)) if (Array.isArray(c)) enemies.hit(c[0] | 0, num(c[1], 0, 1e5), c[2] | 0, num(c[3], -1, 1), num(c[4], -1, 1), num(c[5], 0, 6), num(c[6], 0, 12));
        N.by = null;
      } else if ((m.t === 'pk' || m.t === 'drop') && N.running) {
        const c = loot(m, l.seat);
        if (c) all(c, l);
      } else if (m.t === 'boom' && N.running) {
        const b = { t: 'boom', x: num(m.x, 0, 650), y: num(m.y, -50, 100), z: num(m.z, 0, 650), R: num(m.R, 0, 30) };
        weapons.blast(b.x, b.y, b.z, b.R);
        all(b, l);
      }
      return;
    }
    // Guest: everything else comes from the host.
    const p = player;
    if (m.t === 'room') { count = num(m.n, 1, MAX); ui(); }
    else if (m.t === 'start') {
      // Only values this game knows: the message comes from another PC.
      N.cfg = { map: N.MAPS.includes(m.map) ? m.map : 'depot', difficulty: ['easy', 'normal', 'hard'].includes(m.difficulty) ? m.difficulty : 'normal', weather: ['clear', 'night', 'fog', 'rain', 'storm'].includes(m.weather) ? m.weather : 'clear', rules: 'standard', daily: false };
      N.running = true; lastSeq = -1; claims.clear();
      G.begin();
    } else if (!N.running) return;
    else if (m.t === 'wave') G.onWave({ n: num(m.n, 1, 255), left: num(m.left, 0, 65535), boss: String(m.boss) });
    else if (m.t === 'clear') G.onClear(num(m.n, 1, 255));
    else if (m.t === 'dmg') {
      if (m.up && !p.onGround) return;   // the Titan's stomp: in the air it misses
      p.damage(num(m.n, 0, 500), { x: num(m.x, 0, 650), z: num(m.z, 0, 650) });
      if (m.up && !p.dead) p.vel.y = 6;
    } else if (m.t === 'kill') {
      const d = enemies.kind(m.k, m.m | 0);   // null unless it is a kind of the horde
      if (d) G.onKill({ type: m.k, d, inst: true, pos: { x: num(m.x, 0, 650), y: 0, z: num(m.z, 0, 650) } }, !!m.h);
    } else if (m.t === 'boom') {
      const x = num(m.x, 0, 650), y = num(m.y, -50, 100), z = num(m.z, 0, 650), R = num(m.R, 0, 30), dmg = num(m.d, 0, 1000);
      weapons.blast(x, y, z, R);
      const pc = [p.pos.x, p.pos.y + 0.9, p.pos.z], pd = Math.hypot(pc[0] - x, pc[1] - y, pc[2] - z);
      if (dmg && pd < R && level.los([x, Math.max(y, 0.5), z], pc)) p.damage(dmg * 0.45 * num(m.s, 0, 1) * (1 - pd / R), { x, z });
    } else if (m.t === 'mk') {
      enemies.warn(num(m.x, 0, 650), num(m.z, 0, 650), num(m.r, 0.5, 30), num(m.tt, 0.05, 10), num(m.k, 0, 2) | 0);
    } else if (m.t === 'pool') {
      if (enemies.pools.length < 70) enemies.pools.push({ x: num(m.x, 0, 650), z: num(m.z, 0, 650), t: 6, tick: 0, fire: !!m.f });
    } else if (m.t === 'pk' || m.t === 'drop') loot(m, 0);
    else if (m.t === 'ev') {
      if (['supply', 'hold', 'generator'].includes(m.k)) events.remote({ kind: m.k, x: num(m.x, 0, 650), z: num(m.z, 0, 650), r: num(m.r, 0.5, 30), t: num(m.tt, 0, 600), need: num(m.need, 0, 600), progress: num(m.p, 0, 600), hp: num(m.hp, 0, 1e5) });
    } else if (m.t === 'evEnd') events.remoteEnd(num(m.o, 0, 2) | 0);
    else if (m.t === 'over') { if (m.won) G.winRun(); else G.lose('Everyone is down.'); }
    else if (m.t === 'menu') { N.running = false; G.toMenu(); }
  }

  // A pickup taken ('pk') or dropped ('drop') on another PC: checked, applied here, and returned clean so the host
  // can pass it on. seat: the guest it came from (its drops must carry ids from its own range), 0 on a guest.
  function loot(m, seat) {
    const id = m.id | 0;
    if (m.t === 'pk') { pickups.take(id); return { t: 'pk', id }; }
    // Only what a kill in the horde drops (all of it expires), so nobody can litter the map for good.
    if (!['ammo', 'health', 'grenade'].includes(m.k) || pickups.list.length > 300 || id < 1000 || (seat && Math.floor((id - 1000) / 100000) !== seat)) return null;
    const c = { t: 'drop', id, k: m.k, x: num(m.x, 0, 650), z: num(m.z, 0, 650) };
    pickups.remoteDrop(c.id, c.k, c.x, c.z);
    return c;
  }

  function onState(l, v) {
    const kind = v.getUint8(0);
    if (N.host) { if (kind === 1 && v.byteLength >= 13) getPlayer(v, 1, l.seat); return; }
    if (kind !== 2 || !N.running) return;
    // The horde as the host has it. Packets may arrive late or not at all: an older one than the last is dropped.
    const s = v.getUint16(1, true), ahead = s - lastSeq & 0xffff;
    if (lastSeq >= 0 && (ahead === 0 || ahead > 0x8000)) return;
    lastSeq = s;
    const w = G.wave;
    const n = v.getUint8(3);
    if (w.n !== n || !w.str) w.str = G.strength(n);   // how strong the dead are this wave: needed to read their health
    w.n = n; w.left = v.getUint16(4, true); w.breakT = v.getUint8(6);
    const np = v.getUint8(7), here = new Set();
    let o = 8;
    for (let i = 0; i < np; i++, o += 12) {
      const seat = v.getUint8(o);
      if (seat < 1 || seat > MAX || seat === N.me) continue;
      here.add(seat); getPlayer(v, o, seat);
    }
    for (const q of [...N.players.values()]) if (!here.has(q.seat)) { hide(q); N.players.delete(q.seat); hud.feed(`PLAYER ${q.seat} LEFT`, 'head'); }
    const nz = v.getUint16(o, true);
    o += 2;
    for (let i = 0; i < nz; i++, o += 10) {
      const b = v.getUint8(o + 7);
      enemies.sync(v.getUint16(o, true), b & 63, v.getUint16(o + 2, true) / 100, v.getUint16(o + 4, true) / 100, v.getUint8(o + 6) / 255 * 6.2832, v.getUint8(o + 8) / 255, !!(b & 128), !!(b & 64), s, v.getUint8(o + 9));
    }
    enemies.syncEnd(s);
  }

  // ---- every frame ------------------------------------------------------------------------------

  // Host: wave, every player and every living zombie in one packet. 10 bytes a zombie: id, x, z, facing, kind and
  // flags (frozen, the Titan's foot is up), health as a fraction.
  function snapshot(fired) {
    const zs = enemies.list, ps = [...N.players.values()], w = G.wave, p = player;
    let nz = 0;
    for (const e of zs) if (e.inst && !e.dead) nz++;
    const buf = new ArrayBuffer(10 + (ps.length + 1) * 12 + nz * 10), v = new DataView(buf);
    seq = seq + 1 & 0xffff;
    v.setUint8(0, 2); v.setUint16(1, seq, true); v.setUint8(3, num(w.n, 0, 255)); v.setUint16(4, num(w.left, 0, 65535), true); v.setUint8(6, num(Math.ceil(w.breakT), 0, 255)); v.setUint8(7, ps.length + 1);
    let o = 8;
    putPlayer(v, o, 1, p.pos, p.yaw, p.pitch, p.hp, p.dead, fired); o += 12;
    for (const q of ps) { putPlayer(v, o, q.seat, q.t, q.yaw, q.pitch, q.hp, q.dead, q.fired); q.fired = false; o += 12; }
    v.setUint16(o, nz, true); o += 2;
    for (const e of zs) {
      if (!e.inst || e.dead) continue;
      v.setUint16(o, e.id, true); v.setUint16(o + 2, num(e.pos.x, 0, 650) * 100, true); v.setUint16(o + 4, num(e.pos.z, 0, 650) * 100, true);
      v.setUint8(o + 6, ((e.yaw % 6.2832 + 6.2832) % 6.2832) / 6.2832 * 255);
      v.setUint8(o + 7, e.d.ix | (e.frozen > 0 ? 128 : 0) | (e.stompT > 0 ? 64 : 0));
      v.setUint8(o + 8, num(Math.ceil(e.hp / e.maxHp * 255), 1, 255));
      v.setUint8(o + 9, e.d.mi || 0);
      o += 10;
    }
    for (const l of links.values()) if (l.open && l.st.readyState === 'open' && l.st.bufferedAmount < 2e5) l.st.send(buf);
  }

  N.update = dt => {
    if (!N.on) return;
    const now = performance.now(), p = player, k = 1 - Math.exp(-14 * dt);
    // The other players glide toward where they were last reported, and their models follow.
    for (const q of N.players.values()) {
      const ox = q.pos.x, oz = q.pos.z;
      q.pos.x += (q.t.x - ox) * k; q.pos.y += (q.t.y - q.pos.y) * k; q.pos.z += (q.t.z - oz) * k;
      if (dt > 0) { q.vel.x = (q.pos.x - ox) / dt; q.vel.z = (q.pos.z - oz) / dt; }
      if (!N.running) { hide(q); continue; }
      if (!q.mesh) { q.mesh = allies.build(q.slot); q.mesh.rotation.order = 'YXZ'; scene.add(q.mesh); }
      const m = q.mesh, u = m.userData;
      m.visible = !(p.dead && q === watching);   // not the one whose eyes a downed player is looking through
      m.position.set(q.pos.x, q.pos.y + (q.dead ? 0.15 : 0), q.pos.z);
      m.rotation.set(q.dead ? -1.5 : 0, q.yaw + Math.PI, 0);
      if (u.mixer) {
        q.shotT -= dt;
        const want = q.dead ? 'idle' : q.shotT > 0 ? 'shoot' : Math.hypot(q.vel.x, q.vel.z) > 0.6 ? 'walk' : 'idle';
        if (u.now !== want && u.acts[want]) { if (u.acts[u.now]) u.acts[u.now].stop(); u.acts[want].play(); u.now = want; }
        u.mixer.update(dt);
      }
    }
    for (const l of [...links.values()]) if (l.open && now - l.seen > 12000) drop(l.seat);   // silent for too long: gone
    if (!N.running) return;

    const fired = G.stats.shots !== shots;
    sendT -= dt;
    if (N.host) {
      for (const l of links.values()) if (l.hurt > 0) { send(l, { t: 'dmg', n: +l.hurt.toFixed(1), x: +l.fx.toFixed(1), z: +l.fz.toFixed(1) }); l.hurt = 0; }
      // The run is lost when everyone is down at the same moment.
      if (p.dead && G.state !== 'dead' && G.state !== 'won' && ![...N.players.values()].some(q => !q.dead)) { N.over(false); G.lose(N.players.size ? 'Everyone is down.' : ''); }
      if (sendT <= 0) { sendT = 0.1; shots = G.stats.shots; snapshot(fired); }
    } else {
      const l = links.get(1);
      if (!l) return;
      if (claims.size) { send(l, { t: 'hit', h: [...claims.values()] }); claims.clear(); }
      if (sendT <= 0 && l.st.readyState === 'open') {   // twenty times a second: where I am, where I look, how I am
        sendT = 0.05; shots = G.stats.shots;
        const v = new DataView(new ArrayBuffer(13));
        v.setUint8(0, 1);
        putPlayer(v, 1, N.me, p.pos, p.yaw, p.pitch, p.hp, p.dead, fired);
        l.st.send(v.buffer);
      }
    }
  };

  addEventListener('pagehide', () => { if (N.on) N.leave(); });   // closing the tab says goodbye, so nobody waits for a ghost

  return N;
})();

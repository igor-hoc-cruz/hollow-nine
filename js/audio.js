'use strict';
// Sounds are synthesised with Web Audio; a few recorded ones from the asset pack are layered in when they have loaded.

const audio = (() => {
  let ac = null, master = null, nbuf = null, beatT = 0, creakT = 6, pad = null, danger = 0, pulseT = 0, pulseN = 0;
  let winT = 0, winN = 0, moanT = 1, rainG = null;
  // A horde can ask for hundreds of sounds in one frame; only a handful may start in any 50 ms window.
  function room() {
    if (ac.currentTime - winT > 0.05) { winT = ac.currentTime; winN = 0; }
    return ++winN <= 8;
  }
  // Recorded sounds from the asset pack: raw files wait in `raw` until there is an audio context to decode them.
  const raw = {}, bufs = {};
  function decode() {
    for (const k in raw) { ac.decodeAudioData(raw[k]).then(b => { bufs[k] = b; }, () => {}); delete raw[k]; }
  }
  // Plays a recorded sound if it has loaded; returns false so the caller can fall back to the synth.
  function sample(name, gain, pos, rate) {
    if (!ok() || !bufs[name]) return false;
    if (!room()) return true;
    const src = ac.createBufferSource();
    src.buffer = bufs[name]; src.playbackRate.value = rate || 1;
    src.connect(out(gain, pos)); src.start();
    return true;
  }
  // Sounds are skipped while the context is suspended, so nothing piles up before the first click.
  const ok = () => ac && ac.state === 'running';

  function init() {
    if (ac) { ac.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ac = new AC();
    master = ac.createGain();
    master.gain.value = G.settings.volume;
    master.connect(ac.createDynamicsCompressor()).connect(ac.destination);
    musicG = ac.createGain();
    musicG.gain.value = G.settings.music === undefined ? 0.6 : G.settings.music;
    musicG.connect(master);
    decode();

    nbuf = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
    const d = nbuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;

    // Ambient bed: a low detuned drone plus slow "air" noise.
    const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 130;
    const dg = ac.createGain(); dg.gain.value = 0.05;
    for (const f of [41, 43.3, 61.5]) {
      const o = ac.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.connect(lp); o.start();
    }
    lp.connect(dg).connect(master);
    const air = ac.createBufferSource(); air.buffer = nbuf; air.loop = true;
    const bp = ac.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 420; bp.Q.value = 0.6;
    const ag = ac.createGain(); ag.gain.value = 0.012;
    const lfo = ac.createOscillator(); lfo.frequency.value = 0.07;
    const lg = ac.createGain(); lg.gain.value = 0.008;
    lfo.connect(lg); lg.connect(ag.gain);
    air.connect(bp).connect(ag).connect(master);
    air.start(); lfo.start();

    // Music layer: a dissonant pad that update() fades in with danger.
    // Rain: hissing noise whose level follows the weather.
    rainG = ac.createGain(); rainG.gain.value = 0;
    const rs = ac.createBufferSource(); rs.buffer = nbuf; rs.loop = true;
    const rf = ac.createBiquadFilter(); rf.type = 'highpass'; rf.frequency.value = 1800;
    rs.connect(rf).connect(rainG).connect(master); rs.start();
    pad = ac.createGain(); pad.gain.value = 0;
    const pf = ac.createBiquadFilter(); pf.type = 'lowpass'; pf.frequency.value = 900;
    for (const f of [220, 233.1, 329.6, 466.2]) {
      const o = ac.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.detune.value = rand(-12, 12); o.connect(pf); o.start();
    }
    pf.connect(pad).connect(master);
  }

  // Distance fade and left/right pan for a world position ({x, z}); no position = full volume, centred.
  // bus: where the sound goes instead of the master output (the music has its own volume).
  function out(gain, pos, bus) {
    let g = gain, pan = 0;
    if (pos && typeof player !== 'undefined') {
      const dx = pos.x - player.pos.x, dz = pos.z - player.pos.z, d = Math.hypot(dx, dz);
      g *= 1 / (1 + d * d * 0.012);
      if (d > 0.5) pan = clamp((dx * Math.cos(player.yaw) - dz * Math.sin(player.yaw)) / d, -1, 1) * 0.8;
    }
    const gn = ac.createGain(); gn.gain.value = g;
    const pn = ac.createStereoPanner(); pn.pan.value = pan;
    gn.connect(pn).connect(bus || master);
    return gn;
  }

  function env(t, dur, att) {
    const e = ac.createGain();
    e.gain.setValueAtTime(0.0001, t);
    e.gain.linearRampToValueAtTime(1, t + (att || 0.004));
    e.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    return e;
  }

  // o: { type, f0, f1, dur, gain, pos, delay, att }
  function tone(o) {
    if (!ok() || (!o.bus && !room())) return;   // music is never dropped by the limiter
    const t = ac.currentTime + (o.delay || 0);
    const osc = ac.createOscillator();
    osc.type = o.type || 'sine';
    osc.frequency.setValueAtTime(o.f0, t);
    if (o.f1) osc.frequency.exponentialRampToValueAtTime(o.f1, t + o.dur);
    osc.connect(env(t, o.dur, o.att)).connect(out(o.gain === undefined ? 0.2 : o.gain, o.pos, o.bus));
    osc.start(t); osc.stop(t + o.dur + 0.05);
  }

  // o: { filter, f0, f1, q, dur, gain, pos, delay, att }
  function noise(o) {
    if (!ok() || (!o.bus && !room())) return;
    const t = ac.currentTime + (o.delay || 0);
    const src = ac.createBufferSource(); src.buffer = nbuf; src.loop = true;
    const f = ac.createBiquadFilter(); f.type = o.filter || 'lowpass'; f.Q.value = o.q || 0.8;
    f.frequency.setValueAtTime(o.f0, t);
    if (o.f1) f.frequency.exponentialRampToValueAtTime(o.f1, t + o.dur);
    src.connect(f).connect(env(t, o.dur, o.att)).connect(out(o.gain === undefined ? 0.3 : o.gain, o.pos, o.bus));
    src.start(t, Math.random()); src.stop(t + o.dur + 0.05);
  }

  // Music: a step sequencer, 16 steps to the bar and four bars round a minor progression. It only plays while a
  // wave is on, and adds a layer as the waves go by: kick, bass, hat, snare, arpeggio, and a lead while a boss lives.
  const ROOTS = [55, 55, 43.65, 49], ARP = [1, 1.5, 2, 3, 2, 1.5, 2, 1.5];
  let musicG = null, mStep = 0, mAt = 0, eng = null;
  function music() {
    const w = G.wave;
    if (!musicG || G.state !== 'playing' || !w || !w.n || w.breakT > 0) { mAt = 0; return; }
    const lvl = G.mission ? 5 : Math.min(8, w.n), spb = 60 / (92 + lvl * 5) / 4, bus = musicG;
    if (mAt < ac.currentTime) mAt = ac.currentTime + 0.05;
    while (mAt < ac.currentTime + 0.15) {   // schedule a little ahead of the clock, so the beat never wobbles
      const s = mStep % 16, root = ROOTS[(mStep >> 4) % 4], delay = mAt - ac.currentTime;
      if (s % 4 === 0) tone({ f0: 120, f1: 40, dur: 0.16, gain: 0.5, delay, bus });
      if (lvl >= 2 && [0, 3, 6, 10, 14].includes(s)) tone({ type: 'triangle', f0: root * 2, dur: spb * 2.2, gain: 0.3, delay, bus });
      if (lvl >= 3 && s % 2) noise({ filter: 'highpass', f0: 7000, dur: 0.03, gain: 0.07, delay, bus });
      if (lvl >= 4 && s % 8 === 4) noise({ filter: 'bandpass', f0: 1800, q: 0.7, dur: 0.12, gain: 0.16, delay, bus });
      if (lvl >= 6) tone({ type: 'square', f0: root * 4 * ARP[s % 8], dur: spb * 0.9, gain: 0.03, delay, bus });
      if (s % 8 === 0 && enemies.list.some(e => e.d.boss && !e.dead)) tone({ type: 'sawtooth', f0: root * 8, f1: root * 6, dur: spb * 6, gain: 0.045, delay, att: 0.05, bus });
      mAt += spb; mStep++;
    }
  }

  const SHOTS = {
    pistol() { noise({ filter: 'bandpass', f0: 1900, f1: 500, dur: 0.13, gain: 0.55 }); tone({ f0: 230, f1: 60, dur: 0.1, gain: 0.4 }); },
    smg() { noise({ filter: 'bandpass', f0: 2600, f1: 900, dur: 0.07, gain: 0.42 }); tone({ type: 'square', f0: 190, f1: 70, dur: 0.06, gain: 0.16 }); },
    shotgun() { noise({ f0: 1500, f1: 180, dur: 0.38, gain: 0.9 }); tone({ f0: 120, f1: 34, dur: 0.28, gain: 0.7 }); },
    minigun() { noise({ filter: 'bandpass', f0: 2000, f1: 800, dur: 0.05, gain: 0.4 }); tone({ type: 'square', f0: 150, f1: 70, dur: 0.05, gain: 0.14 }); },
    rifle() {
      noise({ filter: 'bandpass', f0: 3200, f1: 350, dur: 0.42, gain: 0.8 }); tone({ type: 'sawtooth', f0: 300, f1: 40, dur: 0.3, gain: 0.4 });
      noise({ f0: 700, f1: 150, dur: 0.7, gain: 0.18, delay: 0.12 });
    },
  };

  return {
    init,
    addSample(name, data) { raw[name] = data; if (ac) decode(); },
    setMusic(v) { if (musicG) musicG.gain.value = v; },
    // Engine hum while driving: v is the speed from 0 to 1, or -1 to switch it off.
    engine(v) {
      if (!ok()) return;
      if (!eng && v >= 0) {
        const o = ac.createOscillator(), f = ac.createBiquadFilter(), g = ac.createGain();
        o.type = 'sawtooth'; f.type = 'lowpass'; f.frequency.value = 260; g.gain.value = 0;
        o.connect(f).connect(g).connect(master); o.start();
        eng = { o, g };
      }
      if (!eng) return;
      eng.g.gain.setTargetAtTime(v < 0 ? 0 : 0.06 + 0.08 * v, ac.currentTime, 0.12);
      if (v >= 0) eng.o.frequency.setTargetAtTime(42 + 75 * v, ac.currentTime, 0.12);
    },
    slide() { noise({ filter: 'bandpass', f0: 1400, f1: 300, q: 0.8, dur: 0.7, gain: 0.3, att: 0.03 }); },
    setVolume(v) { if (master) master.gain.value = v; },
    // tier: a line's second and third weapons add a low thump (not the machine-gun line: too many a second).
    shot(kind, tier) { SHOTS[kind](); if (tier > 1 && kind !== 'smg') tone({ f0: 110 - tier * 15, f1: 32, dur: 0.1 + tier * 0.05, gain: 0.18 * tier }); },
    enemyShot(pos) { noise({ filter: 'bandpass', f0: 1300, f1: 500, dur: 0.11, gain: 0.5, pos }); tone({ f0: 170, f1: 60, dur: 0.08, gain: 0.25, pos }); },
    empty() { tone({ type: 'square', f0: 950, dur: 0.02, gain: 0.08 }); },
    // The hammer falling on nothing.
    dry() { noise({ filter: 'highpass', f0: 3400, dur: 0.022, gain: 0.32 }); tone({ type: 'square', f0: 190, f1: 120, dur: 0.035, gain: 0.14 }); },
    // Low magazine: f is what is left of it, 0.2 down to 0. Each shot ticks higher as it empties; the last round rings.
    low(f) {
      if (f > 0) tone({ type: 'square', f0: 1500 - f * 3000, dur: 0.02, gain: 0.05, delay: 0.03 });
      else tone({ type: 'triangle', f0: 640, f1: 400, dur: 0.14, gain: 0.16, delay: 0.03 });
    },
    // One shell or magazine pushed home; a pump or bolt drawn back and shut.
    shell() { noise({ filter: 'bandpass', f0: 1500, q: 2, dur: 0.035, gain: 0.26 }); tone({ type: 'square', f0: 300, f1: 210, dur: 0.03, gain: 0.07 }); },
    rack() {
      noise({ filter: 'bandpass', f0: 1100, f1: 700, q: 1.5, dur: 0.06, gain: 0.34 });
      noise({ filter: 'bandpass', f0: 1700, f1: 1000, q: 1.5, dur: 0.05, gain: 0.34, delay: 0.11 });
    },
    // A blade through the air, before it lands.
    swing(heavy) { noise({ filter: 'bandpass', f0: heavy ? 300 : 700, f1: heavy ? 1300 : 2800, q: 1.4, dur: heavy ? 0.24 : 0.15, gain: heavy ? 0.3 : 0.22, att: 0.04 }); },
    // bare: only the first click; the rest is cued by the reload motion (shells, bolts, breeches).
    reload(total, bare) {
      noise({ filter: 'highpass', f0: 2600, dur: 0.04, gain: 0.22 });
      if (bare) return;
      noise({ filter: 'highpass', f0: 1800, dur: 0.05, gain: 0.25, delay: total * 0.55 });
      tone({ type: 'square', f0: 420, f1: 300, dur: 0.04, gain: 0.08, delay: total * 0.85 });
    },
    swap() { noise({ filter: 'bandpass', f0: 900, dur: 0.07, gain: 0.12 }); },
    casing() { tone({ f0: 4300, f1: 3100, dur: 0.05, gain: 0.03, delay: 0.35 + Math.random() * 0.15 }); },
    step(loud) {
      const name = (level.theme === 'forest' || level.theme === 'field' ? 'footstep_grass_00' : 'footstep_concrete_00') + (Math.random() < 0.5 ? 0 : 1);
      if (!sample(name, loud ? 0.5 : 0.28, null, rand(0.9, 1.1))) noise({ f0: 320, f1: 110, dur: 0.08, gain: loud ? 0.2 : 0.11 });
    },
    wood(pos) { if (!sample('impactWood_medium_000', 0.7, pos, rand(0.8, 1.1))) noise({ f0: 500, f1: 150, dur: 0.12, gain: 0.35, pos }); },
    land(k = 1) { noise({ f0: 260, f1: 70, dur: 0.16, gain: 0.3 * k }); },
    hurt() { tone({ type: 'sawtooth', f0: 170, f1: 80, dur: 0.22, gain: 0.22 }); noise({ f0: 900, f1: 200, dur: 0.12, gain: 0.25 }); },
    pickup() { tone({ f0: 660, dur: 0.08, gain: 0.14 }); tone({ f0: 990, dur: 0.14, gain: 0.14, delay: 0.07 }); },
    hit(kill, head) {
      // A kill is confirmed by a dry double tick, higher for a headshot. It goes first, so the limiter never drops it.
      if (kill) { tone({ type: 'square', f0: head ? 2300 : 1700, dur: 0.025, gain: 0.08 }); tone({ type: 'triangle', f0: head ? 1250 : 880, f1: head ? 700 : 440, dur: 0.12, gain: 0.14, delay: 0.035 }); }
      sample('impactSoft_medium_00' + (Math.random() < 0.5 ? 0 : 1), 0.35, null, rand(0.85, 1.2));   // the bullet landing
      if (!kill) tone({ type: 'triangle', f0: head ? 1900 : 1300, dur: 0.035, gain: 0.1 });
    },
    flesh(pos) { noise({ f0: 700, f1: 160, dur: 0.09, gain: 0.3, pos }); },
    ricochet(pos) { tone({ type: 'triangle', f0: 2400 + Math.random() * 1500, f1: 900, dur: 0.09, gain: 0.05, pos }); },
    crawler(pos) { tone({ type: 'sawtooth', f0: 950, f1: 280, dur: 0.32, gain: 0.2, pos }); tone({ type: 'square', f0: 1400, f1: 500, dur: 0.2, gain: 0.07, pos }); },
    husk(pos) { tone({ type: 'sawtooth', f0: 120, f1: 68, dur: 0.5, gain: 0.3, pos, att: 0.05 }); },
    brute(pos) { tone({ type: 'sawtooth', f0: 85, f1: 42, dur: 0.9, gain: 0.5, pos, att: 0.08 }); noise({ f0: 500, f1: 120, dur: 0.8, gain: 0.3, pos }); },
    warden(pos) {
      tone({ type: 'sawtooth', f0: 62, f1: 30, dur: 1.6, gain: 0.7, pos, att: 0.1 });
      tone({ type: 'square', f0: 93, f1: 44, dur: 1.4, gain: 0.25, pos, att: 0.1 });
      noise({ f0: 700, f1: 90, dur: 1.5, gain: 0.4, pos });
    },
    death(pos, big) { tone({ type: 'sawtooth', f0: big ? 140 : 420, f1: big ? 30 : 90, dur: big ? 0.9 : 0.35, gain: 0.3, pos }); noise({ f0: 800, f1: 100, dur: 0.3, gain: 0.3, pos }); },
    spit(pos) { noise({ filter: 'bandpass', f0: 500, f1: 1600, dur: 0.18, gain: 0.3, pos }); },
    thud(pos) { tone({ f0: 70, f1: 30, dur: 0.4, gain: 0.8, pos }); noise({ f0: 400, f1: 60, dur: 0.5, gain: 0.6, pos }); },
    explosion(pos) {
      sample(Math.random() < 0.5 ? 'explosionCrunch_000' : 'explosionCrunch_002', 1, pos, rand(0.85, 1.1));   // crunch on top of the synth boom
      noise({ f0: 1000, f1: 50, dur: 1.1, gain: 1.1, pos }); tone({ f0: 95, f1: 24, dur: 0.8, gain: 0.9, pos });
    },
    bounce(pos) { tone({ type: 'triangle', f0: 700, f1: 400, dur: 0.04, gain: 0.08, pos }); },
    spitter(pos) { tone({ type: 'square', f0: 240, f1: 520, dur: 0.3, gain: 0.14, pos }); noise({ filter: 'bandpass', f0: 700, q: 4, dur: 0.3, gain: 0.2, pos }); },
    stalker(pos) { noise({ filter: 'bandpass', f0: 2600, f1: 900, q: 5, dur: 0.45, gain: 0.3, pos, att: 0.08 }); tone({ f0: 1500, f1: 600, dur: 0.4, gain: 0.07, pos }); },
    matron(pos) { tone({ type: 'sawtooth', f0: 520, f1: 110, dur: 0.8, gain: 0.4, pos, att: 0.05 }); noise({ f0: 1200, f1: 200, dur: 0.6, gain: 0.3, pos }); },
    melee() { sample('impactPunch_heavy_000', 0.6, null, rand(0.9, 1.1)); noise({ f0: 500, f1: 150, dur: 0.12, gain: 0.35 }); },
    arc() { if (sample('laserSmall_002', 0.3, null, rand(0.8, 1.3))) return; noise({ filter: 'bandpass', f0: rand(2500, 4500), q: 3, dur: 0.07, gain: 0.22 }); tone({ type: 'sawtooth', f0: rand(90, 130), dur: 0.07, gain: 0.12 }); },
    door(pos) { tone({ type: 'sawtooth', f0: 55, f1: 38, dur: 2.4, gain: 0.5, pos, att: 0.2 }); noise({ f0: 300, f1: 120, dur: 2.4, gain: 0.3, pos, att: 0.2 }); },
    clang(pos) { if (sample('impactMetal_002', 0.9, pos, rand(0.8, 1.1))) return; tone({ type: 'square', f0: 310, f1: 180, dur: 0.5, gain: 0.5, pos }); tone({ type: 'triangle', f0: 1240, f1: 900, dur: 0.7, gain: 0.25, pos }); noise({ f0: 2500, f1: 300, dur: 0.25, gain: 0.5, pos }); },
    switchOn() { tone({ type: 'square', f0: 180, dur: 0.08, gain: 0.2 }); tone({ f0: 440, f1: 880, dur: 0.5, gain: 0.2, delay: 0.1 }); },
    powerDown() { tone({ type: 'sawtooth', f0: 300, f1: 30, dur: 1.6, gain: 0.5, att: 0.02 }); noise({ f0: 2000, f1: 80, dur: 1.2, gain: 0.3 }); },
    ability(ult) { sample(ult ? 'lowFrequency_explosion_000' : 'forceField_001', ult ? 0.9 : 0.45, null, ult ? 1 : rand(0.9, 1.2)); tone({ type: 'triangle', f0: ult ? 220 : 440, f1: ult ? 880 : 660, dur: ult ? 0.5 : 0.18, gain: 0.22 }); if (ult) noise({ filter: 'bandpass', f0: 400, f1: 3000, dur: 0.5, gain: 0.2 }); },
    flame() { noise({ filter: 'bandpass', f0: rand(500, 900), q: 0.7, dur: 0.12, gain: 0.16 }); },
    sentry(pos) { noise({ filter: 'bandpass', f0: 2200, f1: 900, dur: 0.05, gain: 0.3, pos }); },
    thunder() { noise({ f0: 900, f1: 50, dur: 2.4, gain: 0.9, att: 0.03 }); tone({ f0: 70, f1: 28, dur: 1.8, gain: 0.6, delay: 0.1 }); },
    // d: the kind's stats. Big bodies groan lower, screamers shriek, bloated and leaking ones gurgle.
    moan(pos, d) {
      const k = 1 / (d && d.scale || 1);
      if (d && d.scream) { tone({ type: 'sawtooth', f0: 900, f1: 1500, dur: 0.5, gain: 0.1, pos, att: 0.05 }); return; }
      if (d && (d.boom || d.leak)) noise({ filter: 'bandpass', f0: 260, f1: 140, q: 6, dur: 0.6, gain: 0.25, pos, att: 0.1 });
      tone({ type: 'sawtooth', f0: rand(80, 130) * k, f1: rand(55, 80) * k, dur: rand(0.6, 1.3), gain: 0.16, pos, att: 0.15 });
    },
    ui() { tone({ f0: 520, dur: 0.05, gain: 0.1 }); },
    click() { tone({ type: 'square', f0: 1200, dur: 0.02, gain: 0.05 }); },
    waveStart() { [110, 98, 73].forEach((f, i) => tone({ type: 'sawtooth', f0: f, dur: 0.5, gain: 0.2, delay: i * 0.28, att: 0.03 })); },
    waveClear() { [330, 440, 660].forEach((f, i) => tone({ type: 'triangle', f0: f, dur: 0.3, gain: 0.14, delay: i * 0.12 })); },

    // Heartbeat at low health, plus random distant creaks and drips.
    update(dt) {
      if (!ok()) return;
      music();
      // Danger: hunters close by, a boss alive, low health. It drives the pad and a heartbeat-like pulse.
      let want = 0;
      if (G.state === 'playing') {
        for (const e of enemies.list) if (!e.dead && e.alert) want += e.d.boss ? 0.6 : e.dist < 14 ? 0.16 : 0.05;
        want = clamp(want + (player.hp < 35 ? 0.25 : 0) + (level.blackout > 0 ? 0.3 : 0), 0, 1);
      }
      danger += (want - danger) * Math.min(1, dt * (want > danger ? 1.5 : 0.4));
      rainG.gain.value = G.state === 'playing' && level.open ? G.wx.rain * 0.05 : 0;
      pad.gain.value = danger * danger * 0.035;
      if (G.state !== 'playing') return;
      moanT -= dt;
      if (moanT <= 0 && level.horde && enemies.list.length) {   // the horde is never quiet
        moanT = rand(0.35, 1.1);
        const e = pick(enemies.list);
        if (e.dist < 30) this.moan(e.pos, e.d);
      }
      pulseT -= dt;
      if (pulseT <= 0 && danger > 0.2) {
        pulseT = 0.62 - danger * 0.3;
        tone({ f0: pulseN++ % 4 ? 55 : 73, f1: 36, dur: 0.16, gain: danger * 0.4 });
        if (danger > 0.6 && pulseN % 2) noise({ filter: 'highpass', f0: 6000, dur: 0.03, gain: danger * 0.08 });
      }
      if (player.hp < 35) {
        beatT -= dt;
        if (beatT <= 0) {
          beatT = 0.55 + player.hp / 100;
          tone({ f0: 62, f1: 40, dur: 0.12, gain: 0.5 }); tone({ f0: 55, f1: 36, dur: 0.12, gain: 0.35, delay: 0.16 });
        }
      }
      creakT -= dt;
      if (creakT <= 0) {
        creakT = rand(5, 13);
        const pos = { x: player.pos.x + rand(-25, 25), z: player.pos.z + rand(-25, 25) };
        const r = Math.random();
        if (r < 0.4) tone({ type: 'sawtooth', f0: rand(180, 320), f1: rand(90, 160), dur: rand(0.6, 1.4), gain: 0.12, pos, att: 0.2 });
        else if (r < 0.75) { tone({ f0: 1900, f1: 900, dur: 0.06, gain: 0.1, pos }); tone({ f0: 1500, f1: 700, dur: 0.06, gain: 0.06, pos, delay: 0.5 }); }
        else noise({ filter: 'bandpass', f0: rand(200, 500), q: 6, dur: 1.2, gain: 0.25, pos, att: 0.3 });
      }
    },
  };
})();

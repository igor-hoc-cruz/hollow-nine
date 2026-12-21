'use strict';
// First-person controller: movement, collision, camera, health, flashlight battery.

const player = {
  pos: { x: 0, y: 0, z: 0 }, vel: { x: 0, y: 0, z: 0 },
  yaw: 0, pitch: 0, recoilP: 0, recoilY: 0,
  hp: 100, maxHp: 100, armor: 0, maxArmor: 100,
  crouch: 0, eyeH: 1.65, onGround: true, sprinting: false, dead: false,
  bob: 0, lookDX: 0, lookDY: 0, roll: 0,
  lightOn: true, battery: 100, spot: null,

  reset() {
    Object.assign(this.pos, { x: level.start.x, y: 0, z: level.start.z });
    Object.assign(this.vel, { x: 0, y: 0, z: 0 });
    Object.assign(this, {
      yaw: 0, pitch: 0, recoilP: 0, recoilY: 0, hp: 100, maxHp: 100, armor: 0, maxArmor: 100,
      crouch: 0, eyeH: 1.65, onGround: true, sprinting: false, dead: false, bob: 0, roll: 0, lightOn: true, battery: 100,
    });
  },

  eye() { return [this.pos.x, this.pos.y + this.eyeH, this.pos.z]; },

  // Forward, right and up of the view (recoil included), each as [x, y, z].
  basis() {
    const y = this.yaw + this.recoilY, p = this.pitch + this.recoilP;
    const cp = Math.cos(p), sp = Math.sin(p), sy = Math.sin(y), cy = Math.cos(y);
    return { f: [-sy * cp, sp, -cy * cp], r: [cy, 0, -sy], u: [sy * sp, cp, cy * sp] };
  },

  update(dt) {
    const inp = G.input, k = inp.keys;
    if (this.dead) {                       // fall over and stop
      this.eyeH = approach(this.eyeH, 0.3, dt * 2.2); this.roll = approach(this.roll, 0.9, dt * 1.6);
      this.vel.x *= 0.9; this.vel.z *= 0.9;
      return;
    }

    const seated = vehicle.driving || vehicle.mount;
    const sens = 0.0022 * G.settings.sens * (seated ? 1 : lerp(1, weapons.zoom(), weapons.ads));
    this.yaw -= inp.dx * sens;
    this.pitch = clamp(this.pitch - inp.dy * sens, -1.5, 1.5);
    this.lookDX = inp.dx; this.lookDY = inp.dy;
    inp.dx = inp.dy = 0;
    if (seated) {   // in the truck or on a gun: only the view moves; vehicle.js places the body
      this.eyeH = approach(this.eyeH, vehicle.car ? vehicle.car.d.eye : 1.65, dt * 6);
      this.crouch = 0; this.sprinting = false; this.onGround = true;
      this.recoilP *= Math.exp(-9 * dt); this.recoilY *= Math.exp(-9 * dt);
      return;
    }

    // Crouch is C only: Ctrl+W would close the browser tab mid-fight.
    this.crouch = approach(this.crouch, k.KeyC ? 1 : 0, dt * 8);
    this.eyeH = lerp(1.65, 1.0, this.crouch);
    const height = lerp(1.8, 1.15, this.crouch);

    let mx = (k.KeyD ? 1 : 0) - (k.KeyA ? 1 : 0), mz = (k.KeyW ? 1 : 0) - (k.KeyS ? 1 : 0);
    const len = Math.hypot(mx, mz);
    if (len) { mx /= len; mz /= len; }
    this.sprinting = !!(k.ShiftLeft && mz > 0 && this.crouch < 0.3 && !inp.fire && !inp.ads);
    const speed = (this.sprinting ? 8.2 : 5) * G.mods.speed * (abilities.over > 0 ? 1.3 : 1) * (1 - weapons.spinT * 0.3) * lerp(1, 0.5, this.crouch) * lerp(1, 0.6, weapons.ads);
    const sy = Math.sin(this.yaw), cy = Math.cos(this.yaw);
    const wx = (cy * mx - sy * mz) * speed, wz = (-sy * mx - cy * mz) * speed;
    const a = Math.min(1, (this.onGround ? 11 : 2.2) * dt);
    this.vel.x += (wx - this.vel.x) * a;
    this.vel.z += (wz - this.vel.z) * a;
    if (k.Space && this.onGround) { this.vel.y = 7.6; this.onGround = false; audio.step(true); }
    this.vel.y -= 21 * dt;

    this.pos.x += this.vel.x * dt; this.pos.y += this.vel.y * dt; this.pos.z += this.vel.z * dt;
    const ground = level.resolve(this.pos, 0.4, height);
    if (this.pos.y <= ground) {
      if (this.vel.y < -9) { audio.land(); G.shake = Math.max(G.shake, 0.2); }
      this.pos.y = ground; this.vel.y = 0; this.onGround = true;
    } else this.onGround = false;
    if (this.pos.y + height > level.ceil) { this.pos.y = level.ceil - height; this.vel.y = Math.min(0, this.vel.y); }

    // Footsteps: heard by the player and, unless crouched, by enemies.
    const hs = Math.hypot(this.vel.x, this.vel.z);
    if (this.onGround && hs > 0.5) {
      const before = Math.floor(this.bob / Math.PI);
      this.bob += hs * dt * 1.75;
      if (Math.floor(this.bob / Math.PI) !== before) {
        audio.step(this.sprinting);
        if (this.crouch < 0.5) enemies.noise(this.pos.x, this.pos.z, this.sprinting ? 11 : 5);
      }
    }
    this.roll = approach(this.roll, -mx * 0.02, dt * 0.15);
    this.recoilP *= Math.exp(-9 * dt); this.recoilY *= Math.exp(-9 * dt);

    // Flashlight battery: drains while on, recharges while off.
    if (this.lightOn) { this.battery -= dt * 2.2; if (this.battery <= 0) { this.battery = 0; this.lightOn = false; audio.click(); } }
    else this.battery = Math.min(100, this.battery + dt * 7);
  },

  toggleLight() {
    if (!this.lightOn && this.battery < 5) return;
    this.lightOn = !this.lightOn;
    audio.click();
  },

  // from: { x, z } of whatever caused the damage (for the direction marker).
  damage(n, from) {
    if (this.dead || G.god || G.state !== 'playing' || abilities.iframes > 0) return;
    if (vehicle.driving) { vehicle.hit(n * 0.5); return; }   // the cab takes it
    n *= G.diff.dmg;
    const soak = Math.min(this.armor, n * 0.6);
    this.armor -= soak; this.hp -= n - soak;
    G.shake = Math.max(G.shake, 0.4);
    G.stats.taken += n;
    audio.hurt();
    hud.damage(from);
    if (this.hp <= 0 && G.perks.secondWind) {   // bought in the armoury: once per run
      G.perks.secondWind = false;
      this.hp = 30; abilities.iframes = 2.5;
      hud.banner('SECOND WIND', 'You get one more chance.');
    }
    if (this.hp <= 0) { this.hp = 0; this.dead = true; G.onDeath(); }
  },

  applyCamera(cam, dt) {
    G.shake = Math.max(0, G.shake - dt * 2.4);
    const s = G.shake * G.shake * 0.09, hs = Math.min(1, Math.hypot(this.vel.x, this.vel.z) / 5);
    const bobY = this.onGround ? Math.sin(this.bob * 2) * 0.035 * hs : 0;
    cam.position.set(this.pos.x + rand(-s, s), this.pos.y + this.eyeH + bobY + rand(-s, s), this.pos.z + rand(-s, s));
    cam.rotation.set(this.pitch + this.recoilP + rand(-s, s) * 0.5, this.yaw + this.recoilY + rand(-s, s) * 0.5, this.roll, 'YXZ');
    // Flashlight flickers when the battery is nearly flat.
    const weak = this.battery < 15 && Math.sin(G.time * 40) * Math.sin(G.time * 13) > 0.2;
    this.spot.intensity = this.lightOn && !weak ? this.spot.userData.base : 0;
  },
};

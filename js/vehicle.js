'use strict';
// Vehicles (huge horde maps) and mounted heavy guns (huge maps and the wall).
// E beside one gets in or takes the gun; E again gets out.

const vehicle = (() => {
  // max: top speed in m/s. ram: damage per m/s to whatever is run over. burn: fuel used per second at top speed.
  const KINDS = {
    truck: { name: 'TRUCK', hp: 600, max: 15, acc: 11, r: 1.5, ram: 28, turn: 1.7, eye: 2.45, burn: 0.9 },
    bike: { name: 'MOTORBIKE', hp: 220, max: 23, acc: 18, r: 0.8, ram: 12, turn: 2.5, eye: 1.5, burn: 0.55 },
    // Slow and thirsty, but hard to stop, and its roof gun fires on its own while you drive.
    apc: { name: 'ARMOURED CAR', hp: 1500, max: 11, acc: 8, r: 1.7, ram: 34, turn: 1.3, eye: 2.7, burn: 1.5, gun: true },
  };

  const V = {
    cars: [],          // { kind, d, x, z, yaw, v, hp, fuel, mesh, gunT, turret }
    car: null,         // the one being driven
    mounts: [],        // { x, z, heat, jam, mesh, gun }
    mount: null,       // the gun the player is on
    get driving() { return !!V.car; },
  };
  let scene = null, shotT = 0;
  const BOX = new THREE.BoxGeometry(1, 1, 1);
  const mat = (color, o) => new THREE.MeshStandardMaterial(Object.assign({ color, roughness: 0.7, metalness: 0.3, flatShading: true }, o));
  const BODY = mat(0x4a5a3a), STEEL = mat(0x4a4f55, { metalness: 0.6 }), RED = mat(0x8c2a1a), DARK = mat(0x15171a);
  const GLASS = mat(0x1c2a33, { metalness: 0.8, roughness: 0.2 }), GUNM = mat(0x2a2d31, { metalness: 0.6 });
  const LAMP = new THREE.MeshBasicMaterial({ color: 0xfff2c0 });

  function part(g, w, h, d, m, x, y, z) {
    const b = new THREE.Mesh(BOX, m);
    b.scale.set(w, h, d); b.position.set(x, y, z); b.castShadow = true;
    g.add(b);
    return b;
  }

  // Every model faces +z.
  function build(kind) {
    let turret = null;
    // With the model pack: a pickup for the truck and a heavy truck for the armoured car (the bike has no model).
    const model = kind !== 'bike' && assets.clone(kind, kind === 'truck' ? 4.8 : 5.6);
    if (model) {
      if (kind === 'apc') {
        turret = new THREE.Group();
        part(turret, 0.7, 0.4, 0.7, GUNM, 0, 0, 0); part(turret, 0.12, 0.12, 1.2, DARK, 0, 0.05, 0.8);
        turret.position.set(0, new THREE.Box3().setFromObject(model).max.y + 0.2, -0.6);
        model.add(turret);
      }
      return { g: model, turret };
    }
    const g = new THREE.Group();
    if (kind === 'truck') {
      part(g, 2.1, 0.5, 4.6, BODY, 0, 0.75, 0);                 // chassis
      part(g, 2.0, 0.9, 1.5, BODY, 0, 1.45, 0.9);               // cab
      part(g, 1.8, 0.5, 0.06, GLASS, 0, 1.6, 1.66);
      part(g, 2.0, 0.6, 1.1, BODY, 0, 1.3, 1.95);               // bonnet
      part(g, 2.2, 0.35, 0.25, DARK, 0, 0.8, 2.5);              // bull bar
      part(g, 2.1, 0.5, 2.2, DARK, 0, 1.15, -1.2);              // bed
      for (const [x, z] of [[1.05, 1.5], [-1.05, 1.5], [1.05, -1.4], [-1.05, -1.4]]) part(g, 0.4, 0.8, 0.8, DARK, x, 0.4, z);
      part(g, 0.3, 0.2, 0.05, LAMP, 0.7, 1.15, 2.52); part(g, 0.3, 0.2, 0.05, LAMP, -0.7, 1.15, 2.52);
    } else if (kind === 'bike') {
      part(g, 0.3, 0.4, 1.5, RED, 0, 0.75, 0);                  // frame and tank
      part(g, 0.34, 0.14, 0.6, DARK, 0, 1.0, -0.35);            // seat
      part(g, 0.2, 0.7, 0.7, DARK, 0, 0.35, 0.85); part(g, 0.2, 0.7, 0.7, DARK, 0, 0.35, -0.8);   // wheels
      part(g, 0.8, 0.06, 0.08, STEEL, 0, 1.15, 0.6);            // handlebars
      part(g, 0.18, 0.16, 0.05, LAMP, 0, 0.95, 1.05);
    } else {
      part(g, 2.5, 1.3, 5.0, STEEL, 0, 1.0, 0);                 // hull
      part(g, 2.3, 0.5, 2.6, STEEL, 0, 1.9, -0.3);
      part(g, 2.6, 0.4, 0.3, DARK, 0, 0.7, 2.6);                // ram
      part(g, 1.6, 0.3, 0.06, GLASS, 0, 1.5, 2.52);             // slit
      for (const [x, z] of [[1.3, 1.7], [-1.3, 1.7], [1.3, 0], [-1.3, 0], [1.3, -1.7], [-1.3, -1.7]]) part(g, 0.45, 0.9, 0.9, DARK, x, 0.45, z);
      turret = new THREE.Group();                               // roof gun
      part(turret, 0.7, 0.4, 0.7, GUNM, 0, 0, 0); part(turret, 0.12, 0.12, 1.2, DARK, 0, 0.05, 0.8);
      turret.position.set(0, 2.35, -0.6);
      g.add(turret);
      part(g, 0.3, 0.2, 0.05, LAMP, 0.9, 1.2, 2.52); part(g, 0.3, 0.2, 0.05, LAMP, -0.9, 1.2, 2.52);
    }
    return { g, turret };
  }

  function buildMount() {
    const g = new THREE.Group(), gun = new THREE.Group();
    part(g, 0.7, 0.9, 0.7, GUNM, 0, 0.45, 0);                 // post
    part(gun, 0.22, 0.24, 0.9, GUNM, 0, 0, 0.1); part(gun, 0.09, 0.09, 1.0, DARK, 0, 0.02, 0.95);
    part(gun, 0.5, 0.4, 0.05, DARK, 0, 0.05, 0.45);           // shield
    gun.position.y = 1.15;
    g.add(gun);
    return { g, gun };
  }

  V.init = sc => { scene = sc; };

  // Called for every new run, after the map is loaded.
  V.reset = () => {
    for (const c of V.cars) scene.remove(c.mesh);
    for (const m of V.mounts) scene.remove(m.mesh);
    Object.assign(V, { cars: [], car: null, mounts: [], mount: null });
    if (!level.horde) return;
    const s = level.start, free = (x, z) => level.center(level.nearestFree(level.cell(x, z)));
    const addMount = (x, z) => {
      const m = buildMount();
      m.g.position.set(x, 0, z);
      scene.add(m.g);
      V.mounts.push({ x, z, heat: 0, jam: false, mesh: m.g, gun: m.gun });
    };
    if (level.wallZ) {
      for (const cx of [10, 20, 30]) addMount((cx + 0.5) * CELL, (level.wallZ + 1.4) * CELL);   // just behind the wall
    } else if (level.big) {
      // The vehicles wait just outside the base, the guns stand inside it.
      for (const [kind, dx, dz] of [['truck', 20, 6], ['bike', -19, 4], ['apc', 6, -21]]) {
        const at = free(s.x + dx, s.z + dz), d = KINDS[kind], m = build(kind);
        m.g.position.set(at.x, 0, at.z);
        scene.add(m.g);
        V.cars.push({ kind, d, x: at.x, z: at.z, yaw: 0, v: 0, hp: d.hp, fuel: 100, mesh: m.g, turret: m.turret, gunT: 0 });
      }
      for (const [dx, dz] of [[-9, 5], [9, -7]]) { const c = free(s.x + dx, s.z + dz); addMount(c.x, c.z); }
    }
  };

  // The usable vehicle within reach of the player, if any.
  const nearCar = () => V.cars.find(c => c.hp > 0 && Math.hypot(c.x - player.pos.x, c.z - player.pos.z) < c.d.r + 2);

  // What E would do right now: a vehicle's kind, 'gun', 'out' or null. Used for the on-screen prompt as well.
  V.prompt = () => {
    const p = player.pos, c = nearCar();
    if (V.car || V.mount) return 'out';
    if (c) return c.kind;
    if (V.mounts.some(m => Math.hypot(m.x - p.x, m.z - p.z) < 2.2)) return 'gun';
    return null;
  };

  // E: get in, take the gun, or get out. Returns false when there is nothing here to use.
  V.use = () => {
    const p = player, what = V.prompt();
    if (!what || p.dead) return false;
    if (what === 'out') {
      const t = V.car;
      if (t) {   // step out on the driver's side
        const out = { x: t.x - Math.cos(t.yaw) * (t.d.r + 0.8), y: 0, z: t.z + Math.sin(t.yaw) * (t.d.r + 0.8) };
        level.resolve(out, 0.4, 1.8);
        p.pos.x = out.x; p.pos.z = out.z;
        t.v = 0;
      }
      V.car = null; V.mount = null;
    } else if (what === 'gun') {
      V.mount = V.mounts.find(m => Math.hypot(m.x - p.pos.x, m.z - p.pos.z) < 2.2);
      p.pos.x = V.mount.x; p.pos.z = V.mount.z + 0.9; p.vel.x = p.vel.z = 0;
    } else { V.car = nearCar(); p.yaw = V.car.yaw + Math.PI; p.pitch = -0.1; }
    audio.click();
    return true;
  };

  // The vehicle takes the blows meant for the driver.
  V.hit = (dmg, car = V.car) => {
    if (!car || car.hp <= 0) return;
    car.hp -= dmg;
    if (car.hp > 0) return;
    if (V.car === car) V.car = null;
    car.mesh.traverse(o => { if (o.material && o.material !== LAMP) o.material = DARK; });
    hud.banner(`THE ${car.d.name} IS FINISHED`, 'On foot from here.');
    G.explode(car.x, 1, car.z, 6, 200, 0.4);
  };

  // Shop and supply drops: every surviving vehicle refuelled and repaired.
  V.service = () => { for (const c of V.cars) if (c.hp > 0) { c.hp = c.d.hp; c.fuel = 100; } };

  function drive(t, dt) {
    const p = player, k = G.input.keys, d = t.d, on = V.car === t;
    if (on) {
      // W and S drive, A and D steer; the mouse still looks around freely. No fuel: it rolls to a stop.
      const gas = t.fuel > 0 ? (k.KeyW ? 1 : 0) - (k.KeyS ? 1 : 0) : 0, turn = ((k.KeyA ? 1 : 0) - (k.KeyD ? 1 : 0)) * d.turn * dt * clamp(t.v / 5, -1, 1);
      t.v = gas ? clamp(t.v + gas * (gas > 0 ? d.acc : 16) * dt, -6, d.max) : t.v * Math.max(0, 1 - 1.2 * dt);
      t.yaw += turn; p.yaw += turn;   // the view turns with the vehicle
      t.fuel = Math.max(0, t.fuel - d.burn * Math.abs(t.v) / d.max * dt);
    } else t.v *= Math.max(0, 1 - 3 * dt);
    if (Math.abs(t.v) < 0.02 && !on) return;

    const pos = { x: t.x + Math.sin(t.yaw) * t.v * dt, y: 0, z: t.z + Math.cos(t.yaw) * t.v * dt }, wx = pos.x, wz = pos.z;
    level.resolve(pos, d.r, 2.2);
    if (Math.hypot(pos.x - wx, pos.z - wz) > Math.abs(t.v) * dt * 0.5 && Math.abs(t.v) > 3) {   // ran into something solid
      V.hit(Math.abs(t.v) * 2, t); t.v *= -0.25; G.shake = Math.max(G.shake, 0.4); audio.clang(pos);
    }
    t.x = pos.x; t.z = pos.z;

    // The dead: run them down at speed; at a crawl they swarm the vehicle and beat on it.
    const fast = Math.abs(t.v) > 2.5, hx = Math.sin(t.yaw) * Math.sign(t.v), hz = Math.cos(t.yaw) * Math.sign(t.v);
    let target = null, td = 24;
    for (const e of enemies.list) {
      if (e.dead) continue;
      const dx = e.pos.x - t.x, dz = e.pos.z - t.z, dist = Math.hypot(dx, dz) || 0.01, reach = d.r + 0.5 + e.d.r;
      if (dist < td) { td = dist; target = e; }
      if (dist > reach) continue;
      if (fast) {
        enemies.damage(e, d.ram * Math.abs(t.v), { dx: dx + hx * 2, dz: dz + hz * 2, boom: true, x: e.pos.x, y: 0.8, z: e.pos.z });
        t.v *= e.d.boss ? 0.5 : d.r < 1 ? 0.95 : 0.985; t.hp -= e.d.boss ? 20 : d.r < 1 ? 1.5 : 0.4;   // the bike feels every body
        if (e.d.boss) G.shake = Math.max(G.shake, 0.5);
      } else if (on) t.hp -= e.d.dmg * 0.25 * dt;
      if (!e.dead) { e.pos.x = t.x + dx / dist * reach; e.pos.z = t.z + dz / dist * reach; }   // nothing stands inside it
    }
    // The armoured car's roof gun picks its own targets while someone is driving.
    if (d.gun && on) {
      t.gunT -= dt;
      if (target) t.turret.rotation.y = Math.atan2(target.pos.x - t.x, target.pos.z - t.z) - t.yaw;
      if (target && t.gunT <= 0) {
        t.gunT = 0.12;
        const from = [t.x, 2.4, t.z], to = [target.pos.x, target.pos.y + target.d.h * 0.6, target.pos.z];
        if (level.los(from, to)) {
          fx.tracer(from, to, 0xffd070);
          audio.sentry({ x: t.x, z: t.z });
          enemies.damage(target, 20, { dx: to[0] - from[0], dz: to[2] - from[2], x: to[0], y: to[1], z: to[2] });
        }
      }
    }
    if (t.hp <= 0) V.hit(0, t);
    t.mesh.position.set(t.x, 0, t.z); t.mesh.rotation.y = t.yaw;
    if (V.car === t) { p.pos.x = t.x; p.pos.z = t.z; p.pos.y = 0; p.vel.x = p.vel.z = p.vel.y = 0; }
  }

  V.update = dt => {
    const p = player;
    audio.engine(V.car ? Math.abs(V.car.v) / V.car.d.max : -1);
    for (const c of V.cars) if (c.hp > 0) drive(c, dt);

    // Mounted gun: hold fire to shoot; it heats up and jams until it has cooled.
    for (const m of V.mounts) {
      m.heat = Math.max(0, m.heat - dt * 0.33);
      if (m.jam && m.heat < 0.35) m.jam = false;
    }
    const m = V.mount;
    if (m) {
      p.pos.x = m.x; p.pos.z = m.z + 0.9; p.vel.x = p.vel.z = 0;
      m.gun.rotation.set(-p.pitch, p.yaw + Math.PI, 0, 'YXZ');
      shotT -= dt;
      if ((G.input.fire || G.input.tap) && !m.jam && shotT <= 0) {
        shotT = 0.066;
        weapons.heavyShot();
        m.heat += 0.045;   // about three seconds of steady fire before it jams
        if (m.heat >= 1) { m.jam = true; audio.empty(); hud.feed('GUN OVERHEATED', 'head'); }
      }
      G.input.tap = false;
    }
  };

  return V;
})();

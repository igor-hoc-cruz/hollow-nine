'use strict';
// Survivors: rescued through a horde event, they follow the player and shoot the dead.

const allies = (() => {
  const S = { list: [], MAX: 3 };
  let scene = null;
  const BOX = new THREE.BoxGeometry(1, 1, 1);
  const mat = color => new THREE.MeshStandardMaterial({ color, roughness: 0.8, flatShading: true });
  const JACKETS = [0x2f6aa8, 0xb8862a, 0x8a3f8f], SKIN = mat(0xc49a7c), LEGS = mat(0x2a2f38), GUN = mat(0x15171a);

  function build(i) {
    // With the model pack: one of three animated characters. They are skinned, so each survivor takes a whole
    // model for itself (slot i) instead of a copy.
    const src = assets.models['surv' + i];
    if (src) {
      if (!src.rig) {
        const model = new THREE.Group(), mixer = new THREE.AnimationMixer(src.scene), acts = {}, v = new THREE.Vector3();
        // Height is measured on the posed skin (the raw mesh is in other units), then scaled to 1.8 m.
        let lo = Infinity, hi = -Infinity;
        src.scene.updateMatrixWorld(true);
        src.scene.traverse(o => {
          if (!o.isMesh) return;
          o.castShadow = true; o.frustumCulled = false;
          if (o.isSkinnedMesh) for (let k = 0; k < o.geometry.attributes.position.count; k += 5) { o.getVertexPosition(k, v).applyMatrix4(o.matrixWorld); lo = Math.min(lo, v.y); hi = Math.max(hi, v.y); }
          else if (o.parent.name === 'Middle1L' && o.name !== 'Pistol') o.visible = false;   // knives, bats and guitars: survivors shoot
        });
        src.scene.scale.multiplyScalar(1.8 / (hi - lo));
        // Everyone carries the pistol that one of the characters comes with.
        const hand = src.scene.getObjectByName('Middle1L'), gun = assets.models.surv2 && assets.models.surv2.scene.getObjectByName('Pistol');
        if (hand && gun && !hand.getObjectByName('Pistol')) hand.add(gun.clone());
        model.add(src.scene);
        for (const [k, n] of [['idle', 'Idle_Gun'], ['walk', 'Run_Gun'], ['shoot', 'Idle_Gun']]) { const c = THREE.AnimationClip.findByName(src.animations, n); if (c) acts[k] = mixer.clipAction(c); }
        Object.assign(model.userData, { mixer, acts, now: null });
        src.rig = model;
      }
      return src.rig;
    }
    const g = new THREE.Group(), jacket = mat(JACKETS[i % JACKETS.length]);
    const part = (w, h, d, m, x, y, z) => { const b = new THREE.Mesh(BOX, m); b.scale.set(w, h, d); b.position.set(x, y, z); b.castShadow = true; g.add(b); };
    part(0.17, 0.9, 0.19, LEGS, 0.13, 0.45, 0); part(0.17, 0.9, 0.19, LEGS, -0.13, 0.45, 0);
    part(0.5, 0.65, 0.28, jacket, 0, 1.22, 0); part(0.28, 0.3, 0.28, SKIN, 0, 1.7, 0);
    part(0.12, 0.12, 0.55, jacket, 0.3, 1.35, 0.25); part(0.12, 0.12, 0.55, jacket, -0.22, 1.35, 0.25);
    part(0.07, 0.1, 0.7, GUN, 0.05, 1.33, 0.55);
    return g;
  }

  S.init = sc => { scene = sc; };
  S.build = build;   // co-op draws the other players with the same three characters (net.js)
  S.reset = () => { for (const a of S.list) scene.remove(a.mesh); S.list.length = 0; };

  S.add = (x, z) => {
    if (S.list.length >= S.MAX) return false;
    const slot = [0, 1, 2].find(i => !S.list.some(a => a.slot === i)), mesh = build(slot);
    scene.add(mesh);
    S.list.push({ pos: { x, y: 0, z }, yaw: 0, hp: 120, max: 120, cool: rand(0.3), side: slot - 1, slot, mesh, shotT: 0 });
    return true;
  };

  S.update = dt => {
    const p = player;
    for (let i = S.list.length - 1; i >= 0; i--) {
      const a = S.list[i];
      // Keep a few metres off the player's shoulder; if left far behind, catch up at once.
      const tx = p.pos.x + Math.cos(p.yaw) * a.side * 2.2 + Math.sin(p.yaw) * 2.5, tz = p.pos.z - Math.sin(p.yaw) * a.side * 2.2 + Math.cos(p.yaw) * 2.5;
      const dx = tx - a.pos.x, dz = tz - a.pos.z, d = Math.hypot(dx, dz);
      if (d > 45) { a.pos.x = tx; a.pos.z = tz; }
      else if (d > 1.2) {
        const sp = Math.min(vehicle.driving ? 16 : 6.5, d * 2.5);
        a.pos.x += dx / d * sp * dt; a.pos.z += dz / d * sp * dt;
        level.resolve(a.pos, 0.35, 1.8);
      }

      a.cool -= dt;
      if (a.cool <= 0) {
        a.cool = 0.28;
        // One pass over the dead: who is the nearest target, and how many are close enough to claw.
        let best = null, bd = 18, close = 0;
        for (const e of enemies.list) {
          if (e.dead) continue;
          const ed = Math.hypot(e.pos.x - a.pos.x, e.pos.z - a.pos.z);
          if (ed < e.d.r + 1.1) close++;
          if (ed < bd) { bd = ed; best = e; }
        }
        a.hp = close ? a.hp - close * 5 * 0.28 : Math.min(a.max, a.hp + 2 * 0.28);
        if (best) {
          const from = [a.pos.x, 1.35, a.pos.z], to = [best.pos.x, best.pos.y + best.d.h * 0.6, best.pos.z];
          a.yaw = Math.atan2(to[0] - from[0], to[2] - from[2]);
          if (level.los(from, to)) {
            a.shotT = 0.4;
            fx.tracer(from, to, 0xffe2a0);
            audio.sentry(a.pos);
            enemies.damage(best, 14, { dx: to[0] - from[0], dz: to[2] - from[2], x: to[0], y: to[1], z: to[2] });
          }
        } else if (d > 1.2) a.yaw = Math.atan2(dx, dz);
      }
      if (a.hp <= 0) {
        scene.remove(a.mesh); S.list.splice(i, 1);
        fx.burst(a.pos.x, 1, a.pos.z, { n: 10, color: 0x7a0c0c, speed: 4, life: 0.7, size: 0.12 });
        hud.feed('A SURVIVOR IS DOWN', 'head');
        continue;
      }
      a.mesh.position.set(a.pos.x, 0, a.pos.z); a.mesh.rotation.y = a.yaw;
      const u = a.mesh.userData;
      if (u.mixer) {   // pick the animation that fits what the survivor is doing
        a.shotT -= dt;
        const want = a.shotT > 0 ? 'shoot' : d > 1.2 ? 'walk' : 'idle';
        if (u.now !== want && u.acts[want]) { if (u.acts[u.now]) u.acts[u.now].stop(); u.acts[want].play(); u.now = want; }
        u.mixer.update(dt);
      }
    }
  };

  return S;
})();

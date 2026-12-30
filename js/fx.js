'use strict';
// Pooled visual effects: particles, decals, tracers, shell casings, flash lights and dust motes.

const fx = (() => {
  const NP = 520, ND = 110, NC = 40, NT = 44, NM = 160, NB = 700, NR = 1800;
  const dummy = new THREE.Object3D(), col = new THREE.Color(), Z = new THREE.Vector3(0, 0, 1), nv = new THREE.Vector3();
  const P = [], C = [], T = [], lights = {};
  let parts, decals, casings, motes, rain, pools, pNext = 0, dNext = 0, cNext = 0, tNext = 0, bNext = 0;

  function hide(mesh, i) {
    dummy.position.set(0, -50, 0); dummy.scale.setScalar(0); dummy.rotation.set(0, 0, 0); dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
  }

  function instanced(scene, geo, mat, n) {
    const m = new THREE.InstancedMesh(geo, mat, n);
    m.frustumCulled = false;
    for (let i = 0; i < n; i++) { hide(m, i); m.setColorAt(i, col.set(0xffffff)); }
    scene.add(m);
    return m;
  }

  function blobTexture() {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 2, 32, 32, 30);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.55, 'rgba(255,255,255,0.75)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    return new THREE.CanvasTexture(c);
  }

  // Billboard sprites from the effect pack: flames, smoke, sparks, flashes. A fixed pool, oldest reused first.
  const S = [];
  let sNext = 0;

  const F = {
    // name: a sprite of assets.tex. o: size, grow (size gained per second), life, rise, color, add (glow), spin.
    sprite(name, x, y, z, o) {
      const map = assets.tex[name];
      if (!map || !S.length) return;
      const s = S[sNext]; sNext = (sNext + 1) % S.length;
      const m = s.mesh.material;
      m.map = map; m.color.set(o.color === undefined ? 0xffffff : o.color); m.blending = o.add ? THREE.AdditiveBlending : THREE.NormalBlending;
      m.rotation = Math.random() * 6.28; m.opacity = 1;
      Object.assign(s, { life: o.life || 0.6, max: o.life || 0.6, size: o.size || 1, grow: o.grow || 0, rise: o.rise || 0, spin: o.spin || 0, peak: o.opacity || 1 });
      s.mesh.position.set(x, y, z); s.mesh.scale.setScalar(s.size); s.mesh.visible = true;
    },

    init(scene) {
      for (let i = 0; i < 90; i++) {
        const mesh = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthWrite: false }));
        mesh.visible = false; scene.add(mesh);
        S.push({ mesh, life: 0 });
      }
      parts = instanced(scene, new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial(), NP);
      for (let i = 0; i < NP; i++) P.push({ life: 0 });
      decals = instanced(scene, new THREE.PlaneGeometry(1, 1),
        new THREE.MeshBasicMaterial({ map: blobTexture(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 }), ND);
      // Blood pools get their own large pool of decals, so the floor keeps the record of a long fight.
      pools = instanced(scene, new THREE.PlaneGeometry(1, 1),
        new THREE.MeshBasicMaterial({ map: decals.material.map, color: 0x4a0606, transparent: true, opacity: 0.85, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3 }), NB);
      casings = instanced(scene, new THREE.BoxGeometry(0.02, 0.02, 0.05), new THREE.MeshStandardMaterial({ metalness: 0.8, roughness: 0.35 }), NC);   // each case carries its own colour
      for (let i = 0; i < NC; i++) C.push({ life: 0 });
      for (let i = 0; i < NT; i++) {
        const m = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.025, 1),
          new THREE.MeshBasicMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
        m.visible = false; scene.add(m);
        T.push({ mesh: m, life: 0 });
      }
      // Two reusable lights kept in the scene at zero, so the light count never changes mid-game.
      for (const k of ['muzzle', 'boom']) {
        const l = new THREE.PointLight(0xffffff, 0, k === 'boom' ? 26 : 12, 2);
        scene.add(l);
        lights[k] = { light: l, life: 0, max: 1, peak: 0 };
      }
      const pos = new Float32Array(NM * 3);
      for (let i = 0; i < NM * 3; i++) pos[i] = rand(-7, 7);
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      motes = new THREE.Points(g, new THREE.PointsMaterial({ color: 0x8fa3a0, size: 0.035, transparent: true, opacity: 0.4, depthWrite: false }));
      motes.frustumCulled = false;
      scene.add(motes);
      // Rain: streaks falling in a box that follows the player (shown only outdoors, when the weather asks for it).
      const rp = new Float32Array(NR * 3);
      for (let i = 0; i < NR; i++) { rp[i * 3] = rand(-18, 18); rp[i * 3 + 1] = rand(0, 16); rp[i * 3 + 2] = rand(-18, 18); }
      const rg = new THREE.BufferGeometry();
      rg.setAttribute('position', new THREE.BufferAttribute(rp, 3));
      rain = new THREE.Points(rg, new THREE.PointsMaterial({ color: 0xa8c0d0, size: 0.07, transparent: true, opacity: 0.55, depthWrite: false }));
      rain.frustumCulled = false; rain.visible = false;
      scene.add(rain);
    },

    reset() {
      for (const s of S) { s.life = 0; s.mesh.visible = false; }
      for (let i = 0; i < NP; i++) { P[i].life = 0; hide(parts, i); }
      for (let i = 0; i < ND; i++) hide(decals, i);
      for (let i = 0; i < NB; i++) hide(pools, i);
      pools.instanceMatrix.needsUpdate = true;
      for (let i = 0; i < NC; i++) { C[i].life = 0; hide(casings, i); }
      for (const t of T) { t.life = 0; t.mesh.visible = false; }
      parts.instanceMatrix.needsUpdate = decals.instanceMatrix.needsUpdate = casings.instanceMatrix.needsUpdate = true;
    },

    // o: { n, color, speed, life, size, grav, up }
    burst(x, y, z, o) {
      for (let i = 0; i < o.n; i++) {
        const p = P[pNext], a = Math.random() * 6.283, e = Math.acos(rand(-1, 1)), s = o.speed * rand(0.3, 1);
        p.x = x; p.y = y; p.z = z;
        p.vx = Math.sin(e) * Math.cos(a) * s; p.vy = Math.cos(e) * s + (o.up || 0); p.vz = Math.sin(e) * Math.sin(a) * s;
        p.life = p.max = o.life * rand(0.6, 1); p.size = o.size * rand(0.5, 1); p.grav = o.grav === undefined ? 12 : o.grav;
        parts.setColorAt(pNext, col.set(o.color).multiplyScalar(rand(0.7, 1)));
        pNext = (pNext + 1) % NP;
      }
      parts.instanceColor.needsUpdate = true;
    },

    decal(x, y, z, nx, ny, nz, size, color) {
      if (level.wet && level.wet(x, z)) return;   // nothing scorches the water
      dummy.position.set(x + nx * 0.012, y + ny * 0.012, z + nz * 0.012);
      dummy.quaternion.setFromUnitVectors(Z, nv.set(nx, ny, nz));
      dummy.rotateZ(Math.random() * 6.283);
      dummy.scale.set(size, size, 1); dummy.updateMatrix();
      decals.setMatrixAt(dNext, dummy.matrix);
      decals.setColorAt(dNext, col.set(color));
      decals.instanceMatrix.needsUpdate = decals.instanceColor.needsUpdate = true;
      dNext = (dNext + 1) % ND;
    },

    blood(x, z, size) {
      dummy.position.set(x, 0.014, z);
      dummy.rotation.set(-Math.PI / 2, 0, Math.random() * 6.283);
      dummy.scale.set(size * rand(0.7, 1.2), size * rand(0.7, 1.2), 1); dummy.updateMatrix();
      pools.setMatrixAt(bNext, dummy.matrix);
      pools.instanceMatrix.needsUpdate = true;
      bNext = (bNext + 1) % NB;
    },

    // a and b are [x, y, z].
    tracer(a, b, color) {
      const t = T[tNext]; tNext = (tNext + 1) % NT;
      const len = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
      if (len < 0.5) return;
      t.mesh.position.set((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
      t.mesh.lookAt(b[0], b[1], b[2]);
      t.mesh.scale.set(1, 1, len);
      t.mesh.material.color.set(color); t.mesh.material.opacity = 0.9;
      t.mesh.visible = true; t.life = 0.08;
    },

    // size: 1 is a pistol case. color: brass unless told otherwise. The oldest of the NC cases is reused; nothing is created per shot.
    casing(x, y, z, vx, vy, vz, size, color) {
      const i = cNext, c = C[i]; cNext = (cNext + 1) % NC;
      c.x = x; c.y = y; c.z = z; c.vx = vx; c.vy = vy; c.vz = vz; c.life = 4; c.spin = rand(8, 20); c.rot = 0; c.size = size || 1;
      casings.setColorAt(i, col.set(color === undefined ? 0xc9a227 : color)); casings.instanceColor.needsUpdate = true;
    },

    flash(kind, pos, color, intensity, life) {
      const l = lights[kind];
      l.light.position.set(pos[0], pos[1], pos[2]); l.light.color.set(color);
      l.life = l.max = life; l.peak = intensity;
    },

    update(dt) {
      for (const s of S) {
        if (s.life <= 0) continue;
        s.life -= dt;
        if (s.life <= 0) { s.mesh.visible = false; continue; }
        s.size += s.grow * dt; s.mesh.scale.setScalar(s.size); s.mesh.position.y += s.rise * dt;
        s.mesh.material.rotation += s.spin * dt; s.mesh.material.opacity = Math.min(1, s.life / s.max * 2) * s.peak;
      }
      let moved = false;
      for (let i = 0; i < NP; i++) {
        const p = P[i];
        if (p.life <= 0) continue;
        moved = true;
        p.life -= dt;
        if (p.life <= 0) { hide(parts, i); continue; }
        p.vy -= p.grav * dt;
        p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
        if (p.y < 0.02) { p.y = 0.02; p.vy *= -0.3; p.vx *= 0.6; p.vz *= 0.6; }
        dummy.position.set(p.x, p.y, p.z);
        dummy.rotation.set(p.life * 9, p.life * 7, 0);
        dummy.scale.setScalar(p.size * (p.life / p.max)); dummy.updateMatrix();
        parts.setMatrixAt(i, dummy.matrix);
      }
      if (moved) parts.instanceMatrix.needsUpdate = true;

      moved = false;
      for (let i = 0; i < NC; i++) {
        const c = C[i];
        if (c.life <= 0) continue;
        moved = true;
        c.life -= dt;
        if (c.life <= 0) { hide(casings, i); continue; }
        if (c.y > 0.012 || c.vy > 0) {
          c.vy -= 16 * dt; c.x += c.vx * dt; c.y += c.vy * dt; c.z += c.vz * dt; c.rot += c.spin * dt;
          if (c.y <= 0.012) { c.y = 0.012; c.vy = Math.abs(c.vy) > 1 ? -c.vy * 0.35 : 0; c.vx *= 0.5; c.vz *= 0.5; c.spin *= 0.4; }
        }
        dummy.position.set(c.x, c.y, c.z); dummy.rotation.set(c.rot, c.rot * 0.7, 0); dummy.scale.setScalar(c.size); dummy.updateMatrix();
        casings.setMatrixAt(i, dummy.matrix);
      }
      if (moved) casings.instanceMatrix.needsUpdate = true;

      for (const t of T) {
        if (t.life <= 0) continue;
        t.life -= dt;
        t.mesh.material.opacity = Math.max(0, t.life / 0.08) * 0.9;
        if (t.life <= 0) t.mesh.visible = false;
      }
      for (const k in lights) {
        const l = lights[k];
        l.life = Math.max(0, l.life - dt);
        l.light.intensity = l.peak * (l.life / l.max);
      }
      rain.visible = G.wx.rain > 0 && level.open;
      if (rain.visible) {
        const r = rain.geometry.attributes.position, rx = player.pos.x, rz = player.pos.z, fall = 20 + G.wx.rain * 6, wind = G.wx.rain > 1 ? 7 : 1.5;
        for (let i = 0; i < NR; i++) {
          let x = r.getX(i) + wind * dt, y = r.getY(i) - fall * dt, z = r.getZ(i);
          if (y < 0) y += 16;
          if (x - rx > 18) x -= 36; else if (x - rx < -18) x += 36;
          if (z - rz > 18) z -= 36; else if (z - rz < -18) z += 36;
          r.setXYZ(i, x, y, z);
        }
        r.needsUpdate = true;
      }
      // Dust drifts slowly and wraps around the player so it never runs out.
      const a = motes.geometry.attributes.position, px = player.pos.x, py = player.pos.y + 1.5, pz = player.pos.z;
      for (let i = 0; i < NM; i++) {
        let x = a.getX(i) + dt * 0.08, y = a.getY(i) - dt * 0.03, z = a.getZ(i) + dt * 0.05;
        if (x - px > 7) x -= 14; else if (x - px < -7) x += 14;
        if (y - py > 3) y -= 6; else if (y - py < -3) y += 6;
        if (z - pz > 7) z -= 14; else if (z - pz < -7) z += 14;
        a.setXYZ(i, x, y, z);
      }
      a.needsUpdate = true;
    },
  };
  return F;
})();

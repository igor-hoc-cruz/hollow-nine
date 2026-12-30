'use strict';
// Models, effect sprites and sounds by Quaternius and Kenney (assets/, CC0: see assets/CREDITS.txt).
// Everything here is optional. Whatever fails to load, or all of it when the page is opened as a plain file,
// leaves the game on its built-in shapes and synthesised sounds: callers ask, get null, and fall back.

const assets = (() => {
  const MODELS = {
    zBasic: 'quaternius/Zombie_Basic', zChubby: 'quaternius/Zombie_Chubby', zArm: 'quaternius/Zombie_Arm',
    hound: 'quaternius/Hound',
    pine: 'graveyard/pine', rocks: 'graveyard/rocks',
    pistol: 'quaternius/Pistol', smg: 'quaternius/SMG', shotgun: 'quaternius/Shotgun', rifle: 'quaternius/Rifle',
    arc: 'blaster/blaster-o', flamer: 'blaster/blaster-b', minigun: 'blaster/blaster-p', launcher: 'blaster/blaster-r',
    truck: 'quaternius/Vehicle_Pickup', apc: 'quaternius/Vehicle_Truck_Armored', sports: 'quaternius/Vehicle_Sports', lorry: 'quaternius/Vehicle_Truck',
    cone: 'quaternius/TrafficCone_1', barrier: 'quaternius/TrafficBarrier_1', tyres: 'quaternius/Wheels_Stack',
    plastic: 'quaternius/PlasticBarrier', trash: 'quaternius/TrashBag_1', hydrant: 'quaternius/FireHydrant', couch: 'quaternius/Couch',
    pallet: 'quaternius/Pallet', cinder: 'quaternius/CinderBlock', crateRed: 'quaternius/Container_Red', crateGreen: 'quaternius/Container_Green',
    tower: 'quaternius/WaterTower', zRib: 'quaternius/Zombie_Ribcage',
    // Second and third tier of each weapon line (first tier too for the blades and the launcher).
    knife1: 'guns/knife1', knife2: 'guns/knife2', knife3: 'guns/knife3', axe1: 'guns/axe1', axe2: 'guns/axe2', axe3: 'guns/axe3',
    pistol2: 'guns/pistol2', pistol3: 'guns/pistol3', smg2: 'guns/smg2', smg3: 'guns/smg3', shotgun2: 'guns/shotgun2', shotgun3: 'guns/shotgun3',
    rifle2: 'guns/rifle2', rifle3: 'guns/rifle3', launcher1: 'guns/launcher1', launcher2: 'guns/launcher2',
    // Bigger bodies for the special dead and the bosses, the android, and the three operator bodies of the title screen.
    mOrc: 'monsters/Orc_Skull', mDemon: 'monsters/Demon', mYeti: 'monsters/Yeti', mAlien: 'monsters/Alien', mTribal: 'monsters/Tribal', mBlue: 'monsters/BlueDemon',
    mDino: 'monsters/Dino', mKing: 'monsters/MushroomKing',
  };
  // Big files a run can start without (6 MB of the pack): fetched after the rest, or when first asked for (A.late).
  // Their users already fall back to built shapes while one is missing.
  const LATE = { surv0: 'quaternius/Survivor_Matt', surv1: 'quaternius/Survivor_Lis', surv2: 'quaternius/Survivor_Sam', mech: 'mech/Leela', op0: 'toon/Soldier', op1: 'toon/Hazmat', op2: 'toon/Enemy' };
  const late = {};
  const SPRITES = ['fire_01', 'flame_03', 'spark_04', 'magic_03', 'muzzle_02', 'star_06', 'light_02', 'explosion00', 'blackSmoke12', 'smoke_05', 'twirl_02', 'flare_01', 'slash_02', 'trace_05'];
  const SOUNDS = ['explosionCrunch_000', 'explosionCrunch_002', 'lowFrequency_explosion_000', 'forceField_001', 'laserSmall_002', 'impactMetal_002',
    'impactSoft_medium_000', 'impactSoft_medium_001', 'impactPunch_heavy_000', 'impactWood_medium_000', 'footstep_concrete_000', 'footstep_concrete_001', 'footstep_grass_000', 'footstep_grass_001'];

  const A = { models: {}, tex: {}, total: 0, done: 0 };
  const mats = new Map(), stood = new Map(), v = new THREE.Vector3(), n = new THREE.Vector3();

  // Loads everything and resolves when the last file has loaded or failed. onStep(done, total) reports progress.
  A.load = onStep => new Promise(resolve => {
    if (location.protocol === 'file:' || !THREE.GLTFLoader) return resolve();
    A.total = Object.keys(MODELS).length + SPRITES.length + SOUNDS.length;
    const step = () => { A.done++; if (onStep) onStep(A.done, A.total); if (A.done === A.total) resolve(); };
    const gl = new THREE.GLTFLoader(), tl = new THREE.TextureLoader();
    // A file that fails (a busy local server refuses connections now and then) is tried again twice before it is given up.
    const fetched = (start, tries = 3) => new Promise(done => { const go = n => start(done, () => n > 1 ? setTimeout(go, 500, n - 1) : done(null)); go(tries); });
    for (const k in MODELS) fetched((ok, fail) => gl.load(`assets/${MODELS[k]}.glb`, ok, undefined, fail)).then(g => { if (g) { g.scene.updateMatrixWorld(true); A.models[k] = g; } step(); });
    for (const k of SPRITES) fetched((ok, fail) => tl.load(`assets/fx/${k}.png`, ok, undefined, fail)).then(t => { if (t) { t.colorSpace = THREE.SRGBColorSpace; A.tex[k] = t; } step(); });
    for (const k of SOUNDS) fetched((ok, fail) => fetch(`assets/sfx/${k}.ogg`).then(r => r.ok ? r.arrayBuffer() : Promise.reject()).then(ok, fail)).then(d => { if (d) audio.addSample(k, d); step(); });
  });

  // One of the late files: resolves with the model (also kept in A.models), or with null when it cannot load.
  A.late = k => late[k] || (late[k] = new Promise(done => {
    if (!LATE[k] || location.protocol === 'file:' || !THREE.GLTFLoader) return done(null);
    const go = n => new THREE.GLTFLoader().load(`assets/${LATE[k]}.glb`, g => { g.scene.updateMatrixWorld(true); A.models[k] = g; done(g); }, undefined,
      () => { if (n > 1) setTimeout(go, 700, n - 1); else { late[k] = null; done(null); } });   // a failure is not remembered: the next asker tries again
    go(3);
  }));

  // A model's meshes as one plain triangle list in the model's own space. part: only the mesh of that name,
  // without the parts that hang from it (a character's torso carries its arms and head).
  // The files store positions as scaled integers, so every vertex is read out and transformed by hand.
  A.geo = (name, part) => {
    const g = A.models[name];
    if (!g) return null;
    const pos = [], nor = [], uv = [];
    const each = m => {
      if (!m.isMesh) return;
      const a = m.geometry.attributes, ix = m.geometry.index, count = ix ? ix.count : a.position.count;
      for (let i = 0; i < count; i++) {
        const j = ix ? ix.getX(i) : i;
        v.fromBufferAttribute(a.position, j).applyMatrix4(m.matrixWorld); pos.push(v.x, v.y, v.z);
        n.fromBufferAttribute(a.normal, j).transformDirection(m.matrixWorld); nor.push(n.x, n.y, n.z);
        uv.push(a.uv.getX(j), a.uv.getY(j));
      }
    };
    if (part) each(g.scene.getObjectByName(part)); else g.scene.traverse(each);
    if (!pos.length) return null;
    const out = new THREE.BufferGeometry();
    out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    out.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    return out;
  };

  // Squeezes a geometry into the unit cube round the origin, so code that places and sizes a box places it the same way.
  A.unit = geo => {
    geo.computeBoundingBox();
    const b = geo.boundingBox, s = b.getSize(new THREE.Vector3()), c = b.getCenter(new THREE.Vector3());
    return geo.translate(-c.x, -c.y, -c.z).scale(1 / (s.x || 1), 1 / (s.y || 1), 1 / (s.z || 1));
  };

  // Stands a geometry on the ground at the origin, one unit tall, keeping its proportions.
  A.stand = name => {
    if (stood.has(name)) return stood.get(name);
    const geo = A.geo(name);
    if (!geo) return null;
    stood.set(name, geo);
    geo.computeBoundingBox();
    const b = geo.boundingBox, c = b.getCenter(new THREE.Vector3()), k = 1 / (b.max.y - b.min.y || 1);
    return geo.translate(-c.x, -b.min.y, -c.z).scale(k, k, k);
  };

  // One cheap shared material per texture sheet, for the instanced crowds and forests.
  A.mat = name => {
    let map = null;
    A.models[name].scene.traverse(m => { if (m.isMesh && m.material.map) map = m.material.map; });
    if (!mats.has(map)) mats.set(map, new THREE.MeshLambertMaterial({ map }));
    return mats.get(map);
  };

  // Scale a skinned model to `tall` metres. Its raw mesh is in other units, so the posed skin is what gets measured.
  A.fit = (root, tall) => {
    const v = new THREE.Vector3();
    let lo = Infinity, hi = -Infinity;
    root.updateMatrixWorld(true);
    root.traverse(o => {
      if (!o.isSkinnedMesh) return;
      o.frustumCulled = false;
      for (let i = 0; i < o.geometry.attributes.position.count; i += 5) { o.getVertexPosition(i, v).applyMatrix4(o.matrixWorld); lo = Math.min(lo, v.y); hi = Math.max(hi, v.y); }
    });
    if (hi > lo) root.scale.multiplyScalar(tall / (hi - lo));
  };

  // A copy of a whole model for one-off objects, sized so its longest side is `size` metres, standing on the ground.
  A.clone = (name, size) => {
    const g = A.models[name];
    if (!g) return null;
    const inner = g.scene.clone(true), box = new THREE.Box3().setFromObject(inner), s = box.getSize(new THREE.Vector3()), c = box.getCenter(new THREE.Vector3());
    const k = size / Math.max(s.x, s.y, s.z), out = new THREE.Group();
    inner.position.set(-c.x * k, -box.min.y * k, -c.z * k); inner.scale.multiplyScalar(k);
    inner.traverse(m => { if (m.isMesh) m.castShadow = true; });
    out.add(inner);
    out.userData.clips = g.animations;
    return out;
  };

  return A;
})();

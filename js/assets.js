'use strict';
// Models, effect sprites and sounds by Quaternius and Kenney (assets/, CC0: see assets/CREDITS.txt).
// Everything here is optional. Whatever fails to load, or all of it when the page is opened as a plain file,
// leaves the game on its built-in shapes and synthesised sounds: callers ask, get null, and fall back.

const assets = (() => {
  const MODELS = {
    zBasic: 'quaternius/Zombie_Basic', zChubby: 'quaternius/Zombie_Chubby', zArm: 'quaternius/Zombie_Arm',
    hound: 'quaternius/Hound', surv0: 'quaternius/Survivor_Matt', surv1: 'quaternius/Survivor_Lis', surv2: 'quaternius/Survivor_Sam',
    pine: 'graveyard/pine', rocks: 'graveyard/rocks',
    pistol: 'quaternius/Pistol', smg: 'quaternius/SMG', shotgun: 'quaternius/Shotgun', rifle: 'quaternius/Rifle',
    arc: 'blaster/blaster-o', flamer: 'blaster/blaster-b', minigun: 'blaster/blaster-p', launcher: 'blaster/blaster-r',
    truck: 'quaternius/Vehicle_Pickup', apc: 'quaternius/Vehicle_Truck_Armored', sports: 'quaternius/Vehicle_Sports', lorry: 'quaternius/Vehicle_Truck',
    cone: 'quaternius/TrafficCone_1', barrier: 'quaternius/TrafficBarrier_1', tyres: 'quaternius/Wheels_Stack',
    plastic: 'quaternius/PlasticBarrier', trash: 'quaternius/TrashBag_1', hydrant: 'quaternius/FireHydrant', couch: 'quaternius/Couch',
    pallet: 'quaternius/Pallet', cinder: 'quaternius/CinderBlock', crateRed: 'quaternius/Container_Red', crateGreen: 'quaternius/Container_Green',
    tower: 'quaternius/WaterTower', zRib: 'quaternius/Zombie_Ribcage',
  };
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

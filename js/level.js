'use strict';
// Level: the two tile maps, world geometry, colliders, navigation grid, ray casts,
// plus doors, power switches, blackouts and vent scares.

const CELL = 2, WALL_H = 5;

const level = (() => {
  // Tile legend:
  // # wall  . floor  c crate  C crate stack  b explosive barrel  p pillar  t specimen tank  d desk  k corpse
  // S enemy vent  P player start  L lamp  l flickering emergency lamp
  // h health  a ammo  r armour  g grenade  G shotgun  N rifle  A arc thrower
  // 1 2 3 sealed doors  x y z power switches (which door each opens is in the map's objectives)
  // w water  X part of something drawn from the map's own lists (the harbour's containers, crane legs, water tower)
  const SOLID = '#cCbptd123ToWwX';

  // Map 1 is typed row by row: west room (6 tiles) | divider | centre (17 tiles) | divider | east room (6 tiles).
  const ROWS = [
    ['S.....', '#', '.......l.........', '#', '.....S'],
    ['..k...', '#', '..c...........c..', '#', '......'],
    ['..tt..', '.', '.................', '.', '..CC..'],
    ['......', '.', '.....b.....d.....', '.', '......'],
    ['.l..G.', '#', '........a........', '#', '.a..l.'],
    ['......', '#', '####..#####..####', '#', '......'],
    ['..d...', '#', '.................', '#', '...b..'],
    ['......', '#', '...p....L....p...', '#', '......'],
    ['##..##', '#', '.................', '#', '##..##'],
    ['......', '.', '.....cc...cc.....', '.', '......'],
    ['.C..h.', '.', '..k..............', '.', '.g..C.'],
    ['......', '#', '...p....P....p...', '#', '......'],
    ['S..l..', '#', '.................', '#', '..l..S'],
    ['......', '#', '...p.........p...', '#', '......'],
    ['.c....', '.', '..............k..', '.', '....c.'],
    ['......', '.', '.....cc...cc.....', '.', '......'],
    ['##..##', '#', '.................', '#', '##..##'],
    ['......', '#', '...p....L....p...', '#', '......'],
    ['..b...', '#', '.................', '#', '...d..'],
    ['......', '#', '####..#####..####', '#', '......'],
    ['.l..r.', '#', '........h........', '#', '.N..l.'],
    ['......', '.', '.....d.....b.....', '.', '......'],
    ['..CC..', '.', '.................', '.', '..tt..'],
    ['......', '#', '..c...........c..', '#', '...k..'],
    ['S.....', '#', '.......l.........', '#', '.....S'],
  ];
  ROWS.forEach((r, i) => console.assert(r[0].length === 6 && r[2].length === 17 && r[4].length === 6, 'map row ' + i + ' has a wrong width'));

  // Map 2 is drawn with lines and placements, so nothing has to be counted by hand.
  function grid(w, h, draw) {
    const g = Array.from({ length: h }, (_, z) => Array.from({ length: w }, (_, x) => (x === 0 || z === 0 || x === w - 1 || z === h - 1 ? '#' : '.')));
    draw({
      h(z, x0, x1, ch = '#') { for (let x = x0; x <= x1; x++) g[z][x] = ch; },
      v(x, z0, z1, ch = '#') { for (let z = z0; z <= z1; z++) g[z][x] = ch; },
      put(x, z, s) { for (let i = 0; i < s.length; i++) g[z][x + i] = s[i]; },
      // Like put, but only onto free floor: lets props be scattered without checking each spot by hand.
      on(x, z, s) { for (let i = 0; i < s.length; i++) if (g[z][x + i] === '.') g[z][x + i] = s[i]; },
    });
    return g.map(r => r.join(''));
  }

  // Small seeded random generator, so every generated map is the same each time it loads.
  function rng(seed) {
    return () => {
      seed = seed + 0x6D2B79F5 | 0;
      let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }

  // Supplies and props thrown over the free floor of a generated map; guns wait beside the start.
  function furnish(m, n, R, props) {
    const mid = n >> 1, at = () => 2 + Math.floor(R() * (n - 4));
    m.put(mid, mid, 'P');
    for (const [dx, dz, ch] of [[-2, 1, 'G'], [2, 1, 'N'], [0, -3, 'A'], [0, 2, 'a'], [-4, 0, 'h'], [4, 0, 'r'], [0, -1, 'g']]) m.put(mid + dx, mid + dz, ch);
    for (const ch in props) for (let i = 0; i < props[ch]; i++) m.on(at(), at(), ch);
  }

  // City blocks on an irregular street grid. indoor = the depot (roofed, every block a building);
  // otherwise an open city with parks, empty lots and wrecked cars in the streets.
  function cityRows(n, seed, indoor) {
    return grid(n, n, m => {
      const R = rng(seed), ri = (a, b) => a + Math.floor(R() * (b - a + 1)), mid = n >> 1;
      for (let z = 6; z < n - 16;) {
        const bh = ri(8, 14);
        for (let x = 6; x < n - 18;) {
          const bw = ri(8, 16), centre = Math.abs(x + bw / 2 - mid) < 15 && Math.abs(z + bh / 2 - mid) < 15, roll = R();
          if (!centre) {
            if (!indoor && roll < 0.14) { for (let k = 0; k < bw * bh * 0.14; k++) m.on(x + ri(0, bw - 1), z + ri(0, bh - 1), 'T'); }   // park
            else if (indoor || roll < 0.88) for (let i = 0; i < bh; i++) m.h(z + i, x, x + bw - 1);                                    // building
          }
          x += bw + ri(4, 6);
        }
        z += bh + ri(4, 6);
      }
      const k = n * n;
      furnish(m, n, R, { c: k / 260 | 0, C: k / 900 | 0, b: k / 500 | 0, k: 40, a: k / 700 | 0, h: k / 1400 | 0, r: k / 2800 | 0, g: k / 1700 | 0 });
      if (indoor) for (const [dx, dz] of [[0, -8], [0, 8], [-8, 0], [8, 0], [-10, -10], [10, 10], [-10, 10], [10, -10]]) m.on(mid + dx, mid + dz, 'L');
    });
  }

  // Forest: trees in clumps (thick in some places, thin in others), clearings, boulders, fallen logs and a cabin.
  function forestRows(n, seed) {
    return grid(n, n, m => {
      const R = rng(seed), mid = n >> 1, N = 14, noise = [];
      for (let i = 0; i <= (N + 1) * (N + 1); i++) noise.push(R());
      const dens = (x, z) => {   // smooth value noise, 0 to 1
        const fx = x / n * N, fz = z / n * N, ix = fx | 0, iz = fz | 0, tx = fx - ix, tz = fz - iz, at = (a, b) => noise[b * (N + 1) + a];
        return (at(ix, iz) * (1 - tx) + at(ix + 1, iz) * tx) * (1 - tz) + (at(ix, iz + 1) * (1 - tx) + at(ix + 1, iz + 1) * tx) * tz;
      };
      const glades = [[mid, mid, 10]];
      for (let i = 0; i < 16; i++) glades.push([8 + R() * (n - 16), 8 + R() * (n - 16), 5 + R() * 6]);
      for (let z = 1; z < n - 1; z++) for (let x = 1; x < n - 1; x++) {
        if (glades.some(g => Math.hypot(x - g[0], z - g[1]) < g[2])) continue;
        const d = dens(x, z), roll = R();
        if (roll < 0.025 + 0.2 * d * d) m.put(x, z, 'T');
        else if (roll > 0.994) m.put(x, z, 'o');
        else if (roll > 0.991) m.put(x, z, 'c');
      }
      for (let i = 0; i < 6; i++) { m.h(mid - 7, mid - 9 + i, mid - 9 + i); m.h(mid - 11, mid - 9 + i, mid - 9 + i); }   // the cabin: two walls
      m.v(mid - 9, mid - 11, mid - 7); m.v(mid - 4, mid - 11, mid - 9);                                                    // and its ends, with a doorway
      const k = n * n;
      furnish(m, n, R, { b: k / 900 | 0, k: 30, a: k / 700 | 0, h: k / 1400 | 0, r: k / 2800 | 0, g: k / 1700 | 0 });
    });
  }

  // Which tiles of a row map can be walked to from its P tile. The border is solid, so no step leaves the map.
  function reach(rows) {
    const W = rows[0].length, pz = rows.findIndex(r => r.includes('P')), seen = new Uint8Array(W * rows.length), q = [pz * W + rows[pz].indexOf('P')];
    seen[q[0]] = 1;
    for (let k = 0; k < q.length; k++) for (const d of [-1, 1, -W, W]) {
      const j = q[k] + d;
      if (!seen[j] && !SOLID.includes(rows[j / W | 0][j % W])) { seen[j] = 1; q.push(j); }
    }
    return seen;
  }

  // Harbour: water down the whole east side behind a wide bare quay with gantry cranes, a container yard of long
  // lanes in the middle, warehouses and lorry parks inland. The rows carry what blocks the way; the lists returned
  // with them say what the builder draws on the X tiles (all in tiles).
  function harbourPlan(n, seed) {
    const R = rng(seed), ri = (a, b) => a + Math.floor(R() * (b - a + 1)), mid = n >> 1, area = n * n;
    const sea = n - 18, quay = sea - 16, yard = 78;   // first column of the water, of the open quay, of the container yard
    const stacks = [], sheds = [], cranes = [], lots = [], exit = [sea + 4, mid], tower = [yard - 4, mid];   // the tower: on the road between yard and warehouses
    const rows = grid(n, n, m => {
      for (let z = 0; z < n; z++) m.h(z, sea, n - 1, 'w');
      for (const z of [52, mid, n - 53]) for (let i = -2; i <= 2; i++) m.h(z + i, sea, sea + 5, '.');   // three short piers; the way out is on the middle one
      for (const z of [28, 80, n - 81, n - 29]) {                                                        // gantry cranes astride the quay
        cranes.push([quay + 5, sea - 3, z - 3, z + 3]);
        for (const x of [quay + 5, sea - 3]) { m.put(x, z - 3, 'X'); m.put(x, z + 3, 'X'); }
      }
      for (let i = -1; i <= 1; i++) m.put(tower[0] - 1, tower[1] + i, 'XXX');

      // Container yard: blocks with avenues between them. A block's rows all lie the same way, one or two containers
      // thick and a lane apart, broken now and then by a gap two tiles wide to cut through. Nothing stands near the start.
      const plaza = (x, z) => Math.abs(x - mid) < 17 && Math.abs(z - mid) < 17;
      for (let z = 7; z < n - 7;) {
        let bh = ri(26, 40);
        if (n - 7 - z - bh < 20) bh = n - 7 - z;
        for (let x = yard; x < quay - 4;) {
          let bw = ri(20, 32);
          if (quay - 4 - x - bw < 16) bw = quay - 4 - x;
          const vert = R() < 0.5, t = ri(1, 2), lane = ri(3, 4);   // vert: the rows run north-south
          for (let a = 0; a + t <= (vert ? bw : bh); a += t + lane) {
            const tall = R() < 0.35;
            for (let b = 0; b + 3 <= (vert ? bh : bw);) {
              if (R() < 0.16) { b += 2; continue; }
              for (let i = 0; i < t; i++) {
                const cx = vert ? x + a + i : x + b, cz = vert ? z + b : z + a + i;
                if (plaza(cx, cz) || plaza(vert ? cx : cx + 2, vert ? cz + 2 : cz)) continue;
                for (let j = 0; j < 3; j++) m.put(vert ? cx : cx + j, vert ? cz + j : cz, 'X');
                stacks.push([cx, cz, vert, R() < (tall ? 0.7 : 0.12) ? 3 : 2]);   // never one high: nobody climbs out of reach of the dead
              }
              b += 3;
            }
          }
          x += bw + ri(5, 7);
        }
        z += bh + ri(5, 7);
      }

      // Inland: lots on a street grid. Half are warehouses, the rest lorry parks and junk lots.
      for (let z = 7; z < n - 7;) {
        let bh = ri(18, 26);
        if (n - 7 - z - bh < 14) bh = n - 7 - z;
        for (let x = 6; x < yard - 7;) {
          let bw = ri(24, 34);
          if (yard - 7 - x - bw < 16) bw = yard - 7 - x;
          lots.push([x, z, bw, bh]);
          x += bw + ri(5, 7);
        }
        z += bh + ri(5, 7);
      }
      for (const l of lots) {
        const [x, z, w, h] = l, roll = R();
        if (roll < 0.5) {
          for (let i = 0; i < h; i++) m.h(z + i, x, x + w - 1);
          sheds.push(l);
        } else if (roll < 0.8) {
          for (let pz = z + 2; pz < z + h - 1; pz += 5) for (let px = x + 2; px < x + w - 2; px += 3) if (R() < 0.3) m.put(px, pz, 'C');   // lorries left in rows
        } else for (let i = 0; i < w * h * 0.04; i++) m.on(x + ri(0, w - 1), z + ri(0, h - 1), R() < 0.8 ? 'c' : 'b');
      }

      furnish(m, n, R, { k: 40, a: area / 700 | 0, h: area / 1400 | 0, r: area / 2800 | 0, g: area / 1700 | 0 });
      // Junk, wrecks and barrels: thick inland, thinner among the containers, none on the quay or round the base and its gates.
      const strew = (x0, x1, count, ch) => {
        for (let i = 0; i < count; i++) { const x = ri(x0, x1), z = ri(2, n - 3); if (Math.abs(x - mid) > 9 || Math.abs(z - mid) > 9) m.on(x, z, ch); }
      };
      strew(1, yard - 1, 110, 'c'); strew(1, yard - 1, 22, 'C'); strew(1, yard - 1, 30, 'b');
      strew(yard, quay - 1, 50, 'c'); strew(yard, quay - 1, 8, 'C'); strew(yard, quay - 1, 30, 'b');
    }).map(r => [...r]);

    // Every open tile must be walkable from the start. A pocket shut in by scattered junk is filled with junk;
    // anything bigger, or no way to the exit or to the ring where the trader sets up (28 to 46 m out), is a broken layout.
    const seen = reach(rows), lost = [];
    let stall = 0;
    for (let i = 0; i < area; i++) {
      const d = Math.hypot(i % n - mid, (i / n | 0) - mid);
      if (seen[i]) stall += d > 14 && d < 23;
      else if (!SOLID.includes(rows[i / n | 0][i % n])) lost.push(i);
    }
    if (lost.length > 40 || stall < 100 || !seen[exit[1] * n + exit[0]]) throw new Error(`harbour map: ${lost.length} tiles sealed off, ${stall} tiles for the trader, exit ${seen[exit[1] * n + exit[0]] ? 'open' : 'cut off'}`);
    for (const i of lost) rows[i / n | 0][i % n] = 'c';
    return { rows: rows.map(r => r.join('')), sea, exit, stacks, sheds, cranes, tower };
  }

  const BIG = 219;   // tiles per side of a huge map: about ten times the floor of the first horde map

  const MAPS = {
    containment: {
      name: 'Containment',
      rows: ['#'.repeat(33), ...ROWS.map(r => '#' + r.join('') + '#'), '#'.repeat(33)],
      objectives: [],
    },
    // Horde map: about five times the floor of Containment. Sixteen solid blocks around a central plaza, wide
    // streets between them, breaches all along the outer wall, and floodlights everywhere.
    // The three huge horde maps. Zombies do not come from fixed vents here: they rise all around the player.
    depot: { name: 'The Depot', horde: true, big: true, theme: 'indoor', exit: [BIG >> 1, 3], rows: cityRows(BIG, 91, true), objectives: [] },
    city: { name: 'The Open City', horde: true, big: true, open: true, theme: 'city', exit: [BIG - 2, BIG >> 1], rows: cityRows(BIG, 407, false), objectives: [] },
    forest: { name: 'The Forest', horde: true, big: true, open: true, theme: 'forest', exit: [BIG >> 1, BIG - 2], rows: forestRows(BIG, 77), objectives: [] },
    harbour: { name: 'The Harbour', horde: true, big: true, open: true, theme: 'harbour', ...harbourPlan(BIG, 613), objectives: [] },
    // Defend the wall: a long open field. The dead start far to the north and walk straight at a low wall;
    // shoot them down before they tear it apart (W tiles are wall segments with their own health).
    wall: {
      name: 'The Last Wall', horde: true, open: true, theme: 'field', wallZ: 76,
      rows: grid(41, 90, m => {
        const R = rng(5);
        m.h(76, 1, 39, 'W');
        m.put(20, 81, 'P'); m.put(18, 82, 'N'); m.put(22, 82, 'G'); m.put(20, 84, 'A');
        for (const [x, z, ch] of [[10, 84, 'a'], [30, 84, 'a'], [20, 86, 'a'], [5, 83, 'h'], [35, 83, 'h'], [15, 86, 'g'], [25, 86, 'g'], [20, 88, 'r'], [3, 87, 'a'], [37, 87, 'a']]) m.put(x, z, ch);
        for (let i = 0; i < 30; i++) m.on(2 + Math.floor(R() * 37), 12 + Math.floor(R() * 56), R() < 0.5 ? 'o' : 'T');   // sparse cover out in the field
        for (let i = 0; i < 10; i++) m.on(2 + Math.floor(R() * 37), 14 + Math.floor(R() * 50), 'b');
      }),
      objectives: [],
    },
    // The first horde map, kept as a small option.
    depotOld: {
      name: 'The Old Depot', horde: true, exit: [34, 3],
      rows: grid(69, 69, m => {
        const blocks = [
          [6, 6, 12, 8], [24, 6, 9, 8], [39, 6, 9, 8], [54, 6, 10, 8],
          [6, 20, 8, 10], [20, 22, 6, 6], [44, 22, 6, 6], [56, 20, 8, 10],
          [6, 39, 8, 10], [20, 42, 6, 6], [44, 42, 6, 6], [56, 39, 8, 10],
          [6, 55, 12, 8], [24, 55, 9, 8], [39, 55, 9, 8], [54, 55, 10, 8],
        ];
        for (const [x, z, w, h] of blocks) for (let i = 0; i < h; i++) m.h(z + i, x, x + w - 1);
        m.put(34, 34, 'P');
        for (let i = 4; i < 68; i += 10) { m.on(1, i, 'S'); m.on(67, i, 'S'); m.on(i, 1, 'S'); m.on(i, 67, 'S'); }   // breaches in the outer wall
        // sewer grates in the streets, so the dead also come up close to wherever the player is
        for (const [x, z] of [[22, 34], [46, 34], [34, 22], [34, 46], [17, 26], [51, 26], [17, 42], [51, 42], [28, 17], [40, 17], [28, 51], [40, 51], [4, 16], [64, 16], [4, 52], [64, 52]]) m.on(x, z, 'S');
        for (const [x, z] of [[29, 30], [39, 30], [29, 38], [39, 38]]) m.on(x, z, 'p');                              // plaza pillars
        for (const [x, z] of [[34, 17], [34, 51], [17, 34], [51, 34], [17, 17], [51, 17], [17, 51], [51, 51], [34, 28], [34, 40]]) m.on(x, z, 'L');
        // cover and explosive barrels at the street crossings
        for (const [x, z] of [[31, 32], [36, 36], [22, 17], [45, 17], [22, 51], [45, 51], [16, 30], [52, 30], [16, 38], [52, 38], [33, 12], [33, 58], [10, 34], [58, 34]]) m.on(x, z, 'cc');
        for (const [x, z] of [[27, 34], [41, 34], [34, 24], [34, 44], [3, 3], [65, 3], [3, 65], [65, 65]]) m.on(x, z, 'C');
        for (const [x, z] of [[20, 16], [48, 16], [20, 52], [48, 52], [16, 20], [52, 20], [16, 48], [52, 48], [30, 18], [38, 50], [18, 31], [50, 37], [4, 34], [64, 34], [34, 4], [34, 64], [26, 26], [42, 42]]) m.on(x, z, 'b');
        // pickups: the guns wait in the plaza, supplies along the streets
        m.on(32, 35, 'G'); m.on(36, 35, 'N'); m.on(34, 31, 'A');
        for (const [x, z] of [[34, 36], [18, 18], [50, 18], [18, 50], [50, 50], [34, 15], [34, 53], [15, 34], [53, 34], [3, 18], [65, 50]]) m.on(x, z, 'a');
        for (const [x, z] of [[30, 34], [18, 26], [50, 42], [34, 20], [34, 48], [3, 50], [65, 18]]) m.on(x, z, 'h');
        for (const [x, z] of [[38, 34], [18, 42], [50, 26], [3, 34], [65, 34]]) m.on(x, z, 'r');
        for (const [x, z] of [[34, 33], [26, 18], [42, 50], [18, 34], [50, 34], [34, 2], [34, 66]]) m.on(x, z, 'g');
        for (const [x, z] of [[24, 34], [44, 34], [34, 46], [12, 17], [56, 51], [30, 3], [3, 40]]) m.on(x, z, 'k');
      }),
      objectives: [],
    },
    // Second horde map: long lanes between rows of freight cars, cross alleys, and a wide platform down the middle.
    // The dead come mostly from the two ends, so the fights are long corridors rather than a plaza.
    yard: {
      name: 'The Rail Yard', horde: true, exit: [82, 22],
      rows: grid(85, 45, m => {
        for (const z of [5, 13, 29, 37]) for (const x of [4, 20, 36, 52, 68]) for (let i = 0; i < 3; i++) m.h(z + i, x, x + 11);   // freight cars
        m.put(42, 22, 'P');
        for (let z = 3; z < 44; z += 6) { m.on(1, z, 'S'); m.on(83, z, 'S'); }                                                    // both ends
        for (let x = 10; x < 84; x += 16) { m.on(x, 1, 'S'); m.on(x, 43, 'S'); }
        for (const [x, z] of [[18, 22], [66, 22], [34, 10], [50, 10], [34, 34], [50, 34], [18, 3], [66, 41]]) m.on(x, z, 'S');   // grates in the alleys
        for (let x = 10; x < 80; x += 16) { m.on(x, 22, 'L'); m.on(x + 8, 10, 'L'); m.on(x + 8, 34, 'L'); }
        for (const [x, z] of [[30, 20], [30, 24], [54, 20], [54, 24], [42, 18], [42, 26]]) m.on(x, z, 'p');
        for (const [x, z] of [[38, 21], [45, 23], [24, 22], [60, 22], [17, 10], [49, 2], [33, 42], [65, 34], [8, 20], [76, 24], [17, 34], [65, 10]]) m.on(x, z, 'cc');
        for (const [x, z] of [[36, 24], [48, 20], [12, 22], [72, 22], [2, 2], [82, 42]]) m.on(x, z, 'C');
        for (const [x, z] of [[18, 19], [18, 25], [34, 19], [50, 25], [66, 19], [66, 25], [33, 3], [49, 41], [17, 3], [65, 41], [8, 10], [76, 34], [26, 22], [58, 22]]) m.on(x, z, 'b');
        m.on(40, 23, 'G'); m.on(44, 23, 'N'); m.on(42, 20, 'A');
        for (const [x, z] of [[42, 24], [18, 21], [66, 23], [34, 2], [50, 42], [3, 22], [81, 22], [34, 22], [50, 22], [18, 42], [66, 2]]) m.on(x, z, 'a');
        for (const [x, z] of [[40, 21], [20, 10], [64, 34], [34, 42], [50, 2], [6, 22], [78, 20]]) m.on(x, z, 'h');
        for (const [x, z] of [[44, 21], [18, 34], [66, 10], [2, 42], [82, 2]]) m.on(x, z, 'r');
        for (const [x, z] of [[42, 23], [33, 10], [51, 34], [17, 22], [67, 22], [3, 3], [81, 41]]) m.on(x, z, 'g');
        for (const [x, z] of [[28, 22], [56, 21], [18, 11], [66, 33], [34, 26], [50, 18], [8, 3]]) m.on(x, z, 'k');
      }),
      objectives: [],
    },
    // Central hall, then a west wing, an east wing and the reactor hall to the north, each behind a sealed door.
    deepstore: {
      name: 'Deep Storage',
      rows: grid(41, 31, m => {
        m.h(10, 1, 39); m.h(10, 19, 21, '3');                    // reactor hall wall and its door
        m.v(11, 11, 29); m.v(11, 19, 20, '1');                   // west wing
        m.v(29, 11, 29); m.v(29, 19, 20, '2');                   // east wing
        // central hall (x 12..28, z 11..29)
        m.put(20, 22, 'P'); m.put(12, 11, 'S'); m.put(28, 11, 'S'); m.put(12, 29, 'S'); m.put(28, 29, 'S');
        for (const [x, z] of [[15, 14], [25, 14], [15, 26], [25, 26]]) m.put(x, z, 'p');
        m.put(20, 14, 'L'); m.put(20, 26, 'L'); m.put(14, 22, 'l'); m.put(26, 18, 'l');
        m.put(17, 17, 'cc'); m.put(22, 17, 'cc'); m.put(17, 24, 'cc'); m.put(22, 24, 'cc'); m.put(20, 19, 'C');
        m.put(13, 16, 'b'); m.put(27, 24, 'b'); m.put(24, 12, 'd'); m.put(16, 28, 'd');
        m.put(20, 28, 'h'); m.put(20, 12, 'a'); m.put(27, 14, 'g'); m.put(18, 21, 'k'); m.put(23, 27, 'k');
        m.put(12, 17, 'x');                                      // first switch, beside the west door
        // west wing (x 1..10)
        m.h(16, 1, 7); m.h(24, 4, 10);
        m.put(1, 11, 'S'); m.put(1, 29, 'S'); m.put(5, 13, 'l'); m.put(6, 20, 'L'); m.put(5, 27, 'l');
        m.put(2, 13, 'G'); m.put(9, 27, 'r'); m.put(5, 21, 'a'); m.put(2, 18, 'CC'); m.put(8, 18, 'c'); m.put(4, 22, 'c');
        m.put(8, 12, 'tt'); m.put(2, 26, 'b'); m.put(7, 14, 'k'); m.put(3, 28, 'k');
        m.put(2, 20, 'y');                                       // second switch, at the far end of the west wing
        // east wing (x 30..39)
        m.h(16, 33, 39); m.h(24, 30, 36);
        m.put(39, 11, 'S'); m.put(39, 29, 'S'); m.put(35, 13, 'l'); m.put(34, 20, 'L'); m.put(35, 27, 'l');
        m.put(38, 13, 'N'); m.put(31, 27, 'h'); m.put(35, 21, 'g'); m.put(31, 13, 'd'); m.put(33, 18, 'd'); m.put(37, 22, 'd');
        m.put(31, 22, 'tt'); m.put(37, 26, 'b'); m.put(33, 14, 'k'); m.put(36, 28, 'k');
        m.put(38, 20, 'z');                                      // third switch, at the far end of the east wing
        // reactor hall (x 1..39, z 1..9)
        m.put(1, 1, 'S'); m.put(39, 1, 'S'); m.put(1, 9, 'S'); m.put(39, 9, 'S'); m.put(20, 1, 'S');
        for (const [x, z] of [[8, 3], [8, 7], [32, 3], [32, 7], [14, 5], [26, 5]]) m.put(x, z, 'p');
        m.put(18, 4, 't'); m.put(22, 4, 't'); m.put(10, 5, 'L'); m.put(30, 5, 'L'); m.put(20, 6, 'l');
        m.put(4, 5, 'a'); m.put(36, 5, 'h'); m.put(20, 8, 'r'); m.put(5, 2, 'cc'); m.put(34, 8, 'cc'); m.put(12, 8, 'b'); m.put(28, 2, 'b');
        m.put(16, 2, 'k'); m.put(24, 7, 'k');
      }),
      objectives: [
        { after: 2, sw: 'x', door: '1', text: 'Restore power: open the west wing' },
        { after: 4, sw: 'y', door: '2', text: 'Restore power: open the east wing' },
        { after: 6, sw: 'z', door: '3', text: 'Restore power: unseal the reactor hall' },
      ],
    },
  };

  const SPOTS = { h: 'health', a: 'ammo', r: 'armor', g: 'grenade', G: 'shotgun', N: 'rifle', A: 'arc' };

  const L = {
    MAPS, key: '', name: '', horde: false, big: false, open: false, theme: 'indoor', wallZ: 0, sea: 0, ceil: WALL_H, exit: null, W: 0, H: 0, MAP: [], objectives: [],
    barricades: new Map(),   // nav cell -> { cell, hp, max, mesh, col, wall }: player-built cover and the segments of the last wall
    wallCells: [],
    colliders: [],          // { lo: [x,y,z], hi: [x,y,z], barrel? }
    blocked: null,          // navigation grid, 1 = not walkable
    spawns: [], spots: [], lamps: [], barrels: [], bobbers: [], doors: {}, switches: {},
    start: { x: 0, z: 0 },
    blackout: 0, dim: 1,    // seconds of blackout left; current lamp brightness factor
  };

  // ---- navigation ---------------------------------------------------------

  L.cell = (x, z) => clamp(Math.floor(z / CELL), 0, L.H - 1) * L.W + clamp(Math.floor(x / CELL), 0, L.W - 1);
  L.center = i => ({ x: (i % L.W + 0.5) * CELL, z: (Math.floor(i / L.W) + 0.5) * CELL });

  // Walkable cell closest to a point (by default the centre of cell i).
  L.nearestFree = (i, c = L.center(i)) => {
    let best = i, bd = 1e9;
    for (let j = 0; j < L.W * L.H; j++) {
      if (L.blocked[j]) continue;
      const p = L.center(j), d = (p.x - c.x) ** 2 + (p.z - c.z) ** 2;
      if (d < bd) { bd = d; best = j; }
    }
    return best;
  };

  // Breadth-first distance (in cells) from every walkable cell to the goal; -1 = unreachable.
  // bl: an alternative blocked map (the horde's second route pretends some cells are closed).
  // goal may be a list of cells (co-op: one per player); the field then leads to whichever is nearest.
  L.field = (goal, bl = L.blocked) => {
    const W = L.W, n = W * L.H, f = new Int16Array(n).fill(-1), q = new Int32Array(n);   // Int32: huge maps have more than 32,767 cells
    let qh = 0, qt = 0;
    for (let g of [].concat(goal)) {
      if (L.blocked[g]) g = L.nearestFree(g);
      if (f[g] < 0) { f[g] = 0; q[qt++] = g; }
    }
    // The map border is solid, so a walkable cell always has four in-range neighbours.
    while (qh < qt) {
      const i = q[qh++], d = f[i] + 1;
      if (f[i - 1] < 0 && !bl[i - 1]) { f[i - 1] = d; q[qt++] = i - 1; }
      if (f[i + 1] < 0 && !bl[i + 1]) { f[i + 1] = d; q[qt++] = i + 1; }
      if (f[i - W] < 0 && !bl[i - W]) { f[i - W] = d; q[qt++] = i - W; }
      if (f[i + W] < 0 && !bl[i + W]) { f[i + W] = d; q[qt++] = i + W; }
    }
    return f;
  };

  // Next point to walk to when following a field from (x, z); null once the goal cell is reached.
  L.step = (f, x, z) => {
    const W = L.W, i = L.cell(x, z);
    // Standing in a solid cell (beside a barrel, say): leave by the free cell nearest to where we actually are,
    // otherwise the way out can lead straight through the obstacle.
    if (f[i] < 0) return L.center(L.nearestFree(i, { x, z }));
    if (f[i] === 0) return null;
    let best = i, bd = f[i];
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dz) continue;
      const n = i + dx + dz * W;
      if (f[n] < 0 || f[n] >= bd) continue;
      if (dx && dz && (L.blocked[i + dx] || L.blocked[i + dz * W])) continue;   // no cutting corners
      bd = f[n]; best = n;
    }
    return L.center(best);
  };

  // ---- ray casts and collision --------------------------------------------

  // True over the harbour's water: no ground there for a shot to land on (or for a scorch mark to lie on).
  L.wet = (x, z) => { const i = L.sea ? L.cell(x, z) : -1; return i >= 0 && L.MAP[i / L.W | 0][i % L.W] === 'w'; };

  // o and d are [x, y, z]; d must be normalised. Returns { t, n: [x,y,z], box } or null.
  L.raycast = (o, d, maxT = 200) => {
    let best = null, bt = maxT;
    for (const b of L.colliders) {
      if (b.water) continue;   // the quay edge stops feet and wheels, not shots
      let t0 = 0, t1 = bt, ax = -1, sg = 0, miss = false;
      for (let a = 0; a < 3; a++) {
        if (Math.abs(d[a]) < 1e-9) {
          if (o[a] < b.lo[a] || o[a] > b.hi[a]) { miss = true; break; }
          continue;
        }
        let ta = (b.lo[a] - o[a]) / d[a], tb = (b.hi[a] - o[a]) / d[a], s = -1;
        if (ta > tb) { const tmp = ta; ta = tb; tb = tmp; s = 1; }
        if (ta > t0) { t0 = ta; ax = a; sg = s; }
        if (tb < t1) t1 = tb;
        if (t0 > t1) { miss = true; break; }
      }
      if (miss || ax < 0) continue;   // ax < 0: the ray starts inside the box
      bt = t0;
      best = { t: t0, n: [0, 0, 0], box: b };
      best.n[ax] = sg;
    }
    if (d[1] < -1e-9) { const t = -o[1] / d[1]; if (t < bt && !L.wet(o[0] + d[0] * t, o[2] + d[2] * t)) { bt = t; best = { t, n: [0, 1, 0], box: null }; } }
    if (d[1] > 1e-9) { const t = (L.ceil - o[1]) / d[1]; if (t < bt) { bt = t; best = { t, n: [0, -1, 0], box: null }; } }
    return best;
  };

  // True when nothing solid lies between points a and b ([x, y, z]).
  L.los = (a, b) => {
    const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], len = Math.hypot(d[0], d[1], d[2]);
    if (len < 1e-6) return true;
    d[0] /= len; d[1] /= len; d[2] /= len;
    return !L.raycast(a, d, len - 0.05);
  };

  // Pushes an upright cylinder (feet at p, radius r, height h) out of solids. Returns the ground height under it.
  L.resolve = (p, r, h, step = 0.4) => {
    let ground = 0;
    for (const b of L.colliders) {
      const cx = clamp(p.x, b.lo[0], b.hi[0]), cz = clamp(p.z, b.lo[2], b.hi[2]);
      const dx = p.x - cx, dz = p.z - cz, d2 = dx * dx + dz * dz;
      if (d2 >= r * r) continue;
      if (b.hi[1] <= p.y + step) { ground = Math.max(ground, b.hi[1]); continue; }   // low enough to stand on
      if (b.lo[1] >= p.y + h) continue;
      if (d2 > 1e-8) {
        const d = Math.sqrt(d2), push = (r - d) / d;
        p.x += dx * push; p.z += dz * push;
      } else {
        // Centre is inside the box: leave through the nearest side.
        const l = p.x - b.lo[0], rt = b.hi[0] - p.x, n = p.z - b.lo[2], f = b.hi[2] - p.z, m = Math.min(l, rt, n, f);
        if (m === l) p.x = b.lo[0] - r; else if (m === rt) p.x = b.hi[0] + r; else if (m === n) p.z = b.lo[2] - r; else p.z = b.hi[2] + r;
      }
    }
    return ground;
  };

  // ---- generated textures --------------------------------------------------

  function tex(size, draw) {
    const c = document.createElement('canvas');
    c.width = c.height = size;
    draw(c.getContext('2d'), size);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 4;
    return t;
  }
  function speckle(g, s, n, alpha) {
    for (let i = 0; i < n; i++) {
      g.fillStyle = `rgba(${Math.random() < 0.6 ? '0,0,0' : '255,255,255'},${Math.random() * alpha})`;
      g.fillRect(Math.random() * s, Math.random() * s, 1 + Math.random() * 2, 1 + Math.random() * 2);
    }
  }
  const floorTex = () => tex(256, (g, s) => {
    g.fillStyle = '#25282a'; g.fillRect(0, 0, s, s);
    for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) {
      const v = 52 + Math.random() * 16 | 0;
      g.fillStyle = `rgb(${v},${v + 3},${v + 5})`; g.fillRect(x * 64 + 2, y * 64 + 2, 60, 60);
    }
    speckle(g, s, 1500, 0.13);
    for (let i = 0; i < 5; i++) {
      const x = Math.random() * s, y = Math.random() * s, r = 14 + Math.random() * 30, gr = g.createRadialGradient(x, y, 0, x, y, r);
      gr.addColorStop(0, 'rgba(28,8,6,0.6)'); gr.addColorStop(1, 'rgba(28,8,6,0)');
      g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2);
    }
  });
  const wallTex = () => tex(256, (g, s) => {
    g.fillStyle = '#5a6164'; g.fillRect(0, 0, s, s);
    g.fillStyle = '#434a4d'; g.fillRect(0, s * 0.62, s, s * 0.38);                       // darker lower panel
    g.fillStyle = '#1d2022'; g.fillRect(0, s * 0.6, s, 5); g.fillRect(0, 0, 3, s); g.fillRect(s - 3, 0, 3, s); g.fillRect(0, 0, s, 6);
    for (let x = 0; x < s; x += 26) { g.fillStyle = (x / 26) % 2 ? '#c9a227' : '#1a1a1a'; g.fillRect(x, s * 0.555, 26, 9); }   // hazard band
    g.fillStyle = '#23272a';
    for (const [x, y] of [[14, 16], [s - 20, 16], [14, s - 20], [s - 20, s - 20]]) g.fillRect(x, y, 6, 6);                      // rivets
    speckle(g, s, 1700, 0.14);
    for (let i = 0; i < 9; i++) {                                                         // grime running down
      const x = Math.random() * s, h = 30 + Math.random() * 60, gr = g.createLinearGradient(0, s * 0.62, 0, s * 0.62 + h);
      gr.addColorStop(0, 'rgba(18,10,8,0.55)'); gr.addColorStop(1, 'rgba(18,10,8,0)');
      g.fillStyle = gr; g.fillRect(x, s * 0.62, 3 + Math.random() * 5, h);
    }
  });
  const crateTex = () => tex(128, (g, s) => {
    g.fillStyle = '#5d5a45'; g.fillRect(0, 0, s, s);
    g.strokeStyle = '#2c2a20'; g.lineWidth = 10; g.strokeRect(5, 5, s - 10, s - 10);
    g.lineWidth = 6; g.beginPath(); g.moveTo(8, 8); g.lineTo(s - 8, s - 8); g.moveTo(s - 8, 8); g.lineTo(8, s - 8); g.stroke();
    g.fillStyle = '#b8b29a'; g.fillRect(s * 0.3, s * 0.42, s * 0.4, s * 0.16);
    g.fillStyle = '#2c2a20'; g.font = 'bold 13px monospace'; g.fillText('H-9', s * 0.38, s * 0.54);
    speckle(g, s, 500, 0.16);
  });
  const screenTex = () => tex(128, (g, s) => {
    g.fillStyle = '#031208'; g.fillRect(0, 0, s, s);
    g.fillStyle = '#48ff8a';
    for (let y = 10; y < s - 8; y += 12) g.fillRect(8, y, 20 + Math.random() * 90, 4);
    g.fillStyle = '#ff4838'; g.fillRect(8, s - 24, 70, 10);
  });
  // Outdoor ground: two tones in blotches, with speckle.
  const groundTex = (a, b) => tex(256, (g, s) => {
    g.fillStyle = a; g.fillRect(0, 0, s, s);
    for (let i = 0; i < 60; i++) { g.fillStyle = b; g.globalAlpha = 0.5; g.beginPath(); g.arc(Math.random() * s, Math.random() * s, 8 + Math.random() * 26, 0, 6.283); g.fill(); }
    g.globalAlpha = 1;
    speckle(g, s, 1800, 0.12);
  });
  // A shipping container's side, near white so each one can be tinted its own colour.
  const contTex = () => tex(256, (g, s) => {
    g.fillStyle = '#d9d8d2'; g.fillRect(0, 0, s, s);
    for (let x = 0; x < s; x += 16) { g.fillStyle = 'rgba(0,0,0,0.26)'; g.fillRect(x, 0, 5, s); g.fillStyle = 'rgba(255,255,255,0.22)'; g.fillRect(x + 8, 0, 3, s); }   // corrugation
    g.fillStyle = '#84847e'; g.fillRect(0, 0, s, 12); g.fillRect(0, s - 14, s, 14); g.fillRect(0, 0, 7, s); g.fillRect(s - 7, 0, 7, s);                                  // frame
    g.fillStyle = '#f2f1ea'; g.fillRect(s * 0.62, s * 0.2, s * 0.26, s * 0.13);
    g.fillStyle = '#3a3a36'; g.font = 'bold 15px monospace'; g.fillText('HLW 9', s * 0.64, s * 0.3);
    speckle(g, s, 1400, 0.14);
    for (let i = 0; i < 12; i++) {                                                        // rust running down from the top rail
      const x = Math.random() * s, h = 30 + Math.random() * 110, gr = g.createLinearGradient(0, 10, 0, 10 + h);
      gr.addColorStop(0, 'rgba(70,30,12,0.6)'); gr.addColorStop(1, 'rgba(70,30,12,0)');
      g.fillStyle = gr; g.fillRect(x, 10, 3 + Math.random() * 7, h);
    }
  });
  const doorTex = () => tex(128, (g, s) => {
    g.fillStyle = '#3a3f44'; g.fillRect(0, 0, s, s);
    for (let i = -s; i < s * 2; i += 28) {                                                // diagonal hazard stripes
      g.fillStyle = '#c9a227'; g.beginPath(); g.moveTo(i, s * 0.42); g.lineTo(i + 14, s * 0.42); g.lineTo(i + 28, s * 0.58); g.lineTo(i + 14, s * 0.58); g.fill();
    }
    g.fillStyle = '#15181a'; g.fillRect(s / 2 - 2, 0, 4, s); g.fillRect(0, 0, s, 5); g.fillRect(0, s - 5, s, 5);
    speckle(g, s, 500, 0.15);
  });

  // ---- world geometry ------------------------------------------------------

  let scene = null, root = null, M = null;
  const BOX = new THREE.BoxGeometry(1, 1, 1), CYL = new THREE.CylinderGeometry(1, 1, 1, 10), ICO = new THREE.IcosahedronGeometry(1, 0);
  const std = o => new THREE.MeshStandardMaterial(Object.assign({ roughness: 0.85, metalness: 0.1, flatShading: true }, o));

  function materials() {
    return {
      floor: std({ map: floorTex() }), ceil: std({ color: 0x17191b }), wall: std({ map: wallTex() }),
      crate: std({ map: crateTex() }), metal: std({ color: 0x2b2f33, metalness: 0.6, roughness: 0.5 }),
      concrete: std({ color: 0x5c5f61 }), barrel: std({ color: 0x9a2017, roughness: 0.55 }), door: std({ map: doorTex(), metalness: 0.4 }),
      hazard: new THREE.MeshBasicMaterial({ color: 0xff7a1a }), amber: new THREE.MeshBasicMaterial({ color: 0xc98a2a }),
      glass: std({ color: 0x2cff7a, emissive: 0x0b5a28, transparent: true, opacity: 0.42, roughness: 0.1, flatShading: false }),
      flesh: std({ color: 0x120c0a }), screen: new THREE.MeshBasicMaterial({ map: screenTex() }),
      vent: new THREE.MeshBasicMaterial({ color: 0x6a0d0d }), pipe: std({ color: 0x3a2f28, metalness: 0.7, roughness: 0.45, flatShading: false }),
      grass: std({ map: groundTex('#2f3d24', '#3b4a2c') }), asphalt: std({ map: groundTex('#2a2c2e', '#34373a') }),
      bark: std({ color: 0x3a2a1c }), leaf: std({ color: 0x2f5a2a }), rock: std({ color: 0x6a6c6e }),
      barricade: std({ map: crateTex(), color: 0xb0a080 }),
      coat: std({ color: 0x8a8d84 }), skin: std({ color: 0x8c7a6c }), gore: std({ color: 0x3a0806, roughness: 0.4 }),
      beacon: new THREE.MeshBasicMaterial({ color: 0xffd24d, transparent: true, opacity: 0.22, depthWrite: false }),
      cont: std({ map: contTex(), metalness: 0.3, roughness: 0.7 }), paint: std({ color: 0xffffff, metalness: 0.2 }),
      water: std({ color: 0x0a1820, metalness: 0.6, roughness: 0.25, flatShading: false }),
    };
  }

  function box(x, y, z, w, h, d, mat, solid) {
    const m = new THREE.Mesh(BOX, mat);
    m.scale.set(w, h, d); m.position.set(x, y + h / 2, z);
    m.castShadow = m.receiveShadow = true;
    root.add(m);
    let col = null;
    if (solid) { col = { lo: [x - w / 2, y, z - d / 2], hi: [x + w / 2, y + h, z + d / 2] }; L.colliders.push(col); }
    return { mesh: m, col };
  }
  function cyl(x, y, z, r, h, mat) {
    const m = new THREE.Mesh(CYL, mat);
    m.scale.set(r, h, r); m.position.set(x, y + h / 2, z); m.castShadow = true;
    root.add(m);
    return m;
  }

  // A dead researcher: a few boxes lying on the floor in a pool of old blood.
  function corpse(x, z) {
    const g = new THREE.Group(), part = (w, h, d, mat, px, py, pz, ry) => {
      const m = new THREE.Mesh(BOX, mat);
      m.scale.set(w, h, d); m.position.set(px, py, pz); m.rotation.y = ry || 0; m.castShadow = true; g.add(m);
    };
    part(0.5, 0.2, 0.75, M.coat, 0, 0.12, 0); part(0.24, 0.22, 0.26, M.skin, 0, 0.13, 0.52);
    part(0.17, 0.16, 0.8, M.metal, 0.14, 0.1, -0.75, 0.15); part(0.17, 0.16, 0.8, M.metal, -0.16, 0.1, -0.72, -0.25);
    part(0.13, 0.13, 0.6, M.coat, 0.42, 0.08, 0.2, 0.9); part(0.3, 0.06, 0.3, M.gore, 0.05, 0.22, 0.1);
    g.position.set(x + rand(-0.4, 0.4), 0, z + rand(-0.4, 0.4)); g.rotation.y = rand(6.28);
    root.add(g);
  }

  // The harbour's own scenery, from the lists made with its rows: water, quay wall and piers, container stacks, cranes,
  // warehouse roofs and doors, the water tower. Containers are one instanced mesh, every plain box another.
  function dock(def, sx, sz) {
    const lx = def.sea * CELL, R = rng(11), o = new THREE.Object3D(), col = new THREE.Color();
    const CONC = 0x6f716e, DARK = 0x1c1f22, ROOF = 0x2b2e31, DOOR = 0x3f5a70, parts = [];   // a part: [x, underside, z, width, height, depth, colour, tilt]
    // The water lies under the whole map and far beyond it, so no gap ever shows past the outer walls.
    const sea = new THREE.Mesh(new THREE.PlaneGeometry(2400, 2400), M.water);
    sea.rotation.x = -Math.PI / 2; sea.position.set(sx / 2, -1.3, sz / 2); root.add(sea);

    // One water collider per stretch of rows with the same water line. They reach far past the map, so whatever
    // ends up inside one is pushed back to the quay and never out to sea. A stretch that starts further out is a pier.
    const runs = [];
    L.MAP.forEach((row, z) => { const x = row.indexOf('w'), r = runs[runs.length - 1]; if (r && r[0] === x) r[2] = z + 1; else runs.push([x, z, z + 1]); });
    runs.forEach(([x, z0, z1], i) => {
      L.colliders.push({ lo: [x * CELL, -9, i ? z0 * CELL : -1e4], hi: [1e4, L.ceil, i < runs.length - 1 ? z1 * CELL : 1e4], water: true });
      if (x > def.sea) parts.push([(lx + 0.6 + x * CELL) / 2, -3, (z0 + z1) * CELL / 2, x * CELL - lx - 0.6, 3, (z1 - z0) * CELL, CONC]);
    });
    parts.push([lx + 0.3, -3, sz / 2, 0.6, 3, sz, CONC]);                                                                                  // quay wall
    for (let z = 3; z < sz; z += 10) if (L.wet(lx + 1, z)) parts.push([lx + 0.3, 0, z, 0.4, 0.5, 0.4, DARK]);                              // bollards
    for (const x of def.cranes[0].slice(0, 2)) parts.push([(x + 0.5) * CELL, 0, sz / 2, 0.2, 0.03, sz - 2 * CELL, DARK]);                  // crane rails

    const PAINT = [0x8a3324, 0x8a3324, 0x2c4f73, 0x2c4f73, 0x3f6b4a, 0xb5622b, 0xb89a3a, 0x8a8f92, 0xc4c6c0, 0x2f6f73];
    const cont = new THREE.InstancedMesh(BOX, M.cont, def.stacks.reduce((n, s) => n + s[3], 0));
    let ci = 0;
    for (const [cx, cz, vert, h] of def.stacks) {
      const w = (vert ? 1 : 3) * CELL, d = (vert ? 3 : 1) * CELL, x = cx * CELL + w / 2, z = cz * CELL + d / 2;
      for (let i = 0; i < h; i++) {
        o.position.set(x, i * 2.6 + 1.3, z); o.scale.set(w - 0.1, 2.56, d - 0.1); o.updateMatrix();
        cont.setMatrixAt(ci, o.matrix); cont.setColorAt(ci++, col.set(PAINT[R() * PAINT.length | 0]));
      }
      L.colliders.push({ lo: [x - w / 2, 0, z - d / 2], hi: [x + w / 2, h * 2.6, z + d / 2] });
    }
    cont.castShadow = cont.receiveShadow = true; root.add(cont);

    // Gantry cranes, each its own colour to steer by: four legs astride the quay, a boom far out over the water.
    def.cranes.forEach(([xw, xe, za, zb], i) => {
      const x0 = (xw + 0.5) * CELL, x1 = (xe + 0.5) * CELL, z0 = (za + 0.5) * CELL, z1 = (zb + 0.5) * CELL, xc = (x0 + x1) / 2, zc = (z0 + z1) / 2;
      const c = [0xa5431f, 0xb48a1e, 0x2f5d7c, 0x9a9d98][i % 4], stay = (ax, ay, bx, by) => [(ax + bx) / 2, (ay + by) / 2, zc, Math.hypot(bx - ax, by - ay), 0.35, 0.35, DARK, Math.atan2(by - ay, bx - ax)];
      for (const x of [x0, x1]) {
        for (const z of [z0, z1]) { parts.push([x, 0, z, 1.4, 26, 1.4, c]); L.colliders.push({ lo: [x - 0.7, 0, z - 0.7], hi: [x + 0.7, 26, z + 0.7] }); }
        parts.push([x, 5, zc, 1, 1.2, z1 - z0, c], [x, 24.6, zc, 1.2, 1.4, z1 - z0 + 1.4, c]);
      }
      for (const z of [z0, z1]) parts.push([xc, 13, z, x1 - x0, 1, 0.9, c], [xc, 24.6, z, x1 - x0, 1.4, 1.2, c]);
      for (const z of [zc - 2.4, zc + 2.4]) parts.push([xc + 9, 26, z, x1 - x0 + 42, 1.6, 1, c], [x1 - 1, 27.6, z, 0.9, 12, 0.9, c]);   // boom girders, mast
      parts.push([x1 - 1, 39.6, zc, 0.9, 0.8, 5.7, c], stay(x1 - 1, 39.6, x1 + 29, 27.6), stay(x0 - 11, 27.6, x1 - 1, 39.6));
      parts.push([x0 + 1, 27.6, zc, 8, 4, 6.6, 0xb9bdb8], [x1 + 12, 23.2, zc, 3, 2.6, 3.4, DARK]);                                      // machinery house, driver's cab
    });

    for (const [x, z, w, h] of def.sheds) {
      const cx = (x + w / 2) * CELL, cz = (z + h / 2) * CELL;
      parts.push([cx, 13, cz, w * CELL + 1.6, 0.5, h * CELL + 1.6, ROOF], [cx, 13.5, cz, w * CELL * 0.45, 0.9, h * CELL + 1.6, ROOF]);
      for (let i = 4; i < w - 3; i += 8) for (const side of [-1, 1]) parts.push([(x + i) * CELL, 0, cz + side * (h * CELL / 2 + 0.05), 5, 5.5, 0.12, DOOR]);   // roller doors
    }

    const tx = (def.tower[0] + 0.5) * CELL, tz = (def.tower[1] + 0.5) * CELL, tower = assets.clone('tower', 22);
    if (tower) { tower.position.set(tx, 0, tz); root.add(tower); }
    else { for (const [a, b] of [[-2.3, -2.3], [2.3, -2.3], [-2.3, 2.3], [2.3, 2.3]]) parts.push([tx + a, 0, tz + b, 0.5, 15, 0.5, DARK]); parts.push([tx, 15, tz, 5.6, 6, 5.6, 0x7a4a2c]); }
    L.colliders.push({ lo: [tx - 3, 0, tz - 3], hi: [tx + 3, 22, tz + 3] });

    const all = new THREE.InstancedMesh(BOX, M.paint, parts.length);
    parts.forEach(([x, y, z, w, h, d, c, tilt], i) => {
      o.position.set(x, y + h / 2, z); o.scale.set(w, h, d); o.rotation.z = tilt || 0; o.updateMatrix();
      all.setMatrixAt(i, o.matrix); all.setColorAt(i, col.set(c));
    });
    all.castShadow = all.receiveShadow = true; root.add(all);
  }

  // Builds (or rebuilds) a map. Also used to reset the level for a new run.
  L.load = key => {
    const def = MAPS[key] || MAPS.depot, MAP = def.rows, W = MAP[0].length, H = MAP.length;
    console.assert(MAP.every(r => r.length === W), 'map rows differ in width');
    if (root) { scene.remove(root); root.traverse(o => { if (o.isInstancedMesh) o.dispose(); }); }
    root = new THREE.Group();
    scene.add(root);
    M = M || materials();
    Object.assign(L, {
      key: MAPS[key] ? key : 'depot', name: def.name, horde: !!def.horde, W, H, MAP, objectives: def.objectives,
      big: !!def.big, open: !!def.open, theme: def.theme || 'indoor', wallZ: def.wallZ || 0, sea: def.sea || 0, ceil: def.open ? 60 : WALL_H,
      segHp: def.wallZ ? 500 : 400,   // health of one segment of the last wall, or of the base's fence
      barricades: new Map(), wallCells: [],
      exit: def.exit ? { x: (def.exit[0] + 0.5) * CELL, z: (def.exit[1] + 0.5) * CELL } : null,   // where a horde run is extracted
      colliders: [], blocked: new Uint8Array(W * H), spawns: [], spots: [], lamps: [], barrels: [], bobbers: [], doors: {}, switches: {},
      blackout: 0, dim: 1,
    });
    for (let z = 0; z < H; z++) for (let x = 0; x < W; x++) if (SOLID.includes(MAP[z][x])) L.blocked[z * W + x] = 1;

    const sx = W * CELL, sz = H * CELL;
    M.floor.map.repeat.set(sx / 4, sz / 4);
    const ground = { forest: M.grass, field: M.grass, city: M.asphalt, harbour: M.asphalt }[L.theme] || M.floor;
    const lx = L.sea ? L.sea * CELL : sx;   // the harbour's ground ends at the quay edge
    ground.map.repeat.set(lx / 4, sz / 4);
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(lx, sz), ground);
    floor.rotation.x = -Math.PI / 2; floor.position.set(lx / 2, 0, sz / 2); floor.receiveShadow = true; root.add(floor);
    if (!L.open) {   // open maps have sky instead of a roof
      const ceil = new THREE.Mesh(new THREE.PlaneGeometry(sx, sz), M.ceil);
      ceil.rotation.x = Math.PI / 2; ceil.position.set(sx / 2, WALL_H, sz / 2); root.add(ceil);
    }

    // Walls: one instanced mesh for the look, one collider per horizontal run.
    // Buildings under an open sky rise well above the player; only wall tiles with a free side are drawn.
    const wallH = L.open ? 13 : WALL_H, seen = (x, z) => x < 0 || z < 0 || x >= W || z >= H || MAP[z][x] !== '#';
    const shown = (x, z) => seen(x - 1, z) || seen(x + 1, z) || seen(x, z - 1) || seen(x, z + 1);
    let count = 0;
    for (let z = 0; z < H; z++) for (let x = 0; x < W; x++) if (MAP[z][x] === '#' && shown(x, z)) count++;
    const walls = new THREE.InstancedMesh(new THREE.BoxGeometry(CELL, wallH, CELL), M.wall, count);
    walls.castShadow = walls.receiveShadow = true;
    const dummy = new THREE.Object3D();
    let wi = 0;
    for (let z = 0; z < H; z++) {
      let run = -1;
      for (let x = 0; x <= W; x++) {
        const wall = x < W && MAP[z][x] === '#';
        if (wall) {
          if (shown(x, z)) {
            dummy.position.set((x + 0.5) * CELL, wallH / 2, (z + 0.5) * CELL); dummy.updateMatrix();
            walls.setMatrixAt(wi++, dummy.matrix);
          }
          if (run < 0) run = x;
        } else if (run >= 0) {
          L.colliders.push({ lo: [run * CELL, 0, z * CELL], hi: [x * CELL, wallH, (z + 1) * CELL] });
          run = -1;
        }
      }
    }
    root.add(walls);

    // Trees and boulders can number in the thousands, so they are instanced: one draw call per kind.
    let nT = 0, nO = 0, iT = 0, iO = 0;
    for (const row of MAP) for (const ch of row) { if (ch === 'T') nT++; else if (ch === 'o') nO++; }
    // With the model pack loaded, a tree is one pine model and a boulder one rock model; otherwise simple shapes.
    const pineG = assets.stand('pine'), rockG = assets.stand('rocks');
    const trunks = pineG ? new THREE.InstancedMesh(pineG, assets.mat('pine'), nT) : new THREE.InstancedMesh(new THREE.CylinderGeometry(0.28, 0.4, 5, 6), M.bark, nT);
    const crowns = pineG ? null : new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1.7, 0), M.leaf, nT);
    const rocks = rockG ? new THREE.InstancedMesh(rockG, assets.mat('rocks'), nO) : new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.9, 0), M.rock, nO);
    for (const m of [trunks, crowns, rocks]) if (m) { m.castShadow = true; root.add(m); }
    const street = (L.theme === 'city' || L.theme === 'harbour') && assets.models.sports;   // open city and harbour: crate stacks become wrecks, crates street junk
    const wrecks = L.sea ? ['lorry', 'lorry', 'truck', 'sports'] : ['truck', 'sports', 'lorry'];
    const junk = L.sea ? ['pallet', 'pallet', 'cinder', 'barrier', 'tyres', 'plastic', 'trash'] : ['barrier', 'tyres', 'plastic', 'trash', 'hydrant', 'couch', 'pallet', 'cinder'];
    const depot = L.big && L.theme === 'indoor' && assets.models.crateRed;   // the huge depot: crate stacks become shipping containers

    const stainAt = [];
    for (let cz = 0; cz < H; cz++) for (let cx = 0; cx < W; cx++) {
      const ch = MAP[cz][cx], x = (cx + 0.5) * CELL, z = (cz + 0.5) * CELL;
      if ('.#wX'.includes(ch)) continue;
      if (ch === 'T') {
        const ox = rand(-0.4, 0.4), oz = rand(-0.4, 0.4), k = rand(0.8, 1.35);
        dummy.rotation.set(0, rand(6.28), 0);
        if (pineG) {
          dummy.scale.setScalar(6.6 * k); dummy.position.set(x + ox, 0, z + oz); dummy.updateMatrix();
          trunks.setMatrixAt(iT++, dummy.matrix);
        } else {
          dummy.scale.set(1, k, 1); dummy.position.set(x + ox, 2.5 * k, z + oz); dummy.updateMatrix();
          trunks.setMatrixAt(iT, dummy.matrix);
          dummy.scale.set(rand(0.8, 1.3), rand(0.8, 1.2), rand(0.8, 1.3)); dummy.position.set(x + ox, 5 * k + 0.6, z + oz); dummy.updateMatrix();
          crowns.setMatrixAt(iT++, dummy.matrix);
        }
        L.colliders.push({ lo: [x + ox - 0.4, 0, z + oz - 0.4], hi: [x + ox + 0.4, 5 * k, z + oz + 0.4] });
      } else if (ch === 'o') {
        if (rockG) { dummy.rotation.set(0, rand(6.28), 0); dummy.scale.setScalar(rand(1.1, 1.5)); dummy.position.set(x, 0, z); }
        else { dummy.rotation.set(rand(3), rand(3), 0); dummy.scale.set(rand(0.8, 1.2), rand(0.6, 1), rand(0.8, 1.2)); dummy.position.set(x, 0.45, z); }
        dummy.updateMatrix();
        rocks.setMatrixAt(iO++, dummy.matrix);
        L.colliders.push({ lo: [x - 0.75, 0, z - 0.75], hi: [x + 0.75, 1.1, z + 0.75] });
      } else if (ch === 'W') { L.blocked[cz * W + cx] = 0; L.wallCells.push({ cell: cz * W + cx, vert: false }); L.addBarricade(cz * W + cx, L.segHp, true); }
      else if (SPOTS[ch]) L.spots.push({ kind: SPOTS[ch], x, z });
      else if (ch === 'P') L.start = { x, z };
      else if (ch === 'k') { corpse(x, z); stainAt.push([x, z]); }
      else if ((street && (ch === 'c' || ch === 'C')) || (depot && ch === 'C')) {
        // A wrecked car (with a cone or two beside it) or street junk; the collider stays the size of the tile.
        const car = ch === 'C', m = assets.clone(depot ? pick(['crateRed', 'crateGreen']) : car ? pick(wrecks) : pick(junk), car ? 3.8 : 1.8);
        m.position.set(x, 0, z); m.rotation.y = car && !depot ? rand(6.28) : Math.round(rand(4)) * Math.PI / 2;
        root.add(m);
        L.colliders.push({ lo: [x - 0.9, 0, z - 0.9], hi: [x + 0.9, depot ? 1.7 : car ? 1.5 : 1.2, z + 0.9] });
        for (let i = car && !depot ? Math.floor(rand(3)) : 0; i > 0; i--) { const c = assets.clone('cone', 0.55); if (c) { c.position.set(x + rand(-1.6, 1.6), 0, z + rand(-1.6, 1.6)); root.add(c); } }
      }
      else if (ch === 'c') box(x, 0, z, rand(1.5, 1.8), 1.2, rand(1.5, 1.8), M.crate, true);
      else if (ch === 'C') { box(x, 0, z, 1.8, 2.4, 1.8, M.crate, true); box(x + rand(-0.3, 0.3), 2.4, z + rand(-0.3, 0.3), 0.9, 0.9, 0.9, M.crate, true); }
      else if (ch === 'p') {
        box(x, 0, z, 1.2, WALL_H, 1.2, M.concrete, true);
        for (const [ox, oz] of [[0.61, 0], [-0.61, 0], [0, 0.61], [0, -0.61]]) box(x + ox, 1.2, z + oz, ox ? 0.02 : 0.12, 2.2, oz ? 0.02 : 0.12, M.amber, false);
      } else if (ch === 'd') {
        box(x, 0, z, 1.8, 0.85, 0.9, M.metal, true);
        box(x, 0.85, z, 0.75, 0.5, 0.08, M.metal, false);
        box(x, 0.9, z + 0.045, 0.66, 0.4, 0.01, M.screen, false);
        box(x, 0.9, z - 0.045, 0.66, 0.4, 0.01, M.screen, false);
      } else if (ch === 't') {
        cyl(x, 0, z, 0.85, 0.4, M.metal); cyl(x, 3.0, z, 0.85, 0.3, M.metal);
        cyl(x, 0.4, z, 0.7, 2.6, M.glass).castShadow = false;
        const thing = new THREE.Mesh(ICO, M.flesh);
        thing.scale.set(0.28, 0.62, 0.28); thing.position.set(x, 1.7, z); root.add(thing);
        L.bobbers.push({ mesh: thing, y: 1.7, ph: Math.random() * 6 });
        L.colliders.push({ lo: [x - 0.8, 0, z - 0.8], hi: [x + 0.8, 3.3, z + 0.8] });
        if (MAP[cz][cx - 1] !== 't') {   // one glow per tank or pair of tanks
          const gl = new THREE.PointLight(0x35ff80, 16, 11, 2);
          gl.position.set(x + 1, 1.8, z + 1.2); root.add(gl);
        }
      } else if (ch === 'b') {
        const body = cyl(x, 0, z, 0.45, 1.2, M.barrel), band = cyl(x, 0.75, z, 0.47, 0.12, M.hazard);
        band.castShadow = false;
        const b = { x, z, hp: 30, fuse: 0, dead: false, meshes: [body, band], cell: cz * W + cx, col: { lo: [x - 0.45, 0, z - 0.45], hi: [x + 0.45, 1.2, z + 0.45] } };
        b.col.barrel = b;
        L.colliders.push(b.col); L.barrels.push(b);
      } else if (ch === 'S') {
        L.spawns.push({ x, z, trap: Math.random() < 0.5 });   // trap: bangs once when the player walks past
        box(x, 0, z, 1.8, 0.03, 1.8, M.vent, false).mesh.castShadow = false;
        box(x, 0.03, z, 1.5, 0.03, 1.5, M.metal, false);
        for (let i = -2; i <= 2; i++) box(x + i * 0.28, 0.06, z, 0.1, 0.02, 1.4, M.vent, false).mesh.castShadow = false;
      } else if (ch === 'L' || ch === 'l') {
        const flick = ch === 'l', color = flick ? 0xff5a3a : 0xcfe2ff, base = flick ? 80 : def.horde ? 70 : 140;
        const light = new THREE.PointLight(color, base, def.horde ? 34 : 22, 2);
        light.position.set(x, WALL_H - 0.6, z); root.add(light);
        const fm = new THREE.MeshBasicMaterial({ color });
        box(x, WALL_H - 0.1, z, 1.3, 0.1, 0.4, fm, false).mesh.castShadow = false;
        L.lamps.push({ light, mat: fm, color: new THREE.Color(color), base, flick, ph: Math.random() * 100 });
      } else if ('123'.includes(ch)) {
        const d = L.doors[ch] || (L.doors[ch] = { id: ch, open: false, t: 0, parts: [], x: 0, z: 0 });
        const b = box(x, 0, z, CELL, WALL_H, CELL, M.door, true);
        d.parts.push({ mesh: b.mesh, col: b.col, cell: cz * W + cx });
        d.x += x; d.z += z;
      } else if ('xyz'.includes(ch)) {
        box(x, 0, z, 0.7, 1.1, 0.5, M.metal, false);
        const lamp = new THREE.MeshBasicMaterial({ color: 0xff3020 });
        box(x, 1.1, z, 0.5, 0.18, 0.3, lamp, false).mesh.castShadow = false;
        const beacon = cyl(x, 0, z, 0.55, WALL_H, M.beacon);
        beacon.castShadow = false; beacon.visible = false;
        L.switches[ch] = { id: ch, x, z, done: false, lamp, beacon };
      }
    }
    for (const id in L.doors) { const d = L.doors[id]; d.x /= d.parts.length; d.z /= d.parts.length; }
    if (L.sea) dock(def, sx, sz);

    // The huge maps start with a base: a square of barricades round the start, with a gate in the middle of each side.
    if (L.big) {
      const sx0 = Math.floor(L.start.x / CELL), sz0 = Math.floor(L.start.z / CELL), R = 7;
      for (let i = -R; i <= R; i++) {
        if (Math.abs(i) <= 1) continue;   // the gates
        for (const [cx, cz, vert] of [[sx0 + i, sz0 - R, false], [sx0 + i, sz0 + R, false], [sx0 - R, sz0 + i, true], [sx0 + R, sz0 + i, true]]) {
          const cell = cz * W + cx;
          if (L.blocked[cell]) continue;
          L.wallCells.push({ cell, vert });
          L.addBarricade(cell, L.segHp, true, vert);
        }
      }
    }

    // Decoration without collision: pipes under the ceiling and old stains on the floor.
    for (let z = 9; z < H - 4 && !L.open && !L.big; z += 6) {
      const p = new THREE.Mesh(CYL, M.pipe);
      p.rotation.z = Math.PI / 2; p.scale.set(0.14, sx - 8, 0.14); p.position.set(sx / 2, WALL_H - 0.35, z * CELL + 1.3); root.add(p);
    }
    for (let x = 11; x < W - 4 && !L.open && !L.big; x += 11) {
      const p = new THREE.Mesh(CYL, M.pipe);
      p.rotation.x = Math.PI / 2; p.scale.set(0.1, sz - 8, 0.1); p.position.set(x * CELL, WALL_H - 0.6, sz / 2); root.add(p);
    }
    const NS = 36 + stainAt.length;
    const stains = new THREE.InstancedMesh(new THREE.CircleGeometry(1, 9),
      new THREE.MeshBasicMaterial({ color: 0x1c0503, transparent: true, opacity: 0.55, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }), NS);
    for (let i = 0; i < NS; i++) {
      const at = stainAt[i - 36], c = at ? { x: at[0], z: at[1] } : L.center(L.nearestFree((Math.random() * W * H) | 0));
      dummy.position.set(c.x + rand(-0.8, 0.8), 0.012, c.z + rand(-0.8, 0.8));
      dummy.rotation.set(-Math.PI / 2, 0, Math.random() * 6);
      dummy.scale.set(at ? rand(1, 1.5) : rand(0.3, 1.3), at ? rand(0.9, 1.3) : rand(0.3, 1.1), 1); dummy.updateMatrix();
      stains.setMatrixAt(i, dummy.matrix);
    }
    root.add(stains);
  };

  // A low barricade on a walkable cell: it blocks the dead until they tear it down. wall = a segment of the last wall.
  // vert: the barricade runs north-south instead of east-west.
  L.addBarricade = (cell, hp, wall, vert) => {
    if (L.blocked[cell] || L.barricades.has(cell)) return false;
    const c = L.center(cell), b = box(c.x, 0, c.z, vert ? 0.7 : CELL, 1.2, vert ? CELL : 0.7, M.barricade, true);
    L.blocked[cell] = 1;
    L.barricades.set(cell, { cell, hp, max: hp, mesh: b.mesh, col: b.col, wall: !!wall });
    return true;
  };
  L.hitBarricade = (cell, dmg) => {
    const b = L.barricades.get(cell);
    if (!b) return;
    b.hp -= dmg;
    audio.wood(L.center(cell));
    b.mesh.scale.y = 0.3 + 0.9 * Math.max(0, b.hp / b.max);   // it sags as it is torn apart
    b.mesh.position.y = b.mesh.scale.y / 2;
    if (b.hp > 0) return;
    root.remove(b.mesh);
    L.colliders.splice(L.colliders.indexOf(b.col), 1);
    L.blocked[cell] = 0;
    L.barricades.delete(cell);
    const c = L.center(cell);
    fx.burst(c.x, 0.6, c.z, { n: 14, color: 0x8a7a5a, speed: 5, life: 0.8, size: 0.2 });
    audio.clang(c);
    if (b.wall) hud.banner(L.wallZ ? 'THE WALL IS BREACHED' : 'THE BASE IS BREACHED', 'They are coming through.');
  };
  // Health of the last wall: { hp, max } over all of its segments.
  L.wallHp = () => {
    let hp = 0;
    for (const w of L.wallCells) { const b = L.barricades.get(w.cell); if (b) hp += b.hp; }
    return { hp, max: L.wallCells.length * L.segHp };
  };
  L.repairWall = () => {
    for (const w of L.wallCells) {
      const b = L.barricades.get(w.cell);
      if (b) { b.hp = b.max; b.mesh.scale.y = 1.2; b.mesh.position.y = 0.6; } else L.addBarricade(w.cell, L.segHp, true, w.vert);
    }
  };

  L.init = sc => { scene = sc; };
  L.reset = () => L.load(L.key);

  // ---- runtime -------------------------------------------------------------

  L.damageBarrel = (b, amt) => {
    if (b.dead) return;
    b.hp -= amt;
    if (b.hp <= 0 && !b.fuse) b.fuse = rand(0.04, 0.2);   // short delay makes chain reactions readable
  };

  // Throwing a switch turns its lamp green and starts opening its door.
  L.useSwitch = (id, door) => {
    const s = L.switches[id];
    if (!s || s.done) return;
    s.done = true; s.lamp.color.set(0x3dff6a); s.beacon.visible = false;
    if (L.doors[door]) L.doors[door].open = true;
  };

  L.update = (dt, t) => {
    // Lamps: emergency ones stutter; a blackout drowns every lamp except for rare sparks of light.
    L.blackout = Math.max(0, L.blackout - dt);
    L.dim = approach(L.dim, L.blackout > 0 ? 0.04 : 1, dt * (L.blackout > 0 ? 4 : 0.8));
    for (const l of L.lamps) {
      let on = l.flick ? (Math.sin(t * 7.3 + l.ph) * Math.sin(t * 2.1 + l.ph * 1.7) > 0.72 ? 0.12 : 0.75 + 0.25 * Math.sin(t * 31 + l.ph)) : 1;
      on *= L.blackout > 0 && Math.sin(t * 23 + l.ph) * Math.sin(t * 3.7 + l.ph) > 0.93 ? 0.6 : L.dim;
      l.light.intensity = l.base * on;
      l.mat.color.copy(l.color).multiplyScalar(on);
    }
    for (const b of L.bobbers) { b.mesh.position.y = b.y + Math.sin(t * 0.8 + b.ph) * 0.12; b.mesh.rotation.y += dt * 0.3; }

    for (const b of L.barrels) {
      if (b.dead || !b.fuse) continue;
      b.fuse -= dt;
      if (b.fuse > 0) continue;
      b.dead = true;
      b.meshes.forEach(m => root.remove(m));
      L.colliders.splice(L.colliders.indexOf(b.col), 1);
      L.blocked[b.cell] = 0;
      G.explode(b.x, 0.7, b.z, 7, 150);
    }

    // Doors sink into the floor; they stop blocking once they are low enough to step over.
    for (const id in L.doors) {
      const d = L.doors[id];
      if (!d.open || d.t >= 1) continue;
      if (d.t === 0) audio.door({ x: d.x, z: d.z });
      const before = d.t;
      d.t = Math.min(1, d.t + dt / 2.5);
      for (const p of d.parts) {
        p.mesh.position.y = WALL_H / 2 - d.t * (WALL_H + 0.1);
        if (before < 0.9 && d.t >= 0.9) { L.colliders.splice(L.colliders.indexOf(p.col), 1); L.blocked[p.cell] = 0; }
        if (d.t >= 1) root.remove(p.mesh);
      }
    }
    for (const id in L.switches) { const s = L.switches[id]; if (s.beacon.visible) s.beacon.material.opacity = 0.16 + 0.1 * Math.sin(t * 4); }

    // Scare: some vents bang once when the player first walks past them.
    if (G.state === 'playing') for (const s of L.spawns) {
      if (!s.trap || G.wave.n < 2 || Math.hypot(s.x - player.pos.x, s.z - player.pos.z) > 3.4) continue;
      s.trap = false;
      audio.clang({ x: s.x, z: s.z });
      fx.burst(s.x, 0.2, s.z, { n: 14, color: 0x55504a, speed: 4, life: 0.7, size: 0.16, grav: 5, up: 3 });
      G.shake = Math.max(G.shake, 0.35);
    }
  };

  return L;
})();

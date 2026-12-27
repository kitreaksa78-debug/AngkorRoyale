/*
 * mapgen.js — Angkor Royale world layout (pure data, no THREE, no DOM).
 * The same layout is used by the simulation (collision, loot) and the renderer.
 * All houses are axis-aligned after 90-degree rotation so collision is AABB.
 */

export var HALF = 230;
export var BOUND_R = 232;
export var TOTAL_ACTORS = 30;
export var RIVER_HW = 7.5;

/* Plane path (drop phase): 13 s from start to end. */
export var PLANE = (function () {
  var sx = -270, sz = -100, ex = 270, ez = 100;
  var dx = ex - sx, dz = ez - sz;
  var len = Math.sqrt(dx * dx + dz * dz);
  return { sx: sx, sz: sz, dx: dx / len, dz: dz / len, len: len, duration: 13, autoDrop: 11.6 };
})();

export var RIVER = [
  [106, -260], [100, -190], [96, -130], [104, -70], [101, -10], [108, 40],
  [112, 90], [106, 150], [110, 200], [106, 260]
];

export function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    var t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }

export function dist2(ax, az, bx, bz) {
  var dx = ax - bx, dz = az - bz;
  return dx * dx + dz * dz;
}

export function pointSegDist(px, pz, x1, z1, x2, z2) {
  var dx = x2 - x1, dz = z2 - z1;
  var l2 = dx * dx + dz * dz;
  if (l2 < 1e-9) return Math.sqrt((px - x1) * (px - x1) + (pz - z1) * (pz - z1));
  var t = ((px - x1) * dx + (pz - z1) * dz) / l2;
  t = t < 0 ? 0 : (t > 1 ? 1 : t);
  var qx = x1 + dx * t, qz = z1 + dz * t;
  return Math.sqrt((px - qx) * (px - qx) + (pz - qz) * (pz - qz));
}

/* Rotate a local offset by rot quarter turns (three.js rotation.y = rot * PI/2). */
export function rotLocal(rot, lx, lz) {
  rot = rot & 3;
  if (rot === 0) return [lx, lz];
  if (rot === 1) return [lz, -lx];
  if (rot === 2) return [-lx, -lz];
  return [-lz, lx];
}

function riverXAt(L, z) {
  var pts = L.river;
  if (z <= pts[0][1]) return pts[0][0];
  for (var i = 0; i < pts.length - 1; i++) {
    var a = pts[i], b = pts[i + 1];
    if (z >= a[1] && z <= b[1]) {
      var t = (z - a[1]) / (b[1] - a[1]);
      return a[0] + (b[0] - a[0]) * t;
    }
  }
  return pts[pts.length - 1][0];
}

/* Water / bridge information at a ground point. */
export function groundInfo(L, x, z) {
  var i, b;
  for (i = 0; i < L.bridges.length; i++) {
    b = L.bridges[i];
    if (x >= b.x0 && x <= b.x1 && z >= b.z0 && z <= b.z1) {
      return { water: false, elev: b.y, bridge: true, bank: false };
    }
  }
  for (i = 0; i < L.river.length - 1; i++) {
    var a = L.river[i], c = L.river[i + 1];
    var d = pointSegDist(x, z, a[0], a[1], c[0], c[1]);
    if (d < RIVER_HW) return { water: true, elev: 0, bridge: false, bank: false };
    if (d < RIVER_HW + 2.0) return { water: false, elev: 0, bridge: false, bank: true };
  }
  for (i = 0; i < L.ponds.length; i++) {
    var p = L.ponds[i];
    var ex = (x - p.x) / p.rx, ez = (z - p.z) / p.rz;
    if (ex * ex + ez * ez < 1) return { water: true, elev: 0, bridge: false, bank: false };
  }
  return { water: false, elev: 0, bridge: false, bank: false };
}

export function clampToMap(x, z) {
  var d = Math.sqrt(x * x + z * z);
  if (d > BOUND_R) {
    var k = BOUND_R / d;
    return [x * k, z * k, true];
  }
  return [x, z, false];
}

/* ------------------------------------------------------------- build ----- */

export function buildMap(seed) {
  var rng = mulberry32(seed || 20261227);
  var L = {
    seed: seed || 20261227,
    half: HALF, boundR: BOUND_R,
    river: RIVER,
    bridges: [
      { x0: 82, z0: -4.6, x1: 124, z1: 4.6, y: 0.55 },
      { x0: 86, z0: 144.6, x1: 128, z1: 155.4, y: 0.5 }
    ],
    ponds: [
      { x: -62, z: 32, rx: 10, rz: 7 },
      { x: -105, z: -22, rx: 8, rz: 6 },
      { x: 178, z: 96, rx: 6, rz: 4.5 }
    ],
    paddies: [], houses: [], pagodas: [], stalls: [], crates: [], haystacks: [],
    rocks: [], trees: [], boats: [], flags: [], roads: [], lootSpots: [],
    colliders: [], temple: null, areas: [],
    loot: [], lootCount: 0
  };

  /* --- named areas (also bot drop targets) --- */
  L.areas = [
    { id: 'temple', name: 'ប្រាសាទអង្គរ', x: 0, z: 0, r: 48, weight: 3 },
    { id: 'rice', name: 'ភូមិស្រែ', x: -120, z: 100, r: 38, weight: 2 },
    { id: 'river', name: 'ភូមិទន្លេ', x: 152, z: 30, r: 36, weight: 2 },
    { id: 'old', name: 'ភូមិចាស់', x: -75, z: -150, r: 38, weight: 2 },
    { id: 'market', name: 'ផ្សារចាស់', x: 115, z: -135, r: 36, weight: 2 },
    { id: 'palm', name: 'ចម្ការត្នោត', x: -165, z: -70, r: 34, weight: 1 },
    { id: 'port', name: 'កំពង់ផែ', x: 64, z: 34, r: 26, weight: 1 }
  ];

  buildTemple(L);
  buildVillages(L, rng);
  buildRoads(L);
  buildPaddies(L);
  buildProps(L, rng);
  buildTrees(L, rng);
  rollLoot(L, rng);

  L.lootCount = L.loot.length;
  return L;
}

/* --- colliders --- */
function addCol(L, x0, z0, x1, z1, y0, y1, los) {
  L.colliders.push({ x0: x0, z0: z0, x1: x1, z1: z1, y0: y0 === undefined ? 0 : y0, y1: y1 === undefined ? 3 : y1, los: los === undefined ? true : los });
}

function buildTemple(L) {
  var cx = 0, cz = 0, s;
  var tiers = [
    { half: 28, y0: 0, h: 2.4 },
    { half: 21, y0: 2.4, h: 2.4 },
    { half: 14, y0: 4.8, h: 2.4 }
  ];
  var towers = [
    { x: 0, z: 0, base: 9, h: 17 },
    { x: 10.5, z: 10.5, base: 4.6, h: 9 },
    { x: -10.5, z: 10.5, base: 4.6, h: 9 },
    { x: -10.5, z: -10.5, base: 4.6, h: 9 },
    { x: 10.5, z: -10.5, base: 4.6, h: 9 }
  ];
  var gh = 36, gt = 2.6, gy = 4.6, gap = 5;
  var galleries = [
    { x0: -gh, z0: -gh - gt / 2, x1: -gap, z1: -gh + gt / 2 },
    { x0: gap, z0: -gh - gt / 2, x1: gh, z1: -gh + gt / 2 },
    { x0: -gh, z0: gh - gt / 2, x1: -gap, z1: gh + gt / 2 },
    { x0: gap, z0: gh - gt / 2, x1: gh, z1: gh + gt / 2 },
    { x0: -gh - gt / 2, z0: -gh, x1: -gh + gt / 2, z1: -gap },
    { x0: -gh - gt / 2, z0: gap, x1: -gh + gt / 2, z1: gh },
    { x0: gh - gt / 2, z0: -gh, x1: gh + gt / 2, z1: -gap },
    { x0: gh - gt / 2, z0: gap, x1: gh + gt / 2, z1: gh }
  ];
  var libraries = [
    { x: 44, z: -21, w: 10, d: 7, rot: 0 },
    { x: 44, z: 21, w: 10, d: 7, rot: 2 }
  ];
  L.temple = { x: cx, z: cz, tiers: tiers, towers: towers, galleries: galleries, galH: gy, libs: libraries };

  for (s = 0; s < tiers.length; s++) {
    var t = tiers[s];
    addCol(L, cx - t.half, cz - t.half, cx + t.half, cz + t.half, 0, t.y0 + t.h, true);
  }
  for (s = 0; s < galleries.length; s++) {
    var g = galleries[s];
    addCol(L, g.x0, g.z0, g.x1, g.z1, 0, gy, true);
  }
  for (s = 0; s < libraries.length; s++) {
    var lib = libraries[s];
    addCol(L, lib.x - lib.w / 2, lib.z - lib.d / 2, lib.x + lib.w / 2, lib.z + lib.d / 2, 0, 5.2, true);
  }
  /* loot spots in the gallery corridor and at the gates (special loot) */
  var ring = [22, 68, 112, 158, 202, 248, 292, 338];
  for (s = 0; s < ring.length; s++) {
    var a = ring[s] * Math.PI / 180;
    L.lootSpots.push({ x: Math.round(Math.cos(a) * 31.6 * 10) / 10, z: Math.round(Math.sin(a) * 31.6 * 10) / 10, special: true });
  }
  L.lootSpots.push({ x: 0, z: 45, special: true });
  L.lootSpots.push({ x: 0, z: -45, special: true });
  L.lootSpots.push({ x: -45, z: 0, special: true });
  L.lootSpots.push({ x: 39, z: -21, special: true });
  L.lootSpots.push({ x: 39, z: 21, special: true });
  L.flags.push({ x: 33, z: -36, h: 9 }, { x: -33, z: 36, h: 9 });
}

function addRoad(L, x1, z1, x2, z2, w, type) {
  L.roads.push({ x1: x1, z1: z1, x2: x2, z2: z2, w: w || 5, type: type || 'dirt' });
}

function polyRoad(L, pts, w, type) {
  for (var i = 0; i < pts.length - 1; i++) {
    addRoad(L, pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], w, type);
  }
}

function addHouse(L, x, z, w, d, rot, kind, roof) {
  var rotOdd = (rot & 1) === 1;
  var fw = rotOdd ? d : w, fd = rotOdd ? w : d;
  var h = { x: x, z: z, w: w, d: d, rot: rot & 3, kind: kind, roof: roof, fw: fw, fd: fd };
  L.houses.push(h);
  var coreW, coreD;
  if (kind === 'stilt') {
    coreW = Math.max(3.6, w - 2.8); coreD = Math.max(3.6, d - 2.8);
  } else {
    coreW = w; coreD = d;
  }
  var cw = rotOdd ? coreD : coreW, cd = rotOdd ? coreW : coreD;
  addCol(L, x - cw / 2, z - cd / 2, x + cw / 2, z + cd / 2, 0, kind === 'stilt' ? 2.5 : 5.6, true);
  /* loot spots */
  var off1, off2;
  if (kind === 'stilt') {
    off1 = rotLocal(rot, 0, d / 2 + 1.2);
    off2 = rotLocal(rot, w / 2 + 0.6, 0);
  } else {
    off1 = rotLocal(rot, 0, d / 2 + 1.5);
    off2 = rotLocal(rot, -w / 2 - 1.1, 0);
  }
  L.lootSpots.push({ x: Math.round((x + off1[0]) * 10) / 10, z: Math.round((z + off1[1]) * 10) / 10, special: kind === 'brick' && rng01(L) < 0.3 });
  L.lootSpots.push({ x: Math.round((x + off2[0]) * 10) / 10, z: Math.round((z + off2[1]) * 10) / 10, special: false });
}

/* small deterministic hash for spot flags (does not consume the main rng) */
function rng01(L) {
  L._h = ((L._h || 7) * 1103515245 + 12345) & 0x7fffffff;
  return L._h / 0x7fffffff;
}

function lineVillage(L, rng, cx, cz, axis, n, opts) {
  opts = opts || {};
  var spacing = 20, halfLen = ((n - 1) * spacing) / 2;
  for (var i = 0; i < n; i++) {
    var t = -halfLen + i * spacing;
    for (var side = -1; side <= 1; side += 2) {
      if (side === 1 && opts.skipSecond !== undefined && i === opts.skipSecond) continue;
      var kind = rng() < (opts.stiltChance === undefined ? 0.68 : opts.stiltChance) ? 'stilt' : 'brick';
      var w = kind === 'stilt' ? 8.2 + rng() * 1.6 : 7.4 + rng() * 1.4;
      var d = kind === 'stilt' ? 6.8 + rng() * 1.0 : 6.8 + rng() * 1.0;
      var r = rng();
      var roof = r < 0.55 ? 'red' : (r < 0.82 ? 'blue' : 'brown');
      var off = 11.8 + rng() * 0.8;
      var hx, hz, rot;
      if (axis === 'x') {
        hx = cx + t + (rng() - 0.5) * 1.6; hz = cz + side * off; rot = side < 0 ? 0 : 2;
      } else {
        hx = cx + side * off; hz = cz + t + (rng() - 0.5) * 1.6; rot = side < 0 ? 1 : 3;
      }
      addHouse(L, hx, hz, w, d, rot, kind, roof);
    }
  }
  var len = halfLen + 8;
  if (axis === 'x') addRoad(L, cx - len, cz, cx + len, cz, 5.2, 'dirt');
  else addRoad(L, cx, cz - len, cx, cz + len, 5.2, 'dirt');
  L.flags.push({ x: cx, z: cz + (axis === 'x' ? -0.1 : 0), h: 7, small: true });
}

function buildVillages(L, rng) {
  /* 1. rice village (SW) */
  lineVillage(L, rng, -120, 100, 'x', 5);
  /* 2. river village (east bank, road along z) */
  lineVillage(L, rng, 152, 30, 'z', 4);
  /* 3. port hamlet (west bank) */
  lineVillage(L, rng, 64, 34, 'z', 2, { stiltChance: 1, skipSecond: -1 });
  /* 4. old village (N) + pagoda */
  lineVillage(L, rng, -75, -150, 'x', 4);
  addPagoda(L, -12, -150, 13, 17, 3, rng);
  /* 5. market village (NE) + stalls */
  lineVillage(L, rng, 115, -135, 'x', 4, { skipSecond: 2 });
  addStall(L, 108, -127.5, 0, 'red');
  addStall(L, 122, -127.5, 2, 'blue');
  addStall(L, 108, -142.5, 0, 'blue');
  addStall(L, 122, -142.5, 2, 'red');
  L.crates.push({ x: 104, z: -135, s: 1.5 }, { x: 127.5, z: -130.5, s: 1.4 }, { x: 131, z: -146, s: 1.5 },
    { x: 99, z: -145.5, s: 1.3 }, { x: 115, z: -135, s: 1.8, market: true, rot: 0.4 });
  L.lootSpots.push({ x: 115, z: -133.4, special: true });
  /* 6. palm plantation */
  lineVillage(L, rng, -165, -70, 'x', 3, { stiltChance: 0.9 });
  /* extra crates near temple gate */
  L.crates.push({ x: -11, z: 45, s: 1.5 }, { x: 11, z: -45, s: 1.5 }, { x: -45, z: 8, s: 1.4 }, { x: 45, z: -8, s: 1.4 });
  L.lootSpots.push({ x: -9.2, z: 45.2, special: false }, { x: 9.2, z: -45.2, special: false });
  /* haystacks near rice village */
  L.haystacks.push({ x: -142, z: 124 }, { x: -121, z: 126 }, { x: -99, z: 123.5 });
}

function addPagoda(L, x, z, w, d, rot, rng) {
  var rotOdd = (rot & 1) === 1;
  L.pagodas.push({ x: x, z: z, w: w, d: d, rot: rot & 3 });
  var fw = rotOdd ? d : w, fd = rotOdd ? w : d;
  addCol(L, x - fw / 2, z - fd / 2, x + fw / 2, z + fd / 2, 0, 9.5, true);
  var p1 = rotLocal(rot, 0, d / 2 + 2.0), p2 = rotLocal(rot, w / 2 + 1.2, 0);
  L.lootSpots.push({ x: x + p1[0], z: z + p1[1], special: true }, { x: x + p2[0], z: z + p2[1], special: true });
}

function addStall(L, x, z, rot, color) {
  L.stalls.push({ x: x, z: z, w: 4.2, d: 3.0, rot: rot & 3, color: color });
  var rotOdd = (rot & 1) === 1;
  var cw = rotOdd ? 1.4 : 3.0, cd = rotOdd ? 3.0 : 1.4;
  addCol(L, x - cw / 2, z - cd / 2, x + cw / 2, z + cd / 2, 0, 1.0, true);
  var p = rotLocal(rot, 0, 3.0 / 2 + 1.0);
  L.lootSpots.push({ x: x + p[0], z: z + p[1], special: true });
}

function buildRoads(L) {
  /* stone causeway from east gate to bridge A */
  addRoad(L, 36, 0, 82, 0, 7.2, 'stone');
  /* bridge A to river village */
  addRoad(L, 124, 0, 140.4, 0, 5.2, 'dirt');
  /* port to bridge */
  addRoad(L, 64, 0, 82, 0, 4.6, 'dirt');
  /* temple south gate to rice village */
  polyRoad(L, [[0, 38], [-35, 58], [-85, 84], [-120, 100]], 4.8, 'dirt');
  /* temple north gate to old village */
  polyRoad(L, [[0, -38], [-22, -92], [-37, -132], [-40, -150]], 4.8, 'dirt');
  /* old village to market */
  polyRoad(L, [[-40, -150], [15, -130], [69, -135]], 4.8, 'dirt');
  /* market to river village */
  polyRoad(L, [[152, -16], [166, -60], [160, -110], [152, -135]], 4.8, 'dirt');
  /* temple west gate to palm plantation */
  polyRoad(L, [[-36, 0], [-75, -25], [-125, -50], [-165, -70]], 4.8, 'dirt');
  /* palm plantation to old village */
  polyRoad(L, [[-121, -150], [-148, -118], [-155, -95], [-155, -70]], 4.4, 'dirt');
  /* rice village to bridge B and east side */
  polyRoad(L, [[-120, 100], [-75, 112], [0, 138], [70, 150], [86, 150]], 4.6, 'dirt');
  polyRoad(L, [[128, 150], [150, 166], [160, 200]], 4.6, 'dirt');
  /* port cross road */
  addRoad(L, 42, 34, 86, 34, 3.8, 'dirt');
}

function buildPaddies(L) {
  var cols = [-170, -136], rows = [136, 157, 178, 199], kinds = ['green', 'gold', 'green', 'gold'];
  for (var r = 0; r < rows.length; r++) {
    for (var c = 0; c < cols.length; c++) {
      L.paddies.push({ x: cols[c], z: rows[r], w: 30, d: 17, kind: kinds[(r + c) % 2] });
    }
  }
}

function buildProps(L, rng) {
  /* boats on the river */
  var boatZ = [-165, -62, 72, 168, 205];
  for (var i = 0; i < boatZ.length; i++) {
    var z = boatZ[i];
    L.boats.push({ x: riverXAt(L, z) + (i % 2 ? 3.2 : -3.0), z: z + 2, rot: (i % 2 ? 0.12 : -0.1) });
  }
  /* rocks inside the map (solid) */
  var wants = 16, tries = 0;
  while (L.rocks.length < wants && tries < 500) {
    tries++;
    var a = rng() * Math.PI * 2, rr = 30 + rng() * 185;
    var x = Math.cos(a) * rr, z = Math.sin(a) * rr;
    if (!canPlace(L, x, z, 3.4, true)) continue;
    var s = 1.6 + rng() * 1.6;
    L.rocks.push({ x: x, z: z, s: s, solid: true, ry: rng() * 6 });
    addCol(L, x - s * 0.75, z - s * 0.75, x + s * 0.75, z + s * 0.75, 0, s * 1.2, true);
  }
  /* crates colliders */
  for (var c = 0; c < L.crates.length; c++) {
    var cr = L.crates[c], hs = cr.s / 2;
    addCol(L, cr.x - hs, cr.z - hs, cr.x + hs, cr.z + hs, 0, cr.s, true);
  }
  for (var h = 0; h < L.haystacks.length; h++) {
    var hsx = L.haystacks[h];
    addCol(L, hsx.x - 1.25, hsx.z - 1.25, hsx.x + 1.25, hsx.z + 1.25, 0, 1.6, true);
  }
  /* flags at village roads were pushed in lineVillage; add pagoda flag */
  L.flags.push({ x: -3, z: -137, h: 9 });
}

/* Can a tree / rock stand here? */
function canPlace(L, x, z, r, forRock) {
  if (x * x + z * z > 223 * 223) return false;
  var gi = groundInfo(L, x, z);
  if (gi.water || gi.bank) return false;
  var i;
  for (i = 0; i < L.ponds.length; i++) {
    var p = L.ponds[i];
    var ex = (x - p.x) / (p.rx + r + 1), ez = (z - p.z) / (p.rz + r + 1);
    if (ex * ex + ez * ez < 1) return false;
  }
  for (i = 0; i < L.houses.length; i++) {
    var h = L.houses[i];
    if (x > h.x - h.fw / 2 - r - 1.2 && x < h.x + h.fw / 2 + r + 1.2 && z > h.z - h.fd / 2 - r - 1.2 && z < h.z + h.fd / 2 + r + 1.2) return false;
  }
  if (x > -52 && x < 52 && z > -52 && z < 52) return false;               /* temple forked area */
  if (x > 30 && x < 86 && z > -8 && z < 8) return false;                   /* causeway */
  for (i = 0; i < L.pagodas.length; i++) {
    var pg = L.pagodas[i];
    var pf = (pg.rot & 1) ? pg.d : pg.w, pd2 = (pg.rot & 1) ? pg.w : pg.d;
    if (Math.abs(x - pg.x) < pf / 2 + r + 1.5 && Math.abs(z - pg.z) < pd2 / 2 + r + 1.5) return false;
  }
  for (i = 0; i < L.stalls.length; i++) {
    var st = L.stalls[i];
    if (Math.abs(x - st.x) < 3.6 + r && Math.abs(z - st.z) < 3.2 + r) return false;
  }
  for (i = 0; i < L.crates.length; i++) {
    if (Math.abs(x - L.crates[i].x) < 1.4 + r && Math.abs(z - L.crates[i].z) < 1.4 + r) return false;
  }
  for (i = 0; i < L.paddies.length; i++) {
    var pd = L.paddies[i];
    if (Math.abs(x - pd.x) < pd.w / 2 + r && Math.abs(z - pd.z) < pd.d / 2 + r) {
      if (!(forRock && Math.abs(x - pd.x) > pd.w / 2 - 1)) return false;
    }
  }
  for (i = 0; i < L.roads.length; i++) {
    var rd = L.roads[i];
    if (pointSegDist(x, z, rd.x1, rd.z1, rd.x2, rd.z2) < rd.w / 2 + r + 0.6) return false;
  }
  for (i = 0; i < L.rocks.length; i++) {
    if (dist2(x, z, L.rocks[i].x, L.rocks[i].z) < (r + L.rocks[i].s + 1.5) * (r + L.rocks[i].s + 1.5)) return false;
  }
  for (i = 0; i < L.trees.length; i++) {
    var t = L.trees[i];
    if (dist2(x, z, t.x, t.z) < (r + t.cr + 0.8) * (r + t.cr + 0.8)) return false;
  }
  return true;
}

function addTree(L, x, z, type, s) {
  var cr = type === 'bamboo' ? 3.0 : (type === 'banana' ? 1.6 : 2.2);
  L.trees.push({ x: Math.round(x * 100) / 100, z: Math.round(z * 100) / 100, type: type, s: s, cr: cr });
}

function buildTrees(L, rng) {
  var i, x, z, tries;
  /* palm plantation rows (sugar palms, ត្នោត) */
  for (var gx = -206; gx <= -126; gx += 10) {
    for (var gz = -104; gz <= -38; gz += 11) {
      var px = gx + (rng() - 0.5) * 3, pz = gz + (rng() - 0.5) * 3;
      if (canPlace(L, px, pz, 2.2, false)) addTree(L, px, pz, rng() < 0.85 ? 'sugar' : 'coconut', 0.95 + rng() * 0.3);
    }
  }
  /* scattered trees */
  var count = 0; tries = 0;
  while (count < 150 && tries < 4000) {
    tries++;
    var a = rng() * Math.PI * 2, rr = Math.sqrt(rng()) * 220;
    x = Math.cos(a) * rr; z = Math.sin(a) * rr;
    var k = rng();
    var type = k < 0.36 ? 'tree' : (k < 0.58 ? 'coconut' : (k < 0.70 ? 'sugar' : (k < 0.86 ? 'bamboo' : 'banana')));
    if (!canPlace(L, x, z, type === 'bamboo' ? 3.0 : 2.2, false)) continue;
    addTree(L, x, z, type, 0.85 + rng() * 0.4);
    count++;
  }
  /* village decoration: a few banana / coconut near houses */
  tries = 0; var near = 0;
  while (near < 36 && tries < 600) {
    tries++;
    var h = L.houses[Math.floor(rng() * L.houses.length)];
    var ang = rng() * Math.PI * 2, rad = 8 + rng() * 5;
    x = h.x + Math.cos(ang) * rad; z = h.z + Math.sin(ang) * rad;
    if (!canPlace(L, x, z, 1.8, false)) continue;
    addTree(L, x, z, rng() < 0.55 ? 'banana' : 'coconut', 0.8 + rng() * 0.35);
    near++;
  }
}

function rollLoot(L, rng) {
  for (var i = 0; i < L.lootSpots.length; i++) {
    var s = L.lootSpots[i];
    var r = rng();
    var item = { id: L.loot.length, x: s.x, z: s.z, active: true };
    if (r < 0.42) {
      var wk;
      if (s.special) {
        var kw = rng();
        wk = kw < 0.16 ? 'pistol' : (kw < 0.36 ? 'smg' : (kw < 0.52 ? 'shotgun' : (kw < 0.82 ? 'rifle' : 'sniper')));
      } else {
        var kk = rng();
        wk = kk < 0.22 ? 'pistol' : (kk < 0.46 ? 'smg' : (kk < 0.64 ? 'shotgun' : (kk < 0.90 ? 'rifle' : 'sniper')));
      }
      var kr = rng(), rar = s.special ? (kr < 0.42 ? 0 : (kr < 0.8 ? 1 : 2)) : (kr < 0.6 ? 0 : (kr < 0.9 ? 1 : 2));
      item.kind = 'weapon'; item.w = wk; item.rar = rar;
    } else if (r < 0.66) {
      var ka = rng();
      item.kind = 'ammo';
      item.ammo = ka < 0.45 ? 'light' : (ka < 0.8 ? 'heavy' : (ka < 0.93 ? 'shell' : 'sniper'));
      item.amount = item.ammo === 'light' || item.ammo === 'heavy' ? 30 : (item.ammo === 'shell' ? 12 : 8);
    } else if (r < 0.84) {
      item.kind = 'med';
    } else if (r < 0.93) {
      item.kind = 'armor';
    } else {
      item.kind = 'weapon'; item.w = 'smg'; item.rar = 1;
    }
    L.loot.push(item);
  }
}

/* --------------------------------------------------------- spatial grid --- */

export function makeGrid(colliders) {
  var CELL = 16, OFF = 32, N = 128;
  var cells = {};
  function key(cx, cz) { return (cx + OFF) * N + (cz + OFF); }
  for (var i = 0; i < colliders.length; i++) {
    var c = colliders[i];
    var x0 = Math.floor(c.x0 / CELL), x1 = Math.floor(c.x1 / CELL);
    var z0 = Math.floor(c.z0 / CELL), z1 = Math.floor(c.z1 / CELL);
    for (var cx = x0; cx <= x1; cx++) {
      for (var cz = z0; cz <= z1; cz++) {
        var k = key(cx, cz);
        if (!cells[k]) cells[k] = [];
        cells[k].push(i);
      }
    }
  }
  var tmp = [];
  return {
    cell: CELL,
    query: function (x0, z0, x1, z1) {
      tmp.length = 0;
      var a = Math.floor(x0 / CELL), b = Math.floor(x1 / CELL);
      var c = Math.floor(z0 / CELL), d = Math.floor(z1 / CELL);
      for (var cx = a; cx <= b; cx++) {
        for (var cz = c; cz <= d; cz++) {
          var list = cells[key(cx, cz)];
          if (!list) continue;
          for (var j = 0; j < list.length; j++) {
            var ci = list[j];
            if (tmp.indexOf(ci) === -1) tmp.push(ci);
          }
        }
      }
      return tmp;
    }
  };
}

/* Push a circle (x, z, r) out of every collider it overlaps. Returns [x, z]. */
export function resolveCircle(grid, colliders, x, z, r) {
  for (var pass = 0; pass < 2; pass++) {
    var list = grid.query(x - r, z - r, x + r, z + r);
    for (var i = 0; i < list.length; i++) {
      var c = colliders[list[i]];
      var cx = clamp(x, c.x0, c.x1), cz = clamp(z, c.z0, c.z1);
      var dx = x - cx, dz = z - cz;
      var d2 = dx * dx + dz * dz;
      if (d2 >= r * r) continue;
      if (d2 > 1e-8) {
        var d = Math.sqrt(d2), k = (r - d) / d;
        x += dx * k; z += dz * k;
      } else {
        var l = x - c.x0, rr = c.x1 - x, t = z - c.z0, bb = c.z1 - z;
        var m = Math.min(l, rr, t, bb);
        if (m === l) x = c.x0 - r;
        else if (m === rr) x = c.x1 + r;
        else if (m === t) z = c.z0 - r;
        else z = c.z1 + r;
      }
    }
  }
  return [x, z];
}

/* Nearest obstacle distance along a ray (meters). Returns maxDist when clear. */
export function rayBlockDist(grid, colliders, ox, oy, oz, dx, dy, dz, maxDist) {
  if (maxDist <= 0) return 0;
  var ex = ox + dx * maxDist, ez = oz + dz * maxDist;
  var list = grid.query(Math.min(ox, ex), Math.min(oz, ez), Math.max(ox, ex), Math.max(oz, ez));
  var best = maxDist;
  for (var i = 0; i < list.length; i++) {
    var c = colliders[list[i]];
    if (!c.los) continue;
    var tmin = 0, tmax = best;
    if (Math.abs(dx) < 1e-9) {
      if (ox < c.x0 || ox > c.x1) continue;
    } else {
      var t1 = (c.x0 - ox) / dx, t2 = (c.x1 - ox) / dx;
      if (t1 > t2) { var s = t1; t1 = t2; t2 = s; }
      if (t1 > tmin) tmin = t1;
      if (t2 < tmax) tmax = t2;
      if (tmin > tmax) continue;
    }
    if (Math.abs(dz) < 1e-9) {
      if (oz < c.z0 || oz > c.z1) continue;
    } else {
      var u1 = (c.z0 - oz) / dz, u2 = (c.z1 - oz) / dz;
      if (u1 > u2) { var s2 = u1; u1 = u2; u2 = s2; }
      if (u1 > tmin) tmin = u1;
      if (u2 < tmax) tmax = u2;
      if (tmin > tmax) continue;
    }
    if (tmax <= 0) continue;
    var tt = tmin > 0 ? tmin : 0;
    var y = oy + dy * tt;
    if (y < c.y0 || y > c.y1) continue;
    if (tt < best) best = tt;
  }
  return best;
}

/* Line of sight between two points (eye to target). */
export function losClear(grid, colliders, ax, ay, az, bx, by, bz) {
  var dx = bx - ax, dy = by - ay, dz = bz - az;
  var len = Math.sqrt(dx * dx + dy * dy + dz * dz);
  if (len < 1e-4) return true;
  dx /= len; dy /= len; dz /= len;
  return rayBlockDist(grid, colliders, ax, ay, az, dx, dy, dz, len) >= len - 0.05;
}

/* Pick a random point near a named area, not inside a collider or water. */
export function landingNear(L, grid, area, rng) {
  for (var t = 0; t < 24; t++) {
    var a = rng() * Math.PI * 2, rr = 4 + rng() * Math.max(4, area.r - 8);
    var x = area.x + Math.cos(a) * rr, z = area.z + Math.sin(a) * rr;
    var cl = clampToMap(x, z);
    x = cl[0]; z = cl[1];
    var gi = groundInfo(L, x, z);
    if (gi.water) continue;
    if (gi.bridge) continue;
    var list = grid.query(x - 1, z - 1, x + 1, z + 1);
    var inside = false;
    for (var i = 0; i < list.length; i++) {
      var c = L.colliders[list[i]];
      if (x > c.x0 - 0.8 && x < c.x1 + 0.8 && z > c.z0 - 0.8 && z < c.z1 + 0.8) { inside = true; break; }
    }
    if (!inside) return { x: x, z: z };
  }
  return { x: area.x, z: area.z };
}

export function areaAt(L, x, z) {
  var best = null, bd = 1e9;
  for (var i = 0; i < L.areas.length; i++) {
    var a = L.areas[i];
    var d = Math.sqrt(dist2(x, z, a.x, a.z));
    if (d < a.r + 12 && d < bd) { bd = d; best = a; }
  }
  return best;
}

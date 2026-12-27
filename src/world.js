/*
 * world.js — builds all static vertex-coloured geometry for the Khmer map.
 * No textures: flat colours, merged into one BufferGeometry (1 draw call).
 * Also builds gun geometries and the 2D minimap base.
 */
import * as THREE from '../vendor/three.module.js';
import { RIVER_HW, BOUND_R } from './mapgen.js';

/* colours are final display values (ColorManagement is off) */
export function C(hex) { return { r: ((hex >> 16) & 255) / 255, g: ((hex >> 8) & 255) / 255, b: (hex & 255) / 255 }; }
export function shade(c, k) { return { r: Math.min(1, c.r * k), g: Math.min(1, c.g * k), b: Math.min(1, c.b * k) }; }
export function mixC(a, b, t) { return { r: a.r + (b.r - a.r) * t, g: a.g + (b.g - a.g) * t, b: a.b + (b.b - a.b) * t }; }

var P = {
  grassA: C(0x6f9a4a), grassB: C(0x7ba653), grassC: C(0x88a856), grassD: C(0xa0a35c), jungle: C(0x52803d),
  dirt: C(0xc2a470), stoneRoad: C(0xbfae8c), bank: C(0xd3c193), water: C(0x2f97b5), waterL: C(0x3fa8c4),
  paddyG: C(0x8fb75c), paddyY: C(0xd9c361), paddyRow: C(0x7aa34e), dike: C(0x8a6a3f),
  wood: C(0x8a5a33), woodD: C(0x5f3d22), woodL: C(0xa67c4a), woodLL: C(0xb98a55), bamboo: C(0xc9a15e), bambooD: C(0xb08a4c),
  roofRed: C(0xc0512f), roofBlue: C(0x2f5f9e), roofBrown: C(0xa58a4a), roofDk: C(0x8a3a22), gold: C(0xe6b84a), goldD: C(0xc79a35),
  white: C(0xf2ede2), cream: C(0xf0dfb8), mint: C(0xbfe0c8), yellow: C(0xf2cf7a), concrete: C(0xd8d2c4), dark: C(0x2a2622),
  glass: C(0x31424f), glassL: C(0x4d6b7c),
  stone: C(0xb3a184), stoneL: C(0xc4b596), stoneD: C(0x94836a), moss: C(0x8f9a6f), roofStone: C(0x8f7a5e),
  pagodaWall: C(0xf5efe0), pagodaRoof: C(0xb8372a), pagodaRoofD: C(0x8f2a20),
  trunk: C(0x6f5640), trunkL: C(0x8a6f52), leaf1: C(0x4c7f33), leaf2: C(0x5b8f3c), leaf3: C(0x3f6e2c), leafDry: C(0x7d9a3f),
  palm: C(0x3f6b2f), palmL: C(0x55853a), banana: C(0x66a83f), bambooLeaf: C(0x6a9a44), rock: C(0x8c867a), rockD: C(0x6f6a60),
  straw: C(0xd8b75a), hay: C(0xc4a247), flagB: C(0x1f4aa0), flagR: C(0xc8372d), cloud: C(0xfff6e6),
  hill: C(0x4f7a4a), hillD: C(0x456d44), mount: C(0x7387a0), mountL: C(0x8fa0b5), hutStilts: null
};
var BRICK_WALLS = [P.cream, P.mint, P.yellow, C(0xf2d6c2), C(0xcfe3e8)];
var ROOFS = { red: P.roofRed, blue: P.roofBlue, brown: P.roofBrown };

/* ----------------------------------------------------------- builder ----- */

export function GB() { this.p = []; this.n = []; this.c = []; }
GB.prototype.tri = function (ax, ay, az, bx, by, bz, cx, cy, cz, cl) {
  var ux = bx - ax, uy = by - ay, uz = bz - az, vx = cx - ax, vy = cy - ay, vz = cz - az;
  var nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
  var l = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
  nx /= l; ny /= l; nz /= l;
  this.p.push(ax, ay, az, bx, by, bz, cx, cy, cz);
  this.n.push(nx, ny, nz, nx, ny, nz, nx, ny, nz);
  this.c.push(cl.r, cl.g, cl.b, cl.r, cl.g, cl.b, cl.r, cl.g, cl.b);
};
GB.prototype.triP = function (a, b, c, cl) { this.tri(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2], cl); };
GB.prototype.quad = function (a, b, c, d, cl) {
  this.tri(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2], cl);
  this.tri(a[0], a[1], a[2], c[0], c[1], c[2], d[0], d[1], d[2], cl);
};
GB.prototype.quad2 = function (a, b, c, d, cl) { this.quad(a, b, c, d, cl); this.quad(d, c, b, a, cl); };
GB.prototype.box = function (x0, y0, z0, x1, y1, z1, cl) {
  this.quad([x0, y1, z0], [x0, y1, z1], [x1, y1, z1], [x1, y1, z0], cl);      /* top */
  this.quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], shade(cl, 0.82)); /* bottom */
  this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], cl);      /* +Z */
  this.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], cl);      /* -Z */
  this.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], cl);      /* +X */
  this.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], cl);      /* -X */
};
GB.prototype.boxC = function (cx, cy, cz, sx, sy, sz, cl) {
  this.box(cx - sx / 2, cy - sy / 2, cz - sz / 2, cx + sx / 2, cy + sy / 2, cz + sz / 2, cl);
};
/* box rotated around Y by rotY around (cx, cz) */
GB.prototype.boxR = function (cx, cy, cz, sx, sy, sz, rotY, cl) {
  var cs = Math.cos(rotY || 0), sn = Math.sin(rotY || 0);
  function T(lx, lz) { return [cx + lx * cs + lz * sn, cz - lx * sn + lz * cs]; }
  var hx = sx / 2, hz = sz / 2, y0 = cy - sy / 2, y1 = cy + sy / 2;
  var a = T(-hx, -hz), b = T(hx, -hz), c = T(hx, hz), d = T(-hx, hz);
  // local corners: a=(-x,-z) b=(+x,-z) c=(+x,+z) d=(-x,+z) ; for rot 0 matches box()
  this.quad([a[0], y1, a[1]], [d[0], y1, d[1]], [c[0], y1, c[1]], [b[0], y1, b[1]], cl); /* top */
  this.quad([a[0], y0, a[1]], [b[0], y0, b[1]], [c[0], y0, c[1]], [d[0], y0, d[1]], shade(cl, 0.82));
  this.quad([d[0], y0, d[1]], [c[0], y0, c[1]], [c[0], y1, c[1]], [d[0], y1, d[1]], cl); /* +Z local */
  this.quad([b[0], y0, b[1]], [a[0], y0, a[1]], [a[0], y1, a[1]], [b[0], y1, b[1]], cl); /* -Z */
  this.quad([c[0], y0, c[1]], [b[0], y0, b[1]], [b[0], y1, b[1]], [c[0], y1, c[1]], cl); /* +X */
  this.quad([a[0], y0, a[1]], [d[0], y0, d[1]], [d[0], y1, d[1]], [a[0], y1, a[1]], cl); /* -X */
};
GB.prototype.cyl = function (cx, y0, cz, rBot, rTop, h, seg, cl, clTop, capTop) {
  seg = seg || 7;
  for (var i = 0; i < seg; i++) {
    var a0 = i / seg * Math.PI * 2, a1 = (i + 1) / seg * Math.PI * 2;
    var c0 = Math.cos(a0), s0 = Math.sin(a0), c1 = Math.cos(a1), s1 = Math.sin(a1);
    var p0 = [cx + c0 * rBot, y0, cz + s0 * rBot], p1 = [cx + c1 * rBot, y0, cz + s1 * rBot];
    var q0 = [cx + c0 * rTop, y0 + h, cz + s0 * rTop], q1 = [cx + c1 * rTop, y0 + h, cz + s1 * rTop];
    this.quad(p0, q0, q1, p1, cl);
    if (capTop) this.tri(cx, y0 + h, cz, q1[0], q1[1], q1[2], q0[0], q0[1], q0[2], clTop || cl);
  }
};
GB.prototype.pyramid = function (cx, y0, cz, hw, h, cl) {
  var T = [cx, y0 + h, cz];
  var A = [cx - hw, y0, cz - hw], B = [cx + hw, y0, cz - hw], Cc = [cx + hw, y0, cz + hw], D = [cx - hw, y0, cz + hw];
  this.triP(B, A, T, cl); this.triP(Cc, B, T, cl); this.triP(D, Cc, T, cl); this.triP(A, D, T, cl);
  this.quad([A[0], y0, A[2]], [B[0], y0, B[2]], [Cc[0], y0, Cc[2]], [D[0], y0, D[2]], shade(cl, 0.8));
};
GB.prototype.blob = function (cx, cy, cz, rx, ry, rz, cl, seg, rings) {
  seg = seg || 6; rings = rings || 4;
  this._pts = this._pts || [];
  var pts = this._pts; pts.length = 0;
  for (var r = 0; r <= rings; r++) {
    var phi = Math.PI * r / rings, yy = Math.cos(phi) * ry, rr = Math.sin(phi);
    for (var s = 0; s < seg; s++) {
      var th = 2 * Math.PI * s / seg;
      pts.push([cx + Math.cos(th) * rr * rx, cy + yy, cz + Math.sin(th) * rr * rz]);
    }
  }
  for (var r2 = 0; r2 < rings; r2++) {
    for (var s2 = 0; s2 < seg; s2++) {
      var a = pts[r2 * seg + s2], b = pts[r2 * seg + (s2 + 1) % seg];
      var c = pts[(r2 + 1) * seg + s2], d = pts[(r2 + 1) * seg + (s2 + 1) % seg];
      this.quad(a, b, d, c, cl);
    }
  }
};
GB.prototype.leaf = function (bx, by, bz, dx, dz, len, droop, width, cl) {
  var px = dz * width, pz = -dx * width;
  var mx = bx + dx * len * 0.45, my = by - droop * 0.22, mz = bz + dz * len * 0.45;
  var tx = bx + dx * len, ty = by - droop, tz = bz + dz * len;
  var base = [bx, by, bz], mL = [mx + px, my, mz + pz], mR = [mx - px, my, mz - pz], tip = [tx, ty, tz];
  this.quad2(base, mL, tip, mR, cl);
};

/* gable roof: eave rectangle + ridge. alongX=true → ridge runs along X. */
export function gableRoof(gb, x0, x1, z0, z1, yEave, yRidge, roofCl, gableCl, alongX, underCl) {
  if (alongX !== false) {
    var zc = (z0 + z1) / 2;
    gb.quad([x0, yEave, z0], [x0, yRidge, zc], [x1, yRidge, zc], [x1, yEave, z0], roofCl);
    gb.quad([x1, yEave, z1], [x1, yRidge, zc], [x0, yRidge, zc], [x0, yEave, z1], roofCl);
    gb.tri(x0, yEave, z0, x0, yEave, z1, x0, yRidge, zc, gableCl);
    gb.tri(x1, yEave, z1, x1, yEave, z0, x1, yRidge, zc, gableCl);
    if (underCl) gb.quad([x0, yEave - 0.06, z1], [x0, yEave - 0.06, z0], [x1, yEave - 0.06, z0], [x1, yEave - 0.06, z1], underCl);
  } else {
    var xc = (x0 + x1) / 2;
    gb.quad([x0, yEave, z1], [xc, yRidge, z1], [xc, yRidge, z0], [x0, yEave, z0], roofCl);
    gb.quad([x1, yEave, z0], [xc, yRidge, z0], [xc, yRidge, z1], [x1, yEave, z1], roofCl);
    gb.tri(x1, yEave, z0, x0, yEave, z0, xc, yRidge, z0, gableCl);
    gb.tri(x0, yEave, z1, x1, yEave, z1, xc, yRidge, z1, gableCl);
    if (underCl) gb.quad([x1, yEave - 0.06, z0], [x0, yEave - 0.06, z0], [x0, yEave - 0.06, z1], [x1, yEave - 0.06, z1], underCl);
  }
}
/* local-space gable roof placed with rotation + translation (for houses) */
function roofLocal(gb, hx, hz, rotY, lx0, lx1, lz0, lz1, yEave, yRidge, roofCl, gableCl, alongX, underCl) {
  var cs = Math.cos(rotY), sn = Math.sin(rotY);
  function T(x, y, z) { return [hx + x * cs + z * sn, y, hz - x * sn + z * cs]; }
  function Q(a, b, c2, d, cl) { gb.quad(T(a[0], a[1], a[2]), T(b[0], b[1], b[2]), T(c2[0], c2[1], c2[2]), T(d[0], d[1], d[2]), cl); }
  function Tr(a, b, c2, cl) { gb.triP(T(a[0], a[1], a[2]), T(b[0], b[1], b[2]), T(c2[0], c2[1], c2[2]), cl); }
  if (alongX !== false) {
    var zc = (lz0 + lz1) / 2;
    Q([lx0, yEave, lz0], [lx0, yRidge, zc], [lx1, yRidge, zc], [lx1, yEave, lz0], roofCl);
    Q([lx1, yEave, lz1], [lx1, yRidge, zc], [lx0, yRidge, zc], [lx0, yEave, lz1], roofCl);
    Tr([lx0, yEave, lz0], [lx0, yEave, lz1], [lx0, yRidge, zc], gableCl);
    Tr([lx1, yEave, lz1], [lx1, yEave, lz0], [lx1, yRidge, zc], gableCl);
    if (underCl) Q([lx0, yEave - 0.06, lz1], [lx0, yEave - 0.06, lz0], [lx1, yEave - 0.06, lz0], [lx1, yEave - 0.06, lz1], underCl);
  } else {
    var xc = (lx0 + lx1) / 2;
    Q([lx0, yEave, lz1], [xc, yRidge, lz1], [xc, yRidge, lz0], [lx0, yEave, lz0], roofCl);
    Q([lx1, yEave, lz0], [xc, yRidge, lz0], [xc, yRidge, lz1], [lx1, yEave, lz1], roofCl);
    Tr([lx1, yEave, lz0], [lx0, yEave, lz0], [xc, yRidge, lz0], gableCl);
    Tr([lx0, yEave, lz1], [lx1, yEave, lz1], [xc, yRidge, lz1], gableCl);
    if (underCl) Q([lx1, yEave - 0.06, lz0], [lx0, yEave - 0.06, lz0], [lx0, yEave - 0.06, lz1], [lx1, yEave - 0.06, lz1], underCl);
  }
}

/* --------------------------------------------------------- world build --- */

export function buildWorldGeometry(map, opts) {
  var gb = new GB();       /* opaque static world */
  var wb = new GB();       /* water (transparent material) */
  var i, j;

  /* ---- terrain grid ---- */
  var EXT = 330, CELL = 30, N = Math.round(EXT * 2 / CELL);
  for (i = 0; i < N; i++) {
    for (j = 0; j < N; j++) {
      var x0 = -EXT + i * CELL, z0 = -EXT + j * CELL;
      var cx = x0 + CELL / 2, cz = z0 + CELL / 2, rr = Math.sqrt(cx * cx + cz * cz);
      var h = ((i * 73856093) ^ (j * 19349663)) & 255;
      var cl = h < 64 ? P.grassA : (h < 128 ? P.grassB : (h < 190 ? P.grassC : P.grassD));
      if (rr > 245) cl = mixC(P.jungle, cl, 0.35);
      gb.quad([x0, 0, z0], [x0, 0, z0 + CELL], [x0 + CELL, 0, z0 + CELL], [x0 + CELL, 0, z0], cl);
    }
  }
  /* a few darker grass patches inside the map for depth */
  var patches = [[60, 90, 26], [-30, -70, 22], [-160, 20, 30], [170, -60, 28], [30, 175, 24], [-190, 150, 20], [200, 150, 24]];
  for (i = 0; i < patches.length; i++) {
    var pp = patches[i];
    gb.blob(pp[0], 0.02, pp[1], pp[2], 0.01, pp[2] * 0.7, P.grassC, 8, 2);
  }

  /* ---- river banks + water ---- */
  var rv = map.river;
  for (i = 0; i < rv.length - 1; i++) {
    var a = rv[i], b = rv[i + 1];
    var dx = b[0] - a[0], dz = b[1] - a[1], len = Math.sqrt(dx * dx + dz * dz);
    var nx = -dz / len, nz = dx / len;
    var bw = RIVER_HW + 2.4, ww = RIVER_HW;
    gb.quad([a[0] - nx * bw, 0.025, a[1] - nz * bw], [a[0] + nx * bw, 0.025, a[1] + nz * bw],
      [b[0] + nx * bw, 0.025, b[1] + nz * bw], [b[0] - nx * bw, 0.025, b[1] - nz * bw], P.bank);
    var wc = i % 2 ? P.water : mixC(P.water, P.waterL, 0.35);
    wb.quad([a[0] - nx * ww, 0.05, a[1] - nz * ww], [a[0] + nx * ww, 0.05, a[1] + nz * ww],
      [b[0] + nx * ww, 0.05, b[1] + nz * ww], [b[0] - nx * ww, 0.05, b[1] - nz * ww], wc);
  }
  function discXZ(g, cx, cz, rx, rz, y, cl, seg) {
    for (var k = 0; k < seg; k++) {
      var t0 = k / seg * Math.PI * 2, t1 = (k + 1) / seg * Math.PI * 2;
      g.tri(cx, y, cz, cx + Math.cos(t1) * rx, y, cz + Math.sin(t1) * rz, cx + Math.cos(t0) * rx, y, cz + Math.sin(t0) * rz, cl);
    }
  }
  for (i = 0; i < rv.length; i++) {
    discXZ(gb, rv[i][0], rv[i][1], RIVER_HW + 2.4, RIVER_HW + 2.4, 0.027, P.bank, 10);
    discXZ(wb, rv[i][0], rv[i][1], RIVER_HW, RIVER_HW, 0.052, P.water, 10);
  }
  /* ponds */
  for (i = 0; i < map.ponds.length; i++) {
    var po = map.ponds[i];
    discXZ(gb, po.x, po.z, po.rx + 1.3, po.rz + 1.3, 0.026, P.bank, 12);
    discXZ(wb, po.x, po.z, po.rx, po.rz, 0.052, P.water, 12);
    /* a few lily pads */
    for (j = 0; j < 3; j++) {
      var la = j * 2.1 + i, lx = po.x + Math.cos(la) * po.rx * 0.45, lz = po.z + Math.sin(la) * po.rz * 0.45;
      discXZ(gb, lx, lz, 0.7, 0.55, 0.075, P.leaf2, 6);
    }
  }

  /* ---- rice paddies ---- */
  for (i = 0; i < map.paddies.length; i++) {
    var pd = map.paddies[i];
    var x0p = pd.x - pd.w / 2, x1p = pd.x + pd.w / 2, z0p = pd.z - pd.d / 2, z1p = pd.z + pd.d / 2;
    var pc = pd.kind === 'gold' ? P.paddyY : P.paddyG;
    gb.quad([x0p, 0.06, z0p], [x0p, 0.06, z1p], [x1p, 0.06, z1p], [x1p, 0.06, z0p], pc);
    /* rows */
    for (j = 1; j < 5; j++) {
      var rz0 = z0p + (z1p - z0p) * j / 5;
      gb.quad([x0p + 0.6, 0.075, rz0 - 0.35], [x0p + 0.6, 0.075, rz0 + 0.35], [x1p - 0.6, 0.075, rz0 + 0.35], [x1p - 0.6, 0.075, rz0 - 0.35], pd.kind === 'gold' ? C(0xc4aa4c) : P.paddyRow);
    }
    /* dikes */
    gb.boxC(pd.x, 0.15, z0p, pd.w + 1.6, 0.34, 0.8, P.dike);
    gb.boxC(pd.x, 0.15, z1p, pd.w + 1.6, 0.34, 0.8, P.dike);
    gb.boxC(x0p, 0.15, pd.z, 0.8, 0.34, pd.d, P.dike);
    gb.boxC(x1p, 0.15, pd.z, 0.8, 0.34, pd.d, P.dike);
  }

  /* ---- roads ---- */
  for (i = 0; i < map.roads.length; i++) {
    var rd = map.roads[i];
    addRoadQuad(gb, rd.x1, rd.z1, rd.x2, rd.z2, rd.w, rd.type === 'stone' ? P.stoneRoad : P.dirt);
  }
  /* village road crossing patches (hide tiny seams) */
  for (i = 0; i < map.roads.length; i++) {
    var r2 = map.roads[i];
    discXZ(gb, r2.x1, r2.z1, r2.w * 0.5, r2.w * 0.5, 0.041, r2.type === 'stone' ? P.stoneRoad : P.dirt, 8);
  }

  /* ---- bridges ---- */
  for (i = 0; i < map.bridges.length; i++) {
    var br = map.bridges[i];
    gb.box(br.x0, br.y - 0.3, br.z0, br.x1, br.y, br.z1, P.woodL);
    for (j = 0; j < 4; j++) {
      var px = br.x0 + (br.x1 - br.x0) * j / 3;
      gb.boxC(px, br.y + 0.5, br.z0 + 0.12, 0.24, 1.1, 0.24, P.woodD);
      gb.boxC(px, br.y + 0.5, br.z1 - 0.12, 0.24, 1.1, 0.24, P.woodD);
    }
    gb.box(br.x0, br.y + 0.95, br.z0 + 0.02, br.x1, br.y + 1.12, br.z0 + 0.2, P.woodD);
    gb.box(br.x0, br.y + 0.95, br.z1 - 0.2, br.x1, br.y + 1.12, br.z1 - 0.02, P.woodD);
    /* support piles */
    for (j = 0; j < 5; j++) {
      var qx = br.x0 + 3 + (br.x1 - br.x0 - 6) * j / 4;
      gb.cyl(qx, -1.2, br.z0 + 0.6, 0.2, 0.2, br.y + 0.9, 5, P.woodD, null, false);
      gb.cyl(qx, -1.2, br.z1 - 0.6, 0.2, 0.2, br.y + 0.9, 5, P.woodD, null, false);
    }
  }

  /* ---- houses ---- (skipped when real GLB house models are placed by render.js) */
  if (!(opts && opts.noHouses)) for (i = 0; i < map.houses.length; i++) addHouse(gb, map.houses[i], i);

  /* ---- pagoda, stalls, crates, haystacks, rocks, boats, flags ---- */
  for (i = 0; i < map.pagodas.length; i++) addPagoda(gb, map.pagodas[i]);
  for (i = 0; i < map.stalls.length; i++) addStall(gb, map.stalls[i]);
  for (i = 0; i < map.crates.length; i++) addCrate(gb, map.crates[i]);
  for (i = 0; i < map.haystacks.length; i++) addHaystack(gb, map.haystacks[i]);
  for (i = 0; i < map.rocks.length; i++) addRock(gb, map.rocks[i]);
  for (i = 0; i < map.boats.length; i++) addBoat(gb, map.boats[i]);
  for (i = 0; i < map.flags.length; i++) addFlag(gb, map.flags[i]);

  /* ---- temple ---- */
  addTemple(gb, map.temple);

  /* ---- trees ---- */
  for (i = 0; i < map.trees.length; i++) addTree(gb, map.trees[i]);

  /* ---- outer hills, mountains, jungle ring ---- */
  var seeds = [[0, -1, 30, 250, 34, 44], [0.5, -1, 20, 262, 40, 52], [-0.55, -1, 26, 270, 46, 58], [1, 0.2, 24, 268, 38, 50], [-1, 0.25, 22, 255, 30, 40],
    [1, -0.35, 30, 256, 36, 48], [-1, -0.4, 28, 266, 44, 56], [0.2, 1, 30, 270, 40, 50], [-0.5, 1, 24, 258, 34, 46], [0.9, 0.9, 26, 280, 48, 60],
    [-0.9, -0.9, 30, 285, 52, 64], [0.75, -0.8, 18, 262, 30, 42], [-0.1, 1, 16, 275, 26, 36], [0.35, -1, 16, 268, 28, 38]];
  for (i = 0; i < seeds.length; i++) {
    var s = seeds[i];
    var hx = s[0] * s[3], hz = s[1] * s[3];
    var hillCol = i % 2 ? P.hill : P.hillD;
    cone(gb, hx, 0, hz, s[2], s[4], hillCol, 7, 0.35 * s[2]);
    /* a second hump */
    cone(gb, hx + s[2] * 0.9, 0, hz + s[2] * 0.4, s[2] * 0.7, s[4] * 0.7, shade(hillCol, 1.08), 6, 0.3 * s[2]);
  }
  var ms = [[-0.2, -1, 480, 130, 190], [0.45, -1, 500, 110, 160], [-0.75, -0.7, 490, 140, 200], [1, -0.25, 495, 120, 175], [1, 0.45, 480, 100, 150],
    [0.45, 1, 500, 135, 195], [-0.3, 1, 490, 115, 170], [-1, 0.3, 490, 125, 180], [-0.95, -0.15, 505, 105, 150], [0.75, 0.85, 500, 110, 160], [-0.65, 0.85, 505, 120, 175], [0.05, -1, 520, 95, 135]];
  for (i = 0; i < ms.length; i++) {
    var m = ms[i], mx = m[0] * m[2], mz = m[1] * m[2];
    cone(gb, mx, 0, mz, m[3], m[4], i % 2 ? P.mount : P.mountL, 6, m[3] * 0.28);
  }
  /* jungle ring trees outside the playable circle (visual only) */
  var rng = (function () { var a = 99; return function () { a = (a * 1664525 + 1013904223) >>> 0; return a / 4294967296; }; })();
  for (i = 0; i < 150; i++) {
    var ang = rng() * Math.PI * 2, rad = 238 + rng() * 62;
    var tx = Math.cos(ang) * rad, tz = Math.sin(ang) * rad;
    var k = rng();
    addTree(gb, { x: tx, z: tz, type: k < 0.5 ? 'tree' : (k < 0.78 ? 'sugar' : 'coconut'), s: 1.0 + rng() * 0.5, cr: 2 });
  }


  return { land: gbToGeometry(gb), water: gbToGeometry(wb) };
}

function cone(gb, cx, y0, cz, rad, h, cl, seg, topR) {
  var tr = topR || 0;
  for (var i = 0; i < seg; i++) {
    var a0 = i / seg * Math.PI * 2, a1 = (i + 1) / seg * Math.PI * 2;
    var p0 = [cx + Math.cos(a0) * rad, y0, cz + Math.sin(a0) * rad];
    var p1 = [cx + Math.cos(a1) * rad, y0, cz + Math.sin(a1) * rad];
    var q0 = [cx + Math.cos(a0) * tr, y0 + h, cz + Math.sin(a0) * tr];
    var q1 = [cx + Math.cos(a1) * tr, y0 + h, cz + Math.sin(a1) * tr];
    /* slightly lighter top side for volume */
    gb.quad(p0, q0, q1, p1, cl);
  }
  if (tr > 0.01) gb.tri(cx, y0 + h, cz, cx + Math.cos(0) * tr, y0 + h, cz + Math.sin(0) * tr, cx + Math.cos(0.6) * tr, y0 + h, cz + Math.sin(0.6) * tr, shade(cl, 1.15));
}

export function gbToGeometry(gb) {
  var geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(gb.p, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(gb.n, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(gb.c, 3));
  geo.computeBoundingSphere();
  return geo;
}

function addRoadQuad(gb, x1, z1, x2, z2, w, cl) {
  var dx = x2 - x1, dz = z2 - z1, len = Math.sqrt(dx * dx + dz * dz);
  if (len < 0.01) return;
  var ux = dx / len, uz = dz / len, nx = -uz, nz = ux;
  var ex = ux * w * 0.5, ez = uz * w * 0.5;
  var hw = w * 0.5;
  gb.quad(
    [x1 - ex - nx * hw, 0.036, z1 - ez - nz * hw], [x1 - ex + nx * hw, 0.036, z1 - ez + nz * hw],
    [x2 + ex + nx * hw, 0.036, z2 + ez + nz * hw], [x2 + ex - nx * hw, 0.036, z2 + ez - nz * hw], cl);
}

/* ------------------------------------------------------------- houses ---- */

function addHouse(gb, h, idx) {
  var rotY = h.rot * Math.PI / 2;
  if (h.kind === 'stilt') addStiltHouse(gb, h, rotY, idx);
  else addBrickHouse(gb, h, rotY, idx);
}

function addStiltHouse(gb, h, rotY, idx) {
  var cs = Math.cos(rotY), sn = Math.sin(rotY);
  function bx(lx, lz) { return [h.x + lx * cs + lz * sn, h.z - lx * sn + lz * cs]; }
  function B(lx, y, lz, sx, sy, sz, cl) {
    var p = bx(lx, lz);
    gb.boxR(p[0], y + sy / 2, p[1], sx, sy, sz, rotY, cl);
  }
  function RF(lx0, lx1, lz0, lz1, yE, yR, roofCl, gableCl, alongX, underCl) {
    roofLocal(gb, h.x, h.z, rotY, lx0, lx1, lz0, lz1, yE, yR, roofCl, gableCl, alongX, underCl);
  }
  var w = h.w, d = h.d, hw = w / 2, hd = d / 2;
  var roofCl = ROOFS[h.roof] || P.roofRed;
  var roofDk = shade(roofCl, 0.78);
  var wall = idx % 3 === 0 ? P.wood : (idx % 3 === 1 ? P.bamboo : P.woodL);

  /* core room (ground): wood base + woven bamboo upper band */
  var cw = Math.max(3.6, w - 2.8), cd = Math.max(3.6, d - 2.8), chw = cw / 2, chd = cd / 2;
  B(0, 0.08, 0, cw, 0.92, cd, P.wood);
  B(0, 1.0, 0, cw, 1.32, cd, wall);
  B(0, 2.32, 0, cw + 0.16, 0.14, cd + 0.16, P.woodD);
  /* corner posts (ground → roof) */
  var postX = hw - 0.35, postZ = hd - 0.35;
  var corners = [[-postX, -postZ], [postX, -postZ], [postX, postZ], [-postX, postZ]];
  for (var i = 0; i < 4; i++) B(corners[i][0], 0, corners[i][1], 0.26, 4.92, 0.26, P.woodD);
  /* mid posts along sides */
  B(0, 0, -postZ, 0.22, 4.92, 0.22, P.woodD);
  B(-postX, 0, 0, 0.22, 4.92, 0.22, P.woodD);
  B(postX, 0, 0, 0.22, 4.92, 0.22, P.woodD);
  /* floor slab + front veranda */
  B(0, 2.44, 0.75, w + 0.5, 0.2, d + 1.6, P.woodL);
  /* veranda posts */
  B(-hw + 0.15, 0, hd + 1.55, 0.2, 3.4, 0.2, P.woodD);
  B(hw - 0.15, 0, hd + 1.55, 0.2, 3.4, 0.2, P.woodD);
  B(0, 0, hd + 1.55, 0.18, 3.4, 0.18, P.woodD);
  /* veranda railing */
  B(0, 3.25, hd + 1.55, w - 0.3, 0.1, 0.1, P.woodD);
  for (var rj = -2; rj <= 2; rj++) {
    if (rj === 0) continue;
    B(rj * (hw - 0.3) / 2.4, 2.64, hd + 1.55, 0.09, 0.7, 0.09, P.woodD);
  }
  /* stairs: 4 steps from ground to floor at the front */
  for (var st = 0; st < 4; st++) {
    var topY = 2.35 - st * 0.56;
    B(0, 0, hd + 1.7 + st * 0.38 + 0.19, 1.7, topY, 0.38, P.woodLL);
  }
  /* upper storey walls (living area) */
  B(0, 2.64, 0.05, w - 0.7, 2.35, d - 0.7, idx % 2 ? P.woodL : P.bambooD);
  B(0, 3.25, 0.05, w - 0.62, 0.12, d - 0.62, P.woodD);   /* waist band */
  B(0, 4.96, 0.05, w - 0.55, 0.16, d - 0.55, P.woodD);   /* top plate */
  /* front door + windows (upper) */
  B(0, 2.7, hd - 0.32, 0.92, 1.85, 0.08, P.woodD);
  B(-hw * 0.55, 3.45, hd - 0.32, 0.7, 0.7, 0.08, P.glass);
  B(hw * 0.55, 3.45, hd - 0.32, 0.7, 0.7, 0.08, P.glass);
  /* side windows */
  B(hw - 0.33, 3.45, 0.05, 0.08, 0.7, 0.9, P.glass);
  B(-hw + 0.33, 3.45, 0.05, 0.08, 0.7, 0.9, P.glass);
  /* ground-floor door (front) */
  B(0, 0.08, chd + 0.03, 0.9, 1.7, 0.08, P.woodD);

  /* main roof (steep Khmer gable, ridge along X) */
  var ry = 5.0, ridge = ry + 3.1;
  RF(-hw - 1.0, hw + 1.0, -hd - 1.0, hd - 0.1, ry, ridge, roofCl, P.woodD, true, roofDk);
  /* roof ridge cap + finials (chofah-like horns) */
  B(0, ridge - 0.02, -0.05, w + 2.3, 0.2, 0.24, P.gold);
  var finL = bx(-hw - 1.0, 0), finR = bx(hw + 1.0, 0);
  gb.boxR(finL[0], ridge + 0.75, finL[1], 0.16, 1.3, 0.34, rotY + 0.5, P.gold);
  gb.boxR(finR[0], ridge + 0.75, finR[1], 0.16, 1.3, 0.34, rotY - 0.5, P.gold);
  /* tile rows hinted with darker strips on both slopes */
  for (var t = 1; t <= 3; t++) {
    var f = t / 4;
    var yl = ry + (ridge - ry) * f;
    var z0r = -hd - 1.0, z1r = hd - 0.1, zcr = (z0r + z1r) / 2;
    var zNorth = z0r + (zcr - z0r) * f;
    var zSouth = z1r - (z1r - zcr) * f;
    B(0, yl - 0.05, zNorth, w + 1.9, 0.09, 0.2, roofDk);
    B(0, yl - 0.05, zSouth, w + 1.9, 0.09, 0.2, roofDk);
  }
  /* veranda roof (lower, lean-to gable) */
  RF(-hw - 0.5, hw + 0.5, hd - 0.35, hd + 2.25, 3.45, 4.55, roofCl, P.woodD, true, roofDk);
  B(0, 4.55, hd + 0.95, w + 1.0, 0.14, 0.2, P.gold);
}

function addBrickHouse(gb, h, rotY, idx) {
  var cs = Math.cos(rotY), sn = Math.sin(rotY);
  function bx(lx, lz) { return [h.x + lx * cs + lz * sn, h.z - lx * sn + lz * cs]; }
  function B(lx, y, lz, sx, sy, sz, cl) {
    var p = bx(lx, lz);
    gb.boxR(p[0], y + sy / 2, p[1], sx, sy, sz, rotY, cl);
  }
  function RF(lx0, lx1, lz0, lz1, yE, yR, roofCl, gableCl, alongX, underCl) {
    roofLocal(gb, h.x, h.z, rotY, lx0, lx1, lz0, lz1, yE, yR, roofCl, gableCl, alongX, underCl);
  }
  var w = h.w, d = h.d, hw = w / 2, hd = d / 2;
  var wall = BRICK_WALLS[(idx * 7 + 3) % BRICK_WALLS.length];
  var roofCl = ROOFS[h.roof] || P.roofRed;
  var roofDk = shade(roofCl, 0.78);
  var trim = P.concrete;

  /* ground floor */
  B(0, 0, 0, w + 0.16, 0.55, d + 0.16, P.stoneD);     /* plinth */
  B(0, 0.55, 0, w, 2.45, d, wall);
  B(0, 2.98, 0, w + 0.34, 0.24, d + 0.34, trim);      /* slab band */
  /* corner pilasters */
  B(-hw + 0.14, 0.55, hd + 0.02, 0.3, 2.45, 0.08, trim);
  B(hw - 0.14, 0.55, hd + 0.02, 0.3, 2.45, 0.08, trim);
  /* door, windows (front) */
  B(0, 0.55, hd + 0.03, 1.1, 2.1, 0.08, P.woodD);
  B(0, 2.62, hd + 0.04, 1.5, 0.12, 0.1, trim);
  B(-hw + 1.9, 1.45, hd + 0.04, 1.0, 1.0, 0.08, P.glass);
  B(hw - 1.9, 1.45, hd + 0.04, 1.0, 1.0, 0.08, P.glass);
  B(-hw + 1.9, 1.45, hd + 0.06, 1.12, 0.1, 0.06, P.white);
  B(hw - 1.9, 1.45, hd + 0.06, 1.12, 0.1, 0.06, P.white);
  /* side windows */
  B(hw + 0.03, 1.45, 0, 0.08, 1.0, 1.2, P.glass);
  B(-hw - 0.03, 1.45, 0, 0.08, 1.0, 1.2, P.glass);
  B(0, 1.45, -hd - 0.03, 1.2, 1.0, 0.08, P.glass);

  /* upper floor set back, front balcony */
  B(0, 3.22, -0.4, w - 0.2, 2.45, d - 1.0, mixC(wall, P.white, 0.25));
  B(0, 3.22, 0.05, w - 0.2, 0.28, 0.16, P.woodD);     /* balcony floor edge */
  B(0, 3.22, hd - 0.25, w - 0.3, 0.16, d * 0.45, P.woodL); /* balcony deck */
  /* balcony railing */
  B(0, 4.18, hd - 0.1, w - 0.3, 0.1, 0.12, P.woodD);
  for (var j = -3; j <= 3; j++) B(j * (hw - 0.3) / 3.2, 3.38, hd - 0.1, 0.1, 0.82, 0.1, P.woodD);
  /* upper front door + windows */
  B(0, 3.3, 0.13, 0.95, 1.9, 0.08, P.woodD);
  B(-hw * 0.62, 3.9, 0.13, 0.8, 0.85, 0.08, P.glass);
  B(hw * 0.62, 3.9, 0.13, 0.8, 0.85, 0.08, P.glass);
  B(hw - 0.05, 3.9, -0.4, 0.08, 0.85, 1.0, P.glass);
  B(-hw + 0.05, 3.9, -0.4, 0.08, 0.85, 1.0, P.glass);
  B(0, 5.68, -0.4, w + 0.1, 0.18, d - 0.8, trim);

  /* roof */
  var ry = 5.78, ridge = ry + 2.7;
  RF(-hw - 0.9, hw + 0.9, -hd - 0.9, hd - 0.25, ry, ridge, roofCl, mixC(wall, P.woodD, 0.35), true, roofDk);
  B(0, ridge - 0.02, -0.62, w + 2.0, 0.2, 0.24, P.gold);
  var finL = bx(-hw - 0.9, -0.6), finR = bx(hw + 0.9, -0.6);
  gb.boxR(finL[0], ridge + 0.7, finL[1], 0.16, 1.25, 0.34, rotY + 0.5, P.gold);
  gb.boxR(finR[0], ridge + 0.7, finR[1], 0.16, 1.25, 0.34, rotY - 0.5, P.gold);
  for (var t = 1; t <= 2; t++) {
    var f = t / 3;
    var yl = ry + (ridge - ry) * f;
    var z0b = -hd - 0.9, z1b = hd - 0.25, zcb = (z0b + z1b) / 2;
    B(0, yl - 0.05, z0b + (zcb - z0b) * f, w + 1.7, 0.09, 0.2, roofDk);
    B(0, yl - 0.05, z1b - (z1b - zcb) * f, w + 1.7, 0.09, 0.2, roofDk);
  }
  /* small yard wall / gate posts at the front */
  B(-hw + 0.2, 0.3, hd + 0.9, 0.4, 0.8, 0.4, P.stoneD);
  B(hw - 0.2, 0.3, hd + 0.9, 0.4, 0.8, 0.4, P.stoneD);
}

/* ------------------------------------------------------ pagoda & props --- */

function addPagoda(gb, pg) {
  var rotY = pg.rot * Math.PI / 2;
  function bx(lx, lz) { return [pg.x + lx * Math.cos(rotY) + lz * Math.sin(rotY), pg.z - lx * Math.sin(rotY) + lz * Math.cos(rotY)]; }
  function B(lx, y, lz, sx, sy, sz, cl) { var p = bx(lx, lz); gb.boxR(p[0], y + sy / 2, p[1], sx, sy, sz, rotY, cl); }
  function RF(lx0, lx1, lz0, lz1, yE, yR, roofCl, gableCl, alongX, underCl) {
    roofLocal(gb, pg.x, pg.z, rotY, lx0, lx1, lz0, lz1, yE, yR, roofCl, gableCl, alongX, underCl);
  }
  var w = pg.w, d = pg.d, hw = w / 2, hd = d / 2;
  /* platform + steps */
  B(0, 0, 0, w + 3.4, 0.7, d + 3.4, P.stoneL);
  B(0, 0.0, hd + 1.6 + 0.8, 3.6, 0.36, 1.6, P.stoneL);
  B(0, 0.0, hd + 1.6 + 0.4, 3.6, 0.70, 0.8, P.stone);
  /* walls */
  B(0, 0.7, 0, w, 4.2, d, P.pagodaWall);
  B(0, 0.7, 0, w + 0.12, 0.5, d + 0.12, P.stoneD);      /* base band */
  B(0, 4.35, 0, w + 0.3, 0.3, d + 0.3, P.goldD);        /* eave band */
  /* front gable + door + gold columns */
  B(0, 0.7, hd + 0.04, 1.7, 2.7, 0.1, P.woodD);
  B(0, 3.45, hd + 0.05, 2.5, 0.35, 0.12, P.gold);
  B(-hw + 0.15, 0.7, hd + 0.07, 0.36, 4.1, 0.14, P.gold);
  B(hw - 0.15, 0.7, hd + 0.07, 0.36, 4.1, 0.14, P.gold);
  /* side windows with gold frames */
  for (var s = -1; s <= 1; s += 2) {
    for (var k = -1; k <= 1; k++) {
      B(s * (hw + 0.03), 1.9, k * d * 0.28, 0.08, 1.5, 1.1, P.gold);
      B(s * (hw + 0.07), 2.02, k * d * 0.28, 0.06, 1.25, 0.86, P.woodD);
    }
  }
  /* roof tier 1 (ridge runs along Z → gable faces front) */
  var r1e = 4.65, r1r = 8.2;
  RF(-hw - 1.4, hw + 1.4, -hd - 1.4, hd + 1.4, r1e, r1r, P.pagodaRoof, P.gold, false, P.pagodaRoofD);
  /* gold eave trim + finials on the front/back gables */
  B(0, r1e - 0.05, hd + 1.4, w + 2.8, 0.16, 0.2, P.gold);
  B(0, r1e - 0.05, -hd - 1.4, w + 2.8, 0.16, 0.2, P.gold);
  var f1 = bx(0, hd + 1.45), f2 = bx(0, -hd - 1.45);
  gb.boxR(f1[0], r1r + 0.8, f1[1], 0.2, 1.5, 0.4, rotY, P.gold);
  gb.boxR(f2[0], r1r + 0.8, f2[1], 0.2, 1.5, 0.4, rotY, P.gold);
  /* clerestory */
  B(0, 7.4, 0, w - 4.2, 1.5, d - 5.5, P.pagodaWall);
  B(0, 8.8, 0, w - 3.8, 0.24, d - 5.1, P.goldD);
  /* roof tier 2 */
  var r2e = 9.0, r2r = 11.8;
  RF(-(hw - 1.4), hw - 1.4, -(hd - 2.0), hd - 2.0, r2e, r2r, P.pagodaRoof, P.gold, false, P.pagodaRoofD);
  /* spire */
  B(0, r2r - 0.1, 0, 1.2, 1.0, 1.2, P.gold);
  B(0, r2r + 0.9, 0, 0.7, 1.4, 0.7, P.goldD);
  var sp = bx(0, 0);
  gb.cyl(sp[0], r2r + 2.2, sp[1], 0.42, 0.02, 2.4, 6, P.gold, null, false);
  /* boundary wall posts with lotus buds */
  for (var q = -1; q <= 1; q += 2) {
    var pp = bx(q * (hw + 1.3), hd + 1.3);
    gb.boxC(pp[0], 1.5, pp[1], 0.7, 3.0, 0.7, P.pagodaWall);
    gb.boxC(pp[0], 3.15, pp[1], 0.95, 0.3, 0.95, P.goldD);
    gb.pyramid(pp[0], 3.3, pp[1], 0.5, 1.3, P.gold);
  }
}

function addStall(gb, st) {
  var rotY = st.rot * Math.PI / 2;
  var c = Math.cos(rotY), s = Math.sin(rotY);
  function bx(lx, lz) { return [st.x + lx * c + lz * s, st.z - lx * s + lz * c]; }
  function B(lx, y, lz, sx, sy, sz, cl) { var p = bx(lx, lz); gb.boxR(p[0], y + sy / 2, p[1], sx, sy, sz, rotY, cl); }
  var roofCl = st.color === 'blue' ? P.roofBlue : P.roofRed;
  /* posts */
  var corners = [[-1.9, -1.3], [1.9, -1.3], [1.9, 1.3], [-1.9, 1.3]];
  for (var i = 0; i < 4; i++) B(corners[i][0], 0, corners[i][1], 0.14, 2.4, 0.14, P.woodD);
  /* table + goods */
  B(0, 0, 0, 3.0, 0.92, 1.2, P.woodL);
  B(0, 0.92, 0, 3.1, 0.08, 1.3, P.woodD);
  var goods = [P.paddyY, P.roofRed, P.mint, P.gold, C(0xe07a3c), P.white];
  for (var g = 0; g < 6; g++) B(-1.2 + g * 0.48, 1.0, (g % 2 ? 0.22 : -0.2), 0.36, 0.22, 0.36, goods[g]);
  /* canopy */
  roofLocal(gb, st.x, st.z, rotY, -2.3, 2.3, -1.7, 1.7, 2.45, 3.25, roofCl, roofCl, true, shade(roofCl, 0.75));
  B(0, 3.22, -0.02, 4.7, 0.14, 0.16, P.gold);
}

function addCrate(gb, cr) {
  var s = cr.s, hs = s / 2, rot = cr.rot || 0;
  if (cr.market) {
    /* market tower: two stacked crates + barrels */
    gb.boxR(cr.x, 0.8, cr.z, s, 1.6, s, rot, P.woodL);
    gb.boxR(cr.x, 1.72, cr.z, s * 0.72, 0.24, s * 0.72, rot, P.woodD);
    gb.boxR(cr.x + 1.2, 0.5, cr.z + 0.3, 0.9, 1.0, 0.9, 0, P.wood);
    return;
  }
  gb.boxR(cr.x, hs, cr.z, s, s, s, rot, P.woodL);
  /* edge beams */
  gb.boxR(cr.x, hs, cr.z, s + 0.06, 0.16, s + 0.06, rot, P.woodD);
  gb.boxR(cr.x, 0.08, cr.z, s + 0.05, 0.12, s + 0.05, rot, P.woodD);
  gb.boxR(cr.x, s - 0.08, cr.z, s + 0.05, 0.14, s + 0.05, rot, P.woodD);
}

function addHaystack(gb, h) {
  gb.cyl(h.x, 0, h.z, 1.25, 1.1, 1.5, 8, P.straw, P.hay, true);
  gb.pyramid(h.x, 1.5, h.z, 1.15, 1.1, P.hay);
}

function addRock(gb, r) {
  gb.blob(r.x, r.s * 0.45, r.z, r.s, r.s * 0.72, r.s * 0.85, P.rock, 5, 3);
  gb.blob(r.x + r.s * 0.55, r.s * 0.3, r.z - r.s * 0.3, r.s * 0.6, r.s * 0.45, r.s * 0.55, P.rockD, 5, 3);
}

function addBoat(gb, b) {
  var rotY = b.rot || 0;
  gb.boxR(b.x, 0.22, b.z, 1.5, 0.42, 4.4, rotY, P.wood);
  gb.boxR(b.x, 0.44, b.z, 1.1, 0.14, 3.8, rotY, P.woodD);
  gb.boxR(b.x, 0.5, b.z + 0.2, 1.6, 0.1, 0.5, rotY, P.woodL);
  gb.boxR(b.x + 0.35, 0.95, b.z - 0.9, 0.08, 1.4, 0.08, rotY, P.woodD);
  gb.boxR(b.x + 0.35, 1.5, b.z - 0.65, 0.06, 0.5, 0.7, rotY, P.white);
}

function addFlag(gb, f) {
  var h = f.h || 8, x = f.x, z = f.z;
  gb.cyl(x, 0, z, 0.09, 0.06, h, 5, P.woodD, null, false);
  gb.boxC(x, h + 0.12, z, 0.34, 0.26, 0.34, P.gold);
  var fy0 = h - 1.7, fy1 = h - 0.55, fx0 = x + 0.1, fx1 = x + 1.85;
  /* three stripes: blue, red, blue (double-sided) */
  gb.quad2([fx0, fy1 - 0.38, z], [fx1, fy1 - 0.38, z], [fx1, fy0 + 0.38, z], [fx0, fy0 + 0.38, z], P.flagB);
  gb.quad2([fx0, fy1, z], [fx1, fy1, z], [fx1, fy1 - 0.38, z], [fx0, fy1 - 0.38, z], P.flagB);
  gb.quad2([fx0, fy0 + 0.76, z], [fx1, fy0 + 0.76, z], [fx1, fy0 + 0.38, z], [fx0, fy0 + 0.38, z], P.flagB);
  gb.quad2([fx0, fy1 - 0.38, z], [fx1, fy1 - 0.38, z], [fx1, fy0 + 0.76, z], [fx0, fy0 + 0.76, z], P.flagR);
  /* white Angkor silhouette (three little towers) */
  var cx = fx0 + 0.8, cy = (fy0 + fy1) / 2;
  gb.quad2([cx - 0.34, cy - 0.16, z + 0.012], [cx + 0.34, cy - 0.16, z + 0.012], [cx + 0.34, cy + 0.06, z + 0.012], [cx - 0.34, cy + 0.06, z + 0.012], P.white);
  gb.quad2([cx - 0.07, cy + 0.04, z + 0.012], [cx + 0.07, cy + 0.04, z + 0.012], [cx + 0.02, cy + 0.26, z + 0.012], [cx - 0.02, cy + 0.26, z + 0.012], P.white);
  gb.quad2([cx - 0.28, cy + 0.04, z + 0.012], [cx - 0.17, cy + 0.04, z + 0.012], [cx - 0.2, cy + 0.19, z + 0.012], [cx - 0.25, cy + 0.19, z + 0.012], P.white);
  gb.quad2([cx + 0.17, cy + 0.04, z + 0.012], [cx + 0.28, cy + 0.04, z + 0.012], [cx + 0.25, cy + 0.19, z + 0.012], [cx + 0.2, cy + 0.19, z + 0.012], P.white);
}

/* -------------------------------------------------------------- temple --- */

function addTemple(gb, t) {
  var i, j;
  /* tiers with moldings */
  for (i = 0; i < t.tiers.length; i++) {
    var tr = t.tiers[i], h = tr.half * 2, y0 = tr.y0, y1 = tr.y0 + tr.h;
    var baseCl = i % 2 ? P.stone : mixC(P.stone, P.stoneD, 0.25);
    gb.box(tr.x0 !== undefined ? tr.x0 : -tr.half, y0, -tr.half, tr.half, y1, tr.half, baseCl);
    /* cornice */
    gb.box(-tr.half - 0.35, y1 - 0.32, -tr.half - 0.35, tr.half + 0.35, y1, tr.half + 0.35, P.stoneL);
    /* moss band */
    gb.box(-tr.half - 0.05, y0, -tr.half - 0.05, tr.half + 0.05, y0 + 0.28, tr.half + 0.05, P.moss);
    /* stairs on all 4 sides (visual) */
    var steps = 4, run = 1.1;
    for (j = 0; j < steps; j++) {
      var sy = y1 - (j + 1) * (tr.h / steps) + 0.02, off = tr.half + (j + 1) * run * 0.5 - run * 0.25;
      gb.box(-4, sy - 0.05, off - run * 0.5, 4, sy, off + run * 0.5, P.stoneL);
      gb.box(-4, sy - 0.05, -off - run * 0.5, 4, sy, -off + run * 0.5, P.stoneL);
      gb.box(off - run * 0.5, sy - 0.05, -4, off + run * 0.5, sy, 4, P.stoneL);
      gb.box(-off - run * 0.5, sy - 0.05, -4, -off + run * 0.5, sy, 4, P.stoneL);
    }
  }
  var topY = t.tiers[2].y0 + t.tiers[2].h;
  /* towers */
  for (i = 0; i < t.towers.length; i++) {
    var tw = t.towers[i];
    addTower(gb, tw.x, topY, tw.z, tw.base, tw.h);
  }
  /* galleries with roofs and columns */
  var gh = t.galH;
  for (i = 0; i < t.galleries.length; i++) {
    var g = t.galleries[i];
    var alongX = (g.x1 - g.x0) > (g.z1 - g.z0);
    gb.box(g.x0, 0, g.z0, g.x1, gh, g.z1, P.stone);
    gb.box(g.x0 - 0.1, 0, g.z0 - 0.1, g.x1 + 0.1, 0.5, g.z1 + 0.1, P.stoneD);
    gb.box(g.x0 - 0.2, gh - 0.3, g.z0 - 0.2, g.x1 + 0.2, gh, g.z1 + 0.2, P.stoneL);
    /* roof */
    if (alongX) {
      gableRoof(gb, g.x0 - 0.4, g.x1 + 0.4, g.z0 - 0.45, g.z1 + 0.45, gh, gh + 1.7, P.roofStone, mixC(P.stone, P.stoneD, 0.4), true, P.stoneD);
      gb.box(g.x0 - 0.4, gh + 1.68, (g.z0 + g.z1) / 2 - 0.12, g.x1 + 0.4, gh + 1.9, (g.z0 + g.z1) / 2 + 0.12, P.stoneL);
      var ncol = Math.floor((g.x1 - g.x0) / 2.6);
      for (j = 0; j <= ncol; j++) {
        var cx = g.x0 + 0.3 + (g.x1 - g.x0 - 0.6) * j / Math.max(1, ncol);
        gb.boxC(cx, gh * 0.5, g.z0 - 0.35, 0.42, gh, 0.42, P.stoneL);
        gb.boxC(cx, gh * 0.5, g.z1 + 0.35, 0.42, gh, 0.42, P.stoneL);
      }
    } else {
      gableRoof(gb, g.x0 - 0.45, g.x1 + 0.45, g.z0 - 0.4, g.z1 + 0.4, gh, gh + 1.7, P.roofStone, mixC(P.stone, P.stoneD, 0.4), false, P.stoneD);
      gb.box((g.x0 + g.x1) / 2 - 0.12, gh + 1.68, g.z0 - 0.4, (g.x0 + g.x1) / 2 + 0.12, gh + 1.9, g.z1 + 0.4, P.stoneL);
      var ncol2 = Math.floor((g.z1 - g.z0) / 2.6);
      for (j = 0; j <= ncol2; j++) {
        var cz = g.z0 + 0.3 + (g.z1 - g.z0 - 0.6) * j / Math.max(1, ncol2);
        gb.boxC(g.x0 - 0.35, gh * 0.5, cz, 0.42, gh, 0.42, P.stoneL);
        gb.boxC(g.x1 + 0.35, gh * 0.5, cz, 0.42, gh, 0.42, P.stoneL);
      }
    }
  }
  /* corner lotus turrets on the gallery corners */
  var cg = [[-36, -36], [36, -36], [36, 36], [-36, 36]];
  for (i = 0; i < 4; i++) addTowerSmall(gb, cg[i][0], 0, cg[i][1], 3.2, 8.2);

  /* libraries */
  for (i = 0; i < t.libs.length; i++) {
    var lib = t.libs[i];
    var x0l = lib.x - lib.w / 2, x1l = lib.x + lib.w / 2, z0l = lib.z - lib.d / 2, z1l = lib.z + lib.d / 2;
    gb.box(x0l, 0, z0l, x1l, 4.4, z1l, P.stone);
    gb.box(x0l - 0.2, 0, z0l - 0.2, x1l + 0.2, 0.5, z1l + 0.2, P.stoneD);
    gb.box(x0l - 0.25, 4.15, z0l - 0.25, x1l + 0.25, 4.45, z1l + 0.25, P.stoneL);
    gableRoof(gb, x0l - 0.6, x1l + 0.6, z0l - 0.6, z1l + 0.6, 4.45, 6.3, P.roofStone, P.stoneD, true, P.stoneD);
    /* door niche on the front face (toward the causeway: +z for z<0 lib, -z for z>0 lib) */
    var dz = lib.z < 0 ? z1l + 0.03 : z0l - 0.03;
    gb.box(lib.x - 0.8, 0.2, dz - 0.03, lib.x + 0.8, 3.0, dz + 0.03, P.stoneD);
    gb.box(lib.x - 0.16, 3.0, dz - 0.03, lib.x + 0.16, 4.2, dz + 0.03, P.moss);
  }

  /* naga balustrade along the causeway */
  for (i = 0; i < 10; i++) {
    var bx = 39 + i * 4.4;
    for (var s = -1; s <= 1; s += 2) {
      gb.boxC(bx, 0.45, s * 4.0, 0.34, 0.9, 0.34, P.stoneL);
      gb.pyramid(bx, 0.9, s * 4.0, 0.16, 0.35, P.stoneL);
    }
  }
  /* naga heads at both ends */
  for (i = 0; i < 2; i++) {
    var hx = i ? 82 : 37.5;
    for (var s2 = -1; s2 <= 1; s2 += 2) {
      gb.boxC(hx, 0.7, s2 * 4.0, 0.6, 1.2, 0.6, P.stoneL);
      gb.boxC(hx, 1.55, s2 * 4.0, 0.5, 0.6, 1.25, P.stone);
      gb.pyramid(hx, 1.85, s2 * 4.0 + 0.3, 0.42, 0.7, P.gold);
    }
  }
}

function addTower(gb, cx, y0, cz, base, h) {
  var tiers = 5, y = y0, b = base;
  for (var i = 0; i < tiers; i++) {
    var th = (h / tiers) * (1 - i * 0.05);
    var w = b * (1 - i * 0.145);
    gb.boxC(cx, y + th / 2, cz, w, th, w, i % 2 ? mixC(P.stone, P.moss, 0.22) : P.stone);
    gb.boxC(cx, y + th - 0.12, cz, w + 0.5, 0.3, w + 0.5, P.stoneL);
    /* false door niches on 4 sides */
    if (i < 3) {
      var nh = th * 0.55, ny = y + th * 0.42;
      gb.boxC(cx, ny, cz + w / 2 + 0.04, w * 0.3, nh, 0.1, P.stoneD);
      gb.boxC(cx, ny, cz - w / 2 - 0.04, w * 0.3, nh, 0.1, P.stoneD);
      gb.boxC(cx + w / 2 + 0.04, ny, cz, 0.1, nh, w * 0.3, P.stoneD);
      gb.boxC(cx - w / 2 - 0.04, ny, cz, 0.1, nh, w * 0.3, P.stoneD);
    }
    y += th; b = w;
  }
  /* lotus-bud tip */
  gb.boxC(cx, y + 0.3, cz, b * 0.95, 0.6, b * 0.95, P.stoneL);
  gb.blob(cx, y + 1.0, cz, b * 0.5, 1.0, b * 0.5, P.stoneL, 6, 3);
  gb.cyl(cx, y + 1.7, cz, b * 0.28, 0.02, b * 0.95, 6, P.gold, null, false);
  gb.blob(cx, y + 1.9, cz, 0.28, 0.28, 0.28, P.gold, 5, 3);
}

function addTowerSmall(gb, cx, y0, cz, base, h) {
  addTower(gb, cx, y0, cz, base, h);
}

/* ---------------------------------------------------------------- trees --- */

function addTree(gb, t) {
  var s = t.s || 1, x = t.x, z = t.z;
  if (t.type === 'sugar') {
    var th = 12.5 * s;
    gb.cyl(x, 0, z, 0.30 * s, 0.2 * s, th, 6, P.trunk, null, false);
    gb.cyl(x, th - 0.4, z, 0.2 * s, 0.34 * s, 0.8, 6, P.trunkL, P.trunkL, true);
    /* fruit cluster */
    gb.blob(x + 0.35 * s, th - 0.15, z + 0.2 * s, 0.55 * s, 0.6 * s, 0.55 * s, C(0x3a2a1a), 5, 3);
    gb.blob(x - 0.3 * s, th - 0.1, z - 0.25 * s, 0.5 * s, 0.55 * s, 0.5 * s, C(0x46321e), 5, 3);
    /* fan crown: 9 fronds */
    for (var i = 0; i < 9; i++) {
      var a = i / 9 * Math.PI * 2 + x * 0.3;
      var dx = Math.cos(a), dz = Math.sin(a);
      gb.leaf(x, th + 0.35, z, dx, dz, (2.6 + (i % 2) * 0.5) * s, 1.7 * s, 0.72 * s, i % 2 ? P.palm : P.palmL);
    }
    gb.blob(x, th + 0.55, z, 1.0 * s, 0.55 * s, 1.0 * s, P.palm, 6, 3);
  } else if (t.type === 'coconut') {
    var hh = 6.8 * s, lean = 0.9 * s * (x > 0 ? 1 : -1);
    for (var k = 0; k < 3; k++) {
      var f0 = k / 3, f1 = (k + 1) / 3;
      gb.cyl(x + lean * f0 * f0 + lean * 0.1, hh * f0, z + lean * 0.2 * f0, 0.24 * s, 0.2 * s, hh / 3 + 0.05, 6, mixC(P.trunk, P.trunkL, k * 0.4), null, false);
    }
    var tx = x + lean * 1.1, tz = z + lean * 0.2;
    for (var m = 0; m < 8; m++) {
      var b = m / 8 * Math.PI * 2 + z * 0.2;
      gb.leaf(tx, hh + 0.1, tz, Math.cos(b), Math.sin(b), 3.2 * s, 1.9 * s, 0.62 * s, m % 2 ? P.palm : P.palmL);
    }
    gb.blob(tx + 0.2, hh - 0.25, tz + 0.1, 0.36 * s, 0.4 * s, 0.36 * s, C(0x5a4024), 5, 3);
    gb.blob(tx - 0.25, hh - 0.2, tz - 0.15, 0.32 * s, 0.36 * s, 0.32 * s, C(0x5a4024), 5, 3);
  } else if (t.type === 'bamboo') {
    for (var b2 = 0; b2 < 6; b2++) {
      var ang = b2 * 1.05 + x;
      var bx2 = x + Math.cos(ang) * (0.35 + (b2 % 2) * 0.3), bz2 = z + Math.sin(ang) * (0.35 + (b2 % 2) * 0.3);
      var bh = (5.5 + (b2 % 3) * 1.1) * s;
      gb.cyl(bx2, 0, bz2, 0.09, 0.055, bh, 5, b2 % 2 ? P.bambooLeaf : C(0x86a24a), null, false);
    }
    gb.blob(x, 6.2 * s, z, 2.3 * s, 1.5 * s, 2.3 * s, P.bambooLeaf, 6, 3);
    gb.blob(x + 0.9 * s, 5.2 * s, z - 0.5 * s, 1.5 * s, 1.1 * s, 1.5 * s, P.leaf2, 6, 3);
  } else if (t.type === 'banana') {
    gb.cyl(x, 0, z, 0.17 * s, 0.11 * s, 1.5 * s, 6, C(0x8a9a4a), null, false);
    for (var q = 0; q < 5; q++) {
      var ba = q / 5 * Math.PI * 2 + x;
      gb.leaf(x, 1.5 * s, z, Math.cos(ba), Math.sin(ba), 2.1 * s, 0.55 * s, 0.5 * s, P.banana);
    }
  } else {
    /* shade tree (mango / banyan) */
    gb.cyl(x, 0, z, 0.36 * s, 0.24 * s, 2.8 * s, 6, P.trunk, null, false);
    gb.cyl(x + 0.3 * s, 2.2 * s, z, 0.18 * s, 0.12 * s, 1.3 * s, 5, P.trunk, null, false);
    gb.blob(x, 4.0 * s, z, 2.35 * s, 1.55 * s, 2.35 * s, P.leaf1, 6, 4);
    gb.blob(x + 1.3 * s, 3.5 * s, z + 0.5 * s, 1.6 * s, 1.2 * s, 1.6 * s, P.leaf2, 6, 3);
    gb.blob(x - 1.1 * s, 3.7 * s, z - 0.7 * s, 1.55 * s, 1.15 * s, 1.55 * s, P.leaf3, 6, 3);
    gb.blob(x + 0.2 * s, 5.1 * s, z - 0.3 * s, 1.35 * s, 0.95 * s, 1.35 * s, P.leaf2, 6, 3);
  }
}

/* --------------------------------------------------------- gun geometry -- */

export function makeGunGeometry(kind) {
  var g = new GB();
  var metal = C(0x33373d), metalL = C(0x565c66), wood = C(0x8a5a33), woodD = C(0x5f3d22), black = C(0x1d2024);
  /* barrel points toward -Y in hand space */
  if (kind === 'pistol') {
    g.box(-0.032, -0.34, -0.03, 0.032, -0.04, 0.035, metal);
    g.box(-0.036, -0.34, 0.035, 0.036, -0.2, 0.05, metalL);
    g.box(-0.028, -0.06, -0.02, 0.028, 0.10, 0.055, woodD);
    g.box(-0.02, -0.02, 0.035, 0.02, 0.04, 0.075, black);
  } else if (kind === 'smg') {
    g.box(-0.03, -0.52, -0.03, 0.03, -0.02, 0.035, metal);
    g.box(-0.04, -0.52, -0.045, 0.04, -0.28, 0.05, metalL);
    g.box(-0.022, -0.30, 0.035, 0.022, -0.08, 0.12, black);   /* magazine */
    g.box(-0.025, -0.06, -0.02, 0.025, 0.10, 0.05, woodD);
    g.box(-0.02, 0.08, -0.02, 0.02, 0.24, 0.02, metal);       /* stock wire */
    g.box(-0.02, 0.22, -0.04, 0.02, 0.27, 0.05, metal);
  } else if (kind === 'shotgun') {
    g.box(-0.055, -0.95, -0.015, -0.005, -0.02, 0.03, metal);
    g.box(0.005, -0.95, -0.015, 0.055, -0.02, 0.03, metal);
    g.box(-0.06, -0.6, -0.03, 0.06, -0.36, 0.04, wood);       /* pump */
    g.box(-0.035, -0.1, -0.025, 0.035, 0.12, 0.04, woodD);    /* grip */
    g.box(-0.04, 0.08, -0.03, 0.04, 0.36, 0.035, wood);       /* stock */
    g.box(-0.06, -0.32, -0.02, 0.06, -0.06, 0.035, metalL);   /* receiver */
  } else if (kind === 'rifle') {
    g.box(-0.028, -0.98, -0.03, 0.028, -0.05, 0.03, metal);
    g.box(-0.04, -0.66, -0.045, 0.04, -0.40, 0.045, wood);    /* handguard */
    g.box(-0.045, -0.22, -0.04, 0.045, -0.02, 0.045, metalL);
    g.box(-0.026, -0.30, 0.03, 0.026, -0.05, 0.13, C(0x4a3624)); /* curved mag (box) */
    g.box(-0.026, -0.06, -0.03, 0.026, 0.10, 0.04, woodD);
    g.box(-0.034, 0.08, -0.035, 0.034, 0.34, 0.03, wood);     /* stock */
    g.box(-0.012, -1.0, -0.015, 0.012, -0.88, 0.012, black);  /* muzzle */
    g.box(-0.012, -0.96, 0.03, 0.012, -0.78, 0.05, metalL);   /* gas tube */
  } else {
    /* sniper */
    g.box(-0.022, -1.15, -0.03, 0.022, -0.06, 0.025, metal);
    g.box(-0.036, -0.3, -0.04, 0.036, -0.05, 0.04, woodD);
    g.box(-0.03, 0.06, -0.035, 0.03, 0.38, 0.03, wood);
    g.box(-0.035, -0.86, -0.04, 0.035, -0.62, 0.045, C(0x3d4a3a)); /* fore-end */
    g.box(-0.045, -0.26, 0.045, 0.045, -0.06, 0.10, black);    /* scope body */
    g.box(-0.06, -0.31, 0.045, 0.06, -0.25, 0.10, black);
    g.box(-0.06, -0.07, 0.045, 0.06, -0.02, 0.10, black);
    g.box(-0.01, -0.22, 0.02, 0.01, -0.12, 0.05, metalL);
    g.box(-0.03, -0.12, 0.03, 0.03, -0.04, 0.105, metalL);
  }
  return gbToGeometry(g);
}

export var GUN_LENGTH = { pistol: 0.34, smg: 0.52, shotgun: 0.95, rifle: 1.0, sniper: 1.15 };

/* ------------------------------------------------------------- minimap --- */

export function makeMiniMapBase(map, size, withLabels) {
  var cv = document.createElement('canvas');
  cv.width = size; cv.height = size;
  var ctx = cv.getContext('2d');
  var R = BOUND_R + 14, S = size / (R * 2);
  function mx(x) { return (x + R) * S; }
  function mz(z) { return (z + R) * S; }
  ctx.fillStyle = '#3d5a33';
  ctx.fillRect(0, 0, size, size);
  /* playable disc */
  ctx.save();
  ctx.beginPath(); ctx.arc(mx(0), mz(0), BOUND_R * S, 0, Math.PI * 2); ctx.clip();
  ctx.fillStyle = '#5d8c47'; ctx.fillRect(0, 0, size, size);
  /* rice paddies */
  for (var i = 0; i < map.paddies.length; i++) {
    var pd = map.paddies[i];
    ctx.fillStyle = pd.kind === 'gold' ? '#cdb65a' : '#88b35a';
    ctx.fillRect(mx(pd.x - pd.w / 2), mz(pd.z - pd.d / 2), pd.w * S, pd.d * S);
    ctx.strokeStyle = '#7a6238'; ctx.lineWidth = 1;
    ctx.strokeRect(mx(pd.x - pd.w / 2), mz(pd.z - pd.d / 2), pd.w * S, pd.d * S);
  }
  /* river */
  ctx.strokeStyle = '#2f97b5'; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.lineWidth = RIVER_HW * 2 * S;
  ctx.beginPath();
  for (i = 0; i < map.river.length; i++) { if (i === 0) ctx.moveTo(mx(map.river[i][0]), mz(map.river[i][1])); else ctx.lineTo(mx(map.river[i][0]), mz(map.river[i][1])); }
  ctx.stroke();
  for (i = 0; i < map.ponds.length; i++) {
    var po = map.ponds[i];
    ctx.fillStyle = '#2f97b5';
    ctx.beginPath(); ctx.ellipse(mx(po.x), mz(po.z), po.rx * S, po.rz * S, 0, 0, Math.PI * 2); ctx.fill();
  }
  /* roads */
  for (i = 0; i < map.roads.length; i++) {
    var rd = map.roads[i];
    ctx.strokeStyle = rd.type === 'stone' ? '#cfc0a0' : '#b89a6a'; ctx.lineWidth = Math.max(1.2, rd.w * S * 0.8);
    ctx.beginPath(); ctx.moveTo(mx(rd.x1), mz(rd.z1)); ctx.lineTo(mx(rd.x2), mz(rd.z2)); ctx.stroke();
  }
  /* bridges */
  for (i = 0; i < map.bridges.length; i++) {
    var br = map.bridges[i];
    ctx.fillStyle = '#8a5a33';
    ctx.fillRect(mx(br.x0), mz(br.z0), (br.x1 - br.x0) * S, (br.z1 - br.z0) * S);
  }
  /* houses */
  for (i = 0; i < map.houses.length; i++) {
    var h = map.houses[i];
    ctx.save();
    ctx.translate(mx(h.x), mz(h.z));
    ctx.rotate(h.rot * Math.PI / 2);
    ctx.fillStyle = h.roof === 'blue' ? '#3f6fae' : (h.roof === 'brown' ? '#9a8248' : '#c0512f');
    ctx.fillRect(-h.w / 2 * S, -h.d / 2 * S, h.w * S, h.d * S);
    ctx.restore();
  }
  /* temple */
  var tp = map.temple;
  var tcols = ['#a89a80', '#b8a98c', '#c6b696'];
  for (i = 0; i < tp.tiers.length; i++) {
    ctx.fillStyle = tcols[i];
    var hf = tp.tiers[i].half;
    ctx.fillRect(mx(-hf), mz(-hf), hf * 2 * S, hf * 2 * S);
  }
  ctx.strokeStyle = '#d8c9a8'; ctx.lineWidth = 2;
  ctx.strokeRect(mx(-36), mz(-36), 72 * S, 72 * S);
  ctx.fillStyle = '#e6b84a';
  for (i = 0; i < tp.towers.length; i++) { ctx.beginPath(); ctx.arc(mx(tp.towers[i].x), mz(tp.towers[i].z), 1.6, 0, Math.PI * 2); ctx.fill(); }
  /* pagoda, stalls */
  for (i = 0; i < map.pagodas.length; i++) {
    var pg = map.pagodas[i];
    ctx.fillStyle = '#f5efe0';
    var pf = (pg.rot & 1) ? pg.d : pg.w, pd2 = (pg.rot & 1) ? pg.w : pg.d;
    ctx.fillRect(mx(pg.x - pf / 2), mz(pg.z - pd2 / 2), pf * S, pd2 * S);
    ctx.fillStyle = '#b8372a';
    ctx.fillRect(mx(pg.x - pf / 2), mz(pg.z - pd2 / 2), pf * S, pd2 * S * 0.45);
  }
  for (i = 0; i < map.stalls.length; i++) {
    ctx.fillStyle = map.stalls[i].color === 'blue' ? '#3f6fae' : '#c0512f';
    ctx.fillRect(mx(map.stalls[i].x - 2), mz(map.stalls[i].z - 1.5), 4 * S, 3 * S);
  }
  /* trees (tiny dots, sampled) */
  ctx.fillStyle = 'rgba(30,70,30,0.55)';
  for (i = 0; i < map.trees.length; i += 2) {
    ctx.beginPath(); ctx.arc(mx(map.trees[i].x), mz(map.trees[i].z), 1.1, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
  /* area names */
  if (withLabels === false) return cv;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = 'bold 11px "Noto Sans Khmer","Khmer OS Battambang",sans-serif';
  for (i = 0; i < map.areas.length; i++) {
    var a = map.areas[i];
    var ty = mz(a.z) - (a.id === 'temple' ? -34 * S - 14 : 16);
    ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,0.65)';
    ctx.strokeText(a.name, mx(a.x), ty);
    ctx.fillStyle = '#fff3d9';
    ctx.fillText(a.name, mx(a.x), ty);
  }
  return cv;
}

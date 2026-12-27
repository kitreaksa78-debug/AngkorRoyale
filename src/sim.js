/*
 * sim.js — Angkor Royale battle-royale simulation (pure JS, deterministic, no DOM/THREE).
 * Runs in the browser and in Node (tools/simtest.mjs).
 */
import {
  buildMap, makeGrid, resolveCircle, groundInfo, clampToMap, losClear, rayBlockDist,
  landingNear, mulberry32, PLANE, TOTAL_ACTORS, dist2
} from './mapgen.js';

export var BTN = { DROP: 1, JUMP: 2, RELOAD: 4, HEAL: 8, SWAP: 16 };

export var WEAPONS = {
  pistol:  { id: 'pistol',  name: 'កាំភ្លើងខ្លី',      dmg: 17, interval: 0.22,  mag: 12, reload: 1.20, range: 42,  spread: 0.035, pellets: 1, ammo: 'light',  pref: 16, score: 1 },
  smg:     { id: 'smg',     name: 'កាំភ្លើងលឿន',       dmg: 11, interval: 0.075, mag: 30, reload: 1.60, range: 36,  spread: 0.055, pellets: 1, ammo: 'light',  pref: 18, score: 2 },
  shotgun: { id: 'shotgun', name: 'កាំភ្លើងបាញ់ផ្ទាត់', dmg: 10, interval: 0.85,  mag: 5,  reload: 2.10, range: 20,  spread: 0.110, pellets: 6, ammo: 'shell',  pref: 8,  score: 3 },
  rifle:   { id: 'rifle',   name: 'កាំភ្លើងវែង',       dmg: 21, interval: 0.115, mag: 30, reload: 1.90, range: 75,  spread: 0.035, pellets: 1, ammo: 'heavy',  pref: 32, score: 4 },
  sniper:  { id: 'sniper',  name: 'កាំភ្លើងឆ្ងាយ',      dmg: 65, interval: 1.25,  mag: 5,  reload: 2.30, range: 130, spread: 0.012, pellets: 1, ammo: 'sniper', pref: 55, score: 5 }
};
export var WEAPON_KEYS = ['pistol', 'smg', 'shotgun', 'rifle', 'sniper'];
export var AMMO_NAMES = { light: 'គ្រាប់ធម្មតា', heavy: 'គ្រាប់ធំ', shell: 'គ្រាប់ផ្ទាត់', sniper: 'គ្រាប់ឆ្ងាយ' };
export var AMMO_CAP = { light: 180, heavy: 180, shell: 60, sniper: 40 };
export var AMMO_GIFT = { light: 24, heavy: 30, shell: 10, sniper: 6 };
export var RARITY_MULT = [1, 1.15, 1.30];
export var RARITY_NAME = ['ធម្មតា', 'កម្រ', 'កម្រខ្លាំង'];
export var ZONE_PHASES = [
  { wait: 26, shrink: 22, r: 170, dps: 1.5 },
  { wait: 20, shrink: 20, r: 100, dps: 3 },
  { wait: 18, shrink: 16, r: 55, dps: 5 },
  { wait: 14, shrink: 13, r: 26, dps: 8 },
  { wait: 10, shrink: 12, r: 8, dps: 14 },
  { wait: 7, shrink: 10, r: 0.6, dps: 20 }
];
export var ZONE_R0 = 320;
export var NAMES = [
  'សុភា', 'ដារ៉ា', 'រតនា', 'ចន្ទ្រា', 'វីរៈ', 'មាលា', 'ស្រីណា', 'ពិសិដ្ឋ', 'ណារិន', 'កល្យាណ',
  'បុប្ផា', 'សុវណ្ណ', 'វណ្ណា', 'រស្មី', 'ជ័យ', 'គីម', 'លីដា', 'មីនា', 'សំបូរ', 'សុគន្ធ',
  'ដានី', 'ភារម្យ', 'សីហា', 'ច័ន្ទ', 'ពេជ្រ', 'នីតា', 'ស្រេង', 'មង្គល', 'បញ្ញា', 'អរុណ'
];
var BOT_R = 0.42;
var PLAYER_R = 0.42;

export function wrapAngle(d) {
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}
export function isTouchAssist(inp) { return !!(inp && inp.assist); }
export function weaponScore(w, rar) { return WEAPONS[w].score + rar * 0.6; }

/* ----------------------------------------------------------- factory ----- */

export function createSim(opts) {
  opts = opts || {};
  var baseMap = opts.map || buildMap(opts.mapSeed || 20261227);
  var grid = makeGrid(baseMap.colliders);
  var sim = {
    map: baseMap, grid: grid, events: [],
    step: 1 / 60, version: '1.0.0'
  };
  sim.reset = function (o) { resetSim(sim, o || {}); };
  sim.reset({ seed: opts.seed === undefined ? 1 : opts.seed, names: opts.names, humanCount: opts.humanCount });
  return sim;
}

function resetSim(sim, opts) {
  var seed = (opts.seed === undefined ? sim.seed || 1 : opts.seed) | 0;
  var humanCount = Math.max(1, Math.min(8, opts.humanCount || 1));
  var total = opts.total || TOTAL_ACTORS;
  sim.seed = seed;
  sim.rng = mulberry32(seed ^ 0x9e3779b9);
  sim.humanCount = humanCount;
  sim.tick = 0;
  sim.time = 0;
  sim.planeT = 0;
  sim.phase = 'plane';
  sim.over = false;
  sim.status = 'playing';
  sim.rank = 0;
  sim.events = [];
  sim.actors = [];
  sim.input = { wx: 0, wz: 0, yaw: 0, pitch: 0, fire: false, buttons: 0, assist: true };
  sim.remoteInputs = {};
  sim.zone = {
    cx: 0, cz: 0, r: ZONE_R0, fx: 0, fz: 0, fr: ZONE_R0,
    tx: 0, tz: 0, tr: ZONE_PHASES[0].r, phase: 0, mode: 'wait',
    left: ZONE_PHASES[0].wait, dur: 0, dps: 0, tickAcc: 0, shrinkCount: 0
  };
  sim.plane = { x: PLANE.sx, z: PLANE.sz, dx: PLANE.dx, dz: PLANE.dz, t: 0 };
  sim.planeActive = true;

  /* loot: fresh copy of the base layout */
  var base = sim.map.loot;
  sim.loot = [];
  for (var i = 0; i < base.length; i++) {
    var it = base[i];
    sim.loot.push({ id: it.id, x: it.x, z: it.z, kind: it.kind, w: it.w, rar: it.rar, ammo: it.ammo, amount: it.amount, active: true });
  }

  /* actors */
  var names = opts.names || [];
  var areas = sim.map.areas;
  var totalW = 0, k;
  for (k = 0; k < areas.length; k++) totalW += areas[k].weight;
  var rng = sim.rng;
  for (k = 0; k < total; k++) {
    var isHuman = k < humanCount;
    var kind = k === 0 ? 'local' : (isHuman ? 'remote' : 'bot');
    var nm = isHuman ? (names[k] || (k === 0 ? 'អ្នកលេង' : 'អ្នកលេង ' + (k + 1))) : NAMES[k % NAMES.length];
    var a = makeActor(k, nm, kind);
    if (!isHuman) {
      /* weighted random area for bots */
      var pick = rng() * totalW, acc = 0, area = areas[0];
      for (var j = 0; j < areas.length; j++) { acc += areas[j].weight; if (pick <= acc) { area = areas[j]; break; } }
      var lp = landingNear(sim.map, sim.grid, area, rng);
      a.lx = lp.x; a.lz = lp.z;
      var proj = (lp.x - PLANE.sx) * PLANE.dx + (lp.z - PLANE.sz) * PLANE.dz;
      var tDrop = proj / (PLANE.len / PLANE.duration) - 0.35;
      a.dropT = Math.max(0.9, Math.min(PLANE.autoDrop - 0.5, tDrop));
      a.homeId = area.id;
      a.skill = 0.5 + rng() * 0.42;
    } else {
      a.dropT = PLANE.autoDrop;
    }
    sim.actors.push(a);
  }
  resetNextZone(sim);
}

function makeActor(id, name, kind) {
  return {
    id: id, name: name, kind: kind,
    x: 0, z: 0, y: 0, vy: 0, elev: 0, inWater: false, onGround: true,
    yaw: 0, pitch: 0, aimYaw: 0, aimPitch: 0,
    hp: 100, armor: 0, alive: true, state: 'plane', rank: 0,
    dropT: 0, fallT: 0, fallDur: 2.0, fx0: 0, fz0: 0, fy0: 55, lx: 0, lz: 0,
    slots: [null, { w: 'pistol', rar: 0, mag: 12 }], cur: 1,
    ammo: { light: 24, heavy: 0, shell: 0, sniper: 0 }, meds: 1,
    fireCd: 0, reloadT: 0, healT: 0, jumpT: 0,
    kills: 0, dmg: 0, shots: 0, lastHitBy: -1, lastHitT: -99, lastShotT: -99, lastHurtT: -99,
    thinkT: 0, targetId: -1, hasLos: false, hasDest: false, destKind: 'wander', destUntil: 0, gItem: -1,
    gx: 0, gz: 0, strafe: 1, wantHeal: false, errYaw: 0, errPitch: 0, skill: 0.7,
    stuckT: 0, lastPX: 0, lastPZ: 0, homeId: '', lastZoneHit: 0
  };
}

/* ------------------------------------------------------------ events ----- */

function emit(sim, type, data) {
  var ev = { type: type };
  if (data) for (var k in data) if (Object.prototype.hasOwnProperty.call(data, k)) ev[k] = data[k];
  sim.events.push(ev);
  if (sim.events.length > 400) sim.events.splice(0, sim.events.length - 400);
}

export function drainEvents(sim) {
  var e = sim.events;
  sim.events = [];
  return e;
}

/* ------------------------------------------------------------- zone ------ */

function resetNextZone(sim) {
  var z = sim.zone, ph = ZONE_PHASES[z.phase];
  if (!ph) { z.tr = z.r; z.tx = z.cx; z.tz = z.cz; return; }
  var rng = sim.rng;
  var angle = rng() * Math.PI * 2;
  var maxOff = Math.max(0, z.r - ph.r) * 0.8;
  var off = maxOff * (0.25 + rng() * 0.65);
  z.tx = z.cx + Math.cos(angle) * off;
  z.tz = z.cz + Math.sin(angle) * off;
  z.tr = ph.r;
}

function updateZone(sim, dt) {
  var z = sim.zone;
  var ph = ZONE_PHASES[z.phase];
  if (z.mode === 'wait') {
    z.left -= dt;
    if (z.left <= 0 && ph) {
      z.fx = z.cx; z.fz = z.cz; z.fr = z.r;
      z.mode = 'shrink'; z.dur = ph.shrink; z.left = ph.shrink; z.dps = ph.dps;
      z.shrinkCount++;
      emit(sim, 'zoneStart', { phase: z.phase, dps: ph.dps, r: ph.r });
    }
  } else if (z.mode === 'shrink') {
    z.left -= dt;
    var t = 1 - Math.max(0, z.left) / z.dur;
    if (t > 1) t = 1;
    z.cx = z.fx + (z.tx - z.fx) * t;
    z.cz = z.fz + (z.tz - z.fz) * t;
    z.r = z.fr + (z.tr - z.fr) * t;
    if (z.left <= 0) {
      z.cx = z.tx; z.cz = z.tz; z.r = z.tr;
      z.phase++;
      var nx = ZONE_PHASES[z.phase];
      if (nx) {
        z.mode = 'wait'; z.left = nx.wait;
        resetNextZone(sim);
        emit(sim, 'zoneWait', { phase: z.phase, wait: nx.wait, dps: z.dps });
      } else {
        z.mode = 'done'; z.left = 0; z.dps = 20;
      }
    }
  }
  if (z.dps <= 0) { z.tickAcc = 0; return; }
  z.tickAcc += dt;
  if (z.tickAcc >= 0.5) {
    z.tickAcc -= 0.5;
    var dmg = z.dps * 0.5;
    for (var i = 0; i < sim.actors.length; i++) {
      var a = sim.actors[i];
      if (!a.alive || a.state !== 'ground') continue;
      var dd = Math.sqrt(dist2(a.x, a.z, z.cx, z.cz));
      if (dd > z.r) {
        var credit = null;
        if (a.lastHitBy >= 0 && sim.time - a.lastHitT < 8) credit = sim.actors[a.lastHitBy];
        a.lastZoneHit = sim.time;
        applyDamage(sim, a, dmg, credit, 'zone');
        if (sim.over) return;
      }
    }
  }
}

/* --------------------------------------------------------- plane & fall -- */

function planePosAt(sim, t) {
  var s = t * (PLANE.len / PLANE.duration);
  if (s > PLANE.len) s = PLANE.len;
  if (s < 0) s = 0;
  return { x: PLANE.sx + PLANE.dx * s, z: PLANE.sz + PLANE.dz * s };
}

function startFall(sim, a) {
  var rng = sim.rng;
  var p = planePosAt(sim, sim.planeT);
  a.state = 'fall';
  a.fx0 = p.x; a.fz0 = p.z; a.fy0 = 55;
  if (a.kind === 'local' || a.kind === 'remote') {
    var cl = clampToMap(p.x + PLANE.dx * 16, p.z + PLANE.dz * 16);
    a.lx = cl[0]; a.lz = cl[1];
  }
  a.fallT = 0; a.fallDur = 2.0 + rng() * 0.2;
  a.x = p.x; a.z = p.z; a.y = 55;
  a.targetId = -1; a.hasDest = false;
  emit(sim, 'drop', { a: a.id });
}

function handlePlane(sim, dt) {
  sim.planeT += dt;
  sim.plane.t = sim.planeT;
  var p = planePosAt(sim, sim.planeT);
  sim.plane.x = p.x; sim.plane.z = p.z;
  for (var i = 0; i < sim.actors.length; i++) {
    var a = sim.actors[i];
    if (!a.alive || a.state !== 'plane') continue;
    a.x = p.x; a.z = p.z; a.y = 55;
    var inp = null;
    if (a.kind === 'local') { inp = sim.input; }
    else if (a.kind === 'remote') { inp = sim.remoteInputs[a.id] || null; }
    if (a.kind === 'bot') {
      if (sim.planeT >= a.dropT) startFall(sim, a);
    } else {
      var pressed = inp && (inp.buttons & BTN.DROP);
      if (inp) inp.buttons = 0;
      if (pressed || sim.planeT >= PLANE.autoDrop) startFall(sim, a);
    }
  }
  if (sim.planeT > PLANE.duration + 0.4) {
    for (var k = 0; k < sim.actors.length; k++) {
      if (sim.actors[k].alive && sim.actors[k].state === 'plane') startFall(sim, sim.actors[k]);
    }
    sim.planeActive = false;
  }
}

function updateFall(sim, a, dt) {
  a.fallT += dt;
  var t = a.fallT / a.fallDur;
  if (t > 1) t = 1;
  a.x = a.fx0 + (a.lx - a.fx0) * t;
  a.z = a.fz0 + (a.lz - a.fz0) * t;
  a.y = a.fy0 * (1 - t * t);
  a.yaw += dt * 0.9;
  if (t >= 1) {
    var cl = clampToMap(a.lx, a.lz);
    var res = resolveCircle(sim.grid, sim.map.colliders, cl[0], cl[1], BOT_R);
    var cl2 = clampToMap(res[0], res[1]);
    a.x = cl2[0]; a.z = cl2[1]; a.y = 0; a.elev = groundInfo(sim.map, a.x, a.z).elev;
    a.state = 'ground'; a.thinkT = 0.1 + sim.rng() * 0.3;
    a.lastPX = a.x; a.lastPZ = a.z;
    emit(sim, 'land', { a: a.id, x: a.x, z: a.z });
    if (a.kind === 'local' && sim.phase === 'plane') {
      sim.phase = 'ground';
      emit(sim, 'matchStart', {});
    }
  }
}

/* ------------------------------------------------------- input helpers --- */

function getInput(sim, a, dt) {
  if (a.kind === 'bot') return botInput(sim, a, dt);
  if (a.kind === 'local') return sim.input;
  var r = sim.remoteInputs[a.id];
  if (!r) {
    r = { wx: 0, wz: 0, yaw: a.yaw, pitch: 0, fire: false, buttons: 0, assist: false };
    sim.remoteInputs[a.id] = r;
  }
  return r;
}

/* Called by the network layer on the host. msg may contain buttons to OR in. */
export function setRemoteInput(sim, id, msg) {
  var r = sim.remoteInputs[id];
  if (!r) { r = sim.remoteInputs[id] = { wx: 0, wz: 0, yaw: 0, pitch: 0, fire: false, buttons: 0, assist: false }; }
  if (typeof msg.wx === 'number') r.wx = msg.wx;
  if (typeof msg.wz === 'number') r.wz = msg.wz;
  if (typeof msg.yaw === 'number') r.yaw = msg.yaw;
  if (typeof msg.pitch === 'number') r.pitch = msg.pitch;
  r.fire = !!msg.fire;
  r.assist = !!msg.assist;
  if (msg.buttons) r.buttons |= msg.buttons;
  if (msg.drop) r.buttons |= BTN.DROP;
}

/* ------------------------------------------------------------- weapons --- */

function startReload(sim, a) {
  if (a.reloadT > 0) return;
  var slot = a.slots[a.cur];
  if (!slot) return;
  var w = WEAPONS[slot.w];
  if (slot.mag >= w.mag) return;
  if ((a.ammo[w.ammo] || 0) <= 0) return;
  a.reloadT = w.reload;
  emit(sim, 'reload', { a: a.id, w: slot.w });
}

function finishReload(sim, a) {
  a.reloadT = 0;
  var slot = a.slots[a.cur];
  if (!slot) return;
  var w = WEAPONS[slot.w];
  var need = w.mag - slot.mag;
  var have = a.ammo[w.ammo] || 0;
  var take = Math.min(need, have);
  slot.mag += take; a.ammo[w.ammo] = have - take;
  emit(sim, 'reloaded', { a: a.id });
}

function aimAssist(sim, a, yaw, range) {
  var best = -1, bestAng = 0.30;
  for (var i = 0; i < sim.actors.length; i++) {
    var o = sim.actors[i];
    if (o.id === a.id || !o.alive || o.state !== 'ground') continue;
    var dx = o.x - a.x, dz = o.z - a.z;
    var d = Math.sqrt(dx * dx + dz * dz);
    if (d > range * 0.9 || d < 0.5) continue;
    var ang = Math.abs(wrapAngle(Math.atan2(dx, dz) - yaw));
    if (ang >= bestAng) continue;
    if (!losClear(sim.grid, sim.map.colliders, a.x, 1.42 + a.y, a.z, o.x, 1.1 + o.y, o.z)) continue;
    bestAng = ang; best = o.id;
  }
  return best;
}

function shoot(sim, a, inp) {
  var slot = a.slots[a.cur];
  var w = WEAPONS[slot.w];
  var rng = sim.rng;
  a.fireCd = w.interval;
  slot.mag--;
  a.lastShotT = sim.time;
  a.shots++;
  var yaw = inp.yaw, pitch = inp.pitch;
  if (inp.assist) {
    var tid = aimAssist(sim, a, yaw, w.range);
    if (tid >= 0) {
      var tgt = sim.actors[tid];
      var dx0 = tgt.x - a.x, dz0 = tgt.z - a.z;
      var d0 = Math.sqrt(dx0 * dx0 + dz0 * dz0);
      yaw = yaw + wrapAngle(Math.atan2(dx0, dz0) - yaw) * 0.92;
      var tp = Math.atan2((1.08 + tgt.y) - (1.38 + a.y), Math.max(1, d0));
      pitch = pitch + (tp - pitch) * 0.9;
    }
  }
  a.yaw = yaw; a.aimYaw = yaw; a.aimPitch = pitch;
  var ox = a.x, oy = 1.38 + a.y, oz = a.z;
  var dmgBase = w.dmg * RARITY_MULT[slot.rar || 0];
  for (var p = 0; p < w.pellets; p++) {
    var sy = yaw + (rng() * 2 - 1) * w.spread;
    var sp = pitch + (rng() * 2 - 1) * w.spread * 0.7;
    var cy = Math.cos(sp);
    var ddx = Math.sin(sy) * cy, ddy = Math.sin(sp), ddz = Math.cos(sy) * cy;
    var block = rayBlockDist(sim.grid, sim.map.colliders, ox, oy, oz, ddx, ddy, ddz, w.range);
    var hitId = -1, hitT = block;
    for (var i = 0; i < sim.actors.length; i++) {
      var o = sim.actors[i];
      if (o.id === a.id || !o.alive || o.state !== 'ground') continue;
      var cx = o.x - ox, cyy = 1.08 + o.y - oy, cz = o.z - oz;
      var tca = cx * ddx + cyy * ddy + cz * ddz;
      if (tca <= 0.3 || tca >= hitT) continue;
      var d2 = cx * cx + cyy * cyy + cz * cz - tca * tca;
      var rad = 0.58;
      if (d2 > rad * rad) continue;
      var thc = Math.sqrt(rad * rad - d2);
      var tHit = tca - thc;
      if (tHit <= 0.2) tHit = tca;
      if (tHit < hitT) { hitT = tHit; hitId = o.id; }
    }
    var ex = ox + ddx * hitT, ey = oy + ddy * hitT, ez = oz + ddz * hitT;
    emit(sim, 'shot', {
      a: a.id, w: w.id, rar: slot.rar || 0, ox: ox, oy: oy, oz: oz, ex: ex, ey: ey, ez: ez,
      hx: ddx, hy: ddy, hz: ddz, hit: hitId, p: p, first: p === 0
    });
    if (hitId >= 0) {
      var target = sim.actors[hitId];
      a.hits = (a.hits || 0) + 1;
      applyDamage(sim, target, dmgBase, a, w.id);
      if (sim.over) return;
    }
  }
}

function applyDamage(sim, target, dmg, attacker, weaponId) {
  if (!target.alive) return;
  var dealt = dmg;
  if (target.armor > 0) {
    var absorb = Math.min(target.armor, dmg * 0.5);
    target.armor -= absorb;
    dealt = dmg - absorb;
  }
  target.hp -= dealt;
  target.lastHurtT = sim.time;
  if (attacker && attacker.id !== target.id) {
    attacker.dmg += dealt;
    target.lastHitBy = attacker.id;
    target.lastHitT = sim.time;
  }
  emit(sim, 'hit', { a: target.id, by: attacker ? attacker.id : -1, dmg: Math.round(dealt * 10) / 10, hp: Math.max(0, Math.round(target.hp)), armor: Math.round(target.armor), w: weaponId || '' });
  if (target.kind === 'bot') target.thinkT = 0;
  if (target.hp <= 0) killActor(sim, target, attacker, weaponId);
}

function countAlive(sim) {
  var n = 0;
  for (var i = 0; i < sim.actors.length; i++) if (sim.actors[i].alive) n++;
  return n;
}

function addLootDrop(sim, x, z, data) {
  var item = { id: sim.loot.length, x: x, z: z, active: true, kind: data.kind, w: data.w, rar: data.rar, ammo: data.ammo, amount: data.amount };
  sim.loot.push(item);
  emit(sim, 'lootSpawn', { item: item });
  return item;
}

function killActor(sim, victim, killer, weaponId) {
  if (!victim.alive) return;
  var aliveBefore = countAlive(sim);
  victim.alive = false; victim.hp = 0; victim.state = 'dead'; victim.rank = aliveBefore;
  var killerId = killer && killer.id !== victim.id ? killer.id : -1;
  if (killerId >= 0) killer.kills++;
  emit(sim, 'kill', { k: killerId, v: victim.id, w: weaponId || '', rank: aliveBefore });
  /* drop loot */
  var slot = victim.slots[victim.cur] || victim.slots[0] || victim.slots[1];
  var ox = Math.cos(victim.id * 1.7) * 0.9, oz = Math.sin(victim.id * 1.7) * 0.9;
  var cl;
  if (slot) {
    var w = WEAPONS[slot.w];
    addLootDrop(sim, victim.x + ox, victim.z + oz, { kind: 'weapon', w: slot.w, rar: slot.rar || 0 });
    addLootDrop(sim, victim.x - ox * 0.9, victim.z - oz * 0.9, { kind: 'ammo', ammo: w.ammo, amount: AMMO_GIFT[w.ammo] });
  }
  if (victim.meds > 0) addLootDrop(sim, victim.x + oz, victim.z + ox, { kind: 'med' });
  if (victim.id === 0) sim.rank = aliveBefore;
  if (victim.kind === 'local' || victim.id === 0) emit(sim, 'localDown', { rank: aliveBefore });
}

/* -------------------------------------------------------------- loot ----- */

function pickupItem(sim, a, item) {
  if (!item.active) return false;
  var cap, i;
  if (item.kind === 'ammo') {
    cap = AMMO_CAP[item.ammo] || 120;
    if ((a.ammo[item.ammo] || 0) >= cap) return false;
    a.ammo[item.ammo] = Math.min(cap, (a.ammo[item.ammo] || 0) + item.amount);
    item.active = false;
    emit(sim, 'pickup', { a: a.id, item: item.id, kind: 'ammo', ammo: item.ammo, amount: item.amount });
    return true;
  }
  if (item.kind === 'med') {
    if (a.meds >= 5) return false;
    a.meds++;
    item.active = false;
    emit(sim, 'pickup', { a: a.id, item: item.id, kind: 'med' });
    return true;
  }
  if (item.kind === 'armor') {
    if (a.armor >= 70) return false;
    a.armor = Math.min(100, a.armor + 60);
    item.active = false;
    emit(sim, 'pickup', { a: a.id, item: item.id, kind: 'armor', armor: a.armor });
    return true;
  }
  if (item.kind === 'weapon') {
    var w = WEAPONS[item.w];
    var ns = weaponScore(item.w, item.rar || 0);
    var s0 = a.slots[0], s1 = a.slots[1];
    if (s1 && s1.w === 'pistol' && s1.rar === 0 && item.w === 'pistol' && (item.rar || 0) === 0) return false;
    var target = -1;
    if (!s0) target = 0;
    else {
      var sc0 = weaponScore(s0.w, s0.rar || 0);
      var sc1 = s1 ? weaponScore(s1.w, s1.rar || 0) : -1;
      if (s1 && s1.w === 'pistol' && s1.rar === 0) { target = 1; }
      else if (sc1 < sc0 && ns > sc1) target = 1;
      else if (ns > sc0) target = 0;
      if (target >= 0 && item.w === 'pistol' && s1 && s1.w === 'pistol' && (s1.rar || 0) >= (item.rar || 0)) target = -1;
    }
    if (target < 0) return false;
    a.slots[target] = { w: item.w, rar: item.rar || 0, mag: w.mag };
    cap = AMMO_CAP[w.ammo] || 120;
    a.ammo[w.ammo] = Math.min(cap, (a.ammo[w.ammo] || 0) + AMMO_GIFT[w.ammo]);
    a.cur = target;
    a.reloadT = 0; a.fireCd = Math.max(a.fireCd, 0.2); a.healT = 0;
    item.active = false;
    emit(sim, 'pickup', { a: a.id, item: item.id, kind: 'weapon', w: item.w, rar: item.rar || 0, slot: target });
    return true;
  }
  return false;
}

function tryPickup(sim, a) {
  var loot = sim.loot, r2 = 1.7 * 1.7;
  for (var i = 0; i < loot.length; i++) {
    var it = loot[i];
    if (!it.active) continue;
    var dx = it.x - a.x, dz = it.z - a.z;
    if (dx * dx + dz * dz > r2) continue;
    pickupItem(sim, a, it);
  }
}

function lootWantedBy(sim, a, itemId) {
  if (itemId < 0 || !sim.loot[itemId] || !sim.loot[itemId].active) return false;
  var item = sim.loot[itemId];
  if (item.kind === 'ammo') {
    var cap = AMMO_CAP[item.ammo] || 120;
    if ((a.ammo[item.ammo] || 0) >= cap) return false;
    /* only if this actor uses that ammo type */
    for (var s = 0; s < 2; s++) {
      var sl = a.slots[s];
      if (sl && WEAPONS[sl.w].ammo === item.ammo) return true;
    }
    return false;
  }
  if (item.kind === 'med') return a.meds < 3;
  if (item.kind === 'armor') return a.armor < 40;
  if (item.kind === 'weapon') {
    if (item.w === 'pistol' && (item.rar || 0) === 0) return false;
    var ns = weaponScore(item.w, item.rar || 0);
    if (!a.slots[0]) return true;
    var sc0 = weaponScore(a.slots[0].w, a.slots[0].rar || 0);
    var s1 = a.slots[1];
    if (s1 && s1.w === 'pistol' && s1.rar === 0) return true;
    var sc1 = s1 ? weaponScore(s1.w, s1.rar || 0) : -1;
    return ns > Math.min(sc0, sc1);
  }
  return false;
}

function findWantedLoot(sim, a, maxD) {
  var best = null, bestD = maxD * maxD;
  var loot = sim.loot;
  for (var i = 0; i < loot.length; i++) {
    var it = loot[i];
    if (!it.active) continue;
    var dd = dist2(a.x, a.z, it.x, it.z);
    if (dd >= bestD) continue;
    if (!lootWantedBy(sim, a, it.id)) continue;
    bestD = dd; best = it;
  }
  return best;
}

/* --------------------------------------------------------------- bot AI -- */

function pickWander(sim, a) {
  var areas = sim.map.areas, rng = sim.rng;
  var totalW = 0, k;
  for (k = 0; k < areas.length; k++) totalW += areas[k].weight;
  var pick = rng() * totalW, acc = 0, area = areas[0];
  for (k = 0; k < areas.length; k++) { acc += areas[k].weight; if (pick <= acc) { area = areas[k]; break; } }
  var p = landingNear(sim.map, sim.grid, area, rng);
  a.gx = p.x; a.gz = p.z; a.hasDest = true; a.destKind = 'wander';
  a.destUntil = sim.time + 7 + rng() * 6;
}

function botInput(sim, a, dt) {
  var inp = { wx: 0, wz: 0, yaw: a.yaw, pitch: a.pitch, fire: false, buttons: 0, assist: false };
  var rng = sim.rng;
  var z = sim.zone;
  var dcz = Math.sqrt(dist2(a.x, a.z, z.cx, z.cz));
  var outside = dcz > z.r - 4;
  a.thinkT -= dt;

  /* stuck watchdog */
  a.stuckT += dt;
  if (a.stuckT >= 1.4) {
    var moved = Math.sqrt(dist2(a.x, a.z, a.lastPX, a.lastPZ));
    a.stuckT = 0; a.lastPX = a.x; a.lastPZ = a.z;
    if (moved < 0.5 && (a.hasDest || a.targetId >= 0)) {
      a.hasDest = false; a.thinkT = 0; a.targetId = -1; a.strafe = -a.strafe;
    }
  }

  if (a.thinkT <= 0) {
    a.thinkT = 0.2 + rng() * 0.14;
    var best = -1, bestD2 = 52 * 52, i, o, dd;
    for (i = 0; i < sim.actors.length; i++) {
      o = sim.actors[i];
      if (o.id === a.id || !o.alive || o.state !== 'ground') continue;
      dd = dist2(a.x, a.z, o.x, o.z);
      if (dd > bestD2) continue;
      if (!losClear(sim.grid, sim.map.colliders, a.x, 1.42 + a.y, a.z, o.x, 1.14 + o.y, o.z)) continue;
      bestD2 = dd; best = o.id;
    }
    a.targetId = best;
    a.hasLos = best >= 0;
    if (best >= 0) {
      var er = 1.05 - a.skill;
      a.errYaw = (rng() * 2 - 1) * er * 0.085;
      a.errPitch = (rng() * 2 - 1) * er * 0.05;
      if (rng() < 0.35) a.strafe = -a.strafe;
    }
    a.wantHeal = a.hp < 45 && a.meds > 0 && (best < 0 || Math.sqrt(bestD2) > 20);
    if (outside) {
      var k = z.r * 0.42;
      var ux = dcz > 1 ? (z.cx - a.x) / dcz : 0, uz = dcz > 1 ? (z.cz - a.z) / dcz : 1;
      a.gx = z.cx - ux * k + (rng() - 0.5) * 4;
      a.gz = z.cz - uz * k + (rng() - 0.5) * 4;
      a.hasDest = true; a.destKind = 'zone';
    } else if (best >= 0) {
      a.hasDest = false;
    } else if (!a.hasDest || (a.destKind === 'loot' && !lootWantedBy(sim, a, a.gItem)) || sim.time > a.destUntil) {
      var it = findWantedLoot(sim, a, 42);
      if (it) {
        a.gx = it.x; a.gz = it.z; a.hasDest = true; a.destKind = 'loot'; a.gItem = it.id;
        a.destUntil = sim.time + 12;
      } else {
        pickWander(sim, a);
      }
    }
  }

  if (a.wantHeal && a.hp < 100 && a.meds > 0) {
    if (a.healT <= 0) inp.buttons |= BTN.HEAL;
    return inp;
  }

  var target = a.targetId >= 0 ? sim.actors[a.targetId] : null;
  if (target && (!target.alive || target.state !== 'ground')) { target = null; a.targetId = -1; }

  if (outside) {
    var gx = a.gx - a.x, gz = a.gz - a.z;
    var gl = Math.sqrt(gx * gx + gz * gz);
    if (gl > 1.2) {
      inp.wx = gx / gl; inp.wz = gz / gl;
      var hy = Math.atan2(inp.wx, inp.wz);
      a.yaw += wrapAngle(hy - a.yaw) * Math.min(1, dt * 8);
      a.pitch += (0 - a.pitch) * Math.min(1, dt * 6);
    } else a.hasDest = false;
    if (target) {
      var dxo = target.x - a.x, dzo = target.z - a.z;
      var doo = Math.sqrt(dxo * dxo + dzo * dzo);
      if (a.hasLos && doo < 40) {
        var wy = Math.atan2(dxo, dzo) + (a.errYaw || 0);
        var dyw = wrapAngle(wy - a.yaw);
        var mt = 6 * dt;
        a.yaw += Math.max(-mt, Math.min(mt, dyw));
        a.pitch += (Math.atan2((1.1 + target.y) - (1.38 + a.y), Math.max(1, doo)) + (a.errPitch || 0) - a.pitch) * Math.min(1, dt * 10);
        inp.yaw = a.yaw; inp.pitch = a.pitch;
        if (Math.abs(dyw) < 0.28) inp.fire = true;
      }
    }
    return inp;
  }

  if (target) {
    var dx = target.x - a.x, dz = target.z - a.z;
    var d = Math.sqrt(dx * dx + dz * dz);
    if (d > 60) { target = null; a.targetId = -1; }
    else {
      var wantYaw = Math.atan2(dx, dz) + (a.errYaw || 0);
      var wantPitch = Math.atan2((1.1 + target.y) - (1.38 + a.y), Math.max(1, d)) + (a.errPitch || 0);
      var dyaw = wrapAngle(wantYaw - a.yaw);
      var maxTurn = 6.0 * dt;
      a.yaw += Math.max(-maxTurn, Math.min(maxTurn, dyaw));
      a.pitch += (wantPitch - a.pitch) * Math.min(1, dt * 10);
      inp.yaw = a.yaw; inp.pitch = a.pitch;
      var slot = a.slots[a.cur] || a.slots[1];
      var w = WEAPONS[slot.w];
      if (a.hasLos && Math.abs(dyaw) < 0.11 && d < w.range * 0.95) inp.fire = true;
      var pref = w.pref;
      if (d > pref * 1.25) { inp.wx = dx / d; inp.wz = dz / d; }
      else if (d < 4.2) { inp.wx = -dx / d; inp.wz = -dz / d; }
      else { inp.wx = (-dz / d) * a.strafe; inp.wz = (dx / d) * a.strafe; }
    }
  }
  if (!target && a.hasDest) {
    var gx2 = a.gx - a.x, gz2 = a.gz - a.z;
    var gl2 = Math.sqrt(gx2 * gx2 + gz2 * gz2);
    if (gl2 > 1.0) {
      if (sim.time <= a.destUntil || a.destKind === 'zone') {
        inp.wx = gx2 / gl2; inp.wz = gz2 / gl2;
        var hy2 = Math.atan2(inp.wx, inp.wz);
        a.yaw += wrapAngle(hy2 - a.yaw) * Math.min(1, dt * 8);
        a.pitch += (0 - a.pitch) * Math.min(1, dt * 6);
      } else a.hasDest = false;
    } else {
      a.hasDest = false;
      if (a.destKind === 'wander') a.thinkT = 0;
    }
  }
  return inp;
}

/* ------------------------------------------------------------- actors ---- */

function updateActor(sim, a, dt) {
  if (a.fireCd > 0) a.fireCd -= dt;
  if (!a.onGround) {
    a.vy -= 22 * dt; a.y += a.vy * dt;
    if (a.y <= 0) { a.y = 0; a.vy = 0; a.onGround = true; }
  }
  var inp = getInput(sim, a, dt);
  var bt = inp.buttons | 0;
  if (a.kind !== 'bot') inp.buttons = 0;

  if (bt & BTN.JUMP) {
    if (a.onGround) { a.onGround = false; a.vy = 7.4; emit(sim, 'jump', { a: a.id }); }
  }
  if (bt & BTN.SWAP) {
    if (a.slots[1 - a.cur] && a.reloadT <= 0.5 && a.healT <= 0) {
      a.cur = 1 - a.cur; a.reloadT = 0; a.healT = 0; a.fireCd = Math.max(a.fireCd, 0.25);
      emit(sim, 'swap', { a: a.id });
    }
  }
  if (bt & BTN.RELOAD) startReload(sim, a);
  if (bt & BTN.HEAL) {
    if (a.meds > 0 && a.hp < 100 && a.healT <= 0) { a.healT = 1.7; emit(sim, 'healStart', { a: a.id }); }
  }
  if (a.reloadT > 0) {
    a.reloadT -= dt;
    if (a.reloadT <= 0) finishReload(sim, a);
  }
  if (a.healT > 0) {
    if (inp.fire) {
      if (a.kind === 'bot') { a.healT = 0; inp.fire = false; } else a.healT = 0;
    } else {
      a.healT -= dt;
      if (a.healT <= 0) {
        a.healT = 0;
        if (a.meds > 0) {
          a.meds--; a.hp = Math.min(100, a.hp + 40);
          emit(sim, 'heal', { a: a.id, hp: a.hp });
        }
      }
    }
  }

  var gi = groundInfo(sim.map, a.x, a.z);
  a.elev = gi.elev; a.inWater = gi.water;

  var wx = inp.wx || 0, wz = inp.wz || 0;
  var ml = Math.sqrt(wx * wx + wz * wz);
  if (ml > 1) { wx /= ml; wz /= ml; ml = 1; }
  if (ml > 0.001) {
    var sp = 5.2;
    if (a.healT > 0) sp *= 0.55;
    if (gi.water) sp *= 0.62;
    var nx = a.x + wx * sp * ml * dt, nz = a.z + wz * sp * ml * dt;
    var res = resolveCircle(sim.grid, sim.map.colliders, nx, nz, a.kind === 'local' ? PLAYER_R : BOT_R);
    var cl = clampToMap(res[0], res[1]);
    a.x = cl[0]; a.z = cl[1];
    if (sim.time - a.lastShotT > 0.45) {
      var head = Math.atan2(wx, wz);
      a.yaw += wrapAngle(head - a.yaw) * Math.min(1, dt * 12);
    }
  }

  tryPickup(sim, a);

  if (inp.fire) {
    if (a.reloadT <= 0) {
      var slot = a.slots[a.cur];
      if (slot) {
        if (slot.mag <= 0) startReload(sim, a);
        else if (a.fireCd <= 0) shoot(sim, a, inp);
      }
    }
  }
}

function checkEnd(sim) {
  if (sim.over) return;
  var n = countAlive(sim);
  var me = sim.actors[0];
  if (n <= 1) {
    sim.over = true; sim.phase = 'over';
    sim.status = me.alive ? 'won' : 'lost';
    if (me.alive) me.rank = 1;
    emit(sim, 'end', { status: sim.status, rank: me.rank });
  } else if (!me.alive && sim.humanCount === 1) {
    sim.over = true; sim.phase = 'over'; sim.status = 'lost';
    emit(sim, 'end', { status: 'lost', rank: me.rank });
  }
}

export function stepSim(sim, dt) {
  if (!dt) dt = sim.step;
  if (sim.over) { sim.tick++; return; }
  sim.tick++;
  sim.time += dt;

  if (sim.planeActive) handlePlane(sim, dt);

  var i, a;
  for (i = 0; i < sim.actors.length; i++) {
    a = sim.actors[i];
    if (!a.alive) continue;
    if (a.state === 'plane') continue;
    if (a.state === 'fall') { updateFall(sim, a, dt); continue; }
    updateActor(sim, a, dt);
    if (sim.over) break;
  }
  if (sim.over) return;

  if (sim.phase === 'ground') updateZone(sim, dt);
  checkEnd(sim);
}

/* ------------------------------------------------------------- state ----- */

export function aliveCount(sim) { return countAlive(sim); }

export function publicState(sim) {
  var me = sim.actors[0];
  var n = countAlive(sim);
  var z = sim.zone;
  var slot = me.slots[me.cur];
  var progress = sim.time * 0.25 + me.kills * 15 + me.dmg * 0.02 + z.phase * 4 + (sim.over ? 50 : 0);
  return {
    status: sim.status, phase: sim.phase, tick: sim.tick, time: Math.round(sim.time * 100) / 100,
    alive: n, kills: me.kills, hp: Math.round(me.hp), armor: Math.round(me.armor),
    x: Math.round(me.x * 100) / 100, z: Math.round(me.z * 100) / 100, y: Math.round(me.y * 100) / 100,
    rank: sim.rank || me.rank || 0, weapon: slot ? slot.w : null, mag: slot ? slot.mag : 0,
    reserve: slot ? (me.ammo[WEAPONS[slot.w].ammo] || 0) : 0, meds: me.meds,
    zone: { cx: Math.round(z.cx), cz: Math.round(z.cz), r: Math.round(z.r * 10) / 10, tx: Math.round(z.tx), tz: Math.round(z.tz), tr: Math.round(z.tr * 10) / 10, phase: z.phase, mode: z.mode, left: Math.round(z.left * 10) / 10, dps: z.dps },
    actors: sim.actors.map(function (o) { return { id: o.id, kind: o.kind, x: Math.round(o.x * 10) / 10, z: Math.round(o.z * 10) / 10, hp: Math.round(o.hp), alive: o.alive, state: o.state }; }),
    progress: Math.round(progress * 100) / 100
  };
}

export function hashState(sim) {
  var s = publicState(sim);
  var str = JSON.stringify(s);
  var h = 2166136261;
  for (var i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(16);
}

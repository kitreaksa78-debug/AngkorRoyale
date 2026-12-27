/*
 * simtest.mjs — Node checks for the pure simulation (no browser).
 * Run: node tools/simtest.mjs
 */
import {
  createSim, stepSim, drainEvents, publicState, hashState, setRemoteInput, BTN, WEAPONS
} from '../src/sim.js';
import { buildMap, makeGrid, losClear, dist2, groundInfo, resolveCircle } from '../src/mapgen.js';

var results = [];
function check(name, pass, note) {
  results.push({ name: name, pass: !!pass, note: note || '' });
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (note ? ' — ' + note : ''));
}

var testMap = buildMap(20261227);
console.log('map: houses=%d pagodas=%d stalls=%d trees=%d rocks=%d loot=%d colliders=%d',
  testMap.houses.length, testMap.pagodas.length, testMap.stalls.length, testMap.trees.length,
  testMap.rocks.length, testMap.loot.length, testMap.colliders.length);

/* ---------------- scripted auto-player for checks ---------------- */
function autoInput(sim, st) {
  var me = sim.actors[0], inp = sim.input;
  inp.buttons = 0; inp.fire = false; inp.wx = 0; inp.wz = 0; inp.assist = true;
  if (me.state === 'plane') {
    if (!st.dropped && sim.planeT > (st.dropAt === undefined ? 1.0 : st.dropAt)) { inp.buttons |= BTN.DROP; st.dropped = true; }
    return;
  }
  if (me.state === 'fall') return;
  var z = sim.zone;
  var dcz = Math.sqrt(dist2(me.x, me.z, z.cx, z.cz));
  /* nearest visible enemy */
  var best = null, bd = 1e9, i, o, d;
  for (i = 0; i < sim.actors.length; i++) {
    o = sim.actors[i];
    if (o.id === 0 || !o.alive || o.state !== 'ground') continue;
    d = Math.sqrt(dist2(me.x, me.z, o.x, o.z));
    if (d < bd) { bd = d; best = o; }
  }
  var slot = me.slots[me.cur];
  var w = slot ? WEAPONS[slot.w] : null;
  var see = false;
  if (best && w && bd < w.range * 0.9) {
    see = losClear(sim.grid, sim.map.colliders, me.x, 1.42, me.z, best.x, 1.14, best.z);
  }
  if (see) {
    inp.yaw = Math.atan2(best.x - me.x, best.z - me.z);
    inp.pitch = Math.atan2(1.08 - 1.38, Math.max(1, bd));
    inp.fire = true;
    if (bd > 10) { inp.wx = (best.x - me.x) / bd; inp.wz = (best.z - me.z) / bd; }
  }
  if (me.reloadT <= 0 && slot && slot.mag <= 0 && (me.ammo[w.ammo] || 0) > 0) inp.buttons |= BTN.RELOAD;
  if (me.hp < 50 && me.meds > 0 && !see) inp.buttons |= BTN.HEAL;
  /* zone retreat overrides movement */
  if (dcz > z.r - 3 || (z.mode === 'shrink' && dcz > z.r - 8)) {
    var ux = (z.cx - me.x) / dcz, uz = (z.cz - me.z) / dcz;
    inp.wx = ux; inp.wz = uz;
    if (!see) { inp.yaw = Math.atan2(ux, uz); inp.pitch = 0; }
  } else if (!see) {
    /* go to nearest wanted loot */
    var bl = null, bld = 45 * 45;
    for (i = 0; i < sim.loot.length; i++) {
      var it = sim.loot[i];
      if (!it.active) continue;
      var dd = dist2(me.x, me.z, it.x, it.z);
      if (dd >= bld) continue;
      if (it.kind === 'weapon' && (it.w !== 'pistol' || it.rar > 0)) { bld = dd; bl = it; }
      else if (it.kind === 'med' && me.meds < 2) { bld = dd; bl = it; }
    }
    if (bl) {
      var dx = bl.x - me.x, dz = bl.z - me.z, dl = Math.sqrt(dx * dx + dz * dz);
      if (dl > 0.6) { inp.wx = dx / dl; inp.wz = dz / dl; inp.yaw = Math.atan2(dx, dz); inp.pitch = 0; }
    } else {
      /* drift to zone centre-ish */
      var ax = z.cx - me.x, az = z.cz - me.z, al = Math.sqrt(ax * ax + az * az);
      if (al > 6) { inp.wx = ax / al; inp.wz = az / al; inp.yaw = Math.atan2(ax, az); }
    }
  }
}

function runScripted(seed, maxSeconds) {
  var sim = createSim({ seed: seed });
  var st = { dropped: false };
  var allEvents = [];
  var steps = Math.ceil(maxSeconds * 60);
  for (var i = 0; i < steps; i++) {
    autoInput(sim, st);
    stepSim(sim, 1 / 60);
    var ev = drainEvents(sim);
    for (var k = 0; k < ev.length; k++) allEvents.push(ev[k]);
    if (sim.over) break;
  }
  return { sim: sim, events: allEvents, st: st };
}

/* ---------------- check 1: boot ---------------- */
{
  var sim = createSim({ seed: 1 });
  check('boot actors=30', sim.actors.length === 30, 'actors=' + sim.actors.length);
  check('boot loot', sim.loot.length > 80, 'loot=' + sim.loot.length);
  check('boot houses', sim.map.houses.length >= 36, 'houses=' + sim.map.houses.length + ' kinds stilt/brick');
}

/* ---------------- check 2: drop ---------------- */
{
  var sim = createSim({ seed: 1 });
  sim.input.buttons = BTN.DROP;
  for (var i = 0; i < 60 * 4 && sim.actors[0].state !== 'ground'; i++) stepSim(sim, 1 / 60);
  check('drop lands', sim.actors[0].state === 'ground' && sim.phase === 'ground', 'state=' + sim.actors[0].state + ' phase=' + sim.phase + ' t=' + sim.time.toFixed(2));
}

/* ---------------- check 3: move + collision ---------------- */
{
  var sim = createSim({ seed: 1 });
  var me = sim.actors[0];
  me.state = 'ground'; me.x = 0; me.z = 100; // open ground? make sure
  var res = resolveCircle(sim.grid, sim.map.colliders, 0, 100, 0.42);
  me.x = res[0]; me.z = res[1]; sim.phase = 'ground';
  var sx = me.x, sz = me.z;
  sim.input.wx = 1; sim.input.wz = 0;
  for (var i = 0; i < 30; i++) stepSim(sim, 1 / 60);
  check('move walks', Math.abs(me.x - sx) > 1.0, 'dx=' + (me.x - sx).toFixed(2));
  /* push into a house core: find the collider that covers the house centre */
  var hh = sim.map.houses[0];
  var core = null;
  for (var q = 0; q < sim.map.colliders.length; q++) {
    var cc = sim.map.colliders[q];
    if (hh.x > cc.x0 && hh.x < cc.x1 && hh.z > cc.z0 && hh.z < cc.z1) { core = cc; break; }
  }
  me.x = hh.x; me.z = core.z1 + 1.2; me.alive = true;
  sim.input.fire = false; sim.input.wx = 0; sim.input.wz = -1;
  for (var k = 0; k < 90; k++) stepSim(sim, 1 / 60);
  check('collision blocks house', me.z >= core.z1 + 0.40 && me.z < core.z1 + 0.8, 'z=' + me.z.toFixed(2) + ' core.z1=' + core.z1.toFixed(2) + ' house=' + hh.kind);
}

/* ---------------- check 4: loot ---------------- */
{
  var sim = createSim({ seed: 1 });
  var me = sim.actors[0];
  var item = null;
  for (var i = 0; i < sim.loot.length; i++) if (sim.loot[i].kind === 'weapon' && sim.loot[i].w !== 'pistol') { item = sim.loot[i]; break; }
  me.state = 'ground'; me.x = item.x; me.z = item.z; sim.phase = 'ground';
  me.slots = [null, { w: 'pistol', rar: 0, mag: 12 }]; me.cur = 1;
  stepSim(sim, 1 / 60);
  check('loot picks weapon', me.slots[0] && me.slots[0].w === item.w && me.cur === 0, 'picked=' + (me.slots[0] ? me.slots[0].w : 'none') + ' expected=' + item.w);
}

/* ---------------- check 5: shoot ---------------- */
{
  var sim = createSim({ seed: 1 });
  var me = sim.actors[0], bot = sim.actors[1];
  me.state = 'ground'; bot.state = 'ground'; sim.phase = 'ground';
  me.x = 0; me.z = 60; bot.x = 0; bot.z = 66; bot.hp = 100; bot.armor = 0;
  me.yaw = 0; me.pitch = 0;
  /* remove obstacles for the test: put both at an open spot from the map */
  me.yaw = 0; sim.input.yaw = 0; sim.input.pitch = 0; sim.input.fire = true; sim.input.assist = true;
  var hp0 = bot.hp, hitEvents = 0;
  for (var i = 0; i < 120; i++) {
    stepSim(sim, 1 / 60);
    var ev = drainEvents(sim);
    for (var k = 0; k < ev.length; k++) if (ev[k].type === 'hit' && ev[k].a === bot.id) hitEvents++;
    if (hitEvents > 0) break;
  }
  check('shoot hits bot', hitEvents > 0 && bot.hp < hp0, 'hits=' + hitEvents + ' hp=' + bot.hp + ' los=' + losClear(sim.grid, sim.map.colliders, me.x, 1.42, me.z, bot.x, 1.14, bot.z));
}

/* ---------------- check 6: reload + heal ---------------- */
{
  var sim = createSim({ seed: 1 });
  var me = sim.actors[0];
  me.state = 'ground'; sim.phase = 'ground'; me.x = -60; me.z = 60;
  var slot = me.slots[1]; slot.mag = 2; me.ammo.light = 24;
  sim.input.buttons = BTN.RELOAD;
  for (var i = 0; i < 120; i++) { stepSim(sim, 1 / 60); sim.input.wx = 0; sim.input.fire = false; if (me.reloadT <= 0 && slot.mag === 12) break; }
  /* fire button not held so no firing */
  check('reload fills mag', slot.mag === 12 && me.ammo.light === 14, 'mag=' + slot.mag + ' reserve=' + me.ammo.light);
  me.hp = 40; me.meds = 1;
  sim.input.buttons = BTN.HEAL;
  for (var k = 0; k < 200 && me.hp < 80; k++) stepSim(sim, 1 / 60);
  check('heal raises hp', me.hp >= 80 && me.meds === 0, 'hp=' + me.hp + ' meds=' + me.meds);
}

/* ---------------- check 7: determinism ---------------- */
{
  var a = runScripted(7, 70), b = runScripted(7, 70);
  var ha = hashState(a.sim), hb = hashState(b.sim);
  check('deterministic hash', ha === hb, 'a=' + ha + ' b=' + hb + ' t=' + a.sim.time.toFixed(1) + ' status=' + a.sim.status);
}

/* ---------------- check 8: restart ---------------- */
{
  var sim = createSim({ seed: 5 });
  var fresh = JSON.stringify(publicState(sim));
  autoInput(sim, { dropped: false });
  for (var i = 0; i < 60 * 20; i++) { autoInput(sim, { dropped: i > 0 }); stepSim(sim, 1 / 60); }
  sim.reset({ seed: 5, humanCount: 1 });
  var again = JSON.stringify(publicState(sim));
  check('restart matches fresh', fresh === again, 'fresh len=' + fresh.length);
}

/* ---------------- check 9: bot-vs-bot kills ---------------- */
{
  var r = runScripted(11, 240);
  var botKills = 0, zoneKills = 0;
  for (var i = 0; i < r.events.length; i++) {
    var e = r.events[i];
    if (e.type === 'kill') { if (e.w === 'zone') zoneKills++; else if (e.k > 0) botKills++; }
  }
  check('bots fight each other', botKills > 0, 'botKillsByBots=' + botKills + ' zoneKills=' + zoneKills + ' status=' + r.sim.status + ' alive=' + r.sim.actors.filter(function (x) { return x.alive; }).length + ' t=' + r.sim.time.toFixed(1));
}

/* ---------------- check 10: win path ---------------- */
{
  var won = false, tried = 0, last = null;
  for (var s = 1; s <= 12 && !won; s++) {
    var r = runScripted(s, 300); tried++;
    last = r;
    if (r.sim.status === 'won') won = true;
  }
  check('win reachable (scripted player)', won, 'seeds tried=' + tried + ' last=' + (last ? last.sim.status + ' alive=' + last.sim.actors.filter(function (x) { return x.alive; }).length + ' t=' + last.sim.time.toFixed(1) + ' kills=' + last.sim.actors[0].kills : ''));
}

/* ---------------- check 11: lose path (idle) ---------------- */
{
  var sim = createSim({ seed: 3 });
  var allEvents = [];
  for (var i = 0; i < 300 * 60 && !sim.over; i++) {
    stepSim(sim, 1 / 60);
  }
  check('idle player loses', sim.status === 'lost', 'status=' + sim.status + ' t=' + sim.time.toFixed(1) + ' hp=' + sim.actors[0].hp.toFixed(1) + ' rank=' + sim.rank + ' alive=' + sim.actors.filter(function (x) { return x.alive; }).length);
}

/* ---------------- check 12: zone kills ---------------- */
{
  var sim = createSim({ seed: 2 });
  sim.input.buttons = BTN.DROP;
  for (var i = 0; i < 240 && sim.actors[0].state !== 'ground'; i++) stepSim(sim, 1 / 60);
  /* freeze every other actor in mid-air so only the zone matters */
  for (var k = 1; k < sim.actors.length; k++) { sim.actors[k].state = 'fall'; sim.actors[k].fallT = -100000; sim.actors[k].fallDur = 2; }
  var me = sim.actors[0];
  var zoneKill = false;
  for (var t = 0; t < 60 * 260 && !sim.over; t++) {
    stepSim(sim, 1 / 60);
    var ev = drainEvents(sim);
    for (var j = 0; j < ev.length; j++) if (ev[j].type === 'kill' && ev[j].v === 0 && ev[j].w === 'zone') zoneKill = true;
  }
  check('zone shrinks + damages', zoneKill, 'phase=' + sim.zone.phase + ' mode=' + sim.zone.mode + ' r=' + sim.zone.r.toFixed(1) + ' t=' + sim.time.toFixed(1) + ' zoneKill=' + zoneKill);
}

/* ---------------- check 13: remote input works ---------------- */
{
  var sim = createSim({ seed: 1, humanCount: 2, names: ['Host', 'Guest'] });
  var g = sim.actors[1];
  check('remote actor exists', g.kind === 'remote', 'kind=' + g.kind);
  setRemoteInput(sim, 1, { drop: true, buttons: BTN.DROP });
  for (var i = 0; i < 240 && g.state !== 'ground'; i++) stepSim(sim, 1 / 60);
  var gx = g.x, gz = g.z;
  setRemoteInput(sim, 1, { wx: 1, wz: 0, yaw: 1.57, pitch: 0, fire: false });
  for (var k = 0; k < 40; k++) stepSim(sim, 1 / 60);
  check('remote input moves actor', Math.abs(g.x - gx) + Math.abs(g.z - gz) > 1.0, 'moved=' + (Math.abs(g.x - gx) + Math.abs(g.z - gz)).toFixed(2) + ' state=' + g.state);
}

var failed = results.filter(function (r) { return !r.pass; });
console.log('\n%d/%d checks passed', results.length - failed.length, results.length);
if (failed.length) { console.log('FAILED: ' + failed.map(function (f) { return f.name; }).join(', ')); process.exit(1); }

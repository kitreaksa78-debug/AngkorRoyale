/*
 * main.js — Angkor Royale glue: menus, input, loop, HUD, online rooms.
 * ES module, Chrome 83 safe (no optional chaining, no ??, no ||=).
 */
import { buildMap, makeGrid, resolveCircle, groundInfo, clampToMap, PLANE, areaAt, BOUND_R } from './mapgen.js';
import {
  createSim, stepSim, drainEvents, publicState, hashState, setRemoteInput, BTN, WEAPONS,
  AMMO_NAMES, RARITY_NAME, aliveCount, wrapAngle
} from './sim.js';
import { createRenderer, makeMiniMapBase } from './render.js';
import { loadAssets } from './assets.js';
import { createAudio } from './audio.js';
import { createNet } from './net.js';

/* ------------------------------------------------------------ helpers ---- */
function $(id) { return document.getElementById(id); }
function show(e) { e.classList.remove('hidden'); }
function hide(e) { e.classList.add('hidden'); }
function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
function r1(v) { return Math.round(v * 10) / 10; }
function r2(v) { return Math.round(v * 100) / 100; }
function r3(v) { return Math.round(v * 1000) / 1000; }
function fmtTime(s) { s = Math.max(0, Math.floor(s)); var m = Math.floor(s / 60), r = s % 60; return m + ':' + (r < 10 ? '0' : '') + r; }
function actorIn(list, id) { for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i]; return null; }
function dist2(ax, az, bx, bz) { var dx = ax - bx, dz = az - bz; return dx * dx + dz * dz; }

var params = new URLSearchParams(location.search);
var SPEED = clamp(parseInt(params.get('speed') || '1', 10) || 1, 1, 8);

var canvas = $('gl');
var map = buildMap(20261227);
var grid = makeGrid(map.colliders);
var renderer = null;   /* created in begin() after the GLB models load */
var audio = createAudio();
var miniBase = makeMiniMapBase(map, 480, false);
var mmCtx = $('minimap').getContext('2d');

var el = {};
['titleScreen', 'hud', 'endScreen', 'pauseScreen', 'helpPanel', 'onlinePanel', 'onlineSetup', 'lobbyBox', 'lobbyCode', 'lobbyList', 'lobbyStatus', 'onlineNote', 'joinCode', 'playerName',
  'btnSolo', 'btnOnline', 'btnHelp', 'btnHelpClose', 'onlineClose', 'btnCreate', 'btnJoin', 'btnStartRoom', 'btnLeaveRoom',
  'statAlive', 'statKills', 'zoneTimer', 'zoneWarn', 'zoneBar', 'zoneTint', 'vignette', 'minimap', 'killFeed', 'crosshair', 'hitmarker', 'dmgLayer', 'regionTag', 'planeHint', 'weaponBox',
  'hpFill', 'hpText', 'armorFill', 'armorText', 'weaponName', 'weaponAmmo', 'weaponOther', 'healBar', 'healFill', 'toast', 'dropBtn',
  'stickZone', 'stickBase', 'stickKnob', 'lookZone', 'btnFire', 'btnReload', 'btnHeal', 'btnJump', 'btnSwap', 'btnPause', 'btnMute',
  'endTitle', 'endSub', 'endStats', 'btnAgain', 'btnExit', 'pauseScreen', 'btnResume', 'btnMute2', 'btnExitPause', 'diag', 'rotateHint'
].forEach(function (id) { el[id] = $(id); });

var app = {
  screen: 'title', paused: false, mode: 'solo', sim: null, client: null,
  seed: 1, names: ['អ្នកលេង'], humanCount: 1, matchCount: 0,
  t: 0, cam: { yaw: Math.atan2(PLANE.dx, PLANE.dz), pitch: -0.06 }, lockAt: 0,
  touch: false, keys: {}, fireHeld: false, mouseFire: false, mouseDrag: null, btnBits: 0,
  stick: { id: -1, cx: 0, cy: 0, nx: 0, ny: 0, active: false },
  look: { id: -1, x: 0, y: 0 },
  fx: { shots: 0, hits: 0, kills: 0 },
  dmgNums: [], killFeed: [], actorPos: {}, endShown: false, endTimer: 0, lastHud: 0, hitMarkerT: 0, vignetteT: 0,
  regionId: '', regionT: 0, zoneOutside: false, toastTimer: 0, pixelScale: 1,
  hostEvents: [], snapCount: 0, overTicks: 0, sentInputAt: 0,
  lobby: { active: false, code: '', players: [], ready: false, inMatch: false },
  netErrors: 0
};

if (('ontouchstart' in window) || (navigator.maxTouchPoints > 0) || params.get('touch') === '1') {
  app.touch = true;
  document.body.classList.add('touch');
}

/* ------------------------------------------------------------ network ---- */
var net = createNet({
  onOpen: function (code) {
    if (app.mode === 'host') {
      app.lobby.ready = true;
      el.lobbyStatus.textContent = 'បន្ទប់បើកហើយ! ប្រាប់លេខកូដទៅមិត្ត រួចចុច “ចាប់ផ្ដើមលេង”។';
      el.btnStartRoom.classList.remove('hidden');
      el.btnStartRoom.disabled = false;
    } else {
      net.toHost({ t: 'hello', name: playerName() });
    }
  },
  onPeerJoin: function (peer, name) {
    if (app.mode !== 'host' || !app.lobby.active) return;
    if (app.lobby.players.length >= 8) { net.send(peer, { t: 'full' }); return; }
    if (app.lobby.inMatch) { net.send(peer, { t: 'busy' }); return; }
    app.lobby.players.push({ peer: peer, name: String(name || 'អ្នកលេង').slice(0, 14), actorId: -1 });
    lobbyChanged();
  },
  onPeerLeave: function (peer) {
    if (!app.lobby.active) return;
    var idx = -1, i;
    for (i = 0; i < app.lobby.players.length; i++) if (app.lobby.players[i].peer === peer) { idx = i; break; }
    if (idx < 0) return;
    if (app.lobby.inMatch && app.sim && app.sim.actors[idx]) {
      var a = app.sim.actors[idx];
      if (a.kind === 'remote') { a.kind = 'bot'; a.thinkT = 0; a.hasDest = false; a.targetId = -1; a.skill = 0.65; }
      app.lobby.players[idx].left = true;
    } else if (!app.lobby.inMatch) {
      app.lobby.players.splice(idx, 1);
      lobbyChanged();
    }
  },
  onData: function (peer, msg) {
    if (!msg || !msg.t) return;
    var i, p = null;
    for (i = 0; i < app.lobby.players.length; i++) if (app.lobby.players[i].peer === peer) { p = app.lobby.players[i]; break; }
    if (msg.t === 'hello') {
      if (p && msg.name) p.name = String(msg.name).slice(0, 14);
      if (app.lobby.inMatch && app.sim && p) {
        /* late hello in match: tell them the match state */
        var sim = app.sim, allNames = sim.actors.map(function (a) { return a.name; });
        net.send(peer, { t: 'start', seed: app.seed, humanCount: app.humanCount, names: app.names, allNames: allNames, yourId: app.lobby.players.indexOf(p) });
      } else lobbyChanged();
    } else if (msg.t === 'in') {
      if (app.sim && p && p.actorId >= 0) setRemoteInput(app.sim, p.actorId, msg);
    }
  },
  onHostData: function (msg) {
    if (!msg || !msg.t) return;
    if (msg.t === 'lobby') {
      var arr = [];
      for (var i = 0; i < msg.players.length; i++) arr.push({ name: msg.players[i] });
      app.lobby.players = arr;
      el.lobbyStatus.textContent = 'បានចូលបន្ទប់! រង់ចាំម្ចាស់បន្ទប់ចាប់ផ្ដើម…';
      renderLobby();
    } else if (msg.t === 'start') {
      startClientMatch(msg);
    } else if (msg.t === 'snap') {
      applySnapshot(msg);
    } else if (msg.t === 'full') {
      el.lobbyStatus.textContent = 'បន្ទប់ពេញហើយ (៨ នាក់)។';
      hide(el.lobbyBox); show(el.onlineSetup);
    } else if (msg.t === 'busy') {
      el.lobbyStatus.textContent = 'បន្ទប់នេះកំពុងលេងហើយ។ សូមរង់ចាំបន្ទប់ថ្មី។';
      hide(el.lobbyBox); show(el.onlineSetup);
    } else if (msg.t === 'closed') {
      onHostGone();
    }
  },
  onClosed: function () { onHostGone(); },
  onError: function (key) {
    var msg = 'មានបញ្ហាក្នុងការភ្ជាប់។ សូមព្យាយាមម្តងទៀត។';
    if (key === 'unavailable') {
      if (app.mode === 'host' && app.netErrors < 3 && app.screen !== 'game') {
        app.netErrors++;
        var code = genCode();
        app.lobby.code = code; el.lobbyCode.textContent = code;
        net.host(code, playerName());
        return;
      }
      msg = 'លេខកូដនេះកំពុងប្រើ។ សូមសាកល្បងម្តងទៀត។';
    } else if (key === 'notfound') msg = 'រកបន្ទប់មិនឃើញ។ ពិនិត្យលេខកូដ ឬ internet។';
    else if (key === 'network') msg = 'ភ្ជាប់ internet មិនបាន។ សូមពិនិត្យបណ្តាញ។';
    else if (key === 'nonet') msg = 'ត្រូវការ internet សម្រាប់លេង Online។';
    el.lobbyStatus.textContent = msg;
    el.onlineNote.textContent = msg;
    if (app.screen !== 'game') { hide(el.lobbyBox); show(el.onlineSetup); }
  }
});

function onHostGone() {
  if (app.mode === 'client' && app.screen === 'game' && !app.endShown) {
    var c = app.client, me = c && c.nextA ? actorIn(c.nextA, c.yourId) : null;
    showEnd(false, { kills: me ? me.kills : 0, rank: 0, sub: 'ការតភ្ជាប់ទៅម្ចាស់បន្ទប់បានដាច់។' });
  } else if (app.screen !== 'game') {
    el.lobbyStatus.textContent = 'ការតភ្ជាប់ទៅបន្ទប់បានដាច់។';
    hide(el.lobbyBox); show(el.onlineSetup);
  }
}

function playerName() {
  var v = (el.playerName.value || '').trim();
  if (!v) v = 'អ្នកលេង';
  v = v.slice(0, 14);
  try { localStorage.setItem('ar-name', v); } catch (e) {}
  return v;
}
function genCode() {
  var chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', s = '';
  for (var i = 0; i < 4; i++) s += chars.charAt(Math.floor(Math.random() * chars.length));
  return s;
}
function renderLobby() {
  el.lobbyCode.textContent = app.lobby.code || '----';
  el.lobbyList.innerHTML = '';
  for (var i = 0; i < app.lobby.players.length; i++) {
    var p = app.lobby.players[i], li = document.createElement('li');
    li.textContent = p.name + (i === 0 && app.mode === 'host' ? '  (ម្ចាស់បន្ទប់)' : '');
    el.lobbyList.appendChild(li);
  }
  var isHost = app.mode === 'host';
  el.btnStartRoom.classList.toggle('hidden', !(isHost && app.lobby.ready));
  el.btnStartRoom.disabled = !(isHost && app.lobby.ready);
  el.btnStartRoom.textContent = app.lobby.players.length > 1 ? 'ចាប់ផ្ដើមលេង (' + app.lobby.players.length + ' នាក់ + បុត)' : 'ចាប់ផ្ដើមលេង (បុត ២៩)';
}
function lobbyChanged() {
  renderLobby();
  net.broadcast({ t: 'lobby', players: app.lobby.players.map(function (p) { return p.name; }) });
  if (app.lobby.ready) el.lobbyStatus.textContent = 'មាន ' + app.lobby.players.length + ' នាក់នៅក្នុងបន្ទប់។ ចុច “ចាប់ផ្ដើមលេង” ពេលណាក៏បាន។';
}

function hostCreateRoom() {
  audio.ensure();
  var code = genCode();
  app.mode = 'host'; app.netErrors = 0;
  app.lobby = { active: true, code: code, players: [{ peer: null, name: playerName(), actorId: 0 }], ready: false, inMatch: false };
  hide(el.onlineSetup); show(el.lobbyBox);
  el.lobbyStatus.textContent = 'កំពុងបើកបន្ទប់…'; el.onlineNote.textContent = '';
  renderLobby();
  net.host(code, playerName());
}
function joinRoom() {
  audio.ensure();
  var code = (el.joinCode.value || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (code.length !== 4) { el.onlineNote.textContent = 'សូមវាយលេខកូដ ៤ តួ។'; return; }
  app.mode = 'client'; app.netErrors = 0;
  app.lobby = { active: true, code: code, players: [], ready: false, inMatch: false };
  hide(el.onlineSetup); show(el.lobbyBox);
  el.lobbyCode.textContent = code; el.lobbyStatus.textContent = 'កំពុងភ្ជាប់…'; el.onlineNote.textContent = '';
  renderLobby();
  net.join(code, playerName());
}
function closeOnline() {
  net.close();
  app.lobby = { active: false, code: '', players: [], ready: false, inMatch: false };
  app.mode = app.sim || app.client ? app.mode : 'solo';
  if (app.screen === 'game' || app.screen === 'end') { exitToTitle(); return; }
  hide(el.onlinePanel); show(el.titleScreen);
  hide(el.lobbyBox); show(el.onlineSetup);
  app.mode = 'solo';
}

/* --------------------------------------------------------- match flow ---- */
function newSeed() {
  if (params.get('seed')) return parseInt(params.get('seed'), 10) | 0;
  app.matchCount++;
  return ((Date.now() & 0x7fffffff) ^ Math.imul(app.matchCount, 2654435761)) & 0x7fffffff;
}

function startSoloWithSeed(seed) {
  audio.ensure();
  app.mode = 'solo'; app.humanCount = 1; app.names = ['អ្នកលេង']; app.seed = seed | 0;
  app.sim = createSim({ seed: app.seed, humanCount: 1, names: app.names, map: map });
  beginMatch();
}
function startSolo() { startSoloWithSeed(newSeed()); }

function startHostMatch() {
  if (app.mode !== 'host' || !app.lobby || !app.lobby.ready) return;
  audio.ensure();
  var players = app.lobby.players;
  for (var i = 0; i < players.length; i++) players[i].actorId = i;
  app.humanCount = players.length;
  app.names = players.map(function (p) { return p.name; });
  app.seed = newSeed();
  app.lobby.inMatch = true;
  app.sim = createSim({ seed: app.seed, humanCount: app.humanCount, names: app.names });
  var allNames = app.sim.actors.map(function (a) { return a.name; });
  for (var k = 1; k < players.length; k++) {
    net.send(players[k].peer, { t: 'start', seed: app.seed, humanCount: app.humanCount, names: app.names, allNames: allNames, yourId: k });
  }
  app.hostEvents = []; app.snapCount = 0; app.overTicks = 0;
  beginMatch();
}

function startClientMatch(msg) {
  audio.ensure();
  app.mode = 'client';
  app.seed = msg.seed;
  app.names = msg.names || [];
  app.humanCount = msg.humanCount || 1;
  if (app.lobby) app.lobby.inMatch = true;
  var c = {
    yourId: msg.yourId, allNames: msg.allNames || msg.names || [], prev: null, next: null, prevA: null, nextA: null, prevT: 0, nextT: 0,
    loot: [], zone: { cx: 0, cz: 0, r: 320, tx: 0, tz: 0, tr: 170, left: 30, mode: 'wait', phase: 0, dps: 0 },
    phase: 'plane', over: false, alive: 30, myRank: 0, plane: { x: PLANE.sx, z: PLANE.sz, dx: PLANE.dx, dz: PLANE.dz }, planeActive: true, planeT: 0,
    pred: { init: false, x: 0, z: 0, elev: 0, speed: 0 }, lastAliveWhenAlive: 30, prevMeAlive: true, lastZ: 0, kills: 0, time: 0, ready: false
  };
  for (var i = 0; i < map.loot.length; i++) {
    var it = map.loot[i];
    c.loot.push({ id: it.id, x: it.x, z: it.z, kind: it.kind, w: it.w, rar: it.rar, ammo: it.ammo, amount: it.amount, active: true });
  }
  app.client = c;
  beginMatch();
}

function beginMatch() {
  app.screen = 'game'; app.paused = false; app.endShown = false; app.endTimer = 0;
  app.cam.yaw = Math.atan2(PLANE.dx, PLANE.dz); app.cam.pitch = -0.06;
  app.keys = {}; app.fireHeld = false; app.mouseFire = false; app.mouseDrag = null; app.btnBits = 0;
  app.stick.id = -1; app.stick.active = false; app.stick.nx = 0; app.stick.ny = 0; app.look.id = -1;
  el.stickBase.classList.remove('on'); el.stickKnob.style.transform = 'translate(0px,0px)';
  app.fx = { shots: 0, hits: 0, kills: 0 }; app.actorPos = {}; app.killFeed = []; app.dmgNums = [];
  el.killFeed.innerHTML = ''; el.dmgLayer.innerHTML = ''; el.regionTag.classList.remove('on');
  app.hostEvents = app.hostEvents || []; app.snapCount = 0; app.overTicks = 0; app.regionId = ''; app.lastHud = 0; app.hitMarkerT = 0; app.vignetteT = 0;
  app.sentInputAt = 0; app.zoneOutside = false;
  hide(el.titleScreen); hide(el.endScreen); hide(el.pauseScreen); hide(el.helpPanel); hide(el.onlinePanel);
  show(el.hud);
  audio.planeStart();
  if (document.pointerLockElement) { try { document.exitPointerLock(); } catch (e) {} }
  updateHud(hudState(), true);
}

function addStat(label, value) {
  var d = document.createElement('div'); d.className = 'st';
  var b = document.createElement('b'); b.textContent = String(value);
  var s = document.createElement('span'); s.textContent = label;
  d.appendChild(b); d.appendChild(s); el.endStats.appendChild(d);
}
function currentMatchTime() {
  if (app.mode === 'client' && app.client && app.client.next) return app.client.next.tk / 60;
  if (app.sim) return app.sim.time;
  return 0;
}
function showEnd(won, info) {
  if (app.endShown) return;
  info = info || {};
  app.endShown = true; app.screen = 'end';
  el.endTitle.textContent = won ? 'ជ័យជម្នះ!' : 'អ្នកបានដួល';
  el.endTitle.className = won ? 'won' : 'lost';
  el.endSub.textContent = won ? 'អ្នកគឺជាអ្នកចម្បាំងចុងក្រោយនៅដីខ្មែរ!' : (info.sub || 'កុំបាត់សង្ឃឹម — សាកម្តងទៀត!');
  el.endStats.innerHTML = '';
  addStat('ចំណាត់ថ្នាក់', info.rank ? '#' + info.rank : '—');
  addStat('សម្លាប់', info.kills || 0);
  addStat('ពេលវេលា', fmtTime(info.time === undefined ? currentMatchTime() : info.time));
  el.btnAgain.textContent = app.mode === 'solo' ? 'លេងម្តងទៀត' : 'ត្រឡប់ទៅម៉ឺនុយ';
  show(el.endScreen);
  audio.planeStop();
  if (won) audio.win(); else audio.lose();
  if (document.pointerLockElement) { try { document.exitPointerLock(); } catch (e) {} }
  el.dropBtn.classList.remove('on'); el.planeHint.classList.remove('on');
}

function exitToTitle() {
  try {
    if (app.mode === 'host' && app.lobby && app.lobby.inMatch && app.sim && !app.sim.over) net.broadcast({ t: 'closed' });
    if (app.mode === 'client' && app.screen === 'game' && app.lobby && app.lobby.inMatch) net.toHost({ t: 'bye' });
  } catch (e) {}
  if (app.lobby && app.lobby.active) net.close();
  app.lobby = { active: false, code: '', players: [], ready: false, inMatch: false };
  audio.planeStop();
  app.screen = 'title'; app.paused = false; app.sim = null; app.client = null; app.endShown = false; app.mode = 'solo';
  app.keys = {}; app.fireHeld = false; app.mouseFire = false; app.stick.active = false; app.look.id = -1;
  hide(el.hud); hide(el.endScreen); hide(el.pauseScreen); hide(el.onlinePanel); hide(el.helpPanel);
  hide(el.lobbyBox); show(el.onlineSetup);
  show(el.titleScreen);
  if (document.pointerLockElement) { try { document.exitPointerLock(); } catch (e) {} }
}
function restartSameSeed() {
  if (app.mode === 'client' || !app.sim) return false;
  app.sim.reset({ seed: app.seed, humanCount: app.humanCount, names: app.names });
  app.hostEvents = []; app.snapCount = 0; app.overTicks = 0;
  beginMatch();
  return true;
}
function pauseGame() {
  if (app.screen !== 'game' || app.paused) return;
  app.paused = true;
  el.btnMute2.textContent = 'សំឡេង: ' + (audio.isMuted() ? 'បិទ' : 'បើក');
  show(el.pauseScreen);
  app.keys = {}; app.fireHeld = false; app.mouseFire = false;
  if (document.pointerLockElement) { try { document.exitPointerLock(); } catch (e) {} }
}
function resumeGame() {
  if (!app.paused) return;
  app.paused = false;
  hide(el.pauseScreen);
}
function togglePause() { if (app.paused) resumeGame(); else pauseGame(); }
function toggleMute() {
  var m = audio.setMuted(!audio.isMuted());
  el.btnMute.textContent = m ? '🔇' : '🔊';
  el.btnMute2.textContent = 'សំឡេង: ' + (m ? 'បិទ' : 'បើក');
  return m;
}

/* ------------------------------------------------------------- input ----- */
function markTouch() {
  if (app.touch) return;
  app.touch = true;
  document.body.classList.add('touch');
}
window.addEventListener('touchstart', markTouch, { passive: true });

window.addEventListener('keydown', function (ev) {
  var c = ev.code;
  if (app.screen === 'game' && !app.paused) {
    if (c === 'Space') { app.btnBits |= BTN.JUMP; ev.preventDefault(); }
    else if (c === 'KeyR') app.btnBits |= BTN.RELOAD;
    else if (c === 'KeyF') app.btnBits |= BTN.HEAL;
    else if (c === 'KeyQ') app.btnBits |= BTN.SWAP;
    else if (c === 'KeyE') app.btnBits |= BTN.DROP;
    else if (c === 'KeyP') togglePause();
    else if (c === 'KeyM') toggleMute();
    else if (c === 'Escape') togglePause();
  } else if (app.screen === 'game' && app.paused) {
    if (c === 'Escape' || c === 'KeyP') resumeGame();
  }
  app.keys[c] = true;
  if (c === 'Escape') app.keys[c] = false;
});
window.addEventListener('keyup', function (ev) { app.keys[ev.code] = false; });
window.addEventListener('blur', function () {
  app.keys = {}; app.mouseFire = false; app.fireHeld = false; app.mouseDrag = null;
  if (app.screen === 'game' && !app.paused) pauseGame();
});
document.addEventListener('visibilitychange', function () {
  if (document.hidden && app.screen === 'game' && !app.paused) pauseGame();
});
document.addEventListener('pointerlockchange', function () {
  app.lockAt = performance.now() / 1000;
  if (document.pointerLockElement !== canvas) { app.mouseDrag = null; }
});

canvas.addEventListener('mousedown', function (ev) {
  if (app.screen !== 'game' || app.paused) return;
  if (document.pointerLockElement !== canvas) {
    try { var p = canvas.requestPointerLock(); if (p && p.catch) p.catch(function () {}); } catch (e) {}
  }
  if (ev.button === 0) { app.mouseFire = true; app.mouseDrag = { x: ev.clientX, y: ev.clientY }; ev.preventDefault(); }
});
window.addEventListener('mouseup', function (ev) {
  if (ev.button === 0) { app.mouseFire = false; app.mouseDrag = null; }
});
document.addEventListener('mousemove', function (ev) {
  if (app.screen !== 'game' || app.paused) return;
  var dx = 0, dy = 0;
  if (document.pointerLockElement === canvas) {
    var lim = (performance.now() / 1000 - app.lockAt < 0.3) ? 18 : 75;
    dx = clamp(ev.movementX || 0, -lim, lim); dy = clamp(ev.movementY || 0, -lim, lim);
  } else if (app.mouseDrag) {
    dx = ev.clientX - app.mouseDrag.x; dy = ev.clientY - app.mouseDrag.y;
    app.mouseDrag.x = ev.clientX; app.mouseDrag.y = ev.clientY;
  }
  if (dx || dy) {
    app.cam.yaw -= dx * 0.0026;
    app.cam.pitch = clamp(app.cam.pitch - dy * 0.0022, -1.0, 0.75);
  }
});
canvas.addEventListener('contextmenu', function (ev) { ev.preventDefault(); });

/* joystick */
el.stickZone.addEventListener('pointerdown', function (ev) {
  if (app.stick.id !== -1) return;
  app.stick.id = ev.pointerId;
  app.stick.cx = ev.clientX; app.stick.cy = ev.clientY;
  var r = el.stickZone.getBoundingClientRect();
  var lx = ev.clientX - r.left, ly = ev.clientY - r.top;
  el.stickBase.style.left = lx + 'px'; el.stickBase.style.top = ly + 'px';
  el.stickBase.classList.add('on');
  app.stick.active = true; app.stick.nx = 0; app.stick.ny = 0;
  el.stickKnob.style.transform = 'translate(0px,0px)';
  try { el.stickZone.setPointerCapture(ev.pointerId); } catch (e) {}
  ev.preventDefault();
});
el.stickZone.addEventListener('pointermove', function (ev) {
  if (ev.pointerId !== app.stick.id) return;
  var dx = ev.clientX - app.stick.cx, dy = ev.clientY - app.stick.cy;
  var maxR = 54, len = Math.sqrt(dx * dx + dy * dy);
  if (len > maxR) { dx *= maxR / len; dy *= maxR / len; }
  app.stick.nx = dx / maxR; app.stick.ny = dy / maxR;
  el.stickKnob.style.transform = 'translate(' + Math.round(dx) + 'px,' + Math.round(dy) + 'px)';
});
function endStick(ev) {
  if (ev.pointerId !== app.stick.id) return;
  app.stick.id = -1; app.stick.active = false; app.stick.nx = 0; app.stick.ny = 0;
  el.stickBase.classList.remove('on');
  el.stickKnob.style.transform = 'translate(0px,0px)';
}
el.stickZone.addEventListener('pointerup', endStick);
el.stickZone.addEventListener('pointercancel', endStick);

/* look drag */
el.lookZone.addEventListener('pointerdown', function (ev) {
  if (app.look.id !== -1) return;
  app.look.id = ev.pointerId; app.look.x = ev.clientX; app.look.y = ev.clientY;
  try { el.lookZone.setPointerCapture(ev.pointerId); } catch (e) {}
  ev.preventDefault();
});
el.lookZone.addEventListener('pointermove', function (ev) {
  if (ev.pointerId !== app.look.id) return;
  var dx = ev.clientX - app.look.x, dy = ev.clientY - app.look.y;
  app.look.x = ev.clientX; app.look.y = ev.clientY;
  app.cam.yaw -= dx * 0.0044;
  app.cam.pitch = clamp(app.cam.pitch - dy * 0.0034, -1.0, 0.75);
});
function endLook(ev) { if (ev.pointerId === app.look.id) app.look.id = -1; }
el.lookZone.addEventListener('pointerup', endLook);
el.lookZone.addEventListener('pointercancel', endLook);

/* touch buttons */
function holdBtn(btn, on, off) {
  btn.addEventListener('pointerdown', function (ev) { ev.preventDefault(); btn.classList.add('on'); if (on) on(); });
  var up = function () { btn.classList.remove('on'); if (off) off(); };
  btn.addEventListener('pointerup', up); btn.addEventListener('pointercancel', up); btn.addEventListener('pointerleave', up);
}
holdBtn(el.btnFire, function () { app.fireHeld = true; audio.ensure(); }, function () { app.fireHeld = false; });
function tapBtn(btn, fn) {
  btn.addEventListener('pointerdown', function (ev) { ev.preventDefault(); btn.classList.add('on'); fn(); });
  var up = function () { btn.classList.remove('on'); };
  btn.addEventListener('pointerup', up); btn.addEventListener('pointercancel', up); btn.addEventListener('pointerleave', up);
}
tapBtn(el.btnReload, function () { app.btnBits |= BTN.RELOAD; });
tapBtn(el.btnHeal, function () { app.btnBits |= BTN.HEAL; });
tapBtn(el.btnJump, function () { app.btnBits |= BTN.JUMP; });
tapBtn(el.btnSwap, function () { app.btnBits |= BTN.SWAP; });
tapBtn(el.dropBtn, function () { app.btnBits |= BTN.DROP; });

el.btnPause.addEventListener('click', function () { togglePause(); });
el.btnMute.addEventListener('click', function () { toggleMute(); });
el.btnResume.addEventListener('click', function () { audio.ui(); resumeGame(); });
el.btnMute2.addEventListener('click', function () { toggleMute(); });
el.btnExitPause.addEventListener('click', function () { audio.ui(); app.paused = false; hide(el.pauseScreen); exitToTitle(); });
el.btnAgain.addEventListener('click', function () {
  audio.ui();
  if (app.mode === 'solo') startSoloWithSeed(newSeed());
  else exitToTitle();
});
el.btnExit.addEventListener('click', function () { audio.ui(); exitToTitle(); });

/* menu buttons */
el.btnSolo.addEventListener('click', function () { audio.ui(); audio.ensure(); startSolo(); });
el.btnOnline.addEventListener('click', function () { audio.ui(); audio.ensure(); el.onlineNote.textContent = ''; hide(el.titleScreen); hide(el.lobbyBox); show(el.onlineSetup); show(el.onlinePanel); });
el.btnHelp.addEventListener('click', function () { audio.ui(); show(el.helpPanel); });
el.btnHelpClose.addEventListener('click', function () { audio.ui(); hide(el.helpPanel); });
el.onlineClose.addEventListener('click', function () { audio.ui(); closeOnline(); });
el.btnCreate.addEventListener('click', function () { audio.ui(); hostCreateRoom(); });
el.btnJoin.addEventListener('click', function () { audio.ui(); joinRoom(); });
el.btnLeaveRoom.addEventListener('click', function () { audio.ui(); closeOnline(); });
el.btnStartRoom.addEventListener('click', function () { audio.ui(); startHostMatch(); });
el.joinCode.addEventListener('input', function () { el.joinCode.value = el.joinCode.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4); });
el.joinCode.addEventListener('keydown', function (ev) { if (ev.key === 'Enter') joinRoom(); });

function localInputWorld() {
  var yaw = app.cam.yaw, fwd = 0, strafe = 0;
  if (app.stick.active) { strafe += app.stick.nx; fwd += -app.stick.ny; }
  if (app.keys['KeyW'] || app.keys['ArrowUp']) fwd += 1;
  if (app.keys['KeyS'] || app.keys['ArrowDown']) fwd -= 1;
  if (app.keys['KeyD']) strafe += 1;
  if (app.keys['KeyA']) strafe -= 1;
  if (app.keys['ArrowLeft']) { app.cam.yaw += 0.05; yaw = app.cam.yaw; }
  if (app.keys['ArrowRight']) { app.cam.yaw -= 0.05; yaw = app.cam.yaw; }
  var ml = Math.sqrt(fwd * fwd + strafe * strafe);
  if (ml > 1) { fwd /= ml; strafe /= ml; }
  return {
    wx: Math.sin(yaw) * fwd - Math.cos(yaw) * strafe,
    wz: Math.cos(yaw) * fwd + Math.sin(yaw) * strafe,
    yaw: yaw, pitch: app.cam.pitch,
    fire: app.fireHeld || app.mouseFire || !!app.keys['KeyJ'],
    assist: app.touch,
    buttons: app.btnBits
  };
}

/* ------------------------------------------------------- sim update ------ */
function updateSim(dt, spectate) {
  var sim = app.sim;
  if (!sim) return;
  var inp = spectate ? { wx: 0, wz: 0, yaw: app.cam.yaw, pitch: 0, fire: false, assist: false, buttons: 0 } : localInputWorld();
  var bits = spectate ? 0 : app.btnBits; app.btnBits = 0;
  for (var s = 0; s < SPEED; s++) {
    if (sim.over) break;
    sim.input.wx = inp.wx; sim.input.wz = inp.wz; sim.input.yaw = inp.yaw; sim.input.pitch = inp.pitch;
    sim.input.fire = inp.fire; sim.input.assist = inp.assist;
    if (s === 0 && bits) sim.input.buttons |= bits;
    stepSim(sim, 1 / 60);
    var ev = drainEvents(sim);
    if (ev.length) {
      handleEvents(ev, 0);
      if (app.mode === 'host') {
        for (var i = 0; i < ev.length; i++) app.hostEvents.push(ev[i]);
        if (app.hostEvents.length > 240) app.hostEvents.splice(0, app.hostEvents.length - 240);
      }
    }
  }
  if (app.mode === 'host') hostBroadcastTick();
  if (spectate) return;
  if (sim.over) {
    app.endTimer += dt * SPEED;
    if (app.endTimer > 0.9 && !app.endShown) {
      var me = sim.actors[0];
      showEnd(sim.status === 'won', { kills: me.kills, rank: sim.rank || me.rank || (sim.status === 'won' ? 1 : 0), alive: aliveCount(sim) });
    }
  } else if (app.humanCount > 1) {
    var me2 = sim.actors[0];
    if (!me2.alive) {
      app.endTimer += dt * SPEED;
      if (app.endTimer > 0.9 && !app.endShown) showEnd(false, { kills: me2.kills, rank: me2.rank || sim.rank || 0, alive: aliveCount(sim) });
    } else app.endTimer = 0;
  }
}

function snapshotOf(sim) {
  var z = sim.zone, actors = [];
  for (var k = 0; k < sim.actors.length; k++) {
    var a = sim.actors[k], sl = a.slots[a.cur];
    actors.push([a.id, r1(a.x), r1(a.z), r1(a.y), r2(a.yaw), Math.round(a.hp), Math.round(a.armor), a.alive ? 1 : 0, a.state, sl ? sl.w : '', a.kills,
      (sim.time - a.lastShotT < 0.45) ? 1 : 0, r2(a.elev || 0), a.kind === 'local' ? 2 : (a.kind === 'remote' ? 1 : 0), sl ? sl.mag : 0,
      sl ? (a.ammo[WEAPONS[sl.w].ammo] || 0) : 0, a.meds, (a.reloadT > 0 ? 1 : 0) | (a.healT > 0 ? 2 : 0), sl ? (sl.rar || 0) : 0, r2(a.yaw)]);
  }
  var bits = '';
  for (var i = 0; i < sim.loot.length; i++) bits += sim.loot[i].active ? '1' : '0';
  var ev = app.hostEvents; app.hostEvents = [];
  return {
    t: 'snap', tk: sim.tick, st: sim.status, ov: sim.over ? 1 : 0, al: aliveCount(sim), ph: sim.phase, pt: r2(sim.planeT), pA: sim.planeActive ? 1 : 0,
    pa: r1(sim.plane.x), pz: r1(sim.plane.z), pd: [r3(sim.plane.dx), r3(sim.plane.dz)],
    z: [r1(z.cx), r1(z.cz), r1(z.r), r1(z.tx), r1(z.tz), r1(z.tr), r1(z.left), z.mode === 'shrink' ? 1 : (z.mode === 'done' ? 2 : 0), z.phase, z.dps],
    a: actors, l: bits, ev: ev
  };
}
function hostBroadcastTick() {
  if (app.mode !== 'host' || !app.sim) return;
  app.snapCount++;
  if (app.snapCount % 6 !== 0) return;
  if (app.sim.over) {
    app.overTicks++;
    if (app.overTicks > 22) return;
  }
  net.broadcast(snapshotOf(app.sim));
}

/* ------------------------------------------------------ client update ---- */
function updateClient(dt) {
  var c = app.client;
  if (!c) return;
  var inp = localInputWorld();
  var bits = app.btnBits;
  var now = performance.now() / 1000;
  var me = c.nextA ? actorIn(c.nextA, c.yourId) : null;
  var pred = c.pred;
  if (me && me.alive && me.state === 'ground') {
    if (!pred.init) { pred.init = true; pred.x = me.x; pred.z = me.z; }
    var gi = groundInfo(map, pred.x, pred.z);
    var sp = 5.2 * (gi.water ? 0.62 : 1);
    var wx = inp.wx, wz = inp.wz;
    var ml = Math.sqrt(wx * wx + wz * wz);
    if (ml > 1) { wx /= ml; wz /= ml; ml = 1; }
    var nx = pred.x + wx * sp * ml * dt, nz = pred.z + wz * sp * ml * dt;
    var res = resolveCircle(grid, map.colliders, nx, nz, 0.42);
    var cl = clampToMap(res[0], res[1]);
    var mdx = cl[0] - pred.x, mdz = cl[1] - pred.z;
    pred.speed = Math.sqrt(mdx * mdx + mdz * mdz) / dt;
    pred.x = cl[0]; pred.z = cl[1]; pred.elev = gi.elev;
    var dd = Math.sqrt(dist2(pred.x, pred.z, me.x, me.z));
    if (dd > 7) { pred.x = me.x; pred.z = me.z; }
    else if (dd > 1.0) { var k = Math.min(1, dt * 5); pred.x += (me.x - pred.x) * k; pred.z += (me.z - pred.z) * k; }
  } else if (me) {
    pred.init = false; pred.x = me.x; pred.z = me.z; pred.speed = 0; pred.elev = me.elev || 0;
  }
  if (now - app.sentInputAt >= 0.05) {
    app.sentInputAt = now;
    net.toHost({ t: 'in', wx: inp.wx, wz: inp.wz, yaw: inp.yaw, pitch: inp.pitch, fire: inp.fire, assist: inp.assist, buttons: bits });
    app.btnBits = 0;
  }
  checkClientEnd();
}

function applySnapshot(snap) {
  var c = app.client;
  if (!c) return;
  var now = performance.now() / 1000;
  var arr = [];
  for (var i = 0; i < snap.a.length; i++) {
    var t = snap.a[i];
    arr.push({
      id: t[0], x: t[1], z: t[2], y: t[3], yaw: t[4], hp: t[5], armor: t[6], alive: !!t[7], state: t[8], weapon: t[9] || 'pistol',
      kills: t[10], aiming: !!t[11], elev: t[12], kind: t[13], mag: t[14], reserve: t[15], meds: t[16], flags: t[17], rar: t[18]
    });
  }
  if (c.next) { c.prev = c.next; c.prevA = c.nextA; c.prevT = c.nextT; }
  else { c.prev = snap; c.prevA = arr; c.prevT = now; }
  c.next = snap; c.nextA = arr; c.nextT = now;
  c.phase = snap.ph; c.over = !!snap.ov; c.alive = snap.al; c.time = snap.tk / 60;
  c.zone = {
    cx: snap.z[0], cz: snap.z[1], r: snap.z[2], tx: snap.z[3], tz: snap.z[4], tr: snap.z[5], left: snap.z[6],
    mode: snap.z[7] === 1 ? 'shrink' : (snap.z[7] === 2 ? 'done' : 'wait'), phase: snap.z[8], dps: snap.z[9]
  };
  c.plane = { x: snap.pa, z: snap.pz, dx: snap.pd[0], dz: snap.pd[1] };
  c.planeActive = !!snap.pA; c.planeT = snap.pt;
  var bits = snap.l || '';
  for (var k = 0; k < bits.length; k++) {
    if (!c.loot[k]) c.loot[k] = { id: k, x: 0, z: 0, kind: 'weapon', w: 'pistol', rar: 0, active: false };
    c.loot[k].active = bits.charAt(k) === '1';
  }
  if (snap.ev && snap.ev.length) {
    for (var e = 0; e < snap.ev.length; e++) {
      if (snap.ev[e].type === 'lootSpawn') { var it = snap.ev[e].item; c.loot[it.id] = it; }
    }
    handleEvents(snap.ev, c.yourId);
  }
  var me = actorIn(arr, c.yourId);
  if (me) {
    if (me.alive) { c.lastAliveWhenAlive = snap.al; c.prevMeAlive = true; }
  }
}
function checkClientEnd() {
  var c = app.client;
  if (!c || app.endShown || !c.nextA) return;
  var me = actorIn(c.nextA, c.yourId);
  if (!me) return;
  if (!me.alive && c.prevMeAlive !== false) {
    c.prevMeAlive = false;
    showEnd(false, { kills: me.kills, rank: c.lastAliveWhenAlive || (c.next.al + 1), alive: c.next.al });
  } else if (c.over && me.alive && c.next.al <= 1) {
    showEnd(true, { kills: me.kills, rank: 1, alive: 1 });
  }
  if (me.alive) c.prevMeAlive = true;
}

/* --------------------------------------------------------- events -------- */
function localPos() {
  if (app.mode === 'client' && app.client) {
    return { x: app.client.pred.init ? app.client.pred.x : 0, z: app.client.pred.z, y: app.client.pred.elev || 0 };
  }
  if (app.sim) { var me = app.sim.actors[0]; return { x: me.x, z: me.z, y: (me.elev || 0) + me.y }; }
  return { x: 0, z: 0, y: 0 };
}
function actorNameFor(id) {
  if (!id || id < 0) return 'រង្វង់ភ្លើង';
  if (app.mode === 'client' && app.client) return app.client.allNames[id] || ('អ្នកលេង ' + (id + 1));
  if (app.sim && app.sim.actors[id]) return app.sim.actors[id].name;
  return 'អ្នកលេង ' + (id + 1);
}
function actorPosFor(id) {
  if (app.mode === 'client' && app.client) {
    var a = app.client.nextA ? actorIn(app.client.nextA, id) : null;
    return a ? { x: a.x, y: (a.elev || 0) + a.y, z: a.z } : null;
  }
  if (app.sim && app.sim.actors[id]) { var b = app.sim.actors[id]; return { x: b.x, y: (b.elev || 0) + b.y, z: b.z }; }
  return null;
}
function toast(text, ms) {
  el.toast.textContent = text;
  el.toast.classList.add('on');
  clearTimeout(app.toastTimer);
  app.toastTimer = setTimeout(function () { el.toast.classList.remove('on'); }, ms || 1900);
}
function hitmark() { el.hitmarker.classList.add('on'); app.hitMarkerT = 0.13; }
function hurtFlash() { el.vignette.classList.add('on'); app.vignetteT = 0.28; }
function addDmgNumber(dmg, wx, wy, wz, kill) {
  if (app.dmgNums.length >= 8) {
    var old = app.dmgNums.shift();
    if (old.el.parentNode) old.el.parentNode.removeChild(old.el);
  }
  var d = document.createElement('div');
  d.className = 'dmg' + (kill ? ' kill' : '');
  d.textContent = (kill ? '☠ ' : '') + Math.max(1, Math.round(dmg));
  el.dmgLayer.appendChild(d);
  app.dmgNums.push({ el: d, x: wx, y: wy, z: wz, t: 0.8 });
}
function addKillFeed(e, localId) {
  var row = document.createElement('div');
  row.className = 'kf' + ((e.k === localId || e.v === localId) ? ' me' : '');
  var b1 = document.createElement('b');
  b1.textContent = e.k === localId ? 'អ្នក' : actorNameFor(e.k);
  var mid = document.createElement('span');
  mid.textContent = e.w === 'zone' ? '  ⚡  ' : '  ➤  ';
  var b2 = document.createElement('span');
  b2.textContent = e.v === localId ? 'អ្នក' : actorNameFor(e.v);
  row.appendChild(b1); row.appendChild(mid); row.appendChild(b2);
  el.killFeed.insertBefore(row, el.killFeed.firstChild);
  app.killFeed.unshift({ el: row, t: 6 });
  while (app.killFeed.length > 4) {
    var rm = app.killFeed.pop();
    if (rm.el.parentNode) rm.el.parentNode.removeChild(rm.el);
  }
}
function pickupText(e) {
  if (e.kind === 'weapon') return 'បានយក ' + WEAPONS[e.w].name + (e.rar ? ' (' + RARITY_NAME[e.rar] + ')' : '');
  if (e.kind === 'ammo') return 'បានយក ' + AMMO_NAMES[e.ammo] + ' +' + e.amount;
  if (e.kind === 'med') return 'បានយកថ្នាំព្យាបាល +1';
  if (e.kind === 'armor') return 'បានពាក់អាវក្រោះ +60';
  return '';
}

function handleEvents(events, localId) {
  var lp = localPos();
  for (var i = 0; i < events.length; i++) {
    var e = events[i];
    if (e.type === 'shot') {
      if (e.a === localId) app.fx.shots++;
      if (e.p === 0) {
        var dx = e.ox - lp.x, dz = e.oz - lp.z;
        var dist = Math.sqrt(dx * dx + dz * dz);
        var vol = clamp(1 - dist / 75, 0, 1);
        if (e.a === localId) vol = 1;
        audio.shot(e.w, vol);
      }
    } else if (e.type === 'hit') {
      if (e.by === localId) {
        app.fx.hits++;
        hitmark();
        audio.hit(0.9);
        var pos = actorPosFor(e.a);
        if (pos) addDmgNumber(e.dmg, pos.x, pos.y + 1.95, pos.z, false);
      }
      if (e.a === localId) { audio.hurt(0.85); hurtFlash(); }
    } else if (e.type === 'kill') {
      if (e.k === localId) app.fx.kills++;
      addKillFeed(e, localId);
      if (e.k === localId) {
        audio.kill();
        var pv = actorPosFor(e.v);
        if (pv) addDmgNumber(0, pv.x, pv.y + 2.0, pv.z, true);
      }
      if (e.v === localId) { audio.hurt(1); hurtFlash(); }
    } else if (e.type === 'reload') {
      if (e.a === localId) audio.reload();
    } else if (e.type === 'reloaded') {
      if (e.a === localId) audio.reloaded();
    } else if (e.type === 'pickup') {
      if (e.a === localId) { audio.pickup(); if (e.kind === 'weapon' || e.kind === 'armor') toast(pickupText(e)); }
    } else if (e.type === 'healStart') {
      if (e.a === localId) toast('កំពុងព្យាបាល…', 1500);
    } else if (e.type === 'heal') {
      if (e.a === localId) { audio.heal(); toast('ព្យាបាលឈាម +៤០'); }
    } else if (e.type === 'swap') {
      if (e.a === localId) audio.reload();
    } else if (e.type === 'zoneStart') {
      toast(e.phase === 0 ? 'រង្វង់សុវត្ថិភាពចាប់ផ្ដើមបិទ!' : 'រង្វង់បិទបន្តិចម្តងៗ! រត់ចូលរង្វង់', 2200);
      audio.zoneWarn();
    } else if (e.type === 'zoneWait') {
      toast('រង្វង់បន្ទាប់នឹងបិទឆាប់ៗ', 1800);
    } else if (e.type === 'land') {
      if (e.a === localId) audio.land();
    } else if (e.type === 'drop') {
      if (e.a === localId) { audio.planeStop(); audio.land(); }
    }
  }
  renderer.pushEvents(events, localId);
}

/* ------------------------------------------------------------- HUD ------- */
function hudState() {
  if (app.mode === 'client' && app.client) {
    var c = app.client, me = c.nextA ? actorIn(c.nextA, c.yourId) : null;
    if (!me) return null;
    var pr = c.pred;
    return {
      state: me.state, alive: c.alive, kills: me.kills, hp: me.hp, armor: me.armor, weapon: me.weapon, rar: me.rar, mag: me.mag, reserve: me.reserve,
      other: null, meds: me.meds, reloadT: (me.flags & 1) ? 1 : 0, healT: (me.flags & 2) ? 1 : 0, phase: c.phase, over: c.over,
      x: pr.init ? pr.x : me.x, z: pr.init ? pr.z : me.z, yaw: app.cam.yaw, zone: c.zone, plane: c.planeActive,
      px: pr.init ? pr.x : me.x, pz: pr.init ? pr.z : me.z, aliveMe: me.alive
    };
  }
  var sim = app.sim;
  if (!sim) return null;
  var a = sim.actors[0], sl = a.slots[a.cur], other = a.slots[1 - a.cur], z = sim.zone;
  return {
    state: a.state, alive: aliveCount(sim), kills: a.kills, hp: a.hp, armor: a.armor, weapon: sl ? sl.w : null, rar: sl ? sl.rar : 0,
    mag: sl ? sl.mag : 0, reserve: sl ? (a.ammo[WEAPONS[sl.w].ammo] || 0) : 0, other: other ? other.w : null, meds: a.meds,
    reloadT: a.reloadT, healT: a.healT, phase: sim.phase, over: sim.over, x: a.x, z: a.z, yaw: app.cam.yaw,
    zone: z, plane: sim.planeActive, px: a.x, pz: a.z, aliveMe: a.alive
  };
}

function updateHud(st, force) {
  if (!st) return;
  var z = st.zone;
  el.statAlive.textContent = String(st.alive);
  el.statKills.textContent = String(st.kills);
  var left = Math.max(0, z.left);
  if (z.mode === 'shrink') { el.zoneTimer.textContent = 'រង្វង់កំពុងបិទ! ' + fmtTime(left); el.zoneTimer.classList.add('shrink'); }
  else if (z.mode === 'done') { el.zoneTimer.textContent = 'រង្វង់បិទអស់ហើយ!'; el.zoneTimer.classList.add('shrink'); }
  else { el.zoneTimer.textContent = 'រង្វង់បិទក្នុង ' + fmtTime(left); el.zoneTimer.classList.remove('shrink'); }
  var out = st.state === 'ground' && Math.sqrt(dist2(st.x, st.z, z.cx, z.cz)) > z.r && (z.phase > 0 || z.mode === 'shrink');
  el.zoneWarn.classList.toggle('on', out);
  el.zoneTint.classList.toggle('on', out);
  el.hpFill.style.width = clamp(st.hp, 0, 100) + '%';
  el.hpText.textContent = String(Math.max(0, Math.round(st.hp)));
  el.armorFill.style.width = clamp(st.armor, 0, 100) + '%';
  el.armorText.textContent = String(Math.max(0, Math.round(st.armor)));
  var nm = 'គ្មានអាវុធ';
  if (st.weapon) nm = WEAPONS[st.weapon].name + (st.rar ? ' · ' + RARITY_NAME[st.rar] : '');
  if (st.reloadT > 0.05) nm = 'កំពុងដាក់គ្រាប់…';
  el.weaponName.textContent = nm;
  el.weaponAmmo.innerHTML = st.mag + ' <small>/ ' + st.reserve + '</small>';
  el.weaponOther.textContent = 'ថ្នាំ ' + st.meds + ' · ប្តូរ: ' + (st.other ? WEAPONS[st.other].name : '—');
  el.weaponBox.classList.toggle('plane', st.state === 'plane');
  var inPlane = st.state === 'plane' && app.screen === 'game' && !app.paused && !app.endShown && (app.mode !== 'client' || app.client.next);
  el.dropBtn.classList.toggle('on', inPlane);
  el.planeHint.classList.toggle('on', inPlane);
  el.crosshair.style.display = st.state === 'ground' ? 'block' : 'none';
  if (st.healT > 0) { el.healBar.classList.add('on'); el.healFill.style.width = clamp((1 - st.healT / 1.7) * 100, 0, 100) + '%'; }
  else el.healBar.classList.remove('on');
  /* region name */
  if (st.state === 'ground') {
    var ar = areaAt(map, st.x, st.z);
    var rid = ar ? ar.id : '';
    if (rid && rid !== app.regionId) {
      app.regionId = rid; app.regionT = 2.4;
      el.regionTag.textContent = ar.name; el.regionTag.classList.add('on');
    }
  }
  drawMinimap(st);
}

function drawMinimap(st) {
  var size = 264, R = BOUND_R + 14, S = size / (2 * R);
  function mx(x) { return (x + R) * S; }
  function mz(z) { return (z + R) * S; }
  mmCtx.clearRect(0, 0, size, size);
  mmCtx.drawImage(miniBase, 0, 0, size, size);
  var z = st.zone;
  mmCtx.setLineDash([7, 6]);
  mmCtx.strokeStyle = '#8fe0ff'; mmCtx.lineWidth = 2.5;
  mmCtx.beginPath(); mmCtx.arc(mx(z.tx), mz(z.tz), Math.max(1.5, z.tr * S), 0, Math.PI * 2); mmCtx.stroke();
  mmCtx.setLineDash([]);
  mmCtx.strokeStyle = '#ffffff'; mmCtx.lineWidth = 3;
  mmCtx.beginPath(); mmCtx.arc(mx(z.cx), mz(z.cz), Math.max(1.5, z.r * S), 0, Math.PI * 2); mmCtx.stroke();
  if (app.mode !== 'client' && app.sim) {
    for (var i = 0; i < app.sim.actors.length; i++) {
      var a = app.sim.actors[i];
      if (i === 0 || !a.alive || a.kind !== 'remote') continue;
      mmCtx.fillStyle = '#5fb8ff';
      mmCtx.beginPath(); mmCtx.arc(mx(a.x), mz(a.z), 4.5, 0, Math.PI * 2); mmCtx.fill();
    }
  } else if (app.client && app.client.nextA) {
    for (var k = 0; k < app.client.nextA.length; k++) {
      var o = app.client.nextA[k];
      if (o.id === app.client.yourId || !o.alive || o.kind === 0) continue;
      mmCtx.fillStyle = '#5fb8ff';
      mmCtx.beginPath(); mmCtx.arc(mx(o.x), mz(o.z), 4.5, 0, Math.PI * 2); mmCtx.fill();
    }
  }
  mmCtx.save();
  mmCtx.translate(mx(st.px), mz(st.pz));
  mmCtx.rotate(Math.PI - st.yaw);
  mmCtx.fillStyle = '#ffe08a'; mmCtx.strokeStyle = '#3a2508'; mmCtx.lineWidth = 2.5;
  mmCtx.beginPath(); mmCtx.moveTo(0, -11); mmCtx.lineTo(8, 8); mmCtx.lineTo(0, 4); mmCtx.lineTo(-8, 8); mmCtx.closePath(); mmCtx.fill(); mmCtx.stroke();
  mmCtx.restore();
  mmCtx.textAlign = 'center'; mmCtx.textBaseline = 'middle';
  mmCtx.font = 'bold 18px "Noto Sans Khmer","Khmer OS Battambang",sans-serif';
  for (var j = 0; j < map.areas.length; j++) {
    var ar = map.areas[j];
    var ly = mz(ar.z) - (ar.id === 'temple' ? 0 : 26);
    mmCtx.lineWidth = 4; mmCtx.strokeStyle = 'rgba(0,0,0,0.72)'; mmCtx.strokeText(ar.name, mx(ar.x), ly);
    mmCtx.fillStyle = '#fff3d9'; mmCtx.fillText(ar.name, mx(ar.x), ly);
  }
}

/* --------------------------------------------------------- view build ---- */
function buildView(dtR) {
  var v = {
    t: app.t, mode: 'orbit', camYaw: app.cam.yaw, camPitch: app.cam.pitch, actors: null, loot: null, zone: null, showZone: false,
    plane: null, planeMesh: false, px: 0, py: 0, pz: 0
  };
  if (app.screen === 'title') return v;
  if (app.mode === 'client' && app.client) {
    var c = app.client;
    if (!c.nextA) return v;
    var now = performance.now() / 1000;
    var span = Math.max(0.03, c.nextT - c.prevT);
    var k = clamp((now - 0.05 - c.prevT) / span, 0, 1.4);
    if (k > 1) k = 1;
    var list = [];
    var meSnap = null, myRendered = null;
    for (var i = 0; i < c.nextA.length; i++) {
      var a = c.nextA[i], b = c.prevA[i] || a;
      var isMe = a.id === c.yourId;
      var x = b.x + (a.x - b.x) * k, z = b.z + (a.z - b.z) * k, y = b.y + (a.y - b.y) * k;
      if (Math.abs(a.x - b.x) + Math.abs(a.z - b.z) > 25) { x = a.x; z = a.z; }
      var yaw = b.yaw + wrapAngle(a.yaw - b.yaw) * k;
      var elev = b.elev + (a.elev - b.elev) * k;
      var speed = a.alive && a.state === 'ground' ? Math.sqrt(dist2(a.x, b.x, a.z, b.z)) / span : 0;
      if (isMe) {
        meSnap = a;
        if (c.pred.init && a.alive && a.state === 'ground') {
          x = c.pred.x; z = c.pred.z; elev = c.pred.elev || 0; speed = c.pred.speed || 0;
        }
        myRendered = { x: x, y: (elev || 0) + y, z: z };
      }
      list.push({ id: a.id, x: x, z: z, y: y, elev: elev || 0, yaw: yaw, state: a.state, alive: a.alive, weapon: a.weapon, aiming: a.aiming, speed: Math.min(8, speed), inWater: false });
    }
    v.actors = list; v.loot = c.loot; v.zone = c.zone; v.showZone = c.phase !== 'plane';
    v.planeMesh = c.planeActive; v.plane = c.plane;
    if (meSnap && meSnap.state === 'plane') v.mode = 'plane';
    else if (meSnap && meSnap.state === 'fall') v.mode = 'fall';
    else if (meSnap && meSnap.alive) v.mode = 'follow';
    else v.mode = 'dead';
    if (myRendered) { v.px = myRendered.x; v.py = myRendered.y; v.pz = myRendered.z; }
    return v;
  }
  var sim = app.sim;
  if (!sim) return v;
  var me = sim.actors[0], list2 = [];
  for (var j = 0; j < sim.actors.length; j++) {
    var o = sim.actors[j];
    var sp = 0;
    if (o.alive && o.state === 'ground') {
      var prev = app.actorPos[o.id];
      if (prev && dtR > 0) sp = Math.min(8, Math.sqrt(dist2(o.x, prev.x, o.z, prev.z)) / dtR);
      app.actorPos[o.id] = { x: o.x, z: o.z };
    }
    var sl = o.slots[o.cur];
    list2.push({
      id: o.id, x: o.x, z: o.z, y: o.y, elev: o.elev || 0, yaw: o.yaw, state: o.state, alive: o.alive, weapon: sl ? sl.w : 'pistol',
      aiming: o.state === 'ground' && (sim.time - o.lastShotT < 0.45), speed: sp, inWater: o.inWater
    });
  }
  v.actors = list2; v.loot = sim.loot; v.zone = sim.zone; v.showZone = sim.phase !== 'plane';
  v.planeMesh = sim.planeActive; v.plane = sim.plane;
  if (me.state === 'plane') v.mode = 'plane';
  else if (me.state === 'fall') v.mode = 'fall';
  else if (me.alive) v.mode = 'follow';
  else v.mode = 'dead';
  v.px = me.x; v.py = (me.elev || 0) + me.y; v.pz = me.z;
  return v;
}

/* --------------------------------------------------------- render loop --- */
var lastFrameS = 0;
function renderFrame() {
  if (!renderer) return;
  var nowS = performance.now() / 1000;
  var dtR = clamp(nowS - lastFrameS, 0.001, 0.06);
  lastFrameS = nowS;
  var frozen = app.paused;
  if (!frozen) app.t += dtR;
  var view = buildView(frozen ? 0 : dtR);
  renderer.frame(view, frozen ? 0 : dtR);
  updateOverlays(frozen ? 0 : dtR, nowS);
}

var lastHudAt = 0;
function updateOverlays(dtR, nowS) {
  /* damage numbers */
  var w = window.innerWidth, h = window.innerHeight;
  for (var i = app.dmgNums.length - 1; i >= 0; i--) {
    var d = app.dmgNums[i];
    d.t -= dtR;
    if (d.t <= 0) { if (d.el.parentNode) d.el.parentNode.removeChild(d.el); app.dmgNums.splice(i, 1); continue; }
    var p = renderer.screenPos(d.x, d.y + (0.8 - d.t) * 1.4, d.z, w, h);
    if (!p.vis) { d.el.style.opacity = '0'; continue; }
    d.el.style.opacity = String(Math.min(1, d.t * 3));
    d.el.style.left = Math.round(p.x) + 'px';
    d.el.style.top = Math.round(p.y) + 'px';
  }
  /* hitmarker / vignette timers */
  if (app.hitMarkerT > 0) { app.hitMarkerT -= dtR; if (app.hitMarkerT <= 0) el.hitmarker.classList.remove('on'); }
  if (app.vignetteT > 0) { app.vignetteT -= dtR; if (app.vignetteT <= 0) el.vignette.classList.remove('on'); }
  /* kill feed timers */
  for (var k = app.killFeed.length - 1; k >= 0; k--) {
    app.killFeed[k].t -= dtR;
    if (app.killFeed[k].t <= 0) { var e = app.killFeed[k]; if (e.el.parentNode) e.el.parentNode.removeChild(e.el); app.killFeed.splice(k, 1); }
  }
  /* region tag */
  if (app.regionT > 0) { app.regionT -= dtR; if (app.regionT <= 0) el.regionTag.classList.remove('on'); }
  /* HUD at 10 Hz */
  if (app.screen === 'game' || app.screen === 'end') {
    if (nowS - lastHudAt > 0.1 || app.lastHud === 0) {
      lastHudAt = nowS; app.lastHud = 1;
      updateHud(hudState());
    }
    if (app.client && app.mode === 'client') checkClientEnd();
  }
}

/* ----------------------------------------------------------- diag -------- */
function diag(msg) {
  try {
    el.diag.style.display = 'block';
    el.diag.textContent = String(msg).slice(0, 1500);
  } catch (e) {}
}
window.addEventListener('error', function (ev) {
  diag('Error: ' + (ev.message || 'unknown') + ' @ ' + (ev.filename || '') + ':' + (ev.lineno || 0));
});
window.addEventListener('unhandledrejection', function (ev) {
  var r = ev.reason;
  diag('Promise: ' + (r && (r.stack || r.message) || r));
});

/* --------------------------------------------------------- resize -------- */
var engine = null;
function applyPixelRatio(scale) {
  app.pixelScale = scale;
  if (!renderer) return;
  var pr = Math.min(window.devicePixelRatio || 1, 1.6) * scale;
  renderer.setPixelRatio(Math.max(0.45, pr));
}
function onResize() {
  if (!renderer) return;
  var w = Math.max(1, window.innerWidth), h = Math.max(1, window.innerHeight);
  renderer.resize(w, h);
  applyPixelRatio(app.pixelScale || 1);
}
window.addEventListener('resize', onResize);
window.addEventListener('orientationchange', function () { setTimeout(onResize, 250); });

/* --------------------------------------------------------- test hook ----- */
function clientPublicState() {
  var c = app.client, me = c.nextA ? actorIn(c.nextA, c.yourId) : null;
  if (!c.next) return { status: 'playing', phase: c.phase, tick: 0, time: 0, alive: 30, kills: 0, hp: 100, armor: 0, x: 0, z: 0, y: 55, rank: 0, weapon: 'pistol', mag: 12, reserve: 24, meds: 1, zone: c.zone, actors: [], progress: 0, online: true };
  return {
    status: c.over && me && me.alive ? 'won' : (me && !me.alive ? 'lost' : 'playing'), phase: c.phase, tick: c.next.tk, time: r2(c.time),
    alive: c.alive, kills: me ? me.kills : 0, hp: me ? me.hp : 0, armor: me ? me.armor : 0,
    x: c.pred.init ? r2(c.pred.x) : (me ? me.x : 0), z: c.pred.init ? r2(c.pred.z) : (me ? me.z : 0), y: me ? me.y : 0,
    rank: c.myRank || 0, weapon: me ? me.weapon : null, mag: me ? me.mag : 0, reserve: me ? me.reserve : 0, meds: me ? me.meds : 0,
    zone: c.zone, actors: c.nextA.map(function (o) { return { id: o.id, kind: o.kind, x: o.x, z: o.z, hp: o.hp, alive: o.alive, state: o.state }; }),
    progress: r2(c.time * 0.25 + (me ? me.kills : 0) * 15 + c.zone.phase * 4), online: true
  };
}
window.__game = {
  state: function () {
    if (app.screen === 'title') return { status: 'title', progress: r2(app.t * 0.01), screen: 'title' };
    if (app.mode === 'client' && app.client) { var s = clientPublicState(); if (app.paused) s.status = 'paused'; return s; }
    if (app.sim) {
      var st = publicState(app.sim);
      if (app.paused) st.status = 'paused';
      return st;
    }
    return { status: 'title', progress: 0, screen: app.screen };
  },
  restart: function () {
    if (app.mode === 'client' || !app.sim) return false;
    app.endShown = false; app.endTimer = 0;
    return restartSameSeed();
  },
  seed: function (n) {
    if (app.mode === 'client') return false;
    app.seed = n | 0;
    if (app.sim) { app.sim.reset({ seed: app.seed, humanCount: app.humanCount, names: app.names }); app.hostEvents = []; app.snapCount = 0; app.overTicks = 0; beginMatch(); }
    return true;
  },
  step: function (ticks, keysDown) {
    var sim = app.sim;
    if (!sim || app.mode === 'client') return null;
    var set = {};
    if (Object.prototype.toString.call(keysDown) === '[object Array]') { for (var i = 0; i < keysDown.length; i++) set[keysDown[i]] = true; }
    else if (keysDown) for (var k in keysDown) if (keysDown[k]) set[k] = true;
    var buttons = 0;
    if (set['Space']) buttons |= BTN.JUMP;
    if (set['KeyR']) buttons |= BTN.RELOAD;
    if (set['KeyF']) buttons |= BTN.HEAL;
    if (set['KeyQ']) buttons |= BTN.SWAP;
    if (set['KeyE']) buttons |= BTN.DROP;
    var fwd = (set['KeyW'] ? 1 : 0) - (set['KeyS'] ? 1 : 0), strafe = (set['KeyD'] ? 1 : 0) - (set['KeyA'] ? 1 : 0);
    for (var t = 0; t < ticks; t++) {
      if (set['ArrowLeft']) app.cam.yaw += 0.04;
      if (set['ArrowRight']) app.cam.yaw -= 0.04;
      var yaw = app.cam.yaw, ml = Math.sqrt(fwd * fwd + strafe * strafe) || 1;
      sim.input.wx = (Math.sin(yaw) * fwd - Math.cos(yaw) * strafe) / Math.max(1, ml);
      sim.input.wz = (Math.cos(yaw) * fwd + Math.sin(yaw) * strafe) / Math.max(1, ml);
      sim.input.yaw = yaw; sim.input.pitch = app.cam.pitch;
      sim.input.fire = !!(set['Fire'] || set['KeyJ'] || set['Mouse0']);
      sim.input.assist = true;
      if (t === 0 && buttons) sim.input.buttons |= buttons;
      stepSim(sim, 1 / 60);
      var ev = drainEvents(sim);
      if (ev.length) renderer.pushEvents(ev, 0);
      if (sim.over) break;
    }
    return publicState(sim);
  },
  screen: function () {
    if (app.screen === 'title') return 'title';
    if (app.screen === 'end') return 'end';
    return app.paused ? 'pause' : 'play';
  },
  effects: function () { return { shots: app.fx.shots, hits: app.fx.hits, kills: app.fx.kills, flashes: app.fx.shots, tracers: app.fx.shots }; },
  hash: function () { return app.sim ? hashState(app.sim) : ''; }
};
window.__ar = { app: app, startSolo: startSolo, hostCreateRoom: hostCreateRoom, joinRoom: joinRoom, startHostMatch: startHostMatch, net: net, el: el, renderer: renderer };

/* ------------------------------------------------------------- boot ------ */
function boot() {
  try { var saved = localStorage.getItem('ar-name'); if (saved) el.playerName.value = saved; } catch (e) {}
  onResize();
  app.cam.yaw = Math.atan2(PLANE.dx, PLANE.dz);
  engine = new GameEngine({
    step: 1 / 60,
    maxSteps: 6,
    update: function (dt) {
      if (app.paused) return;
      if (app.screen === 'game') {
        if (app.mode === 'client') updateClient(dt); else updateSim(dt, false);
      } else if (app.screen === 'end' && app.mode === 'host' && app.sim && !app.sim.over) {
        updateSim(dt, true);
      }
    },
    render: renderFrame,
    onQuality: function (scale) { applyPixelRatio(scale); }
  });
  engine.start();
  window.__ar.engine = engine;
  if (params.get('autostart') === '1') { startSolo(); }
  if (params.get('help') === '1') { show(el.helpPanel); }
}
/* load the CC0 GLB models first, then build the renderer (procedural fallback on failure) */
function begin() {
  var titleEl = $('titleScreen'), note = $('loadNote');
  if (titleEl) titleEl.style.pointerEvents = 'none';
  function ready(assets) {
    try { renderer = createRenderer(canvas, map, assets); }
    catch (e) { renderer = createRenderer(canvas, map, null); assets = null; }
    window.__ar.renderer = renderer;
    if (titleEl) titleEl.style.pointerEvents = '';
    if (note) {
      if (assets && assets.ok > 0 && assets.failed === 0) note.textContent = 'ម៉ូដែល 3D ពិត៖ GLB ' + assets.ok + ' ឯកសារ (CC0)';
      else if (assets && assets.ok > 0) note.textContent = 'ម៉ូដែល 3D ពិត៖ GLB ' + assets.ok + '/' + assets.total + ' (CC0)';
      else note.textContent = 'ម៉ូដែល 3D៖ បង្កើតដោយកូដ (fallback)';
    }
    boot();
  }
  if (note) note.textContent = 'កំពុងផ្ទុកម៉ូដែល 3D…';
  try {
    loadAssets(function (done, total) {
      if (note) note.textContent = 'កំពុងផ្ទុកម៉ូដែល 3D… ' + Math.round(done / total * 100) + '%';
    }).then(ready, function () { ready(null); });
  } catch (e) { ready(null); }
}
begin();

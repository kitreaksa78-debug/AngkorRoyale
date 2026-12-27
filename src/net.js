/*
 * net.js — WebRTC rooms over PeerJS (cloud broker only for signalling; game data is peer-to-peer).
 * Host is authoritative. Relies on the global Peer from vendor/peerjs.min.js.
 */
var PREFIX = 'angkor-royale-kh-v1-';

export function createNet(handlers) {
  var peer = null, conns = {}, hostConn = null, role = '', roomCode = '';
  function call(name, a, b) { if (handlers[name]) { try { handlers[name](a, b); } catch (e) { console.error(e); } } }

  function teardown() {
    try { if (hostConn) hostConn.close(); } catch (e) {}
    for (var k in conns) { try { conns[k].close(); } catch (e2) {} }
    conns = {}; hostConn = null;
    try { if (peer) peer.destroy(); } catch (e3) {}
    peer = null;
  }

  function errKey(err) {
    var t = err && err.type ? err.type : 'error';
    if (t === 'unavailable-id') return 'unavailable';
    if (t === 'peer-unavailable') return 'notfound';
    if (t === 'network' || t === 'server-error' || t === 'socket-error' || t === 'socket-closed' || t === 'browser-incompatible' || t === 'webrtc') return 'network';
    return t;
  }

  var api = {
    getRole: function () { return role; },
    host: function (code, name) {
      teardown();
      role = 'host'; roomCode = code;
      if (typeof Peer === 'undefined') { call('onError', 'nonet'); return; }
      try {
        peer = new Peer(PREFIX + code, { debug: 1 });
      } catch (e) { call('onError', 'network'); return; }
      peer.on('open', function () { call('onOpen', code); });
      peer.on('connection', function (conn) {
        conn.on('open', function () {
          conns[conn.peer] = conn;
          call('onPeerJoin', conn.peer, (conn.metadata && conn.metadata.name) || 'អ្នកលេង');
        });
        conn.on('data', function (msg) { call('onData', conn.peer, msg); });
        conn.on('close', function () {
          if (conns[conn.peer]) { delete conns[conn.peer]; call('onPeerLeave', conn.peer); }
        });
        conn.on('error', function () {
          if (conns[conn.peer]) { delete conns[conn.peer]; call('onPeerLeave', conn.peer); }
        });
      });
      peer.on('error', function (err) { call('onError', errKey(err)); });
      peer.on('disconnected', function () {
        /* try to reconnect to the broker; current data channels keep working */
        try { if (peer && !peer.destroyed) peer.reconnect(); } catch (e) {}
      });
    },
    join: function (code, name) {
      teardown();
      role = 'client'; roomCode = code;
      if (typeof Peer === 'undefined') { call('onError', 'nonet'); return; }
      try {
        peer = new Peer(null, { debug: 1 });
      } catch (e) { call('onError', 'network'); return; }
      peer.on('open', function () {
        var c;
        try { c = peer.connect(PREFIX + code, { reliable: true, metadata: { name: name } }); } catch (e) { call('onError', 'network'); return; }
        hostConn = c;
        var opened = false;
        c.on('open', function () { opened = true; call('onOpen', code); });
        c.on('data', function (msg) { call('onHostData', msg); });
        c.on('close', function () { if (opened) call('onClosed'); else call('onError', 'notfound'); });
        c.on('error', function () { call('onError', 'notfound'); });
      });
      peer.on('error', function (err) { call('onError', errKey(err)); });
    },
    send: function (peerId, msg) {
      var c = conns[peerId];
      if (c && c.open) { try { c.send(msg); } catch (e) {} }
    },
    broadcast: function (msg, exceptPeer) {
      for (var k in conns) {
        if (k === exceptPeer) continue;
        if (conns[k] && conns[k].open) { try { conns[k].send(msg); } catch (e) {} }
      }
    },
    toHost: function (msg) {
      if (hostConn && hostConn.open) { try { hostConn.send(msg); } catch (e) {} }
    },
    close: function () { teardown(); role = ''; roomCode = ''; }
  };
  return api;
}

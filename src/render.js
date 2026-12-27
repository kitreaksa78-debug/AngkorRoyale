/*
 * render.js — three.js scene for Angkor Royale: world meshes, skinned actors,
 * loot instancing, FX pools, zone wall, aircraft, camera modes.
 */
import * as THREE from '../vendor/three.module.js';
import { Character3D } from './character.js';
import { clone as skeletonClone } from '../vendor/addons/utils/SkeletonUtils.js';
import { buildWorldGeometry, makeGunGeometry, C, GB, gbToGeometry, makeMiniMapBase } from './world.js';
import { makeGrid, rayBlockDist, clamp } from './mapgen.js';
import { WEAPONS } from './sim.js';

export { makeMiniMapBase };

var SKINS = [0xd8a07b, 0xc68a5e, 0xe2b08a, 0xb97a4e, 0xd39a6a];
var SHIRTS = [0x2f6fb3, 0x3c8c5a, 0xb3542f, 0x6b4fa0, 0x2f7f8c, 0xc06a2e, 0x8a3b4a];
var PANTS = [0x2c3542, 0x4a3a2a, 0x3a4a2f, 0x444a55];
var LIGHT_DIR = new THREE.Vector3(-0.55, 0.42, 0.32).normalize();

export function createRenderer(canvas, map, assets) {
  THREE.ColorManagement.enabled = false;
  var gl = new THREE.WebGLRenderer({ canvas: canvas, antialias: false, powerPreference: 'high-performance' });
  gl.outputColorSpace = THREE.LinearSRGBColorSpace;
  gl.setClearColor(0xead8b4, 1);

  var scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0xead8b4, 150, 520);
  var camera = new THREE.PerspectiveCamera(64, 16 / 9, 0.1, 1600);
  camera.position.set(190, 26, 100);
  scene.add(new THREE.HemisphereLight(0xd6e6ff, 0x6e5c3e, 1.02));
  var sun = new THREE.DirectionalLight(0xffdfae, 2.45);
  sun.position.copy(LIGHT_DIR).multiplyScalar(120);
  scene.add(sun);
  /* cool rim light from the side opposite the sun: gives walls and characters form */
  var rim = new THREE.DirectionalLight(0x9dbfe8, 0.42);
  rim.position.set(LIGHT_DIR.x * -90, 34, LIGHT_DIR.z * -70);
  scene.add(rim);
  var grid = makeGrid(map.colliders);

  /* ---- cloud layer texture (tileable CPU fbm baked once, sampled in the sky shader) ---- */
  function makeCloudTexture() {
    var N = 512, cv = document.createElement('canvas'); cv.width = N; cv.height = N;
    var cx = cv.getContext('2d'), img = cx.createImageData(N, N), d = img.data;
    var seed = 987654321;
    function rnd() { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; }
    var sizes = [4, 8, 16, 32, 64], grids = [], gi, i;
    for (gi = 0; gi < sizes.length; gi++) { var g = new Float32Array(sizes[gi] * sizes[gi]); for (i = 0; i < g.length; i++) g[i] = rnd(); grids.push(g); }
    function samp(g, n, u, v) {
      var x = u * n, y = v * n, x0 = Math.floor(x), y0 = Math.floor(y);
      var fx = x - x0, fy = y - y0; fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
      var xa = ((x0 % n) + n) % n, xb = (xa + 1) % n, ya = ((y0 % n) + n) % n, yb = (ya + 1) % n;
      var a = g[ya * n + xa], b = g[ya * n + xb], c = g[yb * n + xa], e = g[yb * n + xb];
      var top = a + (b - a) * fx, bot = c + (e - c) * fx;
      return top + (bot - top) * fy;
    }
    for (var y = 0; y < N; y++) for (var x = 0; x < N; x++) {
      var u = x / N, v = y / N, r = 0, amp = 0.5, tot = 0;
      for (gi = 0; gi < sizes.length; gi++) { r += amp * samp(grids[gi], sizes[gi], u, v); tot += amp; amp *= 0.52; }
      r /= tot;
      var det = (samp(grids[4], 64, u * 2, v * 2) * 0.6 + samp(grids[3], 32, u * 3, v * 3) * 0.4);
      var o = (y * N + x) * 4;
      d[o] = Math.max(0, Math.min(255, Math.round(r * 255)));
      d[o + 1] = Math.max(0, Math.min(255, Math.round(det * 255)));
      d[o + 2] = 0; d[o + 3] = 255;
    }
    cx.putImageData(img, 0, 0);
    var t = new THREE.CanvasTexture(cv);
    t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.RepeatWrapping;
    return t;
  }
  var cloudTex = makeCloudTexture();

  /* ---- sky dome: gradient + sun glare + drifting clouds ---- */
  var skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: {
      top: { value: new THREE.Color(0x2e6fd0) }, horizon: { value: new THREE.Color(0xffd39a) },
      sunDir: { value: LIGHT_DIR.clone() }, sunCol: { value: new THREE.Color(0xfff1c9) }, uTime: { value: 0 }, uClouds: { value: cloudTex }
    },
    vertexShader: 'varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: [
      'varying vec3 vDir; uniform vec3 top; uniform vec3 horizon; uniform vec3 sunDir; uniform vec3 sunCol; uniform float uTime; uniform sampler2D uClouds;',
      'void main(){',
      '  vec3 d = normalize(vDir); float h = clamp(d.y, 0.0, 1.0);',
      '  vec3 c = mix(horizon, top, pow(h, 0.52));',
      '  float s = max(dot(d, normalize(sunDir)), 0.0);',
      '  c += sunCol * pow(s, 480.0) * 2.2 + sunCol * pow(s, 12.0) * 0.30;',
      '  if (d.y > 0.015) {',
      '    vec2 cp = d.xz / max(d.y, 0.06) * 0.42 + vec2(uTime * 0.004, uTime * 0.0015);',
      '    vec2 ct = texture2D(uClouds, cp).rg;',
      '    float dens = smoothstep(0.46, 0.70, ct.x * 0.85 + ct.y * 0.22);',
      '    float mask = smoothstep(0.02, 0.22, d.y);',
      '    vec3 cDark = vec3(0.60, 0.65, 0.74);',
      '    vec3 cLit = vec3(1.0, 0.97, 0.93) + sunCol * pow(s, 6.0) * 0.35;',
      '    float lit = clamp(0.52 + (ct.y - 0.5) * 1.1 + s * 0.4, 0.0, 1.0);',
      '    c = mix(c, mix(cDark, cLit, lit), dens * mask * 0.93);',
      '  }',
      '  c = mix(c, horizon * 1.05, (1.0 - h) * (1.0 - h) * 0.35);',
      '  gl_FragColor = vec4(c, 1.0); }'
    ].join('\n')
  });
  var sky = new THREE.Mesh(new THREE.SphereGeometry(900, 24, 14), skyMat);
  sky.frustumCulled = false; sky.renderOrder = -10;
  scene.add(sky);

  /* ---- procedural detail texture: R = multi-octave grain, G = grass blades, B = speckle ---- */
  function makeDetailTexture() {
    var N = 512, cv = document.createElement('canvas'); cv.width = N; cv.height = N;
    var cx = cv.getContext('2d'), img = cx.createImageData(N, N), d = img.data;
    var seed = 1337;
    function rnd() { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; }
    var G1 = 128, g1 = new Float32Array(G1 * G1), G2 = 32, g2 = new Float32Array(G2 * G2), G3 = 8, g3 = new Float32Array(G3 * G3), i;
    for (i = 0; i < G1 * G1; i++) g1[i] = rnd();
    for (i = 0; i < G2 * G2; i++) g2[i] = rnd();
    for (i = 0; i < G3 * G3; i++) g3[i] = rnd();
    function samp(g, n, u, v) {
      var x = u * n, y = v * n, x0 = Math.floor(x), y0 = Math.floor(y);
      var fx = x - x0, fy = y - y0; fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
      var xa = ((x0 % n) + n) % n, xb = (xa + 1) % n, ya = ((y0 % n) + n) % n, yb = (ya + 1) % n;
      var a = g[ya * n + xa], b = g[ya * n + xb], c = g[yb * n + xa], e = g[yb * n + xb];
      var top = a + (b - a) * fx, bot = c + (e - c) * fx;
      return top + (bot - top) * fy;
    }
    for (var y = 0; y < N; y++) for (var x = 0; x < N; x++) {
      var u = x / N, v = y / N;
      /* R: organic multi-octave grain (tileable because every grid wraps) */
      var r = samp(g3, G3, u, v) * 0.34 + samp(g2, G2, u, v) * 0.28 + samp(g1, G1, u, v) * 0.24 + rnd() * 0.14;
      /* G: fine horizontal streaks, reads as grass blades / wood fibres after triplanar stretch */
      var gb = samp(g1, G1, u * 1.0, v * 0.25) * 0.5 + samp(g2, G2, u * 2.0, v * 0.5 + 0.3) * 0.3 + rnd() * 0.2;
      /* B: high frequency speckle (small stones, straw bits) */
      var b = samp(g1, G1, u * 2.0 + 0.37, v * 2.0 + 0.61) * 0.6 + rnd() * 0.4;
      var cR = Math.max(0, Math.min(255, Math.round(r * 255)));
      var cG = Math.max(0, Math.min(255, Math.round(gb * 255)));
      var cB = Math.max(0, Math.min(255, Math.round(b * 255)));
      var o = (y * N + x) * 4; d[o] = cR; d[o + 1] = cG; d[o + 2] = cB; d[o + 3] = 255;
    }
    cx.putImageData(img, 0, 0);
    var t = new THREE.CanvasTexture(cv);
    t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 4;
    return t;
  }
  var detailTex = makeDetailTexture();
  var texMats = [];
  /* Triplanar detail + bump on a Lambert/Phong material using world position and world normal. */
  function textured(mat, strength, scale, bump, water) {
    mat.onBeforeCompile = function (shader) {
      var us = { value: strength }, uc = { value: scale }, ub = { value: bump || 0 }, ut = { value: 0 };
      mat.userData.us = us; mat.userData.uc = uc; mat.userData.ub = ub; mat.userData.ut = ut;
      texMats.push(mat);
      shader.uniforms.uDetail = { value: detailTex };
      shader.uniforms.uStrength = us;
      shader.uniforms.uScale = uc;
      shader.uniforms.uBump = ub;
      shader.uniforms.uTime = ut;
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vWPos;\nvarying vec3 vWNrm;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvWNrm = mat3(modelMatrix) * objectNormal;');
      var tri = 'vec3 wnA = abs(vWNrm); vec2 duvA = (wnA.y > 0.6) ? vWPos.xz : ((wnA.x > wnA.z) ? vWPos.zy : vWPos.xy);';
      var shift = water ? ' duvA += vec2(sin(vWPos.z * 0.35 + uTime * 1.3), cos(vWPos.x * 0.28 + uTime * 1.1)) * 0.55;' : '';
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform sampler2D uDetail;\nuniform float uStrength;\nuniform float uScale;\nuniform float uBump;\nuniform float uTime;\nvarying vec3 vWPos;\nvarying vec3 vWNrm;')
        .replace('#include <color_fragment>', '#include <color_fragment>\n' + tri + shift +
          ' vec3 arDA = texture2D(uDetail, duvA * uScale).rgb; vec3 arDB = texture2D(uDetail, duvA * uScale * 0.21 + 0.37).rgb;' +
          ' float arH0 = arDA.r;' +
          ' float arG = (arDA.r * 0.5 + arDB.r * 0.5) * 0.46 + (arDA.g * 0.6 + arDB.g * 0.4) * 0.34 + (arDA.b * 0.55 + arDB.b * 0.45) * 0.20;' +
          ' diffuseColor.rgb *= 1.0 + (arG - 0.5) * uStrength;')
        .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n' +
          ' float arE = 0.075;' +
          ' float arHx = texture2D(uDetail, (duvA + vec2(arE, 0.0)) * uScale).r; float arHy = texture2D(uDetail, (duvA + vec2(0.0, arE)) * uScale).r;' +
          ' float arDX = (arH0 - arHx) / arE; float arDY = (arH0 - arHy) / arE; vec3 arGW;' +
          ' if (wnA.y > 0.6) arGW = vec3(arDX, 0.0, arDY); else if (wnA.x > wnA.z) arGW = vec3(0.0, arDY, arDX); else arGW = vec3(arDX, arDY, 0.0);' +
          ' normal = normalize(normal + (viewMatrix * vec4(arGW * uBump, 0.0)).xyz);');
    };
    mat.customProgramCacheKey = function () { return 'ar-tex-v3-' + strength + '-' + scale + '-' + (bump || 0) + '-' + (water ? 1 : 0); };
    return mat;
  }

  /* ---- static world ---- */
  var useGlbHouses = !!(assets && assets.houses && assets.houses.length);
  var wg = buildWorldGeometry(map, { noHouses: useGlbHouses });
  if (useGlbHouses) addGlbHouses();
  var land = new THREE.Mesh(wg.land, textured(new THREE.MeshLambertMaterial({ vertexColors: true }), 0.95, 0.24, 0.030, false));
  land.matrixAutoUpdate = false; land.frustumCulled = false;
  scene.add(land);
  var waterMat = textured(new THREE.MeshPhongMaterial({ vertexColors: true, transparent: true, opacity: 0.86, specular: 0xa9c8e8, shininess: 72 }), 0.5, 0.14, 0.075, true);
  var water = new THREE.Mesh(wg.water, waterMat);
  water.frustumCulled = false;
  scene.add(water);

  /* ---- zone wall ---- */
  var zoneTex = (function () {
    var cv = document.createElement('canvas'); cv.width = 64; cv.height = 64;
    var cx = cv.getContext('2d');
    var g = cx.createLinearGradient(0, 64, 0, 0);
    g.addColorStop(0, 'rgba(255,255,255,0.9)'); g.addColorStop(0.4, 'rgba(255,255,255,0.4)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    cx.fillStyle = g; cx.fillRect(0, 0, 64, 64);
    cx.globalCompositeOperation = 'destination-out';
    for (var i = 0; i < 64; i += 8) { cx.fillStyle = 'rgba(0,0,0,0.42)'; cx.fillRect(i + 2, 0, 3, 64); }
    var t = new THREE.CanvasTexture(cv);
    t.wrapS = THREE.RepeatWrapping; t.repeat.set(28, 1);
    return t;
  })();
  var zoneWall = new THREE.Mesh(
    new THREE.CylinderGeometry(1, 1, 84, 56, 1, true),
    new THREE.MeshBasicMaterial({ map: zoneTex, color: 0xff7a45, transparent: true, opacity: 0.95, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })
  );
  zoneWall.frustumCulled = false; zoneWall.visible = false;
  scene.add(zoneWall);

  /* ---- aircraft ---- */
  var planeMesh = (function () {
    var g = new GB(), body = C(0x6f7a66), dark = C(0x4c5647), glass = C(0x31424f);
    g.box(-1.3, -1.3, -7.5, 1.3, 1.3, 6.2, body);
    g.box(-0.9, -0.85, 6.2, 0.9, 0.95, 8.3, body);
    g.box(-1.0, -0.6, -11.0, 1.0, 0.7, -7.5, dark);
    g.box(-8.5, 0.2, -1.2, 8.5, 0.75, 2.0, body);
    g.box(-3.2, 0.2, -8.4, 3.2, 0.6, -6.8, body);
    g.box(-0.2, 0.8, -8.5, 0.2, 3.6, -7.0, dark);
    g.box(-0.75, 1.0, 5.6, 0.75, 1.5, 6.6, glass);
    g.box(-4.6, -0.35, 0.4, -3.6, 0.55, 3.2, dark);
    g.box(3.6, -0.35, 0.4, 4.6, 0.55, 3.2, dark);
    g.box(-1.34, -0.4, -7.4, 1.34, 0.1, 6.1, C(0x8a5a33));
    g.box(-1.34, -1.0, -5.0, 1.34, -0.5, 5.0, C(0x3f6f8a));
    var m = new THREE.Mesh(gbToGeometry(g), new THREE.MeshLambertMaterial({ vertexColors: true }));
    m.frustumCulled = false; m.visible = false;
    scene.add(m);
    return m;
  })();

  /* ---- loot instancing ---- */
  var LOOT_CAP = 240;
  var gems = new THREE.InstancedMesh(
    new THREE.OctahedronGeometry(0.3, 0),
    new THREE.MeshBasicMaterial({ color: 0xffffff }),
    LOOT_CAP
  );
  var beamGeo = (function () {
    var a = new THREE.PlaneGeometry(0.85, 5.4).translate(0, 2.7, 0);
    var b = new THREE.PlaneGeometry(0.85, 5.4).rotateY(Math.PI / 2).translate(0, 2.7, 0);
    /* merge two crossed planes */
    var pos = [], uv = [], idx = [];
    function add(g, off) {
      var p = g.attributes.position.array, u = g.attributes.uv.array, ix = g.index.array;
      for (var i = 0; i < p.length; i++) pos.push(p[i]);
      for (var k = 0; k < u.length; k++) uv.push(u[k]);
      for (var j = 0; j < ix.length; j++) idx.push(ix[j] + off);
    }
    add(a, 0); add(b, 4);
    var geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx);
    return geo;
  })();
  var beamTex = (function () {
    var cv = document.createElement('canvas'); cv.width = 8; cv.height = 64;
    var cx = cv.getContext('2d');
    var g = cx.createLinearGradient(0, 64, 0, 0);
    g.addColorStop(0, 'rgba(255,255,255,0.85)'); g.addColorStop(0.35, 'rgba(255,255,255,0.4)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    cx.fillStyle = g; cx.fillRect(0, 0, 8, 64);
    return new THREE.CanvasTexture(cv);
  })();
  var beams = new THREE.InstancedMesh(
    beamGeo,
    new THREE.MeshBasicMaterial({ map: beamTex, color: 0xffffff, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }),
    LOOT_CAP
  );
  gems.frustumCulled = false; beams.frustumCulled = false;
  gems.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  beams.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  scene.add(gems); scene.add(beams);
  var _zero = new THREE.Matrix4().makeScale(0, 0, 0);
  var _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _v = new THREE.Vector3(), _s = new THREE.Vector3(), _e = new THREE.Euler();
  var _col = new THREE.Color();
  var lootColSet = [];
  for (var li = 0; li < LOOT_CAP; li++) {
    gems.setMatrixAt(li, _zero); beams.setMatrixAt(li, _zero);
    gems.setColorAt(li, _col.setHex(0xffffff)); beams.setColorAt(li, _col.setHex(0xffffff));
    lootColSet.push('');
  }
  function lootHex(it) {
    if (it.kind === 'weapon') return [0xe8eef5, 0x4da3ff, 0xc77dff][it.rar || 0] || 0xe8eef5;
    if (it.kind === 'ammo') return 0xffd166;
    if (it.kind === 'med') return 0x5fe08a;
    if (it.kind === 'armor') return 0x5fb8ff;
    return 0xffffff;
  }
  function syncLoot(loot, t) {
    for (var i = 0; i < LOOT_CAP; i++) {
      var it = loot[i];
      var active = !!(it && it.active);
      if (!active) {
        if (lootColSet[i] !== '') { gems.setMatrixAt(i, _zero); beams.setMatrixAt(i, _zero); lootColSet[i] = ''; }
        continue;
      }
      _e.set(0, t * 1.7 + i, 0); _q.setFromEuler(_e);
      _v.set(it.x, 0.95 + Math.sin(t * 2.2 + i * 1.3) * 0.1, it.z);
      _s.set(1, 1, 1);
      _m.compose(_v, _q, _s); gems.setMatrixAt(i, _m);
      _e.set(0, t * 0.5 + i, 0); _q.setFromEuler(_e);
      _v.set(it.x, 0.05, it.z);
      _m.compose(_v, _q, _s); beams.setMatrixAt(i, _m);
      var key = it.kind + ':' + (it.rar || 0);
      if (lootColSet[i] !== key) {
        lootColSet[i] = key;
        _col.setHex(lootHex(it));
        gems.setColorAt(i, _col); beams.setColorAt(i, _col);
        if (gems.instanceColor) gems.instanceColor.needsUpdate = true;
        if (beams.instanceColor) beams.instanceColor.needsUpdate = true;
      }
    }
    gems.instanceMatrix.needsUpdate = true; beams.instanceMatrix.needsUpdate = true;
  }

  /* ---- actors ---- */
  var gunGeo = {};
  var kinds = ['pistol', 'smg', 'shotgun', 'rifle', 'sniper'];
  var useGlbGuns = !!(assets && assets.guns && Object.keys(assets.guns).length);
  var gunMat = new THREE.MeshLambertMaterial({ vertexColors: true });
  for (var gi = 0; gi < kinds.length; gi++) {
    if (!(useGlbGuns && assets.guns[kinds[gi]])) gunGeo[kinds[gi]] = makeGunGeometry(kinds[gi]);
  }
  /* holder group: one weapon model per kind, only the active one is visible */
  function makeGunHolder() {
    var holder = new THREE.Group();
    for (var i = 0; i < kinds.length; i++) {
      var part;
      if (useGlbGuns && assets.guns[kinds[i]]) part = assets.guns[kinds[i]].clone(true);
      else { part = new THREE.Group(); var gm = new THREE.Mesh(gunGeo[kinds[i]], gunMat); gm.rotation.x = -Math.PI / 2; part.add(gm); }
      part.visible = kinds[i] === 'pistol';
      holder.add(part);
    }
    return holder;
  }
  var useGlbChars = !!(assets && assets.chars && assets.chars.length);
  var shadowGeo = new THREE.CircleGeometry(0.56, 12).rotateX(-Math.PI / 2);
  var shadowMat = new THREE.MeshBasicMaterial({ color: 0x0a0a08, transparent: true, opacity: 0.28, depthWrite: false });
  var chuteGeo = (function () {
    var g = new GB(), seg = 10, R = 2.15;
    for (var i = 0; i < seg; i++) {
      var a0 = i / seg * Math.PI * 2, a1 = (i + 1) / seg * Math.PI * 2;
      g.tri(0, 0.1, 0, Math.cos(a1) * R, -0.9, Math.sin(a1) * R, Math.cos(a0) * R, -0.9, Math.sin(a0) * R, i % 2 ? C(0xf2ede2) : C(0xc8372d));
    }
    for (var k = 0; k < 4; k++) {
      var a = k / 4 * Math.PI * 2 + Math.PI / 4, lx = Math.cos(a) * R * 0.9, lz = Math.sin(a) * R * 0.9;
      g.box(lx - 0.025, -3.2, lz - 0.025, lx + 0.025, -0.88, lz + 0.025, C(0xe8dcc0));
    }
    return gbToGeometry(g);
  })();
  var chuteMat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  var actorRecs = {};
  var _pv = new THREE.Vector3();

  function ensureActor(id) {
    var rec = actorRecs[id];
    if (rec) return rec;
    var colors = {
      skin: SKINS[id % SKINS.length], shirt: SHIRTS[(id * 3 + 1) % SHIRTS.length], pants: PANTS[(id * 5) % PANTS.length],
      shoe: 0x1c1c20, hair: 0x1f1814, krama: (id % 5 === 4) ? 0x2f6fb3 : 0xc8372d
    };
    var ch = useGlbChars ? makeGlbActor(assets.chars[id % assets.chars.length]) : new Character3D({ colors: colors });
    ch.object.frustumCulled = false;
    var gun = makeGunHolder();
    ch.attachToHand(gun);
    var shadow = new THREE.Mesh(shadowGeo, shadowMat);
    shadow.renderOrder = 1;
    scene.add(ch.object); scene.add(shadow);
    rec = { id: id, ch: ch, gun: gun, gunKind: 'pistol', shadow: shadow, chute: null };
    actorRecs[id] = rec;
    return rec;
  }

  function syncActor(a, t, dt, camPos) {
    var rec = ensureActor(a.id);
    var ch = rec.ch, root = ch.object;
    var showChar = a.alive && a.state !== 'plane' && a.state !== 'dead';
    root.visible = showChar;
    rec.shadow.visible = a.alive && a.state === 'ground';
    rec.gun.visible = showChar && a.state === 'ground';
    if (!showChar) {
      if (rec.chute) rec.chute.visible = false;
      return;
    }
    var yBase = (a.elev || 0);
    root.position.set(a.x, yBase + (a.y || 0), a.z);
    root.rotation.y = a.yaw || 0;
    rec.shadow.position.set(a.x, yBase + 0.05, a.z);
    var sh = a.state === 'ground' ? Math.max(0.35, 1 - (a.y || 0) * 0.35) : 1;
    rec.shadow.scale.set(sh, 1, sh);
    var wk = a.weapon || 'pistol';
    if (rec.gunKind !== wk) {
      rec.gunKind = wk;
      var gkOk = !!(gunGeo[wk] || (useGlbGuns && assets.guns[wk]));
      for (var gk = 0; gk < kinds.length; gk++) rec.gun.children[gk].visible = kinds[gk] === (gkOk ? wk : 'pistol');
    }
    ch.setChute(a.state === 'fall');
    ch.setAim(a.state === 'ground' && !!a.aiming);
    var near = _pv.copy(root.position).distanceToSquared(camPos) < 90 * 90;
    if (near) {
      ch.setSpeed(a.speed || 0);
      ch.update(dt);
    }
    if (a.state === 'fall') {
      if (!rec.chute) { rec.chute = new THREE.Mesh(chuteGeo, chuteMat); rec.chute.frustumCulled = false; scene.add(rec.chute); }
      rec.chute.visible = true;
      rec.chute.position.set(a.x, (a.y || 0) + 3.3, a.z);
      rec.chute.rotation.y = a.yaw * 0.3;
    } else if (rec.chute) rec.chute.visible = false;
  }

  /* ---- real GLB characters (CC0, rigged): idle-a / walk / jog clips ---- */
  function makeGlbActor(tmpl) {
    var model = skeletonClone(tmpl.scene);
    var root = new THREE.Group();
    root.add(model);
    var mixer = new THREE.AnimationMixer(model);
    var acts = {};
    for (var i = 0; i < tmpl.clips.length; i++) {
      var c = tmpl.clips[i];
      if (c.name === 'idle-a' || c.name === 'walk' || c.name === 'jog') {
        var a = mixer.clipAction(c);
        a.setLoop(THREE.LoopRepeat, Infinity);
        acts[c.name] = a;
      }
    }
    var cur = '';
    var hs = tmpl.height / 1.8;
    var api = {
      object: root, mixer: mixer, aiming: false, chuting: false, speed: 0, glb: true,
      setSpeed: function (v) { this.speed = v || 0; },
      setAim: function (v) { this.aiming = !!v; },
      setChute: function (v) { this.chuting = !!v; },
      /* gun holder sits at the chest, on the right side, pointing forward */
      attachToHand: function (obj) {
        obj.position.set(-0.17 * hs, tmpl.height * 0.66, 0.26 * hs);
        obj.rotation.set(0.04, 0.12, 0);
        obj.scale.setScalar(1.1);
        root.add(obj);
      },
      update: function (dt) {
        var sp = this.speed;
        var want = sp < 0.15 ? 'idle-a' : (sp < 2.4 ? 'walk' : 'jog');
        if (want !== cur && acts[want]) {
          if (cur && acts[cur]) acts[cur].fadeOut(0.22);
          acts[want].reset().setEffectiveTimeScale(1).setEffectiveWeight(1).fadeIn(0.22).play();
          cur = want;
        }
        if (cur === 'walk' && acts.walk) acts.walk.setEffectiveTimeScale(clamp(sp / 1.4, 0.6, 1.7));
        else if (cur === 'jog' && acts.jog) acts.jog.setEffectiveTimeScale(clamp(sp / 4.6, 0.7, 1.5));
        mixer.update(dt);
      }
    };
    if (acts['idle-a']) { acts['idle-a'].play(); cur = 'idle-a'; }
    return api;
  }

  /* ---- real GLB houses (CC0): clone the shared model, scale to the map footprint ---- */
  function addGlbHouses() {
    var by = {}, fallback = assets.houses[0];
    for (var k = 0; k < assets.houses.length; k++) by[assets.houses[k].name] = assets.houses[k];
    var STILT = ['house_thai', 'house_nipa', 'house_bamboo', 'house_malay'];
    var BRICK = ['house_malay', 'house_bamboo', 'house_thai'];
    for (var i = 0; i < map.houses.length; i++) {
      var h = map.houses[i];
      var list = h.kind === 'brick' ? BRICK : STILT;
      var t = by[list[i % list.length]] || fallback;
      var g = t.scene.clone(true);
      var s = ((h.w / t.size.x) + (h.d / t.size.z)) / 2;
      g.scale.setScalar(s);
      g.rotation.y = h.rot * Math.PI / 2;
      g.position.set(h.x, -t.minY * s, h.z);
      scene.add(g);
    }
  }

  /* ---- FX pools ---- */
  var TR_MAX = 36, FL_MAX = 16, SP_MAX = 40;
  function zeroPool(mesh, n) { for (var i = 0; i < n; i++) mesh.setMatrixAt(i, _zero); mesh.instanceMatrix.needsUpdate = true; }
  var tracerMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.04, 0.04, 1),
    new THREE.MeshBasicMaterial({ color: 0xffe08a, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }), TR_MAX);
  var flashMesh = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.17, 0),
    new THREE.MeshBasicMaterial({ color: 0xffd27a, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }), FL_MAX);
  var sparkMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.1, 0.1, 0.1),
    new THREE.MeshBasicMaterial({ color: 0xffc36a, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }), SP_MAX);
  tracerMesh.frustumCulled = false; flashMesh.frustumCulled = false; sparkMesh.frustumCulled = false;
  scene.add(tracerMesh); scene.add(flashMesh); scene.add(sparkMesh);
  zeroPool(tracerMesh, TR_MAX); zeroPool(flashMesh, FL_MAX); zeroPool(sparkMesh, SP_MAX);
  var traces = [], flashes = [], sparks = [];
  var vrngState = 12345;
  function vrng() { vrngState = (vrngState * 1664525 + 1013904223) >>> 0; return vrngState / 4294967296; }

  function pushEvents(events, localId) {
    for (var i = 0; i < events.length; i++) {
      var e = events[i];
      if (e.type === 'shot') {
        if (e.p === 0) {
          if (flashes.length >= FL_MAX) flashes.shift();
          flashes.push({ t: 0, life: 0.06, x: e.ox + e.hx * 0.9, y: e.oy - 0.08, z: e.oz + e.hz * 0.9, s: e.w === 'shotgun' ? 1.5 : 1 });
        }
        if (traces.length >= TR_MAX) traces.shift();
        traces.push({ t: 0, life: 0.075, ax: e.ox + e.hx * 0.7, ay: e.oy - 0.12, az: e.oz + e.hz * 0.7, bx: e.ex, by: e.ey, bz: e.ez });
        if (e.hit >= 0) {
          for (var k = 0; k < 3; k++) {
            if (sparks.length >= SP_MAX) sparks.shift();
            sparks.push({
              t: 0, life: 0.22, x: e.ex, y: e.ey, z: e.ez,
              vx: (vrng() - 0.5) * 5, vy: 1.5 + vrng() * 3, vz: (vrng() - 0.5) * 5, s: 0.7 + vrng() * 0.8
            });
          }
        }
      }
    }
  }

  var _from = new THREE.Vector3(), _to = new THREE.Vector3(), _dir = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
  function updateFx(dt) {
    var i, rec;
    for (i = 0; i < traces.length; i++) { traces[i].t += dt; }
    while (traces.length && traces[0].t >= traces[0].life) traces.shift();
    for (i = 0; i < TR_MAX; i++) {
      if (i < traces.length) {
        rec = traces[i];
        _from.set(rec.ax, rec.ay, rec.az); _to.set(rec.bx, rec.by, rec.bz);
        _dir.subVectors(_to, _from);
        var len = _dir.length();
        if (len < 0.01) { tracerMesh.setMatrixAt(i, _zero); continue; }
        _q.setFromUnitVectors(new THREE.Vector3(0, 0, 1), _dir.clone().normalize());
        _v.addVectors(_from, _to).multiplyScalar(0.5);
        var f = Math.max(0.05, 1 - rec.t / rec.life);
        _s.set(f, f, len);
        _m.compose(_v, _q, _s);
        tracerMesh.setMatrixAt(i, _m);
      } else tracerMesh.setMatrixAt(i, _zero);
    }
    tracerMesh.instanceMatrix.needsUpdate = true;

    for (i = flashes.length - 1; i >= 0; i--) { flashes[i].t += dt; if (flashes[i].t >= flashes[i].life) flashes.splice(i, 1); }
    for (i = 0; i < FL_MAX; i++) {
      if (i < flashes.length) {
        rec = flashes[i];
        var fs = rec.s * (0.7 + rec.t / rec.life * 0.9);
        _v.set(rec.x, rec.y, rec.z); _q.identity(); _s.set(fs, fs, fs); _m.compose(_v, _q, _s);
        flashMesh.setMatrixAt(i, _m);
      } else flashMesh.setMatrixAt(i, _zero);
    }
    flashMesh.instanceMatrix.needsUpdate = true;

    for (i = sparks.length - 1; i >= 0; i--) {
      rec = sparks[i]; rec.t += dt;
      if (rec.t >= rec.life) { sparks.splice(i, 1); continue; }
      rec.vy -= 14 * dt; rec.x += rec.vx * dt; rec.y += rec.vy * dt; rec.z += rec.vz * dt;
    }
    for (i = 0; i < SP_MAX; i++) {
      if (i < sparks.length) {
        rec = sparks[i];
        var ss = rec.s * Math.max(0.05, 1 - rec.t / rec.life);
        _v.set(rec.x, rec.y, rec.z); _q.identity(); _s.set(ss, ss, ss); _m.compose(_v, _q, _s);
        sparkMesh.setMatrixAt(i, _m);
      } else sparkMesh.setMatrixAt(i, _zero);
    }
    sparkMesh.instanceMatrix.needsUpdate = true;
  }

  /* ---- camera ---- */
  var camMode = '';
  var camPos = new THREE.Vector3(190, 26, 100), camLook = new THREE.Vector3(140, 6, 30);
  var _dp = new THREE.Vector3(), _dl = new THREE.Vector3(), _tgt = new THREE.Vector3();

  function updateCamera(view, dt) {
    var t = view.t, mode = view.mode;
    var snap = camMode !== mode;
    camMode = mode;
    if (mode === 'orbit') {
      var ang = t * 0.05 + 0.7;
      _dp.set(150 + Math.cos(ang) * 60, 21 + Math.sin(t * 0.11) * 2.5, 36 + Math.sin(ang) * 60);
      _dl.set(142, 6.5, 30);
    } else if (mode === 'plane') {
      var p = view.plane;
      _dp.set(p.x - p.dx * 30 + p.dz * 11, 66, p.z - p.dz * 30 - p.dx * 11);
      _dl.set(p.x + p.dx * 14, 53, p.z + p.dz * 14);
    } else if (mode === 'fall') {
      var by = view.camYaw;
      _dp.set(view.px - Math.sin(by) * 7.5, view.py + 4.4, view.pz - Math.cos(by) * 7.5);
      _dl.set(view.px, view.py - 2.0, view.pz);
    } else if (mode === 'dead') {
      var da = t * 0.22;
      _dp.set(view.px + Math.cos(da) * 10, view.py + 5.5, view.pz + Math.sin(da) * 10);
      _dl.set(view.px, view.py + 0.8, view.pz);
    } else {
      /* follow (third person over the right shoulder) */
      var yaw = view.camYaw, pitch = view.camPitch;
      var cp = Math.cos(pitch), fx = Math.sin(yaw) * cp, fy = Math.sin(pitch), fz = Math.cos(yaw) * cp;
      var rx = -Math.cos(yaw), rz = Math.sin(yaw);
      var tx = view.px + rx * 0.85, ty = view.py + 1.88, tz = view.pz + rz * 0.85;
      var ox = tx - fx * 4.9, oy = ty - fy * 4.9 + 0.35, oz = tz - fz * 4.9;
      var ddx = ox - view.px, ddy = oy - (view.py + 1.6), ddz = oz - view.pz;
      var dl = Math.sqrt(ddx * ddx + ddy * ddy + ddz * ddz) || 1;
      var block = rayBlockDist(grid, map.colliders, view.px, view.py + 1.6, view.pz, ddx / dl, ddy / dl, ddz / dl, dl);
      var use = Math.max(1.4, Math.min(dl, block - 0.3));
      _dp.set(view.px + ddx / dl * use, Math.max(0.45, view.py + 1.6 + ddy / dl * use), view.pz + ddz / dl * use);
      _dl.set(tx + fx * 20, ty + fy * 20, tz + fz * 20);
    }
    if (snap) { camPos.copy(_dp); camLook.copy(_dl); }
    else {
      var k = 1 - Math.exp(-dt * (mode === 'follow' ? 16 : 4));
      camPos.lerp(_dp, k); camLook.lerp(_dl, k);
    }
    camera.position.copy(camPos);
    camera.lookAt(camLook);
    sky.position.copy(camera.position);
  }

  function resize(w, h) {
    gl.setSize(w, h, false);
    camera.aspect = w / Math.max(1, h);
    camera.updateProjectionMatrix();
  }
  function setPixelRatio(pr) { gl.setPixelRatio(pr); }

  var _proj = new THREE.Vector3();
  function screenPos(x, y, z, w, h) {
    _proj.set(x, y, z).project(camera);
    return { x: (_proj.x * 0.5 + 0.5) * w, y: (-_proj.y * 0.5 + 0.5) * h, vis: _proj.z < 1 && _proj.z > -1 };
  }

  function frame(view, dt) {
    var t = view.t;
    /* actors */
    if (view.actors) {
      for (var i = 0; i < view.actors.length; i++) syncActor(view.actors[i], t, dt, camPos);
    }
    if (view.loot) syncLoot(view.loot, t);
    /* zone wall */
    var z = view.zone;
    if (z && view.showZone) {
      zoneWall.visible = true;
      zoneWall.position.set(z.cx, 40, z.cz);
      zoneWall.scale.set(Math.max(0.6, z.r), 1, Math.max(0.6, z.r));
      zoneMatOffset(t);
    } else zoneWall.visible = false;
    /* plane */
    if (view.planeMesh && view.plane) {
      planeMesh.visible = true;
      planeMesh.position.set(view.plane.x, 55, view.plane.z);
      planeMesh.rotation.y = Math.atan2(view.plane.dx, view.plane.dz);
    } else planeMesh.visible = false;
    updateFx(dt);
    updateCamera(view, dt);
    gl.render(scene, camera);
  }
  function zoneMatOffset(t) {
    zoneTex.offset.x = -t * 0.06;
    water.position.y = Math.sin(t * 0.9) * 0.008;
    skyMat.uniforms.uTime.value = t;
    for (var mi = 0; mi < texMats.length; mi++) {
      var ud = texMats[mi].userData;
      if (ud && ud.ut) ud.ut.value = t;
    }
  }

  function getState() {
    return { mode: camMode, pos: [camPos.x, camPos.y, camPos.z], look: [camLook.x, camLook.y, camLook.z] };
  }
  return {
    gl: gl, scene: scene, camera: camera, frame: frame, pushEvents: pushEvents, resize: resize,
    setPixelRatio: setPixelRatio, screenPos: screenPos, actorRecs: actorRecs, getState: getState
  };
}

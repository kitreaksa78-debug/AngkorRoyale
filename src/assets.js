/*
 * assets.js — load real GLB models (all CC0, see assets/models/CREDITS.md):
 * 4 village houses, 2 rigged animated characters, 5 weapons.
 * If a file is missing or fails, the caller falls back to the code-generated models.
 */
import * as THREE from '../vendor/three.module.js';
import { GLTFLoader } from '../vendor/addons/loaders/GLTFLoader.js';

var BASE = 'assets/models/';
var HOUSE_FILES = ['house_thai.glb', 'house_malay.glb', 'house_nipa.glb', 'house_bamboo.glb'];
var CHAR_FILES = ['char_soldier.glb', 'char_girl.glb'];
var GUN_FILES = { pistol: 'weapon_pistol.glb', smg: 'weapon_smg.glb', shotgun: 'weapon_shotgun.glb', rifle: 'weapon_rifle.glb', sniper: 'weapon_sniper.glb' };
var CHAR_TEX = 512, HOUSE_TEX = 1024;

/* Draw a texture image into a smaller canvas. Cuts WebGL memory on phones. */
function shrinkTex(tex, max) {
  try {
    var img = tex.image;
    var w = img.width || img.videoWidth, h = img.height || img.videoHeight;
    if (!w || !h || (w <= max && h <= max)) return tex;
    var k = Math.min(1, max / Math.max(w, h));
    var cv = document.createElement('canvas');
    cv.width = Math.max(1, Math.round(w * k)); cv.height = Math.max(1, Math.round(h * k));
    cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
    var t = new THREE.CanvasTexture(cv);
    t.wrapS = tex.wrapS; t.wrapT = tex.wrapT;
    t.flipY = tex.flipY;
    t.magFilter = tex.magFilter; t.minFilter = tex.minFilter;
    t.anisotropy = 2;
    t.needsUpdate = true;
    return t;
  } catch (e) { return tex; }
}

/* glTF PBR material -> Phong material that matches the game's raw-colour lighting. */
function convertMaterial(src, texMax, useNormal) {
  var map = src.map || null;
  var nm = useNormal ? (src.normalMap || null) : null;
  if (texMax) {
    if (map) map = shrinkTex(map, texMax);
    if (nm) nm = shrinkTex(nm, texMax);
  }
  var m = new THREE.MeshPhongMaterial({
    color: src.color ? src.color.clone() : new THREE.Color(0xffffff),
    map: map, normalMap: nm, shininess: 10, specular: new THREE.Color(0x1c1c1c)
  });
  if (nm && src.normalScale) m.normalScale.copy(src.normalScale);
  m.name = src.name || '';
  m.side = THREE.FrontSide;
  return m;
}

function prepHouse(gltf, name) {
  gltf.scene.updateMatrixWorld(true);
  gltf.scene.traverse(function (o) {
    if (o.isMesh) o.material = convertMaterial(o.material, HOUSE_TEX, true);
  });
  var box = new THREE.Box3().setFromObject(gltf.scene);
  var size = box.getSize(new THREE.Vector3());
  return {
    name: name || '', scene: gltf.scene,
    size: { x: Math.max(0.1, size.x), y: Math.max(0.1, size.y), z: Math.max(0.1, size.z) },
    minY: box.min.y
  };
}

function prepChar(gltf) {
  gltf.scene.updateMatrixWorld(true);
  gltf.scene.traverse(function (o) {
    if (o.isMesh || o.isSkinnedMesh) {
      o.material = convertMaterial(o.material, CHAR_TEX, true);
      o.frustumCulled = false;
    }
  });
  var box = new THREE.Box3().setFromObject(gltf.scene);
  var clips = [];
  for (var i = 0; i < gltf.animations.length; i++) clips.push(gltf.animations[i]);
  return { scene: gltf.scene, clips: clips, height: Math.max(1, box.max.y) };
}

function prepGun(gltf, kind) {
  gltf.scene.traverse(function (o) {
    if (o.isMesh) o.material = convertMaterial(o.material, 0, false);
  });
  /* squad-kit weapons point along +X; the game holds guns pointing +Z (forward) */
  var inner = new THREE.Group();
  inner.rotation.y = -Math.PI / 2;
  inner.add(gltf.scene);
  var wrap = new THREE.Group();
  wrap.name = 'gun_' + kind;
  wrap.add(inner);
  return wrap;
}

/* Resolves with { houses:[], chars:[], guns:{kind:group}, ok, failed, total }.
 * Never rejects: a failed file only lowers `ok`. */
export function loadAssets(onProgress) {
  return new Promise(function (resolve) {
    var out = { houses: [], chars: [], guns: {}, ok: 0, failed: 0, total: 0 };
    var jobs = [], i, k;
    for (i = 0; i < HOUSE_FILES.length; i++) jobs.push({ kind: 'house', key: HOUSE_FILES[i].replace('.glb', ''), file: HOUSE_FILES[i] });
    for (i = 0; i < CHAR_FILES.length; i++) jobs.push({ kind: 'char', file: CHAR_FILES[i] });
    for (k in GUN_FILES) {
      if (Object.prototype.hasOwnProperty.call(GUN_FILES, k)) jobs.push({ kind: 'gun', key: k, file: GUN_FILES[k] });
    }
    out.total = jobs.length;
    if (!jobs.length) { resolve(out); return; }
    var left = jobs.length;
    function oneDone() {
      left--;
      if (onProgress) onProgress(out.total - left, out.total);
      if (left === 0) resolve(out);
    }
    function loadOne(job) {
      var loader = new GLTFLoader();
      loader.load(BASE + job.file, function (gltf) {
        try {
          if (job.kind === 'house') out.houses.push(prepHouse(gltf, job.key));
          else if (job.kind === 'char') out.chars.push(prepChar(gltf));
          else out.guns[job.key] = prepGun(gltf, job.key);
          out.ok++;
        } catch (e) { out.failed++; }
        oneDone();
      }, undefined, function () {
        out.failed++;
        oneDone();
      });
    }
    for (i = 0; i < jobs.length; i++) loadOne(jobs[i]);
  });
}

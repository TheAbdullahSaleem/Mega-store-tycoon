// Shared procedural geometry & materials: fixtures, products, people, boxes.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { SHAPES } from '../data/products.js';
import { cardboardTexture, packagingTexture } from './Textures.js';

const matCache = new Map();
export function lambert(color, opts = {}) {
  const key = color + JSON.stringify(opts);
  if (matCache.has(key)) return matCache.get(key);
  const m = new THREE.MeshStandardMaterial({ color, roughness: 0.72, metalness: 0, ...opts });
  matCache.set(key, m);
  return m;
}
const basicCache = new Map();
export function basic(color, opts = {}) {
  const key = color + JSON.stringify(opts);
  if (basicCache.has(key)) return basicCache.get(key);
  const m = new THREE.MeshBasicMaterial({ color, ...opts });
  basicCache.set(key, m);
  return m;
}

const tmpColor = new THREE.Color();
function colorize(geo, hex) {
  tmpColor.set(hex);
  const n = geo.attributes.position.count;
  const arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    arr[i * 3] = tmpColor.r;
    arr[i * 3 + 1] = tmpColor.g;
    arr[i * 3 + 2] = tmpColor.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return geo;
}

// parts: [{w,h,d,x,y,z,c, rx,ry,rz, geo}] -> single vertex-colored geometry
export function mergeParts(parts) {
  const geos = parts.map((p) => {
    let g = p.geo ? p.geo.clone() : new THREE.BoxGeometry(p.w, p.h, p.d);
    if (g.index) {
      const ng = g.toNonIndexed();
      g.dispose();
      g = ng;
    }
    if (p.rx) g.rotateX(p.rx);
    if (p.ry) g.rotateY(p.ry);
    if (p.rz) g.rotateZ(p.rz);
    g.translate(p.x || 0, p.y || 0, p.z || 0);
    colorize(g, p.c);
    return g;
  });
  const merged = mergeGeometries(geos, false);
  geos.forEach((g) => g.dispose());
  merged.computeBoundingSphere();
  merged.computeBoundingBox();
  return merged;
}

// ---------------- Fixtures ----------------
const fixtureGeoCache = {};
export function fixtureGeometry(type, def) {
  if (fixtureGeoCache[type]) return fixtureGeoCache[type];
  const P = [];
  const levelStrip = (color, depth = 0.86, zc = 0) => {
    for (const lv of def.levels) {
      const zMin = lv.zMin ?? -0.43;
      const zMax = lv.zMax ?? 0.43;
      P.push({ w: 1.92, h: 0.03, d: zMax - zMin, x: 0, y: lv.y - 0.015, z: (zMin + zMax) / 2, c: color });
      P.push({ w: 1.92, h: 0.055, d: 0.012, x: 0, y: lv.y - 0.02, z: zMax + 0.005, c: 0xffd23f });
    }
  };
  switch (type) {
    case 'shelf':
      P.push({ w: 2, h: 0.1, d: 0.92, y: 0.05, c: 0x4d5560 });
      P.push({ w: 1.96, h: 1.85, d: 0.04, y: 1.02, z: -0.45, c: 0xdfe5ec });
      P.push({ w: 0.04, h: 1.95, d: 0.92, x: -0.98, y: 0.975, c: 0xc3cbd4 });
      P.push({ w: 0.04, h: 1.95, d: 0.92, x: 0.98, y: 0.975, c: 0xc3cbd4 });
      P.push({ w: 2, h: 0.16, d: 0.06, y: 2.02, z: -0.42, c: 0x2f80ed });
      levelStrip(0xf3f5f8);
      break;
    case 'fridge':
    case 'freezer': {
      const head = type === 'fridge' ? 0x1f6fd6 : 0x37b4e8;
      const back = type === 'fridge' ? 0xd5ebff : 0xe6f8ff;
      P.push({ w: 2, h: 0.14, d: 0.95, y: 0.07, c: 0x3a4047 });
      P.push({ w: 1.96, h: 2.0, d: 0.05, y: 1.1, z: -0.46, c: back });
      P.push({ w: 0.06, h: 2.2, d: 0.95, x: -0.97, y: 1.1, c: 0xeef1f4 });
      P.push({ w: 0.06, h: 2.2, d: 0.95, x: 0.97, y: 1.1, c: 0xeef1f4 });
      P.push({ w: 2, h: 0.32, d: 0.95, y: 2.06, c: head });
      P.push({ w: 1.9, h: 0.04, d: 0.02, y: 1.89, z: 0.47, c: 0xffffff });
      for (const x of [-0.97, 0, 0.97]) P.push({ w: 0.04, h: 1.76, d: 0.04, x, y: 1.0, z: 0.46, c: 0xc9d1d9 });
      levelStrip(0xaab4be);
      break;
    }
    case 'produce':
      P.push({ w: 2, h: 0.5, d: 0.95, y: 0.25, c: 0x6e4a2a });
      P.push({ w: 1.98, h: 0.1, d: 0.46, y: 0.57, z: 0.22, c: 0xa8743f });
      P.push({ w: 1.98, h: 0.14, d: 0.04, y: 0.66, z: 0.45, c: 0x8b5e34 });
      P.push({ w: 1.98, h: 0.48, d: 0.46, y: 0.76, z: -0.22, c: 0x7d5330 });
      P.push({ w: 1.98, h: 0.14, d: 0.04, y: 1.04, z: 0.0, c: 0x8b5e34 });
      P.push({ w: 0.05, h: 0.7, d: 0.05, y: 1.3, z: -0.44, c: 0x5b3c22 });
      P.push({ w: 0.9, h: 0.26, d: 0.04, y: 1.65, z: -0.44, c: 0x3fa34d });
      levelStrip(0xb9854f);
      break;
    case 'bakery':
      P.push({ w: 0.06, h: 1.85, d: 0.9, x: -0.97, y: 0.925, c: 0x8d5f35 });
      P.push({ w: 0.06, h: 1.85, d: 0.9, x: 0.97, y: 0.925, c: 0x8d5f35 });
      P.push({ w: 1.94, h: 1.8, d: 0.04, y: 0.95, z: -0.44, c: 0xc89a62 });
      P.push({ w: 2, h: 0.24, d: 0.06, y: 1.94, z: -0.4, c: 0xe8a33d });
      P.push({ w: 2, h: 0.1, d: 0.9, y: 0.05, c: 0x6b4426 });
      levelStrip(0xdcb47f);
      break;
    case 'display':
      P.push({ w: 1.9, h: 0.78, d: 0.9, y: 0.39, c: 0xf4f4f6 });
      P.push({ w: 1.9, h: 0.06, d: 0.01, y: 0.55, z: 0.455, c: 0x8e44ad });
      P.push({ w: 1.9, h: 0.4, d: 0.42, y: 1.0, z: -0.22, c: 0xe3e3e8 });
      levelStrip(0xc6e6f5);
      break;
    case 'rack':
      for (const [x, z] of [[-0.93, -0.4], [0.93, -0.4], [-0.93, 0.4], [0.93, 0.4]]) {
        P.push({ w: 0.06, h: 1.0, d: 0.06, x, y: 0.5, z, c: 0x4a3322 });
      }
      P.push({ w: 2, h: 0.08, d: 0.92, y: 0.05, c: 0x4a3322 });
      levelStrip(0xc49a6c);
      P.push({ w: 2, h: 0.18, d: 0.05, y: 1.5, z: -0.44, c: 0xd35400 });
      P.push({ w: 0.04, h: 0.5, d: 0.04, x: -0.93, y: 1.25, z: -0.44, c: 0x4a3322 });
      P.push({ w: 0.04, h: 0.5, d: 0.04, x: 0.93, y: 1.25, z: -0.44, c: 0x4a3322 });
      break;
    default:
      P.push({ w: 2, h: 1, d: 1, y: 0.5, c: 0xff00ff });
  }
  fixtureGeoCache[type] = mergeParts(P);
  return fixtureGeoCache[type];
}

// ---------------- Products ----------------
const productGeoCache = {};
export function productGeometries(shape) {
  if (productGeoCache[shape]) return productGeoCache[shape];
  const s = SHAPES[shape];
  const { w, h, d } = s;
  let body;
  let accent;
  const cyl = (rt, rb, hh, seg = 12) => new THREE.CylinderGeometry(rt, rb, hh, seg);
  switch (shape) {
    case 'bag':
      body = new THREE.BoxGeometry(w, h * 0.88, d).translate(0, h * 0.44, 0);
      accent = mergeGeometries([
        new THREE.BoxGeometry(w * 1.02, h * 0.1, d * 0.45).translate(0, h * 0.93, 0),
        new THREE.BoxGeometry(w * 0.6, h * 0.3, 0.006).translate(0, h * 0.45, d / 2 + 0.002),
      ]);
      break;
    case 'box':
    case 'tall':
      body = new THREE.BoxGeometry(w, h, d).translate(0, h / 2, 0);
      accent = mergeGeometries([
        new THREE.BoxGeometry(w * 0.78, h * 0.38, 0.006).translate(0, h * 0.58, d / 2 + 0.002),
        new THREE.BoxGeometry(w * 1.01, h * 0.08, d * 1.01).translate(0, h * 0.06, 0),
      ]);
      break;
    case 'smallbox':
    case 'flat':
      body = new THREE.BoxGeometry(w, h, d).translate(0, h / 2, 0);
      accent = mergeGeometries([
        new THREE.BoxGeometry(w * 1.01, h * 0.3, d * 1.01).translate(0, h * 0.5, 0),
        new THREE.BoxGeometry(w * 0.6, 0.004, d * 0.6).translate(0, h + 0.002, 0),
      ]);
      break;
    case 'can':
      body = cyl(w / 2, w / 2, h).translate(0, h / 2, 0);
      accent = mergeGeometries([
        cyl(w / 2 * 0.96, w / 2 * 0.96, h * 0.08).translate(0, h * 0.99, 0),
        cyl(w / 2 * 1.02, w / 2 * 1.02, h * 0.38).translate(0, h * 0.45, 0),
      ]);
      break;
    case 'bottle':
      body = mergeGeometries([
        cyl(w / 2, w / 2, h * 0.62).translate(0, h * 0.31, 0),
        cyl(w * 0.18, w / 2, h * 0.24).translate(0, h * 0.74, 0),
      ]);
      accent = mergeGeometries([
        cyl(w * 0.2, w * 0.2, h * 0.1).translate(0, h * 0.91, 0),
        cyl(w / 2 * 1.03, w / 2 * 1.03, h * 0.26).translate(0, h * 0.3, 0),
      ]);
      break;
    case 'jar':
      body = cyl(w / 2, w / 2, h * 0.82).translate(0, h * 0.41, 0);
      accent = cyl(w / 2 * 1.04, w / 2 * 1.04, h * 0.18).translate(0, h * 0.9, 0);
      break;
    case 'carton':
      body = new THREE.BoxGeometry(w, h * 0.8, d).translate(0, h * 0.4, 0);
      accent = mergeGeometries([
        new THREE.CylinderGeometry(d * 0.58, d * 0.58, w, 3).rotateZ(Math.PI / 2).rotateX(Math.PI / 6).translate(0, h * 0.86, 0),
        new THREE.BoxGeometry(w * 0.8, h * 0.3, 0.006).translate(0, h * 0.42, d / 2 + 0.002),
      ]);
      break;
    case 'sphere':
      body = new THREE.SphereGeometry(w / 2, 10, 8).scale(1, 0.92, 1).translate(0, w / 2 * 0.92, 0);
      accent = new THREE.BoxGeometry(0.012, 0.025, 0.012).translate(0, w * 0.95, 0);
      break;
    case 'loaf':
      body = new THREE.CapsuleGeometry(h / 2, w - h, 4, 10).rotateZ(Math.PI / 2).scale(1, 1, d / h).translate(0, h / 2, 0);
      accent = mergeGeometries([
        new THREE.BoxGeometry(0.012, 0.01, d * 0.7).rotateY(0.5).translate(-w * 0.2, h * 0.98, 0),
        new THREE.BoxGeometry(0.012, 0.01, d * 0.7).rotateY(0.5).translate(0, h * 0.99, 0),
        new THREE.BoxGeometry(0.012, 0.01, d * 0.7).rotateY(0.5).translate(w * 0.2, h * 0.98, 0),
      ]);
      break;
    case 'tube':
      body = cyl(w / 2, w / 2 * 0.85, h * 0.8).translate(0, h * 0.4, 0);
      accent = cyl(w / 2 * 0.7, w / 2 * 0.7, h * 0.2).translate(0, h * 0.9, 0);
      break;
    case 'ball':
      body = new THREE.SphereGeometry(w / 2, 14, 10).translate(0, w / 2, 0);
      accent = new THREE.TorusGeometry(w / 2 * 1.0, 0.006, 4, 20).translate(0, w / 2, 0);
      break;
    default:
      body = new THREE.BoxGeometry(w, h, d).translate(0, h / 2, 0);
      accent = new THREE.BoxGeometry(w * 1.01, h * 0.2, d * 1.01).translate(0, h / 2, 0);
  }
  body.computeBoundingSphere();
  accent.computeBoundingSphere();
  productGeoCache[shape] = { body, accent };
  return productGeoCache[shape];
}

const printedCache = new Map();
function printedMat(color, shape) {
  const plain = ['sphere', 'loaf', 'ball'].includes(shape);
  const key = color + (plain ? 'p' : 'm');
  if (!printedCache.has(key)) printedCache.set(key, new THREE.MeshStandardMaterial({ color, roughness: 0.42, metalness: 0.04, map: plain ? null : packagingTexture() }));
  return printedCache.get(key);
}

export function createProductMesh(p, scale = 1) {
  const geos = productGeometries(p.shape);
  const g = new THREE.Group();
  g.add(new THREE.Mesh(geos.body, printedMat(p.color, p.shape)));
  g.add(new THREE.Mesh(geos.accent, lambert(p.accent)));
  g.scale.setScalar(scale);
  return g;
}

// ---------------- Cardboard box ----------------
const BOX_GEO = new THREE.BoxGeometry(0.5, 0.36, 0.4);
BOX_GEO.translate(0, 0.18, 0);
const LABEL_GEO = new THREE.BoxGeometry(0.32, 0.12, 0.006);
const TOP_LABEL_GEO = new THREE.BoxGeometry(0.2, 0.006, 0.14);
let boxMat = null;
export function createBoxMesh(p) {
  if (!boxMat) boxMat = new THREE.MeshStandardMaterial({ map: cardboardTexture() });
  const g = new THREE.Group();
  const m = new THREE.Mesh(BOX_GEO, boxMat);
  m.castShadow = true;
  g.add(m);
  const lm = lambert(p.color);
  const l1 = new THREE.Mesh(LABEL_GEO, lm);
  l1.position.set(0, 0.2, 0.203);
  const l2 = new THREE.Mesh(LABEL_GEO, lm);
  l2.position.set(0, 0.2, -0.203);
  const l3 = new THREE.Mesh(TOP_LABEL_GEO, lambert(p.accent));
  l3.position.set(0.1, 0.363, 0);
  g.add(l1, l2, l3);
  return g;
}

// ---------------- People ----------------
const cap = (r, len, rs = 10) => new THREE.CapsuleGeometry(r, len, 4, rs);
const H = {
  torso: cap(0.19, 0.3, 12).scale(1, 1, 0.66),
  hips: cap(0.17, 0.08, 10).scale(1, 1, 0.7),
  head: new THREE.SphereGeometry(0.15, 16, 12).scale(1, 1.08, 1),
  hairCap: new THREE.SphereGeometry(0.158, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2.05),
  hairLong: new THREE.BoxGeometry(0.28, 0.3, 0.1),
  bun: new THREE.SphereGeometry(0.07, 10, 8),
  leg: cap(0.07, 0.64).translate(0, -0.39, 0),
  arm: cap(0.052, 0.46).translate(0, -0.27, 0),
  hand: new THREE.SphereGeometry(0.052, 10, 8).translate(0, -0.56, 0),
  eye: new THREE.SphereGeometry(0.018, 8, 6),
  brow: new THREE.BoxGeometry(0.05, 0.011, 0.012),
  nose: new THREE.SphereGeometry(0.022, 8, 6).scale(0.9, 1.1, 1),
  mouth: new THREE.BoxGeometry(0.055, 0.01, 0.01),
  capTop: new THREE.SphereGeometry(0.165, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2.2),
  brim: new THREE.CylinderGeometry(0.13, 0.13, 0.016, 16, 1, false, -Math.PI / 2, Math.PI),
  basket: new THREE.BoxGeometry(0.34, 0.16, 0.22),
  shoe: cap(0.06, 0.1).rotateX(Math.PI / 2).scale(1.1, 0.75, 1).translate(0, -0.78, 0.04),
  collar: new THREE.TorusGeometry(0.1, 0.022, 6, 14).rotateX(Math.PI / 2),
};

export function createHumanoid({ shirt, pants, skin, hair, cap: capColor = null, apron = null, scale = 1, style = null }) {
  const g = new THREE.Group();
  const shirtMat = lambert(shirt, { roughness: 0.85 });
  const skinMat = lambert(skin, { roughness: 0.6 });
  const hairMat = lambert(hair, { roughness: 0.9 });
  const pantsMat = lambert(pants, { roughness: 0.85 });
  const torso = new THREE.Mesh(H.torso, shirtMat);
  torso.position.y = 1.12;
  g.add(torso);
  const hips = new THREE.Mesh(H.hips, pantsMat);
  hips.position.y = 0.84;
  g.add(hips);
  const collar = new THREE.Mesh(H.collar, shirtMat);
  collar.position.y = 1.39;
  g.add(collar);
  if (apron) {
    const ap = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.42, 0.02), lambert(apron, { roughness: 0.9 }));
    ap.position.set(0, 1.02, 0.135);
    g.add(ap);
  }
  const head = new THREE.Group();
  head.position.y = 1.56;
  head.add(new THREE.Mesh(H.head, skinMat));
  const hs = style ?? Math.floor(Math.random() * 4);
  if (!capColor && hs !== 3) {
    const h1 = new THREE.Mesh(H.hairCap, hairMat);
    h1.position.y = 0.03;
    h1.rotation.x = -0.2;
    head.add(h1);
    if (hs === 1) {
      const l = new THREE.Mesh(H.hairLong, hairMat);
      l.position.set(0, -0.08, -0.1);
      head.add(l);
    } else if (hs === 2) {
      const b = new THREE.Mesh(H.bun, hairMat);
      b.position.set(0, 0.13, -0.1);
      head.add(b);
    }
  }
  const dark = lambert(0x1d1a17, { roughness: 0.3 });
  for (const x of [-0.052, 0.052]) {
    const e = new THREE.Mesh(H.eye, dark);
    e.position.set(x, 0.03, 0.137);
    head.add(e);
    const br = new THREE.Mesh(H.brow, hairMat);
    br.position.set(x, 0.075, 0.138);
    br.rotation.z = x > 0 ? -0.12 : 0.12;
    head.add(br);
  }
  const nose = new THREE.Mesh(H.nose, skinMat);
  nose.position.set(0, -0.005, 0.15);
  head.add(nose);
  const mouth = new THREE.Mesh(H.mouth, lambert(0x7a3b32, { roughness: 0.6 }));
  mouth.position.set(0, -0.06, 0.142);
  head.add(mouth);
  if (capColor) {
    const cm = lambert(capColor, { roughness: 0.8 });
    const c = new THREE.Mesh(H.capTop, cm);
    c.position.y = 0.04;
    c.rotation.x = -0.12;
    const b = new THREE.Mesh(H.brim, cm);
    b.position.set(0, 0.06, 0.1);
    head.add(c, b);
  }
  g.add(head);
  const shoeMat = lambert(0x2a2622, { roughness: 0.5 });
  const mkLeg = (x) => {
    const l = new THREE.Mesh(H.leg, pantsMat);
    l.position.set(x, 0.82, 0);
    l.add(new THREE.Mesh(H.shoe, shoeMat));
    g.add(l);
    return l;
  };
  const legL = mkLeg(-0.095);
  const legR = mkLeg(0.095);
  const mkArm = (x) => {
    const a = new THREE.Mesh(H.arm, shirtMat);
    a.position.set(x, 1.34, 0);
    a.rotation.z = x > 0 ? -0.06 : 0.06;
    a.add(new THREE.Mesh(H.hand, skinMat));
    g.add(a);
    return a;
  };
  const armL = mkArm(-0.25);
  const armR = mkArm(0.25);
  const carry = new THREE.Object3D();
  carry.position.set(0, 0.95, 0.36);
  g.add(carry);
  g.scale.setScalar(scale);
  g.traverse((o) => {
    if (o.isMesh) o.castShadow = true;
  });
  return { group: g, legL, legR, armL, armR, head, carry, torso };
}

const BASKET = (() => {
  const P = [];
  const w = 0.3, h = 0.17, d = 0.2, t = 0.012;
  P.push({ w, h: t, d, y: 0, c: 0xffffff });
  P.push({ w, h, d: t, y: h / 2, z: d / 2, c: 0xffffff });
  P.push({ w, h, d: t, y: h / 2, z: -d / 2, c: 0xffffff });
  P.push({ w: t, h, d, x: w / 2, y: h / 2, c: 0xffffff });
  P.push({ w: t, h, d, x: -w / 2, y: h / 2, c: 0xffffff });
  P.push({ w: w + 0.02, h: 0.025, d: d + 0.02, y: h, c: 0xdddddd });
  return mergeParts(P);
})();
const HANDLE = new THREE.TorusGeometry(0.1, 0.008, 6, 16, Math.PI);
export function createBasket(color = 0xd62828) {
  const g = new THREE.Group();
  const mat = lambert(color, { roughness: 0.5, metalness: 0.1 });
  g.add(new THREE.Mesh(BASKET, mat));
  const hd = new THREE.Mesh(HANDLE, lambert(0x333333, { roughness: 0.4 }));
  hd.position.y = 0.17;
  g.add(hd);
  g.position.set(0.3, 0.58, 0.04);
  return g;
}

export const SKIN_TONES = [0xf1c27d, 0xe0ac69, 0xc68642, 0x8d5524, 0xffdbac, 0x6b4226];
export const HAIR_COLORS = [0x2b1a10, 0x5a3825, 0xb8860b, 0x111111, 0x8b4513, 0xd9c3a0, 0x7a7a7a, 0xa0522d];
export const SHIRT_COLORS = [0xe63946, 0x457b9d, 0x2a9d8f, 0xe9c46a, 0xf4a261, 0x8338ec, 0x3a86ff, 0xff006e, 0x06d6a0, 0xffffff, 0x6c757d, 0x9b5de5, 0xfb8500];
export const PANTS_COLORS = [0x1d3557, 0x343a40, 0x5e503f, 0x22223b, 0x4a4e69, 0x264653, 0x6d6875];

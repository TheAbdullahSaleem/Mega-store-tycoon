// GPU-instanced rendering of fixtures, the products on them and empty build slots.
// Only the floor the player is on is rebuilt, which keeps instance counts low.
import * as THREE from 'three';
import { FIXTURES } from '../data/gameData.js';
import { PRODUCT_MAP, SHAPES } from '../data/products.js';
import { fixtureGeometry, productGeometries } from './Meshes.js';
import { slotTexture, packagingTexture } from './Textures.js';
import { FLOOR_H } from './layout.js';

const _m = new THREE.Matrix4();
const _l = new THREE.Matrix4();
const _c = new THREE.Color();
const _inv = new THREE.Matrix4();
const _v = new THREE.Vector3();
const _sv = new THREE.Vector3();

export class StoreRenderer {
  constructor(game) {
    this.game = game;
    this.group = new THREE.Group();
    game.world.scene.add(this.group);
    this.fixtureMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.12 });
    this.productMat = new THREE.MeshStandardMaterial({ color: 0xffffff, map: packagingTexture(), roughness: 0.42, metalness: 0.04 });
    this.plainMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.55 });
    this.accentMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.32, metalness: 0.08 });
    // shelf price tags (white = normal, yellow = deal, red = overpriced)
    this.tagMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.15, 0.075, 0.012), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5 }), 512);
    this.tagMesh.setColorAt(0, new THREE.Color(0xffffff));
    this.tagMesh.count = 0;
    this.group.add(this.tagMesh);
    // glass doors for fridges & freezers
    this.glassMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1.88, 1.82, 0.02), new THREE.MeshStandardMaterial({ color: 0xe6f6ff, transparent: true, opacity: 0.16, roughness: 0.04, metalness: 0.2, depthWrite: false }), 256);
    this.glassMesh.count = 0;
    this.glassMesh.renderOrder = 2;
    this.group.add(this.glassMesh);
    this.fixtureMeshes = {};
    this.fixtureIndex = {};
    this.productMeshes = {};
    this.dirtyFixtures = true;
    this.dirtyProducts = true;
    this.lastProductBuild = 0;
    this.floor = 0;

    const gg = new THREE.PlaneGeometry(1.9, 0.92).rotateX(-Math.PI / 2);
    this.ghostMat = new THREE.MeshBasicMaterial({ map: slotTexture(), transparent: true, depthWrite: false, opacity: 0.42 });
    this.ghostMesh = new THREE.InstancedMesh(gg, this.ghostMat, 256);
    this.ghostMesh.count = 0;
    this.ghostMesh.userData.kind = 'ghost';
    this.ghostIndex = [];
    this.group.add(this.ghostMesh);

    this.highlight = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: 0x5cff9d, transparent: true, opacity: 0.22, depthWrite: false }));
    this.highlight.visible = false;
    this.highlight.matrixAutoUpdate = false;
    this.group.add(this.highlight);
  }

  markFixtures() {
    this.dirtyFixtures = true;
    this.dirtyProducts = true;
  }

  markProducts() {
    this.dirtyProducts = true;
  }

  setFloor(f) {
    if (this.floor === f) return;
    this.floor = f;
    this.markFixtures();
  }

  fixtureMatrix(f, out = _m) {
    out.makeRotationY(f.rot);
    out.setPosition(f.x, f.floor * FLOOR_H, f.z);
    return out;
  }

  ensureFixtureMesh(type, n) {
    let mesh = this.fixtureMeshes[type];
    if (mesh && mesh.instanceMatrix.count >= n) return mesh;
    const cap = Math.max(16, Math.ceil(n * 1.5));
    if (mesh) {
      this.group.remove(mesh);
      mesh.dispose();
    }
    mesh = new THREE.InstancedMesh(fixtureGeometry(type, FIXTURES[type]), this.fixtureMat, cap);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.userData.kind = 'fixture';
    mesh.userData.type = type;
    this.fixtureMeshes[type] = mesh;
    this.group.add(mesh);
    return mesh;
  }

  rebuildFixtures() {
    const floor = this.floor;
    const byType = {};
    for (const t of Object.keys(FIXTURES)) byType[t] = [];
    for (const f of this.game.state.fixtures) if (f.floor === floor) byType[f.type].push(f);
    for (const t of Object.keys(byType)) {
      const list = byType[t];
      if (!list.length && !this.fixtureMeshes[t]) continue;
      const mesh = this.ensureFixtureMesh(t, list.length);
      list.forEach((f, i) => mesh.setMatrixAt(i, this.fixtureMatrix(f)));
      mesh.count = list.length;
      mesh.instanceMatrix.needsUpdate = true;
      mesh.visible = list.length > 0;
      if (list.length) {
        mesh.computeBoundingSphere();
        mesh.computeBoundingBox();
      }
      this.fixtureIndex[t] = list;
    }
    // glass fronts
    const cold = [...byType.fridge, ...byType.freezer];
    if (cold.length > this.glassMesh.instanceMatrix.count) {
      const old = this.glassMesh;
      this.glassMesh = new THREE.InstancedMesh(old.geometry, old.material, cold.length + 64);
      this.glassMesh.renderOrder = 2;
      this.group.remove(old);
      this.group.add(this.glassMesh);
    }
    cold.forEach((f, i) => {
      _l.makeTranslation(0, 1.0, 0.485);
      _m.multiplyMatrices(this.fixtureMatrix(f, new THREE.Matrix4()), _l);
      this.glassMesh.setMatrixAt(i, _m);
    });
    this.glassMesh.count = cold.length;
    this.glassMesh.instanceMatrix.needsUpdate = true;
    if (cold.length) this.glassMesh.computeBoundingSphere();
    // ghosts (empty slots)
    const empty = this.game.store.emptySlots(floor);
    if (empty.length > this.ghostMesh.instanceMatrix.count) {
      const old = this.ghostMesh;
      this.group.remove(old);
      this.ghostMesh = new THREE.InstancedMesh(old.geometry, this.ghostMat, empty.length + 32);
      this.ghostMesh.userData.kind = 'ghost';
      this.group.add(this.ghostMesh);
      old.dispose();
    }
    empty.forEach((s, i) => {
      _m.makeRotationY(s.rot);
      _m.setPosition(s.x, floor * FLOOR_H + 0.02, s.z);
      this.ghostMesh.setMatrixAt(i, _m);
    });
    this.ghostMesh.count = empty.length;
    this.ghostMesh.instanceMatrix.needsUpdate = true;
    this.ghostMesh.visible = empty.length > 0;
    if (empty.length) this.ghostMesh.computeBoundingSphere();
    this.ghostIndex = empty;
    this.dirtyFixtures = false;
  }

  ensureProductMesh(shape, n) {
    let pm = this.productMeshes[shape];
    if (pm && pm.cap >= n) return pm;
    const cap = Math.max(64, Math.ceil(n * 1.5));
    if (pm) {
      this.group.remove(pm.body, pm.accent);
      pm.body.dispose();
      pm.accent.dispose();
    }
    const geos = productGeometries(shape);
    const printed = !['sphere', 'loaf', 'ball'].includes(shape);
    const body = new THREE.InstancedMesh(geos.body, printed ? this.productMat : this.plainMat, cap);
    const accent = new THREE.InstancedMesh(geos.accent, this.accentMat, cap);
    body.setColorAt(0, _c.set(0xffffff));
    accent.setColorAt(0, _c.set(0xffffff));
    body.castShadow = false;
    body.receiveShadow = true;
    pm = { body, accent, cap };
    this.productMeshes[shape] = pm;
    this.group.add(body, accent);
    return pm;
  }

  rebuildProducts() {
    const floor = this.floor;
    const rows = this.game.store.rows();
    // first pass: count per shape
    const counts = {};
    const fixtures = this.game.state.fixtures.filter((f) => f.floor === floor);
    for (const f of fixtures) {
      const cap = FIXTURES[f.type].cols * rows;
      for (const lv of f.levels) {
        if (!lv.pid || lv.qty <= 0) continue;
        const p = PRODUCT_MAP[lv.pid];
        if (!p) continue;
        counts[p.shape] = (counts[p.shape] || 0) + Math.min(lv.qty, cap);
      }
    }
    const used = {};
    for (const shape of Object.keys(counts)) {
      this.ensureProductMesh(shape, counts[shape]);
      used[shape] = 0;
    }
    let tags = 0;
    const eco = this.game.economy;
    const tagCap = fixtures.length * 4 + 8;
    if (tagCap > this.tagMesh.instanceMatrix.count) {
      const old = this.tagMesh;
      this.tagMesh = new THREE.InstancedMesh(old.geometry, old.material, tagCap + 128);
      this.tagMesh.setColorAt(0, _c.set(0xffffff));
      this.group.remove(old);
      this.group.add(this.tagMesh);
    }
    for (const f of fixtures) {
      const def = FIXTURES[f.type];
      const M = this.fixtureMatrix(f, new THREE.Matrix4());
      const cols = def.cols;
      const cap = cols * rows;
      f.levels.forEach((lv, li) => {
        if (!lv.pid) return;
        const p = PRODUCT_MAP[lv.pid];
        if (!p) return;
        const L = def.levels[li];
        {
          const zt = (L.zMax ?? 0.43) + 0.02;
          _l.makeTranslation(-0.55, L.y - 0.025, zt);
          _m.multiplyMatrices(M, _l);
          this.tagMesh.setMatrixAt(tags, _m);
          const r = eco.price(p.id) / eco.market(p.id);
          this.tagMesh.setColorAt(tags, _c.set(r < 0.97 ? 0xffd23f : r > 1.25 ? 0xff7a6b : lv.qty <= 0 ? 0xb9c2cc : 0xffffff));
          tags++;
        }
        if (lv.qty <= 0) return;
        const zMin = L.zMin ?? -0.37;
        const zMax = L.zMax ?? 0.37;
        const cellW = 1.84 / cols;
        const cellD = (zMax - zMin) / rows;
        const sh = SHAPES[p.shape];
        const s = Math.min(1.2, (cellW * 0.9) / sh.w, (cellD * 0.95) / sh.d, (L.h * 0.95) / sh.h);
        const pm = this.productMeshes[p.shape];
        const n = Math.min(lv.qty, cap);
        for (let i = 0; i < n; i++) {
          const r = Math.floor(i / cols);
          const c = i % cols;
          // small stable jitter so shelves look hand-stocked, not machine-placed
          const h = Math.sin((f.id * 131 + li * 17 + i * 7.13) * 12.9898) * 43758.5453;
          const j = h - Math.floor(h) - 0.5;
          _l.makeRotationY(j * 0.16);
          _l.scale(_sv.set(s, s, s));
          _l.setPosition(-0.92 + cellW * (c + 0.5) + j * cellW * 0.08, L.y, zMin + cellD * (r + 0.5) - Math.abs(j) * cellD * 0.1);
          _m.multiplyMatrices(M, _l);
          const k = used[p.shape]++;
          pm.body.setMatrixAt(k, _m);
          pm.accent.setMatrixAt(k, _m);
          pm.body.setColorAt(k, _c.set(p.color));
          pm.accent.setColorAt(k, _c.set(p.accent));
        }
      });
    }
    this.tagMesh.count = tags;
    this.tagMesh.instanceMatrix.needsUpdate = true;
    if (this.tagMesh.instanceColor) this.tagMesh.instanceColor.needsUpdate = true;
    if (tags) this.tagMesh.computeBoundingSphere();
    for (const shape of Object.keys(this.productMeshes)) {
      const pm = this.productMeshes[shape];
      const n = used[shape] || 0;
      for (const m of [pm.body, pm.accent]) {
        m.count = n;
        m.visible = n > 0;
        m.instanceMatrix.needsUpdate = true;
        if (m.instanceColor) m.instanceColor.needsUpdate = true;
        if (n) m.computeBoundingSphere();
      }
    }
    this.dirtyProducts = false;
  }

  update() {
    if (this.dirtyFixtures) this.rebuildFixtures();
    const now = performance.now();
    if (this.dirtyProducts && now - this.lastProductBuild > 70) {
      this.lastProductBuild = now;
      this.rebuildProducts();
    }
  }

  raycastTargets() {
    const out = [];
    for (const t of Object.keys(this.fixtureMeshes)) {
      const m = this.fixtureMeshes[t];
      if (m.visible && m.count > 0) out.push(m);
    }
    if (this.ghostMesh.visible && this.ghostMesh.count > 0) out.push(this.ghostMesh);
    return out;
  }

  // Resolve a raycast hit on a fixture into { fixture, level }.
  resolveFixtureHit(hit) {
    const list = this.fixtureIndex[hit.object.userData.type];
    if (!list) return null;
    const f = list[hit.instanceId];
    if (!f) return null;
    const def = FIXTURES[f.type];
    _inv.copy(this.fixtureMatrix(f)).invert();
    _v.copy(hit.point).applyMatrix4(_inv);
    let best = -1;
    for (let i = 0; i < def.levels.length; i++) {
      const L = def.levels[i];
      const zMin = (L.zMin ?? -0.45) - 0.12;
      const zMax = (L.zMax ?? 0.45) + 0.12;
      if (_v.y >= L.y - 0.1 && _v.z >= zMin && _v.z <= zMax) best = i;
    }
    if (best < 0) best = 0;
    return { fixture: f, level: best };
  }

  resolveGhostHit(hit) {
    return this.ghostIndex[hit.instanceId] || null;
  }

  showHighlight(f, li, color = 0x5cff9d) {
    const def = FIXTURES[f.type];
    const L = def.levels[li];
    if (!L) return this.hideHighlight();
    const zMin = L.zMin ?? -0.42;
    const zMax = L.zMax ?? 0.42;
    const M = this.fixtureMatrix(f, new THREE.Matrix4());
    _l.makeScale(1.94, L.h + 0.04, zMax - zMin + 0.04);
    _l.setPosition(0, L.y + L.h / 2, (zMin + zMax) / 2);
    this.highlight.matrix.multiplyMatrices(M, _l);
    this.highlight.material.color.setHex(color);
    this.highlight.visible = true;
  }

  hideHighlight() {
    this.highlight.visible = false;
  }
}

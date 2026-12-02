// Renders small portraits of real game objects (products, fixtures, staff) for the UI cards.
// Results are cached as data URLs; generation is lazy and also trickles in during idle frames.
import * as THREE from 'three';
import { PRODUCTS, PRODUCT_MAP } from '../data/products.js';
import { FIXTURES, STAFF_ROLES } from '../data/gameData.js';
import { createProductMesh, fixtureGeometry, createHumanoid } from '../world/Meshes.js';

const SIZE = 96;

export class Thumbs {
  constructor(world) {
    this.world = world;
    this.cache = new Map();
    this.queue = [];
    this.scene = new THREE.Scene();
    this.scene.environment = world.envMap || null;
    this.scene.environmentIntensity = 0.6;
    this.scene.add(new THREE.HemisphereLight(0xffffff, 0x8c8070, 1.6));
    const d = new THREE.DirectionalLight(0xffffff, 2.2);
    d.position.set(2, 4, 3);
    this.scene.add(d);
    this.camera = new THREE.PerspectiveCamera(28, 1, 0.01, 50);
    this.rt = new THREE.WebGLRenderTarget(SIZE, SIZE, { samples: 4 });
    this.rt.texture.colorSpace = THREE.SRGBColorSpace;
    this.pixels = new Uint8Array(SIZE * SIZE * 4);
    this.canvas = document.createElement('canvas');
    this.canvas.width = this.canvas.height = SIZE;
    this.ctx = this.canvas.getContext('2d');
    this.box = new THREE.Box3();
    this.fixtureMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.12 });
  }

  render(obj, { dir = [0.55, 0.42, 1], zoom = 1 } = {}) {
    const r = this.world.renderer;
    this.scene.add(obj);
    obj.updateMatrixWorld(true);
    this.box.setFromObject(obj);
    const c = this.box.getCenter(new THREE.Vector3());
    const s = this.box.getSize(new THREE.Vector3());
    const rad = Math.max(s.x, s.y, s.z) * 0.62;
    const dist = rad / Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2)) / zoom;
    const v = new THREE.Vector3(...dir).normalize().multiplyScalar(dist);
    this.camera.position.copy(c).add(v);
    this.camera.near = dist / 20;
    this.camera.far = dist * 4;
    this.camera.updateProjectionMatrix();
    this.camera.lookAt(c);
    const prevTarget = r.getRenderTarget();
    const prevColor = r.getClearColor(new THREE.Color());
    const prevAlpha = r.getClearAlpha();
    const prevShadow = r.shadowMap.enabled;
    r.shadowMap.enabled = false;
    r.setRenderTarget(this.rt);
    r.setClearColor(0x000000, 0);
    r.clear();
    r.render(this.scene, this.camera);
    r.readRenderTargetPixels(this.rt, 0, 0, SIZE, SIZE, this.pixels);
    r.setRenderTarget(prevTarget);
    r.setClearColor(prevColor, prevAlpha);
    r.shadowMap.enabled = prevShadow;
    this.scene.remove(obj);
    const img = this.ctx.createImageData(SIZE, SIZE);
    for (let y = 0; y < SIZE; y++) {
      const src = (SIZE - 1 - y) * SIZE * 4;
      img.data.set(this.pixels.subarray(src, src + SIZE * 4), y * SIZE * 4);
    }
    this.ctx.putImageData(img, 0, 0);
    return this.canvas.toDataURL('image/png');
  }

  get(key, make) {
    if (this.cache.has(key)) return this.cache.get(key);
    let url = '';
    try {
      url = make();
    } catch (err) {
      console.warn('thumb failed', key, err);
    }
    this.cache.set(key, url);
    return url;
  }

  product(pid) {
    return this.get('p:' + pid, () => {
      const p = PRODUCT_MAP[pid];
      const g = new THREE.Group();
      const m = createProductMesh(p, 1);
      g.add(m);
      // a little cluster reads better than a single item
      if (p.shape !== 'ball' && p.shape !== 'flat') {
        const m2 = createProductMesh(p, 1);
        m2.position.set(-0.75 * (m.children[0].geometry.boundingSphere?.radius || 0.1), 0, -0.06);
        m2.rotation.y = 0.3;
        g.add(m2);
      }
      return this.render(g, { dir: [0.35, 0.3, 1] });
    });
  }

  fixture(type) {
    return this.get('f:' + type, () => this.render(new THREE.Mesh(fixtureGeometry(type, FIXTURES[type]), this.fixtureMat), { dir: [0.7, 0.45, 1], zoom: 1.05 }));
  }

  staff(role) {
    return this.get('s:' + role, () => {
      const R = STAFF_ROLES[role];
      const h = createHumanoid({ shirt: R.color, pants: 0x2d3436, skin: 0xe0ac69, hair: 0x3b2618, cap: role === 'manager' ? null : R.color, apron: role === 'cashier' || role === 'stocker' ? 0xf5f6fa : null, style: 0 });
      return this.render(h.group, { dir: [0.4, 0.15, 1], zoom: 1.15 });
    });
  }

  // Generate a few thumbnails per frame in the background so the tablet opens instantly later.
  warmup() {
    if (!this.queue.length && !this.warmed) {
      this.warmed = true;
      this.queue = [...Object.keys(STAFF_ROLES).map((r) => () => this.staff(r)), ...Object.keys(FIXTURES).map((t) => () => this.fixture(t)), ...PRODUCTS.map((p) => () => this.product(p.id))];
    }
    for (let i = 0; i < 2 && this.queue.length; i++) this.queue.shift()();
  }
}

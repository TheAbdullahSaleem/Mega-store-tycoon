// Checkout counters: queues, items on the belt, scanning (player or cashier) and payment.
import * as THREE from 'three';
import { PRODUCT_MAP } from '../data/products.js';
import { mergeParts, createProductMesh, lambert } from '../world/Meshes.js';
import { checkoutX, queueSpot, MAX_QUEUE } from '../world/layout.js';
import { signTexture } from '../world/Textures.js';
import { fmtMoney } from '../core/util.js';

const VISIBLE_ITEMS = 12;
const CARD_GEO = new THREE.BoxGeometry(0.2, 0.012, 0.13);
const CASH_GEO = new THREE.BoxGeometry(0.24, 0.04, 0.12);

export class CheckoutSystem {
  constructor(game) {
    this.game = game;
    this.group = new THREE.Group();
    game.world.scene.add(this.group);
    this.list = [];
    this.flying = [];
    this.counterMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.38, metalness: 0.15 });
  }
  get s() {
    return this.game.state;
  }

  rebuild() {
    const n = this.s.checkouts;
    while (this.list.length > n) {
      const co = this.list.pop();
      co.group.removeFromParent();
    }
    for (let i = 0; i < n; i++) {
      if (!this.list[i]) this.list[i] = this.createCheckout(i);
    }
  }

  clear() {
    for (const co of this.list) co.group.removeFromParent();
    this.list = [];
  }

  createCheckout(i) {
    const x = checkoutX(i);
    const g = new THREE.Group();
    const parts = [
      { w: 0.82, h: 0.88, d: 3.6, x, y: 0.44, z: -3.4, c: 0x2c3e50 },
      { w: 0.88, h: 0.05, d: 3.66, x, y: 0.905, z: -3.4, c: 0xe3e8ec },
      { w: 0.52, h: 0.02, d: 1.8, x: x + 0.06, y: 0.94, z: -4.15, c: 0x1e1e1e },
      { w: 0.3, h: 0.012, d: 0.22, x: x + 0.06, y: 0.937, z: -3.0, c: 0xff4757 },
      { w: 0.36, h: 0.16, d: 0.3, x: x - 0.22, y: 1.01, z: -2.45, c: 0x2d3436 },
      { w: 0.32, h: 0.24, d: 0.03, x: x - 0.22, y: 1.22, z: -2.36, c: 0x74b9ff },
      { w: 0.12, h: 0.06, d: 0.16, x: x + 0.28, y: 0.96, z: -2.35, c: 0x111111 },
      { w: 0.6, h: 0.02, d: 0.55, x, y: 0.935, z: -1.9, c: 0xb2bec3 },
      { geo: new THREE.CylinderGeometry(0.04, 0.04, 2.3, 8), x: x + 0.36, y: 1.15, z: -5.15, c: 0x95a5a6 },
    ];
    const m = new THREE.Mesh(mergeParts(parts), this.counterMat);
    m.castShadow = true;
    m.receiveShadow = true;
    g.add(m);
    const tex = signTexture(String(i + 1), { bg: '#d62839', fg: '#fff', w: 128, h: 128, font: 'bold 96px' });
    const num = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.42, 0.06), new THREE.MeshBasicMaterial({ map: tex }));
    num.position.set(x + 0.36, 2.45, -5.15);
    g.add(num);
    this.group.add(g);
    return { index: i, x, group: g, queue: [], items: [], stage: 'idle', total: 0, payMesh: null, scanT: 0, payT: 0, customer: null };
  }

  // Customer chooses the best counter. Returns the checkout or null if every line is full.
  join(c) {
    let best = null;
    let bestScore = Infinity;
    for (const co of this.list) {
      if (co.queue.length >= MAX_QUEUE) continue;
      const staffed = this.game.staff.cashierAt(co.index) ? -0.6 : 0;
      const score = co.queue.length + staffed + co.index * 0.05;
      if (score < bestScore) {
        bestScore = score;
        best = co;
      }
    }
    if (!best) return null;
    best.queue.push(c);
    return best;
  }

  leave(c) {
    for (const co of this.list) {
      const i = co.queue.indexOf(c);
      if (i < 0) continue;
      co.queue.splice(i, 1);
      if (i === 0) this.resetCounter(co);
      co.queue.forEach((q, k) => q.setQueueSpot(co, k));
    }
  }

  resetCounter(co) {
    for (const it of co.items) if (it.mesh) it.mesh.removeFromParent();
    co.items = [];
    if (co.payMesh) co.payMesh.removeFromParent();
    co.payMesh = null;
    co.stage = 'idle';
    co.total = 0;
    co.customer = null;
  }

  itemSlotPos(co, k) {
    const col = k % 2;
    const row = Math.floor(k / 2);
    return new THREE.Vector3(co.x + (col ? 0.17 : -0.07), 0.94, -4.95 + row * 0.27);
  }

  layoutItems(co) {
    let k = 0;
    for (const it of co.items) {
      if (it.scanned) continue;
      if (k < VISIBLE_ITEMS) {
        if (!it.mesh) {
          it.mesh = createProductMesh(PRODUCT_MAP[it.pid], 1.25);
          it.mesh.userData.kind = 'counterItem';
          it.mesh.traverse((o) => (o.userData.co = co.index));
          this.group.add(it.mesh);
        }
        it.mesh.position.copy(this.itemSlotPos(co, k));
        it.mesh.userData.item = it;
        it.mesh.traverse((o) => (o.userData.item = it));
      }
      k++;
    }
  }

  startCustomer(co, c) {
    this.resetCounter(co);
    co.customer = c;
    for (const line of c.basket) for (let i = 0; i < line.qty; i++) co.items.push({ pid: line.pid, price: line.price, scanned: false, mesh: null });
    co.stage = co.items.length ? 'scanning' : 'payment';
    co.scanT = 0.6;
    co.waitStart = performance.now();
    this.layoutItems(co);
    if (co.stage === 'payment') this.showPayment(co);
  }

  scanItem(co, it, byPlayer) {
    if (co.stage !== 'scanning' || !it || it.scanned) return false;
    it.scanned = true;
    co.total += it.price;
    if (it.mesh) {
      this.flying.push({ mesh: it.mesh, from: it.mesh.position.clone(), to: new THREE.Vector3(co.x, 1.0, -1.9), t: 0 });
      it.mesh = null;
    }
    this.game.audio.play('beep');
    if (byPlayer) {
      this.game.stat('itemsScanned', 1);
      this.game.progress.event('scan', 1);
    }
    if (co.customer) co.customer.beingServed = true;
    if (co.items.every((x) => x.scanned)) {
      co.stage = 'payment';
      co.payT = 0.7;
      this.showPayment(co);
    } else this.layoutItems(co);
    return true;
  }

  scanNext(co, byPlayer) {
    const it = co.items.find((x) => !x.scanned);
    return this.scanItem(co, it, byPlayer);
  }

  showPayment(co) {
    if (co.payMesh) return;
    const card = Math.random() < 0.6;
    const m = new THREE.Mesh(card ? CARD_GEO : CASH_GEO, lambert(card ? 0x1e6fff : 0x2ecc71));
    m.position.set(co.x + 0.3, 1.08, -3.05);
    m.userData.kind = 'pay';
    m.userData.co = co.index;
    m.userData.card = card;
    co.payMesh = m;
    this.group.add(m);
  }

  pay(co, byPlayer) {
    if (co.stage !== 'payment') return false;
    const c = co.customer;
    const eco = this.game.economy;
    let amount = co.total * eco.revenueMult();
    const units = co.items.length;
    let tip = 0;
    if (c && c.vip) tip = amount * 0.3;
    amount += tip;
    eco.earn(amount);
    const s = this.s;
    s.today.revenue += amount;
    s.today.items += units;
    s.today.customers++;
    s.run.revenue += amount;
    s.run.customers++;
    this.game.stat('revenue', amount);
    this.game.stat('itemsSold', units);
    this.game.stat('customersServed', 1);
    if (c && c.vip) this.game.stat('vipServed', 1);
    this.game.progress.event('serve', 1);
    this.game.progress.event('revenue', amount);
    let xp = 0;
    for (const it of co.items) xp += 2 + it.price * 0.25;
    eco.addXP(xp);
    this.game.audio.play('cash');
    const pos = new THREE.Vector3(co.x + 0.3, 1.5, -3.1);
    this.game.ui.floatText(pos, `+${fmtMoney(amount)}${tip > 0 ? ' 👑' : ''}`, 'money');
    if (c) {
      const waited = (performance.now() - (co.waitStart || performance.now())) / 1000;
      c.onPaid(byPlayer, waited);
    }
    const idx = this.list.indexOf(co);
    void idx;
    co.queue.shift();
    this.resetCounter(co);
    co.queue.forEach((q, k) => q.setQueueSpot(co, k));
    return true;
  }

  update(dt) {
    for (const co of this.list) {
      const head = co.queue[0];
      if (co.stage === 'idle' && head && head.state === 'atCounter') this.startCustomer(co, head);
      if (co.stage !== 'idle' && (!head || co.customer !== head)) this.resetCounter(co);
      const cashier = this.game.staff.cashierAt(co.index);
      if (cashier && co.stage === 'scanning') {
        co.scanT -= dt;
        if (co.scanT <= 0) {
          co.scanT = cashier.scanInterval();
          this.scanNext(co, false);
          cashier.scanAnim();
        }
      } else if (cashier && co.stage === 'payment') {
        co.payT -= dt;
        if (co.payT <= 0) this.pay(co, false);
      }
      if (co.payMesh) {
        co.payMesh.position.y = 1.08 + Math.sin(performance.now() / 200) * 0.03;
        co.payMesh.rotation.y += dt * 1.5;
      }
    }
    for (let i = this.flying.length - 1; i >= 0; i--) {
      const f = this.flying[i];
      f.t += dt * 5;
      f.mesh.position.lerpVectors(f.from, f.to, Math.min(1, f.t));
      f.mesh.position.y += Math.sin(Math.min(1, f.t) * Math.PI) * 0.15;
      f.mesh.scale.setScalar(1.25 * (1 - Math.min(1, f.t) * 0.7));
      if (f.t >= 1) {
        f.mesh.removeFromParent();
        this.flying.splice(i, 1);
      }
    }
  }

  raycastTargets() {
    const out = [];
    for (const co of this.list) {
      for (const it of co.items) if (it.mesh && !it.scanned) out.push(it.mesh);
      if (co.payMesh) out.push(co.payMesh);
    }
    return out;
  }

  navRects() {
    return this.list.map((co) => ({ minX: co.x - 0.44, maxX: co.x + 0.44, minZ: -5.22, maxZ: -1.58 }));
  }

  queuePos(co, k) {
    return queueSpot(co.index, k);
  }

  busy() {
    return this.list.some((co) => co.queue.length > 0);
  }
}

// Product orders, deliveries to the loading dock, and cardboard boxes in the world.
import * as THREE from 'three';
import { PRODUCT_MAP } from '../data/products.js';
import { createBoxMesh } from '../world/Meshes.js';
import { dockSpots, FLOOR_H } from '../world/layout.js';
import { fmtMoney } from '../core/util.js';

export class BoxSystem {
  constructor(game) {
    this.game = game;
    this.group = new THREE.Group();
    game.world.scene.add(this.group);
    this.meshes = new Map(); // box id -> mesh
    this.fullWarned = 0;
    this.truckSound = 0;
  }
  get s() {
    return this.game.state;
  }

  capacity() {
    return 12 + 6 * this.game.economy.up('dock');
  }
  onDock() {
    return this.s.boxes.filter((b) => b.spot !== null && b.spot !== undefined).length;
  }
  dockUsed() {
    return this.onDock() + this.s.orders.length;
  }

  // Order `count` boxes of pid. Returns number actually ordered.
  order(pid, count = 1, silent = false) {
    const p = PRODUCT_MAP[pid];
    if (!p || !this.game.economy.productUnlocked(p)) return 0;
    let n = 0;
    for (let i = 0; i < count; i++) {
      if (this.dockUsed() >= this.capacity()) {
        if (!silent) {
          this.game.ui.toast('Loading dock is full! Unpack boxes or upgrade the dock.', 'error');
          this.game.audio.play('error');
        }
        break;
      }
      const cost = this.game.economy.boxCost(pid);
      if (silent ? !this.game.economy.canAfford(cost) : !this.game.economy.spend(cost, p.name)) break;
      if (silent) this.game.economy.spend(cost);
      this.s.today.orderCosts += cost;
      this.s.orders.push({ pid, qty: this.game.economy.boxQty(p), eta: this.game.economy.deliveryTime() + i * 0.35 });
      n++;
    }
    if (n > 0) {
      this.game.stat('boxesOrdered', n);
      if (!silent) {
        this.game.audio.play('buy');
        this.game.ui.toast(`Ordered ${n}× ${p.name} (${fmtMoney(this.game.economy.boxCost(pid) * n)})`, 'success');
      }
    }
    return n;
  }

  freeSpot() {
    const used = new Set(this.s.boxes.filter((b) => b.spot !== null && b.spot !== undefined).map((b) => b.spot));
    const cap = Math.min(this.capacity(), 48);
    for (let i = 0; i < cap; i++) if (!used.has(i)) return i;
    return -1;
  }

  update(dt) {
    const orders = this.s.orders;
    let arrived = 0;
    for (let i = 0; i < orders.length; i++) {
      const o = orders[i];
      o.eta -= dt;
      if (o.eta > 0) continue;
      const spot = this.freeSpot();
      if (spot < 0) {
        o.eta = 0;
        if (performance.now() - this.fullWarned > 15000) {
          this.fullWarned = performance.now();
          this.game.ui.toast('Deliveries waiting: loading dock is full!', 'warn');
        }
        continue;
      }
      const sp = dockSpots(this.s.stage)[spot];
      this.createBox(o.pid, o.qty, 0, sp.x, sp.y, sp.z, spot, (Math.random() - 0.5) * 0.2);
      orders.splice(i, 1);
      i--;
      arrived++;
    }
    if (arrived > 0 && performance.now() - this.truckSound > 2500) {
      this.truckSound = performance.now();
      this.game.audio.play('truck');
    }
    // pop-in animation
    for (const m of this.meshes.values()) {
      if (m.userData.pop < 1) {
        m.userData.pop = Math.min(1, m.userData.pop + dt * 4);
        const t = m.userData.pop;
        m.scale.setScalar(0.3 + 0.7 * (1 - Math.pow(1 - t, 3)) + Math.sin(t * Math.PI) * 0.1);
      }
    }
  }

  createBox(pid, qty, floor, x, y, z, spot = null, rotY = 0) {
    const b = { id: this.s.nextId++, pid, qty, floor, x, y, z, rotY, spot };
    this.s.boxes.push(b);
    this.ensureMesh(b, true);
    return b;
  }

  ensureMesh(b, pop = false) {
    let m = this.meshes.get(b.id);
    if (!m) {
      m = createBoxMesh(PRODUCT_MAP[b.pid]);
      m.userData.boxId = b.id;
      m.userData.kind = 'box';
      m.userData.pop = pop ? 0 : 1;
      m.traverse((o) => (o.userData.boxId = b.id));
      this.meshes.set(b.id, m);
      this.group.add(m);
    }
    this.syncMesh(b);
    return m;
  }

  syncMesh(b) {
    const m = this.meshes.get(b.id);
    if (!m || b.held || b.carrier) return;
    if (m.parent !== this.group) this.group.add(m);
    m.position.set(b.x, b.floor * FLOOR_H + b.y, b.z);
    m.rotation.set(0, b.rotY || 0, 0);
    m.visible = b.floor === this.game.player.floor;
  }

  rebuildAll() {
    for (const m of this.meshes.values()) m.removeFromParent();
    this.meshes.clear();
    for (const b of this.s.boxes) this.ensureMesh(b);
  }

  // Called when floor changes / stage changes
  refreshVisibility() {
    for (const b of this.s.boxes) this.syncMesh(b);
  }

  relocateDock() {
    const spots = dockSpots(this.s.stage);
    for (const b of this.s.boxes) {
      if (b.spot !== null && b.spot !== undefined && spots[b.spot]) {
        const sp = spots[b.spot];
        b.x = sp.x;
        b.y = sp.y;
        b.z = sp.z;
        b.floor = 0;
      }
    }
    this.refreshVisibility();
  }

  get(id) {
    return this.s.boxes.find((b) => b.id === id) || null;
  }

  remove(b) {
    const i = this.s.boxes.indexOf(b);
    if (i >= 0) this.s.boxes.splice(i, 1);
    const m = this.meshes.get(b.id);
    if (m) {
      m.removeFromParent();
      this.meshes.delete(b.id);
    }
  }

  detachFromDock(b) {
    b.spot = null;
    // let boxes stacked above fall down
    if (b.y < 0.1) {
      const above = this.s.boxes.find((o) => o !== b && o.spot !== null && o.y > 0.1 && Math.abs(o.x - b.x) < 0.05 && Math.abs(o.z - b.z) < 0.05);
      if (above) {
        above.spot = above.spot - 24;
        above.y = 0;
        this.syncMesh(above);
      }
    }
  }

  raycastTargets(floor) {
    const out = [];
    for (const b of this.s.boxes) {
      if (b.held || b.carrier || b.floor !== floor) continue;
      const m = this.meshes.get(b.id);
      if (m) out.push(m);
    }
    return out;
  }

  // Discard a box for a partial refund (frees dock space).
  discard(b) {
    const p = PRODUCT_MAP[b.pid];
    const refund = Math.round(p.cost * b.qty * 0.5 * 100) / 100;
    this.remove(b);
    this.game.economy.earn(refund);
    this.game.audio.play('trash');
    this.game.ui.toast(`Returned box of ${p.name} (+${fmtMoney(refund)})`);
  }

  boxesOf(pid) {
    let n = 0;
    for (const b of this.s.boxes) if (b.pid === pid) n += b.qty;
    for (const o of this.s.orders) if (o.pid === pid) n += o.qty;
    return n;
  }
}

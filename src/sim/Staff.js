// Employees: cashiers, stockers, cleaners and managers with upgradeable skill levels.
import { STAFF_ROLES, STAFF_NAMES, STAFF_MAX_LEVEL, STAGES } from '../data/gameData.js';
import { PRODUCT_MAP } from '../data/products.js';
import { Agent } from './Agent.js';
import { createHumanoid, SKIN_TONES, HAIR_COLORS } from '../world/Meshes.js';
import { pick, rand, fmtMoney } from '../core/util.js';
import { cashierSpot, stageInfo, dockRect } from '../world/layout.js';

class Worker extends Agent {
  constructor(game, rec) {
    const role = STAFF_ROLES[rec.role];
    const model = createHumanoid({
      shirt: role.color,
      pants: 0x2d3436,
      skin: pick(SKIN_TONES),
      hair: pick(HAIR_COLORS),
      cap: rec.role === 'manager' ? null : role.color,
      apron: rec.role === 'cashier' || rec.role === 'stocker' ? 0xf5f6fa : null,
    });
    super(game, model);
    this.rec = rec;
    this.state = 'idle';
    this.timer = rand(0.2, 1);
    this.atStation = false;
    this.box = null;
    this.target = null;
    this.litter = null;
    this.armT = 0;
  }

  mult() {
    return this.game.economy.staffSpeedMult() * (1 + 0.15 * (this.rec.level - 1));
  }
  scanInterval() {
    return 0.85 / this.mult();
  }
  scanAnim() {
    this.armT = 0.25;
  }

  update(dt) {
    this.speed = 1.7 * (1 + 0.05 * (this.rec.level - 1)) * Math.min(1.6, this.game.economy.staffSpeedMult());
    this.updateMovement(dt);
    if (this.armT > 0) {
      this.armT -= dt;
      this.model.armR.rotation.x = -0.9 * Math.sin((this.armT / 0.25) * Math.PI);
    }
    switch (this.rec.role) {
      case 'cashier': return this.updateCashier(dt);
      case 'stocker': return this.updateStocker(dt);
      case 'cleaner': return this.updateCleaner(dt);
      case 'manager': return this.updateManager(dt);
      default: return null;
    }
  }

  wander(floor = 0) {
    const s = stageInfo(this.game.state.stage);
    const x = rand(-s.W / 2 + 2, s.W / 2 - 2);
    const z = rand(-s.D + 2, -2);
    this.state = 'wander';
    this.goTo(floor, x, z, () => {
      this.state = 'idle';
      this.timer = rand(2, 5);
    });
  }

  // ---- cashier ----
  updateCashier() {
    const g = this.game;
    if (this.rec.assign === null || this.rec.assign >= g.state.checkouts) {
      this.rec.assign = g.staff.freeCheckout();
      this.atStation = false;
      this.state = 'idle';
    }
    if (this.rec.assign === null) return;
    if (!this.atStation && this.state !== 'toStation') {
      const sp = cashierSpot(this.rec.assign);
      this.state = 'toStation';
      this.goTo(0, sp.x, sp.z, () => {
        this.atStation = true;
        this.state = 'working';
        this.faceTo(sp.x + 5, sp.z);
      });
    }
  }

  // ---- stocker ----
  releaseJob() {
    const st = this.game.staff;
    if (this.target) st.reserved.delete(`${this.target.f.id}:${this.target.li}`);
    if (this.box && this.box.reservedBy === this.rec.id) this.box.reservedBy = null;
    this.target = null;
  }

  dropBox() {
    const b = this.box;
    if (!b) return;
    b.carrier = null;
    b.reservedBy = null;
    b.floor = this.floor;
    b.x = this.pos.x + Math.sin(this.yaw) * 0.5;
    b.z = this.pos.z + Math.cos(this.yaw) * 0.5;
    b.y = 0;
    this.game.boxes.syncMesh(b);
    this.box = null;
    this.carryPose = false;
  }

  updateStocker(dt) {
    const g = this.game;
    if (this.state === 'idle') {
      this.timer -= dt;
      if (this.timer > 0) return;
      this.timer = 1.0;
      const job = g.staff.findStockJob(this);
      if (!job) {
        if (Math.random() < 0.3) this.wander(0);
        return;
      }
      this.box = job.box;
      this.target = job.target;
      job.box.reservedBy = this.rec.id;
      g.staff.reserved.add(`${job.target.f.id}:${job.target.li}`);
      this.state = 'toBox';
      this.goTo(job.box.floor, job.box.x, job.box.z + 0.55, () => this.pickBox());
    } else if (this.state === 'toBox') {
      const b = this.box;
      if (!b || !g.state.boxes.includes(b) || b.held || (b.carrier && b.carrier !== this.rec.id)) {
        this.releaseJob();
        this.box = null;
        this.stop();
        this.state = 'idle';
      }
    } else if (this.state === 'stocking') {
      this.timer -= dt;
      if (this.timer > 0) return;
      this.timer = 0.38 / this.mult();
      const b = this.box;
      const t = this.target;
      if (!b || !t || !g.state.fixtures.includes(t.f)) return this.retarget();
      if (g.store.stockOne(t.f, t.li, b.pid)) {
        b.qty--;
        this.armT = 0.25;
        g.stat('itemsStocked', 1);
        g.progress.event('stock', 1);
        if (b.qty <= 0) {
          g.boxes.remove(b);
          this.box = null;
          this.carryPose = false;
          this.releaseJob();
          this.state = 'idle';
          this.timer = 0.3;
        }
      } else this.retarget();
    }
  }

  pickBox() {
    const g = this.game;
    const b = this.box;
    if (!b || !g.state.boxes.includes(b) || b.held || (b.carrier && b.carrier !== this.rec.id)) {
      this.releaseJob();
      this.box = null;
      this.state = 'idle';
      return;
    }
    g.boxes.detachFromDock(b);
    b.carrier = this.rec.id;
    const m = g.boxes.meshes.get(b.id);
    if (m) {
      this.model.carry.add(m);
      m.position.set(0, -0.15, 0);
      m.rotation.set(0, 0, 0);
      m.scale.setScalar(0.85);
      m.visible = true;
    }
    this.carryPose = true;
    this.goToTarget();
  }

  goToTarget() {
    const g = this.game;
    const t = this.target;
    const acc = g.store.access(t.f);
    this.state = 'toShelf';
    this.goTo(t.f.floor, acc.x, acc.z, () => {
      this.state = 'stocking';
      this.timer = 0.3;
      this.faceTo(t.f.x, t.f.z);
    });
  }

  retarget() {
    const g = this.game;
    if (this.target) g.staff.reserved.delete(`${this.target.f.id}:${this.target.li}`);
    this.target = null;
    if (!this.box) {
      this.state = 'idle';
      return;
    }
    const t = g.store.findRestockTarget(this.box.pid, g.staff.reserved);
    if (t) {
      this.target = t;
      g.staff.reserved.add(`${t.f.id}:${t.li}`);
      this.goToTarget();
    } else {
      this.dropBox();
      this.releaseJob();
      this.state = 'idle';
      this.timer = 2;
    }
  }

  // ---- cleaner ----
  updateCleaner(dt) {
    const g = this.game;
    if (this.state === 'idle') {
      this.timer -= dt;
      if (this.timer > 0) return;
      this.timer = 1.2;
      const l = g.litter.closestUnclaimed(this.floor, this.pos.x, this.pos.z);
      if (!l) {
        if (Math.random() < 0.25) this.wander(this.floor);
        return;
      }
      l.claimedBy = this.rec.id;
      this.litter = l;
      this.state = 'toLitter';
      this.goTo(l.floor, l.x, l.z + 0.4, () => {
        this.state = 'cleaning';
        this.timer = 1.4 / this.mult();
        this.faceTo(l.x, l.z);
      });
    } else if (this.state === 'toLitter') {
      if (!this.litter || !g.state.litter.includes(this.litter)) {
        this.stop();
        this.state = 'idle';
        this.litter = null;
      }
    } else if (this.state === 'cleaning') {
      this.timer -= dt;
      this.model.armR.rotation.x = -0.6 + Math.sin(performance.now() / 80) * 0.4;
      if (this.timer <= 0) {
        if (this.litter && g.state.litter.includes(this.litter)) g.litter.clean(this.litter, false);
        this.litter = null;
        this.model.armR.rotation.x = 0;
        this.state = 'idle';
        this.timer = 0.3;
      }
    }
  }

  // ---- manager ----
  updateManager(dt) {
    const g = this.game;
    this.timer -= dt;
    if (this.state === 'idle' && this.timer <= 0) this.wander(0);
    this.orderT = (this.orderT ?? 3) - dt;
    if (this.orderT <= 0) {
      this.orderT = 8 / this.mult();
      g.staff.autoOrder(this);
    }
  }
}

export class StaffSystem {
  constructor(game) {
    this.game = game;
    this.workers = new Map();
    this.reserved = new Set();
  }
  get s() {
    return this.game.state;
  }

  limit(role) {
    const st = STAGES[this.s.stage];
    switch (role) {
      case 'cashier': return this.s.checkouts;
      case 'stocker': return 2 + this.s.stage * 2;
      case 'cleaner': return 1 + this.s.stage;
      case 'manager': return st.floors;
      default: return 0;
    }
  }
  count(role) {
    return this.s.staff.filter((x) => x.role === role).length;
  }

  freeCheckout() {
    const used = new Set(this.s.staff.filter((x) => x.role === 'cashier' && x.assign !== null).map((x) => x.assign));
    for (let i = 0; i < this.s.checkouts; i++) if (!used.has(i)) return i;
    return null;
  }

  hire(role) {
    const R = STAFF_ROLES[role];
    const g = this.game;
    if (this.s.level < R.level) {
      g.ui.toast(`Requires level ${R.level}`, 'error');
      return false;
    }
    if (this.count(role) >= this.limit(role)) {
      g.ui.toast(role === 'cashier' ? 'Build another checkout first' : `Max ${R.name}s for this store size`, 'error');
      return false;
    }
    if (!g.economy.spend(g.economy.hireCost(role), R.name)) return false;
    const used = new Set(this.s.staff.map((x) => x.name));
    const name = STAFF_NAMES.find((n) => !used.has(n)) || pick(STAFF_NAMES);
    const rec = { id: this.s.nextId++, role, name, level: 1, assign: role === 'cashier' ? this.freeCheckout() : null };
    this.s.staff.push(rec);
    this.spawnWorker(rec);
    g.stat('staffHired', 1);
    g.audio.play('buy');
    g.ui.toast(`${R.icon} ${name} the ${R.name} joined your team!`, 'success');
    g.bus.emit('changed');
    return true;
  }

  fire(id) {
    const i = this.s.staff.findIndex((x) => x.id === id);
    if (i < 0) return;
    const rec = this.s.staff[i];
    const w = this.workers.get(id);
    if (w) {
      if (w.box) w.dropBox();
      w.releaseJob && w.releaseJob();
      if (w.litter) w.litter.claimedBy = null;
      w.dispose();
      this.workers.delete(id);
    }
    this.s.staff.splice(i, 1);
    this.game.ui.toast(`${rec.name} was let go.`);
    this.game.bus.emit('changed');
  }

  upgrade(id) {
    const rec = this.s.staff.find((x) => x.id === id);
    if (!rec || rec.level >= STAFF_MAX_LEVEL) return false;
    if (!this.game.economy.spend(this.game.economy.staffUpgradeCost(rec), 'training')) return false;
    rec.level++;
    this.game.audio.play('buy');
    this.game.ui.toast(`${rec.name} is now level ${rec.level}!`, 'success');
    this.game.bus.emit('changed');
    return true;
  }

  spawnWorker(rec) {
    const w = new Worker(this.game, rec);
    const dr = dockRect(this.s.stage);
    if (rec.role === 'cashier' && rec.assign !== null && rec.assign < this.s.checkouts) {
      const sp = cashierSpot(rec.assign);
      w.place(0, sp.x - 0.5, sp.z - 1.5);
    } else w.place(0, rand(dr.minX, dr.maxX), dr.maxZ + 0.6);
    this.workers.set(rec.id, w);
    return w;
  }

  spawnAll() {
    this.clear();
    for (const rec of this.s.staff) this.spawnWorker(rec);
  }

  clear() {
    for (const w of this.workers.values()) w.dispose();
    this.workers.clear();
    this.reserved.clear();
    for (const b of this.s.boxes) {
      b.carrier = null;
      b.reservedBy = null;
    }
  }

  cashierAt(i) {
    for (const w of this.workers.values()) if (w.rec.role === 'cashier' && w.rec.assign === i && w.atStation) return w;
    return null;
  }

  findStockJob() {
    const boxes = this.s.boxes.filter((b) => !b.held && !b.carrier && !b.reservedBy);
    boxes.sort((a, b) => (a.spot === null) - (b.spot === null));
    for (const b of boxes) {
      const t = this.game.store.findRestockTarget(b.pid, this.reserved);
      if (t) return { box: b, target: t };
    }
    return null;
  }

  autoOrder(mgr) {
    const g = this.game;
    const eco = g.economy;
    let budget = 1 + Math.floor(mgr.rec.level / 3);
    const displayed = g.store.displayed(1);
    const entries = [...displayed.entries()].map(([pid, e]) => {
      const cap = g.store.shelfCapacityFor(pid);
      const stock = e.qty + g.boxes.boxesOf(pid);
      return { pid, ratio: stock / Math.max(1, cap) };
    }).filter((x) => x.ratio < 0.6 && eco.productUnlocked(PRODUCT_MAP[x.pid]));
    entries.sort((a, b) => a.ratio - b.ratio);
    let ordered = 0;
    for (const e of entries) {
      if (budget <= 0) break;
      const cost = eco.boxCost(e.pid);
      if (this.s.money < cost * 2) break;
      if (g.boxes.dockUsed() >= g.boxes.capacity()) break;
      ordered += g.boxes.order(e.pid, 1, true);
      budget--;
    }
    if (ordered > 0) {
      mgr.showBubble('📋', 1.5);
      g.managerOrders = (g.managerOrders || 0) + ordered;
    }
  }

  releaseFixture(fid) {
    for (const w of this.workers.values()) {
      if (w.target && w.target.f.id === fid) w.retarget();
    }
  }

  update(dt) {
    for (const w of this.workers.values()) {
      try {
        w.update(dt);
      } catch (err) {
        console.error('worker update failed', err);
        w.state = 'idle';
      }
    }
  }

  replanAll() {
    for (const w of this.workers.values()) {
      if (w.rec.role === 'cashier') {
        w.atStation = false;
        w.state = 'idle';
      }
      w.replan();
    }
  }

  syncVisibility() {
    for (const w of this.workers.values()) w.syncModel();
  }

  // Before saving: put carried boxes back into the world at the carrier's feet.
  flushCarried() {
    for (const w of this.workers.values()) {
      if (w.box) {
        const b = w.box;
        b.floor = w.floor;
        b.x = w.pos.x;
        b.z = w.pos.z;
        b.y = 0;
      }
    }
  }

  wagesText() {
    return fmtMoney(this.game.economy.totalWages());
  }
}

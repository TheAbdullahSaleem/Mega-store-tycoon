// Fixtures & shelf stock logic.
import { FIXTURES } from '../data/gameData.js';
import { PRODUCT_MAP } from '../data/products.js';
import { slotsFor, slotAccess } from '../world/layout.js';
import { fmtMoney } from '../core/util.js';

export class Store {
  constructor(game) {
    this.game = game;
    this._slots = null;
    this._slotStage = -1;
  }
  get s() {
    return this.game.state;
  }

  rows() {
    return 2 + this.game.economy.up('shelfDepth');
  }
  capacity(f) {
    return FIXTURES[f.type].cols * this.rows();
  }

  slots() {
    if (this._slotStage !== this.s.stage) {
      this._slots = slotsFor(this.s.stage);
      this._slotStage = this.s.stage;
    }
    return this._slots;
  }

  emptySlots(floor) {
    const used = new Set(this.s.fixtures.map((f) => f.slot));
    return this.slots().filter((sl) => sl.floor === floor && !used.has(sl.id));
  }

  fixtureById(id) {
    return this.s.fixtures.find((f) => f.id === id) || null;
  }

  canPlace(type) {
    const def = FIXTURES[type];
    if (!def) return { ok: false, reason: 'Unknown fixture' };
    if (this.s.level < def.level) return { ok: false, reason: `Requires level ${def.level}` };
    return { ok: true };
  }

  placeFixture(slot, type) {
    const chk = this.canPlace(type);
    if (!chk.ok) {
      this.game.ui.toast(chk.reason, 'error');
      this.game.audio.play('error');
      return false;
    }
    if (this.s.fixtures.some((f) => f.slot === slot.id)) return false;
    const cost = this.game.economy.fixtureCost(type);
    if (!this.game.economy.spend(cost, FIXTURES[type].name)) return false;
    const def = FIXTURES[type];
    this.s.fixtures.push({
      id: this.s.nextId++, slot: slot.id, floor: slot.floor, x: slot.x, z: slot.z, rot: slot.rot, type,
      levels: def.levels.map(() => ({ pid: null, qty: 0 })),
    });
    this.game.stat('fixturesBought', 1);
    this.game.audio.play('build');
    this.game.storeRenderer.markFixtures();
    this.game.rebuildNav();
    this.game.ui.toast(`${def.icon} ${def.name} built!`, 'success');
    this.game.bus.emit('changed');
    return true;
  }

  isEmpty(f) {
    return f.levels.every((lv) => lv.qty <= 0);
  }

  sellValue(f) {
    return Math.round(FIXTURES[f.type].cost * 0.5);
  }

  sellFixture(f) {
    if (!this.isEmpty(f)) {
      this.game.ui.toast('Fixture must be empty before selling', 'error');
      return false;
    }
    const i = this.s.fixtures.indexOf(f);
    if (i < 0) return false;
    this.s.fixtures.splice(i, 1);
    const v = this.sellValue(f);
    this.game.economy.earn(v);
    this.game.audio.play('trash');
    this.game.ui.toast(`Sold ${FIXTURES[f.type].name} for ${fmtMoney(v)}`);
    this.game.staff.releaseFixture(f.id);
    this.game.storeRenderer.markFixtures();
    this.game.rebuildNav();
    this.game.bus.emit('changed');
    return true;
  }

  // Can `pid` be stocked into level li of fixture f?
  canStock(f, li, pid) {
    const p = PRODUCT_MAP[pid];
    const lv = f.levels[li];
    if (!p || !lv) return { ok: false, reason: 'Invalid' };
    if (p.fixture !== f.type) return { ok: false, reason: `${p.name} needs a ${FIXTURES[p.fixture].name}` };
    if (lv.pid && lv.pid !== pid && lv.qty > 0) return { ok: false, reason: `Shelf holds ${PRODUCT_MAP[lv.pid].name}` };
    if (lv.pid === pid && lv.qty >= this.capacity(f)) return { ok: false, reason: 'Shelf is full' };
    return { ok: true };
  }

  stockOne(f, li, pid) {
    const lv = f.levels[li];
    if (!this.canStock(f, li, pid).ok) return false;
    if (lv.pid !== pid) {
      lv.pid = pid;
      lv.qty = 0;
    }
    lv.qty++;
    this.game.storeRenderer.markProducts();
    return true;
  }

  take(f, li, n) {
    const lv = f.levels[li];
    if (!lv || !lv.pid || lv.qty <= 0) return 0;
    const t = Math.min(n, lv.qty);
    lv.qty -= t;
    this.game.storeRenderer.markProducts();
    return t;
  }

  // Put items back (e.g. angry customer abandons basket).
  restock(pid, n) {
    for (const f of this.s.fixtures) {
      f.levels.forEach((lv) => {
        if (n <= 0 || lv.pid !== pid) return;
        const room = this.capacity(f) - lv.qty;
        const k = Math.min(room, n);
        lv.qty += k;
        n -= k;
      });
      if (n <= 0) break;
    }
    this.game.storeRenderer.markProducts();
    return n;
  }

  // Map pid -> { qty, sections } for products currently assigned to shelves.
  displayed(maxFloor = 1) {
    const map = new Map();
    for (const f of this.s.fixtures) {
      if (f.floor > maxFloor) continue;
      f.levels.forEach((lv, li) => {
        if (!lv.pid) return;
        let e = map.get(lv.pid);
        if (!e) map.set(lv.pid, (e = { qty: 0, sections: [] }));
        e.qty += lv.qty;
        e.sections.push({ f, li });
      });
    }
    return map;
  }

  shelfStock(pid) {
    let n = 0;
    for (const f of this.s.fixtures) for (const lv of f.levels) if (lv.pid === pid) n += lv.qty;
    return n;
  }

  shelfCapacityFor(pid) {
    let n = 0;
    for (const f of this.s.fixtures) for (const lv of f.levels) if (lv.pid === pid) n += this.capacity(f);
    return n;
  }

  nearestSectionWith(pid, floor, x, z) {
    let best = null;
    let bd = Infinity;
    for (const f of this.s.fixtures) {
      if (f.floor !== floor) continue;
      f.levels.forEach((lv, li) => {
        if (lv.pid !== pid || lv.qty <= 0) return;
        const d = Math.hypot(f.x - x, f.z - z);
        if (d < bd) {
          bd = d;
          best = { f, li };
        }
      });
    }
    return best;
  }

  access(f) {
    return slotAccess(f);
  }

  // Section a stocker should fill with product pid (assigned first, then empty compatible).
  findRestockTarget(pid, reserved) {
    const p = PRODUCT_MAP[pid];
    let best = null;
    let bestFill = Infinity;
    for (const f of this.s.fixtures) {
      if (f.type !== p.fixture) continue;
      f.levels.forEach((lv, li) => {
        if (lv.pid !== pid) return;
        if (reserved.has(`${f.id}:${li}`)) return;
        const fill = lv.qty / this.capacity(f);
        if (fill < 1 && fill < bestFill) {
          bestFill = fill;
          best = { f, li };
        }
      });
    }
    if (best) return best;
    for (const f of this.s.fixtures) {
      if (f.type !== p.fixture) continue;
      for (let li = 0; li < f.levels.length; li++) {
        const lv = f.levels[li];
        if (lv.qty === 0 && !lv.pid && !reserved.has(`${f.id}:${li}`)) return { f, li };
      }
    }
    return null;
  }
}

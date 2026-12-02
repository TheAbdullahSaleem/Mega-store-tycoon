// Customer AI: shopping lists, preferences, price sensitivity, patience, satisfaction & reputation.
import { PRODUCT_MAP, CATEGORY_MAP } from '../data/products.js';
import { CUSTOMER_TYPES, STAGES } from '../data/gameData.js';
import { Agent } from './Agent.js';
import { createHumanoid, createBasket, SKIN_TONES, HAIR_COLORS, SHIRT_COLORS, PANTS_COLORS } from '../world/Meshes.js';
import { pick, rand, randInt, clamp, weightedPick } from '../core/util.js';
import { OUTSIDE_SPAWN_Z, stageInfo } from '../world/layout.js';

class Customer extends Agent {
  constructor(game, type, vip) {
    const model = createHumanoid({
      shirt: vip ? 0xd4af37 : pick(SHIRT_COLORS),
      pants: vip ? 0x111111 : pick(PANTS_COLORS),
      skin: pick(SKIN_TONES),
      hair: pick(HAIR_COLORS),
      cap: vip ? 0x111111 : Math.random() < 0.2 ? pick(SHIRT_COLORS) : null,
      scale: rand(0.9, 1.08),
    });
    super(game, model);
    this.type = type;
    this.vip = vip;
    const T = CUSTOMER_TYPES[type];
    this.T = T;
    this.speed = rand(1.2, 1.6) * (type === 'quick' ? 1.25 : 1);
    this.priceTol = vip ? 1.4 : T.priceTol;
    this.maxPatience = (vip ? 1.5 : T.patience) * rand(45, 72) * game.economy.patienceMult();
    this.patience = this.maxPatience;
    this.sat = game.economy.baseSatisfaction();
    this.list = [];
    this.basket = [];
    this.state = 'enter';
    this.timer = 0;
    this.checkout = null;
    this.queueIdx = -1;
    this.seenLitter = new Set();
    this.litterCheck = rand(0, 1);
    this.angry = false;
    this.beingServed = false;
    this.basketMesh = null;
    this.wanted = 0;
  }

  buildList() {
    const g = this.game;
    const eco = g.economy;
    const maxFloor = STAGES[g.state.stage].floors >= 2 ? 1 : 0;
    const displayed = g.store.displayed(maxFloor);
    const unlocked = eco.unlockedProducts().filter((p) => p.floor <= maxFloor);
    const [lo, hi] = this.vip ? [5, 8] : this.T.lines;
    const extra = Math.floor(eco.up('carts'));
    let n = randInt(lo, hi + extra);
    n = Math.max(1, Math.round(n * eco.itemsMult()));
    const pool = [...displayed.keys()].map((pid) => PRODUCT_MAP[pid]).filter(Boolean);
    const chosen = new Set();
    for (let i = 0; i < n; i++) {
      let p = null;
      if (pool.length && Math.random() > 0.08) {
        p = weightedPick(pool, (q) => {
          if (chosen.has(q.id)) return 0;
          let w = eco.catDemand(q.cat);
          if (this.type === 'gourmet') w *= 1 + CATEGORY_MAP[q.cat].index * 0.08;
          if (this.type === 'budget') w *= q.market < 6 ? 1.5 : 0.6;
          return w;
        });
      } else if (unlocked.length) {
        p = pick(unlocked);
      }
      if (!p || chosen.has(p.id)) continue;
      chosen.add(p.id);
      const [qa, qb] = this.vip ? [2, 3] : this.T.qty;
      this.list.push({ pid: p.id, qty: randInt(qa, qb), floor: p.floor });
    }
    this.wanted = this.list.length;
    // visit ground floor items first, then upstairs
    this.list.sort((a, b) => a.floor - b.floor);
  }

  start() {
    this.buildList();
    if (this.vip) this.showBubble('👑', 3);
    this.nextItem();
  }

  hurry() {
    if (this.state === 'browse' || this.state === 'pick' || this.state === 'enter') {
      this.list = [];
      if (this.state !== 'pick') this.nextItem();
    }
  }

  nextItem() {
    const g = this.game;
    if (g.day.isClosingTime()) this.list = [];
    while (this.list.length) {
      const item = this.list[0];
      const sec = g.store.nearestSectionWith(item.pid, item.floor, this.floor === item.floor ? this.pos.x : 0, this.floor === item.floor ? this.pos.z : -10);
      if (!sec) {
        this.list.shift();
        const assigned = g.store.shelfCapacityFor(item.pid) > 0;
        this.sat -= assigned ? 8 : 4;
        this.showBubble(assigned ? '📦' : '❓', 1.8);
        g.stats_missing = (g.stats_missing || 0) + 1;
        if (assigned) g.customers.noteOutOfStock(item.pid);
        continue;
      }
      this.state = 'browse';
      this.target = { sec, item };
      const acc = g.store.access(sec.f);
      const jitter = (Math.random() - 0.5) * 1.2;
      const ax = acc.x + Math.cos(sec.f.rot) * jitter;
      this.goTo(sec.f.floor, ax, acc.z, () => {
        this.state = 'pick';
        this.timer = rand(0.7, 1.3);
        this.faceTo(sec.f.x + Math.cos(sec.f.rot) * jitter, sec.f.z);
        this.model.armR.rotation.x = -1.1;
      });
      return;
    }
    this.goCheckout();
  }

  doPick() {
    const g = this.game;
    const { sec, item } = this.target;
    this.model.armR.rotation.x = 0;
    const lv = sec.f.levels[sec.li];
    const stillThere = g.state.fixtures.includes(sec.f) && lv && lv.pid === item.pid && lv.qty > 0;
    if (!stillThere) {
      const alt = g.store.nearestSectionWith(item.pid, item.floor, this.pos.x, this.pos.z);
      if (alt) return this.nextItem();
      this.list.shift();
      this.sat -= 8;
      this.showBubble('📦', 1.8);
      g.customers.noteOutOfStock(item.pid);
      return this.nextItem();
    }
    this.list.shift();
    const eco = g.economy;
    const price = eco.price(item.pid);
    const ref = eco.market(item.pid) * this.priceTol * eco.priceTolMult();
    const r = price / ref;
    const accept = r <= 1 ? 1 : clamp(1 - (r - 1) * 2.4, 0, 1);
    if (Math.random() > accept) {
      this.sat -= 7;
      this.showBubble('💸', 1.8);
      g.customers.noteTooExpensive(item.pid);
      return this.nextItem();
    }
    if (r < 0.92) this.sat += 2;
    const took = g.store.take(sec.f, sec.li, item.qty);
    if (took < item.qty) this.sat -= 2;
    else this.sat += 2;
    if (took > 0) {
      const ex = this.basket.find((b) => b.pid === item.pid);
      if (ex) ex.qty += took;
      else this.basket.push({ pid: item.pid, qty: took, price });
      if (!this.basketMesh) {
        this.basketMesh = createBasket(this.vip ? 0x111111 : 0xd62828);
        this.model.group.add(this.basketMesh);
      }
    }
    this.nextItem();
  }

  goCheckout() {
    const g = this.game;
    if (!this.basket.length) {
      this.sat -= this.wanted > 0 ? 12 : 0;
      this.showBubble(this.wanted > 0 ? '😞' : '🙂', 2);
      return this.leave();
    }
    const co = g.checkout.join(this);
    if (!co) {
      this.state = 'waitLine';
      this.timer = 2;
      const x = -4 - Math.random() * 6;
      this.goTo(0, x, -6.6 + Math.random() * 0.4, () => {});
      return;
    }
    this.checkout = co;
    this.setQueueSpot(co, co.queue.indexOf(this));
  }

  setQueueSpot(co, idx) {
    this.checkout = co;
    this.queueIdx = idx;
    this.state = 'queue';
    const spot = this.game.checkout.queuePos(co, idx);
    this.goTo(0, spot.x, spot.z, () => {
      if (this.checkout !== co || this.queueIdx !== idx) return;
      this.faceTo(co.x, spot.z);
      if (idx === 0) this.state = 'atCounter';
    });
  }

  onPaid(byPlayer, waited) {
    if (waited < 12) this.sat += 6;
    else if (waited > 35) this.sat -= 6;
    if (this.vip) this.sat += 5;
    this.checkout = null;
    this.paid = true;
    this.showBubble(this.sat >= 80 ? '😍' : this.sat >= 55 ? '🙂' : '😐', 2);
    if (this.sat >= 80) this.game.audio.play('happy');
    this.leave();
  }

  abandon() {
    const g = this.game;
    g.checkout.leave(this);
    this.checkout = null;
    for (const b of this.basket) g.store.restock(b.pid, b.qty);
    this.basket = [];
    this.angry = true;
    this.sat = Math.min(this.sat, 12);
    this.showBubble('😡', 2.5);
    g.audio.play('angry');
    g.state.today.angry++;
    g.stat('angryCustomers', 1);
    g.ui.toast('A customer left angry — long wait at checkout!', 'warn');
    this.leave();
  }

  leave() {
    this.state = 'leaving';
    if (this.basketMesh && !this.basket.length) {
      this.basketMesh.removeFromParent();
      this.basketMesh = null;
    }
    const x = rand(-10, 16);
    this.goTo(0, x, OUTSIDE_SPAWN_Z + 0.5, () => {
      this.state = 'gone';
    });
    this.rate();
  }

  rate() {
    if (this.rated) return;
    this.rated = true;
    const g = this.game;
    const s = g.state;
    this.sat = clamp(this.sat, 0, 100);
    const stars = clamp(1 + this.sat / 25, 1, 5);
    const e = g.economy.event();
    const rate = 0.035 * (e && e.repRate ? e.repRate : 1);
    s.rep = clamp(s.rep + (stars - s.rep) * rate, 1, 5);
    s.today.satSum += this.sat;
    s.today.satCount++;
    if (this.sat >= 80) {
      g.stat('happyCustomers', 1);
      g.progress.event('happy', 1);
    }
  }

  update(dt) {
    const g = this.game;
    this.updateMovement(dt);
    if (this.state === 'pick') {
      this.timer -= dt;
      if (this.timer <= 0) this.doPick();
    } else if (this.state === 'waitLine') {
      this.timer -= dt;
      this.patience -= dt * 0.8;
      if (this.timer <= 0) {
        this.timer = 2;
        const co = g.checkout.join(this);
        if (co) this.setQueueSpot(co, co.queue.indexOf(this));
      }
    } else if (this.state === 'queue' || this.state === 'atCounter') {
      const served = this.state === 'atCounter' && this.beingServed;
      this.patience -= dt * (served ? 0.3 : 1);
    }
    if ((this.state === 'queue' || this.state === 'atCounter' || this.state === 'waitLine') && !this.angry) {
      if (this.patience < this.maxPatience * 0.3 && !this.warned) {
        this.warned = true;
        this.showBubble('😤', 2.5);
      }
      if (this.patience <= 0) this.abandon();
    }
    // litter: notice & create
    this.litterCheck -= dt;
    if (this.litterCheck <= 0 && this.state !== 'gone' && this.pos.z < -0.5) {
      this.litterCheck = 1;
      const near = g.litter.nearby(this.floor, this.pos.x, this.pos.z, 2.5);
      for (const l of near) {
        if (this.seenLitter.has(l.id)) continue;
        this.seenLitter.add(l.id);
        this.sat -= 4;
        if (Math.random() < 0.5) this.showBubble('🤢', 1.5);
      }
      const chance = 0.016 * (1 - 0.15 * g.economy.up('bins'));
      if (this.moving && Math.random() < chance) g.litter.spawn(this.floor, this.pos.x, this.pos.z);
    }
  }
}

export class CustomerSystem {
  constructor(game) {
    this.game = game;
    this.list = [];
    this.spawnT = 3;
    this.oos = new Map();
    this.expensive = new Map();
    this.lastOosWarn = 0;
  }

  get count() {
    return this.list.length;
  }

  maxCustomers() {
    return stageInfo(this.game.state.stage).maxCustomers + 2 * this.game.economy.up('parking');
  }

  spawnInterval() {
    return stageInfo(this.game.state.stage).spawn / this.game.economy.flowMult();
  }

  noteOutOfStock(pid) {
    this.oos.set(pid, (this.oos.get(pid) || 0) + 1);
    const now = performance.now();
    if (now - this.lastOosWarn > 20000 && this.oos.get(pid) >= 2) {
      this.lastOosWarn = now;
      const p = PRODUCT_MAP[pid];
      this.game.ui.toast(`📦 Customers can't find ${p.name} — restock it!`, 'warn');
    }
  }

  noteTooExpensive(pid) {
    this.expensive.set(pid, (this.expensive.get(pid) || 0) + 1);
  }

  spawn() {
    const g = this.game;
    const types = Object.keys(CUSTOMER_TYPES);
    const type = weightedPick(types, (t) => CUSTOMER_TYPES[t].weight);
    const vip = g.state.level >= 5 && Math.random() < 0.03;
    const c = new Customer(g, type, vip);
    c.place(0, rand(-6, 14), OUTSIDE_SPAWN_Z);
    this.list.push(c);
    c.start();
    return c;
  }

  update(dt) {
    const g = this.game;
    if (g.state.open && g.day.canSpawn() && this.list.length < this.maxCustomers()) {
      this.spawnT -= dt;
      if (this.spawnT <= 0) {
        this.spawnT = this.spawnInterval() * rand(0.6, 1.4);
        this.spawn();
      }
    }
    for (let i = this.list.length - 1; i >= 0; i--) {
      const c = this.list[i];
      try {
        c.update(dt);
      } catch (err) {
        console.error('customer update failed', err);
        c.state = 'gone';
      }
      if (c.state === 'gone') {
        g.checkout.leave(c);
        c.dispose();
        this.list.splice(i, 1);
      }
    }
  }

  hurryAll() {
    for (const c of this.list) c.hurry();
  }

  clear() {
    for (const c of this.list) c.dispose();
    this.list = [];
  }

  replanAll() {
    for (const c of this.list) c.replan();
  }

  syncVisibility() {
    for (const c of this.list) c.syncModel();
  }

  inside() {
    return this.list.filter((c) => c.pos.z < 0 || c.floor > 0).length;
  }
}

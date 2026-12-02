// Money, XP/levels, prices, licenses, upgrades, expansions and every gameplay multiplier.
import { CATEGORIES, CATEGORY_MAP, PRODUCTS, PRODUCT_MAP } from '../data/products.js';
import { FIXTURES, STAGES, UPGRADE_MAP, STAFF_ROLES, CHECKOUT_COST, MALL_TENANT_MAP } from '../data/gameData.js';
import { EVENT_MAP } from '../data/progression.js';
import { fmtMoney, round2 } from '../core/util.js';
import { maxCheckouts } from '../world/layout.js';

export function nicePrice(v) {
  if (v < 10) return Math.max(0.49, Math.round(v * 10) / 10 - 0.01);
  if (v < 100) return Math.max(9.99, Math.round(v) - 0.01);
  return Math.round(v / 5) * 5 - 0.01;
}
export function priceStep(v) {
  return v < 10 ? 0.1 : v < 100 ? 1 : 5;
}

export class Economy {
  constructor(game) {
    this.game = game;
    this.boostUntil = 0;
  }
  get s() {
    return this.game.state;
  }

  up(id) {
    return this.s.upgrades[id] || 0;
  }
  perk(id) {
    return this.s.meta.prestige.perks[id] || 0;
  }
  event() {
    return this.s.event ? EVENT_MAP[this.s.event.id] || null : null;
  }

  // ---------- money ----------
  canAfford(n) {
    return this.s.money >= n - 1e-6;
  }
  spend(n, what = '') {
    if (!Number.isFinite(n) || n < 0) return false;
    if (!this.canAfford(n)) {
      this.game.ui.toast(`Not enough money${what ? ' for ' + what : ''} (${fmtMoney(n)})`, 'error');
      this.game.audio.play('error');
      return false;
    }
    this.s.money -= n;
    this.game.bus.emit('money');
    return true;
  }
  earn(n) {
    if (!Number.isFinite(n)) return;
    this.s.money += n;
    this.game.bus.emit('money');
  }

  // ---------- XP ----------
  xpNeeded(level) {
    return Math.floor(60 * Math.pow(level, 1.9));
  }
  addXP(n) {
    if (!(n > 0)) return;
    const s = this.s;
    s.xp += n * this.xpMult();
    let guard = 0;
    while (s.xp >= this.xpNeeded(s.level) && guard++ < 50) {
      s.xp -= this.xpNeeded(s.level);
      s.level++;
      s.meta.best.level = Math.max(s.meta.best.level, s.level);
      this.game.bus.emit('levelup', s.level);
    }
  }
  unlocksAtLevel(level) {
    const out = [];
    for (const p of PRODUCTS) if (p.level === level && this.s.licenses[p.cat]) out.push(`${p.icon} ${p.name}`);
    for (const c of CATEGORIES) if (c.level === level && !this.s.licenses[c.id]) out.push(`${c.icon} ${c.name} department available`);
    for (const f of Object.values(FIXTURES)) if (f.level === level) out.push(`${f.icon} ${f.name}`);
    for (const r of Object.values(STAFF_ROLES)) if (r.level === level) out.push(`${r.icon} Hire ${r.name}s`);
    for (const u of Object.values(UPGRADE_MAP)) if (u.level === level) out.push(`${u.icon} ${u.name} upgrade`);
    STAGES.forEach((st, i) => {
      if (i > 0 && st.level === level) out.push(`🏗️ ${st.name} expansion`);
    });
    return out;
  }

  // ---------- multipliers ----------
  boostActive() {
    return performance.now() < this.boostUntil;
  }
  revenueMult() {
    return (1 + 0.05 * this.perk('profit')) * (this.boostActive() ? 2 : 1);
  }
  xpMult() {
    const e = this.event();
    return (1 + 0.1 * this.perk('xp')) * (1 + 0.05 * this.up('signage')) * (e && e.xp ? e.xp : 1);
  }
  mallTraffic() {
    return 1 + 0.04 * Object.keys(this.s.mall).length;
  }
  flowMult() {
    const e = this.event();
    const repF = 0.4 + this.s.rep * 0.2;
    return repF * (1 + 0.08 * this.up('marketing')) * (1 + 0.05 * this.perk('flow')) * (e && e.flow ? e.flow : 1) * this.mallTraffic();
  }
  orderMult() {
    const e = this.event();
    return (1 - 0.03 * this.up('bulk')) * (1 - 0.03 * this.perk('discount')) * (e && e.orderCost ? e.orderCost : 1);
  }
  deliveryTime() {
    return Math.max(1.5, 8 * Math.pow(0.85, this.up('delivery')) * (1 - 0.08 * this.perk('delivery')));
  }
  patienceMult() {
    return (1 + 0.1 * this.up('music')) * (1 + 0.05 * this.up('ac'));
  }
  priceTolMult() {
    const e = this.event();
    return (1 + 0.05 * this.up('branding')) * (e && e.priceTol ? e.priceTol : 1);
  }
  staffSpeedMult() {
    const mgr = this.s.staff.filter((x) => x.role === 'manager').reduce((a, x) => a + x.level, 0);
    return (1 + 0.06 * this.up('training')) * (1 + 0.05 * this.perk('staff')) * (1 + 0.02 * Math.min(20, mgr));
  }
  baseSatisfaction() {
    return 62 + 3 * this.up('decor') + 2 * this.up('ac');
  }
  itemsMult() {
    const e = this.event();
    return (1 + 0.06 * this.up('loyalty')) * (e && e.items ? e.items : 1);
  }
  scanInterval() {
    return 0.16 / (1 + 0.12 * this.up('scanner'));
  }
  stockInterval() {
    return 0.17 / (1 + 0.2 * this.up('quickHands'));
  }
  walkSpeed() {
    return 4.2 * (1 + 0.08 * this.up('shoes'));
  }

  // ---------- products & prices ----------
  boxQty(p) {
    return Math.round(p.qty * (1 + 0.25 * this.up('wholesale')));
  }
  boxCost(pid) {
    const p = PRODUCT_MAP[pid];
    return round2(p.cost * this.boxQty(p) * this.orderMult());
  }
  market(pid) {
    const p = PRODUCT_MAP[pid];
    return round2(p.market * (this.s.market[pid] || 1));
  }
  suggested(pid) {
    return nicePrice(this.market(pid) * this.s.markup);
  }
  price(pid) {
    const v = this.s.prices[pid];
    return v > 0 ? v : this.suggested(pid);
  }
  setPrice(pid, v, silent = false) {
    v = Math.max(0.1, Math.min(round2(v), this.market(pid) * 5));
    this.s.prices[pid] = v;
    this.game.storeRenderer.markProducts();
    if (!silent) this.game.stat('priceChanges', 1);
  }
  autoPriceAll() {
    for (const p of PRODUCTS) if (this.s.licenses[p.cat]) this.s.prices[p.id] = this.suggested(p.id);
    this.game.storeRenderer.markProducts();
  }
  catDemand(cat) {
    const e = this.event();
    const ev = e && e.demand && e.demand[cat] ? e.demand[cat] : 1;
    return (this.s.demand[cat] || 1) * ev;
  }
  productUnlocked(p) {
    return !!this.s.licenses[p.cat] && this.s.level >= p.level && (p.floor === 0 || STAGES[this.s.stage].floors >= 2);
  }
  unlockedProducts() {
    return PRODUCTS.filter((p) => this.productUnlocked(p));
  }

  // ---------- departments ----------
  canLicense(cat) {
    return this.s.level >= cat.level && (cat.floor === 0 || STAGES[this.s.stage].floors >= 2);
  }
  buyLicense(catId) {
    const cat = CATEGORY_MAP[catId];
    if (!cat || this.s.licenses[catId]) return false;
    if (!this.canLicense(cat)) {
      this.game.ui.toast(cat.floor > 0 && STAGES[this.s.stage].floors < 2 ? 'Requires the Department Store expansion (2nd floor)' : `Requires level ${cat.level}`, 'error');
      return false;
    }
    if (!this.spend(cat.license, cat.name)) return false;
    this.s.licenses[catId] = true;
    for (const p of cat.products) if (!(this.s.prices[p.id] > 0)) this.s.prices[p.id] = this.suggested(p.id);
    this.game.stat('licensesBought', 1);
    this.game.audio.play('unlock');
    this.game.ui.toast(`${cat.icon} ${cat.name} department unlocked! Needs: ${FIXTURES[cat.fixture].name}`, 'success');
    this.game.bus.emit('changed');
    return true;
  }

  // ---------- upgrades ----------
  upgradeCost(id) {
    const u = UPGRADE_MAP[id];
    return Math.round(u.cost * 1.3 * Math.pow(u.growth, this.up(id)));
  }
  buyUpgrade(id) {
    const u = UPGRADE_MAP[id];
    if (!u) return false;
    const lvl = this.up(id);
    if (lvl >= u.max) return false;
    if (this.s.level < u.level) {
      this.game.ui.toast(`Requires level ${u.level}`, 'error');
      return false;
    }
    if (!this.spend(this.upgradeCost(id), u.name)) return false;
    this.s.upgrades[id] = lvl + 1;
    this.game.stat('upgradesBought', 1);
    this.game.audio.play('buy');
    this.game.ui.toast(`${u.icon} ${u.name} upgraded to Lv ${lvl + 1}`, 'success');
    if (id === 'shelfDepth') this.game.storeRenderer.markProducts();
    if (id === 'wholesale' || id === 'bulk') this.game.bus.emit('changed');
    this.game.bus.emit('changed');
    return true;
  }
  totalUpgrades() {
    return Object.values(this.s.upgrades).reduce((a, b) => a + b, 0);
  }

  // ---------- fixtures ----------
  fixtureCost(type) {
    const n = this.s.fixtures.filter((f) => f.type === type).length;
    return Math.round(FIXTURES[type].cost * (1 + 0.07 * n));
  }

  // ---------- checkouts ----------
  checkoutCost() {
    return CHECKOUT_COST[this.s.checkouts] ?? Infinity;
  }
  canBuyCheckout() {
    return this.s.checkouts < Math.min(maxCheckouts(this.s.stage), CHECKOUT_COST.length);
  }
  buyCheckout() {
    if (!this.canBuyCheckout()) {
      this.game.ui.toast('Expand the store to fit more checkouts', 'error');
      return false;
    }
    if (!this.spend(this.checkoutCost(), 'a checkout')) return false;
    this.s.checkouts++;
    this.game.audio.play('build');
    this.game.checkout.rebuild();
    this.game.rebuildNav();
    this.game.ui.toast(`🛒 Checkout #${this.s.checkouts} built!`, 'success');
    this.game.bus.emit('changed');
    return true;
  }

  // ---------- expansion ----------
  nextStage() {
    return STAGES[this.s.stage + 1] || null;
  }
  buyExpansion() {
    const st = this.nextStage();
    if (!st) return false;
    if (this.s.level < st.level) {
      this.game.ui.toast(`Requires level ${st.level}`, 'error');
      return false;
    }
    if (!this.spend(st.cost, st.name)) return false;
    this.game.expandTo(this.s.stage + 1);
    return true;
  }

  // ---------- staff ----------
  hireCost(role) {
    const n = this.s.staff.filter((x) => x.role === role).length;
    return Math.round(STAFF_ROLES[role].hire * (1 + 0.2 * n));
  }
  staffUpgradeCost(st) {
    return Math.round(STAFF_ROLES[st.role].hire * 0.6 * Math.pow(1.6, st.level - 1));
  }
  wage(st) {
    return Math.round(STAFF_ROLES[st.role].wage * (1 + 0.12 * (st.level - 1)));
  }
  totalWages() {
    return this.s.staff.reduce((a, st) => a + this.wage(st), 0);
  }
  dailyBills() {
    return Math.round(STAGES[this.s.stage].bills + this.s.fixtures.length * 7 + this.s.checkouts * 25);
  }

  // ---------- mall ----------
  mallRentPerMin(unit) {
    const t = MALL_TENANT_MAP[unit.tenant];
    return t.rent * 4 * Math.pow(1.45, unit.level - 1);
  }
  totalMallRentPerMin() {
    return Object.values(this.s.mall).reduce((a, u) => a + this.mallRentPerMin(u), 0);
  }
}

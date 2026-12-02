// Day/night cycle, opening hours, daily bills, market & demand shifts, special events.
import { PRODUCTS, CATEGORIES, CATEGORY_MAP, PRODUCT_MAP } from '../data/products.js';
import { EVENTS, EVENT_MAP } from '../data/progression.js';
import { blankToday } from './State.js';
import { clamp, pick, rand, fmtMoney } from '../core/util.js';

export const DAY_START = 480; // 08:00
export const LAST_ENTRY = 1260; // 21:00
export const DAY_END = 1320; // 22:00
const GAME_MIN_PER_SEC = (DAY_END - DAY_START) / 360; // 6 real minutes per day

export class DayCycle {
  constructor(game) {
    this.game = game;
    this.closingWarned = false;
    this.hurried = false;
    this.ending = false;
  }
  get s() {
    return this.game.state;
  }

  progress() {
    return clamp((this.s.time - DAY_START) / (DAY_END - DAY_START), 0, 1);
  }
  canSpawn() {
    return this.s.time < LAST_ENTRY;
  }
  isClosingTime() {
    return this.s.time >= DAY_END;
  }

  setOpen(open) {
    const s = this.s;
    if (s.open === open) return;
    s.open = open;
    if (open) {
      this.game.stat('timesOpened', 1);
      this.game.audio.play('door');
      this.game.ui.toast('🏪 Store is OPEN — customers are coming!', 'success');
    } else {
      this.game.ui.toast('Store closed. Time is paused until you reopen.');
    }
    this.game.builder.setOpenSign(open);
    this.game.bus.emit('changed');
  }

  update(dt) {
    const s = this.s;
    const g = this.game;
    if (!s.open) {
      if (g.economy.up('autoOpen') > 0 && s.time <= DAY_START + 1 && !this.ending) this.setOpen(true);
      return;
    }
    const before = s.time;
    s.time = Math.min(DAY_END, s.time + dt * GAME_MIN_PER_SEC);
    // inspection event at 15:00
    const ev = g.economy.event();
    if (ev && ev.inspection && !s.event.done && before < 900 && s.time >= 900) {
      s.event.done = true;
      const n = s.litter.length;
      if (n <= 2) {
        const bonus = Math.max(200, Math.round(g.state.meta.refRevenue * 0.3));
        g.economy.earn(bonus);
        s.rep = clamp(s.rep + 0.25, 1, 5);
        g.ui.toast(`📋 Inspection passed! +${fmtMoney(bonus)} and reputation boost`, 'success');
        g.audio.play('achievement');
      } else {
        s.rep = clamp(s.rep - 0.3, 1, 5);
        g.ui.toast(`📋 Inspection failed: ${n} pieces of litter. Reputation dropped.`, 'error');
        g.audio.play('error');
      }
    }
    if (s.time >= LAST_ENTRY && !this.closingWarned) {
      this.closingWarned = true;
      g.ui.toast('🌙 21:00 — doors closed to new customers. Finish serving!', 'warn');
    }
    if (s.time >= DAY_END && !this.hurried) {
      this.hurried = true;
      g.customers.hurryAll();
    }
    if (s.time >= LAST_ENTRY && g.customers.count === 0 && !this.ending) this.endDay();
  }

  endDay() {
    const g = this.game;
    const s = this.s;
    this.ending = true;
    const eco = g.economy;
    const wages = eco.totalWages();
    const bills = eco.dailyBills();
    const t = s.today;
    const report = {
      day: s.day,
      revenue: t.revenue,
      orderCosts: t.orderCosts,
      wages,
      bills,
      customers: t.customers,
      angry: t.angry,
      items: t.items,
      sat: t.satCount ? t.satSum / t.satCount : 0,
      rep: s.rep,
      repDelta: s.rep - t.startRep,
      unpaid: 0,
    };
    // fresh food spoils overnight
    const rate = Math.max(0.05, 0.2 - 0.03 * eco.up('coldChain'));
    let spoiled = 0;
    let spoiledValue = 0;
    for (const f of s.fixtures) {
      for (const lv of f.levels) {
        if (!lv.pid || lv.qty <= 0) continue;
        const p = PRODUCT_MAP[lv.pid];
        if (!p || !CATEGORY_MAP[p.cat].fresh) continue;
        const n = Math.ceil(lv.qty * rate);
        lv.qty -= n;
        spoiled += n;
        spoiledValue += n * p.cost;
      }
    }
    report.spoiled = spoiled;
    report.spoiledValue = spoiledValue;
    if (spoiled) g.storeRenderer.markProducts();
    const due = wages + bills;
    if (s.money >= due) s.money -= due;
    else {
      report.unpaid = due - Math.max(0, s.money);
      s.money = Math.min(s.money, 0) < 0 ? s.money : 0;
      s.rep = clamp(s.rep - 0.1, 1, 5);
    }
    report.profit = t.revenue - t.orderCosts - wages - bills;
    s.meta.refRevenue = Math.max(150, s.meta.refRevenue * 0.5 + t.revenue * 0.5);
    g.stat('daysCompleted', 1);
    g.progress.event('days', 1);
    // next day
    s.day++;
    s.time = DAY_START;
    s.open = false;
    g.builder.setOpenSign(false);
    s.today = blankToday();
    s.today.startRep = s.rep;
    this.closingWarned = false;
    this.hurried = false;
    this.shiftMarket(report);
    if (s.autoPrice && s.staff.some((x) => x.role === 'manager')) {
      eco.autoPriceAll();
      report.autoPriced = true;
    }
    g.save();
    g.ui.showDayReport(report, () => {
      this.ending = false;
      if (eco.up('autoOpen') > 0) this.setOpen(true);
    });
  }

  shiftMarket(report) {
    const s = this.s;
    for (const p of PRODUCTS) {
      if (!s.licenses[p.cat]) continue;
      s.market[p.id] = clamp((s.market[p.id] || 1) * rand(0.95, 1.06), 0.85, 1.25);
    }
    for (const c of CATEGORIES) s.demand[c.id] = rand(0.8, 1.25);
    const licensed = CATEGORIES.filter((c) => s.licenses[c.id]);
    const trend = pick(licensed);
    if (trend) {
      s.demand[trend.id] = 1.7;
      report.trend = `${trend.icon} ${trend.name}`;
    }
    // special event
    s.event = null;
    if (s.day >= 3 && (s.day % 5 === 0 || Math.random() < 0.3)) {
      const e = pick(EVENTS.filter((x) => x.id !== 'heatwave' || licensed.some((c) => c.id === 'beverages')));
      s.event = { id: e.id, done: false };
      report.event = e;
    }
  }

  eventInfo() {
    return this.s.event ? EVENT_MAP[this.s.event.id] : null;
  }

  trendName() {
    let best = null;
    for (const k of Object.keys(this.s.demand)) if (this.s.demand[k] >= 1.6 && CATEGORY_MAP[k]) best = CATEGORY_MAP[k];
    return best;
  }
}

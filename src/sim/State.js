// Game state factory + validation/migration so a damaged or old save can never break progression.
import { FIXTURES, STAGES, UPGRADE_MAP, STAFF_ROLES, MALL_TENANT_MAP } from '../data/gameData.js';
import { PRODUCT_MAP, CATEGORY_MAP } from '../data/products.js';
import { PERK_MAP, MILESTONES } from '../data/progression.js';
import { isNum, clamp } from '../core/util.js';
import { slotsFor } from '../world/layout.js';

export const SAVE_VERSION = 1;

export const STAT_KEYS = ['customersServed', 'itemsSold', 'revenue', 'itemsStocked', 'itemsScanned', 'boxesOrdered', 'boxesPicked',
  'timesOpened', 'priceChanges', 'fixturesBought', 'staffHired', 'upgradesBought', 'litterCleaned', 'daysCompleted',
  'happyCustomers', 'angryCustomers', 'vipServed', 'prestiges', 'licensesBought', 'expansions', 'dailyCompleted', 'playSeconds'];

export function createMeta() {
  const stats = {};
  for (const k of STAT_KEYS) stats[k] = 0;
  return {
    stats,
    achievements: {},
    milestone: 0,
    prestige: { tokens: 0, total: 0, perks: {} },
    daily: { date: '', missions: [], streak: 0, lastLogin: '', loginClaimed: false },
    tutorialDone: false,
    best: { level: 1, stage: 0 },
    refRevenue: 300,
    lastSeen: Date.now(),
  };
}

export function blankToday() {
  return { revenue: 0, orderCosts: 0, customers: 0, angry: 0, satSum: 0, satCount: 0, items: 0, startRep: 3 };
}

function newFixture(id, slotId, type, stage) {
  const slot = slotsFor(stage).find((s) => s.id === slotId);
  const def = FIXTURES[type];
  return {
    id, slot: slot.id, floor: slot.floor, x: slot.x, z: slot.z, rot: slot.rot, type,
    levels: def.levels.map(() => ({ pid: null, qty: 0 })),
  };
}

export function createRunState(meta) {
  const perks = meta.prestige.perks || {};
  const head = perks.headstart || 0;
  const stage = head >= 1 ? 1 : 0;
  const s = {
    version: SAVE_VERSION,
    money: 650 + (perks.cash || 0) * 1500,
    xp: 0,
    level: 1,
    stage,
    day: 1,
    time: 480,
    open: false,
    rep: 3.0,
    licenses: { snacks: true, beverages: true },
    prices: {},
    market: {},
    demand: {},
    fixtures: [],
    checkouts: 1,
    boxes: [],
    orders: [],
    staff: [],
    upgrades: {},
    litter: [],
    mall: {},
    today: blankToday(),
    run: { revenue: 0, customers: 0 },
    event: null,
    autoPrice: true,
    markup: 1.1,
    nextId: 10,
    player: { x: 4, z: -2.5, yaw: 0, pitch: 0, floor: 0 },
    meta,
  };
  if (head >= 2) {
    s.licenses.canned = true;
    s.licenses.cereal = true;
    s.licenses.dairy = true;
  }
  s.fixtures.push(newFixture(1, '0:1:-8.5', 'shelf', stage));
  s.fixtures.push(newFixture(2, '0:3:-8.5', 'shelf', stage));
  s.fixtures.push(newFixture(3, '0:-3:-8.5', 'fridge', stage));
  return s;
}

export function createNewGame(oldMeta) {
  return createRunState(oldMeta || createMeta());
}

const num = (v, d, min = -Infinity, max = Infinity) => (isNum(v) ? clamp(v, min, max) : d);

// Repairs any save into a valid state. Never throws.
export function sanitizeState(raw) {
  if (!raw || typeof raw !== 'object') return createNewGame();
  const meta = sanitizeMeta(raw.meta);
  const base = createRunState(meta);
  const s = base;
  s.money = num(raw.money, base.money, -1e18, 1e18);
  s.xp = num(raw.xp, 0, 0);
  s.level = Math.floor(num(raw.level, 1, 1, 999));
  s.stage = Math.floor(num(raw.stage, base.stage, 0, STAGES.length - 1));
  s.day = Math.floor(num(raw.day, 1, 1));
  s.time = num(raw.time, 480, 480, 1320);
  s.open = !!raw.open;
  s.rep = num(raw.rep, 3, 1, 5);
  s.checkouts = Math.floor(num(raw.checkouts, 1, 1, 5));
  s.autoPrice = raw.autoPrice !== undefined ? !!raw.autoPrice : true;
  s.markup = num(raw.markup, 1.1, 0.8, 2);
  s.nextId = Math.floor(num(raw.nextId, 10, 1));

  if (raw.licenses && typeof raw.licenses === 'object') {
    s.licenses = {};
    for (const k of Object.keys(raw.licenses)) if (CATEGORY_MAP[k] && raw.licenses[k]) s.licenses[k] = true;
    s.licenses.snacks = true;
    s.licenses.beverages = true;
  }
  for (const key of ['prices', 'market', 'demand']) {
    s[key] = {};
    const src = raw[key];
    if (src && typeof src === 'object') {
      for (const k of Object.keys(src)) {
        if (isNum(src[k]) && src[k] > 0 && (PRODUCT_MAP[k] || CATEGORY_MAP[k])) s[key][k] = src[k];
      }
    }
  }

  // Fixtures: must reference a valid slot of the current stage, unique slots, valid types/products.
  const validSlots = new Map(slotsFor(s.stage).map((sl) => [sl.id, sl]));
  if (Array.isArray(raw.fixtures)) {
    s.fixtures = [];
    const used = new Set();
    for (const f of raw.fixtures) {
      if (!f || !FIXTURES[f.type] || !validSlots.has(f.slot) || used.has(f.slot)) continue;
      used.add(f.slot);
      const sl = validSlots.get(f.slot);
      const def = FIXTURES[f.type];
      const levels = def.levels.map((_, i) => {
        const lv = Array.isArray(f.levels) ? f.levels[i] : null;
        const pid = lv && PRODUCT_MAP[lv.pid] && PRODUCT_MAP[lv.pid].fixture === f.type ? lv.pid : null;
        return { pid, qty: pid ? Math.floor(num(lv.qty, 0, 0, 200)) : 0 };
      });
      s.fixtures.push({ id: Math.floor(num(f.id, s.nextId++, 1)), slot: sl.id, floor: sl.floor, x: sl.x, z: sl.z, rot: sl.rot, type: f.type, levels });
    }
    // guarantee unique ids
    const ids = new Set();
    for (const f of s.fixtures) {
      if (ids.has(f.id)) f.id = s.nextId++;
      ids.add(f.id);
      s.nextId = Math.max(s.nextId, f.id + 1);
    }
  }

  if (Array.isArray(raw.boxes)) {
    s.boxes = raw.boxes
      .filter((b) => b && PRODUCT_MAP[b.pid] && isNum(b.qty) && b.qty > 0)
      .slice(0, 120)
      .map((b) => ({
        id: Math.floor(num(b.id, 0)) || s.nextId++,
        pid: b.pid,
        qty: Math.floor(clamp(b.qty, 1, 999)),
        floor: Math.floor(num(b.floor, 0, 0, 2)),
        x: num(b.x, 4, -40, 40),
        y: num(b.y, 0, 0, 3),
        z: num(b.z, -5, -40, 30),
        rotY: num(b.rotY, 0),
        spot: isNum(b.spot) ? b.spot : null,
      }));
    for (const b of s.boxes) s.nextId = Math.max(s.nextId, b.id + 1);
  }
  if (Array.isArray(raw.orders)) {
    s.orders = raw.orders.filter((o) => o && PRODUCT_MAP[o.pid]).slice(0, 80)
      .map((o) => ({ pid: o.pid, qty: Math.floor(num(o.qty, PRODUCT_MAP[o.pid].qty, 1, 999)), eta: num(o.eta, 3, 0, 120) }));
  }
  if (Array.isArray(raw.staff)) {
    s.staff = raw.staff.filter((st) => st && STAFF_ROLES[st.role]).slice(0, 80).map((st) => ({
      id: Math.floor(num(st.id, 0)) || s.nextId++,
      role: st.role,
      name: typeof st.name === 'string' ? st.name.slice(0, 20) : 'Staff',
      level: Math.floor(num(st.level, 1, 1, 10)),
      assign: isNum(st.assign) ? st.assign : null,
    }));
    for (const st of s.staff) s.nextId = Math.max(s.nextId, st.id + 1);
  }
  if (raw.upgrades && typeof raw.upgrades === 'object') {
    for (const k of Object.keys(raw.upgrades)) {
      const u = UPGRADE_MAP[k];
      if (u) s.upgrades[k] = Math.floor(num(raw.upgrades[k], 0, 0, u.max));
    }
  }
  if (Array.isArray(raw.litter)) {
    s.litter = raw.litter.filter((l) => l && isNum(l.x) && isNum(l.z)).slice(0, 40)
      .map((l) => ({ id: Math.floor(num(l.id, 0)) || s.nextId++, x: l.x, z: l.z, floor: Math.floor(num(l.floor, 0, 0, 2)), kind: l.kind === 1 ? 1 : 0 }));
  }
  if (raw.mall && typeof raw.mall === 'object') {
    for (const k of Object.keys(raw.mall)) {
      const u = raw.mall[k];
      const idx = Number(k);
      if (u && MALL_TENANT_MAP[u.tenant] && idx >= 0 && idx < 12) s.mall[idx] = { tenant: u.tenant, level: Math.floor(num(u.level, 1, 1, 5)) };
    }
  }
  if (raw.today && typeof raw.today === 'object') {
    for (const k of Object.keys(s.today)) s.today[k] = num(raw.today[k], s.today[k]);
  }
  if (raw.run && typeof raw.run === 'object') {
    s.run.revenue = num(raw.run.revenue, 0, 0);
    s.run.customers = num(raw.run.customers, 0, 0);
  }
  if (raw.event && typeof raw.event === 'object' && typeof raw.event.id === 'string') s.event = { id: raw.event.id, done: !!raw.event.done };
  if (raw.player && typeof raw.player === 'object') {
    const p = raw.player;
    s.player = {
      x: num(p.x, 4, -40, 40), z: num(p.z, -2.5, -40, 30), yaw: num(p.yaw, 0), pitch: num(p.pitch, 0, -1.5, 1.5),
      floor: Math.floor(num(p.floor, 0, 0, STAGES[s.stage].floors - 1)),
    };
  }
  return s;
}

function sanitizeMeta(m) {
  const meta = createMeta();
  if (!m || typeof m !== 'object') return meta;
  if (m.stats && typeof m.stats === 'object') for (const k of Object.keys(meta.stats)) meta.stats[k] = num(m.stats[k], 0, 0);
  if (m.achievements && typeof m.achievements === 'object') for (const k of Object.keys(m.achievements)) meta.achievements[k] = true;
  meta.milestone = Math.floor(num(m.milestone, 0, 0, MILESTONES.length));
  if (m.prestige && typeof m.prestige === 'object') {
    meta.prestige.tokens = Math.floor(num(m.prestige.tokens, 0, 0));
    meta.prestige.total = Math.floor(num(m.prestige.total, 0, 0));
    if (m.prestige.perks) for (const k of Object.keys(m.prestige.perks)) {
      if (PERK_MAP[k]) meta.prestige.perks[k] = Math.floor(num(m.prestige.perks[k], 0, 0, PERK_MAP[k].max));
    }
  }
  if (m.daily && typeof m.daily === 'object') {
    const d = m.daily;
    meta.daily.date = typeof d.date === 'string' ? d.date : '';
    meta.daily.missions = Array.isArray(d.missions) ? d.missions.filter((x) => x && typeof x.type === 'string').slice(0, 5).map((x) => ({
      type: x.type, target: Math.max(1, num(x.target, 1)), progress: num(x.progress, 0, 0), reward: num(x.reward, 100, 0), xp: num(x.xp, 50, 0),
      claimed: !!x.claimed, text: typeof x.text === 'string' ? x.text : 'Mission',
    })) : [];
    meta.daily.streak = Math.floor(num(d.streak, 0, 0));
    meta.daily.lastLogin = typeof d.lastLogin === 'string' ? d.lastLogin : '';
    meta.daily.loginClaimed = !!d.loginClaimed;
  }
  meta.tutorialDone = !!m.tutorialDone;
  if (m.best) {
    meta.best.level = Math.floor(num(m.best.level, 1, 1));
    meta.best.stage = Math.floor(num(m.best.stage, 0, 0, STAGES.length - 1));
  }
  meta.refRevenue = num(m.refRevenue, 300, 100);
  meta.lastSeen = num(m.lastSeen, Date.now());
  return meta;
}

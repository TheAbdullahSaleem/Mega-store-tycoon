// The in-game store tablet: ordering, prices, departments, building, staff, upgrades, goals, franchise, stats.
import { CATEGORIES, PRODUCTS } from '../data/products.js';
import { FIXTURES, FIXTURE_ORDER, STAGES, UPGRADES, STAFF_ROLES, STAFF_ORDER, STAFF_MAX_LEVEL, MALL_TENANT_MAP } from '../data/gameData.js';
import { MILESTONES, ACHIEVEMENTS, PRESTIGE_MIN_STAGE } from '../data/progression.js';
import { fmtMoney, fmtNum, esc } from '../core/util.js';
import { slotsFor, maxCheckouts } from '../world/layout.js';
import { priceStep, nicePrice } from '../sim/Economy.js';
import { icon, UPGRADE_ICONS, PERK_ICONS, plain } from './icons.js';
import { priceMood } from './UI.js';

const TABS = [
  ['order', 'Order stock', 'truck'],
  ['prices', 'Prices', 'tag'],
  ['depts', 'Departments', 'store'],
  ['build', 'Build', 'hammer'],
  ['staff', 'Staff', 'people'],
  ['upgrades', 'Upgrades', 'gear'],
  ['goals', 'Goals', 'flag'],
  ['franchise', 'Franchise', 'globe'],
  ['stats', 'Books', 'chart'],
];

export class Tablet {
  constructor(game, ui) {
    this.game = game;
    this.ui = ui;
    this.open = false;
    this.tab = 'order';
    this.orderCat = 'all';
    this.priceFilter = 'shelf';
    this.refreshT = 0;
    this.el = null;
  }

  thumb(url, alt) {
    return this.ui.thumbImg(url, alt);
  }

  toggle() {
    if (this.open) this.close();
    else this.show();
  }

  show(tab) {
    const g = this.game;
    if (!g.started || this.ui.modals.length) return;
    if (tab) this.tab = tab;
    if (!this.el) {
      this.el = this.ui.el(`<div class="modal-wrap"><div class="tablet-device"><div class="tablet-screen">
        <nav class="t-nav"><div class="t-brand">Store tablet<small id="tb-store"></small></div><div id="tb-tabs"></div></nav>
        <div class="t-main">
          <div class="t-head"><div class="t-title" id="tb-title"></div><div class="t-cash" id="tb-money"></div><button class="t-close" data-act="tbClose" aria-label="Close">${icon('close')}</button></div>
          <div class="tab-body" id="tb-body"></div>
        </div></div></div></div>`);
      this.el.addEventListener('click', (e) => {
        if (e.target === this.el) this.close();
      });
      this.body = this.el.querySelector('#tb-body');
      this.tabsEl = this.el.querySelector('#tb-tabs');
      this.moneyEl = this.el.querySelector('#tb-money');
      this.titleEl = this.el.querySelector('#tb-title');
      this.storeEl = this.el.querySelector('#tb-store');
    }
    this.ui.root.appendChild(this.el);
    this.open = true;
    this.render(true);
    g.onUiChanged();
  }

  close() {
    if (!this.open) return;
    this.open = false;
    this.el.remove();
    this.game.onUiChanged(true);
  }

  tick() {
    this.moneyEl.textContent = fmtMoney(this.game.state.money);
    this.refreshT -= 0.12;
    if (this.refreshT <= 0 && !this.ui.pointerDown) {
      this.refreshT = 1;
      this.render(false);
    }
  }

  render(resetScroll) {
    const g = this.game;
    const claimable = g.state.meta.daily.missions.some((m) => !m.claimed && m.progress >= m.target) || !g.state.meta.daily.loginClaimed;
    this.tabsEl.innerHTML = TABS.map(([id, label, ic]) => `<button class="t-tab ${this.tab === id ? 'active' : ''}" data-act="tbTab" data-t="${id}" title="${label}">${icon(ic)}<span>${label}</span>${id === 'goals' && claimable ? '<i class="pip"></i>' : ''}</button>`).join('');
    this.titleEl.textContent = TABS.find((t) => t[0] === this.tab)[1];
    this.storeEl.textContent = `${g.stageName()} · day ${g.state.day}`;
    const scroll = this.body.scrollTop;
    let html = '';
    try {
      html = this[`tab_${this.tab}`]();
    } catch (err) {
      console.error(err);
      html = '<p class="info">This page failed to load. Try another tab.</p>';
    }
    this.body.innerHTML = html;
    this.body.scrollTop = resetScroll ? 0 : scroll;
    this.moneyEl.textContent = fmtMoney(g.state.money);
  }

  afterAction() {
    this.render(false);
  }

  handle(act, btn) {
    const g = this.game;
    const d = btn.dataset;
    switch (act) {
      case 'tbClose': this.close(); return true;
      case 'tbTab': this.tab = d.t; this.render(true); return true;
      case 'ordCat': this.orderCat = d.c; this.render(true); return true;
      case 'order': g.boxes.order(d.p, Number(d.n)); break;
      case 'pFilter': this.priceFilter = d.f; this.render(true); return true;
      case 'price': {
        const cur = g.economy.price(d.p);
        g.economy.setPrice(d.p, cur + priceStep(cur) * Number(d.d));
        break;
      }
      case 'priceMarket': g.economy.setPrice(d.p, nicePrice(g.economy.market(d.p))); break;
      case 'markup': g.state.markup = Math.max(0.8, Math.min(2, Math.round((g.state.markup + Number(d.d)) * 100) / 100)); break;
      case 'applyMarkup': g.economy.autoPriceAll(); g.stat('priceChanges', 1); g.ui.toast('Every price tag updated', 'success'); break;
      case 'autoPrice': g.state.autoPrice = !g.state.autoPrice; break;
      case 'license': g.economy.buyLicense(d.c); break;
      case 'expand': g.economy.buyExpansion(); break;
      case 'checkout': g.economy.buyCheckout(); break;
      case 'hire': g.staff.hire(d.r); break;
      case 'train': g.staff.upgrade(Number(d.id)); break;
      case 'fire': g.ui.confirm('They will leave right away. You keep what you paid to train them.', () => { g.staff.fire(Number(d.id)); this.afterAction(); }, { yes: 'Let go', danger: true, title: 'Let them go?' }); return true;
      case 'upgrade': g.economy.buyUpgrade(d.u); break;
      case 'claimDaily': g.progress.claimDaily(Number(d.i)); break;
      case 'claimLogin': g.progress.claimLogin(); break;
      case 'perk': g.progress.buyPerk(d.p); break;
      case 'prestige': {
        const t = g.progress.tokensForPrestige();
        g.ui.confirm(`You sell this store and start over as a corner shop with ${t} franchise token${t === 1 ? '' : 's'}. Perks, achievements and finished tasks carry over.`, () => {
          this.close();
          g.prestige();
        }, { yes: `Sell for ${t} tokens`, danger: true, title: 'Open a franchise?' });
        return true;
      }
      default: return false;
    }
    this.afterAction();
    return true;
  }

  // ---------------- tabs ----------------
  tab_order() {
    const g = this.game;
    const s = g.state;
    const eco = g.economy;
    const th = this.ui.thumbs;
    const licensed = CATEGORIES.filter((c) => s.licenses[c.id]);
    const chips = [`<button class="chip ${this.orderCat === 'all' ? 'active' : ''}" data-act="ordCat" data-c="all">All</button>`]
      .concat(licensed.map((c) => `<button class="chip ${this.orderCat === c.id ? 'active' : ''}" data-act="ordCat" data-c="${c.id}">${esc(c.name)}</button>`)).join('');
    const cats = this.orderCat === 'all' ? licensed : licensed.filter((c) => c.id === this.orderCat);
    const products = cats.flatMap((c) => c.products);
    const trend = g.day.trendName();
    const used = g.boxes.dockUsed();
    const cap = g.boxes.capacity();
    const cards = products.map((p) => {
      const unlocked = eco.productUnlocked(p);
      const shelf = g.store.shelfStock(p.id);
      const boxes = g.boxes.boxesOf(p.id);
      const cost = eco.boxCost(p.id);
      const qty = eco.boxQty(p);
      const hot = trend && trend.id === p.cat;
      const needFloor = p.floor > 0 && STAGES[s.stage].floors < 2;
      const hasFixture = s.fixtures.some((f) => f.type === p.fixture);
      return `<div class="card ${unlocked ? '' : 'locked'}">
        <div class="c-head"><div class="c-thumb">${this.thumb(unlocked ? th.product(p.id) : '', p.name)}</div>
          <div><div class="c-name">${esc(p.name)}</div>
          <div class="c-sub">box of ${qty} · ${fmtMoney(p.cost)} each · sells ~${fmtMoney(eco.market(p.id))}</div></div></div>
        ${hot ? `<span class="stamp-sm hot" style="position:absolute;top:8px;right:8px">Trending</span>` : ''}
        ${unlocked ? `<div class="c-body">On shelves <b>${shelf}</b> · in boxes <b>${boxes}</b>${p.fresh ? ' · <span class="info">spoils</span>' : ''}${hasFixture ? '' : `<br><span class="stamp-sm warn">needs a ${FIXTURES[p.fixture].name.toLowerCase()}</span>`}</div>
        <div class="c-foot"><button class="btn sm go" data-act="order" data-p="${p.id}" data-n="1" ${eco.canAfford(cost) ? '' : 'disabled'}>Order<span class="cost">${fmtMoney(cost)}</span></button>
          <button class="btn sm" data-act="order" data-p="${p.id}" data-n="5" ${eco.canAfford(cost * 5) ? '' : 'disabled'}>×5</button></div>`
          : `<div class="c-foot"><span class="stamp-sm">${icon('lock')} ${needFloor ? 'Needs 2nd floor' : `Level ${p.level}`}</span></div>`}
      </div>`;
    }).join('');
    return `<div class="toolbar"><span class="meter">dock ${used}/${cap} <i style="--v:${Math.min(100, (used / cap) * 100)}%"></i></span>
      <span class="info">truck takes about <b>${g.economy.deliveryTime().toFixed(0)}s</b> · ${s.orders.length} on the way</span></div>
      <div class="toolbar">${chips}</div><div class="grid">${cards}</div>`;
  }

  tab_prices() {
    const g = this.game;
    const s = g.state;
    const eco = g.economy;
    const th = this.ui.thumbs;
    const hasMgr = s.staff.some((x) => x.role === 'manager');
    const onShelf = new Set();
    for (const f of s.fixtures) for (const lv of f.levels) if (lv.pid) onShelf.add(lv.pid);
    let list = PRODUCTS.filter((p) => eco.productUnlocked(p));
    if (this.priceFilter === 'shelf') list = list.filter((p) => onShelf.has(p.id));
    const rows = list.map((p) => {
      const price = eco.price(p.id);
      const market = eco.market(p.id);
      const [cls, mood] = priceMood(price / market);
      const margin = ((price - p.cost) / price) * 100;
      const refused = g.customers.expensive.get(p.id) || 0;
      return `<tr><td><div class="pname">${this.thumb(th.product(p.id), p.name)}${esc(p.name)}</div></td>
        <td class="num">${fmtMoney(p.cost)}</td><td class="num">${fmtMoney(market)}</td>
        <td><div class="price-ctl"><button class="btn xs" data-act="price" data-p="${p.id}" data-d="-1">−</button><b>${fmtMoney(price)}</b><button class="btn xs" data-act="price" data-p="${p.id}" data-d="1">+</button>
        <button class="btn xs" data-act="priceMarket" data-p="${p.id}" title="Match market">mkt</button></div></td>
        <td class="num ${margin > 0 ? 'pos' : 'neg'}">${margin.toFixed(0)}%</td><td><span class="react ${cls}">${mood}</span>${refused ? ` <span class="info">${refused} said no</span>` : ''}</td></tr>`;
    }).join('');
    return `<div class="toolbar">
        <span class="info">Auto-price at <b>${Math.round(s.markup * 100)}%</b> of market</span>
        <button class="btn xs" data-act="markup" data-d="-0.05">−5</button><button class="btn xs" data-act="markup" data-d="0.05">+5</button>
        <button class="btn sm dark" data-act="applyMarkup">Re-tag everything</button>
        <span class="info" style="margin-left:auto">Manager re-prices nightly ${hasMgr ? '' : '(hire one first)'}</span>
        <button class="switch ${s.autoPrice ? 'on' : ''}" data-act="autoPrice"></button>
      </div>
      <div class="toolbar"><button class="chip ${this.priceFilter === 'shelf' ? 'active' : ''}" data-act="pFilter" data-f="shelf">On shelves</button>
        <button class="chip ${this.priceFilter === 'all' ? 'active' : ''}" data-act="pFilter" data-f="all">Everything unlocked</button>
        <span class="info">Yellow shelf tags mean a bargain, red ones scare people off.</span></div>
      ${rows ? `<table class="ptable"><tr><th>Product</th><th>Cost</th><th>Market</th><th>Your price</th><th>Margin</th><th>Shoppers think</th></tr>${rows}</table>` : '<p class="info">Nothing is on a shelf yet. Order something and stock it first.</p>'}`;
  }

  tab_depts() {
    const g = this.game;
    const s = g.state;
    const th = this.ui.thumbs;
    const cards = CATEGORIES.map((c) => {
      const owned = !!s.licenses[c.id];
      const can = g.economy.canLicense(c);
      const needFloor = c.floor > 0 && STAGES[s.stage].floors < 2;
      const unlockedN = c.products.filter((p) => g.economy.productUnlocked(p)).length;
      return `<div class="card ${owned ? 'owned' : can ? '' : 'locked'}">
        <div class="c-head"><div class="c-thumb">${this.thumb(owned || can ? th.product(c.products[0].id) : '', c.name)}</div><div><div class="c-name">${esc(c.name)}</div>
        <div class="c-sub">${FIXTURES[c.fixture].name} · ${c.floor === 0 ? 'ground floor' : 'second floor'}${c.fresh ? ' · perishable' : ''}</div></div></div>
        <div class="c-body">${c.products.slice(0, 4).map((p) => esc(p.name)).join(', ')} and more.<br>${owned ? `<b>${unlockedN} of 10</b> products unlocked; the rest come with levels.` : `Sells for ${fmtMoney(c.price[0])} to ${fmtMoney(c.price[1])}.`}</div>
        <div class="c-foot">${owned ? `<span class="stamp-sm ok">${icon('check')} Licensed</span>` : needFloor ? `<span class="stamp-sm">${icon('lock')} Needs Department Store</span>` : !can ? `<span class="stamp-sm">${icon('lock')} Level ${c.level}</span>`
          : `<button class="btn sm go" data-act="license" data-c="${c.id}" ${g.economy.canAfford(c.license) ? '' : 'disabled'}>License<span class="cost">${fmtMoney(c.license)}</span></button>`}</div></div>`;
    }).join('');
    return `<p class="info" style="margin-top:0">A license lets you order that department's products. You still need the right fixture to put them on. Licensed: <b>${Object.keys(s.licenses).length} of ${CATEGORIES.length}</b>.</p><div class="grid">${cards}</div>`;
  }

  tab_build() {
    const g = this.game;
    const s = g.state;
    const eco = g.economy;
    const th = this.ui.thumbs;
    const cur = STAGES[s.stage];
    const next = eco.nextStage();
    let exp = '';
    if (next) {
      const slotsNow = slotsFor(s.stage).length;
      const slotsNext = slotsFor(s.stage + 1).length;
      const feats = [];
      if (slotsNext > slotsNow) feats.push(`${slotsNext - slotsNow} more fixture slots`);
      if (maxCheckouts(s.stage + 1) > maxCheckouts(s.stage)) feats.push(`room for ${maxCheckouts(s.stage + 1)} checkouts`);
      if (next.floors > cur.floors) feats.push(next.floors === 2 ? 'a second floor and an elevator' : 'a third-floor mall plaza');
      if (next.mallUnits && next.mallUnits > (cur.mallUnits || 0)) feats.push(`${next.mallUnits} shop units to lease`);
      feats.push(`up to ${next.maxCustomers} shoppers at once`);
      feats.push(`rent goes up to ${fmtMoney(next.bills)}/day`);
      const lvlOk = s.level >= next.level;
      exp = `<div class="card feature">
        <div class="c-head"><div class="c-thumb">${icon('store')}</div><div><div class="c-name">Grow into a ${esc(next.name)}</div><div class="c-sub">right now: ${esc(cur.name)}</div></div></div>
        <div class="c-body">${feats.map((f) => '· ' + esc(f)).join('<br>')}</div>
        <div class="c-foot">${lvlOk ? `<button class="btn tag" data-act="expand" ${eco.canAfford(next.cost) ? '' : 'disabled'}>Expand<span class="cost">${fmtMoney(next.cost)}</span></button>` : `<span class="stamp-sm">${icon('lock')} Level ${next.level}</span> <span class="price">${fmtMoney(next.cost)}</span>`}</div></div>`;
    } else exp = `<div class="card owned"><div class="c-head"><div class="c-thumb">${icon('star')}</div><div><div class="c-name">It's a Mega Mall</div><div class="c-sub">Nothing left to build. A franchise starts the climb again with perks.</div></div></div></div>`;
    const maxCo = Math.min(maxCheckouts(s.stage), 5);
    const co = `<div class="card"><div class="c-head"><div class="c-thumb">${icon('cart')}</div><div><div class="c-name">Checkouts</div><div class="c-sub">${s.checkouts} of ${maxCo} fit in this building</div></div></div>
      <div class="c-body">More tills mean shorter lines. Each needs a cashier, or you.</div>
      <div class="c-foot">${eco.canBuyCheckout() ? `<button class="btn go sm" data-act="checkout" ${eco.canAfford(eco.checkoutCost()) ? '' : 'disabled'}>Add a till<span class="cost">${fmtMoney(eco.checkoutCost())}</span></button>` : '<span class="stamp-sm">Expand to fit more</span>'}</div></div>`;
    const fx = FIXTURE_ORDER.map((t) => {
      const d = FIXTURES[t];
      const n = s.fixtures.filter((f) => f.type === t).length;
      return `<div class="card ${s.level < d.level ? 'locked' : ''}"><div class="c-head"><div class="c-thumb">${this.thumb(th.fixture(t), d.name)}</div><div><div class="c-name">${d.name}</div><div class="c-sub">${esc(d.desc)}</div></div></div>
        <div class="c-foot"><span class="info">own ${n} · next ${fmtMoney(eco.fixtureCost(t))}</span>${s.level < d.level ? `<span class="stamp-sm">${icon('lock')} Lv ${d.level}</span>` : ''}</div></div>`;
    }).join('');
    const free = g.store.emptySlots(0).length + g.store.emptySlots(1).length;
    let mall = '';
    if (cur.mallUnits) {
      const leased = Object.keys(s.mall).length;
      mall = `<div class="section-title">Mall plaza <small>${leased}/${cur.mallUnits} leased · ${fmtMoney(eco.totalMallRentPerMin())}/min</small></div>
        <p class="info">Ride the elevator to the top floor and press E at an empty storefront to lease it.</p>
        <div class="grid">${Object.entries(s.mall).map(([i, u]) => { const t = MALL_TENANT_MAP[u.tenant]; return `<div class="card"><div class="c-head"><div class="c-thumb mono" style="background:#${t.color.toString(16).padStart(6, '0')}">${esc(t.name[0])}</div><div><div class="c-name">${esc(t.name)}</div><div class="c-sub">unit ${Number(i) + 1} · lv ${u.level} · ${fmtMoney(eco.mallRentPerMin(u))}/min</div></div></div></div>`; }).join('')}</div>`;
    }
    return `<div class="section-title">Building</div><div class="grid">${exp}${co}</div>
      <div class="section-title">Fixtures <small>${free} empty slots</small></div><p class="info" style="margin-top:0">Walk up to a green outline on the floor and press E to build there. Empty fixtures sell back for half with X.</p>
      <div class="grid">${fx}</div>${mall}`;
  }

  tab_staff() {
    const g = this.game;
    const s = g.state;
    const eco = g.economy;
    const th = this.ui.thumbs;
    const roles = STAFF_ORDER.map((r) => {
      const R = STAFF_ROLES[r];
      const n = g.staff.count(r);
      const lim = g.staff.limit(r);
      const locked = s.level < R.level;
      const cost = eco.hireCost(r);
      return `<div class="card ${locked ? 'locked' : ''}"><div class="c-head"><div class="c-thumb">${this.thumb(th.staff(r), R.name)}</div><div><div class="c-name">${R.name}</div><div class="c-sub">${n} of ${lim} · ${fmtMoney(R.wage)} a day</div></div></div>
        <div class="c-body">${esc(R.desc)}</div>
        <div class="c-foot">${locked ? `<span class="stamp-sm">${icon('lock')} Level ${R.level}</span>` : n >= lim ? `<span class="stamp-sm">${r === 'cashier' ? 'Build another till first' : 'No room for more'}</span>` : `<button class="btn sm go" data-act="hire" data-r="${r}" ${eco.canAfford(cost) ? '' : 'disabled'}>Hire<span class="cost">${fmtMoney(cost)}</span></button>`}</div></div>`;
    }).join('');
    const team = s.staff.map((st) => {
      const R = STAFF_ROLES[st.role];
      const maxed = st.level >= STAFF_MAX_LEVEL;
      const cost = eco.staffUpgradeCost(st);
      const ticks = Array.from({ length: STAFF_MAX_LEVEL }, (_, i) => `<i class="${i < st.level ? 'on' : ''}"></i>`).join('');
      return `<div class="card"><div class="c-head"><div class="c-thumb">${this.thumb(th.staff(st.role), R.name)}</div><div><div class="c-name">${esc(st.name)}</div><div class="c-sub">${R.name}${st.role === 'cashier' && st.assign !== null ? `, till ${st.assign + 1}` : ''} · ${fmtMoney(eco.wage(st))}/day</div></div></div>
        <div class="ticks">${ticks}</div><div class="c-body">${st.level > 1 ? `${(st.level - 1) * 15}% faster than a new hire` : 'Fresh hire'}</div>
        <div class="c-foot">${maxed ? '<span class="stamp-sm ok">Fully trained</span>' : `<button class="btn sm tag" data-act="train" data-id="${st.id}" ${eco.canAfford(cost) ? '' : 'disabled'}>Train<span class="cost">${fmtMoney(cost)}</span></button>`}
        <button class="btn xs" data-act="fire" data-id="${st.id}">Let go</button></div></div>`;
    }).join('');
    return `<div class="section-title">Hiring</div><div class="grid">${roles}</div>
      <div class="section-title">Payroll <small>${s.staff.length} people · ${fmtMoney(eco.totalWages())} every night</small></div>
      ${team ? `<div class="grid">${team}</div>` : '<p class="info">Nobody yet. Cashiers can be hired from level 3.</p>'}`;
  }

  tab_upgrades() {
    const g = this.game;
    const s = g.state;
    const eco = g.economy;
    const cards = UPGRADES.map((u) => {
      const lvl = eco.up(u.id);
      const maxed = lvl >= u.max;
      const locked = s.level < u.level;
      const cost = eco.upgradeCost(u.id);
      const ticks = Array.from({ length: u.max }, (_, i) => `<i class="${i < lvl ? 'on' : ''}"></i>`).join('');
      return `<div class="card ${locked ? 'locked' : maxed ? 'owned' : ''}"><div class="c-head"><div class="c-thumb">${icon(UPGRADE_ICONS[u.id] || 'gear')}</div><div><div class="c-name">${esc(u.name)}</div><div class="c-sub">${esc(u.desc)}</div></div></div>
        <div class="ticks">${ticks}</div>
        <div class="c-foot">${maxed ? '<span class="stamp-sm ok">Maxed</span>' : locked ? `<span class="stamp-sm">${icon('lock')} Level ${u.level}</span>` : `<button class="btn sm go" data-act="upgrade" data-u="${u.id}" ${eco.canAfford(cost) ? '' : 'disabled'}>Buy lv ${lvl + 1}<span class="cost">${fmtMoney(cost)}</span></button>`}</div></div>`;
    }).join('');
    return `<p class="info" style="margin-top:0">${eco.totalUpgrades()} upgrade levels bought so far.</p><div class="grid">${cards}</div>`;
  }

  tab_goals() {
    const g = this.game;
    const meta = g.state.meta;
    const d = meta.daily;
    const login = `<div class="card ${d.loginClaimed ? 'owned' : 'feature'}"><div class="c-head"><div class="c-thumb">${icon('fire')}</div><div><div class="c-name">${d.streak}-day streak</div><div class="c-sub">come back tomorrow, it grows until day 7</div></div></div>
      <div class="c-foot">${d.loginClaimed ? `<span class="stamp-sm ok">${icon('check')} Taken today</span>` : `<button class="btn sm tag" data-act="claimLogin">Take ${fmtMoney(g.progress.loginReward())}</button>`}</div></div>`;
    const daily = d.missions.map((m, i) => {
      const done = m.progress >= m.target;
      const shown = m.type === 'revenue' ? `${fmtMoney(m.progress)} / ${fmtMoney(m.target)}` : `${Math.floor(m.progress)} / ${m.target}`;
      return `<div class="card ${m.claimed ? 'owned' : ''}"><div class="c-head"><div class="c-thumb">${icon('flag')}</div><div><div class="c-name">${esc(plain(m.text))}</div><div class="c-sub">pays ${fmtMoney(m.reward)} + ${m.xp} xp</div></div></div>
        <div class="bar"><div style="width:${Math.min(100, (m.progress / m.target) * 100)}%"></div></div><div class="c-sub">${shown}</div>
        <div class="c-foot">${m.claimed ? `<span class="stamp-sm ok">${icon('check')} Paid</span>` : done ? `<button class="btn sm go" data-act="claimDaily" data-i="${i}">Collect</button>` : '<span class="stamp-sm">Working on it</span>'}</div></div>`;
    }).join('');
    const idx = meta.milestone;
    const upcoming = MILESTONES.slice(idx, idx + 4).map((m, k) => {
      const pr = g.progress.milestoneProgress(m);
      return `<div class="card ${k === 0 ? 'feature' : 'locked'}"><div class="c-head"><div class="c-thumb">${k === 0 ? icon('flag') : icon('lock')}</div><div><div class="c-name">${esc(m.text)}</div><div class="c-sub">task ${idx + k + 1} · pays ${fmtMoney(m.money)}</div></div></div>
        ${k === 0 ? `<div class="bar"><div style="width:${pr.pct * 100}%"></div></div><div class="c-sub">${pr.cur} / ${pr.target}</div>` : ''}</div>`;
    }).join('');
    const achDone = ACHIEVEMENTS.filter((a) => meta.achievements[a.id]).length;
    const ach = ACHIEVEMENTS.map((a) => `<div class="ach ${meta.achievements[a.id] ? '' : 'locked'}"><div class="medal">${icon(meta.achievements[a.id] ? 'medal' : 'lock')}</div><div><b>${esc(a.name)}</b>${esc(a.desc)}</div></div>`).join('');
    return `<div class="section-title">Today <small>new list every real day</small></div><div class="grid">${login}${daily}</div>
      <div class="section-title">Task list <small>${idx} of ${MILESTONES.length} done</small></div><div class="grid">${upcoming || '<p class="info">Every task is done.</p>'}</div>
      <div class="section-title">Achievements <small>${achDone} of ${ACHIEVEMENTS.length}</small></div><div class="ach-grid">${ach}</div>`;
  }

  tab_franchise() {
    const g = this.game;
    const s = g.state;
    const pr = s.meta.prestige;
    const tokens = g.progress.tokensForPrestige();
    const can = g.progress.canPrestige();
    const perks = g.progress.perks().map((p) => {
      const lvl = g.progress.perkLevel(p.id);
      const maxed = lvl >= p.max;
      const cost = g.progress.perkCost(p.id);
      const ticks = Array.from({ length: p.max }, (_, i) => `<i class="${i < lvl ? 'on' : ''}"></i>`).join('');
      return `<div class="card ${maxed ? 'owned' : ''}"><div class="c-head"><div class="c-thumb">${icon(PERK_ICONS[p.id] || 'star')}</div><div><div class="c-name">${esc(p.name)}</div><div class="c-sub">${esc(p.desc)}</div></div></div>
        <div class="ticks">${ticks}</div>
        <div class="c-foot">${maxed ? '<span class="stamp-sm ok">Maxed</span>' : `<button class="btn sm plum" data-act="perk" data-p="${p.id}" ${pr.tokens >= cost ? '' : 'disabled'}>Buy<span class="cost">${cost} tkn</span></button>`}</div></div>`;
    }).join('');
    return `<div class="card feature"><div class="c-head"><div class="c-thumb">${icon('globe')}</div><div><div class="c-name">Sell up, start a franchise</div>
      <div class="c-sub">you hold ${pr.tokens} token${pr.tokens === 1 ? '' : 's'} · ${pr.total} earned in total</div></div></div>
      <div class="c-body">Tokens are worked out from this store's total sales (${fmtMoney(s.run.revenue)} so far). You need at least a ${STAGES[PRESTIGE_MIN_STAGE].name}. Perks are permanent.</div>
      <div class="c-foot">${can ? `<button class="btn plum" data-act="prestige">Sell for ${tokens} token${tokens === 1 ? '' : 's'}</button>` : `<span class="stamp-sm">${s.stage < PRESTIGE_MIN_STAGE ? `Reach ${STAGES[PRESTIGE_MIN_STAGE].name}` : 'Sell more first'}</span> <span class="info">worth ${tokens} right now</span>`}</div></div>
      <div class="section-title">Perks</div><div class="grid">${perks}</div>`;
  }

  tab_stats() {
    const g = this.game;
    const s = g.state;
    const st = s.meta.stats;
    const items = [
      ['Store', g.stageName()], ['Day', s.day], ['Level', s.level], ['Reputation', `${s.rep.toFixed(2)} / 5`],
      ['Fixtures', s.fixtures.length], ['Staff', s.staff.length], ['Departments', `${Object.keys(s.licenses).length} / ${CATEGORIES.length}`],
      ['Sales this store', fmtMoney(s.run.revenue)], ['Sales all time', fmtMoney(st.revenue)], ['Customers served', fmtNum(st.customersServed)],
      ['Items sold', fmtNum(st.itemsSold)], ['Items stocked', fmtNum(st.itemsStocked)], ['Items you scanned', fmtNum(st.itemsScanned)],
      ['Boxes ordered', fmtNum(st.boxesOrdered)], ['Very happy customers', fmtNum(st.happyCustomers)], ['Walk-outs', fmtNum(st.angryCustomers)],
      ['VIPs served', fmtNum(st.vipServed)], ['Litter picked up', fmtNum(st.litterCleaned)], ['Days run', fmtNum(st.daysCompleted)],
      ['Franchises', fmtNum(st.prestiges)], ['Time played', `${Math.floor(st.playSeconds / 3600)}h ${Math.floor((st.playSeconds % 3600) / 60)}m`],
    ];
    return `<div class="stat-grid">${items.map(([l, v]) => `<div class="stat"><div class="sv">${esc(String(v))}</div><div class="sl">${l}</div></div>`).join('')}</div>`;
  }
}

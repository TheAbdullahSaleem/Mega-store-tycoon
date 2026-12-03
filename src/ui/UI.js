// HUD, notifications, menus and modal dialogs (DOM based).
import * as THREE from 'three';
import { fmtMoney, fmtClock, fmtNum, esc } from '../core/util.js';
import { PRODUCT_MAP, CATEGORY_MAP } from '../data/products.js';
import { FIXTURES, FIXTURE_ORDER, MALL_TENANT_MAP, MALL_MAX_LEVEL } from '../data/gameData.js';
import { Tablet } from './Tablet.js';
import { Thumbs } from './Thumbs.js';
import { icon, plain } from './icons.js';
import { priceStep, nicePrice } from '../sim/Economy.js';
import { MILESTONES } from '../data/progression.js';

const _v = new THREE.Vector3();
const TOAST_ICON = { success: 'check', error: 'alert', warn: 'alert', money: 'coin', info: 'dot' };

export function priceMood(r) {
  if (r <= 0.95) return ['good', 'Bargain'];
  if (r <= 1.05) return ['fair', 'Fair price'];
  if (r <= 1.25) return ['high', 'A bit steep'];
  if (r <= 1.45) return ['bad', 'Overpriced'];
  return ['bad', 'Nobody buys'];
}

export class UI {
  constructor(game, root) {
    this.game = game;
    this.root = root;
    this.modals = [];
    this.floaters = [];
    this.hudT = 0;
    this.lastMoney = null;
    this.prompt = null;
    this.thumbs = new Thumbs(game.world);
    this.tablet = new Tablet(game, this);
    this.buildHud();
    root.addEventListener('click', (e) => this.onClick(e));
    root.addEventListener('input', (e) => this.onInput(e));
    root.addEventListener('pointerdown', () => (this.pointerDown = true));
    window.addEventListener('pointerup', () => (this.pointerDown = false));
  }

  el(html) {
    const t = document.createElement('template');
    t.innerHTML = html.trim();
    return t.content.firstElementChild;
  }

  thumbImg(url, alt = '') {
    return url ? `<img src="${url}" alt="${esc(alt)}" draggable="false">` : icon('box');
  }

  // ---------------- HUD ----------------
  buildHud() {
    const touch = this.game.input.touch;
    this.hud = this.el(`
      <div id="hud" class="hidden">
        <div class="hud-tl">
          <div class="cash-wrap"><div class="cash-tag"><span class="cur" id="hud-money">$0</span></div></div>
          <div class="today-line" id="hud-sub"></div>
        </div>
        <div class="hud-tc">
          <div class="hours pe">
            <div class="seg"><span class="label">Day</span><span class="big" id="hud-day">1</span></div>
            <div class="seg"><span class="label">Time</span><span class="big" id="hud-time">08:00</span></div>
            <div class="seg sun"><div class="sun-track"><div class="sun-dot" id="hud-sun"></div></div></div>
            <button class="door-sign" id="hud-open" data-act="toggleOpen">Closed</button>
          </div>
          <div class="event-strip hidden" id="hud-event"></div>
        </div>
        <div class="hud-tr">
          <div class="rank plate">
            <div class="stamp" id="hud-level">1</div>
            <div class="rank-info">
              <div class="rank-name" id="hud-stage">Corner Shop</div>
              <div class="xp"><div id="hud-xp"></div></div>
              <div class="rank-meta"><span class="stars" id="hud-stars"></span><span id="hud-xptext"></span></div>
            </div>
          </div>
          <button class="sq-btn pe" id="hud-tablet" data-act="tablet" title="Store tablet (Tab)">${icon('phone')}<span class="badge-dot hidden" id="hud-tablet-dot"></span></button>
          <button class="sq-btn pe" data-act="pause" title="Pause (Esc)">${icon('pause')}</button>
        </div>
        <div class="task pe" id="objective"></div>
        <div id="crosshair"></div>
        <div class="prompt" id="prompt"></div>
        <div class="held plate hidden" id="held"></div>
        <div class="lock-hint hidden" id="lock-hint">Click to look around</div>
        <div class="help-bar">${touch ? '' : '<span><b>WASD</b>move</span><span><b>E</b>use</span><span><b>G</b>drop</span><span><b>X</b>sell / return</span><span><b>TAB</b>tablet</span><span><b>ESC</b>pause</span>'}</div>
        <div id="toasts"></div>
        <button class="btn tag pe boost-btn hidden" id="boost-btn" data-act="boost">${icon('bolt')} Double income · 3 min</button>
        <div id="fps" class="hidden"></div>
      </div>`);
    this.root.appendChild(this.hud);
    this.fadeEl = this.el('<div class="screen-fade"></div>');
    this.root.appendChild(this.fadeEl);
    const q = (id) => this.hud.querySelector('#' + id);
    this.$ = {
      money: q('hud-money'), sub: q('hud-sub'), day: q('hud-day'), time: q('hud-time'), sun: q('hud-sun'), open: q('hud-open'),
      event: q('hud-event'), level: q('hud-level'), stage: q('hud-stage'), xp: q('hud-xp'), xptext: q('hud-xptext'), stars: q('hud-stars'),
      objective: q('objective'), crosshair: q('crosshair'), prompt: q('prompt'), held: q('held'), toasts: q('toasts'), boost: q('boost-btn'),
      fps: q('fps'), lock: q('lock-hint'), tabletBtn: q('hud-tablet'), tabletDot: q('hud-tablet-dot'),
    };
    this.objMin = false;
  }

  showHud(v) {
    this.hud.classList.toggle('hidden', !v);
  }

  update(dt) {
    const g = this.game;
    const s = g.state;
    this.updateFloaters(dt);
    this.hudT -= dt;
    if (this.hudT > 0) return;
    this.hudT = 0.12;
    const $ = this.$;
    const money = fmtMoney(s.money);
    if (money !== this.lastMoney) {
      if (this.lastMoney !== null && s.money > (this.lastMoneyVal || 0) + 0.5) {
        const w = $.money.closest('.cash-wrap');
        w.classList.remove('bump');
        void w.offsetWidth;
        w.classList.add('bump');
      }
      $.money.textContent = money;
      this.lastMoney = money;
      this.lastMoneyVal = s.money;
    }
    const boost = g.economy.boostActive() ? ` · 2x ${Math.ceil((g.economy.boostUntil - performance.now()) / 1000)}s` : '';
    $.sub.textContent = `today ${fmtMoney(s.today.revenue)} · ${s.today.customers} served${boost}`;
    $.day.textContent = s.day;
    $.time.textContent = fmtClock(s.time);
    $.sun.style.left = `${g.day.progress() * 100}%`;
    $.open.textContent = s.open ? 'Open' : 'Closed';
    $.open.classList.toggle('open', s.open);
    $.open.classList.toggle('nudge', !s.open && g.progress.currentMilestone()?.arrow === 'sign');
    const ev = g.day.eventInfo();
    $.event.classList.toggle('hidden', !ev);
    if (ev) $.event.innerHTML = `<b>${esc(ev.name)}</b>${esc(ev.desc)}`;
    $.level.textContent = s.level;
    $.stage.textContent = g.stageName();
    const need = g.economy.xpNeeded(s.level);
    $.xp.style.width = `${Math.min(100, (s.xp / need) * 100)}%`;
    $.xptext.textContent = `${fmtNum(s.xp)}/${fmtNum(need)} xp`;
    const starKey = Math.round(s.rep * 2);
    if (starKey !== this._starKey) {
      this._starKey = starKey;
      const full = Math.round(s.rep);
      $.stars.innerHTML = Array.from({ length: 5 }, (_, i) => icon('star', i < full ? 'on' : '')).join('');
      $.stars.title = `Reputation ${s.rep.toFixed(2)} / 5`;
    }
    this.updateObjective();
    const h = g.player.held;
    if (h) {
      const p = PRODUCT_MAP[h.pid];
      const key = h.id + ':' + h.qty;
      if (this._heldKey !== key) {
        this._heldKey = key;
        $.held.classList.remove('hidden');
        $.held.innerHTML = `${this.thumbImg(this.thumbs.product(p.id), p.name)}<div><div><b>${esc(p.name)}</b></div><div class="hint">${g.input.touch ? 'DROP button to put it down' : 'G or right-click to put it down'}</div></div><span class="qty">×${h.qty}</span>`;
      }
    } else if (this._heldKey) {
      this._heldKey = null;
      $.held.classList.add('hidden');
    }
    const claimable = s.meta.daily.missions.some((m) => !m.claimed && m.progress >= m.target) || !s.meta.daily.loginClaimed;
    $.tabletDot.classList.toggle('hidden', !claimable);
    $.tabletBtn.classList.toggle('attn', g.progress.currentMilestone()?.arrow === 'tablet' && !this.tablet.open);
    const canBoost = g.sdk.adsAvailable;
    $.boost.classList.toggle('hidden', !canBoost || !g.started);
    if (canBoost) {
      const cd = Math.max(0, (g.boostCooldownUntil || 0) - performance.now());
      $.boost.disabled = g.economy.boostActive() || cd > 0;
    }
    $.lock.classList.toggle('hidden', g.input.touch || g.input.locked || this.isBlocking() || !g.started);
    if (this.tablet.open) this.tablet.tick();
  }

  updateObjective() {
    const g = this.game;
    const m = g.progress.currentMilestone();
    const el = this.$.objective;
    if (!m) {
      if (this._objKey !== 'done') {
        this._objKey = 'done';
        el.innerHTML = `<div class="task-head"><span class="label">Task list</span></div><div class="task-text">Every goal is done. The franchise tab is waiting.</div>`;
      }
      return;
    }
    const pr = g.progress.milestoneProgress(m);
    const idx = g.state.meta.milestone + 1;
    const key = `${idx}|${pr.cur}|${this.objMin}`;
    if (this._objKey === key) return;
    this._objKey = key;
    el.classList.toggle('min', this.objMin);
    el.innerHTML = `
      <div class="task-head"><span class="label">Task ${idx} of ${MILESTONES.length}</span><button data-act="objToggle">${this.objMin ? '[+]' : '[–]'}</button></div>
      <div class="task-text">${esc(m.text)}</div>
      <div class="task-prog"><div class="track"><div style="width:${pr.pct * 100}%"></div></div><span>${pr.cur}/${pr.target}</span></div>
      <div class="task-reward">Pays <b>${fmtMoney(m.money)}</b></div>
      ${m.hint ? `<div class="task-hint">${esc(m.hint)}</div>` : ''}`;
  }

  setPrompt(t) {
    const g = this.game;
    const sig = t ? `${t.kind}|${t.label}|${t.alt || ''}|${t.ok}` : '';
    this.$.crosshair.classList.toggle('active', !!t);
    if (sig === this.prompt) return;
    this.prompt = sig;
    if (!t) {
      this.$.prompt.innerHTML = '';
      return;
    }
    const touch = g.input.touch;
    const keyLabel = (k) => (touch ? (k === 'Hold' ? 'USE·hold' : 'USE') : k === 'Hold' ? 'hold E' : k);
    const bad = t.kind === 'section' && t.ok === false;
    let html = `<div class="prompt-row ${bad ? 'bad' : ''}">${t.key ? `<span class="key">${keyLabel(t.key)}</span>` : ''}${esc(t.label)}</div>`;
    if (t.alt) html += `<div class="prompt-row sub"><span class="key">${touch ? 'SELL' : 'X'}</span>${esc(t.alt)}</div>`;
    this.$.prompt.innerHTML = html;
  }

  toast(msg, type = 'info') {
    const t = this.el(`<div class="toast ${type}">${icon(TOAST_ICON[type] || 'dot')}<span>${esc(plain(msg))}</span></div>`);
    this.$.toasts.appendChild(t);
    while (this.$.toasts.children.length > 5) this.$.toasts.firstChild.remove();
    setTimeout(() => {
      t.classList.add('out');
      setTimeout(() => t.remove(), 350);
    }, type === 'error' ? 2600 : 3600);
  }

  floatText(pos, text, cls = 'money') {
    const el = this.el(`<div class="floater ${cls}">${esc(plain(text))}</div>`);
    this.hud.appendChild(el);
    this.floaters.push({ el, pos: pos.clone(), t: 0 });
  }

  updateFloaters(dt) {
    const cam = this.game.world.camera;
    for (let i = this.floaters.length - 1; i >= 0; i--) {
      const f = this.floaters[i];
      f.t += dt;
      _v.copy(f.pos);
      _v.y += f.t * 0.8;
      _v.project(cam);
      const vis = _v.z < 1 && f.t < 1.4 && this.game.player.floor === 0;
      f.el.style.display = vis ? 'block' : 'none';
      f.el.style.left = `${(_v.x * 0.5 + 0.5) * window.innerWidth}px`;
      f.el.style.top = `${(-_v.y * 0.5 + 0.5) * window.innerHeight}px`;
      f.el.style.opacity = String(Math.max(0, 1 - f.t / 1.4));
      if (f.t >= 1.4) {
        f.el.remove();
        this.floaters.splice(i, 1);
      }
    }
  }

  banner(title, sub, list = [], ms = 3200) {
    if (this.bannerEl) this.bannerEl.remove();
    const b = this.el(`<div class="banner"><div class="b-title">${esc(plain(title))}</div><br><div class="b-sub">${esc(plain(sub))}</div>
      ${list.length ? `<div class="b-list">${list.slice(0, 10).map((x) => `<span>${esc(plain(x))}</span>`).join('')}</div>` : ''}</div>`);
    this.hud.appendChild(b);
    this.bannerEl = b;
    setTimeout(() => {
      b.classList.add('out');
      setTimeout(() => b.remove(), 600);
    }, ms);
  }

  showLevelUp(level, unlocks) {
    this.banner(`Level ${level}`, unlocks.length ? 'Unlocked today' : 'Keep the shelves full', unlocks, 3800);
  }

  milestoneDone(m) {
    this.toast(`Task done: ${m.text} (+${fmtMoney(m.money)})`, 'money');
    this.$.objective.classList.add('flash');
    setTimeout(() => this.$.objective.classList.remove('flash'), 500);
    this._objKey = null;
  }

  achievement(a) {
    this.toast(`Achievement: ${a.name} (+${fmtMoney(a.money)})`, 'money');
  }

  fade(mid) {
    this.fadeEl.classList.add('on');
    setTimeout(() => {
      try {
        mid();
      } finally {
        setTimeout(() => this.fadeEl.classList.remove('on'), 120);
      }
    }, 260);
  }

  setFps(v) {
    this.$.fps.classList.toggle('hidden', !this.game.settings.showFps);
    this.$.fps.textContent = `${v} fps`;
  }

  // ---------------- modal management ----------------
  isBlocking() {
    return this.modals.length > 0 || this.tablet.open;
  }

  openModal(html, { cls = '', onClose = null, closable = true, actions = {}, bare = false } = {}) {
    const wrap = this.el(`<div class="modal-wrap"><div class="${bare ? '' : 'modal'} ${cls}">${closable && !bare ? `<button class="modal-x" data-act="__x" aria-label="Close">${icon('close')}</button>` : ''}${html}</div></div>`);
    const m = { wrap, onClose, closable, actions };
    m.actions.__x = () => this.closeModal(m);
    wrap.addEventListener('click', (e) => {
      if (e.target === wrap && closable) this.closeModal(m);
    });
    this.root.appendChild(wrap);
    this.modals.push(m);
    this.game.onUiChanged();
    return m;
  }

  setModalBody(m, html) {
    const box = m.wrap.firstElementChild;
    const x = box.querySelector(':scope > .modal-x');
    box.innerHTML = html;
    if (x) box.prepend(x);
  }

  closeModal(m, relock = true) {
    if (!m) m = this.modals[this.modals.length - 1];
    if (!m) return;
    const i = this.modals.indexOf(m);
    if (i >= 0) this.modals.splice(i, 1);
    m.wrap.remove();
    if (m.onClose) m.onClose();
    this.game.onUiChanged(relock);
  }

  closeAllModals() {
    while (this.modals.length) this.closeModal(this.modals[this.modals.length - 1], false);
  }

  topModal() {
    return this.modals[this.modals.length - 1] || null;
  }

  escape() {
    const g = this.game;
    const top = this.topModal();
    if (!g.started) {
      if (top && top.closable) this.closeModal(top);
      return;
    }
    if (top) {
      if (top.closable) this.closeModal(top);
      return;
    }
    if (this.tablet.open) return this.tablet.close();
    this.showPause();
  }

  onClick(e) {
    const btn = e.target.closest('[data-act]');
    if (!btn || btn.disabled || btn.classList.contains('disabled')) return;
    const act = btn.dataset.act;
    this.game.audio.unlock();
    this.game.audio.play('click');
    const top = this.topModal();
    if (top && top.actions[act]) return top.actions[act](btn);
    if (this.tablet.open && this.tablet.handle(act, btn)) return;
    switch (act) {
      case 'tablet': return this.tablet.toggle();
      case 'pause': return this.showPause();
      case 'toggleOpen': return this.game.day.setOpen(!this.game.state.open);
      case 'objToggle':
        this.objMin = !this.objMin;
        this._objKey = null;
        return this.updateObjective();
      case 'boost': return this.game.watchBoostAd();
      default:
    }
  }

  onInput(e) {
    const t = e.target;
    const top = this.topModal();
    if (top && t.dataset.set && top.actions.__input) top.actions.__input(t);
  }

  confirm(text, onYes, { yes = 'Yes', no = 'Cancel', danger = false, title = 'Are you sure?' } = {}) {
    const m = this.openModal(`<h2>${esc(title)}</h2><p>${esc(text)}</p>
      <div class="btn-row" style="margin-top:18px;justify-content:flex-end">
        <button class="btn" data-act="no">${esc(no)}</button>
        <button class="btn ${danger ? 'red' : 'go'}" data-act="yes">${esc(yes)}</button></div>`, {
      actions: {
        yes: () => {
          this.closeModal(m);
          onYes();
        },
        no: () => this.closeModal(m),
      },
    });
  }

  // ---------------- main menu ----------------
  showMainMenu(hasSave, { onContinue, onNew }) {
    if (this.menuEl) this.menuEl.remove();
    const s = this.game.state;
    const saveLine = hasSave ? `<div class="menu-save">Saved: ${esc(this.game.stageName())} · day ${s.day} · ${fmtMoney(s.money)}</div>` : '';
    const el = this.el(`<div class="menu-screen">
      <div class="menu-col">
        <div class="menu-title"><span class="t1">Mega Store</span><span class="t2">Tycoon</span></div>
        <p class="menu-blurb">You own one tiny corner shop, three shelves and a fridge. The parking lot is big. Fill it.</p>
        <div class="menu-btns">
          ${hasSave ? `<button class="btn go" data-m="continue">${icon('play')} Continue</button>` : ''}
          <button class="btn ${hasSave ? '' : 'go'}" data-m="new">${icon(hasSave ? 'store' : 'play')} ${hasSave ? 'New store' : 'Open the shop'}</button>
          <button class="btn" data-m="help">${icon('question')} How it works</button>
          <button class="btn" data-m="settings">${icon('gear')} Settings</button>
        </div>
        ${saveLine}
      </div>
      <div class="menu-foot">v1.1 · every model, texture and sound in this game is generated in code</div>
    </div>`);
    el.addEventListener('click', (e) => {
      const b = e.target.closest('[data-m]');
      if (!b) return;
      this.game.audio.unlock();
      this.game.audio.play('click');
      const a = b.dataset.m;
      if (a === 'continue') onContinue();
      else if (a === 'new') {
        if (hasSave) this.confirm('Start over with a new corner shop? Store progress is lost. Franchise perks and achievements stay.', onNew, { yes: 'Start over', danger: true, title: 'New store?' });
        else onNew();
      } else if (a === 'help') this.showHelp();
      else if (a === 'settings') this.showSettings();
    });
    this.root.appendChild(el);
    this.menuEl = el;
  }

  hideMainMenu() {
    if (this.menuEl) this.menuEl.remove();
    this.menuEl = null;
  }

  // ---------------- pause / settings / help ----------------
  showPause() {
    const g = this.game;
    if (this.topModal()?.isPause) return;
    g.setPaused(true);
    g.sdk.gameplayStop();
    const m = this.openModal(`<h2>Paused</h2>
      <div class="kicker">${esc(g.stageName())} · day ${g.state.day} · ${fmtMoney(g.state.money)}</div>
      <div class="btn-col">
        <button class="btn go block" data-act="resume">${icon('play')} Back to work</button>
        <button class="btn block" data-act="help">${icon('question')} How it works</button>
        <button class="btn block" data-act="settings">${icon('gear')} Settings</button>
        <button class="btn block" data-act="save">${icon('save')} Save now</button>
        <button class="btn block" data-act="menu">${icon('home')} Main menu</button>
      </div>`, {
      onClose: () => {
        g.setPaused(false);
        if (g.started) g.sdk.gameplayStart();
      },
      actions: {
        resume: () => this.closeModal(m),
        help: () => this.showHelp(),
        settings: () => this.showSettings(),
        save: () => {
          const ok = g.save();
          this.toast(ok ? 'Saved.' : 'This browser blocks saving (private mode?)', ok ? 'success' : 'error');
        },
        menu: () => {
          g.save();
          this.closeAllModals();
          g.toMainMenu();
        },
      },
    });
    m.isPause = true;
  }

  showHelp() {
    const touch = this.game.input.touch;
    const controls = touch
      ? `<div class="kbd-list"><kbd>stick</kbd><span>walk</span><kbd>drag</kbd><span>look around</span><kbd>USE</kbd><span>pick up, stock (hold), scan (hold), take payment, build, clean</span><kbd>DROP</kbd><span>put a box down</span><kbd>SELL</kbd><span>sell an empty fixture or send a box back</span></div>`
      : `<div class="kbd-list"><kbd>W A S D</kbd><span>walk, Shift to hurry</span><kbd>mouse</kbd><span>look around</span><kbd>E / click</kbd><span>pick up, stock (hold), scan (hold), take payment, build, clean, change a price</span>
         <kbd>G / right</kbd><span>put the box down</span><kbd>X</kbd><span>sell an empty fixture or send a box back</span><kbd>Tab</kbd><span>store tablet</span><kbd>Esc</kbd><span>pause</span></div>`;
    const m = this.openModal(`<h2>How it works</h2><div class="kicker">the short version</div>
      <ol class="steps">
        <li><b>Order stock</b> on the tablet. A truck drops the boxes at the loading dock in the back.</li>
        <li><b>Carry a box</b> to the right fixture: dry goods on shelves, drinks and dairy in fridges, and so on.</li>
        <li><b>Flip the sign to OPEN.</b> Customers walk the aisles and line up at the till.</li>
        <li><b>Scan and get paid.</b> Your profit is your price minus what the box cost you.</li>
        <li>Spend it on departments, fixtures, staff and bigger buildings.</li>
      </ol>
      <h3>Things that cost you</h3>
      <p>Prices well above market get refused. Long queues make people walk out. Litter, empty shelves and stockouts drag your stars down. Fresh food (dairy, produce, bakery, meat) partly spoils every night. Wages and rent are due at closing.</p>
      <h3>Controls</h3>${controls}
      <div class="btn-col"><button class="btn go block" data-act="ok">Got it</button></div>`, { actions: { ok: () => this.closeModal(m) } });
    m.wrap.firstElementChild.style.width = 'min(520px, 94vw)';
  }

  showSettings() {
    const g = this.game;
    const s = g.settings;
    const pct = (v) => Math.round(v * 100);
    const m = this.openModal(`<h2>Settings</h2><div class="kicker">saved automatically</div>
      <div class="row"><label>Master volume</label><input type="range" min="0" max="1" step="0.05" value="${s.master}" data-set="master"></div>
      <div class="row"><label>Sound effects</label><input type="range" min="0" max="1" step="0.05" value="${s.sfx}" data-set="sfx"></div>
      <div class="row"><label>Music</label><input type="range" min="0" max="1" step="0.05" value="${s.music}" data-set="music"></div>
      <div class="row"><label>Look speed<span class="val" id="sens-v">${pct(s.sensitivity)}%</span></label><input type="range" min="0.2" max="3" step="0.05" value="${s.sensitivity}" data-set="sensitivity"></div>
      <div class="row"><label>Field of view<span class="val" id="fov-v">${s.fov}°</span></label><input type="range" min="55" max="100" step="1" value="${s.fov}" data-set="fov"></div>
      <div class="row"><label>Invert vertical look</label><button class="switch ${s.invertY ? 'on' : ''}" data-act="tog" data-k="invertY"></button></div>
      <div class="row"><label>Head bob</label><button class="switch ${s.headBob ? 'on' : ''}" data-act="tog" data-k="headBob"></button></div>
      <div class="row"><label>FPS counter</label><button class="switch ${s.showFps ? 'on' : ''}" data-act="tog" data-k="showFps"></button></div>
      <div class="row"><label>Graphics</label><select data-set="quality">
        ${[['auto', 'Automatic'], ['high', 'High (shadows)'], ['medium', 'Medium'], ['low', 'Low (fastest)']].map(([q, l]) => `<option value="${q}" ${s.quality === q ? 'selected' : ''}>${l}</option>`).join('')}
      </select></div>
      <div class="btn-col">
        <button class="btn go block" data-act="close">Done</button>
        <button class="btn sm" data-act="reset" style="align-self:flex-start;color:var(--red)">${icon('bin')} Wipe all progress</button>
      </div>`, {
      onClose: () => g.saveSettings(),
      actions: {
        close: () => this.closeModal(m),
        tog: (btn) => {
          const k = btn.dataset.k;
          s[k] = !s[k];
          btn.classList.toggle('on', s[k]);
          g.applySettings();
        },
        reset: () => this.confirm('This deletes the store, franchise perks and achievements. There is no undo.', () => {
          this.confirm('Last chance. Wipe everything?', () => g.hardReset(), { yes: 'Wipe it', danger: true, title: 'Really?' });
        }, { yes: 'Continue', danger: true, title: 'Wipe progress' }),
        __input: (t) => {
          const k = t.dataset.set;
          s[k] = k === 'quality' ? t.value : parseFloat(t.value);
          if (k === 'sensitivity') m.wrap.querySelector('#sens-v').textContent = `${pct(s.sensitivity)}%`;
          if (k === 'fov') m.wrap.querySelector('#fov-v').textContent = `${s.fov}°`;
          g.applySettings(k === 'quality');
        },
      },
    });
    m.wrap.querySelector('select').addEventListener('change', (e) => {
      s.quality = e.target.value;
      g.applySettings(true);
    });
  }

  // ---------------- gameplay dialogs ----------------
  openPricePopup(pid) {
    const g = this.game;
    const p = PRODUCT_MAP[pid];
    if (!p) return;
    const render = () => {
      const price = g.economy.price(pid);
      const market = g.economy.market(pid);
      const [cls, mood] = priceMood(price / market);
      const margin = ((price - p.cost) / price) * 100;
      return `<div class="pp-head">${this.thumbImg(this.thumbs.product(pid), p.name)}<div><h2>${esc(p.name)}</h2>
        <div class="kicker">${esc(CATEGORY_MAP[p.cat].name)} · costs you ${fmtMoney(p.cost)} · market ${fmtMoney(market)}</div></div></div>
        <div class="big-price"><span>${fmtMoney(price)}</span></div>
        <p class="mood"><span class="react ${cls}">${mood}</span> · margin <b class="${margin > 0 ? 'pos' : 'neg'}">${margin.toFixed(0)}%</b></p>
        <div class="btn-row" style="justify-content:center;margin-top:12px">
          <button class="btn sm" data-act="p" data-d="-3">−−</button>
          <button class="btn sm" data-act="p" data-d="-1">−</button>
          <button class="btn sm dark" data-act="market">Match market</button>
          <button class="btn sm" data-act="p" data-d="1">+</button>
          <button class="btn sm" data-act="p" data-d="3">++</button>
        </div>
        <div class="btn-col"><button class="btn go block" data-act="close">Done</button></div>`;
    };
    const m = this.openModal(render(), {
      actions: {
        p: (btn) => {
          const cur = g.economy.price(pid);
          g.economy.setPrice(pid, cur + priceStep(cur) * Number(btn.dataset.d));
          this.setModalBody(m, render());
        },
        market: () => {
          g.economy.setPrice(pid, nicePrice(g.economy.market(pid)));
          this.setModalBody(m, render());
        },
        close: () => this.closeModal(m),
      },
    });
  }

  openBuildPicker(slot) {
    const g = this.game;
    const render = () => {
      const cards = FIXTURE_ORDER.map((t) => {
        const d = FIXTURES[t];
        const cost = g.economy.fixtureCost(t);
        const locked = g.state.level < d.level;
        const cats = Object.values(CATEGORY_MAP).filter((c) => c.fixture === t && g.state.licenses[c.id]).map((c) => c.name);
        return `<div class="card ${locked ? 'locked' : ''}">
          <div class="c-head"><div class="c-thumb">${this.thumbImg(this.thumbs.fixture(t), d.name)}</div><div><div class="c-name">${d.name}</div><div class="c-sub">${esc(d.desc)}</div></div></div>
          <div class="c-body">${cats.length ? 'For: ' + esc(cats.join(', ')) : '<span class="info">None of your departments use this yet.</span>'}</div>
          <div class="c-foot">${locked ? `<span class="stamp-sm">${icon('lock')} Level ${d.level}</span>` : `<button class="btn sm go" data-act="build" data-t="${t}" ${g.economy.canAfford(cost) ? '' : 'disabled'}>Build<span class="cost">${fmtMoney(cost)}</span></button>`}</div>
        </div>`;
      }).join('');
      return `<h2>Build here</h2><div class="kicker">${slot.floor === 0 ? 'ground floor' : 'second floor'} · you have ${fmtMoney(g.state.money)}</div><div class="grid">${cards}</div>`;
    };
    const m = this.openModal(render(), {
      actions: {
        build: (btn) => {
          if (g.store.placeFixture(slot, btn.dataset.t)) this.closeModal(m);
        },
      },
    });
    m.wrap.firstElementChild.style.width = 'min(780px, 96vw)';
  }

  openUnitPanel(idx) {
    const g = this.game;
    const mono = (t) => `<div class="c-thumb mono" style="background:#${t.color.toString(16).padStart(6, '0')}">${esc(t.name[0])}</div>`;
    const render = () => {
      const lease = g.state.mall[idx];
      if (lease) {
        const t = MALL_TENANT_MAP[lease.tenant];
        const maxed = lease.level >= MALL_MAX_LEVEL;
        const cost = maxed ? 0 : g.mall.upgradeCost(idx);
        return `<div class="pp-head">${mono(t)}<div><h2>${esc(t.name)}</h2><div class="kicker">unit ${idx + 1} · level ${lease.level} of ${MALL_MAX_LEVEL}</div></div></div>
          <p>Pays <b class="pos">${fmtMoney(g.economy.mallRentPerMin(lease))} a minute</b>, even while you're away (half rate, up to 2 hours).</p>
          <p>Every leased unit pulls in about 4% more shoppers downstairs.</p>
          <div class="btn-col">${maxed ? '<span class="stamp-sm ok">Fully renovated</span>' : `<button class="btn tag block" data-act="up" ${g.economy.canAfford(cost) ? '' : 'disabled'}>Renovate (+45% rent)<span class="cost">${fmtMoney(cost)}</span></button>`}</div>`;
      }
      const free = g.mall.freeTenants();
      return `<h2>Lease unit ${idx + 1}</h2><div class="kicker">pick a tenant</div>
        <div class="grid">${free.map((t) => `<div class="card">
          <div class="c-head">${mono(t)}<div><div class="c-name">${esc(t.name)}</div><div class="c-sub">${fmtMoney(t.rent * 4)} a minute</div></div></div>
          <div class="c-foot"><button class="btn sm go" data-act="lease" data-t="${t.id}" ${g.economy.canAfford(t.cost) ? '' : 'disabled'}>Lease<span class="cost">${fmtMoney(t.cost)}</span></button></div></div>`).join('')}</div>`;
    };
    const m = this.openModal(render(), {
      actions: {
        up: () => {
          g.mall.upgrade(idx);
          this.setModalBody(m, render());
        },
        lease: (btn) => {
          if (g.mall.lease(idx, btn.dataset.t)) this.closeModal(m);
        },
      },
    });
    m.wrap.firstElementChild.style.width = 'min(720px, 96vw)';
  }

  showDayReport(r, onContinue) {
    const g = this.game;
    g.setPaused(true);
    g.sdk.gameplayStop();
    const line = (l, v, cls = '') => `<tr><td>${l}</td><td class="${cls}">${v}</td></tr>`;
    const cost = (n) => (n > 0.004 ? '-' + fmtMoney(n) : fmtMoney(0));
    const canAd = g.sdk.adsAvailable && r.revenue > 0;
    const bonus = Math.round(r.revenue * 0.5);
    const stars = r.sat ? (1 + r.sat / 25).toFixed(1) : '-';
    const date = new Date();
    const m = this.openModal(`<div class="r-head"><div class="r-store">${esc(g.stageName())}</div>
        <div class="r-sub">END OF DAY ${r.day} · ${date.toLocaleDateString()}</div></div><hr>
      <table class="report-table">
        ${line('SALES', fmtMoney(r.revenue))}
        ${line('STOCK BOUGHT', cost(r.orderCosts))}
        ${line('WAGES', cost(r.wages))}
        ${line('RENT + POWER', cost(r.bills))}
        <tr class="total"><td>NET</td><td class="${r.profit >= 0 ? 'pos' : 'neg'}">${fmtMoney(r.profit)}</td></tr>
      </table><hr>
      <table class="report-table">
        ${line('CUSTOMERS', r.customers)}
        ${line('ITEMS SOLD', r.items)}
        ${line('WALKED OUT', r.angry, r.angry ? 'neg' : '')}
        ${r.spoiled ? line('SPOILED', `${r.spoiled} (${fmtMoney(r.spoiledValue)})`, 'neg') : ''}
        ${line('AVG RATING', stars + ' / 5')}
        ${line('REPUTATION', `${r.rep.toFixed(2)} (${r.repDelta >= 0 ? '+' : ''}${r.repDelta.toFixed(2)})`, r.repDelta >= 0 ? 'pos' : 'neg')}
      </table><hr>
      ${r.unpaid > 0 ? `<div class="note neg">Short ${fmtMoney(r.unpaid)} on bills. The landlord noticed (reputation down).</div>` : ''}
      ${r.autoPriced ? '<div class="note">Your manager re-priced everything to today\'s market.</div>' : ''}
      ${r.trend ? `<div class="note">TOMORROW: people want ${esc(plain(r.trend))}.</div>` : ''}
      ${r.event ? `<div class="note">TOMORROW: <b>${esc(r.event.name)}</b>. ${esc(r.event.desc)}.</div>` : ''}
      <div class="barcode"></div>
      <div class="btn-col">
        ${canAd ? `<button class="btn tag block" data-act="adBonus">Watch an ad · +${fmtMoney(bonus)}</button>` : ''}
        <button class="btn dark block" data-act="next">Open day ${r.day + 1}</button>
      </div>`, {
      cls: 'receipt',
      closable: false,
      actions: {
        adBonus: async (btn) => {
          btn.disabled = true;
          const ok = await g.sdk.rewardedAd();
          if (ok) {
            g.economy.earn(bonus);
            this.toast(`Bonus: +${fmtMoney(bonus)}`, 'money');
            g.audio.play('cash');
            btn.remove();
          } else {
            btn.disabled = false;
            this.toast('No ad available right now', 'warn');
          }
        },
        next: async () => {
          this.closeModal(m);
          g.setPaused(true);
          if (r.day % 2 === 0) await g.sdk.midgameAd();
          g.setPaused(false);
          g.sdk.gameplayStart();
          onContinue();
        },
      },
    });
  }

  showOffline(amount, minutes) {
    const g = this.game;
    const canAd = g.sdk.adsAvailable;
    const m = this.openModal(`<h2>Rent came in</h2><div class="kicker">you were gone ${Math.floor(minutes)} min</div>
      <p>Your mall tenants kept paying while the lights were off.</p>
      <div class="big-price"><span>+${fmtMoney(amount)}</span></div>
      <div class="btn-col">
        ${canAd ? '<button class="btn tag block" data-act="double">Watch an ad · double it</button>' : ''}
        <button class="btn go block" data-act="collect">Collect</button></div>`, {
      closable: false,
      actions: {
        collect: () => {
          g.economy.earn(amount);
          g.audio.play('cash');
          this.closeModal(m);
        },
        double: async (btn) => {
          btn.disabled = true;
          const ok = await g.sdk.rewardedAd();
          g.economy.earn(ok ? amount * 2 : amount);
          g.audio.play('cash');
          this.closeModal(m);
        },
      },
    });
  }

  showWelcome() {
    const touch = this.game.input.touch;
    const m = this.openModal(`<h2>Keys to the shop</h2><div class="kicker">day one</div>
      <p>The previous owner left you three shelves, a fridge and ${fmtMoney(this.game.state.money)} in the till. That's it.</p>
      <p>The <b>task card</b> on the left tells you what to do next. Start by ordering some chips.</p>
      <p class="info">${touch ? 'Left stick walks, drag to look, USE does everything else.' : 'WASD walks, mouse looks, E or click does everything else. Tab opens the store tablet.'}</p>
      <div class="btn-col"><button class="btn go block" data-act="go">Let's go</button></div>`, { actions: { go: () => this.closeModal(m) } });
  }

  showLogin() {
    const g = this.game;
    const d = g.state.meta.daily;
    if (d.loginClaimed) return;
    const reward = g.progress.loginReward();
    const m = this.openModal(`<h2>Welcome back</h2><div class="kicker">${d.streak} day${d.streak === 1 ? '' : 's'} in a row · bonus grows until day 7</div>
      <div class="big-price"><span>+${fmtMoney(reward)}</span></div>
      <div class="btn-col"><button class="btn go block" data-act="claim">Take it</button></div>`, {
      actions: {
        claim: () => {
          g.progress.claimLogin();
          this.closeModal(m);
        },
      },
    });
  }
}

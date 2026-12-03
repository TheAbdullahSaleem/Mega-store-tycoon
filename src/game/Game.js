// Game orchestrator: owns every system, the main loop, saving/loading and world (re)building.
import * as THREE from 'three';
import { EventBus } from '../core/EventBus.js';
import { Save } from '../core/Save.js';
import { AudioSystem } from '../core/Audio.js';
import { Input } from '../core/Input.js';
import { CrazySDK } from '../core/CrazySDK.js';
import { World } from '../world/World.js';
import { StoreBuilder } from '../world/StoreBuilder.js';
import { StoreRenderer } from '../world/StoreRenderer.js';
import { AisleSigns } from '../world/AisleSigns.js';
import { NavGrid } from '../world/NavGrid.js';
import { NAV_BOUNDS, FLOOR_H, stageInfo, dockRect, slotAccess, ELEVATOR } from '../world/layout.js';
import { FIXTURES, STAGES } from '../data/gameData.js';
import { createNewGame, sanitizeState, createRunState, SAVE_VERSION } from '../sim/State.js';
import { Economy } from '../sim/Economy.js';
import { Store } from '../sim/Store.js';
import { BoxSystem } from '../sim/Boxes.js';
import { CheckoutSystem } from '../sim/Checkout.js';
import { CustomerSystem } from '../sim/Customers.js';
import { StaffSystem } from '../sim/Staff.js';
import { LitterSystem } from '../sim/Litter.js';
import { MallSystem } from '../sim/Mall.js';
import { DayCycle } from '../sim/DayCycle.js';
import { Progression } from '../sim/Progression.js';
import { Player } from './Player.js';
import { Interaction } from './Interaction.js';
import { UI } from '../ui/UI.js';
import { fmtMoney } from '../core/util.js';

const DEFAULT_SETTINGS = { master: 0.8, sfx: 0.8, music: 0.35, sensitivity: 1, fov: 72, invertY: false, headBob: true, showFps: false, quality: 'auto' };

export class Game {
  constructor(canvas, uiRoot) {
    this.canvas = canvas;
    this.uiRoot = uiRoot;
    this.bus = new EventBus();
    this.settings = { ...DEFAULT_SETTINGS, ...(Save.loadSettings() || {}) };
    this.started = false;
    this.paused = false;
    this.saveOk = Save.available;
    this.errors = 0;
    this.sdk = CrazySDK;
  }

  async init(progress = () => {}) {
    progress(0.1, 'Starting engine...');
    this.audio = new AudioSystem(this.settings);
    this.input = new Input(this.canvas, this.uiRoot);
    this.world = new World(this.canvas, this.settings);
    this.world.overlay = new THREE.Scene();
    this.world.overlay.add(new THREE.HemisphereLight(0xffffff, 0x887766, 2.2));
    const dl = new THREE.DirectionalLight(0xffffff, 1.2);
    dl.position.set(1, 2, 1);
    this.world.overlay.add(dl);
    progress(0.25, 'Building the store...');
    this.builder = new StoreBuilder(this.world.scene);
    this.navs = [0, 1, 2].map(() => new NavGrid(NAV_BOUNDS, 0.5));
    this.nav = { findPath: (f, sx, sz, tx, tz) => this.navs[f].findPath(sx, sz, tx, tz) };
    this.colliders = [[], [], []];

    this.economy = new Economy(this);
    this.store = new Store(this);
    this.player = new Player(this);
    this.storeRenderer = new StoreRenderer(this);
    this.aisleSigns = new AisleSigns(this);
    this.boxes = new BoxSystem(this);
    this.checkout = new CheckoutSystem(this);
    this.customers = new CustomerSystem(this);
    this.staff = new StaffSystem(this);
    this.litter = new LitterSystem(this);
    this.mall = new MallSystem(this);
    this.day = new DayCycle(this);
    this.progress = new Progression(this);
    this.interact = new Interaction(this);
    this.ui = new UI(this, this.uiRoot);
    this.createArrow();

    progress(0.5, 'Loading save...');
    const raw = Save.load();
    this.hasSave = !!raw;
    this.state = raw ? sanitizeState(raw) : createNewGame();
    progress(0.7, 'Stocking shelves...');
    this.setupWorld();
    this.bindEvents();
    this.applySettings();
    progress(0.9, 'Opening doors...');
    // warm-up render so shaders compile during loading
    this.world.render();
    this.lastT = performance.now();
    requestAnimationFrame((t) => this.loop(t));
    progress(1, 'Ready!');
  }

  bindEvents() {
    this.input.on('tablet', () => {
      if (!this.started) return;
      if (this.ui.modals.length) return;
      this.ui.tablet.toggle();
    });
    this.input.on('escape', () => this.ui.escape());
    this.input.on('lockLost', () => {
      if (this.started && !this.ui.isBlocking() && !this.input.touch) this.ui.showPause();
    });
    this.input.on('firstGesture', () => {
      this.audio.unlock();
      if (!this.musicStarted && this.audio.ctx) {
        this.musicStarted = true;
        this.audio.startMusic();
      }
    });
    this.bus.on('levelup', (lvl) => {
      this.audio.play('levelup');
      this.ui.showLevelUp(lvl, this.economy.unlocksAtLevel(lvl));
      this.sdk.happytime();
    });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        if (this.started) this.save();
        if (this.audio.ctx) this.audio.ctx.suspend().catch(() => {});
      } else if (this.audio.ctx && !this.sdk.adPlaying) this.audio.ctx.resume().catch(() => {});
    });
    window.addEventListener('beforeunload', () => {
      if (this.started) this.save();
    });
    this.sdk.onMute = (m) => {
      this.audio.setMuted(m || !!this.platformMuted);
      if (m) this.setPaused(true);
    };
    this.sdk.onPlatformMute = (m) => {
      this.platformMuted = m;
      this.audio.setMuted(m || this.sdk.adPlaying);
    };
  }

  // ---------- world setup ----------
  setupWorld() {
    const s = this.state;
    this.customers.clear();
    this.staff.clear();
    this.checkout.clear();
    this.mall.clearVisitors();
    this.builder.build(s.stage);
    this.builder.setOpenSign(s.open, true);
    this.checkout.rebuild();
    this.player.load(s.player);
    this.storeRenderer.floor = -1;
    this.storeRenderer.setFloor(this.player.floor);
    this.boxes.rebuildAll();
    this.litter.rebuild();
    this.mall.rebuild();
    this.rebuildNav();
    this.player.ensureFree();
    this.staff.spawnAll();
    this.onFloorChanged();
    this.player.applyCamera();
  }

  rebuildNav() {
    const s = this.state;
    const S = stageInfo(s.stage);
    const fixtureRects = [[], [], []];
    for (const f of s.fixtures) fixtureRects[f.floor].push({ minX: f.x - 1, maxX: f.x + 1, minZ: f.z - 0.5, maxZ: f.z + 0.5 });
    const coRects = this.checkout.navRects();
    for (let f = 0; f < 3; f++) {
      const g = this.navs[f];
      const statics = this.builder.staticRects[f] || [];
      const cols = [...statics, ...fixtureRects[f]];
      if (f === 0) {
        g.clear(0);
        cols.push(...this.builder.outsideRects, ...coRects);
      } else {
        g.clear(1);
        if (f < S.floors) g.setRect(-S.W / 2 + 0.1, -S.D + 0.1, S.W / 2 - 0.1, -0.1, 0, 0);
      }
      for (const r of cols) g.setRect(r.minX, r.minZ, r.maxX, r.maxZ, 0.28, 1);
      this.colliders[f] = cols;
    }
    // keep important points walkable
    const keep = (f, x, z) => this.navs[f].setRect(x - 0.3, z - 0.3, x + 0.3, z + 0.3, 0, 0);
    if (S.floors > 1) for (let f = 0; f < S.floors; f++) keep(f, ELEVATOR.padX, ELEVATOR.padZ);
    this.customers.replanAll && this.customers.replanAll();
  }

  stageName() {
    return STAGES[this.state.stage].name;
  }

  onFloorChanged() {
    const f = this.player.floor;
    this.builder.setFloorVisibility(f);
    this.storeRenderer.setFloor(f);
    this.boxes.refreshVisibility();
    this.litter.syncVisibility();
    this.customers.syncVisibility();
    this.staff.syncVisibility();
    this.mall.syncVisibility();
    this.checkout.group.visible = f === 0;
    this.aisleSigns.clear();
    this.aisleSigns.update(0, true);
  }

  // ---------- flow ----------
  showMainMenu() {
    this.started = false;
    this.ui.showHud(false);
    this.input.setTouchVisible(false);
    this.input.enabled = false;
    this.ui.showMainMenu(this.hasSave, {
      onContinue: () => this.startPlaying(false),
      onNew: () => {
        const meta = this.hasSave ? this.state.meta : null;
        this.loadState(createNewGame(meta));
        this.startPlaying(true);
      },
    });
  }

  toMainMenu() {
    this.ui.tablet.close();
    this.hasSave = true;
    this.input.exitLock();
    this.showMainMenu();
    this.sdk.gameplayStop();
  }

  startPlaying(isNew) {
    this.ui.hideMainMenu();
    this.ui.showHud(true);
    this.input.setTouchVisible(true);
    this.started = true;
    this.paused = false;
    this.progress.ensureDaily();
    this.sdk.gameplayStart();
    this.onUiChanged(true);
    if (isNew || !this.state.meta.tutorialDone) {
      if (this.state.meta.milestone === 0) this.ui.showWelcome();
    }
    this.checkOffline();
    if (!this.state.meta.daily.loginClaimed) setTimeout(() => this.started && !this.ui.isBlocking() && this.ui.showLogin(), isNew ? 6000 : 800);
    this.save();
  }

  checkOffline() {
    const meta = this.state.meta;
    const minutes = (Date.now() - (meta.lastSeen || Date.now())) / 60000;
    const rent = this.economy.totalMallRentPerMin();
    if (minutes > 2 && rent > 0) {
      const amount = Math.round(rent * Math.min(minutes, 120) * 0.5);
      if (amount > 0) this.ui.showOffline(amount, Math.min(minutes, 120));
    }
    meta.lastSeen = Date.now();
  }

  loadState(state) {
    this.ui.tablet.close();
    this.ui.closeAllModals();
    for (const b of (this.state && this.state.boxes) || []) {
      const m = this.boxes.meshes.get(b.id);
      if (m) m.removeFromParent();
    }
    this.boxes.meshes.clear();
    this.state = state;
    this.player.held = null;
    while (this.player.holdAnchor.children.length) this.player.holdAnchor.remove(this.player.holdAnchor.children[0]);
    for (const co of this.checkout.list) this.checkout.resetCounter(co);
    this.setupWorld();
    this.day.closingWarned = false;
    this.day.hurried = false;
    this.day.ending = false;
  }

  prestige() {
    const tokens = this.progress.tokensForPrestige();
    if (!this.progress.canPrestige()) return;
    const meta = this.state.meta;
    meta.prestige.tokens += tokens;
    meta.prestige.total += tokens;
    meta.stats.prestiges++;
    this.loadState(createRunState(meta));
    this.save();
    this.audio.play('achievement');
    this.ui.banner('NEW FRANCHISE!', `+${tokens} Franchise Tokens — spend them in Tablet → Franchise`, [], 4500);
    this.sdk.happytime();
  }

  expandTo(stage) {
    const s = this.state;
    s.stage = stage;
    s.meta.best.stage = Math.max(s.meta.best.stage, stage);
    this.stat('expansions', 1);
    this.flushHeld();
    this.builder.build(stage);
    this.builder.setOpenSign(s.open, true);
    this.storeRenderer.markFixtures();
    this.boxes.relocateDock();
    this.mall.rebuild();
    this.rebuildNav();
    this.player.ensureFree();
    this.staff.replanAll();
    this.onFloorChanged();
    this.audio.play('levelup');
    this.ui.banner(`${STAGES[stage].name.toUpperCase()}!`, 'Your store has expanded!', [], 4000);
    this.sdk.happytime();
    this.save();
    this.bus.emit('changed');
  }

  flushHeld() {
    // held boxes stay held; nothing to do except keep references valid
  }

  stat(key, n) {
    const st = this.state.meta.stats;
    st[key] = (st[key] || 0) + n;
  }

  // ---------- UI / input coordination ----------
  onUiChanged(relock = false) {
    const blocking = this.ui.isBlocking();
    this.input.enabled = this.started && !blocking && !this.paused;
    if (blocking || !this.started) {
      this.input.releaseAll();
      this.input.exitLock();
    } else if (relock && !this.input.touch) {
      this.input.requestLock();
    }
  }

  setPaused(p) {
    this.paused = p;
    if (p) this.input.releaseAll();
    this.onUiChanged(false);
  }

  applySettings(qualityChanged = false) {
    this.audio.applyVolumes();
    this.world.setFov(this.settings.fov);
    if (qualityChanged) this.world.applyQuality();
    this.saveSettings();
  }

  saveSettings() {
    Save.saveSettings(this.settings);
  }

  async watchBoostAd() {
    if (this.economy.boostActive()) return;
    const now = performance.now();
    if ((this.boostCooldownUntil || 0) > now) return;
    this.setPaused(true);
    const ok = await this.sdk.rewardedAd();
    this.setPaused(false);
    this.onUiChanged(false);
    if (ok) {
      this.economy.boostUntil = performance.now() + 180000;
      this.boostCooldownUntil = performance.now() + 180000 + 300000;
      this.ui.toast('⚡ 2× income for 3 minutes!', 'money');
      this.audio.play('unlock');
    } else this.ui.toast('Ad not available right now — try again later', 'warn');
  }

  hardReset() {
    Save.clear();
    this.hasSave = false;
    this.loadState(createNewGame());
    this.ui.closeAllModals();
    this.toMainMenu();
    this.hasSave = false;
    this.showMainMenu();
  }

  // ---------- saving ----------
  save() {
    if (!this.state) return false;
    try {
      this.staff.flushCarried();
      const s = this.state;
      s.player = this.player.snapshot();
      s.meta.lastSeen = Date.now();
      s.version = SAVE_VERSION;
      const held = this.player.held;
      let copy = s;
      if (held) {
        // persist the carried box at the player's feet
        copy = { ...s, boxes: s.boxes.map((b) => (b === held ? { ...b, held: false, floor: this.player.floor, x: this.player.pos.x, z: this.player.pos.z, y: 0, spot: null } : b)) };
      }
      const clean = JSON.parse(JSON.stringify(copy, (k, v) => (k === 'claimedBy' || k === 'carrier' || k === 'reservedBy' || k === 'held' ? undefined : v)));
      this.saveOk = Save.save(clean);
      this.hasSave = this.saveOk || this.hasSave;
      return this.saveOk;
    } catch (err) {
      console.error('save failed', err);
      this.saveOk = false;
      return false;
    }
  }

  // ---------- tutorial arrow ----------
  createArrow() {
    const g = new THREE.Group();
    const mat = new THREE.MeshBasicMaterial({ color: 0xffd23f, depthTest: false, transparent: true });
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.45, 12), mat);
    cone.rotation.x = Math.PI;
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.45, 8), mat);
    shaft.position.y = 0.42;
    g.add(cone, shaft);
    g.renderOrder = 999;
    cone.renderOrder = shaft.renderOrder = 999;
    g.visible = false;
    this.world.scene.add(g);
    this.arrow = g;
  }

  updateArrow(dt) {
    const m = this.progress.currentMilestone();
    const a = this.arrow;
    a.visible = false;
    if (!m || !m.arrow || !this.started) return;
    let p = null;
    let floor = 0;
    const s = this.state;
    switch (m.arrow) {
      case 'dock': {
        if (this.player.held) break;
        const b = s.boxes.find((x) => !x.held && !x.carrier) || null;
        if (b) p = { x: b.x, y: b.y + 1.1, z: b.z };
        else if (s.orders.length) {
          const r = dockRect(s.stage);
          p = { x: (r.minX + r.maxX) / 2, y: 1.2, z: (r.minZ + r.maxZ) / 2 };
        }
        break;
      }
      case 'shelf': {
        const h = this.player.held;
        if (!h) break;
        const f = s.fixtures.find((fx) => fx.type === FIXTURES[fx.type].id && fx.levels.some((_, li) => this.store.canStock(fx, li, h.pid).ok));
        if (f) p = { x: f.x, y: 2.6, z: f.z };
        break;
      }
      case 'sign':
        if (this.builder.signMesh && !s.open) p = { x: this.builder.signMesh.position.x, y: 3.0, z: this.builder.signMesh.position.z - 0.3 };
        break;
      case 'checkout': {
        const co = this.checkout.list[0];
        if (co && co.queue.length) p = { x: co.x, y: 2.0, z: -3.6 };
        break;
      }
      case 'ghost': {
        const slot = this.store.emptySlots(0)[0];
        if (slot) {
          const acc = slotAccess(slot);
          p = { x: slot.x, y: 1.0, z: slot.z };
          void acc;
        }
        break;
      }
      default:
    }
    if (!p || this.player.floor !== floor) return;
    a.visible = true;
    a.position.set(p.x, floor * FLOOR_H + p.y + Math.sin(performance.now() / 250) * 0.15, p.z);
    a.rotation.y += dt * 2;
  }

  // ---------- main loop ----------
  loop(t) {
    requestAnimationFrame((tt) => this.loop(tt));
    let dt = (t - this.lastT) / 1000;
    this.lastT = t;
    if (!(dt > 0)) dt = 0.016;
    dt = Math.min(dt, 0.1);
    this.fpsAcc = (this.fpsAcc || 0) + dt;
    this.fpsN = (this.fpsN || 0) + 1;
    if (this.fpsAcc >= 1) {
      this.ui.setFps(Math.round(this.fpsN / this.fpsAcc));
      this.fpsAcc = 0;
      this.fpsN = 0;
    }
    try {
      if (this.started && !this.paused) this.update(dt);
      if (this.started) this.ui.thumbs.warmup();
      else if (!this.started) this.menuCamera(dt);
      this.ui.update(dt);
      this.storeRenderer.update();
    } catch (err) {
      this.errors++;
      if (this.errors < 20) console.error('[Game] update error', err);
    }
    this.render();
  }

  update(dt) {
    const s = this.state;
    s.meta.stats.playSeconds += dt;
    this.player.update(dt, this.input);
    this.interact.update(dt, this.input);
    this.day.update(dt);
    this.boxes.update(dt);
    this.customers.update(dt);
    this.checkout.update(dt);
    this.staff.update(dt);
    this.mall.update(dt);
    this.progress.update(dt);
    this.aisleSigns.update(dt);
    this.updateArrow(dt);
    // doors open when someone is near the entrance
    let near = this.player.floor === 0 && Math.abs(this.player.pos.x - 4) < 2.6 && Math.abs(this.player.pos.z) < 2.6;
    if (!near) for (const c of this.customers.list) if (c.floor === 0 && Math.abs(c.pos.x - 4) < 2.4 && Math.abs(c.pos.z) < 2.4) { near = true; break; }
    this.builder.updateDoors(dt, near);
    this.world.setDaylight(this.day.progress(), s.open);
    this.input.endFrame();
    this.autoSaveT = (this.autoSaveT || 0) + dt;
    if (this.autoSaveT > 20) {
      this.autoSaveT = 0;
      this.save();
    }
  }

  menuCamera(dt) {
    this.menuT = (this.menuT || 0) + dt * 0.08;
    const S = stageInfo(this.state.stage);
    const r = Math.max(26, S.W * 0.9);
    const cam = this.world.camera;
    cam.position.set(Math.sin(this.menuT) * r * 0.8 + 2, 8 + S.floors * 3, 16 + Math.cos(this.menuT) * 6);
    cam.lookAt(0, S.floors * 2, -S.D / 2);
    this.world.setDaylight(0.3, true);
  }

  render() {
    const r = this.world.renderer;
    r.autoClear = true;
    this.world.followSky(this.world.camera.position);
    r.render(this.world.scene, this.world.camera);
    if (this.started && this.player.held) {
      r.autoClear = false;
      r.clearDepth();
      r.render(this.world.overlay, this.world.camera);
      r.autoClear = true;
    }
  }

  debugInfo() {
    return {
      money: fmtMoney(this.state.money), level: this.state.level, stage: this.state.stage, customers: this.customers.count,
      fixtures: this.state.fixtures.length, boxes: this.state.boxes.length, staff: this.state.staff.length, calls: this.world.renderer.info.render.calls,
    };
  }
}

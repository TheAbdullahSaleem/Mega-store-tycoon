// What the player is looking at, the context prompt, and every player action
// (pick up / stock / scan / pay / build / clean / prices / elevator / mall).
import * as THREE from 'three';
import { PRODUCT_MAP } from '../data/products.js';
import { FIXTURES, STAGES } from '../data/gameData.js';
import { ELEVATOR, FLOOR_H } from '../world/layout.js';
import { fmtMoney } from '../core/util.js';

const REACH = 3.4;
const FLOOR_NAMES = ['Ground Floor', 'Department Store', 'Mall Plaza'];

export class Interaction {
  constructor(game) {
    this.game = game;
    this.ray = new THREE.Raycaster();
    this.ray.far = REACH;
    this.target = null;
    this.t = 0;
    this.repeatT = 0;
    this.center = new THREE.Vector2(0, 0);
  }

  get player() {
    return this.game.player;
  }

  onElevatorPad() {
    const g = this.game;
    if (STAGES[g.state.stage].floors < 2) return false;
    const p = this.player.pos;
    return Math.hypot(p.x - ELEVATOR.padX, p.z - ELEVATOR.padZ) < 1.25;
  }

  scan() {
    const g = this.game;
    const floor = this.player.floor;
    const list = [...g.storeRenderer.raycastTargets(), ...g.boxes.raycastTargets(floor), ...g.litter.raycastTargets(floor)];
    if (floor === 0) {
      list.push(...g.checkout.raycastTargets());
      if (g.builder.signMesh) list.push(g.builder.signMesh);
    }
    list.push(...g.mall.raycastTargets());
    this.ray.setFromCamera(this.center, g.world.camera);
    const hits = this.ray.intersectObjects(list, true);
    let t = null;
    for (const h of hits) {
      t = this.resolve(h);
      if (t) break;
    }
    if (!t && this.onElevatorPad()) {
      const floors = STAGES[g.state.stage].floors;
      const next = (floor + 1) % floors;
      t = { kind: 'elevator', next, label: `Elevator: go to ${FLOOR_NAMES[next]}`, key: 'E' };
    }
    this.target = t;
  }

  resolve(hit) {
    const g = this.game;
    let o = hit.object;
    const ud = o.userData;
    const held = this.player.held;
    if (ud.kind === 'fixture') {
      const r = g.storeRenderer.resolveFixtureHit(hit);
      if (!r) return null;
      const { fixture: f, level: li } = r;
      const lv = f.levels[li];
      const def = FIXTURES[f.type];
      const cap = g.store.capacity(f);
      const t = { kind: 'section', f, li };
      if (held) {
        const chk = g.store.canStock(f, li, held.pid);
        t.ok = chk.ok;
        t.label = chk.ok ? `Stock ${PRODUCT_MAP[held.pid].name}  (${lv.pid === held.pid ? lv.qty : 0}/${cap})` : chk.reason;
        t.key = chk.ok ? 'Hold' : null;
        t.color = chk.ok ? 0x5cff9d : 0xff6b6b;
      } else if (lv.pid) {
        const p = PRODUCT_MAP[lv.pid];
        t.label = `${p.name} • ${lv.qty}/${cap} • ${fmtMoney(g.economy.price(p.id))}  — set price`;
        t.key = 'E';
        t.color = 0x7cc7ff;
        if (g.store.isEmpty(f)) {
          t.alt = `Sell ${def.name} (+${fmtMoney(g.store.sellValue(f))})`;
        }
      } else {
        t.label = `Empty ${def.name} level — carry a box here to stock it`;
        t.color = 0xbbbbbb;
        if (g.store.isEmpty(f)) t.alt = `Sell ${def.name} (+${fmtMoney(g.store.sellValue(f))})`;
      }
      return t;
    }
    if (ud.kind === 'ghost') {
      if (held) return null;
      const slot = g.storeRenderer.resolveGhostHit(hit);
      if (!slot) return null;
      return { kind: 'ghost', slot, label: 'Build a fixture here', key: 'E' };
    }
    // walk up to find tagged parents (boxes, counter items)
    while (o && !o.userData.kind && o.parent) o = o.parent;
    const k = o && o.userData.kind;
    if (k === 'box') {
      const b = g.boxes.get(o.userData.boxId);
      if (!b) return null;
      const p = PRODUCT_MAP[b.pid];
      if (held) return { kind: 'boxFull', label: 'Hands full — drop your box first', key: null };
      return { kind: 'box', box: b, label: `Pick up ${p.name} ×${b.qty}`, key: 'E', alt: `Return box (+${fmtMoney(p.cost * b.qty * 0.5)})` };
    }
    if (k === 'counterItem') {
      const co = g.checkout.list[o.userData.co];
      if (!co) return null;
      return { kind: 'scan', co, item: o.userData.item, label: 'Scan items (hold)', key: 'Hold' };
    }
    if (k === 'pay') {
      const co = g.checkout.list[o.userData.co];
      if (!co) return null;
      return { kind: 'pay', co, label: `Accept ${o.userData.card ? 'card' : 'cash'} payment — ${fmtMoney(co.total)}`, key: 'E' };
    }
    if (k === 'litter') {
      const l = g.litter.byId(o.userData.litterId);
      if (!l) return null;
      return { kind: 'litter', litter: l, label: 'Clean up litter', key: 'E' };
    }
    if (k === 'sign') {
      return { kind: 'sign', label: g.state.open ? 'Close the store' : 'OPEN the store', key: 'E' };
    }
    if (k === 'unit') {
      const idx = o.userData.unit;
      const lease = g.state.mall[idx];
      return { kind: 'unit', idx, label: lease ? 'Manage shop unit' : 'Lease this shop unit', key: 'E' };
    }
    return null;
  }

  update(dt, input) {
    const g = this.game;
    this.t -= dt;
    if (this.t <= 0) {
      this.t = 1 / 30;
      this.scan();
    }
    const t = this.target;
    // highlight
    if (t && t.kind === 'section') g.storeRenderer.showHighlight(t.f, t.li, t.color);
    else g.storeRenderer.hideHighlight();
    g.ui.setPrompt(t);
    g.input.setAltVisible(!!(t && t.alt), '✖');

    if (input.dropPressed && this.player.held) this.dropHeld();
    if (input.altPressed && t && t.alt) this.alt(t);

    this.repeatT -= dt;
    if (input.usePressed) {
      this.repeatT = 0;
      this.use(t, true);
    } else if (input.useHeld && t && (t.kind === 'section' || t.kind === 'scan') && this.repeatT <= 0) {
      this.use(t, false);
    }
  }

  use(t, fresh) {
    const g = this.game;
    if (!t) return;
    switch (t.kind) {
      case 'section': {
        const held = this.player.held;
        if (held) {
          if (!t.ok) {
            if (fresh) {
              g.audio.play('error');
              g.ui.toast(t.label, 'error');
            }
            this.repeatT = 0.4;
            return;
          }
          this.repeatT = g.economy.stockInterval();
          if (g.store.stockOne(t.f, t.li, held.pid)) {
            held.qty--;
            g.audio.play('place');
            g.stat('itemsStocked', 1);
            g.progress.event('stock', 1);
            if (held.qty <= 0) {
              g.boxes.remove(held);
              this.player.held = null;
              g.audio.play('trash');
              g.ui.toast('Box empty — tossed in the recycling.');
            }
            this.scan();
          }
        } else if (fresh) {
          const lv = t.f.levels[t.li];
          if (lv.pid) g.ui.openPricePopup(lv.pid);
        }
        return;
      }
      case 'scan':
        this.repeatT = g.economy.scanInterval();
        if (fresh && t.item && !t.item.scanned) g.checkout.scanItem(t.co, t.item, true);
        else g.checkout.scanNext(t.co, true);
        this.scan();
        return;
      case 'pay':
        if (fresh) g.checkout.pay(t.co, true);
        this.scan();
        return;
      case 'box':
        if (!fresh || this.player.held) return;
        this.pickUp(t.box);
        return;
      case 'ghost':
        if (fresh) g.ui.openBuildPicker(t.slot);
        return;
      case 'litter':
        if (fresh) {
          g.litter.clean(t.litter, true);
          this.scan();
        }
        return;
      case 'sign':
        if (fresh) g.day.setOpen(!g.state.open);
        return;
      case 'elevator':
        if (fresh) this.rideElevator(t.next);
        return;
      case 'unit':
        if (fresh) g.ui.openUnitPanel(t.idx);
        return;
      default:
    }
  }

  alt(t) {
    const g = this.game;
    if (t.kind === 'section' && g.store.isEmpty(t.f)) {
      g.ui.confirm(`Sell this ${FIXTURES[t.f.type].name} for ${fmtMoney(g.store.sellValue(t.f))}?`, () => g.store.sellFixture(t.f));
    } else if (t.kind === 'box') {
      g.boxes.discard(t.box);
      this.scan();
    }
  }

  pickUp(b) {
    const g = this.game;
    if (b.carrier) return;
    if (b.reservedBy) {
      const w = g.staff.workers.get(b.reservedBy);
      if (w) {
        w.releaseJob();
        w.box = null;
        w.stop();
        w.state = 'idle';
      }
      b.reservedBy = null;
    }
    g.boxes.detachFromDock(b);
    b.held = true;
    this.player.held = b;
    const m = g.boxes.meshes.get(b.id);
    if (m) {
      this.player.holdAnchor.add(m);
      m.position.set(0, 0, 0);
      m.rotation.set(0, 0, 0);
      m.scale.setScalar(0.75);
      m.visible = true;
    }
    g.audio.play('pickup');
    g.stat('boxesPicked', 1);
    this.scan();
  }

  dropHeld() {
    const g = this.game;
    const b = this.player.held;
    if (!b) return;
    const fp = this.player.forwardPoint(0.8);
    // only drop where the player could stand
    const rects = g.colliders[this.player.floor] || [];
    const blocked = rects.some((r) => fp.x > r.minX - 0.25 && fp.x < r.maxX + 0.25 && fp.z > r.minZ - 0.25 && fp.z < r.maxZ + 0.25);
    const pos = blocked ? { x: this.player.pos.x, z: this.player.pos.z } : fp;
    b.held = false;
    b.floor = this.player.floor;
    b.x = pos.x;
    b.z = pos.z;
    b.y = 0;
    b.rotY = this.player.yaw;
    b.spot = null;
    const m = g.boxes.meshes.get(b.id);
    if (m) {
      m.scale.setScalar(1);
      g.boxes.group.add(m);
    }
    g.boxes.syncMesh(b);
    this.player.held = null;
    g.audio.play('drop');
  }

  rideElevator(next) {
    const g = this.game;
    g.audio.play('elevator');
    g.ui.fade(() => {
      this.player.setFloor(next, ELEVATOR.padX - 0.9, ELEVATOR.padZ);
      this.player.yaw = Math.PI / 2;
      g.ui.toast(`🛗 ${FLOOR_NAMES[next]}`);
    });
  }

  floorY() {
    return this.player.floor * FLOOR_H;
  }
}

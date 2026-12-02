// Mall plaza (3rd floor): leasable shop units that pay passive rent and boost store traffic,
// plus ambient mall visitors for atmosphere.
import * as THREE from 'three';
import { MALL_TENANTS, MALL_TENANT_MAP, MALL_MAX_LEVEL, STAGES } from '../data/gameData.js';
import { MALL_UNITS, MALL_UNIT_SIZE, FLOOR_H } from '../world/layout.js';
import { mergeParts } from '../world/Meshes.js';
import { signTexture } from '../world/Textures.js';
import { Agent } from './Agent.js';
import { createHumanoid, SKIN_TONES, HAIR_COLORS, SHIRT_COLORS, PANTS_COLORS } from '../world/Meshes.js';
import { fmtMoney, pick, rand } from '../core/util.js';

export class MallSystem {
  constructor(game) {
    this.game = game;
    this.group = new THREE.Group();
    game.world.scene.add(this.group);
    this.units = [];
    this.visitors = [];
    this.rentAcc = 0;
    this.rentToastT = 0;
    this.mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.08 });
  }
  get s() {
    return this.game.state;
  }

  available() {
    return STAGES[this.s.stage].mallUnits || 0;
  }

  unitCost(tenantId) {
    return MALL_TENANT_MAP[tenantId].cost;
  }
  upgradeCost(idx) {
    const u = this.s.mall[idx];
    return Math.round(MALL_TENANT_MAP[u.tenant].cost * 0.6 * Math.pow(1.8, u.level - 1));
  }
  freeTenants() {
    const used = new Set(Object.values(this.s.mall).map((u) => u.tenant));
    return MALL_TENANTS.filter((t) => !used.has(t.id));
  }

  lease(idx, tenantId) {
    if (idx >= this.available() || this.s.mall[idx]) return false;
    const t = MALL_TENANT_MAP[tenantId];
    if (!t || !this.freeTenants().includes(t)) return false;
    if (!this.game.economy.spend(t.cost, t.name)) return false;
    this.s.mall[idx] = { tenant: tenantId, level: 1 };
    this.game.audio.play('build');
    this.game.ui.toast(`${t.icon} ${t.name} opened in your mall!`, 'success');
    this.game.sdk.happytime();
    this.rebuild();
    this.game.bus.emit('changed');
    return true;
  }

  upgrade(idx) {
    const u = this.s.mall[idx];
    if (!u || u.level >= MALL_MAX_LEVEL) return false;
    if (!this.game.economy.spend(this.upgradeCost(idx), 'unit upgrade')) return false;
    u.level++;
    this.game.audio.play('buy');
    this.game.ui.toast(`${MALL_TENANT_MAP[u.tenant].name} upgraded to Lv ${u.level}`, 'success');
    this.rebuild();
    this.game.bus.emit('changed');
    return true;
  }

  clear() {
    while (this.group.children.length) {
      const c = this.group.children[0];
      c.removeFromParent();
      c.traverse((o) => {
        if (o.geometry && o.userData.own) o.geometry.dispose();
        if (o.material && o.userData.ownMat) {
          if (o.material.map) o.material.map.dispose();
          o.material.dispose();
        }
      });
    }
    this.units = [];
  }

  rebuild() {
    this.clear();
    const n = this.available();
    if (!n || STAGES[this.s.stage].floors < 3) return;
    for (let i = 0; i < MALL_UNITS.length; i++) this.buildUnit(i, i < n);
    this.syncVisibility();
  }

  buildUnit(i, available) {
    const u = MALL_UNITS[i];
    const lease = this.s.mall[i];
    const t = lease ? MALL_TENANT_MAP[lease.tenant] : null;
    const W = MALL_UNIT_SIZE.w;
    const D = MALL_UNIT_SIZE.d;
    const H = 4.4;
    const g = new THREE.Group();
    g.position.set(u.x, 2 * FLOOR_H, u.z);
    g.rotation.y = u.rot;
    const col = t ? t.color : 0x9aa3ab;
    const fz = D / 2;
    const parts = [
      { w: W, h: H, d: 0.2, x: 0, y: H / 2, z: -D / 2, c: t ? col : 0xcfd4da },
      { w: 0.2, h: H, d: D, x: -W / 2, y: H / 2, z: 0, c: 0xe8e4dc },
      { w: 0.2, h: H, d: D, x: W / 2, y: H / 2, z: 0, c: 0xe8e4dc },
      { w: W, h: 0.02, d: D, x: 0, y: 0.02, z: 0, c: t ? 0xf2efe8 : 0xb9bec4 },
      { w: (W - 3) / 2, h: 3.2, d: 0.25, x: -(W / 2 - (W - 3) / 4), y: 1.6, z: fz, c: 0x39424e },
      { w: (W - 3) / 2, h: 3.2, d: 0.25, x: W / 2 - (W - 3) / 4, y: 1.6, z: fz, c: 0x39424e },
      { w: W, h: H - 3.2, d: 0.3, x: 0, y: 3.2 + (H - 3.2) / 2, z: fz, c: col },
    ];
    if (t) {
      // simple interior: counter, display shelves, decor
      parts.push({ w: 2.2, h: 1.0, d: 0.7, x: 0, y: 0.5, z: -D / 2 + 1.4, c: 0xf5f5f5 });
      parts.push({ w: 2.3, h: 0.06, d: 0.8, x: 0, y: 1.03, z: -D / 2 + 1.4, c: col });
      parts.push({ w: 0.6, h: 2.0, d: 1.6, x: -W / 2 + 0.5, y: 1.0, z: 0, c: col });
      parts.push({ w: 0.6, h: 2.0, d: 1.6, x: W / 2 - 0.5, y: 1.0, z: 0, c: col });
      for (let k = 0; k < lease.level; k++) {
        parts.push({ geo: new THREE.IcosahedronGeometry(0.35, 0), x: -1.8 + k * 0.9, y: 2.6, z: -D / 2 + 0.3, c: 0xffd23f });
      }
    } else {
      parts.push({ w: 3.0, h: 3.1, d: 0.08, x: 0, y: 1.55, z: fz - 0.05, c: available ? 0xaab2ba : 0x6b737b });
      for (let y = 0.2; y < 3.1; y += 0.25) parts.push({ w: 3.0, h: 0.03, d: 0.1, x: 0, y, z: fz - 0.04, c: 0x8d959d });
    }
    const m = new THREE.Mesh(mergeParts(parts), this.mat);
    m.userData.own = true;
    m.castShadow = m.receiveShadow = true;
    g.add(m);
    const label = t ? t.name : available ? 'FOR LEASE' : 'COMING SOON';
    const sub = t ? `Lv ${lease.level} • ${fmtMoney(this.game.economy.mallRentPerMin(lease))}/min` : available ? 'Press E to lease' : 'Expand to Mega Mall';
    const tex = signTexture(label, { bg: t ? '#' + col.toString(16).padStart(6, '0') : '#2b2f36', fg: '#fff', w: 768, h: 192, font: 'bold 96px', sub, icon: t ? t.icon : '' });
    const signMat = new THREE.MeshBasicMaterial({ map: tex });
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(W * 0.85, 1.0), signMat);
    sign.userData.own = true;
    sign.userData.ownMat = true;
    sign.position.set(0, 3.8, fz + 0.17);
    g.add(sign);
    const hit = new THREE.Mesh(new THREE.BoxGeometry(W, H, 0.4), new THREE.MeshBasicMaterial());
    hit.userData.own = true;
    hit.visible = false;
    hit.position.set(0, H / 2, fz);
    hit.userData.kind = 'unit';
    hit.userData.unit = i;
    g.add(hit);
    this.group.add(g);
    this.units[i] = { group: g, hit, available };
  }

  raycastTargets() {
    if (this.game.player.floor !== 2) return [];
    return this.units.filter((u) => u && u.available).map((u) => u.hit);
  }

  syncVisibility() {
    this.group.visible = this.game.player.floor === 2;
    for (const v of this.visitors) v.syncModel();
  }

  update(dt) {
    const rent = this.game.economy.totalMallRentPerMin();
    if (rent > 0) {
      const amt = (rent / 60) * dt;
      this.game.economy.earn(amt);
      this.s.today.revenue += amt;
      this.s.run.revenue += amt;
      this.game.stat('revenue', amt);
      this.rentAcc += amt;
      this.rentToastT += dt;
      if (this.rentToastT > 45) {
        this.game.ui.toast(`🏬 Mall rent collected: +${fmtMoney(this.rentAcc)}`, 'money');
        this.rentAcc = 0;
        this.rentToastT = 0;
      }
    }
    // ambient visitors
    const want = STAGES[this.s.stage].floors >= 3 ? Math.min(18, 4 + Object.keys(this.s.mall).length * 2) : 0;
    while (this.visitors.length < want) this.spawnVisitor();
    while (this.visitors.length > want) this.visitors.pop().dispose();
    for (const v of this.visitors) {
      v.updateMovement(dt);
      if (!v.moving && !v.inElevator) {
        v.wait = (v.wait ?? rand(1, 4)) - dt;
        if (v.wait <= 0) {
          v.wait = rand(2, 6);
          this.wanderVisitor(v);
        }
      }
    }
  }

  spawnVisitor() {
    const v = new Agent(this.game, createHumanoid({ shirt: pick(SHIRT_COLORS), pants: pick(PANTS_COLORS), skin: pick(SKIN_TONES), hair: pick(HAIR_COLORS), scale: rand(0.9, 1.05) }));
    v.speed = rand(1.0, 1.4);
    v.place(2, rand(-8, 8), rand(-20, -6));
    this.visitors.push(v);
    this.wanderVisitor(v);
  }

  wanderVisitor(v) {
    const spots = [[-10, -19], [10, -19], [-10, -8], [10, -9], [0, -20], [-12, -12], [12, -12], [0, -6], [5, -9], [-5, -5]];
    const [x, z] = pick(spots);
    v.goTo(2, x + rand(-1.5, 1.5), z + rand(-1, 1), null);
  }

  clearVisitors() {
    for (const v of this.visitors) v.dispose();
    this.visitors = [];
  }
}

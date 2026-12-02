// Litter & spills dropped by customers. Lowers satisfaction until cleaned by the player or cleaners.
import * as THREE from 'three';
import { FLOOR_H } from '../world/layout.js';

const PAPER = new THREE.IcosahedronGeometry(0.08, 0);
const SPILL = new THREE.CylinderGeometry(0.32, 0.32, 0.008, 16);
const paperMat = new THREE.MeshStandardMaterial({ color: 0xf4f1e8, roughness: 0.9 });
const spillMat = new THREE.MeshStandardMaterial({ color: 0xb36a22, transparent: true, opacity: 0.8, roughness: 0.05, metalness: 0.1 });

export class LitterSystem {
  constructor(game) {
    this.game = game;
    this.group = new THREE.Group();
    game.world.scene.add(this.group);
    this.meshes = new Map();
  }
  get s() {
    return this.game.state;
  }

  spawn(floor, x, z) {
    if (this.s.litter.length >= 30) return;
    const l = { id: this.s.nextId++, floor, x, z, kind: Math.random() < 0.6 ? 0 : 1 };
    this.s.litter.push(l);
    this.makeMesh(l);
  }

  makeMesh(l) {
    const m = new THREE.Mesh(l.kind ? SPILL : PAPER, l.kind ? spillMat : paperMat);
    m.position.set(l.x, l.floor * FLOOR_H + (l.kind ? 0.01 : 0.05), l.z);
    m.rotation.set(Math.random(), Math.random() * 6, Math.random());
    if (l.kind) m.rotation.set(0, 0, 0);
    m.scale.set(1, 1, 1);
    m.userData.kind = 'litter';
    m.userData.litterId = l.id;
    m.visible = l.floor === this.game.player.floor;
    this.meshes.set(l.id, m);
    this.group.add(m);
  }

  rebuild() {
    for (const m of this.meshes.values()) m.removeFromParent();
    this.meshes.clear();
    for (const l of this.s.litter) this.makeMesh(l);
  }

  syncVisibility() {
    for (const l of this.s.litter) {
      const m = this.meshes.get(l.id);
      if (m) m.visible = l.floor === this.game.player.floor;
    }
  }

  nearby(floor, x, z, r) {
    return this.s.litter.filter((l) => l.floor === floor && Math.hypot(l.x - x, l.z - z) < r);
  }

  closestUnclaimed(floor, x, z) {
    let best = null;
    let bd = Infinity;
    for (const l of this.s.litter) {
      if (l.claimedBy) {
        if (this.game.staff.workers.has(l.claimedBy)) continue;
        l.claimedBy = null;
      }
      const d = Math.hypot(l.x - x, l.z - z) + (l.floor !== floor ? 40 : 0);
      if (d < bd) {
        bd = d;
        best = l;
      }
    }
    return best;
  }

  byId(id) {
    return this.s.litter.find((l) => l.id === id) || null;
  }

  clean(l, byPlayer) {
    const i = this.s.litter.indexOf(l);
    if (i < 0) return;
    this.s.litter.splice(i, 1);
    const m = this.meshes.get(l.id);
    if (m) m.removeFromParent();
    this.meshes.delete(l.id);
    this.game.stat('litterCleaned', 1);
    this.game.progress.event('clean', 1);
    if (byPlayer) {
      this.game.audio.play('clean');
      this.game.economy.earn(1);
    }
  }

  raycastTargets(floor) {
    const out = [];
    for (const l of this.s.litter) if (l.floor === floor) {
      const m = this.meshes.get(l.id);
      if (m) out.push(m);
    }
    return out;
  }
}

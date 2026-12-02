// First-person player controller: movement, collision, look, held box (rendered in an overlay pass).
import * as THREE from 'three';
import { FLOOR_H } from '../world/layout.js';
import { clamp } from '../core/util.js';

const EYE = 1.65;
const R = 0.32;

export class Player {
  constructor(game) {
    this.game = game;
    this.pos = new THREE.Vector3(4, 0, -2.5);
    this.yaw = 0;
    this.pitch = 0;
    this.floor = 0;
    this.held = null;
    this.bob = 0;
    this.stepT = 0;
    this.holdGroup = new THREE.Group();
    game.world.overlay.add(this.holdGroup);
    this.holdAnchor = new THREE.Object3D();
    this.holdAnchor.position.set(0.05, -0.42, -0.72);
    this.holdAnchor.rotation.set(0.12, -0.25, 0);
    this.holdGroup.add(this.holdAnchor);
  }

  load(p) {
    this.pos.set(p.x, 0, p.z);
    this.yaw = p.yaw;
    this.pitch = p.pitch || 0;
    this.floor = p.floor || 0;
    this.ensureFree();
  }

  snapshot() {
    return { x: this.pos.x, z: this.pos.z, yaw: this.yaw, pitch: this.pitch, floor: this.floor };
  }

  setFloor(f, x, z) {
    this.floor = f;
    if (x !== undefined) {
      this.pos.x = x;
      this.pos.z = z;
    }
    this.game.onFloorChanged();
  }

  // Push the player out of any collider they spawned inside (e.g. after building or loading).
  ensureFree() {
    for (let i = 0; i < 4; i++) this.resolve();
  }

  resolve() {
    const rects = this.game.colliders[this.floor] || [];
    const p = this.pos;
    for (const r of rects) {
      const cx = clamp(p.x, r.minX, r.maxX);
      const cz = clamp(p.z, r.minZ, r.maxZ);
      let dx = p.x - cx;
      let dz = p.z - cz;
      const d2 = dx * dx + dz * dz;
      if (d2 >= R * R) continue;
      if (d2 > 1e-8) {
        const d = Math.sqrt(d2);
        p.x += (dx / d) * (R - d);
        p.z += (dz / d) * (R - d);
      } else {
        // center inside rect: push along shortest axis
        const left = p.x - r.minX;
        const right = r.maxX - p.x;
        const back = p.z - r.minZ;
        const front = r.maxZ - p.z;
        const m = Math.min(left, right, back, front);
        if (m === left) p.x = r.minX - R;
        else if (m === right) p.x = r.maxX + R;
        else if (m === back) p.z = r.minZ - R;
        else p.z = r.maxZ + R;
      }
    }
    if (this.floor === 0) {
      p.x = clamp(p.x, -34, 34);
      p.z = clamp(p.z, -40, 28);
    }
  }

  update(dt, input) {
    const s = this.game.settings;
    const sens = 0.0022 * (s.sensitivity || 1);
    this.yaw -= input.lookDX * sens;
    this.pitch -= input.lookDY * sens * (s.invertY ? -1 : 1);
    this.pitch = clamp(this.pitch, -1.45, 1.45);

    const mv = input.move();
    const speed = this.game.economy.walkSpeed() * (mv.sprint ? 1.45 : 1);
    const fx = -Math.sin(this.yaw);
    const fz = -Math.cos(this.yaw);
    const rx = Math.cos(this.yaw);
    const rz = -Math.sin(this.yaw);
    const vx = (fx * mv.z + rx * mv.x) * speed;
    const vz = (fz * mv.z + rz * mv.x) * speed;
    const moving = Math.abs(vx) + Math.abs(vz) > 0.01;
    // sub-step to avoid tunneling
    const steps = Math.max(1, Math.ceil((Math.hypot(vx, vz) * dt) / 0.15));
    for (let i = 0; i < steps; i++) {
      this.pos.x += (vx * dt) / steps;
      this.pos.z += (vz * dt) / steps;
      this.resolve();
    }
    if (moving) {
      this.bob += dt * speed * 2.2;
      this.stepT -= dt * speed;
      if (this.stepT <= 0) {
        this.stepT = 2.2;
        this.game.audio.play('step');
      }
    } else this.bob *= 0.9;
    this.applyCamera(moving);
  }

  applyCamera(moving = false) {
    const cam = this.game.world.camera;
    const bobOn = this.game.settings.headBob !== false;
    const by = bobOn && moving ? Math.sin(this.bob) * 0.035 : 0;
    cam.position.set(this.pos.x, this.floor * FLOOR_H + EYE + by, this.pos.z);
    cam.rotation.set(this.pitch, this.yaw, 0, 'YXZ');
    cam.updateMatrixWorld();
    this.holdGroup.position.copy(cam.position);
    this.holdGroup.quaternion.copy(cam.quaternion);
    if (this.held) {
      const t = performance.now() / 1000;
      this.holdAnchor.position.y = -0.42 + (moving ? Math.sin(this.bob) * 0.012 : Math.sin(t * 2) * 0.004);
    }
  }

  forwardPoint(dist) {
    return { x: this.pos.x - Math.sin(this.yaw) * dist, z: this.pos.z - Math.cos(this.yaw) * dist };
  }
}

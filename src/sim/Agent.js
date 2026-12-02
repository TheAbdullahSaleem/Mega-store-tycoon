// Shared walking/path-following/elevator logic for customers and employees.
import * as THREE from 'three';
import { ELEVATOR, FLOOR_H } from '../world/layout.js';
import { emojiTexture } from '../world/Textures.js';

export class Agent {
  constructor(game, model) {
    this.game = game;
    this.model = model; // from createHumanoid
    this.floor = 0;
    this.pos = new THREE.Vector3();
    this.yaw = 0;
    this.targetYaw = null;
    this.path = null;
    this.pi = 0;
    this.speed = 1.4;
    this.walkPhase = Math.random() * 6;
    this.moving = false;
    this.travel = null;
    this.elevT = 0;
    this.inElevator = false;
    this.bubble = null;
    this.bubbleT = 0;
    this.carryPose = false;
    this.removed = false;
    game.world.scene.add(model.group);
  }

  place(floor, x, z) {
    this.floor = floor;
    this.pos.set(x, 0, z);
    this.syncModel();
  }

  // Walk to (floor, x, z). Uses the elevator when the floor differs. cb() on arrival.
  goTo(floor, x, z, cb) {
    this.travel = { floor, x, z, cb };
    this._plan();
  }

  stop() {
    this.travel = null;
    this.path = null;
    this.moving = false;
  }

  replan() {
    if (this.travel && !this.inElevator) this._plan();
  }

  _plan() {
    const t = this.travel;
    if (!t) return;
    if (t.floor !== this.floor) {
      this._pathTo(ELEVATOR.padX, ELEVATOR.padZ, () => {
        this.inElevator = true;
        this.elevT = 1.2;
        this.path = null;
      });
    } else {
      this._pathTo(t.x, t.z, () => {
        const cb = t.cb;
        if (this.travel === t) this.travel = null;
        if (cb) cb();
      });
    }
  }

  _pathTo(x, z, onArrive) {
    const p = this.game.nav.findPath(this.floor, this.pos.x, this.pos.z, x, z);
    this.onArrive = onArrive;
    if (!p || !p.length) {
      // No route (should be rare): snap to target so the simulation can never deadlock.
      this.pos.x = x;
      this.pos.z = z;
      this.path = null;
      this.moving = false;
      const cb = this.onArrive;
      this.onArrive = null;
      if (cb) cb();
      return;
    }
    this.path = p;
    this.pi = 0;
    this.moving = true;
  }

  faceTo(x, z) {
    this.targetYaw = Math.atan2(x - this.pos.x, z - this.pos.z);
  }

  showBubble(emoji, time = 2.2) {
    if (!this.bubble) {
      this.bubble = new THREE.Sprite(new THREE.SpriteMaterial({ map: emojiTexture(emoji), depthWrite: false }));
      this.bubble.scale.set(0.5, 0.5, 0.5);
      this.bubble.position.set(0, 2.15, 0);
      this.model.group.add(this.bubble);
    } else {
      this.bubble.material.map = emojiTexture(emoji);
    }
    this.bubble.visible = true;
    this.bubbleT = time;
  }

  updateMovement(dt) {
    if (this.inElevator) {
      this.elevT -= dt;
      if (this.elevT <= 0) {
        this.inElevator = false;
        const t = this.travel;
        this.floor = t ? t.floor : this.floor;
        this.pos.set(ELEVATOR.padX - 0.6, 0, ELEVATOR.padZ + (Math.random() - 0.5));
        this._plan();
      }
      this.syncModel();
      return;
    }
    if (this.moving && this.path) {
      let step = this.speed * dt;
      while (step > 0 && this.path) {
        const wp = this.path[this.pi];
        const dx = wp.x - this.pos.x;
        const dz = wp.z - this.pos.z;
        const d = Math.hypot(dx, dz);
        if (d < 1e-4 || d <= step) {
          this.pos.x = wp.x;
          this.pos.z = wp.z;
          step -= d;
          this.pi++;
          if (this.pi >= this.path.length) {
            this.path = null;
            this.moving = false;
            const cb = this.onArrive;
            this.onArrive = null;
            if (cb) cb();
            break;
          }
        } else {
          this.pos.x += (dx / d) * step;
          this.pos.z += (dz / d) * step;
          this.targetYaw = Math.atan2(dx, dz);
          step = 0;
        }
      }
    }
    // turn smoothly
    if (this.targetYaw !== null) {
      let diff = this.targetYaw - this.yaw;
      diff = Math.atan2(Math.sin(diff), Math.cos(diff));
      this.yaw += diff * Math.min(1, dt * 10);
    }
    // limb animation
    const m = this.model;
    if (this.moving) {
      this.walkPhase += dt * this.speed * 5.5;
      const a = Math.sin(this.walkPhase) * 0.55;
      m.legL.rotation.x = a;
      m.legR.rotation.x = -a;
      if (!this.carryPose) {
        m.armL.rotation.x = -a * 0.7;
        m.armR.rotation.x = a * 0.7;
      }
    } else {
      m.legL.rotation.x *= 0.8;
      m.legR.rotation.x *= 0.8;
      if (!this.carryPose) {
        m.armL.rotation.x *= 0.8;
        m.armR.rotation.x *= 0.8;
      }
    }
    if (this.carryPose) {
      m.armL.rotation.x = -1.25;
      m.armR.rotation.x = -1.25;
    }
    if (this.bubble && this.bubble.visible) {
      this.bubbleT -= dt;
      if (this.bubbleT <= 0) this.bubble.visible = false;
    }
    this.syncModel();
  }

  syncModel() {
    const g = this.model.group;
    g.position.set(this.pos.x, this.floor * FLOOR_H + (this.moving ? Math.abs(Math.sin(this.walkPhase)) * 0.03 : 0), this.pos.z);
    g.rotation.y = this.yaw;
    g.visible = !this.inElevator && !this.removed && this.floor === this.game.player.floor;
  }

  dispose() {
    this.removed = true;
    this.model.group.removeFromParent();
    if (this.bubble) this.bubble.material.dispose();
  }
}

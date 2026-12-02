// Unified input: keyboard + mouse (pointer lock) on desktop, virtual joystick + touch-look on mobile.
export class Input {
  constructor(canvas, uiRoot) {
    this.canvas = canvas;
    this.uiRoot = uiRoot;
    this.keys = new Set();
    this.lookDX = 0;
    this.lookDY = 0;
    this.use = false;
    this.usePressed = false;
    this.dropPressed = false;
    this.altPressed = false;
    this.enabled = false;
    this.locked = false;
    this.joy = { x: 0, y: 0, id: null, cx: 0, cy: 0 };
    this.lookTouch = null;
    this.touch = matchMedia('(pointer: coarse)').matches || ('ontouchstart' in window && navigator.maxTouchPoints > 0);
    this.handlers = { tablet: null, pause: null, escape: null, lockLost: null, firstGesture: null };
    this.mouseUse = false;
    this.keyUse = false;
    this.touchUse = false;
    this._bind();
    if (this.touch) this._buildTouch();
  }

  on(name, fn) {
    this.handlers[name] = fn;
  }

  _gesture() {
    if (this.handlers.firstGesture) this.handlers.firstGesture();
  }

  _bind() {
    const blockKeys = new Set(['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab']);
    window.addEventListener('keydown', (e) => {
      this._gesture();
      const typing = e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA');
      if (blockKeys.has(e.code) && !typing) e.preventDefault();
      if (typing) return;
      if (e.code === 'Tab') {
        if (!e.repeat && this.handlers.tablet) this.handlers.tablet();
        return;
      }
      if (e.code === 'Escape' || e.code === 'KeyP') {
        if (!e.repeat && this.handlers.escape) this.handlers.escape(e.code);
        return;
      }
      if (!this.enabled) return;
      this.keys.add(e.code);
      if (e.repeat) return;
      if (e.code === 'KeyE' || e.code === 'Space') {
        this.keyUse = true;
        this.usePressed = true;
      }
      if (e.code === 'KeyG' || e.code === 'KeyQ') this.dropPressed = true;
      if (e.code === 'KeyX') this.altPressed = true;
    });
    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
      if (e.code === 'KeyE' || e.code === 'Space') this.keyUse = false;
    });
    window.addEventListener('blur', () => {
      this.keys.clear();
      this.keyUse = this.mouseUse = this.touchUse = false;
    });

    this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    this.canvas.addEventListener('mousedown', (e) => {
      this._gesture();
      if (this.touch) return;
      if (!this.locked) {
        if (this.enabled) this.requestLock();
        return;
      }
      if (!this.enabled) return;
      if (e.button === 0) {
        this.mouseUse = true;
        this.usePressed = true;
      } else if (e.button === 2) this.dropPressed = true;
    });
    window.addEventListener('mouseup', (e) => {
      if (e.button === 0) this.mouseUse = false;
    });
    window.addEventListener('mousemove', (e) => {
      if (!this.locked || !this.enabled) return;
      // Clamp spikes some browsers produce on pointer-lock transitions.
      const dx = Math.max(-200, Math.min(200, e.movementX || 0));
      const dy = Math.max(-200, Math.min(200, e.movementY || 0));
      this.lookDX += dx;
      this.lookDY += dy;
    });
    document.addEventListener('pointerlockchange', () => {
      const was = this.locked;
      this.locked = document.pointerLockElement === this.canvas;
      if (was && !this.locked) {
        this.mouseUse = false;
        if (this.handlers.lockLost) this.handlers.lockLost();
      }
    });
  }

  requestLock() {
    if (this.touch) return;
    try {
      const p = this.canvas.requestPointerLock({ unadjustedMovement: false });
      if (p && p.catch) p.catch(() => {});
    } catch {
      /* not supported */
    }
  }

  exitLock() {
    if (document.pointerLockElement) document.exitPointerLock();
  }

  get useHeld() {
    return this.mouseUse || this.keyUse || this.touchUse;
  }

  move() {
    let x = 0;
    let z = 0;
    if (this.enabled) {
      if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) z += 1;
      if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) z -= 1;
      if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) x -= 1;
      if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) x += 1;
      x += this.joy.x;
      z += -this.joy.y;
    }
    const len = Math.hypot(x, z);
    if (len > 1) {
      x /= len;
      z /= len;
    }
    return { x, z, sprint: this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || Math.hypot(this.joy.x, this.joy.y) > 0.95 };
  }

  endFrame() {
    this.lookDX = 0;
    this.lookDY = 0;
    this.usePressed = false;
    this.dropPressed = false;
    this.altPressed = false;
  }

  releaseAll() {
    this.keys.clear();
    this.keyUse = this.mouseUse = this.touchUse = false;
    this.joy.x = this.joy.y = 0;
    this.joy.id = null;
    this.lookTouch = null;
    if (this.knob) this.knob.style.transform = 'translate(-50%,-50%)';
    this.endFrame();
  }

  // ---------- Touch controls ----------
  _buildTouch() {
    const wrap = document.createElement('div');
    wrap.id = 'touch-controls';
    wrap.innerHTML = `
      <div class="joy-zone"><div class="joy-base"><div class="joy-knob"></div></div></div>
      <div class="touch-btns">
        <button class="tbtn tbtn-alt hidden" data-t="alt">Sell</button>
        <button class="tbtn tbtn-drop" data-t="drop">Drop</button>
        <button class="tbtn tbtn-use" data-t="use">Use</button>
      </div>`;
    this.uiRoot.appendChild(wrap);
    this.touchWrap = wrap;
    this.joyZone = wrap.querySelector('.joy-zone');
    this.joyBase = wrap.querySelector('.joy-base');
    this.knob = wrap.querySelector('.joy-knob');
    this.altBtn = wrap.querySelector('.tbtn-alt');
    this.useBtn = wrap.querySelector('.tbtn-use');

    const joyStart = (e) => {
      this._gesture();
      e.preventDefault();
      const t = e.changedTouches[0];
      this.joy.id = t.identifier;
      const r = this.joyBase.getBoundingClientRect();
      this.joy.cx = r.left + r.width / 2;
      this.joy.cy = r.top + r.height / 2;
      joyMove(e);
    };
    const joyMove = (e) => {
      for (const t of e.changedTouches) {
        if (t.identifier !== this.joy.id) continue;
        e.preventDefault();
        let dx = (t.clientX - this.joy.cx) / 50;
        let dy = (t.clientY - this.joy.cy) / 50;
        const l = Math.hypot(dx, dy);
        if (l > 1) {
          dx /= l;
          dy /= l;
        }
        this.joy.x = this.enabled ? dx : 0;
        this.joy.y = this.enabled ? dy : 0;
        this.knob.style.transform = `translate(calc(-50% + ${dx * 40}px), calc(-50% + ${dy * 40}px))`;
      }
    };
    const joyEnd = (e) => {
      for (const t of e.changedTouches) {
        if (t.identifier !== this.joy.id) continue;
        this.joy.id = null;
        this.joy.x = this.joy.y = 0;
        this.knob.style.transform = 'translate(-50%,-50%)';
      }
    };
    this.joyZone.addEventListener('touchstart', joyStart, { passive: false });
    this.joyZone.addEventListener('touchmove', joyMove, { passive: false });
    this.joyZone.addEventListener('touchend', joyEnd);
    this.joyZone.addEventListener('touchcancel', joyEnd);

    // Look: drag anywhere on the canvas.
    this.canvas.addEventListener('touchstart', (e) => {
      this._gesture();
      if (this.lookTouch === null && e.changedTouches.length) {
        const t = e.changedTouches[0];
        this.lookTouch = { id: t.identifier, x: t.clientX, y: t.clientY, sx: t.clientX, sy: t.clientY, time: performance.now() };
      }
    }, { passive: true });
    this.canvas.addEventListener('touchmove', (e) => {
      for (const t of e.changedTouches) {
        if (!this.lookTouch || t.identifier !== this.lookTouch.id) continue;
        if (this.enabled) {
          this.lookDX += (t.clientX - this.lookTouch.x) * 2.2;
          this.lookDY += (t.clientY - this.lookTouch.y) * 2.2;
        }
        this.lookTouch.x = t.clientX;
        this.lookTouch.y = t.clientY;
      }
      e.preventDefault();
    }, { passive: false });
    const lookEnd = (e) => {
      for (const t of e.changedTouches) {
        if (!this.lookTouch || t.identifier !== this.lookTouch.id) continue;
        this.lookTouch = null;
      }
    };
    this.canvas.addEventListener('touchend', lookEnd);
    this.canvas.addEventListener('touchcancel', lookEnd);

    const bindBtn = (btn, down, up) => {
      btn.addEventListener('touchstart', (e) => {
        e.preventDefault();
        e.stopPropagation();
        this._gesture();
        btn.classList.add('pressed');
        if (this.enabled) down();
      }, { passive: false });
      const end = (e) => {
        e.preventDefault();
        btn.classList.remove('pressed');
        if (up) up();
      };
      btn.addEventListener('touchend', end, { passive: false });
      btn.addEventListener('touchcancel', end, { passive: false });
    };
    bindBtn(this.useBtn, () => {
      this.touchUse = true;
      this.usePressed = true;
    }, () => {
      this.touchUse = false;
    });
    bindBtn(wrap.querySelector('.tbtn-drop'), () => {
      this.dropPressed = true;
    });
    bindBtn(this.altBtn, () => {
      this.altPressed = true;
    });
  }

  setTouchVisible(v) {
    if (this.touchWrap) this.touchWrap.classList.toggle('hidden', !v);
  }

  setAltVisible(v, label) {
    if (!this.altBtn) return;
    this.altBtn.classList.toggle('hidden', !v);

  }
}

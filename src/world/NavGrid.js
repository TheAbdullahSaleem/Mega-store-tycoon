// Grid-based A* navigation (one grid per floor) with line-of-sight path smoothing.
export class NavGrid {
  constructor(bounds, cell = 0.5) {
    this.minX = bounds.minX;
    this.minZ = bounds.minZ;
    this.cell = cell;
    this.w = Math.ceil((bounds.maxX - bounds.minX) / cell);
    this.h = Math.ceil((bounds.maxZ - bounds.minZ) / cell);
    const n = this.w * this.h;
    this.blocked = new Uint8Array(n);
    this.g = new Float32Array(n);
    this.f = new Float32Array(n);
    this.came = new Int32Array(n);
    this.seen = new Uint32Array(n);
    this.closed = new Uint32Array(n);
    this.gen = 1;
    this.heap = new Int32Array(n * 4);
  }

  clear(value = 0) {
    this.blocked.fill(value);
  }

  idx(i, j) {
    return j * this.w + i;
  }
  ci(x) {
    return Math.floor((x - this.minX) / this.cell);
  }
  cj(z) {
    return Math.floor((z - this.minZ) / this.cell);
  }
  cx(i) {
    return this.minX + (i + 0.5) * this.cell;
  }
  cz(j) {
    return this.minZ + (j + 0.5) * this.cell;
  }
  inside(i, j) {
    return i >= 0 && j >= 0 && i < this.w && j < this.h;
  }
  free(i, j) {
    return this.inside(i, j) && this.blocked[j * this.w + i] === 0;
  }

  // Mark (or clear) every cell whose center lies inside the rect expanded by pad.
  setRect(x0, z0, x1, z1, pad, value = 1) {
    const a = Math.max(0, this.ci(Math.min(x0, x1) - pad));
    const b = Math.min(this.w - 1, this.ci(Math.max(x0, x1) + pad));
    const c = Math.max(0, this.cj(Math.min(z0, z1) - pad));
    const d = Math.min(this.h - 1, this.cj(Math.max(z0, z1) + pad));
    for (let j = c; j <= d; j++) {
      const cz = this.cz(j);
      if (cz < Math.min(z0, z1) - pad || cz > Math.max(z0, z1) + pad) continue;
      for (let i = a; i <= b; i++) {
        const cx = this.cx(i);
        if (cx < Math.min(x0, x1) - pad || cx > Math.max(x0, x1) + pad) continue;
        this.blocked[j * this.w + i] = value;
      }
    }
  }

  nearestFree(i, j, maxR = 12) {
    if (this.free(i, j)) return [i, j];
    for (let r = 1; r <= maxR; r++) {
      for (let dj = -r; dj <= r; dj++)
        for (let di = -r; di <= r; di++) {
          if (Math.abs(di) !== r && Math.abs(dj) !== r) continue;
          if (this.free(i + di, j + dj)) return [i + di, j + dj];
        }
    }
    return null;
  }

  _push(node, size) {
    const heap = this.heap;
    const f = this.f;
    let k = size;
    heap[k] = node;
    while (k > 0) {
      const p = (k - 1) >> 1;
      if (f[heap[p]] <= f[heap[k]]) break;
      const t = heap[p];
      heap[p] = heap[k];
      heap[k] = t;
      k = p;
    }
  }

  _pop(size) {
    const heap = this.heap;
    const f = this.f;
    const top = heap[0];
    heap[0] = heap[size - 1];
    let k = 0;
    const n = size - 1;
    for (;;) {
      const l = 2 * k + 1;
      const r = l + 1;
      let m = k;
      if (l < n && f[heap[l]] < f[heap[m]]) m = l;
      if (r < n && f[heap[r]] < f[heap[m]]) m = r;
      if (m === k) break;
      const t = heap[m];
      heap[m] = heap[k];
      heap[k] = t;
      k = m;
    }
    return top;
  }

  findPath(sx, sz, tx, tz) {
    const s = this.nearestFree(this.ci(sx), this.cj(sz), 6);
    const t = this.nearestFree(this.ci(tx), this.cj(tz), 10);
    if (!s || !t) return null;
    const W = this.w;
    const start = s[1] * W + s[0];
    const goal = t[1] * W + t[0];
    if (start === goal) return [{ x: tx, z: tz }];
    this.gen++;
    if (this.gen > 4e9) {
      this.gen = 1;
      this.seen.fill(0);
      this.closed.fill(0);
    }
    const gen = this.gen;
    const gx = t[0];
    const gz = t[1];
    const H = (i, j) => {
      const dx = Math.abs(i - gx);
      const dz = Math.abs(j - gz);
      return dx + dz + (Math.SQRT2 - 2) * Math.min(dx, dz);
    };
    let size = 0;
    this.g[start] = 0;
    this.f[start] = H(s[0], s[1]);
    this.seen[start] = gen;
    this.came[start] = -1;
    this._push(start, size++);
    let found = false;
    let iter = 0;
    const maxIter = this.w * this.h;
    while (size > 0 && iter++ < maxIter) {
      if (size >= this.heap.length - 8) break;
      const cur = this._pop(size--);
      if (cur === goal) {
        found = true;
        break;
      }
      if (this.closed[cur] === gen) continue;
      this.closed[cur] = gen;
      const ci = cur % W;
      const cj = (cur - ci) / W;
      for (let dj = -1; dj <= 1; dj++)
        for (let di = -1; di <= 1; di++) {
          if (!di && !dj) continue;
          const ni = ci + di;
          const nj = cj + dj;
          if (!this.free(ni, nj)) continue;
          if (di && dj && (!this.free(ci + di, cj) || !this.free(ci, cj + dj))) continue;
          const n = nj * W + ni;
          if (this.closed[n] === gen) continue;
          const ng = this.g[cur] + (di && dj ? Math.SQRT2 : 1);
          if (this.seen[n] !== gen || ng < this.g[n]) {
            this.seen[n] = gen;
            this.g[n] = ng;
            this.f[n] = ng + H(ni, nj);
            this.came[n] = cur;
            this._push(n, size++);
          }
        }
    }
    if (!found) return null;
    const cells = [];
    for (let c = goal; c !== -1; c = this.came[c]) cells.push(c);
    cells.reverse();
    const pts = cells.map((c) => {
      const i = c % W;
      return { x: this.cx(i), z: this.cz((c - i) / W) };
    });
    pts[pts.length - 1] = this.free(this.ci(tx), this.cj(tz)) ? { x: tx, z: tz } : pts[pts.length - 1];
    return this._smooth([{ x: sx, z: sz }, ...pts]).slice(1);
  }

  los(ax, az, bx, bz) {
    const dist = Math.hypot(bx - ax, bz - az);
    const steps = Math.ceil(dist / (this.cell * 0.4));
    for (let k = 1; k < steps; k++) {
      const t = k / steps;
      if (!this.free(this.ci(ax + (bx - ax) * t), this.cj(az + (bz - az) * t))) return false;
    }
    return true;
  }

  _smooth(pts) {
    if (pts.length <= 2) return pts;
    const out = [pts[0]];
    let i = 0;
    while (i < pts.length - 1) {
      let j = pts.length - 1;
      while (j > i + 1 && !this.los(pts[i].x, pts[i].z, pts[j].x, pts[j].z)) j--;
      out.push(pts[j]);
      i = j;
    }
    return out;
  }
}

// Hanging aisle signs above each gondola pair, listing the departments actually stocked there.
import * as THREE from 'three';
import { PRODUCT_MAP, CATEGORY_MAP } from '../data/products.js';
import { FLOOR_H } from './layout.js';

function signCanvas(num, cats) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 160;
  const g = c.getContext('2d');
  g.fillStyle = '#f5efe2';
  g.fillRect(0, 0, 512, 160);
  g.fillStyle = '#d2342a';
  g.fillRect(0, 0, 132, 160);
  g.fillStyle = '#221e19';
  g.fillRect(0, 150, 512, 10);
  g.fillStyle = '#f5efe2';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = '700 26px "Barlow Condensed", "Arial Narrow", Arial, sans-serif';
  g.fillText('AISLE', 66, 42);
  g.font = '800 78px "Barlow Condensed", "Arial Narrow", Arial, sans-serif';
  g.fillText(String(num), 66, 102);
  g.fillStyle = '#221e19';
  g.textAlign = 'left';
  const lines = cats.length ? cats.slice(0, 3) : ['Empty aisle'];
  const size = lines.length === 1 ? 50 : lines.length === 2 ? 40 : 32;
  g.font = `700 ${size}px "Barlow Condensed", "Arial Narrow", Arial, sans-serif`;
  const lh = size * 1.05;
  const y0 = 80 - ((lines.length - 1) * lh) / 2;
  lines.forEach((t, i) => {
    let txt = t.toUpperCase();
    while (g.measureText(txt).width > 350 && txt.length > 4) txt = txt.slice(0, -2) + '…';
    g.fillText(txt, 152, y0 + i * lh);
  });
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export class AisleSigns {
  constructor(game) {
    this.game = game;
    this.group = new THREE.Group();
    game.world.scene.add(this.group);
    this.signs = new Map(); // key -> { mesh, sig }
    this.t = 0;
    this.boardGeo = new THREE.BoxGeometry(3.2, 1.0, 0.05);
    this.wireGeo = new THREE.CylinderGeometry(0.008, 0.008, 1, 4);
    this.wireMat = new THREE.MeshStandardMaterial({ color: 0x555555, roughness: 0.4, metalness: 0.6 });
    this.edgeMat = new THREE.MeshStandardMaterial({ color: 0x221e19, roughness: 0.6 });
  }

  clear() {
    for (const s of this.signs.values()) this.disposeSign(s);
    this.signs.clear();
  }

  disposeSign(s) {
    s.mesh.removeFromParent();
    s.tex.dispose();
    s.mat.dispose();
  }

  update(dt, force = false) {
    this.t -= dt;
    if (this.t > 0 && !force) return;
    this.t = 1.5;
    const g = this.game;
    const floor = g.player.floor;
    // group fixtures by row pair
    const pairs = new Map();
    for (const f of g.state.fixtures) {
      if (f.floor !== floor) continue;
      const k = Math.round((-8.5 - (f.rot === 0 ? f.z : f.z + 1)) / 4);
      const key = `${floor}:${k}`;
      if (!pairs.has(key)) pairs.set(key, { k, xs: [], cats: new Map() });
      const e = pairs.get(key);
      e.xs.push(f.x);
      for (const lv of f.levels) {
        if (!lv.pid) continue;
        const p = PRODUCT_MAP[lv.pid];
        if (p) e.cats.set(p.cat, (e.cats.get(p.cat) || 0) + 1 + lv.qty);
      }
    }
    const seen = new Set();
    for (const [key, e] of pairs) {
      seen.add(key);
      const cats = [...e.cats.entries()].sort((a, b) => b[1] - a[1]).map(([c]) => CATEGORY_MAP[c].name);
      const minX = Math.min(...e.xs);
      const maxX = Math.max(...e.xs);
      const x = (minX + maxX) / 2;
      const sig = `${cats.slice(0, 3).join('|')}@${x}`;
      const cur = this.signs.get(key);
      if (cur && cur.sig === sig) continue;
      if (cur) this.disposeSign(cur);
      const tex = signCanvas(e.k + 1 + (floor > 0 ? floor * 10 : 0), cats);
      const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.7 });
      const mats = [this.edgeMat, this.edgeMat, this.edgeMat, this.edgeMat, mat, mat];
      const mesh = new THREE.Group();
      const board = new THREE.Mesh(this.boardGeo, mats);
      mesh.add(board);
      for (const wx of [-1.4, 1.4]) {
        const w = new THREE.Mesh(this.wireGeo, this.wireMat);
        w.position.set(wx, 0.5 + 0.55, 0);
        w.scale.y = 1.1;
        mesh.add(w);
      }
      mesh.position.set(x, floor * FLOOR_H + 3.35, -9 - 4 * e.k);
      this.group.add(mesh);
      this.signs.set(key, { mesh, sig, tex, mat });
    }
    for (const [key, s] of this.signs) {
      if (!seen.has(key)) {
        this.disposeSign(s);
        this.signs.delete(key);
      }
    }
  }
}

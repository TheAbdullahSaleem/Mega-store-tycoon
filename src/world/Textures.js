// Procedurally generated canvas textures (original art, zero external assets).
import * as THREE from 'three';

const cache = new Map();

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function finish(c, repeat = true, key = null) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  if (repeat) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
  }
  if (key) cache.set(key, t);
  return t;
}

function noise(ctx, w, h, amount, alpha = 0.06) {
  for (let i = 0; i < amount; i++) {
    const v = Math.random() < 0.5 ? 0 : 255;
    ctx.fillStyle = `rgba(${v},${v},${v},${Math.random() * alpha})`;
    ctx.fillRect(Math.random() * w, Math.random() * h, 2, 2);
  }
}

export function tileTexture(key, c1, c2, grout = '#b9c0c7', tiles = 2) {
  if (cache.has(key)) return cache.get(key);
  const size = 256;
  const c = canvas(size, size);
  const g = c.getContext('2d');
  const ts = size / tiles;
  for (let y = 0; y < tiles; y++)
    for (let x = 0; x < tiles; x++) {
      g.fillStyle = (x + y) % 2 ? c1 : c2;
      g.fillRect(x * ts, y * ts, ts, ts);
    }
  noise(g, size, size, 2500, 0.05);
  g.strokeStyle = grout;
  g.lineWidth = 3;
  for (let i = 0; i <= tiles; i++) {
    g.beginPath();
    g.moveTo(i * ts, 0);
    g.lineTo(i * ts, size);
    g.stroke();
    g.beginPath();
    g.moveTo(0, i * ts);
    g.lineTo(size, i * ts);
    g.stroke();
  }
  return finish(c, true, key);
}

export function woodTexture(key = 'wood', base = '#b98a5a') {
  if (cache.has(key)) return cache.get(key);
  const c = canvas(256, 256);
  const g = c.getContext('2d');
  g.fillStyle = base;
  g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 8; i++) {
    g.fillStyle = i % 2 ? 'rgba(0,0,0,0.06)' : 'rgba(255,255,255,0.05)';
    g.fillRect(0, i * 32, 256, 32);
    g.fillStyle = 'rgba(60,30,10,0.25)';
    g.fillRect(0, i * 32, 256, 1.5);
  }
  for (let i = 0; i < 120; i++) {
    g.strokeStyle = `rgba(80,45,20,${Math.random() * 0.15})`;
    g.beginPath();
    const y = Math.random() * 256;
    g.moveTo(0, y);
    g.bezierCurveTo(80, y + rand(6), 170, y + rand(6), 256, y);
    g.stroke();
  }
  return finish(c, true, key);
}
const rand = (a) => (Math.random() - 0.5) * 2 * a;

export function asphaltTexture() {
  const key = 'asphalt';
  if (cache.has(key)) return cache.get(key);
  const c = canvas(256, 256);
  const g = c.getContext('2d');
  g.fillStyle = '#4a4e54';
  g.fillRect(0, 0, 256, 256);
  noise(g, 256, 256, 9000, 0.12);
  return finish(c, true, key);
}

export function grassTexture() {
  const key = 'grass';
  if (cache.has(key)) return cache.get(key);
  const c = canvas(128, 128);
  const g = c.getContext('2d');
  g.fillStyle = '#5fae4a';
  g.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 2500; i++) {
    g.fillStyle = Math.random() < 0.5 ? 'rgba(40,110,40,0.35)' : 'rgba(140,200,90,0.3)';
    g.fillRect(Math.random() * 128, Math.random() * 128, 1.5, 3);
  }
  return finish(c, true, key);
}

export function wallTexture(key, color) {
  if (cache.has(key)) return cache.get(key);
  const c = canvas(128, 128);
  const g = c.getContext('2d');
  g.fillStyle = color;
  g.fillRect(0, 0, 128, 128);
  noise(g, 128, 128, 1500, 0.035);
  return finish(c, true, key);
}

export function cardboardTexture() {
  const key = 'cardboard';
  if (cache.has(key)) return cache.get(key);
  const c = canvas(128, 128);
  const g = c.getContext('2d');
  g.fillStyle = '#c69a62';
  g.fillRect(0, 0, 128, 128);
  noise(g, 128, 128, 1800, 0.08);
  g.fillStyle = 'rgba(210,180,120,0.9)';
  g.fillRect(54, 0, 20, 128);
  g.strokeStyle = 'rgba(90,60,30,0.35)';
  g.strokeRect(1, 1, 126, 126);
  return finish(c, false, key);
}

export function hazardTexture() {
  const key = 'hazard';
  if (cache.has(key)) return cache.get(key);
  const c = canvas(128, 32);
  const g = c.getContext('2d');
  g.fillStyle = '#f5c400';
  g.fillRect(0, 0, 128, 32);
  g.fillStyle = '#222';
  for (let x = -32; x < 160; x += 32) {
    g.beginPath();
    g.moveTo(x, 32);
    g.lineTo(x + 16, 32);
    g.lineTo(x + 32, 0);
    g.lineTo(x + 16, 0);
    g.fill();
  }
  return finish(c, true, key);
}

export function shutterTexture() {
  const key = 'shutter';
  if (cache.has(key)) return cache.get(key);
  const c = canvas(64, 128);
  const g = c.getContext('2d');
  g.fillStyle = '#9aa3ab';
  g.fillRect(0, 0, 64, 128);
  for (let y = 0; y < 128; y += 8) {
    g.fillStyle = 'rgba(0,0,0,0.18)';
    g.fillRect(0, y, 64, 2);
    g.fillStyle = 'rgba(255,255,255,0.15)';
    g.fillRect(0, y + 2, 64, 1);
  }
  return finish(c, true, key);
}

// Text sign texture. Not cached by default (signs change), caller disposes.
export function signTexture(text, { bg = '#e63946', fg = '#ffffff', w = 1024, h = 256, font = 'bold 150px', sub = null, border = null, icon = null } = {}) {
  const c = canvas(w, h);
  const g = c.getContext('2d');
  g.fillStyle = bg;
  g.fillRect(0, 0, w, h);
  if (border) {
    g.strokeStyle = border;
    g.lineWidth = h * 0.06;
    g.strokeRect(g.lineWidth / 2, g.lineWidth / 2, w - g.lineWidth, h - g.lineWidth);
  }
  g.fillStyle = fg;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const family = '"Barlow Condensed", "Arial Narrow", "Segoe UI", Arial, sans-serif';
  let size = parseInt(font.match(/(\d+)px/)[1], 10);
  const weight = font.split(' ')[0];
  const label = icon ? `${icon} ${text}` : text;
  g.font = `${weight} ${size}px ${family}`;
  while (g.measureText(label).width > w * 0.9 && size > 10) {
    size -= 4;
    g.font = `${weight} ${size}px ${family}`;
  }
  g.fillText(label, w / 2, sub ? h * 0.42 : h / 2 + size * 0.04);
  if (sub) {
    g.font = `600 ${Math.floor(h * 0.17)}px ${family}`;
    g.globalAlpha = 0.85;
    g.fillText(sub, w / 2, h * 0.8);
    g.globalAlpha = 1;
  }
  return finish(c, false);
}

export function emojiTexture(emoji) {
  const key = 'emoji:' + emoji;
  if (cache.has(key)) return cache.get(key);
  const c = canvas(128, 128);
  const g = c.getContext('2d');
  g.fillStyle = 'rgba(255,255,255,0.95)';
  g.beginPath();
  g.arc(64, 58, 50, 0, Math.PI * 2);
  g.fill();
  g.beginPath();
  g.moveTo(50, 100);
  g.lineTo(64, 124);
  g.lineTo(76, 100);
  g.fill();
  g.strokeStyle = 'rgba(0,0,0,0.15)';
  g.lineWidth = 3;
  g.beginPath();
  g.arc(64, 58, 50, 0, Math.PI * 2);
  g.stroke();
  g.font = '60px "Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji",sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(emoji, 64, 62);
  return finish(c, false, key);
}

export function slotTexture() {
  const key = 'slot';
  if (cache.has(key)) return cache.get(key);
  const c = canvas(256, 128);
  const g = c.getContext('2d');
  g.clearRect(0, 0, 256, 128);
  g.fillStyle = 'rgba(80,220,140,0.22)';
  g.fillRect(0, 0, 256, 128);
  g.strokeStyle = 'rgba(120,255,170,0.95)';
  g.setLineDash([18, 12]);
  g.lineWidth = 8;
  g.strokeRect(6, 6, 244, 116);
  g.setLineDash([]);
  g.fillStyle = 'rgba(160,255,200,0.95)';
  g.fillRect(118, 34, 20, 60);
  g.fillRect(98, 54, 60, 20);
  return finish(c, false, key);
}

export function padTexture() {
  const key = 'pad';
  if (cache.has(key)) return cache.get(key);
  const c = canvas(256, 128);
  const g = c.getContext('2d');
  g.fillStyle = '#6b737b';
  g.fillRect(0, 0, 256, 128);
  noise(g, 256, 128, 2000, 0.08);
  const hz = hazardTexture().image;
  g.drawImage(hz, 0, 0, 256, 10);
  g.drawImage(hz, 0, 118, 256, 10);
  g.save();
  g.translate(256, 0);
  g.rotate(Math.PI / 2);
  g.drawImage(hz, 0, 0, 128, 10);
  g.restore();
  g.save();
  g.translate(10, 0);
  g.rotate(Math.PI / 2);
  g.drawImage(hz, 0, 0, 128, 10);
  g.restore();
  g.fillStyle = 'rgba(255,255,255,0.35)';
  g.font = 'bold 30px Arial';
  g.textAlign = 'center';
  g.fillText('LOADING DOCK', 128, 74);
  return finish(c, false, key);
}

export function marbleTexture() {
  const key = 'marble';
  if (cache.has(key)) return cache.get(key);
  const c = canvas(256, 256);
  const g = c.getContext('2d');
  g.fillStyle = '#ece8e1';
  g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 30; i++) {
    g.strokeStyle = `rgba(150,140,130,${Math.random() * 0.25})`;
    g.lineWidth = Math.random() * 2;
    g.beginPath();
    let x = Math.random() * 256;
    let y = 0;
    g.moveTo(x, y);
    while (y < 256) {
      x += (Math.random() - 0.5) * 30;
      y += 20;
      g.lineTo(x, y);
    }
    g.stroke();
  }
  g.strokeStyle = 'rgba(180,170,160,0.6)';
  g.lineWidth = 2;
  g.strokeRect(0, 0, 256, 256);
  return finish(c, true, key);
}

// Grayscale "printed packaging" artwork. Multiplied by each product's instance color, it reads as
// a label, logo, text lines and barcode without needing a texture per product.
export function packagingTexture() {
  const key = 'packaging';
  if (cache.has(key)) return cache.get(key);
  const c = canvas(128, 128);
  const g = c.getContext('2d');
  g.fillStyle = '#d4d4d4';
  g.fillRect(0, 0, 128, 128);
  g.fillStyle = '#9d9d9d';
  g.fillRect(0, 0, 128, 13);
  g.fillStyle = '#ffffff';
  g.fillRect(0, 20, 128, 66);
  g.fillStyle = '#e9e9e9';
  g.fillRect(0, 20, 128, 4);
  g.fillStyle = '#6f6f6f';
  g.beginPath();
  g.arc(36, 53, 17, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#f4f4f4';
  g.beginPath();
  g.arc(36, 53, 9, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#7d7d7d';
  g.fillRect(62, 40, 50, 7);
  g.fillStyle = '#a3a3a3';
  g.fillRect(62, 52, 40, 4);
  g.fillRect(62, 60, 46, 4);
  g.fillRect(62, 68, 30, 4);
  g.fillStyle = '#b4b4b4';
  g.fillRect(0, 92, 128, 36);
  g.fillStyle = '#ffffff';
  g.fillRect(78, 98, 40, 24);
  g.fillStyle = '#3a3a3a';
  let x = 81;
  while (x < 115) {
    const w = Math.random() < 0.5 ? 1 : 2;
    g.fillRect(x, 100, w, 17);
    x += w + 1 + Math.floor(Math.random() * 2);
  }
  g.fillStyle = '#c7c7c7';
  g.fillRect(8, 100, 50, 5);
  g.fillRect(8, 109, 36, 4);
  noise(g, 128, 128, 700, 0.05);
  return finish(c, false, key);
}

export function ceilingTexture() {
  const key = 'ceiling';
  if (cache.has(key)) return cache.get(key);
  const c = canvas(128, 128);
  const g = c.getContext('2d');
  g.fillStyle = '#f3f2ee';
  g.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 900; i++) {
    g.fillStyle = `rgba(120,115,105,${Math.random() * 0.12})`;
    g.fillRect(Math.random() * 128, Math.random() * 128, 1, 1);
  }
  g.strokeStyle = '#c9c6bd';
  g.lineWidth = 3;
  g.strokeRect(0, 0, 128, 128);
  return finish(c, true, key);
}

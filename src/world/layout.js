// Store layout math. Everything is deterministic so saved fixture slots stay valid across expansions.
import { STAGES } from '../data/gameData.js';

export const FLOOR_H = 5;
export const WALL_T = 0.3;
export const DOOR = { x: 4, w: 3.2 };
export const ELEVATOR = { x: 18.6, z: -4, padX: 16.3, padZ: -4, minX: 17.3, maxX: 20, minZ: -5.6, maxZ: -2.4 };
export const MAX_QUEUE = 5;

export function stageInfo(stage) {
  return STAGES[Math.max(0, Math.min(STAGES.length - 1, stage))];
}

export function shelfFloors(stage) {
  return Math.min(stageInfo(stage).floors, 2);
}

// Grid of fixture slots. Pairs of back-to-back rows separated by 2m aisles,
// columns every 2m with a cross aisle every 4th column.
export function slotsFor(stage) {
  const { W, D } = stageInfo(stage);
  const out = [];
  const floors = shelfFloors(stage);
  for (let f = 0; f < floors; f++) {
    for (let k = 0; ; k++) {
      const zf = -8.5 - 4 * k;
      const zb = -9.5 - 4 * k;
      if (zb - 0.5 < -D + 4) break;
      const lim = W / 2 - 3;
      for (let x = -lim; x <= lim; x += 2) {
        const c = (x - 1) / 2;
        if ((((c % 4) + 4) % 4) === 3) continue;
        out.push({ id: `${f}:${x}:${zf}`, floor: f, x, z: zf, rot: 0, row: k * 2 });
        out.push({ id: `${f}:${x}:${zb}`, floor: f, x, z: zb, rot: Math.PI, row: k * 2 + 1 });
      }
    }
  }
  return out;
}

export function maxCheckouts(stage) {
  const { W } = stageInfo(stage);
  let n = 0;
  while (checkoutX(n) - 1.0 > -W / 2) n++;
  return n;
}

export const checkoutX = (i) => -3 - 3.5 * i;

// Queue spot i of checkout `ci` (spot 0 = being served at the counter).
export function queueSpot(ci, i) {
  return { x: checkoutX(ci) + 0.95, z: -3.3 - i * 1.0 };
}
export function cashierSpot(ci) {
  return { x: checkoutX(ci) - 0.95, z: -3.3 };
}

// Loading dock (always ground floor, at the back).
export function dockRect(stage) {
  const { D } = stageInfo(stage);
  return { minX: 0.9, maxX: 7.2, minZ: -D + 0.35, maxZ: -D + 3.3 };
}
export function dockSpots(stage) {
  const { D } = stageInfo(stage);
  const spots = [];
  for (let layer = 0; layer < 2; layer++)
    for (let r = 0; r < 3; r++)
      for (let c = 0; c < 8; c++) spots.push({ x: 1.35 + c * 0.75, z: -D + 0.85 + r * 0.9, y: layer * 0.37 });
  return spots;
}

// Mall units on floor 2 (index 2). w along facade, facing = direction the shop front looks at.
export const MALL_UNITS = [
  { x: -15, z: -24, rot: 0 }, { x: -9, z: -24, rot: 0 }, { x: -3, z: -24, rot: 0 },
  { x: 3, z: -24, rot: 0 }, { x: 9, z: -24, rot: 0 }, { x: 15, z: -24, rot: 0 },
  { x: -17, z: -15, rot: Math.PI / 2 }, { x: -17, z: -9, rot: Math.PI / 2 },
  { x: 17, z: -15, rot: -Math.PI / 2 }, { x: 17, z: -9, rot: -Math.PI / 2 },
  { x: -14, z: -3, rot: Math.PI }, { x: -7, z: -3, rot: Math.PI },
];
export const MALL_UNIT_SIZE = { w: 5.6, d: 5.6 };

export function slotAccess(slot) {
  const nx = Math.sin(slot.rot);
  const nz = Math.cos(slot.rot);
  return { x: slot.x + nx * 1.05, z: slot.z + nz * 1.05 };
}

// World bounds used by navigation.
export const NAV_BOUNDS = { minX: -24, maxX: 24, minZ: -29, maxZ: 16 };
export const OUTSIDE_SPAWN_Z = 14.5;

// Builds the static store building for the current expansion stage:
// walls, floors, ceilings, storefront, loading dock, elevator, mall plaza decor and the outdoor area.
import * as THREE from 'three';
import { mergeParts, lambert, basic } from './Meshes.js';
import { FLOOR_H, DOOR, ELEVATOR, dockRect, stageInfo, MALL_UNITS, MALL_UNIT_SIZE } from './layout.js';
import { tileTexture, asphaltTexture, grassTexture, signTexture, padTexture, shutterTexture, woodTexture, marbleTexture, ceilingTexture } from './Textures.js';

const WALL_IN = 0xf2ede2;
const TRIM = 0xd62839;
const DARK = 0x39424e;

export class StoreBuilder {
  constructor(scene) {
    this.scene = scene;
    this.root = new THREE.Group();
    this.scene.add(this.root);
    this.outside = new THREE.Group();
    this.scene.add(this.outside);
    this.shell = new THREE.Group();
    this.floorGroups = [0, 1, 2].map(() => new THREE.Group());
    this.root.add(this.shell, ...this.floorGroups);
    this.disposables = [];
    this.staticRects = [[], [], []];
    this.outsideRects = [];
    this.doorOpen = 0;
    this.signOpen = null;
    this.solidMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78, metalness: 0.02 });
    this.glassMat = new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, opacity: 0.22, roughness: 0.03, metalness: 0.35, depthWrite: false });
    this.lightMat = basic(0xfffbea);
    this.buildOutside();
  }

  track(o) {
    this.disposables.push(o);
    return o;
  }

  clear() {
    for (const g of [this.shell, ...this.floorGroups]) {
      while (g.children.length) g.remove(g.children[0]);
    }
    for (const d of this.disposables) d.dispose && d.dispose();
    this.disposables = [];
    this.staticRects = [[], [], []];
    this.interactables = [];
  }

  mesh(geo, mat, group, shadow = false) {
    const m = new THREE.Mesh(geo, mat);
    if (shadow) {
      m.castShadow = true;
      m.receiveShadow = true;
    }
    group.add(m);
    return m;
  }

  build(stage) {
    this.clear();
    this.stage = stage;
    const S = stageInfo(stage);
    const { W, D, floors } = S;
    this.W = W;
    this.D = D;
    this.floors = floors;

    // ---------- shell: slabs, roof, exterior trim, rooftop sign ----------
    const shellParts = [];
    for (let f = 1; f <= floors; f++) {
      const y = f * FLOOR_H - 0.15;
      shellParts.push({ w: W + 0.6, h: 0.3, d: D + 0.6, x: 0, y, z: -D / 2, c: f === floors ? 0xd9dde2 : 0xe8e6e0 });
      shellParts.push({ w: W + 0.9, h: 0.5, d: 0.1, x: 0, y: f * FLOOR_H - 0.1, z: 0.36, c: TRIM });
      shellParts.push({ w: 0.1, h: 0.5, d: D + 0.9, x: -W / 2 - 0.36, y: f * FLOOR_H - 0.1, z: -D / 2, c: TRIM });
      shellParts.push({ w: 0.1, h: 0.5, d: D + 0.9, x: W / 2 + 0.36, y: f * FLOOR_H - 0.1, z: -D / 2, c: TRIM });
    }
    // roof parapet
    const ry = floors * FLOOR_H;
    shellParts.push({ w: W + 0.6, h: 0.6, d: 0.25, x: 0, y: ry + 0.3, z: 0.2, c: 0xcfd4da });
    shellParts.push({ w: W + 0.6, h: 0.6, d: 0.25, x: 0, y: ry + 0.3, z: -D - 0.2, c: 0xcfd4da });
    shellParts.push({ w: 0.25, h: 0.6, d: D + 0.6, x: -W / 2 - 0.2, y: ry + 0.3, z: -D / 2, c: 0xcfd4da });
    shellParts.push({ w: 0.25, h: 0.6, d: D + 0.6, x: W / 2 + 0.2, y: ry + 0.3, z: -D / 2, c: 0xcfd4da });
    // AC units on roof
    for (let i = 0; i < Math.max(1, Math.floor(W / 10)); i++) {
      shellParts.push({ w: 1.6, h: 0.9, d: 1.2, x: -W / 2 + 4 + i * 8, y: ry + 0.45, z: -D / 2 - 2, c: 0xaab2ba });
    }
    // sign frame posts
    const signW = Math.min(W - 2, 16);
    shellParts.push({ w: 0.2, h: 1.4, d: 0.2, x: -signW / 3, y: ry + 0.7, z: -0.3, c: DARK });
    shellParts.push({ w: 0.2, h: 1.4, d: 0.2, x: signW / 3, y: ry + 0.7, z: -0.3, c: DARK });
    this.mesh(this.track(mergeParts(shellParts)), this.solidMat, this.shell, true);

    // rooftop sign
    const signTex = this.track(signTexture(floors >= 3 ? (stage >= 6 ? 'MEGA MALL' : 'MEGA STORE MALL') : 'MEGA STORE', {
      bg: '#d62839', fg: '#fff', sub: S.name.toUpperCase(), border: '#ffd23f', font: 'bold 140px',
    }));
    const signMat = this.track(new THREE.MeshBasicMaterial({ map: signTex }));
    const sign = new THREE.Mesh(this.track(new THREE.BoxGeometry(signW, signW / 4, 0.25)), signMat);
    sign.position.set(0, ry + 1.4 + signW / 8, -0.3);
    this.shell.add(sign);

    // ---------- per floor ----------
    for (let f = 0; f < floors; f++) this.buildFloor(f, S);
    return this;
  }

  buildFloor(f, S) {
    const { W, D } = S;
    const g = this.floorGroups[f];
    const y0 = f * FLOOR_H;
    const solid = [];
    const walls = [];
    const glass = [];
    const rects = this.staticRects[f];
    const wallH = FLOOR_H - 0.3;
    const wy = y0 + wallH / 2;

    // floor surface
    let floorTex;
    if (f === 0) floorTex = tileTexture('tiles0', '#f4f4f1', '#e4e6e8', '#c9ced3', 2);
    else if (f === 1) floorTex = woodTexture('woodfloor', '#c59a6a');
    else floorTex = marbleTexture();
    const ft = floorTex.clone();
    ft.needsUpdate = true;
    ft.repeat.set(W / 2, D / 2);
    this.track(ft);
    const floorMat = this.track(new THREE.MeshStandardMaterial({ map: ft, roughness: f === 1 ? 0.5 : f === 2 ? 0.16 : 0.28, metalness: 0.02 }));
    const floor = new THREE.Mesh(this.track(new THREE.PlaneGeometry(W, D)), floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(0, y0 + 0.004, -D / 2);
    floor.receiveShadow = true;
    g.add(floor);

    // side + back walls
    walls.push({ w: 0.3, h: wallH, d: D + 0.3, x: -W / 2 - 0.15, y: wy, z: -D / 2, c: WALL_IN });
    walls.push({ w: 0.3, h: wallH, d: D + 0.3, x: W / 2 + 0.15, y: wy, z: -D / 2, c: WALL_IN });
    walls.push({ w: W + 0.6, h: wallH, d: 0.3, x: 0, y: wy, z: -D - 0.15, c: WALL_IN });
    // skirting + accent stripe
    walls.push({ w: 0.04, h: 0.15, d: D, x: -W / 2 + 0.02, y: y0 + 0.075, z: -D / 2, c: 0x8d939b });
    walls.push({ w: 0.04, h: 0.15, d: D, x: W / 2 - 0.02, y: y0 + 0.075, z: -D / 2, c: 0x8d939b });
    walls.push({ w: W, h: 0.15, d: 0.04, x: 0, y: y0 + 0.075, z: -D + 0.02, c: 0x8d939b });
    const stripe = f === 0 ? 0x2a9d8f : f === 1 ? 0x8e44ad : 0xd4ac0d;
    walls.push({ w: 0.03, h: 0.3, d: D, x: -W / 2 + 0.02, y: y0 + 2.6, z: -D / 2, c: stripe });
    walls.push({ w: 0.03, h: 0.3, d: D, x: W / 2 - 0.02, y: y0 + 2.6, z: -D / 2, c: stripe });
    walls.push({ w: W, h: 0.3, d: 0.03, x: 0, y: y0 + 2.6, z: -D + 0.02, c: stripe });
    rects.push({ minX: -W / 2 - 0.3, maxX: -W / 2, minZ: -D - 0.3, maxZ: 0.3 });
    rects.push({ minX: W / 2, maxX: W / 2 + 0.3, minZ: -D - 0.3, maxZ: 0.3 });
    rects.push({ minX: -W / 2 - 0.3, maxX: W / 2 + 0.3, minZ: -D - 0.3, maxZ: -D });

    // front wall
    const dl = DOOR.x - DOOR.w / 2;
    const dr = DOOR.x + DOOR.w / 2;
    if (f === 0) {
      const segs = [[-W / 2, dl], [dr, W / 2]];
      for (const [a, b] of segs) {
        const w = b - a;
        const cx = (a + b) / 2;
        walls.push({ w, h: 0.55, d: 0.3, x: cx, y: 0.275, z: 0, c: 0x5b6470 });
        glass.push({ w, h: 2.75, d: 0.06, x: cx, y: 0.55 + 1.375, z: 0, c: 0xa8d8f0 });
        for (let x = a; x <= b + 0.01; x += 2) walls.push({ w: 0.08, h: 2.75, d: 0.12, x: Math.min(x, b - 0.04), y: 1.925, z: 0, c: DARK });
        rects.push({ minX: a, maxX: b, minZ: -0.15, maxZ: 0.15 });
      }
      walls.push({ w: W + 0.6, h: wallH - 3.3, d: 0.3, x: 0, y: 3.3 + (wallH - 3.3) / 2, z: 0, c: 0xf6f3ec });
      walls.push({ w: W + 0.7, h: 0.35, d: 0.4, x: 0, y: 3.35, z: 0.1, c: TRIM });
      // door frame
      walls.push({ w: 0.15, h: 3.3, d: 0.35, x: dl, y: 1.65, z: 0, c: DARK });
      walls.push({ w: 0.15, h: 3.3, d: 0.35, x: dr, y: 1.65, z: 0, c: DARK });
      // awning over entrance
      walls.push({ w: DOOR.w + 2, h: 0.12, d: 1.6, x: DOOR.x, y: 3.25, z: 0.9, c: TRIM });
    } else {
      walls.push({ w: W + 0.6, h: 1.0, d: 0.3, x: 0, y: y0 + 0.5, z: 0, c: 0xf6f3ec });
      glass.push({ w: W, h: 2.6, d: 0.06, x: 0, y: y0 + 1 + 1.3, z: 0, c: 0xa8d8f0 });
      walls.push({ w: W + 0.6, h: wallH - 3.6, d: 0.3, x: 0, y: y0 + 3.6 + (wallH - 3.6) / 2, z: 0, c: 0xf6f3ec });
      for (let x = -W / 2; x <= W / 2 + 0.01; x += 4) walls.push({ w: 0.1, h: 2.6, d: 0.12, x, y: y0 + 2.3, z: 0, c: DARK });
      rects.push({ minX: -W / 2, maxX: W / 2, minZ: -0.15, maxZ: 0.15 });
      walls.push({ w: W, h: 1.0, d: 0.06, x: 0, y: y0 + 0.5, z: -0.17, c: 0xe9e4d8 });
    }

    // ceiling tiles
    const ct = ceilingTexture().clone();
    ct.needsUpdate = true;
    ct.repeat.set(W / 1.2, D / 1.2);
    this.track(ct);
    const ceil = new THREE.Mesh(this.track(new THREE.PlaneGeometry(W, D)), this.track(new THREE.MeshStandardMaterial({ map: ct, roughness: 0.95 })));
    ceil.rotation.x = Math.PI / 2;
    ceil.position.set(0, y0 + FLOOR_H - 0.305, -D / 2);
    g.add(ceil);

    // ceiling light panels
    const lights = [];
    for (let x = -W / 2 + 2; x < W / 2 - 1; x += 4)
      for (let z = -2.5; z > -D + 1; z -= 4) lights.push([x, z]);
    const lg = this.track(new THREE.BoxGeometry(1.6, 0.05, 0.55));
    const lim = new THREE.InstancedMesh(lg, this.lightMat, lights.length);
    const m4 = new THREE.Matrix4();
    lights.forEach(([x, z], i) => {
      m4.makeTranslation(x, y0 + FLOOR_H - 0.33, z);
      lim.setMatrixAt(i, m4);
    });
    lim.computeBoundingSphere();
    g.add(lim);
    this.track({ dispose: () => lim.dispose() });

    if (f === 0) this.buildGroundFloorExtras(g, solid, rects, S);
    if (f === 1) this.buildDeptFloorExtras(g, solid, rects, S);
    if (f === 2) this.buildMallFloor(g, solid, rects, S);
    if (S.floors > 1) this.buildElevator(g, solid, glass, rects, f, y0);

    this.mesh(this.track(mergeParts(solid)), this.solidMat, g, true);
    this.mesh(this.track(mergeParts(walls)), this.solidMat, this.shell, true);
    if (glass.length) this.mesh(this.track(mergeParts(glass)), this.glassMat, this.shell);
  }

  buildGroundFloorExtras(g, solid, rects, S) {
    const { W, D } = S;
    // loading dock decal + shutter door
    const dr = dockRect(this.stage);
    const pad = new THREE.Mesh(this.track(new THREE.PlaneGeometry(dr.maxX - dr.minX, dr.maxZ - dr.minZ)), this.track(new THREE.MeshStandardMaterial({ map: padTexture() })));
    pad.rotation.x = -Math.PI / 2;
    pad.position.set((dr.minX + dr.maxX) / 2, 0.012, (dr.minZ + dr.maxZ) / 2);
    pad.receiveShadow = true;
    g.add(pad);
    const sh = shutterTexture().clone();
    sh.needsUpdate = true;
    sh.repeat.set(3, 1);
    this.track(sh);
    const shutter = new THREE.Mesh(this.track(new THREE.PlaneGeometry(5, 3.4)), this.track(new THREE.MeshStandardMaterial({ map: sh })));
    shutter.position.set(4.05, 1.7, -D + 0.02);
    g.add(shutter);
    solid.push({ w: 5.4, h: 0.25, d: 0.12, x: 4.05, y: 3.5, z: -D + 0.06, c: 0xf5c400 });
    const dsign = this.track(signTexture('DELIVERIES', { bg: '#2b2f36', fg: '#f5c400', w: 512, h: 128, font: 'bold 70px' }));
    const ds = new THREE.Mesh(this.track(new THREE.PlaneGeometry(2.4, 0.6)), this.track(new THREE.MeshBasicMaterial({ map: dsign })));
    ds.position.set(4.05, 4.0, -D + 0.03);
    g.add(ds);

    // entrance mat & plants
    solid.push({ w: DOOR.w, h: 0.01, d: 1.6, x: DOOR.x, y: 0.008, z: -1.0, c: 0x2f3640 });
    solid.push({ w: DOOR.w, h: 0.01, d: 1.6, x: DOOR.x, y: 0.008, z: 1.0, c: 0x2f3640 });
    this.plant(solid, rects, DOOR.x - DOOR.w / 2 - 0.6, -0.6, 0);
    this.plant(solid, rects, DOOR.x + DOOR.w / 2 + 0.6, -0.6, 0);

    // wall posters
    const posters = [['FRESH DEALS', '#2a9d8f'], ['WELCOME!', '#e76f51'], ['LOW PRICES', '#3a86ff']];
    posters.forEach(([txt, col], i) => {
      const tex = this.track(signTexture(txt, { bg: col, fg: '#fff', w: 512, h: 256, font: 'bold 90px', border: '#ffffff' }));
      const p = new THREE.Mesh(this.track(new THREE.PlaneGeometry(2.4, 1.2)), this.track(new THREE.MeshStandardMaterial({ map: tex })));
      if (i === 0) {
        p.position.set(-W / 2 + 0.03, 3.4, -D / 2);
        p.rotation.y = Math.PI / 2;
      } else if (i === 1) {
        p.position.set(W / 2 - 0.03, 3.4, -D / 2);
        p.rotation.y = -Math.PI / 2;
      } else {
        p.position.set(-W / 4, 3.6, -D + 0.03);
      }
      g.add(p);
    });

    // OPEN/CLOSED sign by the entrance
    this.signMesh = new THREE.Mesh(this.track(new THREE.BoxGeometry(1.3, 0.6, 0.06)), [lambert(DARK), lambert(DARK), lambert(DARK), lambert(DARK), null, null]);
    this.signMesh.position.set(DOOR.x + DOOR.w / 2 + 1.5, 2.1, -0.25);
    this.signMesh.userData.kind = 'sign';
    g.add(this.signMesh);
    solid.push({ w: 0.03, h: 0.5, d: 0.03, x: DOOR.x + DOOR.w / 2 + 1.1, y: 2.65, z: -0.22, c: 0x999999 });
    solid.push({ w: 0.03, h: 0.5, d: 0.03, x: DOOR.x + DOOR.w / 2 + 1.9, y: 2.65, z: -0.22, c: 0x999999 });
    this.setOpenSign(this.signOpen ?? false, true);

    // sliding doors
    const doorGeo = this.track(new THREE.BoxGeometry(DOOR.w / 2, 3.0, 0.05));
    const doorMat = this.track(new THREE.MeshStandardMaterial({ color: 0xbfe6ff, transparent: true, opacity: 0.35, depthWrite: false }));
    this.doorL = new THREE.Mesh(doorGeo, doorMat);
    this.doorR = new THREE.Mesh(doorGeo, doorMat);
    const frameGeo = this.track(new THREE.BoxGeometry(DOOR.w / 2, 3.0, 0.06));
    const edges = this.track(new THREE.EdgesGeometry(frameGeo));
    const lineMat = this.track(new THREE.LineBasicMaterial({ color: 0x39424e }));
    this.doorL.add(new THREE.LineSegments(edges, lineMat));
    this.doorR.add(new THREE.LineSegments(edges, lineMat));
    this.doorL.position.set(DOOR.x - DOOR.w / 4, 1.5, 0.12);
    this.doorR.position.set(DOOR.x + DOOR.w / 4, 1.5, 0.12);
    g.add(this.doorL, this.doorR);

    // checkout zone floor marking
    solid.push({ w: Math.min(W / 2 + 0.5, 18), h: 0.006, d: 0.08, x: -W / 4 + 0.5, y: 0.009, z: -6.0, c: 0x9aa3ad });
  }

  buildDeptFloorExtras(g, solid, rects, S) {
    const { W } = S;
    const tex = this.track(signTexture('DEPARTMENT STORE', { bg: '#8e44ad', fg: '#fff', w: 1024, h: 192, font: 'bold 110px' }));
    const p = new THREE.Mesh(this.track(new THREE.PlaneGeometry(8, 1.5)), this.track(new THREE.MeshBasicMaterial({ map: tex })));
    p.position.set(0, FLOOR_H + 3.6, -this.D + 0.04);
    g.add(p);
    for (const x of [-W / 2 + 1.2, -8, 0, 8]) this.plant(solid, rects, x, -1.2, FLOOR_H);
    // benches
    for (const x of [-12, -4, 4]) {
      solid.push({ w: 1.8, h: 0.08, d: 0.5, x, y: FLOOR_H + 0.45, z: -3.5, c: 0x8b5e34 });
      solid.push({ w: 1.8, h: 0.4, d: 0.4, x, y: FLOOR_H + 0.2, z: -3.5, c: 0x555b63 });
      rects.push({ minX: x - 0.9, maxX: x + 0.9, minZ: -3.75, maxZ: -3.25 });
    }
  }

  buildMallFloor(g, solid, rects, S) {
    const y0 = 2 * FLOOR_H;
    // central fountain
    const fx = 0;
    const fz = -14;
    const ring = new THREE.CylinderGeometry(2.4, 2.6, 0.6, 28);
    solid.push({ geo: ring, x: fx, y: y0 + 0.3, z: fz, c: 0xd9d4cc });
    solid.push({ geo: new THREE.CylinderGeometry(2.15, 2.15, 0.1, 28), x: fx, y: y0 + 0.56, z: fz, c: 0x4fb3e8 });
    solid.push({ geo: new THREE.CylinderGeometry(0.35, 0.5, 1.6, 12), x: fx, y: y0 + 1.1, z: fz, c: 0xd9d4cc });
    solid.push({ geo: new THREE.CylinderGeometry(1.0, 0.4, 0.25, 16), x: fx, y: y0 + 1.95, z: fz, c: 0xd9d4cc });
    solid.push({ geo: new THREE.SphereGeometry(0.4, 12, 8), x: fx, y: y0 + 2.3, z: fz, c: 0x7cc6f0 });
    rects.push({ minX: fx - 2.6, maxX: fx + 2.6, minZ: fz - 2.6, maxZ: fz + 2.6 });
    // benches & planters around fountain
    for (const [x, z, r] of [[-5, -14, Math.PI / 2], [5, -14, Math.PI / 2], [0, -9.5, 0], [0, -18.5, 0]]) {
      const along = r === 0;
      solid.push({ w: along ? 2 : 0.5, h: 0.08, d: along ? 0.5 : 2, x, y: y0 + 0.45, z, c: 0x8b5e34 });
      solid.push({ w: along ? 2 : 0.4, h: 0.4, d: along ? 0.4 : 2, x, y: y0 + 0.2, z, c: 0x555b63 });
      rects.push({ minX: x - (along ? 1 : 0.25), maxX: x + (along ? 1 : 0.25), minZ: z - (along ? 0.25 : 1), maxZ: z + (along ? 0.25 : 1) });
    }
    for (const [x, z] of [[-6, -10], [6, -10], [-6, -18], [6, -18], [11, -3], [-2, -2]]) this.plant(solid, rects, x, z, y0, 0.9);
    // food court tables
    for (const [x, z] of [[3, -4], [6, -4], [9, -4], [3, -6.5], [6, -6.5], [9, -6.5]]) {
      solid.push({ geo: new THREE.CylinderGeometry(0.45, 0.45, 0.05, 14), x, y: y0 + 0.75, z, c: 0xf5f5f5 });
      solid.push({ geo: new THREE.CylinderGeometry(0.06, 0.06, 0.75, 8), x, y: y0 + 0.37, z, c: 0x777777 });
      solid.push({ geo: new THREE.CylinderGeometry(0.2, 0.2, 0.05, 10), x: x - 0.65, y: y0 + 0.45, z, c: 0xe76f51 });
      solid.push({ geo: new THREE.CylinderGeometry(0.2, 0.2, 0.05, 10), x: x + 0.65, y: y0 + 0.45, z, c: 0xe76f51 });
      rects.push({ minX: x - 0.5, maxX: x + 0.5, minZ: z - 0.5, maxZ: z + 0.5 });
    }
    // mall unit footprints are solid (shops are viewed from the plaza)
    for (const u of MALL_UNITS) {
      const sideways = Math.abs(Math.sin(u.rot)) > 0.5;
      const hw = (sideways ? MALL_UNIT_SIZE.d : MALL_UNIT_SIZE.w) / 2;
      const hd = (sideways ? MALL_UNIT_SIZE.w : MALL_UNIT_SIZE.d) / 2;
      rects.push({ minX: u.x - hw, maxX: u.x + hw, minZ: u.z - hd, maxZ: u.z + hd });
    }
    const tex = this.track(signTexture('MALL PLAZA', { bg: '#d4ac0d', fg: '#fff', w: 1024, h: 192, font: 'bold 120px' }));
    const p = new THREE.Mesh(this.track(new THREE.PlaneGeometry(6, 1.1)), this.track(new THREE.MeshBasicMaterial({ map: tex })));
    p.position.set(0, y0 + 4.1, -0.2);
    p.rotation.y = Math.PI;
    g.add(p);
  }

  buildElevator(g, solid, glass, rects, f, y0) {
    const E = ELEVATOR;
    const h = 3.2;
    const cx = (E.minX + E.maxX) / 2;
    const cz = (E.minZ + E.maxZ) / 2;
    const dz = E.maxZ - E.minZ;
    solid.push({ w: E.maxX - E.minX, h: 0.12, d: dz, x: cx, y: y0 + h, z: cz, c: 0x9aa4ae });
    solid.push({ w: E.maxX - E.minX, h, d: 0.1, x: cx, y: y0 + h / 2, z: E.minZ, c: 0xb8c0c8 });
    solid.push({ w: E.maxX - E.minX, h, d: 0.1, x: cx, y: y0 + h / 2, z: E.maxZ, c: 0xb8c0c8 });
    solid.push({ w: 0.1, h, d: dz, x: E.maxX - 0.05, y: y0 + h / 2, z: cz, c: 0xd0d6dc });
    // doors (slid open)
    solid.push({ w: 0.08, h: h - 0.2, d: 0.7, x: E.minX, y: y0 + (h - 0.2) / 2, z: E.minZ + 0.35, c: 0xc5ccd3 });
    solid.push({ w: 0.08, h: h - 0.2, d: 0.7, x: E.minX, y: y0 + (h - 0.2) / 2, z: E.maxZ - 0.35, c: 0xc5ccd3 });
    solid.push({ w: 0.12, h: 0.35, d: dz, x: E.minX, y: y0 + h - 0.1, z: cz, c: 0x2b2f36 });
    // glowing pad
    solid.push({ geo: new THREE.CylinderGeometry(0.75, 0.75, 0.02, 24), x: E.padX, y: y0 + 0.012, z: E.padZ, c: 0x48c9b0 });
    rects.push({ minX: E.minX + 0.3, maxX: E.maxX, minZ: E.minZ, maxZ: E.maxZ });
    rects.push({ minX: E.minX - 0.1, maxX: E.maxX, minZ: E.minZ - 0.05, maxZ: E.minZ + 0.25 });
    rects.push({ minX: E.minX - 0.1, maxX: E.maxX, minZ: E.maxZ - 0.25, maxZ: E.maxZ + 0.05 });
    const names = ['GROUND FLOOR', 'DEPT. STORE', 'MALL PLAZA'];
    const tex = this.track(signTexture(`▲▼ ELEVATOR`, { bg: '#2b2f36', fg: '#48c9b0', w: 512, h: 160, font: 'bold 66px', sub: names[f] }));
    const p = new THREE.Mesh(this.track(new THREE.PlaneGeometry(1.8, 0.56)), this.track(new THREE.MeshBasicMaterial({ map: tex })));
    p.position.set(E.minX - 0.08, y0 + h + 0.45, cz);
    p.rotation.y = -Math.PI / 2;
    g.add(p);
  }

  plant(solid, rects, x, z, y0, s = 1) {
    solid.push({ geo: new THREE.CylinderGeometry(0.28 * s, 0.22 * s, 0.5 * s, 10), x, y: y0 + 0.25 * s, z, c: 0x8d6e63 });
    solid.push({ geo: new THREE.IcosahedronGeometry(0.42 * s, 0), x, y: y0 + 0.82 * s, z, c: 0x3f9e4d });
    solid.push({ geo: new THREE.IcosahedronGeometry(0.3 * s, 0), x: x + 0.12 * s, y: y0 + 1.15 * s, z, c: 0x4cb35b });
    rects.push({ minX: x - 0.3, maxX: x + 0.3, minZ: z - 0.3, maxZ: z + 0.3 });
  }

  // ---------- outdoor area (built once; sized for the largest store) ----------
  buildOutside() {
    const g = this.outside;
    const at = asphaltTexture().clone();
    at.needsUpdate = true;
    at.repeat.set(20, 14);
    const lot = new THREE.Mesh(new THREE.PlaneGeometry(80, 44), new THREE.MeshStandardMaterial({ map: at }));
    lot.rotation.x = -Math.PI / 2;
    lot.position.set(0, -0.02, 18);
    lot.receiveShadow = true;
    g.add(lot);
    const gt = grassTexture().clone();
    gt.needsUpdate = true;
    gt.repeat.set(90, 90);
    const grass = new THREE.Mesh(new THREE.PlaneGeometry(300, 300), new THREE.MeshStandardMaterial({ map: gt }));
    grass.rotation.x = -Math.PI / 2;
    grass.position.set(0, -0.05, -10);
    grass.receiveShadow = true;
    g.add(grass);
    const parts = [];
    // sidewalk
    parts.push({ w: 52, h: 0.12, d: 3.2, x: 0, y: 0.0, z: 1.6, c: 0xc9c9c4 });
    parts.push({ w: 52, h: 0.14, d: 0.2, x: 0, y: 0.0, z: 3.2, c: 0xa6a6a0 });
    // ground under building footprint (concrete)
    parts.push({ w: 48, h: 0.04, d: 32, x: 0, y: -0.02, z: -15, c: 0xb5b5ad });
    // parking lines
    for (let i = 0; i < 14; i++) {
      const x = -24 + i * 3.4;
      if (x > -1 && x < 11) continue;
      parts.push({ w: 0.12, h: 0.01, d: 4.6, x, y: 0.0, z: 8.6, c: 0xf2f2f2 });
    }
    // trees around
    const treeSpots = [];
    for (let i = 0; i < 9; i++) treeSpots.push([-36 + i * 9, 26]);
    for (let i = 0; i < 6; i++) treeSpots.push([-30, -i * 7]);
    for (let i = 0; i < 6; i++) treeSpots.push([30, -i * 7]);
    for (let i = 0; i < 8; i++) treeSpots.push([-28 + i * 8, -36]);
    for (const [x, z] of treeSpots) {
      parts.push({ geo: new THREE.CylinderGeometry(0.18, 0.25, 2.2, 8), x, y: 1.1, z, c: 0x6d4c33 });
      parts.push({ geo: new THREE.IcosahedronGeometry(1.5, 0), x, y: 3.0, z, c: 0x3e8e41 });
      parts.push({ geo: new THREE.IcosahedronGeometry(1.1, 0), x: x + 0.5, y: 3.9, z: z + 0.3, c: 0x4caf50 });
      this.outsideRects.push({ minX: x - 0.4, maxX: x + 0.4, minZ: z - 0.4, maxZ: z + 0.4 });
    }
    // lamp posts
    for (const x of [-20, -8, 14, 24]) {
      parts.push({ geo: new THREE.CylinderGeometry(0.08, 0.1, 5, 8), x, y: 2.5, z: 4.2, c: 0x39424e });
      parts.push({ w: 0.9, h: 0.12, d: 0.3, x: x + 0.35, y: 5, z: 4.2, c: 0x39424e });
      this.outsideRects.push({ minX: x - 0.2, maxX: x + 0.2, minZ: 4.0, maxZ: 4.4 });
    }
    // parked cars
    const carColors = [0xe63946, 0x1d3557, 0xf1faee, 0x2a9d8f, 0xe9c46a, 0x6c757d, 0x8338ec, 0xffb703];
    let ci = 0;
    for (let i = 0; i < 14; i++) {
      const x = -24 + i * 3.4 + 1.7;
      if (x > -2 && x < 12) continue;
      if (Math.random() < 0.3) continue;
      const z = 8.6;
      const c = carColors[ci++ % carColors.length];
      parts.push({ w: 1.8, h: 0.7, d: 4.0, x, y: 0.55, z, c });
      parts.push({ w: 1.6, h: 0.55, d: 2.2, x, y: 1.15, z: z + 0.2, c: 0x2b3440 });
      parts.push({ w: 1.62, h: 0.1, d: 2.0, x, y: 1.45, z: z + 0.2, c });
      for (const [wx, wz] of [[-0.85, 1.3], [0.85, 1.3], [-0.85, -1.3], [0.85, -1.3]]) {
        parts.push({ geo: new THREE.CylinderGeometry(0.34, 0.34, 0.25, 12), rz: Math.PI / 2, x: x + wx, y: 0.34, z: z + wz, c: 0x1a1a1a });
      }
      this.outsideRects.push({ minX: x - 1.0, maxX: x + 1.0, minZ: z - 2.1, maxZ: z + 2.1 });
    }
    // cart corral
    parts.push({ w: 3, h: 0.9, d: 0.06, x: 13, y: 0.45, z: 5.2, c: 0xc0c6cc });
    parts.push({ w: 3, h: 0.9, d: 0.06, x: 13, y: 0.45, z: 6.6, c: 0xc0c6cc });
    this.outsideRects.push({ minX: 11.5, maxX: 14.5, minZ: 5.1, maxZ: 6.7 });
    const merged = mergeParts(parts);
    const m = new THREE.Mesh(merged, new THREE.MeshStandardMaterial({ vertexColors: true }));
    m.castShadow = true;
    m.receiveShadow = true;
    g.add(m);
    // distant hills ring
    const hills = new THREE.Mesh(new THREE.CylinderGeometry(150, 150, 14, 40, 1, true), new THREE.MeshBasicMaterial({ color: 0x8fbf8a, side: THREE.BackSide, fog: true }));
    hills.position.set(0, 4, -10);
    g.add(hills);
  }

  setFloorVisibility(floor) {
    this.floorGroups.forEach((g, i) => (g.visible = i === floor));
  }

  setOpenSign(open, force = false) {
    if (!this.signMesh) {
      this.signOpen = open;
      return;
    }
    if (this.signOpen === open && !force) return;
    this.signOpen = open;
    if (this.signTex) this.signTex.dispose();
    this.signTex = signTexture(open ? 'OPEN' : 'CLOSED', { bg: open ? '#1fa64a' : '#c0392b', fg: '#fff', w: 512, h: 220, font: 'bold 130px', border: '#ffffff' });
    const mat = new THREE.MeshBasicMaterial({ map: this.signTex });
    if (this.signMat) this.signMat.dispose();
    this.signMat = mat;
    this.signMesh.material[4] = mat;
    this.signMesh.material[5] = mat;
  }

  updateDoors(dt, wantOpen) {
    if (!this.doorL) return;
    const target = wantOpen ? 1 : 0;
    this.doorOpen += (target - this.doorOpen) * Math.min(1, dt * 6);
    const off = this.doorOpen * (DOOR.w / 2 - 0.1);
    this.doorL.position.x = DOOR.x - DOOR.w / 4 - off;
    this.doorR.position.x = DOOR.x + DOOR.w / 4 + off;
  }
}

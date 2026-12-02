// End-to-end smoke test: builds nothing itself — run `npm run build` first.
// Serves dist/ with `vite preview`, drives the real game in headless Chrome and plays through
// the core loop (order → carry → stock → open → serve → pay), days, expansions, mall, prestige and save/load.
import { preview } from 'vite';
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import path from 'node:path';

const CHROME_PATHS = [
  process.env.CHROME_PATH,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium-browser',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
].filter(Boolean);
const exe = CHROME_PATHS.find((p) => fs.existsSync(p));
if (!exe) {
  console.error('No Chrome/Edge found. Set CHROME_PATH.');
  process.exit(1);
}
const shots = path.resolve('tests/screenshots');
fs.mkdirSync(shots, { recursive: true });

const server = await preview({ preview: { port: 4179, strictPort: false }, logLevel: 'silent' });
const url = server.resolvedUrls.local[0] + '?nosdk';
const browser = await puppeteer.launch({
  executablePath: exe,
  headless: 'new',
  args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--window-size=1280,720', '--autoplay-policy=no-user-gesture-required'],
  defaultViewport: { width: 1280, height: 720 },
  protocolTimeout: 300000,
});
const page = await browser.newPage();
page.setDefaultTimeout(120000);
const errors = [];
page.on('console', (m) => {
  if (m.type() === 'error') errors.push('console: ' + m.text());
});
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));

let failures = 0;
const check = (cond, msg) => {
  if (cond) console.log('  ✔', msg);
  else {
    failures++;
    console.log('  ✘', msg);
  }
};
const shot = (name) => page.screenshot({ path: path.join(shots, name + '.png') });
// advance the simulation by `sec` seconds in fixed steps (fast-forward)
const sim = (sec, step = 0.05) => page.evaluate((sec, step) => {
  const g = window.__game;
  for (let t = 0; t < sec; t += step) {
    if (!g.paused) g.update(step);
    g.storeRenderer.update();
    g.storeRenderer.lastProductBuild = 0;
  }
}, sec, step);

try {
  console.log('Loading', url);
  await page.goto(url, { waitUntil: 'load', timeout: 180000 });
  await page.waitForFunction(() => window.__game && document.querySelector('.menu-screen'), { timeout: 180000 });
  await page.evaluate(() => localStorage.clear());
  await shot('01-menu');
  check(true, 'main menu shown');

  // Start a new game via the real button
  await page.click('[data-m="new"]');
  await new Promise((r) => setTimeout(r, 500));
  check(await page.evaluate(() => window.__game.started), 'game started');
  // close welcome modal
  await page.evaluate(() => document.querySelector('[data-act="go"]')?.click());
  await shot('02-start');

  console.log('Core loop');
  const r1 = await page.evaluate(() => {
    const g = window.__game;
    g.ui.closeAllModals();
    const before = g.state.money;
    g.ui.tablet.show('order');
    const btn = document.querySelector('[data-act="order"][data-p="snacks_0"]');
    btn.click();
    return { before, after: g.state.money, orders: g.state.orders.length };
  });
  check(r1.orders === 1 && r1.after < r1.before, 'ordered a box via tablet UI');
  await shot('03-tablet');
  await page.evaluate(() => window.__game.ui.tablet.close());
  await sim(10);
  const boxOk = await page.evaluate(() => window.__game.state.boxes.length === 1);
  check(boxOk, 'box delivered to dock');

  // walk to the box: put the player near it and look at it, then use the real interaction code
  const pick = await page.evaluate(() => {
    const g = window.__game;
    const b = g.state.boxes[0];
    g.player.pos.set(b.x, 0, b.z + 1.6);
    g.player.yaw = 0;
    g.player.pitch = -0.75;
    g.player.applyCamera();
    g.world.scene.updateMatrixWorld(true);
    g.interact.scan();
    const t = g.interact.target;
    if (t) g.interact.use(t, true);
    return { kind: t && t.kind, held: !!g.player.held };
  });
  check(pick.kind === 'box' && pick.held, `picked up box via raycast (${pick.kind})`);

  const stock = await page.evaluate(() => {
    const g = window.__game;
    const f = g.state.fixtures.find((x) => x.type === 'shelf');
    g.player.pos.set(f.x, 0, f.z + 1.4);
    g.player.yaw = 0;
    g.player.pitch = -0.45;
    g.player.applyCamera();
    g.interact.scan();
    const t = g.interact.target;
    let n = 0;
    for (let i = 0; i < 40 && g.player.held; i++) {
      g.interact.scan();
      if (g.interact.target) g.interact.use(g.interact.target, i === 0);
      n++;
    }
    return { kind: t && t.kind, ok: t && t.ok, held: !!g.player.held, stocked: g.state.meta.stats.itemsStocked, label: t && t.label };
  });
  check(stock.kind === 'section' && stock.stocked >= 10 && !stock.held, `stocked shelf via raycast (${stock.stocked} items, ${stock.label})`);
  await sim(0.2);
  await shot('04-stocked');

  // Order and stock beverages directly through systems to fill store
  await page.evaluate(() => {
    const g = window.__game;
    g.boxes.order('beverages_0', 2);
    g.boxes.order('snacks_1', 1);
  });
  await sim(12);
  await page.evaluate(() => {
    const g = window.__game;
    for (const b of [...g.state.boxes]) {
      const t = g.store.findRestockTarget(b.pid, new Set());
      if (!t) continue;
      while (b.qty > 0 && g.store.stockOne(t.f, t.li, b.pid)) b.qty--;
      g.boxes.remove(b);
    }
  });

  // Open the store with the sign (raycast)
  const opened = await page.evaluate(() => {
    const g = window.__game;
    const sm = g.builder.signMesh.position;
    g.player.pos.set(sm.x, 0, -2.2);
    g.player.yaw = 0;
    g.player.yaw = Math.PI * 0; // facing -z, sign is at z=-0.25 behind... turn around
    g.player.yaw = Math.PI;
    g.player.pitch = 0.15;
    g.player.applyCamera();
    g.interact.scan();
    const t = g.interact.target;
    if (t) g.interact.use(t, true);
    return { kind: t && t.kind, open: g.state.open };
  });
  check(opened.open, `opened store via sign (${opened.kind})`);

  await sim(70);
  const shop = await page.evaluate(() => {
    const g = window.__game;
    return { customers: g.customers.count, states: g.customers.list.map((c) => c.state), queue: g.checkout.list[0].queue.length };
  });
  check(shop.customers > 0, `customers spawned (${shop.customers}: ${shop.states.join(',')})`);
  await page.evaluate(() => {
    const g = window.__game;
    g.player.pos.set(-3.95, 0, -2.6);
    g.player.yaw = -Math.PI / 2 + 0.6;
    g.player.pitch = -0.5;
    g.player.applyCamera();
  });
  await sim(0.1);
  await shot('05-customers');

  // serve everybody at checkout 0 as the player, using the real interaction path
  let served = 0;
  for (let k = 0; k < 40; k++) {
    const r = await page.evaluate(() => {
      const g = window.__game;
      const co = g.checkout.list[0];
      if (co.stage === 'scanning') g.checkout.scanNext(co, true);
      else if (co.stage === 'payment') g.checkout.pay(co, true);
      return g.state.meta.stats.customersServed;
    });
    served = r;
    await sim(1.5);
  }
  check(served >= 1, `served customers (${served})`);
  const money = await page.evaluate(() => ({ rev: window.__game.state.meta.stats.revenue, xp: window.__game.state.xp, lvl: window.__game.state.level }));
  check(money.rev > 0, `revenue earned ${money.rev.toFixed(2)} (level ${money.lvl})`);

  // Raycast scan of counter items
  const scanTest = await page.evaluate(() => {
    const g = window.__game;
    const co = g.checkout.list[0];
    const it = co.items.find((x) => x.mesh && !x.scanned);
    if (!it) return 'no items';
    const p = it.mesh.position;
    g.player.pos.set(co.x - 1.0, 0, p.z);
    g.player.yaw = -Math.PI / 2;
    g.player.pitch = -Math.atan2(1.65 - p.y, 1.0);
    g.player.applyCamera();
    g.interact.scan();
    return g.interact.target ? g.interact.target.kind : 'none';
  });
  console.log('  · counter raycast:', scanTest);

  console.log('Day cycle');
  await page.evaluate(() => {
    const g = window.__game;
    g.state.time = 1255;
  });
  for (let i = 0; i < 60; i++) {
    await page.evaluate(() => {
      const g = window.__game;
      for (const co of g.checkout.list) {
        for (let k = 0; k < 6; k++) {
          if (co.stage === 'scanning') g.checkout.scanNext(co, true);
          else if (co.stage === 'payment') g.checkout.pay(co, true);
        }
      }
    });
    await sim(2);
    if (await page.evaluate(() => window.__game.paused)) break;
  }
  const rep = await page.evaluate(() => ({ paused: window.__game.paused, day: window.__game.state.day, modal: !!document.querySelector('.report-table'),
    left: window.__game.customers.list.map((c) => c.state + ':' + Math.round(c.patience)).join(','), time: window.__game.state.time }));
  if (!rep.modal) console.log('  · still in store at', rep.time, rep.left);
  check(rep.modal && rep.day === 2, `day report shown, now day ${rep.day}`);
  await shot('06-report');
  await page.evaluate(() => document.querySelector('[data-act="next"]').click());
  await new Promise((r) => setTimeout(r, 300));
  check(!(await page.evaluate(() => window.__game.paused)), 'resumed after report');

  console.log('Staff & automation');
  const staff = await page.evaluate(() => {
    const g = window.__game;
    g.state.money = 1e6;
    g.state.level = 12;
    g.staff.hire('cashier');
    g.staff.hire('stocker');
    g.staff.hire('cleaner');
    g.staff.hire('manager');
    g.economy.buyLicense('canned');
    g.economy.buyUpgrade('marketing');
    g.day.setOpen(true);
    return g.state.staff.map((s) => s.role).join(',');
  });
  check(staff === 'cashier,stocker,cleaner,manager', 'hired staff: ' + staff);
  await sim(90);
  const auto = await page.evaluate(() => {
    const g = window.__game;
    return { served: g.state.meta.stats.customersServed, stocked: g.state.meta.stats.itemsStocked, orders: g.managerOrders || 0, litter: g.state.litter.length };
  });
  check(auto.served > served, `cashier served customers automatically (${auto.served})`);
  console.log('  · automation', auto);
  await shot('07-staff');

  console.log('Expansions');
  for (let st = 1; st <= 6; st++) {
    await page.evaluate(() => {
      const g = window.__game;
      g.state.money = 1e9;
      g.state.level = 50;
      g.economy.buyExpansion();
    });
    await sim(3);
    const s = await page.evaluate(() => window.__game.state.stage);
    check(s === st, `expanded to stage ${s}`);
  }
  await page.evaluate(() => {
    const g = window.__game;
    g.player.pos.set(4, 0, 10);
    g.player.yaw = 0;
    g.player.pitch = 0.18;
    g.player.applyCamera();
  });
  await sim(0.1);
  await shot('08-megamall-exterior');

  // fill floor 1 with fixtures & dept products; customers go upstairs
  const up = await page.evaluate(() => {
    const g = window.__game;
    g.economy.buyLicense('electronics');
    const slots = g.store.emptySlots(1).slice(0, 4);
    for (const sl of slots) g.store.placeFixture(sl, 'display');
    const f = g.state.fixtures.find((x) => x.floor === 1);
    for (let i = 0; i < 10; i++) g.store.stockOne(f, 0, 'electronics_0');
    // elevator ride
    g.player.pos.set(16.3, 0, -4);
    g.interact.scan();
    const t = g.interact.target;
    return { fixtures: g.state.fixtures.filter((x) => x.floor === 1).length, elevator: t && t.kind };
  });
  check(up.fixtures >= 1, `placed fixtures on 2nd floor (${up.fixtures})`);
  check(up.elevator === 'elevator', 'elevator prompt available');
  await page.evaluate(() => window.__game.interact.rideElevator(1));
  await new Promise((r) => setTimeout(r, 700));
  await sim(30);
  check(await page.evaluate(() => window.__game.player.floor === 1), 'rode elevator to floor 2');
  await page.evaluate(() => {
    const g = window.__game;
    g.player.pos.set(1, 0, -5.5);
    g.player.yaw = 0;
    g.player.pitch = -0.2;
    g.player.applyCamera();
  });
  await sim(0.1);
  await shot('09-floor2');

  const mall = await page.evaluate(() => {
    const g = window.__game;
    g.player.setFloor(2, 10, -12);
    const ok = g.mall.lease(0, 'coffee') && g.mall.lease(1, 'arcade');
    g.player.pos.set(-9, 0, -14);
    g.player.yaw = 0.3;
    g.player.pitch = 0;
    g.player.applyCamera();
    return { ok, rent: g.economy.totalMallRentPerMin() };
  });
  check(mall.ok && mall.rent > 0, `leased mall units, rent ${mall.rent}/min`);
  await sim(5);
  await shot('10-mall');

  console.log('Save / load');
  const saved = await page.evaluate(() => {
    const g = window.__game;
    g.player.setFloor(0, 4, -3);
    g.save();
    return { money: g.state.money, stage: g.state.stage, fixtures: g.state.fixtures.length, staff: g.state.staff.length };
  });
  await page.reload({ waitUntil: 'load', timeout: 180000 });
  await page.waitForFunction(() => window.__game && document.querySelector('.menu-screen'), { timeout: 180000 });
  await page.click('[data-m="continue"]');
  await new Promise((r) => setTimeout(r, 500));
  const loaded = await page.evaluate(() => {
    const g = window.__game;
    g.ui.closeAllModals();
    return { money: g.state.money, stage: g.state.stage, fixtures: g.state.fixtures.length, staff: g.state.staff.length };
  });
  check(loaded.stage === saved.stage && loaded.fixtures === saved.fixtures && loaded.staff === saved.staff && Math.abs(loaded.money - saved.money) < saved.money * 0.01 + 5,
    `save restored (stage ${loaded.stage}, ${loaded.fixtures} fixtures, ${loaded.staff} staff)`);
  await sim(20);

  console.log('Prestige');
  const pr = await page.evaluate(() => {
    const g = window.__game;
    g.state.run.revenue = 5e6;
    const t = g.progress.tokensForPrestige();
    g.prestige();
    return { t, tokens: g.state.meta.prestige.tokens, stage: g.state.stage, money: g.state.money };
  });
  check(pr.tokens >= pr.t && pr.stage === 0, `prestige gave ${pr.tokens} tokens and reset to stage ${pr.stage}`);
  const perk = await page.evaluate(() => window.__game.progress.buyPerk('profit'));
  check(perk, 'bought a franchise perk');
  await sim(10);

  // Tablet tabs all render
  const tabs = await page.evaluate(() => {
    const g = window.__game;
    g.ui.closeAllModals();
    const out = [];
    for (const t of ['order', 'prices', 'depts', 'build', 'staff', 'upgrades', 'goals', 'franchise', 'stats']) {
      g.ui.tablet.show(t);
      g.ui.tablet.render(true);
      out.push(t + ':' + (document.querySelector('#tb-body').innerHTML.length > 100));
      g.ui.tablet.close();
    }
    return out.join(' ');
  });
  check(!tabs.includes('false'), 'all tablet tabs render: ' + tabs);
  await page.evaluate(() => window.__game.ui.tablet.show('goals'));
  await shot('11-goals');
  await page.evaluate(() => window.__game.ui.tablet.close());

  // corrupted save recovery
  const corrupted = await page.evaluate(() => {
    window.__game.started = false;
    localStorage.setItem('megastoretycoon_save_v1', '{"version":1,"money":"lots","fixtures":[{"type":"nope"}],"stage":99,"boxes":[{"pid":"x"}]}');
    return true;
  });
  await page.reload({ waitUntil: 'load', timeout: 180000 });
  await page.waitForFunction(() => window.__game && document.querySelector('.menu-screen'), { timeout: 180000 });
  const rec = await page.evaluate(() => ({ money: window.__game.state.money, stage: window.__game.state.stage }));
  check(corrupted && Number.isFinite(rec.money) && rec.stage === 6, `corrupted save repaired (money ${rec.money}, stage ${rec.stage})`);

  const perf = await page.evaluate(() => window.__game.debugInfo());
  console.log('  · debug', perf);

  console.log('Mobile / touch');
  const mp = await browser.newPage();
  mp.on('pageerror', (e) => errors.push('mobile pageerror: ' + e.message));
  await mp.emulate({ viewport: { width: 844, height: 390, isMobile: true, hasTouch: true, isLandscape: true, deviceScaleFactor: 2 }, userAgent: 'Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Mobile Safari/537.36' });
  await mp.goto(url, { waitUntil: 'load', timeout: 180000 });
  await mp.waitForFunction(() => window.__game && document.querySelector('.menu-screen'), { timeout: 180000 });
  await mp.evaluate(() => { window.__game.started = false; localStorage.clear(); });
  await mp.reload({ waitUntil: 'load', timeout: 180000 });
  await mp.waitForFunction(() => window.__game && document.querySelector('.menu-screen'), { timeout: 180000 });
  await mp.tap('[data-m]:not([data-m="help"]):not([data-m="settings"])');
  await new Promise((r) => setTimeout(r, 600));
  await mp.evaluate(() => document.querySelector('[data-act="go"]')?.click());
  const mob = await mp.evaluate(() => ({ touch: window.__game.input.touch, started: window.__game.started, ctrls: !!document.querySelector('#touch-controls:not(.hidden)') }));
  check(mob.touch && mob.started && mob.ctrls, 'touch controls active on mobile');
  // walk forward with the virtual joystick
  const z0 = await mp.evaluate(() => window.__game.player.pos.z);
  await mp.evaluate(() => { window.__game.input.joy.y = -1; });
  await new Promise((r) => setTimeout(r, 800));
  await mp.evaluate(() => { window.__game.input.joy.y = 0; });
  const z1 = await mp.evaluate(() => window.__game.player.pos.z);
  check(z1 < z0 - 0.5, `joystick moves player (${z0.toFixed(2)} → ${z1.toFixed(2)})`);
  await mp.screenshot({ path: path.join(shots, '12-mobile.png') });
  await mp.close();
} catch (err) {
  failures++;
  console.error('TEST CRASHED', err);
  await shot('crash').catch(() => {});
}

const realErrors = errors.filter((e) => !/favicon|net::ERR/i.test(e));
check(realErrors.length === 0, `no runtime errors (${realErrors.length})`);
if (realErrors.length) console.log(realErrors.slice(0, 15).join('\n'));
await browser.close();
await server.httpServer.close();
console.log(failures ? `\n${failures} check(s) FAILED` : '\nALL CHECKS PASSED');
process.exit(failures ? 1 : 0);

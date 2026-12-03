// Builds everything needed for a CrazyGames submission into ./publish:
//   publish/mega-store-tycoon-crazygames.zip   -> upload this (index.html at the zip root)
//   publish/game/                              -> the same build, unzipped (for local testing)
//   publish/covers/                            -> cover art rendered from the real game (1920x1080, 800x1200, 800x800)
//   publish/screenshots/                       -> 1920x1080 gameplay screenshots
// Usage: npm run publish        (needs Chrome or Edge installed; set CHROME_PATH if not found)
import { build, preview } from 'vite';
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const ROOT = path.resolve('.');
const OUT = path.join(ROOT, 'publish');
const DIST = path.join(ROOT, 'dist');

// ---------- minimal ZIP writer (deflate) ----------
const CRC = new Uint32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function walk(dir, base = dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    return e.isDirectory() ? walk(p, base) : [path.relative(base, p).split(path.sep).join('/')];
  });
}
function zipDir(dir, outFile) {
  const files = walk(dir).sort((a, b) => (a === 'index.html' ? -1 : b === 'index.html' ? 1 : a.localeCompare(b)));
  const locals = [];
  const centrals = [];
  let offset = 0;
  const d = new Date();
  const dosTime = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1);
  const dosDate = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
  for (const name of files) {
    const data = fs.readFileSync(path.join(dir, name));
    const comp = zlib.deflateRawSync(data, { level: 9 });
    const crc = crc32(data);
    const nameBuf = Buffer.from(name, 'utf8');
    const lh = Buffer.alloc(30);
    lh.writeUInt32LE(0x04034b50, 0);
    lh.writeUInt16LE(20, 4);
    lh.writeUInt16LE(0x0800, 6);
    lh.writeUInt16LE(8, 8);
    lh.writeUInt16LE(dosTime, 10);
    lh.writeUInt16LE(dosDate, 12);
    lh.writeUInt32LE(crc, 14);
    lh.writeUInt32LE(comp.length, 18);
    lh.writeUInt32LE(data.length, 22);
    lh.writeUInt16LE(nameBuf.length, 26);
    lh.writeUInt16LE(0, 28);
    locals.push(lh, nameBuf, comp);
    const ch = Buffer.alloc(46);
    ch.writeUInt32LE(0x02014b50, 0);
    ch.writeUInt16LE(20, 4);
    ch.writeUInt16LE(20, 6);
    ch.writeUInt16LE(0x0800, 8);
    ch.writeUInt16LE(8, 10);
    ch.writeUInt16LE(dosTime, 12);
    ch.writeUInt16LE(dosDate, 14);
    ch.writeUInt32LE(crc, 16);
    ch.writeUInt32LE(comp.length, 20);
    ch.writeUInt32LE(data.length, 24);
    ch.writeUInt16LE(nameBuf.length, 28);
    ch.writeUInt32LE(offset, 42);
    centrals.push(ch, nameBuf);
    offset += 30 + nameBuf.length + comp.length;
  }
  const cd = Buffer.concat(centrals);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(files.length, 8);
  end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(cd.length, 12);
  end.writeUInt32LE(offset, 16);
  fs.writeFileSync(outFile, Buffer.concat([...locals, cd, end]));
  return files.length;
}

// ---------- 1. build ----------
console.log('1/4 Building production bundle...');
await build({ logLevel: 'warn' });
const html = fs.readFileSync(path.join(DIST, 'index.html'), 'utf8');
if (/importmap|localhost|\/src\//.test(html)) throw new Error('dist/index.html still references dev-only paths');

// ---------- 2. package ----------
console.log('2/4 Packaging...');
fs.mkdirSync(OUT, { recursive: true });
fs.rmSync(path.join(OUT, 'game'), { recursive: true, force: true });
fs.cpSync(DIST, path.join(OUT, 'game'), { recursive: true });
const zipPath = path.join(OUT, 'mega-store-tycoon-crazygames.zip');
const count = zipDir(DIST, zipPath);
const zipKB = Math.round(fs.statSync(zipPath).size / 1024);
console.log(`   ${path.relative(ROOT, zipPath)}  (${count} files, ${zipKB} KB)`);

// ---------- 3. art ----------
console.log('3/4 Rendering cover art and screenshots (software rendering, takes a few minutes)...');
const exe = [process.env.CHROME_PATH, 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe', '/usr/bin/google-chrome', '/usr/bin/chromium-browser', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome']
  .filter(Boolean).find((p) => fs.existsSync(p));
if (!exe) {
  console.log('   No Chrome/Edge found: skipping art. Set CHROME_PATH and re-run to generate covers.');
} else {
  const server = await preview({ preview: { port: 4190 }, logLevel: 'silent' });
  const url = server.resolvedUrls.local[0] + '?nosdk';
  const browser = await puppeteer.launch({ executablePath: exe, headless: 'new', protocolTimeout: 600000,
    args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--hide-scrollbars'] });
  const page = await browser.newPage();
  page.setDefaultTimeout(300000);
  page.on('pageerror', (e) => console.log('   page error:', e.message));
  await page.setViewport({ width: 1920, height: 1080 });
  await page.goto(url, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__gameBooted && document.querySelector('.menu-screen'));
  await page.evaluate(() => localStorage.clear());

  // Build a busy, good-looking store: expand, license, fill every slot, stock it, hire staff, let shoppers in.
  await page.evaluate((stage) => {
    const g = window.__game;
    g.state.meta.daily.loginClaimed = true;
    g.state.meta.tutorialDone = true;
    g.state.meta.milestone = 12;
    g.ui.hideMainMenu();
    g.startPlaying(false);
    g.ui.closeAllModals();
    const s = g.state;
    s.money = 1e10;
    s.level = 40;
    for (let i = s.stage; i < stage; i++) g.economy.buyExpansion();
    for (const c of ['canned', 'cereal', 'dairy', 'produce', 'bakery', 'pasta', 'frozen', 'condiments', 'candy', 'household', 'personal', 'meat', 'electronics', 'clothing', 'toys']) g.economy.buyLicense(c);
    g.economy.buyUpgrade('shelfDepth');
    const plan = { shelf: ['snacks', 'canned', 'cereal', 'pasta', 'condiments', 'candy', 'household', 'personal'], fridge: ['beverages', 'dairy', 'meat'], freezer: ['frozen'], produce: ['produce'], bakery: ['bakery'] };
    const order = ['shelf', 'shelf', 'fridge', 'shelf', 'produce', 'shelf', 'bakery', 'shelf', 'freezer', 'shelf', 'fridge', 'shelf'];
    let k = 0;
    for (const slot of g.store.emptySlots(0)) g.store.placeFixture(slot, order[k++ % order.length]);
    for (const f of s.fixtures) {
      const cats = plan[f.type] || ['snacks'];
      f.levels.forEach((lv, li) => {
        const cat = cats[(f.id + li) % cats.length];
        const prods = window.__game.economy.unlockedProducts().filter((p) => p.cat === cat && p.fixture === f.type);
        if (!prods.length) return;
        const p = prods[(f.id * 3 + li) % prods.length];
        lv.pid = p.id;
        lv.qty = Math.floor(g.store.capacity(f) * (0.7 + ((f.id + li) % 4) * 0.1));
      });
    }
    for (let i = 0; i < 3; i++) g.economy.buyCheckout();
    for (let i = 0; i < 3; i++) g.staff.hire('cashier');
    for (let i = 0; i < 2; i++) g.staff.hire('stocker');
    g.staff.hire('cleaner');
    for (let i = 0; i < 6; i++) g.boxes.order('snacks_0', 1);
    s.time = 13 * 60 + 20;
    g.day.setOpen(true);
    g.storeRenderer.markFixtures();
    for (let i = 0; i < 26; i++) g.customers.spawn();
    for (let t = 0; t < 55; t += 0.05) g.update(0.05);
    for (const l of [...s.litter]) g.litter.clean(l, false);
    g.storeRenderer.update();
    g.storeRenderer.lastProductBuild = 0;
    g.storeRenderer.dirtyProducts = true;
    g.storeRenderer.update();
    g.paused = true;
    g.ui.showHud(false);
    g.input.setTouchVisible(false);
    for (const t of document.querySelectorAll('.toast, .banner')) t.remove();
  }, 3);

  const camera = async (pos, look, fov = 60) => {
    await page.evaluate((pos, look, fov) => {
      const g = window.__game;
      g.ui.closeAllModals();
      g.paused = true;
      const cam = g.world.camera;
      cam.fov = fov;
      cam.position.set(...pos);
      cam.lookAt(...look);
      cam.updateProjectionMatrix();
      g.arrow.visible = false;
      g.world.setDaylight(0.42, true);
      g.player.floor = 0;
      g.onFloorChanged();
    }, pos, look, fov);
    await new Promise((r) => setTimeout(r, 2500));
  };

  const shots = path.join(OUT, 'screenshots');
  const covers = path.join(OUT, 'covers');
  fs.mkdirSync(shots, { recursive: true });
  fs.mkdirSync(covers, { recursive: true });

  const overlay = (variant) => page.evaluate((variant) => {
    document.getElementById('cover-overlay')?.remove();
    if (!variant) return;
    const css = `
      #cover-overlay{position:fixed;inset:0;z-index:999;pointer-events:none;font-family:'Barlow Condensed','Arial Narrow',sans-serif;text-transform:uppercase}
      #cover-overlay .wrap{position:absolute;display:flex;flex-direction:column;gap:10px}
      #cover-overlay .t1{font-weight:800;color:#221e19;background:#f5efe2;border:5px solid #221e19;box-shadow:10px 10px 0 #221e19;padding:8px 26px 2px;line-height:.9;align-self:flex-start}
      #cover-overlay .t2{font-weight:800;color:#f5efe2;background:#d2342a;border:5px solid #221e19;box-shadow:10px 10px 0 #221e19;padding:8px 28px 0;line-height:.9;transform:rotate(-3deg);align-self:flex-start}
      #cover-overlay .tag{position:absolute;font-weight:800;color:#221e19;background:#ffcd3c;padding:6px 26px 2px 44px;clip-path:polygon(22px 0,100% 0,100% 100%,22px 100%,0 50%);filter:drop-shadow(6px 6px 0 #221e19)}
      #cover-overlay .vig{position:absolute;inset:0}`;
    const el = document.createElement('div');
    el.id = 'cover-overlay';
    const L = {
      landscape: { vig: 'linear-gradient(90deg,rgba(20,16,12,.55),rgba(20,16,12,0) 55%)', wrap: 'left:90px;top:300px', s1: 120, s2: 170, tag: 'right:90px;bottom:90px;font-size:64px', tagText: 'Build a mega mall' },
      portrait: { vig: 'linear-gradient(180deg,rgba(20,16,12,.6),rgba(20,16,12,0) 45%)', wrap: 'left:60px;top:80px', s1: 92, s2: 128, tag: 'right:50px;bottom:70px;font-size:50px', tagText: 'Corner shop to mall' },
      square: { vig: 'linear-gradient(180deg,rgba(20,16,12,.55),rgba(20,16,12,0) 50%)', wrap: 'left:50px;top:56px', s1: 82, s2: 116, tag: 'right:40px;bottom:46px;font-size:44px', tagText: 'Build a mega mall' },
    }[variant];
    el.innerHTML = `<style>${css}</style><div class="vig" style="background:${L.vig}"></div>
      <div class="wrap" style="${L.wrap}"><div class="t1" style="font-size:${L.s1}px">Mega Store</div><div class="t2" style="font-size:${L.s2}px">Tycoon</div></div>
      <div class="tag" style="${L.tag}">${L.tagText}</div>`;
    document.body.appendChild(el);
  }, variant);

  // gameplay screenshots
  await page.setViewport({ width: 1920, height: 1080 });
  await camera([12.5, 3.4, -3.2], [-2, 0.9, -14], 62);
  await page.screenshot({ path: path.join(shots, '01-aisles.png') });
  await camera([-1, 2.4, -0.8], [-9, 0.6, -5.5], 64);
  await page.screenshot({ path: path.join(shots, '02-checkouts.png') });
  await camera([2.6, 1.7, -13.2], [-3.5, 0.9, -11.6], 58);
  await page.screenshot({ path: path.join(shots, '03-shelves.png') });
  await camera([7, 1.9, -24], [3, 0.4, -27.5], 62);
  await page.screenshot({ path: path.join(shots, '04-loading-dock.png') });
  await camera([26, 11, 26], [0, 2, -12], 55);
  await page.screenshot({ path: path.join(shots, '05-exterior.png') });

  // covers (title overlay on a real in-game render)
  await overlay('landscape');
  await camera([14, 4.2, -2.5], [-3, 0.6, -15], 60);
  await page.screenshot({ path: path.join(covers, 'cover-landscape-1920x1080.png') });
  await page.setViewport({ width: 800, height: 1200 });
  await overlay('portrait');
  await camera([9, 3.6, -3.5], [-2, 0.5, -16], 62);
  await page.screenshot({ path: path.join(covers, 'cover-portrait-800x1200.png') });
  await page.setViewport({ width: 800, height: 800 });
  await overlay('square');
  await camera([12, 3.8, -3], [-2, 0.6, -15], 62);
  await page.screenshot({ path: path.join(covers, 'cover-square-800x800.png') });
  await browser.close();
  await server.httpServer.close();
}

// ---------- 4. summary ----------
console.log('4/4 Done.');
console.log(`
Upload:      publish/mega-store-tycoon-crazygames.zip  (${zipKB} KB)
Covers:      publish/covers/
Screenshots: publish/screenshots/
Form text:   publish/SUBMISSION.md
`);

# 🛒 MEGA STORE TYCOON

A 3D first-person supermarket tycoon for the browser, built with **Three.js** and plain JavaScript (ES modules, bundled by Vite).
You start with a tiny corner shop and grow it into a three-floor **MEGA MALL**.

All models, textures, music and sound effects are generated in code. The only bundled assets are the Barlow, Barlow Condensed and IBM Plex Mono fonts (SIL Open Font License, in `lib/fonts/`) and Three.js (MIT, in `lib/three/`).

---

## 🚀 Launch guide

### Quickest: VS Code Live Server (no install, no build)
1. Open the `Mega Store Tycoon` folder in VS Code.
2. Right-click `index.html` → **Open with Live Server**.

That's all. Three.js is bundled in `lib/three/` and loaded through an import map, so no `npm install` is needed. Any static web server works the same way.
Don't open `index.html` by double-clicking it (`file://`): browsers block ES modules there.

### With Node / Vite
**Requirements:** Node.js 18+ (tested on Node 24) and any modern browser with WebGL.

```bash
npm install        # install dependencies (three, vite, puppeteer-core for tests)
npm run dev        # dev server with hot reload → http://localhost:5173
```

Production build:

```bash
npm run build      # outputs a static site to dist/
npm run preview    # serves dist/ → http://localhost:4173
```

Automated end-to-end test (needs a local Chrome or Edge; set `CHROME_PATH` if it isn't auto-detected):

```bash
npm run build && npm test
```

The test plays the game in headless Chrome. It runs the core loop (order → carry → stock → open → scan → pay), the day cycle and day report, staff automation, all 6 expansions, the elevator, mall leasing, save/load, prestige, recovery from a corrupted save, and mobile touch controls. It fails if any runtime error occurs. Screenshots go to `tests/screenshots/`.

### Publishing on CrazyGames
Run `npm run publish`. It creates the `publish/` folder with everything for submission:
- the upload zip (`index.html` at its root)
- cover art at 1920×1080, 800×1200 and 800×800, rendered from the real game
- gameplay screenshots
- `SUBMISSION.md` with ready-to-paste form text and a requirements checklist

The CrazyGames **SDK v3** loads at runtime (`src/core/CrazySDK.js`) and is wired into:
- `loadingStart` / `loadingStop`, `gameplayStart` / `gameplayStop`
- `happytime` on level-ups, expansions and achievements
- **midgame** ads between days (every second day)
- **rewarded** ads for a 2× income boost, a bonus at the end of the day, and doubled offline earnings

**Launch mode:** `LAUNCH_MODE` in `src/core/CrazySDK.js` is set to `'basic'` for CrazyGames Basic Launch. CrazyGames shows no ads at that stage, so every ad call and rewarded button is switched off. Set it to `'full'` once the game is moved to Full Launch.

When the SDK isn't available (local file, offline, other portals, or `?nosdk` in the URL), everything ad-related hides itself and the game stays fully playable. Arrow keys, Space and Tab don't scroll the page, and the right-click menu is disabled on the canvas.

---

## 🎮 How to play

| Desktop | Mobile | Action |
|---|---|---|
| WASD (+Shift) | Left stick | Move / sprint |
| Mouse | Drag right side | Look |
| Left click / E (hold) | ✋ (hold) | Pick up, stock, scan, pay, build, clean, open store, set price, use elevator, lease mall unit |
| G / Right click | ⬇ | Drop the box you're carrying |
| X | ✖ | Sell an empty fixture / return a box |
| Tab | 📱 | Store tablet |
| Esc / P | ⏸️ | Pause |

**Core loop:**
1. Order stock on the tablet.
2. Boxes arrive at the loading dock.
3. Carry each box to a matching fixture and stock it.
4. Open the store.
5. Customers shop and queue at the checkouts.
6. Scan their items and accept payment.
7. Reinvest the profit.

The 🎯 GOAL card walks new players through all of this.

## 📦 Content
- **250 products** in **25 departments**. Departments are bought as licences; products unlock as you level up.
- **7 fixture types:** shelf, fridge, produce stand, bakery rack, freezer, display table and apparel table. You build them on glowing floor slots.
- **7 store stages:**
  - Corner Shop → Grocery → Supermarket → Hypermarket
  - Department Store (2nd floor + elevator)
  - Shopping Mall (3rd-floor plaza with 6 leasable units)
  - MEGA MALL (12 units)
- **Customer AI:**
  - Five shopper types plus rare VIPs.
  - Shopping lists weighted by demand and daily trends.
  - Price sensitivity compared with a drifting market price.
  - Patience and angry walk-outs, with returned items going back on the shelf.
  - Litter and spills, satisfaction and reputation (★). Reputation drives how many customers come.
- **Staff:**
  - Cashiers run checkouts.
  - Stockers move boxes from the dock to shelves.
  - Cleaners pick up litter.
  - Managers auto-order low stock, auto-price daily and boost staff speed.
  - Each employee can be trained up to level 10. Wages are paid daily.
- **Fresh food spoils:** dairy, produce, bakery and meat lose part of their shelf stock every night (the Cold Chain upgrade reduces it).
- **21 store upgrades** with 130+ levels in total, plus checkouts, fixtures and mall-unit renovations.
- **Progression:**
  - 64 sequential milestones (the first ones double as the tutorial).
  - 33 achievements.
  - 3 daily missions plus a login streak (both reset by real-world date).
  - Special day events: rush hour, holiday shopping, supplier sale, influencer visit, heatwave, festival, health inspection, payday.
  - End-of-day reports with wages and bills.
  - Offline mall rent.
  - **Franchise prestige:** tokens for 8 permanent perks.
- **Saving:**
  - Autosaves every 20 s, when the tab is hidden and when the page closes.
  - Keeps a rolling backup save.
  - Repairs bad saves: invalid or tampered data is cleaned up so progress can never get stuck.

## 🗂️ Architecture

```
src/
  main.js              boot, loading screen, WebGL check, SDK init
  core/                util, EventBus, Save (localStorage + backup), Audio (WebAudio synth + generative music),
                       Input (keyboard/mouse/pointer-lock + touch joystick), CrazySDK wrapper
  data/                products (catalog), gameData (fixtures, stages, upgrades, staff, tenants), progression
  world/               World (renderer/lights), StoreBuilder (building per stage), StoreRenderer (instanced
                       fixtures/products/slots), Meshes, Textures (canvas), NavGrid (A* + smoothing), layout math
  sim/                 State (factory + sanitizer), Economy, Store, Boxes, Checkout, Customers, Staff, Agent,
                       Litter, Mall, DayCycle, Progression
  game/                Game (orchestrator, main loop, save/load), Player (FPS controller), Interaction
  ui/                  UI (HUD, menus, dialogs), Tablet (management tabs), style.css
tests/smoke.mjs        headless end-to-end test
```

**Performance:**
- Fixtures and every product on the shelves are drawn with GPU instancing, and only the floor you're on is rebuilt.
- Static geometry is merged per floor, and the held box is drawn in an overlay pass so it never clips into shelves.
- Quality is set automatically: shadows and a higher pixel ratio on desktop, lighter settings on mobile. You can change it in Settings.

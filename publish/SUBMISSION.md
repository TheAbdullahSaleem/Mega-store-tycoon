# Mega Store Tycoon: CrazyGames submission kit

Everything in this folder is ready to upload. Re-create it any time with `npm run publish`. That rebuilds the game, the zip, the covers and the screenshots.

| File | What it's for |
|---|---|
| `mega-store-tycoon-crazygames.zip` | **The game.** Upload this as the HTML5 build. `index.html` is at the root of the zip. |
| `game/` | The same build, unzipped. Use it for a local check (serve it with any static server). |
| `covers/cover-landscape-1920x1080.png` | Landscape cover (16:9) |
| `covers/cover-portrait-800x1200.png` | Portrait cover (2:3) |
| `covers/cover-square-800x800.png` | Square cover (1:1) |
| `screenshots/*.png` | 1920×1080 in-game shots, for the store page or the optional gameplay video |

**This build is set up for CrazyGames _Basic Launch_.** CrazyGames turns ads off during Basic Launch, so every ad break and every rewarded-ad button is switched off in the game. Players never see a button that does nothing. The SDK is still used for loading and gameplay events, cloud saves and the platform mute button. That's optional in Basic Launch but does no harm, and it means less work for Full Launch.

Cover sizes follow the CrazyGames developer documentation as I know it. If the upload form asks for different dimensions, re-crop from the screenshots, or tell me the sizes and I'll add them to `tools/publish.mjs`.

---

## Submission form: copy and paste

**Title**
Mega Store Tycoon

**Short description (one line)**
Run a corner shop and grow it into a three-floor mega mall: stock shelves, serve customers and hire staff.

**Description**
You inherit a tiny corner shop: three shelves, one fridge and a few hundred dollars in the till. Order stock from your store tablet, haul the boxes in from the loading dock and fill the shelves by hand. Then flip the sign to OPEN.

Customers wander the aisles with their own shopping lists, budgets and patience. Price things too high and they put them back. Make them queue too long and they walk out. Leave litter on the floor and your star rating drops. Scan their items at the till, take the cash and watch the profit roll in.

Reinvest everything:
- 25 departments and 250 products, from snacks and fresh produce to electronics and clothing
- Fridges, freezers, bakery racks, produce stands and display tables
- Cashiers, stockers, cleaners and managers you can train up
- 21 upgrades, from faster scanners to automatic doors and a cold chain for fresh food
- Seven building stages: corner shop, grocery, supermarket, hypermarket, a department store upstairs and finally a mall plaza full of shops you lease out for rent

Daily missions, 64 milestones, 33 achievements, special events like rush days and health inspections, and a franchise system with permanent perks keep the climb going long after the first expansion.

**Controls (desktop)**
- W A S D: walk (Shift to hurry)
- Mouse: look around
- E or left click: use (pick up boxes, stock shelves, scan items, take payment, build, clean, change prices). Hold to repeat.
- G or right click: put a box down
- X: sell an empty fixture or return a box
- Tab: store tablet (order stock, prices, staff, upgrades, goals)
- Esc: pause

**Controls (mobile)**
Left stick to walk, drag on the right side to look. USE does every action (hold it to stock or scan quickly), DROP puts a box down, and SELL appears when there's something to sell. The tablet button sits in the top-right corner.

**Suggested category:** Simulation (or Management / Tycoon if offered)
**Suggested tags:** tycoon, simulation, supermarket, shop, management, business, 3d, first person, casual, building
**Orientation:** Landscape
**Multiplayer:** No
**Language:** English
**Technology:** HTML5 / JavaScript (Three.js / WebGL)
**Content:** suitable for all ages. No violence, no chat, no user-generated content, no external links.

---

## Requirements checklist

These are the points CrazyGames QA usually checks, and how the game handles each one.

| Requirement | Status |
|---|---|
| Runs in the CrazyGames iframe from a relative path | Yes. The build uses relative paths only (`base: './'`). No absolute URLs. |
| Small initial download | Yes. About 1 MB unzipped, about 400 KB zipped. No streaming assets. |
| Loads without errors and shows progress | Yes. Loading bar, then the main menu. Tested end-to-end in Chrome and Edge with zero console errors. |
| CrazyGames SDK v3 | Optional for Basic Launch, but included. Loaded from `sdk.crazygames.com` when hosted. Calls `init`, `loadingStart/Stop`, `gameplayStart/Stop` (menu, pause and end-of-day report stop gameplay) and `happytime` (level-ups, expansions, achievements). |
| No ads in Basic Launch | Yes. `LAUNCH_MODE = 'basic'` in `src/core/CrazySDK.js` turns off every ad request and hides every rewarded button. There are no third-party ads either. |
| Ads (Full Launch only) | Already built and switched off: a **midgame** ad every other day, plus **rewarded** ads for 2× income, a bonus at the end of the day and doubled offline earnings. The game pauses and mutes during ads. |
| Respects the platform mute setting | Yes. Reads `SDK.game.settings.muteAudio` and listens for changes. |
| No sound before the first interaction | Yes. The audio context is created on the first click or key press. |
| Progress saving | Yes. Autosaves every 20 seconds, when the tab is hidden and on close. On CrazyGames it saves through `SDK.data` (cloud save for logged-in players), with localStorage as the fallback and a rolling backup. Corrupt saves are repaired, not lost. |
| Arrow keys, Space and Tab don't scroll the page | Yes. They're prevented while playing. |
| No right-click menu over the game | Yes. Disabled on the canvas. |
| Pointer lock | Click to look around, Esc releases it and opens the pause menu. A "Click to look around" hint shows when the cursor isn't locked. |
| Handles resizing and fullscreen | Yes. Canvas and UI reflow on every resize, and the layouts adapt down to phone landscape. |
| No external links, no other-platform branding, no `alert()` | Yes. None. |
| Works without the SDK (ad blockers) | Yes. SDK failures are caught and the game stays fully playable. |
| Original or licensed assets | All 3D models, textures, music and sound effects are generated in code. Fonts are Barlow, Barlow Condensed and IBM Plex Mono (SIL Open Font License). The engine is Three.js (MIT). License texts ship in `licenses/` inside the zip. |
| Tutorial | The task card walks new players through their first order, stocking, opening and serving, with an on-screen arrow and hints. |
| Mobile | Touch joystick, look, and Use/Drop/Sell buttons, tested in mobile emulation. See the note below. |

---

## Before you press submit

1. **Upload the zip** in the CrazyGames Developer Portal and open the **preview / QA tool** there. Check that:
   - the game loads and the menu appears;
   - you can play the first day through to the end-of-day receipt;
   - there are no ad buttons, and no ads play.
2. **Mobile:** only tick the mobile/tablet boxes if you've played it on a real phone and it runs smoothly. The game picks low graphics on touch devices automatically, but 3D performance varies a lot between phones. Submitting as desktop-only first is the safe choice. You can enable mobile later.
3. **Optional gameplay video:** CrazyGames recommends a short 15–20 second landscape clip. Record yourself playing (stocking, a busy checkout, an expansion) with any screen recorder, such as the Windows Game Bar (Win+G) or OBS.
4. **How Basic Launch works:** the game goes live for a limited audience and is scored on how players respond. That includes how long they play and how many come back. After at least 7 days and 500 plays, CrazyGames decides whether to move it to Full Launch. The first ten minutes matter most, so play your own first session as a new player and smooth out anything confusing.
5. **If you're moved to Full Launch:** open `src/core/CrazySDK.js`, change `LAUNCH_MODE = 'basic'` to `LAUNCH_MODE = 'full'`, run `npm run publish` and upload the new zip. Then test the ads in the QA tool: the end-of-day ad after day 2, the rewarded "Double income" button, and sound going quiet while an ad plays.
6. **Updating later:** change the code, run `npm run publish`, and upload the new zip as a new version.

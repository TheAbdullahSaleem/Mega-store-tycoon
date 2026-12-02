import { Game } from './game/Game.js';
import { CrazySDK } from './core/CrazySDK.js';

const fill = document.getElementById('loading-fill');
const text = document.getElementById('loading-text');
const screen = document.getElementById('loading-screen');

function progress(p, msg) {
  fill.style.width = `${Math.round(p * 100)}%`;
  if (msg) text.textContent = msg;
}

function fatal(msg) {
  text.innerHTML = msg;
  text.style.color = '#ff8b8b';
  text.style.maxWidth = '80vw';
  text.style.textAlign = 'center';
}

function webglAvailable() {
  try {
    const c = document.createElement('canvas');
    return !!(window.WebGLRenderingContext && (c.getContext('webgl2') || c.getContext('webgl')));
  } catch {
    return false;
  }
}

async function boot() {
  progress(0.05, 'Connecting...');
  // Make sure the signage fonts are ready before canvas textures are painted.
  try {
    await Promise.race([
      Promise.all(['800 40px "Barlow Condensed"', '700 20px "Barlow Condensed"', '600 16px "Barlow"', '400 14px "Plex Mono"'].map((f) => document.fonts.load(f))),
      new Promise((r) => setTimeout(r, 2500)),
    ]);
  } catch {
    /* fonts are optional */
  }
  // Never let the ads SDK block startup (offline, blocked, slow network).
  await Promise.race([CrazySDK.init(), new Promise((r) => setTimeout(r, 4000))]);
  CrazySDK.loadingStart();
  if (!webglAvailable()) {
    fatal('Your browser or device does not support WebGL, which this game needs.<br>Please try an up-to-date Chrome, Edge, Firefox or Safari.');
    return;
  }
  const game = new Game(document.getElementById('game-canvas'), document.getElementById('ui-root'));
  try {
    await game.init(progress);
  } catch (err) {
    console.error(err);
    fatal('Something went wrong while starting the game. Please reload the page.<br><small>' + String(err && err.message ? err.message : err) + '</small>');
    return;
  }
  // expose for debugging / automated tests
  window.__game = game;
  window.__gameBooted = true;
  CrazySDK.loadingStop();
  screen.classList.add('fade');
  setTimeout(() => screen.remove(), 600);
  game.showMainMenu();
}

window.addEventListener('error', (e) => console.error('[global]', e.message));
window.addEventListener('unhandledrejection', (e) => console.error('[promise]', e.reason));
boot();

// Thin, failure-proof wrapper around the CrazyGames HTML5 SDK v3.
// The game is fully playable without the SDK (local dev, offline, other portals):
// every call is a no-op when the SDK is missing, and rewarded features hide themselves.
const SDK_URL = 'https://sdk.crazygames.com/crazygames-sdk-v3.js';

// CrazyGames launch stage.
//  'basic' - Basic Launch: CrazyGames disables ads, so every ad button and ad break is turned off.
//            The SDK is still used for loading/gameplay events, cloud saves and platform mute.
//  'full'  - Full Launch: midgame + rewarded ads are enabled. Switch to this (and run
//            `npm run publish`) once CrazyGames moves the game to Full Launch.
export const LAUNCH_MODE = 'basic';

function loadScript(src, timeoutMs) {
  return new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = src;
    s.async = true;
    const timer = setTimeout(() => reject(new Error('SDK load timeout')), timeoutMs);
    s.onload = () => {
      clearTimeout(timer);
      resolve();
    };
    s.onerror = () => {
      clearTimeout(timer);
      reject(new Error('SDK load failed'));
    };
    document.head.appendChild(s);
  });
}

export const CrazySDK = {
  sdk: null,
  environment: 'disabled',
  gameplayActive: false,
  adPlaying: false,
  onMute: null,

  async init() {
    const params = new URLSearchParams(location.search);
    if (params.has('nosdk')) return;
    // Skip the network round-trip during local development (Live Server, vite) unless asked for with ?sdk.
    const host = location.hostname;
    const local = location.protocol === 'file:' || host === 'localhost' || host === '127.0.0.1' || host === '::1' || host === '' || /^192\.168\./.test(host);
    if (local && !params.has('sdk')) return;
    try {
      if (!window.CrazyGames) await loadScript(SDK_URL, 5000);
      if (!window.CrazyGames || !window.CrazyGames.SDK) return;
      await window.CrazyGames.SDK.init();
      this.sdk = window.CrazyGames.SDK;
      this.environment = this.sdk.environment || 'disabled';
      // Respect the platform's mute toggle.
      try {
        const apply = () => this.onPlatformMute && this.onPlatformMute(!!(this.sdk.game.settings && this.sdk.game.settings.muteAudio));
        if (this.sdk.game.addSettingsChangeListener) this.sdk.game.addSettingsChangeListener(apply);
        setTimeout(apply, 0);
      } catch {
        /* older SDK */
      }
    } catch (err) {
      console.info('[CrazySDK] not available:', err.message);
      this.sdk = null;
      this.environment = 'disabled';
    }
  },

  // CrazyGames cloud save (synced for logged-in players, local for guests).
  get data() {
    try {
      return this.environment === 'crazygames' && this.sdk && this.sdk.data ? this.sdk.data : null;
    } catch {
      return null;
    }
  },

  get adsAvailable() {
    if (LAUNCH_MODE !== 'full') return false;
    return !!this.sdk && (this.environment === 'crazygames' || this.environment === 'local');
  },

  _call(fn) {
    if (!this.sdk) return;
    try {
      fn(this.sdk);
    } catch (err) {
      console.warn('[CrazySDK] call failed', err);
    }
  },

  loadingStart() {
    this._call((s) => s.game.loadingStart && s.game.loadingStart());
  },
  loadingStop() {
    this._call((s) => s.game.loadingStop && s.game.loadingStop());
  },
  gameplayStart() {
    if (this.gameplayActive) return;
    this.gameplayActive = true;
    this._call((s) => s.game.gameplayStart());
  },
  gameplayStop() {
    if (!this.gameplayActive) return;
    this.gameplayActive = false;
    this._call((s) => s.game.gameplayStop());
  },
  happytime() {
    this._call((s) => s.game.happytime && s.game.happytime());
  },

  _ad(type) {
    return new Promise((resolve) => {
      if (!this.adsAvailable || this.adPlaying) return resolve(false);
      let done = false;
      const finish = (ok) => {
        if (done) return;
        done = true;
        this.adPlaying = false;
        if (this.onMute) this.onMute(false);
        resolve(ok);
      };
      try {
        this.adPlaying = true;
        this.sdk.ad.requestAd(type, {
          adStarted: () => this.onMute && this.onMute(true),
          adFinished: () => finish(true),
          adError: () => finish(false),
        });
      } catch {
        finish(false);
      }
      // Safety: never leave the game muted / blocked if a callback is lost.
      setTimeout(() => finish(false), 90000);
    });
  },

  midgameAd() {
    return this._ad('midgame');
  },
  rewardedAd() {
    return this._ad('rewarded');
  },
};

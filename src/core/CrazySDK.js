// Thin, failure-proof wrapper around the CrazyGames HTML5 SDK v3.
// The game is fully playable without the SDK (local dev, offline, other portals):
// every call is a no-op when the SDK is missing, and rewarded features hide themselves.
const SDK_URL = 'https://sdk.crazygames.com/crazygames-sdk-v3.js';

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
    // Only talk to the CrazyGames SDK when actually hosted on CrazyGames (or explicitly requested with ?sdk).
    const host = location.hostname;
    const onCG = /crazygames\./i.test(host) || /crazygames\./i.test(document.referrer || '');
    if (!onCG && !params.has('sdk')) return;
    try {
      if (!window.CrazyGames) await loadScript(SDK_URL, 5000);
      if (!window.CrazyGames || !window.CrazyGames.SDK) return;
      await window.CrazyGames.SDK.init();
      this.sdk = window.CrazyGames.SDK;
      this.environment = this.sdk.environment || 'disabled';
    } catch (err) {
      console.info('[CrazySDK] not available:', err.message);
      this.sdk = null;
      this.environment = 'disabled';
    }
  },

  get adsAvailable() {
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

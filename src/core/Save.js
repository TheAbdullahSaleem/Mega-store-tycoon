// Persistent storage with a rolling backup. All access is guarded: some iframes / privacy modes
// throw on localStorage access, in which case the game still runs (without persistence).
const KEY = 'megastoretycoon_save_v1';
const BACKUP = 'megastoretycoon_save_v1_backup';
const SETTINGS = 'megastoretycoon_settings_v1';

function ls() {
  try {
    const s = window.localStorage;
    const t = '__mst_test__';
    s.setItem(t, '1');
    s.removeItem(t);
    return s;
  } catch {
    return null;
  }
}

const local = ls();
import { CrazySDK } from './CrazySDK.js';

// Storage backends in priority order: CrazyGames cloud data (when hosted there), then localStorage.
function backends() {
  const out = [];
  const d = CrazySDK.data;
  if (d) out.push(d);
  if (local) out.push(local);
  return out;
}
function getItem(k) {
  for (const b of backends()) {
    try {
      const v = b.getItem(k);
      if (v) return v;
    } catch {
      /* try next */
    }
  }
  return null;
}
function setItem(k, v) {
  let ok = false;
  for (const b of backends()) {
    try {
      b.setItem(k, v);
      ok = true;
    } catch {
      /* try next */
    }
  }
  return ok;
}
function removeItem(k) {
  for (const b of backends()) {
    try {
      b.removeItem(k);
    } catch {
      /* ignore */
    }
  }
}

export const Save = {
  get available() {
    return backends().length > 0;
  },

  load() {
    for (const k of [KEY, BACKUP]) {
      try {
        const raw = getItem(k);
        if (!raw) continue;
        const data = JSON.parse(raw);
        if (data && typeof data === 'object' && data.version) return data;
      } catch (err) {
        console.warn('[Save] corrupted slot', k, err);
      }
    }
    return null;
  },

  save(state) {
    try {
      const json = JSON.stringify(state);
      const prev = getItem(KEY);
      if (prev) setItem(BACKUP, prev);
      return setItem(KEY, json);
    } catch (err) {
      console.warn('[Save] failed', err);
      return false;
    }
  },

  hasSave() {
    return !!getItem(KEY);
  },

  clear() {
    removeItem(KEY);
    removeItem(BACKUP);
  },

  loadSettings() {
    try {
      return JSON.parse(getItem(SETTINGS) || 'null');
    } catch {
      return null;
    }
  },

  saveSettings(s) {
    setItem(SETTINGS, JSON.stringify(s));
  },
};

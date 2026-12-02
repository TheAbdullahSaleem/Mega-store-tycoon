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

const store = ls();

export const Save = {
  available: !!store,

  load() {
    if (!store) return null;
    for (const k of [KEY, BACKUP]) {
      try {
        const raw = store.getItem(k);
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
    if (!store) return false;
    try {
      const json = JSON.stringify(state);
      const prev = store.getItem(KEY);
      if (prev) store.setItem(BACKUP, prev);
      store.setItem(KEY, json);
      return true;
    } catch (err) {
      console.warn('[Save] failed', err);
      return false;
    }
  },

  hasSave() {
    if (!store) return false;
    try {
      return !!store.getItem(KEY);
    } catch {
      return false;
    }
  },

  clear() {
    if (!store) return;
    try {
      store.removeItem(KEY);
      store.removeItem(BACKUP);
    } catch {
      /* ignore */
    }
  },

  loadSettings() {
    if (!store) return null;
    try {
      return JSON.parse(store.getItem(SETTINGS) || 'null');
    } catch {
      return null;
    }
  },

  saveSettings(s) {
    if (!store) return;
    try {
      store.setItem(SETTINGS, JSON.stringify(s));
    } catch {
      /* ignore */
    }
  },
};

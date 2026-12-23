// Lookups are saved in this browser so the same username never costs GitHub calls twice in a day.
// Browser storage is small, so when it fills up the oldest saved lookups make room for new ones.
export const TTL = 24 * 36e5;       // how long a saved lookup counts as fresh
const KEEP = 40;                    // most users kept at once
const PREFIXES = ['ghp:v1:', 'ghp:cal:v1:'];

const mine = (storage) => Array.from({ length: storage.length }, (_, i) => storage.key(i)).filter((k) => PREFIXES.some((p) => k?.startsWith(p)));
const savedAt = (storage, k) => { try { return JSON.parse(storage.getItem(k)).at ?? 0; } catch { return 0; } };

// Removes the oldest saved lookup (of one kind, if `only` is given). False if there is nothing to remove.
function evictOldest(storage, keep, only = '') {
  const oldest = mine(storage).filter((k) => k !== keep && k.startsWith(only)).sort((a, b) => savedAt(storage, a) - savedAt(storage, b))[0];
  if (oldest === undefined) return false;
  storage.removeItem(oldest);
  return true;
}

export function read(key, storage = globalThis.localStorage) {
  try { return JSON.parse(storage.getItem(key)); } catch { return null; }
}

// Saves, making room if needed. Returns false only if it can't be saved at all (storage blocked).
export function write(key, value, storage = globalThis.localStorage) {
  try {
    const text = JSON.stringify(value);
    const kind = PREFIXES.find((p) => key.startsWith(p));
    // A new user pushes out the oldest one once KEEP are saved.
    if (kind && storage.getItem(key) === null) {
      while (mine(storage).filter((k) => k.startsWith(kind)).length >= KEEP && evictOldest(storage, key, kind)) { /* keep going */ }
    }
    for (;;) {
      try { storage.setItem(key, text); return true; } catch { if (!evictOldest(storage, key)) return false; }
    }
  } catch { return false; }
}

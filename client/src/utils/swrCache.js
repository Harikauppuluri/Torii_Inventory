const memoryCache = new Map();
const inFlightRequests = new Map();
const STORAGE_PREFIX = 'torii_swr_v2:';
const FRESH_UNTIL_KEY = 'torii_fresh_until';
const STORAGE_MAX_AGE_MS = 10 * 60 * 1000; // 10 minutes soft stale-while-revalidate

export function normalizeBlockKey(blockId = '') {
  const cleaned = decodeURIComponent(String(blockId)).toLowerCase().trim();
  if (cleaned === 'torii' || cleaned === 'torii-block' || cleaned === 'torii block') {
    return 'torii-block';
  }
  if (cleaned === 'examination' || cleaned === 'examination-block' || cleaned === 'examination block') {
    return 'examination-block';
  }
  return cleaned;
}

function getStorage() {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function markFreshWindow(durationMs = 65000) {
  const store = getStorage();
  if (!store) return;
  try {
    store.setItem(FRESH_UNTIL_KEY, String(Date.now() + durationMs));
  } catch {
    // Ignore storage errors
  }
}

export function shouldBypassEdgeCache() {
  const store = getStorage();
  if (!store) return false;
  try {
    const until = Number(store.getItem(FRESH_UNTIL_KEY) || 0);
    return until > Date.now();
  } catch {
    return false;
  }
}

export function getCacheSync(key) {
  if (!key || shouldBypassEdgeCache()) return null;
  const mem = memoryCache.get(key);
  if (mem && Date.now() - mem.ts < STORAGE_MAX_AGE_MS) {
    return mem.data;
  }
  const store = getStorage();
  if (!store) return null;
  try {
    const raw = store.getItem(STORAGE_PREFIX + key);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || Date.now() - parsed.ts > STORAGE_MAX_AGE_MS) {
      store.removeItem(STORAGE_PREFIX + key);
      return null;
    }
    memoryCache.set(key, parsed);
    return parsed.data;
  } catch {
    return null;
  }
}

export function setCacheEntry(key, data) {
  if (!key) return;
  const entry = { data, ts: Date.now() };
  memoryCache.set(key, entry);
  const store = getStorage();
  if (!store) return;
  try {
    store.setItem(STORAGE_PREFIX + key, JSON.stringify(entry));
  } catch {
    // Ignore storage quota exceeded errors for large block payloads
  }
}

export function runDeduped(key, fetcher) {
  if (!key) return fetcher();
  if (inFlightRequests.has(key)) {
    return inFlightRequests.get(key);
  }
  const promise = Promise.resolve()
    .then(() => fetcher())
    .then((data) => {
      setCacheEntry(key, data);
      return data;
    })
    .finally(() => {
      inFlightRequests.delete(key);
    });
  inFlightRequests.set(key, promise);
  return promise;
}

export function clearSwrCache() {
  memoryCache.clear();
  inFlightRequests.clear();
  const store = getStorage();
  if (!store) return;
  try {
    for (let i = store.length - 1; i >= 0; i -= 1) {
      const k = store.key(i);
      if (k && k.startsWith(STORAGE_PREFIX)) {
        store.removeItem(k);
      }
    }
  } catch {
    // Ignore storage errors
  }
}

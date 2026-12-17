const memoryCache = new Map();
const inFlightRequests = new Map();
const STORAGE_PREFIX = 'torii_swr_v1:';
const STORAGE_MAX_AGE_MS = 5 * 60 * 1000; // 5 minutes across soft reloads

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

export function getCacheSync(key) {
  if (!key) return null;
  const mem = memoryCache.get(key);
  if (mem && Date.now() - mem.ts < STORAGE_MAX_AGE_MS) {
    return mem.data;
  }
  try {
    const raw = sessionStorage.getItem(STORAGE_PREFIX + key);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || Date.now() - parsed.ts > STORAGE_MAX_AGE_MS) {
      sessionStorage.removeItem(STORAGE_PREFIX + key);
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
  try {
    sessionStorage.setItem(STORAGE_PREFIX + key, JSON.stringify(entry));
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
  try {
    for (let i = sessionStorage.length - 1; i >= 0; i -= 1) {
      const k = sessionStorage.key(i);
      if (k && k.startsWith(STORAGE_PREFIX)) {
        sessionStorage.removeItem(k);
      }
    }
  } catch {
    // Ignore storage errors
  }
}

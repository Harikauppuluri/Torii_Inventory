const cacheStore = new Map();

const DEFAULT_TTL_MS = process.env.NODE_ENV === 'test' ? 0 : 20000;

async function getCached(key, ttlMs, computeFn) {
  const effectiveTtl = process.env.NODE_ENV === 'test' ? 0 : (ttlMs ?? DEFAULT_TTL_MS);
  if (effectiveTtl > 0) {
    const entry = cacheStore.get(key);
    if (entry && entry.expiresAt > Date.now()) {
      return entry.value;
    }
  }
  const value = await computeFn();
  if (effectiveTtl > 0) {
    cacheStore.set(key, {
      value,
      expiresAt: Date.now() + effectiveTtl,
    });
  }
  return value;
}

function invalidatePublicCache() {
  cacheStore.clear();
}

module.exports = { getCached, invalidatePublicCache };

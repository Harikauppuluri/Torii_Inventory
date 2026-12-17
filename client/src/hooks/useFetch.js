import { useState, useEffect, useCallback, useRef } from 'react';
import { getCacheSync, setCacheEntry } from '../utils/swrCache';

export function useFetch(fetcher, deps = [], options = {}) {
  const { cacheKey = '' } = options;
  const initialCached = cacheKey ? getCacheSync(cacheKey) : null;

  const [data, setData] = useState(initialCached);
  const [loading, setLoading] = useState(initialCached === null);
  const [error, setError] = useState(null);
  const fetcherRef = useRef(fetcher);
  fetcherRef.current = fetcher;

  const load = useCallback(
    async ({ silent = false } = {}) => {
      if (!silent) {
        setLoading(true);
      }
      setError(null);
      try {
        const result = await fetcherRef.current();
        if (cacheKey) {
          setCacheEntry(cacheKey, result);
        }
        setData(result);
      } catch (err) {
        const raw = err.response?.data?.error ?? err.response?.data?.message ?? err.message;
        const msg = typeof raw === 'string' ? raw : raw?.message || raw?.code || 'Failed to load data';
        if (!silent) {
          setError(msg);
        }
      } finally {
        setLoading(false);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [cacheKey, ...deps]
  );

  useEffect(() => {
    const cached = cacheKey ? getCacheSync(cacheKey) : null;
    if (cached !== null) {
      setData(cached);
      setLoading(false);
      load({ silent: true });
    } else {
      load({ silent: false });
    }
  }, [load, cacheKey]);

  const reload = useCallback(() => load({ silent: false }), [load]);

  return { data, loading, error, reload };
}

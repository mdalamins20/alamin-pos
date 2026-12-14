// Lightweight per-company in-memory read cache & in-flight deduplicator.
// Eliminates redundant Firestore getDocs() calls when switching POS pages
// while guaranteeing zero cross-tenant leakage on logout/account switch.

interface CacheEntry {
  data: any;
  timestamp: number;
}

const DEFAULT_TTL_MS = 10 * 60 * 1000; // 10 minutes
const dataCache = new Map<string, CacheEntry>();
const inFlight = new Map<string, Promise<any>>();

const buildKey = (companyId: string, scope: string) => `${companyId}::${scope}`;

export async function cachedCompanyRead<T>(
  companyId: string,
  scope: string,
  fetcher: () => Promise<T>,
  ttlMs = DEFAULT_TTL_MS
): Promise<T> {
  const key = buildKey(companyId, scope);
  const now = Date.now();
  const cached = dataCache.get(key);
  if (cached && now - cached.timestamp < ttlMs) {
    return cached.data as T;
  }

  const pending = inFlight.get(key);
  if (pending) {
    return pending as Promise<T>;
  }

  const promise = fetcher()
    .then((result) => {
      dataCache.set(key, { data: result, timestamp: Date.now() });
      inFlight.delete(key);
      return result;
    })
    .catch((err) => {
      inFlight.delete(key);
      throw err;
    });

  inFlight.set(key, promise);
  return promise;
}

export function invalidateCompanyCache(companyId: string, scopes: string[]) {
  for (const scope of scopes) {
    const key = buildKey(companyId, scope);
    dataCache.delete(key);
    inFlight.delete(key);
  }
}

export function clearAllCompanyReadCache() {
  dataCache.clear();
  inFlight.clear();
}

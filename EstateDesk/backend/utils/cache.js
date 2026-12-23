export class MemoryCache {
  constructor({ maxEntries = 200, defaultTtlMs = 30000 } = {}) {
    this.maxEntries = maxEntries;
    this.defaultTtlMs = defaultTtlMs;
    this.store = new Map();
    this.inFlight = new Map();
    this.version = 0;
    this.metrics = {
      hits: 0,
      misses: 0,
      evictions: 0,
    };
  }

  get(key) {
    const entry = this.store.get(key);
    if (!entry) {
      return undefined;
    }

    if (Date.now() >= entry.expiresAt) {
      this.store.delete(key);
      return undefined;
    }

    // Refresh LRU recency by moving entry to the end of the Map
    this.store.delete(key);
    this.store.set(key, entry);
    this.metrics.hits += 1;
    return entry.value;
  }

  set(key, value, ttlMs = this.defaultTtlMs) {
    if (this.maxEntries <= 0 || ttlMs <= 0) return;

    if (this.store.has(key)) {
      this.store.delete(key);
    } else if (this.store.size >= this.maxEntries) {
      const oldestKey = this.store.keys().next().value;
      if (oldestKey !== undefined) {
        this.store.delete(oldestKey);
        this.metrics.evictions += 1;
      }
    }

    this.store.set(key, {
      value,
      expiresAt: Date.now() + ttlMs,
    });
  }

  async getOrSet(key, loader, ttlMs = this.defaultTtlMs) {
    const cached = this.get(key);
    if (cached !== undefined) {
      return { value: cached, hit: true };
    }

    this.metrics.misses += 1;

    if (this.inFlight.has(key)) {
      const value = await this.inFlight.get(key);
      return { value, hit: false };
    }

    const startVersion = this.version;
    const promise = Promise.resolve()
      .then(loader)
      .then((value) => {
        // Only cache if no invalidation occurred while the DB read was in flight
        if (this.version === startVersion && value !== undefined) {
          this.set(key, value, ttlMs);
        }
        return value;
      })
      .finally(() => {
        this.inFlight.delete(key);
      });

    this.inFlight.set(key, promise);
    const value = await promise;
    return { value, hit: false };
  }

  delete(key) {
    this.version += 1;
    return this.store.delete(key);
  }

  deleteByPrefix(prefix) {
    this.version += 1;
    let removed = 0;
    for (const key of this.store.keys()) {
      if (key.startsWith(prefix)) {
        this.store.delete(key);
        removed += 1;
      }
    }
    return removed;
  }

  clear() {
    this.version += 1;
    this.store.clear();
  }

  size() {
    return this.store.size;
  }

  getStats() {
    return {
      ...this.metrics,
      size: this.store.size,
      maxEntries: this.maxEntries,
    };
  }
}

export const buildNormalizedCacheKey = (prefix, params = {}) => {
  const normalizedEntries = Object.entries(params)
    .filter(([, value]) => value !== undefined && value !== null && value !== '')
    .map(([key, value]) => [key, typeof value === 'string' ? value.trim() : String(value)])
    .sort(([a], [b]) => a.localeCompare(b));

  const qs = new URLSearchParams(normalizedEntries).toString();
  return qs ? `${prefix}?${qs}` : prefix;
};

export const propertyCache = new MemoryCache({
  maxEntries: 200,
  defaultTtlMs: 30000,
});

export const invalidatePropertyCaches = (propertyId = null) => {
  propertyCache.delete('properties:stats');
  propertyCache.deleteByPrefix('properties:list');
  if (propertyId) {
    propertyCache.delete(`properties:detail:${propertyId}`);
  } else {
    propertyCache.deleteByPrefix('properties:detail:');
  }
};

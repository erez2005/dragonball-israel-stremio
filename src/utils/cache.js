'use strict';

class MemoryCache {
  constructor(ttlMs) {
    this.ttlMs = ttlMs;
    this.entries = new Map();
  }

  async getOrSet(key, loader) {
    const existing = this.entries.get(key);
    if (existing && existing.expiresAt > Date.now()) return existing.value;

    const pending = Promise.resolve().then(loader);
    this.entries.set(key, { value: pending, expiresAt: Date.now() + this.ttlMs });
    try {
      return await pending;
    } catch (error) {
      this.entries.delete(key);
      throw error;
    }
  }

  clear() {
    this.entries.clear();
  }
}

module.exports = MemoryCache;

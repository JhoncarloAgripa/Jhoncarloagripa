// Plays the storage of a Cloudflare Durable Object, for the tests.

export const storage = (kept = new Map()) => ({
  kept,
  get: async (key) => structuredClone(kept.get(key)),
  put: async (key, value) => void kept.set(key, structuredClone(value)),
  deleteAll: async () => kept.clear(),
});

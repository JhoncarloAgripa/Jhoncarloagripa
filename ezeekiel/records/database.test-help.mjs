// A stand-in for Cloudflare's database, for the tests: the same tables, in memory.

import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";

export function database() {
  const sqlite = new DatabaseSync(":memory:");
  sqlite.exec(readFileSync(new URL("migrations/0001_chats.sql", import.meta.url), "utf8"));
  const statement = (sql, values = []) => ({
    bind: (...given) => statement(sql, given),
    all: async () => ({ results: sqlite.prepare(sql).all(...values) }),
    first: async () => sqlite.prepare(sql).get(...values) ?? null,
    run: async () => void sqlite.prepare(sql).run(...values),
  });
  return {
    prepare: (sql) => statement(sql),
    batch: async (list) => { for (const one of list) await one.run(); },
  };
}

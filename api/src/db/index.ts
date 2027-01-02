import Database from "better-sqlite3";
import { mkdirSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const schemaPath = fileURLToPath(new URL("../../../docs/03-schema.sql", import.meta.url));

export function openDatabase(filename = ":memory:"): Database.Database {
  if (filename !== ":memory:") {
    mkdirSync(dirname(resolve(filename)), { recursive: true });
  }
  const db = new Database(filename);
  db.pragma("foreign_keys = ON");
  db.pragma("journal_mode = WAL");
  return db;
}

export function migrateDatabase(db: Database.Database, sql = readFileSync(schemaPath, "utf8")): void {
  db.exec(sql);
}

import Database from "better-sqlite3";
import { mkdirSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { applyColumnMigrations } from "./migrations.js";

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
  // 旧数据库升级：幂等补充新增列，重复执行不报错、不丢失已有数据。
  applyColumnMigrations(db);
}

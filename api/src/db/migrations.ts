import type Database from "better-sqlite3";

/**
 * 增量列迁移：只增不删，兼容已存在的旧数据库。
 * 新库建表语句（docs/03-schema.sql）已包含这些列，迁移会通过 PRAGMA table_info 自动跳过。
 */
export interface ColumnMigration {
  table: string;
  column: string;
  definition: string;
}

export const columnMigrations: ColumnMigration[] = [
  { table: "posts", column: "photo_url", definition: "TEXT" },
];

function hasColumn(db: Database.Database, table: string, column: string): boolean {
  const columns = db.prepare(`PRAGMA table_info(${table})`).all() as { name?: unknown }[];
  return columns.some((item) => item.name === column);
}

/**
 * 幂等执行全部增量列迁移：重复调用不会报错，也不会改动或丢失已有数据。
 * 表名 / 列名 / 列定义均来自本文件内的静态常量，不接收外部输入。
 */
export function applyColumnMigrations(db: Database.Database): void {
  for (const migration of columnMigrations) {
    if (hasColumn(db, migration.table, migration.column)) continue;
    db.exec(`ALTER TABLE ${migration.table} ADD COLUMN ${migration.column} ${migration.definition}`);
  }
}

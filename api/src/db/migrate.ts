import { loadConfig } from "../config.js";
import { migrateDatabase, openDatabase } from "./index.js";
import { columnMigrations } from "./migrations.js";

const config = loadConfig();
const db = openDatabase(config.DATABASE_PATH);

try {
  // migrateDatabase 内部先按 docs/03-schema.sql 建表，再幂等执行 columnMigrations 的 ALTER TABLE ADD COLUMN。
  migrateDatabase(db);
  const targets = columnMigrations.map((item) => `${item.table}.${item.column}`).join("、");
  console.log(`数据库结构已就绪（已幂等校验增量列：${targets}）：${config.DATABASE_PATH}`);
} finally {
  db.close();
}

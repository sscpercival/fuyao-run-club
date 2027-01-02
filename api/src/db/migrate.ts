import { loadConfig } from "../config.js";
import { migrateDatabase, openDatabase } from "./index.js";

const config = loadConfig();
const db = openDatabase(config.DATABASE_PATH);

try {
  migrateDatabase(db);
  console.log(`数据库结构已就绪：${config.DATABASE_PATH}`);
} finally {
  db.close();
}

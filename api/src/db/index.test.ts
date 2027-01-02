import { describe, expect, it } from "vitest";
import { migrateDatabase, openDatabase } from "./index";

describe("v0.3 数据库骨架", () => {
  it("按 docs/03-schema.sql 创建 13 张表与排行榜视图", () => {
    const db = openDatabase(":memory:");
    try {
      migrateDatabase(db);
      const objects = db.prepare<{ name: string }>("SELECT name FROM sqlite_master WHERE type IN ('table', 'view')").all();
      const names = new Set(objects.map((item) => item.name));
      for (const name of [
        "members", "admins", "admin_sessions", "activities", "registrations", "checkins",
        "runs", "posts", "comments", "announcements", "photos", "audit_logs", "theme_settings", "v_leaderboard",
      ]) {
        expect(names.has(name), `缺少 ${name}`).toBe(true);
      }
      expect(db.pragma("journal_mode", { simple: true })).toBe("memory");
    } finally {
      db.close();
    }
  });

  it("启用外键约束", () => {
    const db = openDatabase(":memory:");
    try {
      expect(db.pragma("foreign_keys", { simple: true })).toBe(1);
    } finally {
      db.close();
    }
  });
});

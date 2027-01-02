import { describe, expect, it } from "vitest";
import { migrateDatabase, openDatabase } from "./index.js";
import { columnMigrations } from "./migrations.js";

/** R5 之前的旧版本建表语句：posts 表还没有 photo_url 列。 */
const legacySchema = `
CREATE TABLE members (
  student_id   TEXT PRIMARY KEY,
  name         TEXT NOT NULL,
  created_at   TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at   TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE posts (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  student_id   TEXT NOT NULL REFERENCES members(student_id),
  title        TEXT NOT NULL CHECK (length(trim(title)) BETWEEN 2 AND 80),
  body         TEXT NOT NULL CHECK (length(trim(body)) BETWEEN 5 AND 5000),
  tag          TEXT NOT NULL CHECK (tag IN ('gear','training','race','newbie')),
  status       TEXT NOT NULL DEFAULT 'published' CHECK (status IN ('published','removed')),
  removed_by   INTEGER,
  removed_at   TEXT,
  created_at   TEXT NOT NULL DEFAULT (datetime('now'))
);
INSERT INTO members (student_id, name) VALUES ('20240001', '张三');
INSERT INTO posts (student_id, title, body, tag) VALUES ('20240001', '旧帖子', '这是升级前已经存在的帖子内容。', 'gear');
`;

function columnsOf(db: ReturnType<typeof openDatabase>, table: string): string[] {
  return (db.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[]).map((item) => item.name);
}

describe("旧数据库幂等迁移（posts.photo_url）", () => {
  it("从旧库升级会补齐 photo_url，原帖子与数据不丢失，重复执行不报错", () => {
    const db = openDatabase(":memory:");
    db.exec(legacySchema);
    expect(columnsOf(db, "posts")).not.toContain("photo_url");

    // 连续执行两次，验证幂等
    migrateDatabase(db);
    expect(() => migrateDatabase(db)).not.toThrow();
    expect(columnsOf(db, "posts")).toContain("photo_url");

    const rows = db.prepare("SELECT id, title, body, tag, status, photo_url FROM posts").all();
    expect(rows).toEqual([
      {
        id: 1,
        title: "旧帖子",
        body: "这是升级前已经存在的帖子内容。",
        tag: "gear",
        status: "published",
        photo_url: null,
      },
    ]);

    // 升级后旧帖可补写配图，也可插入带配图的新帖
    db.prepare("UPDATE posts SET photo_url = ? WHERE id = 1").run("/api/uploads/11111111-1111-1111-1111-111111111111.webp");
    db.prepare("INSERT INTO posts (student_id, title, body, tag, photo_url) VALUES (?, ?, ?, ?, ?)").run(
      "20240001",
      "新帖子",
      "升级后插入的带图帖子内容。",
      "training",
      "/api/uploads/22222222-2222-2222-2222-222222222222.webp",
    );
    const after = db.prepare("SELECT id, photo_url FROM posts ORDER BY id").all();
    expect(after).toEqual([
      { id: 1, photo_url: "/api/uploads/11111111-1111-1111-1111-111111111111.webp" },
      { id: 2, photo_url: "/api/uploads/22222222-2222-2222-2222-222222222222.webp" },
    ]);
    db.close();
  });

  it("新建数据库直接包含迁移清单中的全部列", () => {
    const db = openDatabase(":memory:");
    migrateDatabase(db);
    for (const migration of columnMigrations) {
      expect(columnsOf(db, migration.table)).toContain(migration.column);
    }
    db.close();
  });
});

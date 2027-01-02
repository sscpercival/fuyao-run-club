import type Database from "better-sqlite3";
import type { z } from "zod";
import type { PostTag } from "../posts/index.js";
import type { adminPostQuerySchema } from "./records.js";
import { writeAudit } from "./audit.js";
import { AdminError } from "./errors.js";

export interface AdminCommentItem {
  id: number;
  postId: number;
  body: string;
  authorName: string;
  status: "published" | "removed";
  removedAt: string | null;
  createdAt: string;
}

export interface AdminPostItem {
  id: number;
  title: string;
  body: string;
  tag: PostTag;
  authorName: string;
  status: "published" | "removed";
  removedBy: number | null;
  removedAt: string | null;
  createdAt: string;
  comments: AdminCommentItem[];
}

function normalizeTimestamp(value: string): string {
  if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(value)) {
    return `${value.replace(" ", "T")}.000Z`;
  }
  return value;
}

interface AdminPostRow {
  id: number;
  title: string;
  body: string;
  tag: PostTag;
  author_name: string;
  status: "published" | "removed";
  removed_by: number | null;
  removed_at: string | null;
  created_at: string;
}

interface AdminCommentRow {
  id: number;
  post_id: number;
  body: string;
  author_name: string;
  status: "published" | "removed";
  removed_at: string | null;
  created_at: string;
}

function commentsOf(db: Database.Database, postId: number): AdminCommentItem[] {
  const rows = db
    .prepare(
      `SELECT c.id, c.post_id, c.body, m.name AS author_name, c.status, c.removed_at, c.created_at
       FROM comments c
       JOIN members m ON m.student_id = c.student_id
       WHERE c.post_id = ?
       ORDER BY c.created_at ASC, c.id ASC`,
    )
    .all(postId) as AdminCommentRow[];
  return rows.map((row) => ({
    id: row.id,
    postId: row.post_id,
    body: row.body,
    authorName: row.author_name,
    status: row.status,
    removedAt: row.removed_at === null ? null : normalizeTimestamp(row.removed_at),
    createdAt: normalizeTimestamp(row.created_at),
  }));
}

export function listAdminPosts(
  db: Database.Database,
  options: z.infer<typeof adminPostQuerySchema>,
): { items: AdminPostItem[]; total: number; page: number; pageSize: number } {
  const conditions: string[] = [];
  const params: string[] = [];
  if (options.tag) {
    conditions.push("p.tag = ?");
    params.push(options.tag);
  }
  if (options.status) {
    conditions.push("p.status = ?");
    params.push(options.status);
  }
  const where = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";
  const total = (db.prepare(`SELECT COUNT(*) AS count FROM posts p ${where}`).get(...params) as { count: number }).count;
  const rows = db
    .prepare(
      `SELECT p.id, p.title, p.body, p.tag, m.name AS author_name, p.status, p.removed_by, p.removed_at, p.created_at
       FROM posts p
       JOIN members m ON m.student_id = p.student_id
       ${where}
       ORDER BY p.created_at DESC, p.id DESC
       LIMIT ? OFFSET ?`,
    )
    .all(...params, options.pageSize, (options.page - 1) * options.pageSize) as AdminPostRow[];
  return {
    items: rows.map((row) => ({
      id: row.id,
      title: row.title,
      body: row.body,
      tag: row.tag,
      authorName: row.author_name,
      status: row.status,
      removedBy: row.removed_by,
      removedAt: row.removed_at === null ? null : normalizeTimestamp(row.removed_at),
      createdAt: normalizeTimestamp(row.created_at),
      comments: commentsOf(db, row.id),
    })),
    total,
    page: options.page,
    pageSize: options.pageSize,
  };
}

export function removeAdminPost(
  db: Database.Database,
  id: number,
  adminId: number,
  now = new Date(),
): { id: number; status: "removed"; removedAt: string } {
  const remove = db.transaction(() => {
    const row = db.prepare("SELECT id, title, status FROM posts WHERE id = ?").get(id) as
      | { id: number; title: string; status: "published" | "removed" }
      | undefined;
    if (!row) throw new AdminError(404, "NOT_FOUND", "帖子不存在");
    const removedAt = now.toISOString();
    db.prepare("UPDATE posts SET status = 'removed', removed_by = ?, removed_at = ? WHERE id = ?").run(adminId, removedAt, id);
    writeAudit(
      db,
      {
        adminId,
        action: "post.remove",
        targetType: "post",
        targetId: String(id),
        detail: { title: row.title, previousStatus: row.status },
      },
      now,
    );
    return { id, status: "removed" as const, removedAt };
  });
  return remove.immediate();
}

export function removeAdminComment(
  db: Database.Database,
  id: number,
  adminId: number,
  now = new Date(),
): { id: number; postId: number; status: "removed"; removedAt: string } {
  const remove = db.transaction(() => {
    const row = db.prepare("SELECT id, post_id, status FROM comments WHERE id = ?").get(id) as
      | { id: number; post_id: number; status: "published" | "removed" }
      | undefined;
    if (!row) throw new AdminError(404, "NOT_FOUND", "评论不存在");
    const removedAt = now.toISOString();
    db.prepare("UPDATE comments SET status = 'removed', removed_by = ?, removed_at = ? WHERE id = ?").run(adminId, removedAt, id);
    writeAudit(
      db,
      {
        adminId,
        action: "comment.remove",
        targetType: "comment",
        targetId: String(id),
        detail: { postId: row.post_id, previousStatus: row.status },
      },
      now,
    );
    return { id, postId: row.post_id, status: "removed" as const, removedAt };
  });
  return remove.immediate();
}

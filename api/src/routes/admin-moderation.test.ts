import { afterEach, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import { buildApp } from "../app.js";
import { ensureAdmin } from "../admin.js";

let app: FastifyInstance | undefined;

afterEach(async () => {
  await app?.close();
  app = undefined;
});

async function login(): Promise<string> {
  app = await buildApp({ adminUsername: "admin", adminPassword: "test-password-123" });
  await ensureAdmin(app.db, { username: "admin", password: "test-password-123" });
  const response = await app.inject({
    method: "POST",
    url: "/api/admin/login",
    payload: { username: "admin", password: "test-password-123" },
  });
  expect(response.statusCode).toBe(200);
  return `fuyao_session=${response.cookies[0]!.value}`;
}

async function seedPostAndComment(): Promise<{ postId: number; commentId: number }> {
  const post = await app!.inject({
    method: "POST",
    url: "/api/posts",
    payload: { studentId: "20240001", name: "张三", title: "装备分享", body: "一双缓震跑鞋陪我跑完了第一个十公里。", tag: "gear" },
  });
  expect(post.statusCode).toBe(201);
  const postId = post.json().data.id as number;
  const comment = await app!.inject({
    method: "POST",
    url: `/api/posts/${postId}/comments`,
    payload: { studentId: "20240002", name: "李四", body: "同款，确实不错！" },
  });
  expect(comment.statusCode).toBe(201);
  return { postId, commentId: comment.json().data.id as number };
}

describe("管理后台内容治理（先发布后治理）", () => {
  it("管理列表包含帖子及其评论", async () => {
    const cookie = await login();
    const { postId, commentId } = await seedPostAndComment();

    const response = await app!.inject({ method: "GET", url: "/api/admin/posts", headers: { cookie } });
    expect(response.statusCode).toBe(200);
    const data = response.json().data;
    expect(data.total).toBe(1);
    expect(data.items[0]).toMatchObject({ id: postId, title: "装备分享", status: "published", authorName: "张三" });
    expect(data.items[0].comments).toHaveLength(1);
    expect(data.items[0].comments[0]).toMatchObject({ id: commentId, authorName: "李四", status: "published" });
  });

  it("删除帖子为软删除：前台立即不可见，写审计日志", async () => {
    const cookie = await login();
    const { postId } = await seedPostAndComment();

    const removed = await app!.inject({ method: "DELETE", url: `/api/admin/posts/${postId}`, headers: { cookie } });
    expect(removed.statusCode).toBe(200);
    expect(removed.json().data).toMatchObject({ id: postId, status: "removed" });

    const row = app!.db.prepare("SELECT status, removed_by, removed_at FROM posts WHERE id = ?").get(postId) as {
      status: string;
      removed_by: number;
      removed_at: string;
    };
    expect(row.status).toBe("removed");
    expect(row.removed_by).toBe(1);
    expect(row.removed_at).toBeTruthy();

    const audit = app!.db
      .prepare("SELECT admin_id, action, target_type, target_id, detail_json FROM audit_logs ORDER BY id DESC LIMIT 1")
      .get() as { admin_id: number; action: string; target_type: string; target_id: string; detail_json: string };
    expect(audit).toMatchObject({ admin_id: 1, action: "post.remove", target_type: "post", target_id: String(postId) });
    expect(JSON.parse(audit.detail_json)).toMatchObject({ title: "装备分享", previousStatus: "published" });

    const publicList = await app!.inject({ method: "GET", url: "/api/posts" });
    expect(publicList.json().data.items).toEqual([]);
    const publicDetail = await app!.inject({ method: "GET", url: `/api/posts/${postId}` });
    expect(publicDetail.statusCode).toBe(404);
    const commentOnRemoved = await app!.inject({
      method: "POST",
      url: `/api/posts/${postId}/comments`,
      payload: { studentId: "20240002", name: "李四", body: "还能评论吗" },
    });
    expect(commentOnRemoved.statusCode).toBe(404);

    const adminRemoved = await app!.inject({ method: "GET", url: "/api/admin/posts?status=removed", headers: { cookie } });
    expect(adminRemoved.json().data.total).toBe(1);
  });

  it("删除评论为软删除：前台详情不再展示，写审计日志", async () => {
    const cookie = await login();
    const { postId, commentId } = await seedPostAndComment();

    const removed = await app!.inject({ method: "DELETE", url: `/api/admin/comments/${commentId}`, headers: { cookie } });
    expect(removed.statusCode).toBe(200);
    expect(removed.json().data).toMatchObject({ id: commentId, postId, status: "removed" });

    const audit = app!.db
      .prepare("SELECT admin_id, action, target_type, target_id, detail_json FROM audit_logs ORDER BY id DESC LIMIT 1")
      .get() as { admin_id: number; action: string; target_type: string; target_id: string; detail_json: string };
    expect(audit).toMatchObject({ admin_id: 1, action: "comment.remove", target_type: "comment", target_id: String(commentId) });
    expect(JSON.parse(audit.detail_json)).toMatchObject({ postId, previousStatus: "published" });

    const detail = await app!.inject({ method: "GET", url: `/api/posts/${postId}` });
    expect(detail.statusCode).toBe(200);
    expect(detail.json().data.comments).toEqual([]);
    expect(detail.json().data.commentCount).toBe(0);
    // 帖子本身仍可见
    const list = await app!.inject({ method: "GET", url: "/api/posts" });
    expect(list.json().data.total).toBe(1);
  });

  it("删除不存在的帖子或评论返回 404，非法 ID 返回 400", async () => {
    const cookie = await login();
    for (const url of ["/api/admin/posts/9999", "/api/admin/comments/9999"]) {
      const response = await app!.inject({ method: "DELETE", url, headers: { cookie } });
      expect(response.statusCode).toBe(404);
      expect(response.json().error.code).toBe("NOT_FOUND");
    }
    for (const url of ["/api/admin/posts/abc", "/api/admin/comments/-1"]) {
      const response = await app!.inject({ method: "DELETE", url, headers: { cookie } });
      expect(response.statusCode).toBe(400);
      expect(response.json().error.code).toBe("VALIDATION_ERROR");
    }
  });
});

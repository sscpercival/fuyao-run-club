import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import { buildApp } from "../app.js";

let app: FastifyInstance | undefined;

function postPayload(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    studentId: "20240001",
    name: "张三",
    title: "新手第一跑",
    body: "第一次绕操场跑了五圈，配速慢慢来，先坚持下来。",
    tag: "newbie",
    ...overrides,
  };
}

beforeEach(async () => {
  app = await buildApp({ databasePath: ":memory:" });
});

afterEach(async () => {
  await app?.close();
  app = undefined;
});

describe("跑友分享公开接口", () => {
  it("发帖直接发布即可见，列表按时间倒序并支持标签筛选与分页", async () => {
    const first = await app!.inject({ method: "POST", url: "/api/posts", payload: postPayload() });
    expect(first.statusCode).toBe(201);
    expect(first.json().data).toMatchObject({ title: "新手第一跑", tag: "newbie", authorName: "张三", commentCount: 0 });

    const second = await app!.inject({
      method: "POST",
      url: "/api/posts",
      payload: postPayload({ title: "碳板跑鞋心得", body: "训练和比赛穿同一双鞋还是分开？分享一点自己的体会。", tag: "gear" }),
    });
    expect(second.statusCode).toBe(201);

    const list = await app!.inject({ method: "GET", url: "/api/posts" });
    expect(list.statusCode).toBe(200);
    const data = list.json().data;
    expect(data.total).toBe(2);
    expect(data.items.map((item: { title: string }) => item.title)).toEqual(["碳板跑鞋心得", "新手第一跑"]);
    expect(data.items[0].excerpt.length).toBeGreaterThan(0);
    expect(data.items[0].studentId).toBeUndefined();

    const gear = await app!.inject({ method: "GET", url: "/api/posts?tag=gear" });
    expect(gear.json().data.items.map((item: { title: string }) => item.title)).toEqual(["碳板跑鞋心得"]);

    const paged = await app!.inject({ method: "GET", url: "/api/posts?page=2&pageSize=1" });
    expect(paged.json().data).toMatchObject({ total: 2, page: 2, pageSize: 1 });
    expect(paged.json().data.items).toHaveLength(1);
    expect(paged.json().data.items[0].title).toBe("新手第一跑");

    const badTag = await app!.inject({ method: "GET", url: "/api/posts?tag=other" });
    expect(badTag.statusCode).toBe(400);
    expect(badTag.json().error.code).toBe("VALIDATION_ERROR");
  });

  it("发帖校验：空标题、过短正文、非法标签与姓名不一致均被拒", async () => {
    const cases = [
      postPayload({ title: "短" }),
      postPayload({ body: "太短" }),
      postPayload({ tag: "unknown" }),
      postPayload({ studentId: "12" }),
    ];
    for (const payload of cases) {
      const response = await app!.inject({ method: "POST", url: "/api/posts", payload });
      expect(response.statusCode).toBe(400);
      expect(response.json().error.code).toBe("VALIDATION_ERROR");
    }

    await app!.inject({ method: "POST", url: "/api/posts", payload: postPayload() });
    const mismatch = await app!.inject({ method: "POST", url: "/api/posts", payload: postPayload({ name: "李四" }) });
    expect(mismatch.statusCode).toBe(400);
    expect(mismatch.json().error.message).toContain("姓名与学号档案不一致");
  });

  it("评论直接发布即可见，详情页返回评论列表", async () => {
    const created = await app!.inject({ method: "POST", url: "/api/posts", payload: postPayload() });
    const postId = created.json().data.id as number;

    const comment = await app!.inject({
      method: "POST",
      url: `/api/posts/${postId}/comments`,
      payload: { studentId: "20240002", name: "李四", body: "加油，坚持就是胜利！" },
    });
    expect(comment.statusCode).toBe(201);
    expect(comment.json().data).toMatchObject({ postId, body: "加油，坚持就是胜利！", authorName: "李四" });

    const detail = await app!.inject({ method: "GET", url: `/api/posts/${postId}` });
    expect(detail.statusCode).toBe(200);
    expect(detail.json().data).toMatchObject({ id: postId, title: "新手第一跑", commentCount: 1 });
    expect(detail.json().data.body).toContain("五圈");
    expect(detail.json().data.comments).toHaveLength(1);
    expect(detail.json().data.comments[0]).toMatchObject({ authorName: "李四", body: "加油，坚持就是胜利！" });

    const list = await app!.inject({ method: "GET", url: "/api/posts" });
    expect(list.json().data.items[0].commentCount).toBe(1);
  });

  it("评论校验：空内容、超长内容与不存在的帖子被拒", async () => {
    const created = await app!.inject({ method: "POST", url: "/api/posts", payload: postPayload() });
    const postId = created.json().data.id as number;

    for (const body of ["", "   ", "x".repeat(501)]) {
      const response = await app!.inject({
        method: "POST",
        url: `/api/posts/${postId}/comments`,
        payload: { studentId: "20240002", name: "李四", body },
      });
      expect(response.statusCode).toBe(400);
      expect(response.json().error.code).toBe("VALIDATION_ERROR");
    }

    const missingPost = await app!.inject({
      method: "POST",
      url: "/api/posts/9999/comments",
      payload: { studentId: "20240002", name: "李四", body: "评论" },
    });
    expect(missingPost.statusCode).toBe(404);
    expect(missingPost.json().error.code).toBe("NOT_FOUND");

    const missingDetail = await app!.inject({ method: "GET", url: "/api/posts/9999" });
    expect(missingDetail.statusCode).toBe(404);
  });
});

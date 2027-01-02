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

describe("R5.5a 帖子配图与热门排序", () => {
  const PHOTO_URL = "/api/uploads/11111111-1111-1111-1111-111111111111.webp";

  it("带 photoUrl 发帖成功并在列表与详情返回，不传时为 null", async () => {
    const withPhoto = await app!.inject({
      method: "POST",
      url: "/api/posts",
      payload: postPayload({ title: "带图装备分享", photoUrl: PHOTO_URL }),
    });
    expect(withPhoto.statusCode).toBe(201);
    expect(withPhoto.json().data.photoUrl).toBe(PHOTO_URL);

    const withoutPhoto = await app!.inject({
      method: "POST",
      url: "/api/posts",
      payload: postPayload({ title: "纯文字训练记录" }),
    });
    expect(withoutPhoto.statusCode).toBe(201);
    expect(withoutPhoto.json().data.photoUrl).toBeNull();

    const list = await app!.inject({ method: "GET", url: "/api/posts" });
    const items = list.json().data.items as { id: number; photoUrl: string | null }[];
    expect(items.find((item) => item.id === withPhoto.json().data.id)?.photoUrl).toBe(PHOTO_URL);
    expect(items.find((item) => item.id === withoutPhoto.json().data.id)?.photoUrl).toBeNull();

    const detail = await app!.inject({ method: "GET", url: `/api/posts/${withPhoto.json().data.id}` });
    expect(detail.statusCode).toBe(200);
    expect(detail.json().data.photoUrl).toBe(PHOTO_URL);
  });

  it("非法 photoUrl 被拒且不写入帖子", async () => {
    const invalidUrls = [
      "https://example.com/photo.jpg",
      "/api/uploads/not-a-uuid.jpg",
      "/api/uploads/11111111-1111-1111-1111-111111111111_thumb.webp",
      "/api/uploads/../../secret.webp",
      "not-a-url",
      "",
    ];
    for (const photoUrl of invalidUrls) {
      const response = await app!.inject({
        method: "POST",
        url: "/api/posts",
        payload: postPayload({ title: "非法配图测试", photoUrl }),
      });
      expect(response.statusCode).toBe(400);
      expect(response.json().error.code).toBe("VALIDATION_ERROR");
    }
    const count = app!.db.prepare("SELECT COUNT(*) AS count FROM posts").get() as { count: number };
    expect(count.count).toBe(0);
  });

  it("热门排序按已发布评论数降序，最新排序按时间倒序，支持标签组合并校验 sort 参数", async () => {
    const postA = await app!.inject({ method: "POST", url: "/api/posts", payload: postPayload({ title: "A帖无评论", tag: "gear" }) });
    const postB = await app!.inject({ method: "POST", url: "/api/posts", payload: postPayload({ title: "B帖两条评论", tag: "gear" }) });
    const postC = await app!.inject({ method: "POST", url: "/api/posts", payload: postPayload({ title: "C帖一条评论", tag: "training" }) });
    const idA = postA.json().data.id as number;
    const idB = postB.json().data.id as number;
    const idC = postC.json().data.id as number;

    async function comment(postId: number, body: string) {
      const response = await app!.inject({
        method: "POST",
        url: `/api/posts/${postId}/comments`,
        payload: { studentId: "20240002", name: "李四", body },
      });
      expect(response.statusCode).toBe(201);
      return response.json().data.id as number;
    }
    await comment(idB, "B 评论一");
    const removedCommentId = await comment(idB, "B 评论二（稍后删除）");
    await comment(idC, "C 评论一");

    const latest = await app!.inject({ method: "GET", url: "/api/posts" });
    expect((latest.json().data.items as { id: number }[]).map((item) => item.id)).toEqual([idC, idB, idA]);

    const hot = await app!.inject({ method: "GET", url: "/api/posts?sort=hot" });
    const hotItems = hot.json().data.items as { id: number; commentCount: number }[];
    expect(hotItems.map((item) => item.id)).toEqual([idB, idC, idA]);
    expect(hotItems.map((item) => item.commentCount)).toEqual([2, 1, 0]);

    // 软删除的评论不计入热门排序
    app!.db.prepare("UPDATE comments SET status = 'removed' WHERE id = ?").run(removedCommentId);
    const hotAfterRemoval = await app!.inject({ method: "GET", url: "/api/posts?sort=hot" });
    const afterItems = hotAfterRemoval.json().data.items as { id: number; commentCount: number }[];
    expect(afterItems.map((item) => [item.id, item.commentCount])).toEqual([
      [idC, 1],
      [idB, 1],
      [idA, 0],
    ]);

    const hotGear = await app!.inject({ method: "GET", url: "/api/posts?sort=hot&tag=gear" });
    expect((hotGear.json().data.items as { id: number }[]).map((item) => item.id)).toEqual([idB, idA]);

    const badSort = await app!.inject({ method: "GET", url: "/api/posts?sort=popular" });
    expect(badSort.statusCode).toBe(400);
    expect(badSort.json().error.code).toBe("VALIDATION_ERROR");
  });
});

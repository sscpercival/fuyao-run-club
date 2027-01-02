import { afterEach, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import { buildApp } from "../app.js";

let app: FastifyInstance | undefined;

afterEach(async () => {
  await app?.close();
  app = undefined;
});

function iso(offsetHours: number): string {
  return new Date(Date.now() + offsetHours * 3_600_000).toISOString();
}

function createActivity(overrides: Record<string, string | number | null> = {}): number {
  const values = {
    title: "周末远山约跑",
    description: "沿江轻松跑",
    start_at: iso(24),
    end_at: iso(26),
    location: "怀化学院东区操场",
    route_note: "沿江公路折返",
    distance_km: 8,
    pace_groups: JSON.stringify(["6:00-6:30", "6:30-7:00"]),
    capacity: 10,
    status: "open",
    ...overrides,
  };
  const result = app!.db
    .prepare(
      `INSERT INTO activities
        (title, description, start_at, end_at, location, route_note, distance_km, pace_groups, capacity, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      values.title,
      values.description,
      values.start_at,
      values.end_at,
      values.location,
      values.route_note,
      values.distance_km,
      values.pace_groups,
      values.capacity,
      values.status,
    );
  return Number(result.lastInsertRowid);
}

function registrationPayload(studentId = "20240001", name = "张三", paceGroup = "6:00-6:30") {
  return { studentId, name, paceGroup };
}

describe("GET /api/activities", () => {
  it("返回公开活动、剩余名额与分页信息，不暴露草稿和已取消活动", async () => {
    app = await buildApp();
    const firstId = createActivity({ title: "第一场" });
    const secondId = createActivity({ title: "第二场", start_at: iso(30), end_at: iso(32) });
    createActivity({ title: "草稿", status: "draft" });
    createActivity({ title: "已取消", status: "cancelled" });

    const response = await app.inject({ method: "GET", url: "/api/activities?page=1&pageSize=1" });
    expect(response.statusCode).toBe(200);
    const body = response.json();
    expect(body.ok).toBe(true);
    expect(body.data.total).toBe(2);
    expect(body.data.page).toBe(1);
    expect(body.data.pageSize).toBe(1);
    expect(body.data.items).toHaveLength(1);
    expect(body.data.items[0]).toEqual(
      expect.objectContaining({
        id: firstId,
        title: "第一场",
        status: "open",
        capacity: 10,
        registeredCount: 0,
        remainingSpots: 10,
        paceGroups: ["6:00-6:30", "6:30-7:00"],
      }),
    );

    const secondPage = await app.inject({ method: "GET", url: "/api/activities?page=2&pageSize=1" });
    expect(secondPage.json().data.items[0].id).toBe(secondId);
  });

  it("按时间计算进行中与已结束状态并支持筛选", async () => {
    app = await buildApp();
    createActivity({ title: "报名中", start_at: iso(2), end_at: iso(4) });
    createActivity({ title: "进行中", start_at: iso(-1), end_at: iso(1) });
    createActivity({ title: "已结束", start_at: iso(-4), end_at: iso(-2) });

    const ongoing = await app.inject({ method: "GET", url: "/api/activities?status=ongoing" });
    expect(ongoing.json().data.items.map((item: { title: string }) => item.title)).toEqual(["进行中"]);
    const finished = await app.inject({ method: "GET", url: "/api/activities?status=finished" });
    expect(finished.json().data.items.map((item: { title: string }) => item.title)).toEqual(["已结束"]);
  });

  it("拒绝非法分页和状态参数", async () => {
    app = await buildApp();
    for (const url of ["/api/activities?page=0", "/api/activities?pageSize=101", "/api/activities?status=draft"]) {
      const response = await app.inject({ method: "GET", url });
      expect(response.statusCode).toBe(400);
      expect(response.json()).toEqual(expect.objectContaining({ ok: false, error: expect.objectContaining({ code: "VALIDATION_ERROR" }) }));
    }
  });
});

describe("GET /api/activities/:id", () => {
  it("返回详情与剩余名额", async () => {
    app = await buildApp();
    const id = createActivity();
    await app.inject({ method: "POST", url: `/api/activities/${id}/registrations`, payload: registrationPayload() });

    const response = await app.inject({ method: "GET", url: `/api/activities/${id}` });
    expect(response.statusCode).toBe(200);
    expect(response.json().data).toEqual(expect.objectContaining({ id, registeredCount: 1, remainingSpots: 9 }));
  });

  it("活动不存在时返回 404 NOT_FOUND", async () => {
    app = await buildApp();
    const response = await app.inject({ method: "GET", url: "/api/activities/999" });
    expect(response.statusCode).toBe(404);
    expect(response.json()).toEqual({ ok: false, error: { code: "NOT_FOUND", message: "活动不存在" } });
  });
});

describe("POST /api/activities/:id/registrations", () => {
  it("首次报名自动建档并扣减剩余名额", async () => {
    app = await buildApp();
    const id = createActivity({ capacity: 2 });
    const response = await app.inject({ method: "POST", url: `/api/activities/${id}/registrations`, payload: registrationPayload() });

    expect(response.statusCode).toBe(201);
    expect(response.json()).toEqual({
      ok: true,
      data: {
        activityId: id,
        studentId: "20240001",
        name: "张三",
        paceGroup: "6:00-6:30",
        status: "registered",
        registeredCount: 1,
        remainingSpots: 1,
      },
    });
    expect(app.db.prepare("SELECT student_id, name FROM members").all()).toEqual([{ student_id: "20240001", name: "张三" }]);
  });

  it("重复报名返回 409 DUPLICATE_REGISTRATION", async () => {
    app = await buildApp();
    const id = createActivity();
    await app.inject({ method: "POST", url: `/api/activities/${id}/registrations`, payload: registrationPayload() });
    const response = await app.inject({ method: "POST", url: `/api/activities/${id}/registrations`, payload: registrationPayload() });

    expect(response.statusCode).toBe(409);
    expect(response.json()).toEqual({ ok: false, error: { code: "DUPLICATE_REGISTRATION", message: "该学号已报名此活动" } });
    expect(app.db.prepare("SELECT COUNT(*) AS count FROM registrations").get()).toEqual({ count: 1 });
  });

  it("同一学号姓名不一致返回 400 VALIDATION_ERROR", async () => {
    app = await buildApp();
    const id = createActivity();
    await app.inject({ method: "POST", url: `/api/activities/${id}/registrations`, payload: registrationPayload() });
    const response = await app.inject({ method: "POST", url: `/api/activities/${id}/registrations`, payload: registrationPayload("20240001", "李四") });

    expect(response.statusCode).toBe(400);
    expect(response.json()).toEqual({
      ok: false,
      error: { code: "VALIDATION_ERROR", message: "姓名与学号档案不一致，请联系负责人核对档案" },
    });
  });

  it("名额已满返回 409 ACTIVITY_FULL", async () => {
    app = await buildApp();
    const id = createActivity({ capacity: 1 });
    await app.inject({ method: "POST", url: `/api/activities/${id}/registrations`, payload: registrationPayload() });
    const response = await app.inject({
      method: "POST",
      url: `/api/activities/${id}/registrations`,
      payload: registrationPayload("20240002", "李四"),
    });

    expect(response.statusCode).toBe(409);
    expect(response.json().error.code).toBe("ACTIVITY_FULL");
  });

  it("并发报名不会超过人数上限", async () => {
    app = await buildApp();
    const id = createActivity({ capacity: 5 });
    const responses = await Promise.all(
      Array.from({ length: 20 }, (_, index) =>
        app!.inject({
          method: "POST",
          url: `/api/activities/${id}/registrations`,
          payload: registrationPayload(`2024${String(index).padStart(4, "0")}`, `成员${index}`),
        }),
      ),
    );

    expect(responses.filter((response) => response.statusCode === 201)).toHaveLength(5);
    expect(responses.filter((response) => response.statusCode === 409 && response.json().error.code === "ACTIVITY_FULL")).toHaveLength(15);
    expect(app.db.prepare("SELECT COUNT(*) AS count FROM registrations WHERE activity_id = ? AND status = 'registered'").get(id)).toEqual({ count: 5 });
    const detail = await app.inject({ method: "GET", url: `/api/activities/${id}` });
    expect(detail.json().data.remainingSpots).toBe(0);
  });

  it("拒绝不属于活动的配速组与非法报名参数", async () => {
    app = await buildApp();
    const id = createActivity();
    const invalidPace = await app.inject({
      method: "POST",
      url: `/api/activities/${id}/registrations`,
      payload: registrationPayload("20240001", "张三", "5:00-5:30"),
    });
    expect(invalidPace.statusCode).toBe(400);
    expect(invalidPace.json().error.code).toBe("VALIDATION_ERROR");

    const invalidStudent = await app.inject({
      method: "POST",
      url: `/api/activities/${id}/registrations`,
      payload: registrationPayload("123", "张三"),
    });
    expect(invalidStudent.statusCode).toBe(400);
  });

  it("活动不存在或不可报名时拒绝报名", async () => {
    app = await buildApp();
    const missing = await app.inject({ method: "POST", url: "/api/activities/999/registrations", payload: registrationPayload() });
    expect(missing.statusCode).toBe(404);
    expect(missing.json().error.code).toBe("NOT_FOUND");

    const finishedId = createActivity({ start_at: iso(-4), end_at: iso(-2) });
    const finished = await app.inject({
      method: "POST",
      url: `/api/activities/${finishedId}/registrations`,
      payload: registrationPayload(),
    });
    expect(finished.statusCode).toBe(400);
    expect(finished.json().error.code).toBe("VALIDATION_ERROR");
  });

  it("公开写接口按 IP 限制为每分钟 60 次", async () => {
    app = await buildApp();
    const id = createActivity({ capacity: 100 });
    for (let index = 0; index < 60; index += 1) {
      const response = await app.inject({
        method: "POST",
        url: `/api/activities/${id}/registrations`,
        payload: registrationPayload(`rate-${String(index).padStart(3, "0")}`, "限流测试"),
      });
      expect(response.statusCode).toBe(201);
    }
    const blocked = await app.inject({
      method: "POST",
      url: `/api/activities/${id}/registrations`,
      payload: registrationPayload("rate-999", "限流测试"),
    });
    expect(blocked.statusCode).toBe(429);
    expect(blocked.json().error.code).toBe("TOO_MANY_REQUESTS");
  });
});

describe("DELETE /api/activities/:id/registrations", () => {
  it("取消报名释放名额，并允许同一学号重新报名", async () => {
    app = await buildApp();
    const id = createActivity({ capacity: 1 });
    await app.inject({ method: "POST", url: `/api/activities/${id}/registrations`, payload: registrationPayload() });

    const cancelled = await app.inject({
      method: "DELETE",
      url: `/api/activities/${id}/registrations`,
      payload: { studentId: "20240001" },
    });
    expect(cancelled.statusCode).toBe(200);
    expect(cancelled.json().data).toEqual(expect.objectContaining({ status: "cancelled", registeredCount: 0, remainingSpots: 1 }));

    const detailAfterCancel = await app.inject({ method: "GET", url: `/api/activities/${id}` });
    expect(detailAfterCancel.json().data.remainingSpots).toBe(1);

    const reRegistered = await app.inject({
      method: "POST",
      url: `/api/activities/${id}/registrations`,
      payload: registrationPayload(),
    });
    expect(reRegistered.statusCode).toBe(201);
    expect(reRegistered.json().data.remainingSpots).toBe(0);
    expect(app.db.prepare("SELECT COUNT(*) AS count FROM registrations WHERE activity_id = ? AND student_id = ?").get(id, "20240001")).toEqual({ count: 1 });
    expect(app.db.prepare("SELECT status, cancelled_at FROM registrations WHERE activity_id = ? AND student_id = ?").get(id, "20240001")).toEqual({
      status: "registered",
      cancelled_at: null,
    });
  });

  it("活动或有效报名不存在时返回 404", async () => {
    app = await buildApp();
    const id = createActivity();
    const missingActivity = await app.inject({
      method: "DELETE",
      url: "/api/activities/999/registrations",
      payload: { studentId: "20240001" },
    });
    expect(missingActivity.statusCode).toBe(404);
    expect(missingActivity.json().error.code).toBe("NOT_FOUND");

    const missingRegistration = await app.inject({
      method: "DELETE",
      url: `/api/activities/${id}/registrations`,
      payload: { studentId: "20240001" },
    });
    expect(missingRegistration.statusCode).toBe(404);
    expect(missingRegistration.json().error.code).toBe("NOT_FOUND");
  });
});

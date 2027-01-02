import { afterEach, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import { buildApp } from "../app.js";
import { ensureAdmin } from "../admin.js";

let app: FastifyInstance | undefined;

afterEach(async () => {
  await app?.close();
  app = undefined;
});

const activityPayload = {
  title: "周末团跑",
  description: "一起跑过河畔",
  startAt: "2099-01-02T06:00:00.000Z",
  endAt: "2099-01-02T08:00:00.000Z",
  location: "东区操场",
  routeNote: "沿江折返",
  distanceKm: 10,
  paceGroups: ["6:00-6:30", "6:30-7:00"],
  capacity: 20,
  status: "open" as const,
};

async function login(): Promise<string> {
  app = await buildApp({ adminUsername: "admin", adminPassword: "test-password-123" });
  await ensureAdmin(app.db, { username: "admin", password: "test-password-123" });
  const response = await app.inject({ method: "POST", url: "/api/admin/login", payload: { username: "admin", password: "test-password-123" } });
  expect(response.statusCode).toBe(200);
  return `fuyao_session=${response.cookies[0]!.value}`;
}

describe("管理活动接口鉴权", () => {
  it("未登录访问全部管理接口均返回 401", async () => {
    app = await buildApp();
    const requests = [
      { method: "GET" as const, url: "/api/admin/activities" },
      { method: "POST" as const, url: "/api/admin/activities", payload: activityPayload },
      { method: "GET" as const, url: "/api/admin/activities/1" },
      { method: "PATCH" as const, url: "/api/admin/activities/1", payload: { title: "更新" } },
      { method: "DELETE" as const, url: "/api/admin/activities/1" },
      { method: "GET" as const, url: "/api/admin/activities/1/registrations" },
    ];
    for (const request of requests) {
      const response = await app.inject(request);
      expect(response.statusCode).toBe(401);
      expect(response.json().error.code).toBe("UNAUTHORIZED");
    }
  });
});

describe("管理活动发布、编辑与取消", () => {
  it("发布活动写入审计日志，并立即在公开接口可见", async () => {
    const cookie = await login();
    const response = await app!.inject({ method: "POST", url: "/api/admin/activities", headers: { cookie }, payload: activityPayload });
    expect(response.statusCode).toBe(201);
    expect(response.json().data).toEqual(expect.objectContaining({ title: "周末团跑", status: "open", createdBy: 1, remainingSpots: 20 }));
    const audit = app!.db.prepare("SELECT action, admin_id, target_type, target_id FROM audit_logs").get();
    expect(audit).toEqual({ action: "activity.create", admin_id: 1, target_type: "activity", target_id: "1" });

    const publicList = await app!.inject({ method: "GET", url: "/api/activities" });
    expect(publicList.json().data.items[0].title).toBe("周末团跑");
  });

  it("管理列表包含草稿和已取消活动，并支持分页", async () => {
    const cookie = await login();
    await app!.inject({ method: "POST", url: "/api/admin/activities", headers: { cookie }, payload: { ...activityPayload, title: "草稿", status: "draft" } });
    await app!.inject({ method: "POST", url: "/api/admin/activities", headers: { cookie }, payload: { ...activityPayload, title: "已取消", status: "cancelled" } });
    const response = await app!.inject({ method: "GET", url: "/api/admin/activities?page=1&pageSize=1", headers: { cookie } });
    expect(response.statusCode).toBe(200);
    expect(response.json().data.total).toBe(2);
    expect(response.json().data.items).toHaveLength(1);
  });

  it("编辑活动写入审计日志并更新公开详情", async () => {
    const cookie = await login();
    const created = await app!.inject({ method: "POST", url: "/api/admin/activities", headers: { cookie }, payload: activityPayload });
    const id = created.json().data.id as number;
    const updated = await app!.inject({ method: "PATCH", url: `/api/admin/activities/${id}`, headers: { cookie }, payload: { title: "周末团跑·加场", capacity: 30 } });
    expect(updated.statusCode).toBe(200);
    expect(updated.json().data).toEqual(expect.objectContaining({ title: "周末团跑·加场", capacity: 30, remainingSpots: 30 }));
    expect(app!.db.prepare("SELECT COUNT(*) AS count FROM audit_logs WHERE action = 'activity.update'").get()).toEqual({ count: 1 });
    const publicDetail = await app!.inject({ method: "GET", url: `/api/activities/${id}` });
    expect(publicDetail.json().data.title).toBe("周末团跑·加场");
  });

  it("取消活动为软取消并记录审计日志", async () => {
    const cookie = await login();
    const created = await app!.inject({ method: "POST", url: "/api/admin/activities", headers: { cookie }, payload: activityPayload });
    const id = created.json().data.id as number;
    const cancelled = await app!.inject({ method: "DELETE", url: `/api/admin/activities/${id}`, headers: { cookie } });
    expect(cancelled.statusCode).toBe(200);
    expect(cancelled.json().data.status).toBe("cancelled");
    expect(app!.db.prepare("SELECT action FROM audit_logs WHERE action = 'activity.cancel'").get()).toEqual({ action: "activity.cancel" });
    const publicDetail = await app!.inject({ method: "GET", url: `/api/activities/${id}` });
    expect(publicDetail.statusCode).toBe(404);
  });

  it("拒绝结束早于开始的非法活动，且不写库", async () => {
    const cookie = await login();
    const response = await app!.inject({
      method: "POST",
      url: "/api/admin/activities",
      headers: { cookie },
      payload: { ...activityPayload, startAt: "2099-01-02T09:00:00.000Z", endAt: "2099-01-02T08:00:00.000Z" },
    });
    expect(response.statusCode).toBe(400);
    expect(response.json().error.code).toBe("VALIDATION_ERROR");
    expect(app!.db.prepare("SELECT COUNT(*) AS count FROM activities").get()).toEqual({ count: 0 });
    expect(app!.db.prepare("SELECT COUNT(*) AS count FROM audit_logs").get()).toEqual({ count: 0 });
  });

  it("编辑后跨字段校验失败返回 400", async () => {
    const cookie = await login();
    const created = await app!.inject({ method: "POST", url: "/api/admin/activities", headers: { cookie }, payload: activityPayload });
    const id = created.json().data.id as number;
    const response = await app!.inject({
      method: "PATCH",
      url: `/api/admin/activities/${id}`,
      headers: { cookie },
      payload: { startAt: "2099-01-02T09:00:00.000Z" },
    });
    expect(response.statusCode).toBe(400);
    expect(response.json().error.code).toBe("VALIDATION_ERROR");
  });

  it("管理接口对不存在的活动返回 404", async () => {
    const cookie = await login();
    for (const request of [
      { method: "GET" as const, url: "/api/admin/activities/999" },
      { method: "PATCH" as const, url: "/api/admin/activities/999", payload: { title: "更新" } },
      { method: "DELETE" as const, url: "/api/admin/activities/999" },
      { method: "GET" as const, url: "/api/admin/activities/999/registrations" },
    ]) {
      const response = await app!.inject({ ...request, headers: { cookie } });
      expect(response.statusCode).toBe(404);
      expect(response.json().error.code).toBe("NOT_FOUND");
    }
  });
});

describe("报名名单与 CSV 导出", () => {
  it("返回有效报名名单，并导出带 BOM 的中文 CSV", async () => {
    const cookie = await login();
    const created = await app!.inject({ method: "POST", url: "/api/admin/activities", headers: { cookie }, payload: activityPayload });
    const id = created.json().data.id as number;
    await app!.inject({ method: "POST", url: `/api/activities/${id}/registrations`, payload: { studentId: "20240001", name: "张,三", paceGroup: "6:00-6:30" } });
    await app!.inject({ method: "POST", url: `/api/activities/${id}/registrations`, payload: { studentId: "20240002", name: "李四", paceGroup: "6:30-7:00" } });
    await app!.inject({ method: "DELETE", url: `/api/activities/${id}/registrations`, payload: { studentId: "20240002" } });

    const json = await app!.inject({ method: "GET", url: `/api/admin/activities/${id}/registrations`, headers: { cookie } });
    expect(json.statusCode).toBe(200);
    expect(json.json().data.total).toBe(1);
    expect(json.json().data.items[0]).toEqual(expect.objectContaining({ studentId: "20240001", name: "张,三", paceGroup: "6:00-6:30" }));

    const csv = await app!.inject({ method: "GET", url: `/api/admin/activities/${id}/registrations?format=csv`, headers: { cookie } });
    expect(csv.statusCode).toBe(200);
    expect(csv.headers["content-type"]).toBe("text/csv; charset=utf-8");
    expect(csv.headers["content-disposition"]).toContain("attachment");
    expect(csv.body.charCodeAt(0)).toBe(0xfeff);
    expect(csv.body).toContain('"姓名","学号","配速组","报名时间"');
    expect(csv.body).toContain('"张,三","20240001","6:00-6:30"');
    expect(csv.body).not.toContain("李四");
  });

  it("CSV 对公式注入风险加前缀", async () => {
    const cookie = await login();
    const created = await app!.inject({ method: "POST", url: "/api/admin/activities", headers: { cookie }, payload: activityPayload });
    const id = created.json().data.id as number;
    await app!.inject({ method: "POST", url: `/api/activities/${id}/registrations`, payload: { studentId: "20240003", name: "=SUM(A1)" } });
    const csv = await app!.inject({ method: "GET", url: `/api/admin/activities/${id}/registrations?format=csv`, headers: { cookie } });
    expect(csv.body).toContain("\"'=SUM(A1)\"");
  });
});

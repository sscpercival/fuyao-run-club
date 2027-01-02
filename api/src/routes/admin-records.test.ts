import { afterEach, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import { buildApp } from "../app.js";
import { ensureAdmin } from "../admin.js";
import { shanghaiDateString } from "../time/index.js";

let app: FastifyInstance | undefined;

afterEach(async () => {
  await app?.close();
  app = undefined;
});

const PHOTO_A = "/api/uploads/11111111-1111-1111-1111-111111111111.webp";
const PHOTO_B = "/api/uploads/22222222-2222-2222-2222-222222222222.webp";
const PHOTO_C = "/api/uploads/33333333-3333-3333-3333-333333333333.webp";
const PHOTO_D = "/api/uploads/44444444-4444-4444-4444-444444444444.webp";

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

function today(): string {
  return shanghaiDateString();
}

function insertActivity(db: FastifyInstance["db"], input: { title: string; status: string; activityId?: number }): number {
  const now = Date.now();
  const result = db
    .prepare(
      `INSERT INTO activities (title, description, start_at, end_at, location, distance_km, pace_groups, capacity, status)
       VALUES (?, '', ?, ?, '怀化学院东区操场', 5, '["6:00-6:30"]', 30, ?)`,
    )
    .run(
      input.title,
      new Date(now + 86_400_000).toISOString(),
      new Date(now + 2 * 86_400_000).toISOString(),
      input.status,
    );
  return Number(result.lastInsertRowid);
}

function insertMember(db: FastifyInstance["db"], studentId: string, name: string): void {
  db.prepare("INSERT INTO members (student_id, name) VALUES (?, ?)").run(studentId, name);
}

function insertCheckin(db: FastifyInstance["db"], studentId: string, checkinDate: string, activityId: number | null = null): void {
  db.prepare(
    "INSERT INTO checkins (student_id, activity_id, photo_url, note, checkin_date, created_at) VALUES (?, ?, ?, '', ?, ?)",
  ).run(studentId, activityId, PHOTO_A, checkinDate, `${checkinDate}T08:00:00.000Z`);
}

async function createRun(cookie: string | undefined, payload: Record<string, unknown>) {
  return app!.inject({
    method: "POST",
    url: "/api/runs",
    headers: cookie ? { cookie } : undefined,
    payload: {
      runDate: today(),
      photoUrl: PHOTO_A,
      ...payload,
    },
  });
}

describe("新增管理接口鉴权与总览统计", () => {
  it("未登录访问全部新增管理接口均返回 401", async () => {
    app = await buildApp();
    const requests = [
      { method: "GET" as const, url: "/api/admin/overview" },
      { method: "GET" as const, url: "/api/admin/checkins" },
      { method: "GET" as const, url: "/api/admin/checkins?format=csv" },
      { method: "GET" as const, url: "/api/admin/runs" },
      { method: "GET" as const, url: "/api/admin/runs?format=csv" },
      { method: "PATCH" as const, url: "/api/admin/runs/1/verify", payload: { action: "verify" } },
      { method: "PATCH" as const, url: "/api/admin/runs/1/status", payload: { status: "removed" } },
      { method: "GET" as const, url: "/api/admin/posts" },
      { method: "DELETE" as const, url: "/api/admin/posts/1" },
      { method: "DELETE" as const, url: "/api/admin/comments/1" },
      { method: "GET" as const, url: "/api/admin/members" },
      { method: "GET" as const, url: "/api/admin/audit-logs" },
    ];
    for (const request of requests) {
      const response = await app.inject(request);
      expect(response.statusCode).toBe(401);
      expect(response.json().error.code).toBe("UNAUTHORIZED");
    }
  });

  it("总览返回活动数、报名数、今日打卡数、未核验里程数与异常记录数", async () => {
    const cookie = await login();
    const db = app!.db;
    const activityId = insertActivity(db, { title: "周末约跑", status: "open" });
    insertActivity(db, { title: "另一场约跑", status: "open" });
    insertActivity(db, { title: "草稿", status: "draft" });
    insertActivity(db, { title: "已取消", status: "cancelled" });

    insertMember(db, "20240001", "张三");
    insertMember(db, "20240002", "李四");
    insertMember(db, "20240003", "王五");
    const insertRegistration = db.prepare(
      "INSERT INTO registrations (activity_id, student_id, name_snapshot, pace_group, status) VALUES (?, ?, ?, '6:00-6:30', ?)",
    );
    insertRegistration.run(activityId, "20240001", "张三", "registered");
    insertRegistration.run(activityId, "20240002", "李四", "registered");
    insertRegistration.run(activityId, "20240003", "王五", "cancelled");

    const yesterday = shanghaiDateString(new Date(Date.now() - 86_400_000));
    insertCheckin(db, "20240001", today(), activityId);
    insertCheckin(db, "20240002", today());
    insertCheckin(db, "20240001", yesterday);

    const normal = await createRun(undefined, { studentId: "20240004", name: "赵六", distanceKm: 5, durationSec: 1800 });
    const flagged = await createRun(undefined, { studentId: "20240005", name: "孙七", distanceKm: 10, durationSec: 300, photoUrl: PHOTO_B });
    const removed = await createRun(undefined, { studentId: "20240006", name: "周八", distanceKm: 1, durationSec: 1200, photoUrl: PHOTO_C });
    expect(normal.statusCode).toBe(201);
    expect(flagged.statusCode).toBe(201);
    expect(removed.statusCode).toBe(201);

    await app!.inject({
      method: "PATCH",
      url: `/api/admin/runs/${flagged.json().data.id}/verify`,
      headers: { cookie },
      payload: { action: "flag", note: "配速明显异常" },
    });
    await app!.inject({
      method: "PATCH",
      url: `/api/admin/runs/${removed.json().data.id}/status`,
      headers: { cookie },
      payload: { status: "removed", note: "先行下线" },
    });

    const response = await app!.inject({ method: "GET", url: "/api/admin/overview", headers: { cookie } });
    expect(response.statusCode).toBe(200);
    expect(response.json().data).toEqual({
      activityCount: 2,
      registrationCount: 2,
      todayCheckinCount: 2,
      unverifiedRunCount: 1,
      flaggedRunCount: 1,
    });
  });
});

describe("管理后台打卡记录与 CSV 导出", () => {
  it("按日期与活动筛选打卡记录，CSV 导出带 UTF-8 BOM", async () => {
    const cookie = await login();
    const db = app!.db;
    const activityA = insertActivity(db, { title: "晨跑", status: "open" });
    const activityB = insertActivity(db, { title: "夜跑", status: "open" });
    insertMember(db, "20240001", "张三");
    insertMember(db, "20240002", "李四");
    const yesterday = shanghaiDateString(new Date(Date.now() - 86_400_000));
    insertCheckin(db, "20240001", today(), activityA);
    insertCheckin(db, "20240002", today(), activityB);
    insertCheckin(db, "20240001", yesterday);

    const all = await app!.inject({ method: "GET", url: "/api/admin/checkins", headers: { cookie } });
    expect(all.statusCode).toBe(200);
    expect(all.json().data.total).toBe(3);

    const byDate = await app!.inject({ method: "GET", url: `/api/admin/checkins?date=${today()}`, headers: { cookie } });
    expect(byDate.json().data.total).toBe(2);
    expect(byDate.json().data.items[0].activityTitle).toBeTruthy();

    const byActivity = await app!.inject({ method: "GET", url: `/api/admin/checkins?activityId=${activityA}`, headers: { cookie } });
    expect(byActivity.json().data.total).toBe(1);
    expect(byActivity.json().data.items[0].name).toBe("张三");

    const badDate = await app!.inject({ method: "GET", url: "/api/admin/checkins?date=2027-13-40", headers: { cookie } });
    expect(badDate.statusCode).toBe(400);

    const csv = await app!.inject({ method: "GET", url: `/api/admin/checkins?format=csv&date=${today()}`, headers: { cookie } });
    expect(csv.statusCode).toBe(200);
    expect(csv.headers["content-type"]).toContain("text/csv");
    expect(csv.body.startsWith("\uFEFF")).toBe(true);
    expect(csv.body).toContain("姓名");
    expect(csv.body).toContain("张三");
    expect(csv.body).toContain("李四");
    expect(csv.body).not.toContain("夜跑".repeat(2));
  });
});

describe("管理后台里程核验、下线与异常筛选", () => {
  it("异常筛选能筛出配速不合理、距离与时间不匹配及重复图片的记录", async () => {
    const cookie = await login();
    await createRun(undefined, { studentId: "20240001", name: "张三", distanceKm: 5, durationSec: 1800, photoUrl: PHOTO_A });
    await createRun(undefined, { studentId: "20240002", name: "李四", distanceKm: 10, durationSec: 300, photoUrl: PHOTO_B });
    await createRun(undefined, { studentId: "20240003", name: "王五", distanceKm: 1, durationSec: 1200, photoUrl: PHOTO_C });
    await createRun(undefined, { studentId: "20240004", name: "赵六", distanceKm: 5, durationSec: 1800, photoUrl: PHOTO_D });
    await createRun(undefined, { studentId: "20240005", name: "孙七", distanceKm: 5, durationSec: 1800, photoUrl: PHOTO_D });

    const all = await app!.inject({ method: "GET", url: "/api/admin/runs?pageSize=100", headers: { cookie } });
    expect(all.statusCode).toBe(200);
    const byStudent = new Map<string, { anomalyFlags: string[]; anomalous: boolean }>();
    for (const item of all.json().data.items) byStudent.set(item.studentId, item);
    expect(byStudent.get("20240001")).toMatchObject({ anomalyFlags: [], anomalous: false });
    expect(byStudent.get("20240002")?.anomalyFlags).toEqual(expect.arrayContaining(["pace_too_fast", "duration_distance_mismatch"]));
    expect(byStudent.get("20240003")?.anomalyFlags).toContain("pace_too_slow");
    expect(byStudent.get("20240004")?.anomalyFlags).toContain("duplicate_photo_url");
    expect(byStudent.get("20240005")?.anomalyFlags).toContain("duplicate_photo_url");

    const anomalies = await app!.inject({ method: "GET", url: "/api/admin/runs?anomaly=true", headers: { cookie } });
    expect(anomalies.json().data.total).toBe(4);
    const flaggedStudents = anomalies.json().data.items.map((item: { studentId: string }) => item.studentId);
    expect(flaggedStudents).not.toContain("20240001");
    expect(flaggedStudents).toEqual(expect.arrayContaining(["20240002", "20240003", "20240004", "20240005"]));

    const csv = await app!.inject({ method: "GET", url: "/api/admin/runs?format=csv&anomaly=true", headers: { cookie } });
    expect(csv.statusCode).toBe(200);
    expect(csv.headers["content-type"]).toContain("text/csv");
    expect(csv.body.startsWith("\uFEFF")).toBe(true);
    expect(csv.body).toContain("异常提示");
    expect(csv.body).toContain("pace_too_fast");
    expect(csv.body).not.toContain("张三");
  });

  it("核验、标记、下线与恢复均写入审计日志；下线后 v_leaderboard 立即扣除", async () => {
    const cookie = await login();
    const created = await createRun(undefined, { studentId: "20240001", name: "张三", distanceKm: 5, durationSec: 1800 });
    expect(created.statusCode).toBe(201);
    const runId = created.json().data.id as number;

    let board = await app!.inject({ method: "GET", url: "/api/leaderboard?period=all" });
    expect(board.json().data.items).toHaveLength(1);
    expect(board.json().data.items[0]).toMatchObject({ studentId: "20240001", totalKm: 5 });

    const verified = await app!.inject({
      method: "PATCH",
      url: `/api/admin/runs/${runId}/verify`,
      headers: { cookie },
      payload: { action: "verify", note: "截图清晰" },
    });
    expect(verified.statusCode).toBe(200);
    expect(verified.json().data).toMatchObject({ verifyState: "verified", verifyNote: "截图清晰", verifiedBy: 1 });
    expect(verified.json().data.verifiedAt).toBeTruthy();

    let audit = app!.db
      .prepare("SELECT admin_id, action, target_type, target_id, detail_json FROM audit_logs ORDER BY id DESC LIMIT 1")
      .get() as { admin_id: number; action: string; target_type: string; target_id: string; detail_json: string };
    expect(audit).toMatchObject({ admin_id: 1, action: "run.verify", target_type: "run", target_id: String(runId) });
    expect(JSON.parse(audit.detail_json)).toMatchObject({ verifyState: "verified", note: "截图清晰" });

    const flagged = await app!.inject({
      method: "PATCH",
      url: `/api/admin/runs/${runId}/verify`,
      headers: { cookie },
      payload: { action: "flag", note: "配速异常" },
    });
    expect(flagged.json().data.verifyState).toBe("flagged");

    const removed = await app!.inject({
      method: "PATCH",
      url: `/api/admin/runs/${runId}/status`,
      headers: { cookie },
      payload: { status: "removed", note: "违规下线" },
    });
    expect(removed.statusCode).toBe(200);
    expect(removed.json().data.status).toBe("removed");

    expect(app!.db.prepare("SELECT * FROM v_leaderboard WHERE student_id = ?").get("20240001")).toBeUndefined();
    board = await app!.inject({ method: "GET", url: "/api/leaderboard?period=all" });
    expect(board.json().data.items).toEqual([]);

    audit = app!.db
      .prepare("SELECT action, target_type, target_id, detail_json FROM audit_logs ORDER BY id DESC LIMIT 1")
      .get() as { action: string; target_type: string; target_id: string; detail_json: string };
    expect(audit).toMatchObject({ action: "run.remove", target_type: "run", target_id: String(runId) });
    expect(JSON.parse(audit.detail_json)).toMatchObject({ status: "removed", note: "违规下线" });

    const removedList = await app!.inject({ method: "GET", url: "/api/admin/runs?status=removed&verifyState=flagged", headers: { cookie } });
    expect(removedList.json().data.total).toBe(1);

    const restored = await app!.inject({
      method: "PATCH",
      url: `/api/admin/runs/${runId}/status`,
      headers: { cookie },
      payload: { status: "published" },
    });
    expect(restored.json().data.status).toBe("published");
    board = await app!.inject({ method: "GET", url: "/api/leaderboard?period=all" });
    expect(board.json().data.items[0]).toMatchObject({ studentId: "20240001", totalKm: 5 });

    const auditActions = (app!.db.prepare("SELECT action FROM audit_logs ORDER BY id ASC").all() as { action: string }[]).map((row) => row.action);
    expect(auditActions).toEqual(["run.verify", "run.flag", "run.remove", "run.restore"]);
  });

  it("不存在的里程返回 404，非法动作返回 400", async () => {
    const cookie = await login();
    const missing = await app!.inject({
      method: "PATCH",
      url: "/api/admin/runs/9999/verify",
      headers: { cookie },
      payload: { action: "verify" },
    });
    expect(missing.statusCode).toBe(404);

    const missingStatus = await app!.inject({
      method: "PATCH",
      url: "/api/admin/runs/9999/status",
      headers: { cookie },
      payload: { status: "removed" },
    });
    expect(missingStatus.statusCode).toBe(404);

    const invalid = await app!.inject({
      method: "PATCH",
      url: "/api/admin/runs/1/verify",
      headers: { cookie },
      payload: { action: "delete" },
    });
    expect(invalid.statusCode).toBe(400);
    expect(invalid.json().error.code).toBe("VALIDATION_ERROR");
  });
});

describe("管理后台成员列表与审计日志", () => {
  it("成员列表返回累计数据并支持关键字搜索", async () => {
    const cookie = await login();
    await createRun(undefined, { studentId: "20240001", name: "张三", distanceKm: 5, durationSec: 1800 });
    await app!.inject({
      method: "POST",
      url: "/api/checkins",
      payload: { studentId: "20240001", name: "张三", photoUrl: PHOTO_A },
    });
    await app!.inject({
      method: "POST",
      url: "/api/posts",
      payload: { studentId: "20240001", name: "张三", title: "训练记录", body: "今天跑了五公里，状态不错。", tag: "training" },
    });
    await createRun(undefined, { studentId: "20240002", name: "李四", distanceKm: 8, durationSec: 2400 });

    const response = await app!.inject({ method: "GET", url: "/api/admin/members", headers: { cookie } });
    expect(response.statusCode).toBe(200);
    const data = response.json().data;
    expect(data.total).toBe(2);
    expect(data.items[0]).toMatchObject({ studentId: "20240002", name: "李四", totalKm: 8, runCount: 1 });
    expect(data.items[1]).toMatchObject({
      studentId: "20240001",
      name: "张三",
      totalKm: 5,
      runCount: 1,
      checkinCount: 1,
      postCount: 1,
      commentCount: 0,
    });

    const search = await app!.inject({ method: "GET", url: "/api/admin/members?q=张", headers: { cookie } });
    expect(search.json().data.total).toBe(1);
    expect(search.json().data.items[0].studentId).toBe("20240001");
  });

  it("审计日志按时间倒序返回并解析 detail_json", async () => {
    const cookie = await login();
    const created = await createRun(undefined, { studentId: "20240001", name: "张三", distanceKm: 5, durationSec: 1800 });
    const runId = created.json().data.id as number;
    await app!.inject({
      method: "PATCH",
      url: `/api/admin/runs/${runId}/verify`,
      headers: { cookie },
      payload: { action: "verify", note: "ok" },
    });
    await app!.inject({
      method: "PATCH",
      url: `/api/admin/runs/${runId}/status`,
      headers: { cookie },
      payload: { status: "removed", note: "下线测试" },
    });

    const response = await app!.inject({ method: "GET", url: "/api/admin/audit-logs", headers: { cookie } });
    expect(response.statusCode).toBe(200);
    const data = response.json().data;
    expect(data.total).toBe(2);
    expect(data.items[0]).toMatchObject({
      adminId: 1,
      adminUsername: "admin",
      action: "run.remove",
      targetType: "run",
      targetId: String(runId),
      detail: { status: "removed", note: "下线测试" },
    });
    expect(data.items[1].action).toBe("run.verify");

    const filtered = await app!.inject({ method: "GET", url: "/api/admin/audit-logs?action=run.verify", headers: { cookie } });
    expect(filtered.json().data.total).toBe(1);
  });
});

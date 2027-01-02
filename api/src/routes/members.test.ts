import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import { buildApp } from "../app.js";
import { shanghaiDateString } from "../time/index.js";

let app: FastifyInstance | undefined;

const PHOTO_URL = "/api/uploads/11111111-1111-1111-1111-111111111111.webp";

function iso(offsetHours: number): string {
  return new Date(Date.now() + offsetHours * 3_600_000).toISOString();
}

function createActivity(title: string): number {
  const result = app!.db
    .prepare(
      `INSERT INTO activities (title, description, start_at, end_at, location, distance_km, pace_groups, capacity, status)
       VALUES (?, '', ?, ?, '怀化学院东区操场', 5, '["6:00-6:30"]', 20, 'open')`,
    )
    .run(title, iso(24), iso(26));
  return Number(result.lastInsertRowid);
}

async function seedMemberWithActivity(): Promise<void> {
  const activityId = createActivity("周末约跑");
  await app!.inject({
    method: "POST",
    url: "/api/runs",
    payload: {
      studentId: "20240001",
      name: "张三",
      distanceKm: 5,
      durationSec: 1800,
      runDate: shanghaiDateString(),
      photoUrl: PHOTO_URL,
      note: "晨跑",
    },
  });
  await app!.inject({
    method: "POST",
    url: "/api/checkins",
    payload: { studentId: "20240001", name: "张三", photoUrl: PHOTO_URL, activityId, note: "到场" },
  });
  app!.db
    .prepare("INSERT INTO registrations (activity_id, student_id, name_snapshot, pace_group, status) VALUES (?, ?, ?, ?, 'registered')")
    .run(activityId, "20240001", "张三", "6:00-6:30");
}

beforeEach(async () => {
  app = await buildApp({ databasePath: ":memory:" });
});

afterEach(async () => {
  await app?.close();
  app = undefined;
});

describe("GET /api/members/:studentId", () => {
  it("返回该学号的汇总、已报名活动、里程记录与打卡记录，且不包含其他成员数据", async () => {
    await seedMemberWithActivity();
    await app!.inject({
      method: "POST",
      url: "/api/runs",
      payload: {
        studentId: "20240002",
        name: "李四",
        distanceKm: 9,
        durationSec: 2700,
        runDate: shanghaiDateString(),
        photoUrl: PHOTO_URL,
      },
    });

    const response = await app!.inject({ method: "GET", url: "/api/members/20240001" });
    expect(response.statusCode).toBe(200);
    const body = response.json();
    expect(body.ok).toBe(true);
    expect(body.data).toMatchObject({
      studentId: "20240001",
      name: "张三",
      totalKm: 5,
      runCount: 1,
      checkinCount: 1,
      bestPaceSecPerKm: 360,
    });
    expect(body.data.registeredActivities).toHaveLength(1);
    expect(body.data.registeredActivities[0]).toMatchObject({ title: "周末约跑", paceGroup: "6:00-6:30", status: "open" });
    expect(body.data.runs).toHaveLength(1);
    expect(body.data.runs[0]).toMatchObject({
      distanceKm: 5,
      durationSec: 1800,
      paceSecPerKm: 360,
      photoUrl: PHOTO_URL,
      status: "published",
      verifyState: "unverified",
      note: "晨跑",
    });
    expect(body.data.checkins).toHaveLength(1);
    expect(body.data.checkins[0]).toMatchObject({
      photoUrl: PHOTO_URL,
      note: "到场",
      checkinDate: shanghaiDateString(),
      activityTitle: "周末约跑",
    });

    const serialized = JSON.stringify(body);
    expect(serialized).not.toContain("20240002");
    expect(serialized).not.toContain("李四");
  });

  it("被下线的里程记录不计入累计统计，但仍出现在本人记录中并标明状态", async () => {
    await seedMemberWithActivity();
    app!.db.prepare("UPDATE runs SET status = 'removed' WHERE student_id = ?").run("20240001");

    const response = await app!.inject({ method: "GET", url: "/api/members/20240001" });
    expect(response.statusCode).toBe(200);
    const data = response.json().data;
    expect(data).toMatchObject({ totalKm: 0, runCount: 0, bestPaceSecPerKm: null });
    expect(data.runs).toHaveLength(1);
    expect(data.runs[0].status).toBe("removed");
  });

  it("不存在的学号返回 404 与友好提示", async () => {
    const response = await app!.inject({ method: "GET", url: "/api/members/20999999" });
    expect(response.statusCode).toBe(404);
    expect(response.json()).toMatchObject({ ok: false, error: { code: "NOT_FOUND" } });
    expect(response.json().error.message).toContain("未找到该学号");
  });

  it("格式不合法的学号返回 400", async () => {
    const response = await app!.inject({ method: "GET", url: "/api/members/12" });
    expect(response.statusCode).toBe(400);
    expect(response.json().error.code).toBe("VALIDATION_ERROR");
  });
});

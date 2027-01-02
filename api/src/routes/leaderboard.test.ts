import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import { buildApp } from "../app.js";
import { shanghaiDateString } from "../time/index.js";

let app: FastifyInstance | undefined;

const PHOTO_URL = "/api/uploads/11111111-1111-1111-1111-111111111111.webp";

function validRun(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    studentId: "20240001",
    name: "张三",
    distanceKm: 5,
    durationSec: 1800,
    runDate: shanghaiDateString(),
    photoUrl: PHOTO_URL,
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

describe("GET /api/leaderboard", () => {
  it("新提交里程后榜单立即反映，下线后立即退出", async () => {
    const run = await app!.inject({ method: "POST", url: "/api/runs", payload: validRun({ distanceKm: 5, durationSec: 1800 }) });
    expect(run.statusCode).toBe(201);

    let response = await app!.inject({ method: "GET", url: "/api/leaderboard?period=all" });
    expect(response.statusCode).toBe(200);
    let body = response.json();
    expect(body.ok).toBe(true);
    expect(body.data.period).toBe("all");
    expect(body.data.items).toEqual([
      {
        rank: 1,
        studentId: "20240001",
        name: "张三",
        totalKm: 5,
        runCount: 1,
        checkinCount: 0,
        bestPaceSecPerKm: 360,
      },
    ]);

    await app!.inject({
      method: "POST",
      url: "/api/checkins",
      payload: { studentId: "20240001", name: "张三", photoUrl: PHOTO_URL },
    });
    response = await app!.inject({ method: "GET", url: "/api/leaderboard?period=week" });
    body = response.json();
    expect(body.data.startDate).toBeTruthy();
    expect(body.data.items[0].checkinCount).toBe(1);

    app!.db.prepare("UPDATE runs SET status = 'removed' WHERE student_id = ?").run("20240001");
    response = await app!.inject({ method: "GET", url: "/api/leaderboard?period=all" });
    expect(response.json().data.items).toEqual([]);
  });

  it("非法 period 或 limit 返回 400", async () => {
    for (const query of ["period=year", "period=week&limit=0", "limit=101", "limit=abc"]) {
      const response = await app!.inject({ method: "GET", url: `/api/leaderboard?${query}` });
      expect(response.statusCode).toBe(400);
      expect(response.json().error.code).toBe("VALIDATION_ERROR");
    }
  });

  it("默认返回总榜、最多 50 条", async () => {
    const response = await app!.inject({ method: "GET", url: "/api/leaderboard" });
    expect(response.statusCode).toBe(200);
    expect(response.json().data).toMatchObject({ period: "all", startDate: null, endDate: null, items: [] });
  });
});

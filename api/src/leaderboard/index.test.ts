import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type Database from "better-sqlite3";
import { migrateDatabase, openDatabase } from "../db/index.js";
import { getLeaderboard, leaderboardRange } from "./index.js";

let db: Database.Database;

function addMember(studentId: string, name: string): void {
  db.prepare("INSERT INTO members (student_id, name) VALUES (?, ?)").run(studentId, name);
}

function addRun(input: {
  studentId: string;
  distanceKm: number;
  durationSec: number;
  runDate: string;
  status?: "published" | "removed";
}): void {
  db.prepare(
    `INSERT INTO runs (student_id, distance_km, duration_sec, run_date, photo_url, status, verify_state, created_at)
     VALUES (?, ?, ?, ?, ?, ?, 'unverified', ?)`,
  ).run(
    input.studentId,
    input.distanceKm,
    input.durationSec,
    input.runDate,
    "/api/uploads/11111111-1111-1111-1111-111111111111.webp",
    input.status ?? "published",
    `${input.runDate}T08:00:00.000Z`,
  );
}

function addCheckin(studentId: string, checkinDate: string): void {
  db.prepare(
    `INSERT INTO checkins (student_id, photo_url, note, checkin_date, created_at)
     VALUES (?, ?, '', ?, ?)`,
  ).run(studentId, "/api/uploads/11111111-1111-1111-1111-111111111111.webp", checkinDate, `${checkinDate}T08:00:00.000Z`);
}

const fixedNow = new Date("2027-01-15T04:00:00.000Z"); // 北京时间 2027-01-15（周五）12:00

beforeEach(() => {
  db = openDatabase(":memory:");
  migrateDatabase(db);

  addMember("20240001", "张三");
  addMember("20240002", "李四");
  addMember("20240003", "王五");
  addMember("20240004", "赵六");

  // 张三：本周 5km，本月较早 3km，上月 10km
  addRun({ studentId: "20240001", distanceKm: 5, durationSec: 1500, runDate: "2027-01-15" });
  addRun({ studentId: "20240001", distanceKm: 3, durationSec: 1080, runDate: "2027-01-05" });
  addRun({ studentId: "20240001", distanceKm: 10, durationSec: 3600, runDate: "2026-12-20" });
  addCheckin("20240001", "2027-01-15");
  addCheckin("20240001", "2027-01-14");

  // 李四：本周 6km（配速 300）
  addRun({ studentId: "20240002", distanceKm: 6, durationSec: 1800, runDate: "2027-01-15" });
  addCheckin("20240002", "2027-01-15");

  // 王五：上周（本月内）6km（配速 250），外加一条本周被下线的 20km
  addRun({ studentId: "20240003", distanceKm: 6, durationSec: 1500, runDate: "2027-01-10" });
  addRun({ studentId: "20240003", distanceKm: 20, durationSec: 6000, runDate: "2027-01-15", status: "removed" });
  addCheckin("20240003", "2027-01-10");

  // 赵六：本周 6km（配速 270），无打卡
  addRun({ studentId: "20240004", distanceKm: 6, durationSec: 1620, runDate: "2027-01-15" });
});

afterEach(() => {
  db.close();
});

describe("排行榜周 / 月 / 总三榜口径", () => {
  it("周榜只统计本周已发布里程，并列里程同名次并按配速排序", () => {
    const result = getLeaderboard(db, { period: "week", limit: 50 }, fixedNow);
    expect(result.startDate).toBe("2027-01-11");
    expect(result.endDate).toBe("2027-01-17");
    expect(result.items).toEqual([
      { rank: 1, studentId: "20240004", name: "赵六", totalKm: 6, runCount: 1, checkinCount: 0, bestPaceSecPerKm: 270 },
      { rank: 1, studentId: "20240002", name: "李四", totalKm: 6, runCount: 1, checkinCount: 1, bestPaceSecPerKm: 300 },
      { rank: 3, studentId: "20240001", name: "张三", totalKm: 5, runCount: 1, checkinCount: 2, bestPaceSecPerKm: 300 },
    ]);
    // 王五本周仅有被下线记录，不上周榜
    expect(result.items.some((item) => item.studentId === "20240003")).toBe(false);
  });

  it("月榜统计本月自然日内的已发布里程，不含上月记录", () => {
    const result = getLeaderboard(db, { period: "month", limit: 50 }, fixedNow);
    expect(result.startDate).toBe("2027-01-01");
    expect(result.endDate).toBe("2027-01-31");
    expect(result.items.map((item) => [item.rank, item.studentId, item.totalKm, item.runCount])).toEqual([
      [1, "20240001", 8, 2],
      [2, "20240003", 6, 1],
      [2, "20240004", 6, 1],
      [2, "20240002", 6, 1],
    ]);
  });

  it("总榜统计全部已发布里程，下线记录不计入", () => {
    const result = getLeaderboard(db, { period: "all", limit: 50 }, fixedNow);
    expect(result.startDate).toBeNull();
    expect(result.endDate).toBeNull();
    expect(result.items.map((item) => [item.rank, item.studentId, item.totalKm, item.runCount, item.bestPaceSecPerKm])).toEqual([
      [1, "20240001", 18, 3, 300],
      [2, "20240003", 6, 1, 250],
      [2, "20240004", 6, 1, 270],
      [2, "20240002", 6, 1, 300],
    ]);
  });

  it("limit 截断在排名之后，返回前 N 名", () => {
    const result = getLeaderboard(db, { period: "all", limit: 2 }, fixedNow);
    expect(result.items).toHaveLength(2);
    expect(result.items.map((item) => item.studentId)).toEqual(["20240001", "20240003"]);
  });

  it("周榜按北京时间周一切分：周日 23:59 仍属上一周，周一 00:00 进入新一周", () => {
    const sundayNight = new Date("2027-01-03T15:59:00.000Z"); // 北京时间 2027-01-03 周日 23:59
    expect(leaderboardRange("week", sundayNight)).toEqual({ startDate: "2026-12-28", endDate: "2027-01-03" });
    const mondayMorning = new Date("2027-01-03T16:00:00.000Z"); // 北京时间 2027-01-04 周一 00:00
    expect(leaderboardRange("week", mondayMorning)).toEqual({ startDate: "2027-01-04", endDate: "2027-01-10" });
    expect(leaderboardRange("all", sundayNight)).toBeNull();
  });
});

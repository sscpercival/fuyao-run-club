import type Database from "better-sqlite3";
import { z } from "zod";
import { shanghaiDateString } from "../time/index.js";

export const leaderboardPeriodSchema = z.enum(["week", "month", "all"]);
export type LeaderboardPeriod = z.infer<typeof leaderboardPeriodSchema>;

export const leaderboardQuerySchema = z.object({
  period: leaderboardPeriodSchema.default("all"),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});

export interface LeaderboardItem {
  rank: number;
  studentId: string;
  name: string;
  totalKm: number;
  runCount: number;
  checkinCount: number;
  bestPaceSecPerKm: number;
}

export interface LeaderboardResult {
  period: LeaderboardPeriod;
  startDate: string | null;
  endDate: string | null;
  items: LeaderboardItem[];
}

interface LeaderboardRow {
  student_id: string;
  name: string;
  total_km: number;
  run_count: number;
  checkin_count: number;
  best_pace_sec_per_km: number;
}

const DAY_MS = 86_400_000;

function parseDateParts(dateString: string): { year: number; month: number; day: number } {
  const [year, month, day] = dateString.split("-").map(Number);
  return { year: year ?? 1970, month: month ?? 1, day: day ?? 1 };
}

function formatUtcDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/** 计算周榜 / 月榜的日期闭区间（按北京时间自然日）；总榜返回 null。 */
export function leaderboardRange(
  period: LeaderboardPeriod,
  now = new Date(),
): { startDate: string; endDate: string } | null {
  if (period === "all") return null;
  const today = shanghaiDateString(now);
  const { year, month, day } = parseDateParts(today);
  const todayUtc = Date.UTC(year, month - 1, day);

  if (period === "month") {
    const lastDay = new Date(Date.UTC(year, month, 0));
    return { startDate: `${today.slice(0, 8)}01`, endDate: formatUtcDate(lastDay) };
  }

  // 周榜：周一 00:00 至 周日 23:59（北京时间自然日）
  const weekday = new Date(todayUtc).getUTCDay();
  const mondayOffset = weekday === 0 ? -6 : 1 - weekday;
  const monday = new Date(todayUtc + mondayOffset * DAY_MS);
  const sunday = new Date(monday.getTime() + 6 * DAY_MS);
  return { startDate: formatUtcDate(monday), endDate: formatUtcDate(sunday) };
}

const baseSelect = `
  SELECT
    m.student_id,
    m.name,
    ROUND(SUM(r.distance_km), 2) AS total_km,
    COUNT(r.id) AS run_count,
    (SELECT COUNT(*) FROM checkins c WHERE c.student_id = m.student_id) AS checkin_count,
    ROUND(MIN(CAST(r.duration_sec AS REAL) / r.distance_km), 1) AS best_pace_sec_per_km
  FROM runs r
  JOIN members m ON m.student_id = r.student_id
  WHERE r.status = 'published'
`;

export function getLeaderboard(
  db: Database.Database,
  options: { period: LeaderboardPeriod; limit: number },
  now = new Date(),
): LeaderboardResult {
  const range = leaderboardRange(options.period, now);
  const rows = range
    ? (db
        .prepare(`${baseSelect} AND r.run_date >= ? AND r.run_date <= ? GROUP BY m.student_id, m.name`)
        .all(range.startDate, range.endDate) as LeaderboardRow[])
    : (db.prepare(`${baseSelect} GROUP BY m.student_id, m.name`).all() as LeaderboardRow[]);

  rows.sort((first, second) => {
    const distanceDifference = second.total_km - first.total_km;
    if (distanceDifference !== 0) return distanceDifference;
    const paceDifference = first.best_pace_sec_per_km - second.best_pace_sec_per_km;
    if (paceDifference !== 0) return paceDifference;
    const checkinDifference = second.checkin_count - first.checkin_count;
    if (checkinDifference !== 0) return checkinDifference;
    return first.student_id.localeCompare(second.student_id);
  });

  // 并列名次：累计里程相同共享同一名次（1, 2, 2, 4）。
  const ranked: LeaderboardItem[] = [];
  let previousRank = 0;
  let previousTotalKm: number | null = null;
  rows.forEach((row, index) => {
    const rank = previousTotalKm !== null && row.total_km === previousTotalKm ? previousRank : index + 1;
    previousRank = rank;
    previousTotalKm = row.total_km;
    ranked.push({
      rank,
      studentId: row.student_id,
      name: row.name,
      totalKm: row.total_km,
      runCount: row.run_count,
      checkinCount: row.checkin_count,
      bestPaceSecPerKm: row.best_pace_sec_per_km,
    });
  });

  return {
    period: options.period,
    startDate: range?.startDate ?? null,
    endDate: range?.endDate ?? null,
    items: ranked.slice(0, options.limit),
  };
}

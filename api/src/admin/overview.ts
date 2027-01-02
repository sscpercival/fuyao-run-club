import type Database from "better-sqlite3";
import { shanghaiDateString } from "../time/index.js";

export interface AdminOverview {
  activityCount: number;
  registrationCount: number;
  todayCheckinCount: number;
  unverifiedRunCount: number;
  flaggedRunCount: number;
}

function scalar(db: Database.Database, sql: string, ...params: unknown[]): number {
  return (db.prepare(sql).get(...params) as { count: number }).count;
}

export function getAdminOverview(db: Database.Database, now = new Date()): AdminOverview {
  return {
    activityCount: scalar(db, "SELECT COUNT(*) AS count FROM activities WHERE status NOT IN ('draft', 'cancelled')"),
    registrationCount: scalar(db, "SELECT COUNT(*) AS count FROM registrations WHERE status = 'registered'"),
    todayCheckinCount: scalar(db, "SELECT COUNT(*) AS count FROM checkins WHERE checkin_date = ?", shanghaiDateString(now)),
    unverifiedRunCount: scalar(db, "SELECT COUNT(*) AS count FROM runs WHERE status = 'published' AND verify_state = 'unverified'"),
    flaggedRunCount: scalar(db, "SELECT COUNT(*) AS count FROM runs WHERE verify_state = 'flagged'"),
  };
}

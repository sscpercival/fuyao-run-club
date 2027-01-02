import type Database from "better-sqlite3";

export class MemberConflictError extends Error {
  readonly statusCode = 400;
  readonly code = "VALIDATION_ERROR";

  constructor(message = "姓名与学号档案不一致，请联系负责人核对档案") {
    super(message);
  }
}

/**
 * 按学号归并成员：首次出现自动建档，已存在则核对姓名是否一致。
 * 须在事务内调用，避免并发提交时重复建档。
 */
export function ensureMember(db: Database.Database, input: { studentId: string; name: string }): void {
  const member = db.prepare("SELECT name FROM members WHERE student_id = ?").get(input.studentId) as
    | { name: string }
    | undefined;
  if (member) {
    if (member.name !== input.name) {
      throw new MemberConflictError();
    }
    return;
  }
  db.prepare("INSERT INTO members (student_id, name) VALUES (?, ?)").run(input.studentId, input.name);
}

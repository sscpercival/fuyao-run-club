import type { PostTag } from "./posts";

export type RunVerifyState = "unverified" | "verified" | "flagged";
export type RunStatus = "published" | "removed";
export type RunAnomalyFlag =
  | "pace_too_fast"
  | "pace_too_slow"
  | "duration_distance_mismatch"
  | "distance_too_long"
  | "duplicate_photo_url";

export interface Paged<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

export interface AdminOverview {
  activityCount: number;
  registrationCount: number;
  todayCheckinCount: number;
  unverifiedRunCount: number;
  flaggedRunCount: number;
}

export interface AdminActivityItem {
  id: number;
  title: string;
  startAt: string;
  endAt: string;
  location: string;
  status: "draft" | "open" | "ongoing" | "finished" | "cancelled";
  capacity: number;
  registeredCount: number;
  remainingSpots: number;
}

export interface AdminRegistrationItem {
  id: number;
  studentId: string;
  name: string;
  paceGroup: string | null;
  status: string;
  createdAt: string;
}

export interface AdminCheckinItem {
  id: number;
  studentId: string;
  name: string;
  activityId: number | null;
  activityTitle: string | null;
  photoUrl: string;
  note: string;
  checkinDate: string;
  createdAt: string;
}

export interface AdminRunItem {
  id: number;
  studentId: string;
  name: string;
  activityId: number | null;
  activityTitle: string | null;
  distanceKm: number;
  durationSec: number;
  paceSecPerKm: number;
  runDate: string;
  photoUrl: string;
  cadenceSpm: number | null;
  heartRateBpm: number | null;
  caloriesKcal: number | null;
  note: string;
  status: RunStatus;
  verifyState: RunVerifyState;
  verifyNote: string | null;
  verifiedBy: number | null;
  verifiedAt: string | null;
  createdAt: string;
  anomalyFlags: RunAnomalyFlag[];
  anomalous: boolean;
}

export interface AdminCommentItem {
  id: number;
  postId: number;
  body: string;
  authorName: string;
  status: "published" | "removed";
  removedAt: string | null;
  createdAt: string;
}

export interface AdminPostItem {
  id: number;
  title: string;
  body: string;
  tag: PostTag;
  authorName: string;
  status: "published" | "removed";
  removedBy: number | null;
  removedAt: string | null;
  createdAt: string;
  comments: AdminCommentItem[];
}

export interface AdminMemberItem {
  studentId: string;
  name: string;
  totalKm: number;
  runCount: number;
  checkinCount: number;
  postCount: number;
  commentCount: number;
  createdAt: string;
}

export interface AuditLogItem {
  id: number;
  adminId: number | null;
  adminUsername: string | null;
  action: string;
  targetType: string;
  targetId: string | null;
  detail: Record<string, unknown>;
  createdAt: string;
}

export const adminRunVerifyLabels: Record<RunVerifyState, string> = {
  unverified: "待核验",
  verified: "已核验",
  flagged: "异常",
};

export const adminRunVerifyClasses: Record<RunVerifyState, string> = {
  unverified: "border-gold/50 bg-gold/10 text-muted",
  verified: "border-mountain/45 bg-mountain/10 text-ink",
  flagged: "border-cinnabar/40 bg-cinnabar/10 text-cinnabar",
};

export const adminRunStatusLabels: Record<RunStatus, string> = {
  published: "已发布",
  removed: "已下线",
};

export const adminRunStatusClasses: Record<RunStatus, string> = {
  published: "border-mountain/45 bg-mountain/10 text-ink",
  removed: "border-cinnabar/40 bg-cinnabar/10 text-cinnabar",
};

export const anomalyLabels: Record<RunAnomalyFlag, string> = {
  pace_too_fast: "配速过快（快于 2'30\"/km）",
  pace_too_slow: "配速过慢（慢于 10'00\"/km）",
  duration_distance_mismatch: "距离与用时明显不匹配",
  distance_too_long: "单次距离超过 60km",
  duplicate_photo_url: "凭证图片重复",
};

export const adminActivityStatusLabels: Record<AdminActivityItem["status"], string> = {
  draft: "草稿",
  open: "报名中",
  ongoing: "进行中",
  finished: "已结束",
  cancelled: "已取消",
};

export type QueryValue = string | number | boolean | undefined | null;

/** 拼接查询串：忽略空值，布尔 true 转为 "true"。 */
export function buildQuery(params: Record<string, QueryValue>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === "" || value === false) continue;
    search.set(key, value === true ? "true" : String(value));
  }
  const text = search.toString();
  return text ? `?${text}` : "";
}

export function adminCsvHref(path: string, params: Record<string, QueryValue>): string {
  return `${path}${buildQuery({ ...params, format: "csv" })}`;
}

export class AdminApiError extends Error {
  constructor(
    public readonly statusCode: number,
    message: string,
  ) {
    super(message);
  }
}

export async function adminRequest<T>(url: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(url, init);
  } catch {
    throw new AdminApiError(0, "网络异常，请检查连接后重试");
  }
  const body = (await response.json().catch(() => null)) as
    | { ok?: boolean; data?: T; error?: { message?: string } }
    | null;
  if (response.status === 401) {
    throw new AdminApiError(401, body?.error?.message || "登录已过期，请重新登录");
  }
  if (!response.ok || !body?.ok || body.data === undefined) {
    throw new AdminApiError(response.status, body?.error?.message || "请求未能完成，请稍后再试");
  }
  return body.data;
}

export function fetchAdminOverview(): Promise<AdminOverview> {
  return adminRequest<AdminOverview>("/api/admin/overview");
}

export function fetchAdminActivities(): Promise<Paged<AdminActivityItem>> {
  return adminRequest<Paged<AdminActivityItem>>("/api/admin/activities?page=1&pageSize=100");
}

export function fetchAdminRegistrations(activityId: number): Promise<{ items: AdminRegistrationItem[]; total: number }> {
  return adminRequest<{ items: AdminRegistrationItem[]; total: number }>(`/api/admin/activities/${activityId}/registrations`);
}

export function fetchAdminCheckins(params: { date?: string; activityId?: string; page: number; pageSize?: number }): Promise<Paged<AdminCheckinItem>> {
  return adminRequest<Paged<AdminCheckinItem>>(`/api/admin/checkins${buildQuery({ ...params, pageSize: params.pageSize ?? 20 })}`);
}

export function fetchAdminRuns(params: {
  verifyState?: string;
  status?: string;
  anomaly?: boolean;
  page: number;
  pageSize?: number;
}): Promise<Paged<AdminRunItem>> {
  return adminRequest<Paged<AdminRunItem>>(
    `/api/admin/runs${buildQuery({
      verifyState: params.verifyState,
      status: params.status,
      anomaly: params.anomaly ? true : undefined,
      page: params.page,
      pageSize: params.pageSize ?? 20,
    })}`,
  );
}

export function verifyAdminRun(id: number, action: "verify" | "flag", note?: string): Promise<AdminRunItem> {
  return adminRequest<AdminRunItem>(`/api/admin/runs/${id}/verify`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(note ? { action, note } : { action }),
  });
}

export function setAdminRunStatus(id: number, status: RunStatus, note?: string): Promise<AdminRunItem> {
  return adminRequest<AdminRunItem>(`/api/admin/runs/${id}/status`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(note ? { status, note } : { status }),
  });
}

export function fetchAdminPosts(params: { page: number; pageSize?: number; status?: string }): Promise<Paged<AdminPostItem>> {
  return adminRequest<Paged<AdminPostItem>>(`/api/admin/posts${buildQuery({ page: params.page, pageSize: params.pageSize ?? 20, status: params.status })}`);
}

export function deleteAdminPost(id: number): Promise<{ id: number; status: "removed"; removedAt: string }> {
  return adminRequest(`/api/admin/posts/${id}`, { method: "DELETE" });
}

export function deleteAdminComment(id: number): Promise<{ id: number; postId: number; status: "removed"; removedAt: string }> {
  return adminRequest(`/api/admin/comments/${id}`, { method: "DELETE" });
}

export function fetchAdminMembers(params: { q?: string; page: number; pageSize?: number }): Promise<Paged<AdminMemberItem>> {
  return adminRequest<Paged<AdminMemberItem>>(`/api/admin/members${buildQuery({ q: params.q, page: params.page, pageSize: params.pageSize ?? 20 })}`);
}

export function fetchAdminAuditLogs(params: { page: number; pageSize?: number; action?: string }): Promise<Paged<AuditLogItem>> {
  return adminRequest<Paged<AuditLogItem>>(`/api/admin/audit-logs${buildQuery({ page: params.page, pageSize: params.pageSize ?? 30, action: params.action })}`);
}

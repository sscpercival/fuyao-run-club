export type RunVerifyState = "unverified" | "verified" | "flagged";
export type RunStatus = "published" | "removed";
export type ProfileActivityStatus = "open" | "ongoing" | "finished";

export interface MemberProfileRun {
  id: number;
  activityId: number | null;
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
  createdAt: string;
}

export interface MemberProfileCheckin {
  id: number;
  activityId: number | null;
  activityTitle: string | null;
  photoUrl: string;
  note: string;
  checkinDate: string;
  createdAt: string;
}

export interface MemberRegisteredActivity {
  id: number;
  title: string;
  startAt: string;
  endAt: string;
  location: string;
  status: ProfileActivityStatus;
  paceGroup: string | null;
  registeredAt: string;
}

export interface MemberProfile {
  studentId: string;
  name: string;
  totalKm: number;
  runCount: number;
  checkinCount: number;
  bestPaceSecPerKm: number | null;
  registeredActivities: MemberRegisteredActivity[];
  runs: MemberProfileRun[];
  checkins: MemberProfileCheckin[];
}

export const verifyStateLabels: Record<RunVerifyState, string> = {
  unverified: "待核验",
  verified: "已核验",
  flagged: "异常",
};

export const verifyStateClasses: Record<RunVerifyState, string> = {
  unverified: "border-gold/50 bg-gold/10 text-muted",
  verified: "border-mountain/45 bg-mountain/10 text-ink",
  flagged: "border-cinnabar/40 bg-cinnabar/10 text-cinnabar",
};

/** 从 URL 查询串中读取 studentId，供 /me?studentId=... 直接打开档案。 */
export function parseStudentIdQuery(search: string): string {
  try {
    return (new URLSearchParams(search).get("studentId") ?? "").trim();
  } catch {
    return "";
  }
}

/** 由原图 URL 推导缩略图 URL；不符合上传管道命名时返回原图。 */
export function thumbnailUrl(photoUrl: string): string {
  if (/^\/api\/uploads\/[0-9a-f-]{36}\.webp$/.test(photoUrl)) {
    return photoUrl.replace(/\.webp$/, "_thumb.webp");
  }
  return photoUrl;
}

export async function fetchMemberProfile(studentId: string, signal?: AbortSignal): Promise<MemberProfile> {
  let response: Response;
  try {
    response = await fetch(`/api/members/${encodeURIComponent(studentId)}`, { signal });
  } catch (reason) {
    if (reason instanceof DOMException && reason.name === "AbortError") throw reason;
    throw new Error("网络异常，请检查连接后重试");
  }
  const body = (await response.json().catch(() => null)) as
    | { ok?: boolean; data?: MemberProfile; error?: { message?: string } }
    | null;
  if (!response.ok || !body?.ok || !body.data) {
    throw new Error(body?.error?.message || "档案查询失败，请稍后再试");
  }
  return body.data;
}

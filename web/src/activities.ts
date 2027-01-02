import { useCallback, useEffect, useState } from "react";

export type ActivityStatus = "open" | "ongoing" | "finished";
export type ActivityFilter = "all" | ActivityStatus;

export interface Activity {
  id: number;
  title: string;
  description: string;
  startAt: string;
  endAt: string;
  location: string;
  routeNote: string;
  distanceKm: number | null;
  paceGroups: string[];
  capacity: number;
  status: ActivityStatus;
  registeredCount: number;
  remainingSpots: number;
  createdAt: string;
  updatedAt: string;
}

export interface ActivityListData {
  items: Activity[];
  total: number;
  page: number;
  pageSize: number;
}

export interface RegistrationInput {
  studentId: string;
  name: string;
  paceGroup?: string | null;
}

export interface RegistrationResult {
  activityId: number;
  studentId: string;
  name: string;
  paceGroup: string | null;
  status: "registered" | "cancelled";
  registeredCount: number;
  remainingSpots: number;
}

export const activityStatusLabels: Record<ActivityStatus, string> = {
  open: "报名中",
  ongoing: "进行中",
  finished: "已结束",
};

export const activityStatusClasses: Record<ActivityStatus, string> = {
  open: "border-cinnabar/35 bg-cinnabar/10 text-cinnabar",
  ongoing: "border-mountain/40 bg-mountain/10 text-ink",
  finished: "border-gold/40 bg-gold/10 text-muted",
};

const dateFormatter = new Intl.DateTimeFormat("zh-CN", {
  timeZone: "Asia/Shanghai",
  month: "numeric",
  day: "numeric",
  weekday: "short",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

const fullDateFormatter = new Intl.DateTimeFormat("zh-CN", {
  timeZone: "Asia/Shanghai",
  year: "numeric",
  month: "long",
  day: "numeric",
  weekday: "long",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

export function formatActivityDate(value: string): string {
  return dateFormatter.format(new Date(value));
}

export function formatFullActivityDate(value: string): string {
  return fullDateFormatter.format(new Date(value));
}

export function formatDistance(distanceKm: number | null): string {
  if (distanceKm === null) return "距离待定";
  return `${Number.isInteger(distanceKm) ? distanceKm : distanceKm.toFixed(1)} 公里`;
}

async function apiRequest<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, init);
  const body = await response.json() as { ok: boolean; data?: T; error?: { message?: string } };
  if (!response.ok || !body.ok || !body.data) {
    throw new Error(body.error?.message || "请求未能完成，请稍后再试");
  }
  return body.data;
}

export function useActivities(status: ActivityFilter) {
  const [data, setData] = useState<ActivityListData | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError("");
    const query = status === "all" ? "" : `?status=${status}`;
    apiRequest<ActivityListData>(`/api/activities${query}`, { signal: controller.signal })
      .then(setData)
      .catch((reason: unknown) => {
        if (reason instanceof DOMException && reason.name === "AbortError") return;
        setError(reason instanceof Error ? reason.message : "活动加载失败");
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [status, reloadKey]);

  const reload = useCallback(() => setReloadKey((value) => value + 1), []);
  return { data, error, loading, reload };
}

export function useActivity(id: number) {
  const [activity, setActivity] = useState<Activity | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError("");
    apiRequest<Activity>(`/api/activities/${id}`, { signal: controller.signal })
      .then(setActivity)
      .catch((reason: unknown) => {
        if (reason instanceof DOMException && reason.name === "AbortError") return;
        setError(reason instanceof Error ? reason.message : "活动加载失败");
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [id, reloadKey]);

  const reload = useCallback(() => setReloadKey((value) => value + 1), []);
  return { activity, error, loading, reload };
}

export function registerForActivity(activityId: number, input: RegistrationInput): Promise<RegistrationResult> {
  return apiRequest<RegistrationResult>(`/api/activities/${activityId}/registrations`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
}

export function cancelActivityRegistration(activityId: number, studentId: string): Promise<RegistrationResult> {
  return apiRequest<RegistrationResult>(`/api/activities/${activityId}/registrations`, {
    method: "DELETE",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ studentId }),
  });
}

const identityKey = "fuyao-identity";

export function readRememberedIdentity(): { name: string; studentId: string } {
  try {
    const value = JSON.parse(localStorage.getItem(identityKey) ?? "{}") as { name?: unknown; studentId?: unknown };
    return {
      name: typeof value.name === "string" ? value.name : "",
      studentId: typeof value.studentId === "string" ? value.studentId : "",
    };
  } catch {
    return { name: "", studentId: "" };
  }
}

export function rememberIdentity(identity: { name: string; studentId: string }): void {
  try {
    localStorage.setItem(identityKey, JSON.stringify(identity));
  } catch {
    // 浏览器禁用本地存储时，不影响报名本身。
  }
}

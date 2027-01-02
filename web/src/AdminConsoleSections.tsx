import { useEffect, useState } from "react";
import { formatActivityDate } from "./activities";
import {
  AdminApiError,
  adminActivityStatusLabels,
  fetchAdminActivities,
  fetchAdminOverview,
  fetchAdminRegistrations,
  type AdminActivityItem,
  type AdminOverview,
  type AdminRegistrationItem,
  type RunStatus,
  type RunVerifyState,
} from "./admin";
import { AdminMessage, AdminSectionBar, adminButtonClass, adminInputClass } from "./AdminUi";

export interface RunsPreset {
  verifyState?: RunVerifyState;
  status?: RunStatus;
  anomaly?: boolean;
}

export function OverviewSection({
  onUnauthorized,
  onOpenActivities,
  onOpenRegistrations,
  onOpenCheckins,
  onOpenRuns,
}: {
  onUnauthorized: () => void;
  onOpenActivities: () => void;
  onOpenRegistrations: (activityId?: number) => void;
  onOpenCheckins: () => void;
  onOpenRuns: (preset: RunsPreset) => void;
}) {
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError("");
    fetchAdminOverview()
      .then((result) => {
        if (!cancelled) setOverview(result);
      })
      .catch((reason: unknown) => {
        if (reason instanceof AdminApiError && reason.statusCode === 401) {
          onUnauthorized();
          return;
        }
        if (!cancelled) setError(reason instanceof Error ? reason.message : "总览加载失败");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [reloadKey, onUnauthorized]);

  const cards = overview
    ? [
        { label: "活动数", hint: "未取消的活动", value: overview.activityCount, onClick: onOpenActivities },
        { label: "报名数", hint: "当前有效报名", value: overview.registrationCount, onClick: () => onOpenRegistrations() },
        { label: "今日打卡数", hint: "北京时间今日", value: overview.todayCheckinCount, onClick: onOpenCheckins },
        {
          label: "未核验里程数",
          hint: "已发布且待核验",
          value: overview.unverifiedRunCount,
          onClick: () => onOpenRuns({ verifyState: "unverified", status: "published" }),
        },
        {
          label: "异常记录数",
          hint: "已被标记为异常",
          value: overview.flaggedRunCount,
          onClick: () => onOpenRuns({ verifyState: "flagged" }),
        },
      ]
    : [];

  return (
    <section aria-labelledby="admin-overview-title">
      <div id="admin-overview-title">
        <AdminSectionBar title="总览" count="点击数字卡片可跳转到对应列表">
          <button type="button" onClick={() => setReloadKey((value) => value + 1)} className={adminButtonClass}>
            刷新数据
          </button>
        </AdminSectionBar>
      </div>
      <AdminMessage error={error} />
      {loading && !overview ? (
        <p className="mt-6 text-sm text-muted" role="status">总览数据加载中…</p>
      ) : (
        <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-5">
          {cards.map((card) => (
            <button
              key={card.label}
              type="button"
              onClick={card.onClick}
              className="flex min-w-0 flex-col justify-between border border-gold/40 bg-paper p-4 text-left transition-colors hover:border-cinnabar"
            >
              <span className="text-xs text-muted">{card.label}</span>
              <span className="mt-2 font-mono text-3xl text-ink">{card.value}</span>
              <span className="mt-2 text-xs leading-5 text-muted">{card.hint}</span>
              <span className="mt-2 text-xs text-cinnabar">查看列表 →</span>
            </button>
          ))}
        </div>
      )}
      <p className="mt-5 border-t border-gold/25 pt-4 text-xs leading-6 text-muted">
        总览数字实时读取数据库：活动数不含草稿与已取消活动；未核验里程数按「已发布且核验状态为待核验」统计；异常记录数按「核验状态为异常」统计。
      </p>
    </section>
  );
}

export function ActivitiesSection({
  onUnauthorized,
  onOpenRegistrations,
}: {
  onUnauthorized: () => void;
  onOpenRegistrations: (activityId: number) => void;
}) {
  const [activities, setActivities] = useState<AdminActivityItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError("");
    fetchAdminActivities()
      .then((result) => {
        if (!cancelled) setActivities(result.items);
      })
      .catch((reason: unknown) => {
        if (reason instanceof AdminApiError && reason.statusCode === 401) {
          onUnauthorized();
          return;
        }
        if (!cancelled) setError(reason instanceof Error ? reason.message : "活动加载失败");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [onUnauthorized]);

  return (
    <section aria-labelledby="admin-activities-overview-title">
      <div id="admin-activities-overview-title">
        <AdminSectionBar title="活动" count={`共 ${activities.length} 场`}>
          <a href="/admin/activities" className={adminButtonClass}>发布 / 编辑活动</a>
          <a href="/activities" className={adminButtonClass}>前台活动</a>
        </AdminSectionBar>
      </div>
      <p className="mt-3 text-xs leading-5 text-muted">
        活动的发布、编辑、取消、配速组与人数上限调整在「活动管理」页完成；此处查看全部活动概况，并可直达单场活动的报名名单与 CSV 导出。
      </p>
      <AdminMessage error={error} />
      {loading ? (
        <p className="mt-6 text-sm text-muted" role="status">活动加载中…</p>
      ) : activities.length === 0 ? (
        <p className="mt-6 border border-dashed border-gold/50 p-8 text-center text-sm text-muted">
          还没有活动，前往「活动管理」发布第一场约跑。
        </p>
      ) : (
        <div className="mt-5 space-y-3">
          {activities.map((activity) => (
            <article key={activity.id} className="flex flex-wrap items-start justify-between gap-4 border border-gold/40 p-4">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="break-words font-serif text-lg">{activity.title}</h3>
                  <span className="border border-gold/45 px-2 py-0.5 text-xs text-muted">{adminActivityStatusLabels[activity.status]}</span>
                </div>
                <p className="mt-1 text-xs text-muted">{formatActivityDate(activity.startAt)} · {activity.location}</p>
                <p className="mt-2 text-sm text-muted">报名 {activity.registeredCount} / {activity.capacity} 人 · 剩余 {activity.remainingSpots} 人</p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={() => onOpenRegistrations(activity.id)} className={adminButtonClass}>
                  报名名单
                </button>
                <a href="/admin/activities" className={adminButtonClass}>管理活动</a>
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}

export function RegistrationsSection({
  onUnauthorized,
  initialActivityId,
}: {
  onUnauthorized: () => void;
  initialActivityId?: number;
}) {
  const [activities, setActivities] = useState<AdminActivityItem[]>([]);
  const [activitiesLoaded, setActivitiesLoaded] = useState(false);
  const [selectedId, setSelectedId] = useState(initialActivityId ? String(initialActivityId) : "");
  const [registrations, setRegistrations] = useState<AdminRegistrationItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    fetchAdminActivities()
      .then((result) => {
        if (cancelled) return;
        setActivities(result.items);
        setSelectedId((current) => current || (result.items[0] ? String(result.items[0].id) : ""));
      })
      .catch((reason: unknown) => {
        if (reason instanceof AdminApiError && reason.statusCode === 401) {
          onUnauthorized();
          return;
        }
        if (!cancelled) setError(reason instanceof Error ? reason.message : "活动读取失败");
      })
      .finally(() => {
        if (!cancelled) setActivitiesLoaded(true);
      });
    return () => {
      cancelled = true;
    };
  }, [onUnauthorized]);

  useEffect(() => {
    if (!selectedId) {
      setRegistrations([]);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setError("");
    fetchAdminRegistrations(Number(selectedId))
      .then((result) => {
        if (!cancelled) setRegistrations(result.items);
      })
      .catch((reason: unknown) => {
        if (reason instanceof AdminApiError && reason.statusCode === 401) {
          onUnauthorized();
          return;
        }
        if (!cancelled) setError(reason instanceof Error ? reason.message : "报名名单加载失败");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedId, onUnauthorized]);

  const selectedActivity = activities.find((activity) => String(activity.id) === selectedId);

  return (
    <section aria-labelledby="admin-registrations-title">
      <div id="admin-registrations-title">
        <AdminSectionBar title="报名" count={selectedActivity ? `${selectedActivity.title} · 有效报名 ${registrations.length} 人` : undefined}>
          {selectedId && (
            <a href={`/api/admin/activities/${selectedId}/registrations?format=csv`} download className={adminButtonClass}>导出 CSV</a>
          )}
        </AdminSectionBar>
      </div>
      <p className="mt-3 text-xs leading-5 text-muted">按活动查看有效报名名单（已取消的不计入），导出 CSV 带 UTF-8 BOM，Excel 打开中文不乱码。</p>

      {activitiesLoaded && activities.length === 0 ? (
        <p className="mt-6 border border-dashed border-gold/50 p-8 text-center text-sm text-muted">
          还没有活动，请先在 <a href="/admin/activities" className="text-cinnabar underline-offset-4 hover:underline">活动管理</a> 发布活动。
        </p>
      ) : (
        <label className="mt-4 block max-w-md text-sm">
          选择活动
          <select value={selectedId} onChange={(event) => setSelectedId(event.target.value)} className={adminInputClass}>
            {activities.map((activity) => (
              <option key={activity.id} value={String(activity.id)}>{activity.title}</option>
            ))}
          </select>
        </label>
      )}

      <AdminMessage error={error} />

      {loading ? (
        <p className="mt-6 text-sm text-muted" role="status">报名名单加载中…</p>
      ) : registrations.length === 0 ? (
        <p className="mt-6 border border-dashed border-gold/50 p-8 text-center text-sm text-muted">该活动暂时没有有效报名。</p>
      ) : (
        <>
          <div className="mt-5 space-y-3 md:hidden">
            {registrations.map((registration) => (
              <div key={registration.id} className="border border-gold/40 p-4 text-sm">
                <p className="break-words">{registration.name} <span className="ml-1 font-mono text-xs text-muted">{registration.studentId}</span></p>
                <p className="mt-1 text-xs text-muted">{registration.paceGroup || "未分组"}</p>
              </div>
            ))}
          </div>
          <div className="mt-5 hidden overflow-x-auto md:block">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-gold/40 text-xs text-muted">
                  <th className="py-3 pr-3 font-medium">姓名</th>
                  <th className="py-3 pr-3 font-medium">学号</th>
                  <th className="py-3 pr-3 font-medium">配速组</th>
                  <th className="py-3 font-medium">报名时间</th>
                </tr>
              </thead>
              <tbody>
                {registrations.map((registration) => (
                  <tr key={registration.id} className="border-b border-gold/20">
                    <td className="py-3 pr-3">{registration.name}</td>
                    <td className="py-3 pr-3 font-mono text-xs">{registration.studentId}</td>
                    <td className="py-3 pr-3">{registration.paceGroup || "未分组"}</td>
                    <td className="whitespace-nowrap py-3 font-mono text-xs text-muted">{registration.createdAt.slice(0, 19).replace("T", " ")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
}

export function PlaceholderSection({
  title,
  description,
  href,
  linkLabel,
}: {
  title: string;
  description: string;
  href: string;
  linkLabel: string;
}) {
  return (
    <section aria-labelledby="admin-placeholder-title">
      <div id="admin-placeholder-title">
        <AdminSectionBar title={title} />
      </div>
      <div className="mt-5 border border-dashed border-gold/50 p-6 text-sm leading-7 text-muted">
        <p>{description}</p>
        <a href={href} className={`${adminButtonClass} mt-4`}>{linkLabel}</a>
      </div>
    </section>
  );
}

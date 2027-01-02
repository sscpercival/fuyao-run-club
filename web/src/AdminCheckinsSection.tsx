import { useEffect, useState } from "react";
import { thumbnailUrl } from "./me";
import {
  AdminApiError,
  adminCsvHref,
  fetchAdminActivities,
  fetchAdminCheckins,
  type AdminActivityItem,
  type AdminCheckinItem,
  type Paged,
} from "./admin";
import { AdminMessage, AdminPagination, AdminSectionBar, adminButtonClass, adminInputClass } from "./AdminUi";

export default function AdminCheckinsSection({ onUnauthorized }: { onUnauthorized: () => void }) {
  const [date, setDate] = useState("");
  const [activityId, setActivityId] = useState("");
  const [page, setPage] = useState(1);
  const [data, setData] = useState<Paged<AdminCheckinItem> | null>(null);
  const [activities, setActivities] = useState<AdminActivityItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    void fetchAdminActivities()
      .then((result) => setActivities(result.items))
      .catch(() => setActivities([]));
  }, []);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError("");
    fetchAdminCheckins({ date: date || undefined, activityId: activityId || undefined, page, pageSize: 20 })
      .then((result) => {
        if (!cancelled) setData(result);
      })
      .catch((reason: unknown) => {
        if (reason instanceof AdminApiError && reason.statusCode === 401) {
          onUnauthorized();
          return;
        }
        if (!cancelled) setError(reason instanceof Error ? reason.message : "打卡记录加载失败");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [date, activityId, page, onUnauthorized]);

  const csvHref = adminCsvHref("/api/admin/checkins", { date: date || undefined, activityId: activityId || undefined });

  return (
    <section aria-labelledby="admin-checkins-title">
      <div id="admin-checkins-title">
        <AdminSectionBar title="拍照打卡记录" count={data ? `共 ${data.total} 条` : undefined}>
          <a href={csvHref} className={adminButtonClass} download>导出 CSV</a>
        </AdminSectionBar>
      </div>
      <p className="mt-3 text-xs leading-5 text-muted">按日期或关联活动筛选；导出文件带 UTF-8 BOM，Excel 打开中文不乱码。凭证照片已压缩并去除 EXIF/GPS。</p>

      <div className="mt-4 grid gap-4 sm:grid-cols-[200px_minmax(0,1fr)_auto] sm:items-end">
        <label className="block text-sm">
          打卡日期
          <input
            type="date"
            value={date}
            onChange={(event) => {
              setDate(event.target.value);
              setPage(1);
            }}
            className={adminInputClass}
          />
        </label>
        <label className="block text-sm">
          关联活动
          <select
            value={activityId}
            onChange={(event) => {
              setActivityId(event.target.value);
              setPage(1);
            }}
            className={adminInputClass}
          >
            <option value="">全部活动</option>
            {activities.map((activity) => (
              <option key={activity.id} value={String(activity.id)}>{activity.title}</option>
            ))}
          </select>
        </label>
        <button
          type="button"
          onClick={() => {
            setDate("");
            setActivityId("");
            setPage(1);
          }}
          className={adminButtonClass}
        >
          重置筛选
        </button>
      </div>

      <AdminMessage error={error} />

      {loading && !data ? (
        <p className="mt-6 text-sm text-muted" role="status">打卡记录加载中…</p>
      ) : data && data.items.length === 0 ? (
        <p className="mt-6 border border-dashed border-gold/50 p-8 text-center text-sm text-muted">暂无符合条件的打卡记录。</p>
      ) : data ? (
        <>
          <div className="mt-5 space-y-3 md:hidden">
            {data.items.map((item) => (
              <article key={item.id} className="flex gap-3 border border-gold/40 p-4 text-sm">
                <a href={item.photoUrl} target="_blank" rel="noreferrer" className="block h-16 w-16 shrink-0" aria-label="查看打卡照片原图">
                  <img src={thumbnailUrl(item.photoUrl)} alt="打卡凭证" loading="lazy" className="h-16 w-16 border border-gold/40 object-cover" />
                </a>
                <div className="min-w-0 flex-1">
                  <p className="break-words">{item.name} <span className="ml-1 font-mono text-xs text-muted">{item.studentId}</span></p>
                  <p className="mt-1 text-xs text-muted">{item.checkinDate} · {item.activityTitle || "未关联活动"}</p>
                  {item.note && <p className="mt-1 break-words text-xs leading-5">{item.note}</p>}
                </div>
              </article>
            ))}
          </div>
          <div className="mt-5 hidden overflow-x-auto md:block">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-gold/40 text-xs text-muted">
                  <th className="py-3 pr-3 font-medium">日期</th>
                  <th className="py-3 pr-3 font-medium">姓名 / 学号</th>
                  <th className="py-3 pr-3 font-medium">关联活动</th>
                  <th className="py-3 pr-3 font-medium">备注</th>
                  <th className="py-3 pr-3 font-medium">凭证</th>
                  <th className="py-3 font-medium">提交时间</th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((item) => (
                  <tr key={item.id} className="border-b border-gold/20 align-top">
                    <td className="whitespace-nowrap py-3 pr-3 font-mono text-xs">{item.checkinDate}</td>
                    <td className="py-3 pr-3">
                      <span className="block">{item.name}</span>
                      <span className="mt-0.5 block font-mono text-xs text-muted">{item.studentId}</span>
                    </td>
                    <td className="py-3 pr-3 text-xs">{item.activityTitle || "—"}</td>
                    <td className="max-w-[220px] py-3 pr-3 break-words text-xs leading-5">{item.note || "—"}</td>
                    <td className="py-3 pr-3">
                      <a href={item.photoUrl} target="_blank" rel="noreferrer" aria-label="查看打卡照片原图">
                        <img src={thumbnailUrl(item.photoUrl)} alt="打卡凭证" loading="lazy" className="h-12 w-12 border border-gold/40 object-cover" />
                      </a>
                    </td>
                    <td className="whitespace-nowrap py-3 text-xs text-muted">{item.createdAt.slice(0, 19).replace("T", " ")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <AdminPagination page={data.page} pageSize={data.pageSize} total={data.total} onChange={setPage} />
        </>
      ) : null}
    </section>
  );
}

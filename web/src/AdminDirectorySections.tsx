import { useEffect, useState, type FormEvent } from "react";
import { formatKm } from "./leaderboard";
import {
  AdminApiError,
  fetchAdminAuditLogs,
  fetchAdminMembers,
  type AdminMemberItem,
  type AuditLogItem,
  type Paged,
} from "./admin";
import { AdminMessage, AdminPagination, AdminSectionBar, adminButtonClass, adminInputClass } from "./AdminUi";

export function AdminMembersSection({ onUnauthorized }: { onUnauthorized: () => void }) {
  const [queryInput, setQueryInput] = useState("");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [data, setData] = useState<Paged<AdminMemberItem> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError("");
    fetchAdminMembers({ q: query || undefined, page, pageSize: 20 })
      .then((result) => {
        if (!cancelled) setData(result);
      })
      .catch((reason: unknown) => {
        if (reason instanceof AdminApiError && reason.statusCode === 401) {
          onUnauthorized();
          return;
        }
        if (!cancelled) setError(reason instanceof Error ? reason.message : "成员列表加载失败");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [query, page, onUnauthorized]);

  function handleSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setQuery(queryInput.trim());
    setPage(1);
  }

  return (
    <section aria-labelledby="admin-members-title">
      <div id="admin-members-title">
        <AdminSectionBar title="成员列表" count={data ? `共 ${data.total} 人` : undefined} />
      </div>
      <p className="mt-3 text-xs leading-5 text-muted">按学号归并的成员档案与累计数据；累计里程仅统计未下线的里程记录。</p>

      <form onSubmit={handleSearch} className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-end">
        <label className="block flex-1 text-sm">
          搜索成员
          <input
            value={queryInput}
            onChange={(event) => setQueryInput(event.target.value)}
            maxLength={50}
            className={adminInputClass}
            placeholder="输入姓名或学号关键字"
          />
        </label>
        <div className="flex gap-2">
          <button type="submit" className={adminButtonClass}>搜索</button>
          {query && (
            <button
              type="button"
              onClick={() => {
                setQueryInput("");
                setQuery("");
                setPage(1);
              }}
              className={adminButtonClass}
            >
              清除
            </button>
          )}
        </div>
      </form>

      <AdminMessage error={error} />

      {loading && !data ? (
        <p className="mt-6 text-sm text-muted" role="status">成员列表加载中…</p>
      ) : data && data.items.length === 0 ? (
        <p className="mt-6 border border-dashed border-gold/50 p-8 text-center text-sm text-muted">暂无符合条件的成员。</p>
      ) : data ? (
        <>
          <div className="mt-5 space-y-3 md:hidden">
            {data.items.map((member) => (
              <article key={member.studentId} className="border border-gold/40 p-4 text-sm">
                <p className="break-words">{member.name} <span className="ml-1 font-mono text-xs text-muted">{member.studentId}</span></p>
                <p className="mt-2 font-mono text-base">{formatKm(member.totalKm)} km</p>
                <p className="mt-1 text-xs text-muted">
                  里程 {member.runCount} 次 · 打卡 {member.checkinCount} 次 · 帖子 {member.postCount} · 评论 {member.commentCount}
                </p>
              </article>
            ))}
          </div>
          <div className="mt-5 hidden overflow-x-auto md:block">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-gold/40 text-xs text-muted">
                  <th className="py-3 pr-3 font-medium">姓名</th>
                  <th className="py-3 pr-3 font-medium">学号</th>
                  <th className="py-3 pr-3 text-right font-medium">累计里程</th>
                  <th className="py-3 pr-3 text-right font-medium">里程次数</th>
                  <th className="py-3 pr-3 text-right font-medium">打卡次数</th>
                  <th className="py-3 pr-3 text-right font-medium">帖子</th>
                  <th className="py-3 pr-3 text-right font-medium">评论</th>
                  <th className="py-3 font-medium">建档时间</th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((member) => (
                  <tr key={member.studentId} className="border-b border-gold/20">
                    <td className="py-3 pr-3">{member.name}</td>
                    <td className="py-3 pr-3 font-mono text-xs">{member.studentId}</td>
                    <td className="py-3 pr-3 text-right font-mono">{formatKm(member.totalKm)} km</td>
                    <td className="py-3 pr-3 text-right">{member.runCount}</td>
                    <td className="py-3 pr-3 text-right">{member.checkinCount}</td>
                    <td className="py-3 pr-3 text-right">{member.postCount}</td>
                    <td className="py-3 pr-3 text-right">{member.commentCount}</td>
                    <td className="whitespace-nowrap py-3 font-mono text-xs text-muted">{member.createdAt.slice(0, 10)}</td>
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

export function AdminAuditSection({ onUnauthorized }: { onUnauthorized: () => void }) {
  const [page, setPage] = useState(1);
  const [data, setData] = useState<Paged<AuditLogItem> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError("");
    fetchAdminAuditLogs({ page, pageSize: 30 })
      .then((result) => {
        if (!cancelled) setData(result);
      })
      .catch((reason: unknown) => {
        if (reason instanceof AdminApiError && reason.statusCode === 401) {
          onUnauthorized();
          return;
        }
        if (!cancelled) setError(reason instanceof Error ? reason.message : "审计日志加载失败");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [page, onUnauthorized]);

  return (
    <section aria-labelledby="admin-audit-title">
      <div id="admin-audit-title">
        <AdminSectionBar title="审计日志" count={data ? `共 ${data.total} 条` : undefined} />
      </div>
      <p className="mt-3 text-xs leading-5 text-muted">管理员的活动、核验、下线、恢复、内容删除与主题配色等写操作均留痕于此。</p>
      <AdminMessage error={error} />

      {loading && !data ? (
        <p className="mt-6 text-sm text-muted" role="status">审计日志加载中…</p>
      ) : data && data.items.length === 0 ? (
        <p className="mt-6 border border-dashed border-gold/50 p-8 text-center text-sm text-muted">暂无审计记录。</p>
      ) : data ? (
        <>
          <div className="mt-5 space-y-3 md:hidden">
            {data.items.map((log) => (
              <article key={log.id} className="border border-gold/40 p-4 text-sm">
                <p className="font-mono text-xs text-muted">{log.createdAt.slice(0, 19).replace("T", " ")}</p>
                <p className="mt-1 break-words">{log.action} <span className="text-xs text-muted">· {log.adminUsername ?? `管理员 #${log.adminId ?? "-"}`}</span></p>
                <p className="mt-1 text-xs text-muted">对象：{log.targetType} #{log.targetId ?? "-"}</p>
                {Object.keys(log.detail).length > 0 && (
                  <p className="mt-2 break-all font-mono text-xs leading-5 text-muted">{JSON.stringify(log.detail)}</p>
                )}
              </article>
            ))}
          </div>
          <div className="mt-5 hidden overflow-x-auto md:block">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-gold/40 text-xs text-muted">
                  <th className="py-3 pr-3 font-medium">时间</th>
                  <th className="py-3 pr-3 font-medium">管理员</th>
                  <th className="py-3 pr-3 font-medium">操作</th>
                  <th className="py-3 pr-3 font-medium">对象</th>
                  <th className="py-3 font-medium">详情</th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((log) => (
                  <tr key={log.id} className="border-b border-gold/20 align-top">
                    <td className="whitespace-nowrap py-3 pr-3 font-mono text-xs text-muted">{log.createdAt.slice(0, 19).replace("T", " ")}</td>
                    <td className="py-3 pr-3 text-xs">{log.adminUsername ?? log.adminId ?? "—"}</td>
                    <td className="py-3 pr-3 font-mono text-xs">{log.action}</td>
                    <td className="whitespace-nowrap py-3 pr-3 text-xs">{log.targetType} #{log.targetId ?? "—"}</td>
                    <td className="max-w-[280px] py-3 break-all font-mono text-xs leading-5 text-muted">
                      {Object.keys(log.detail).length > 0 ? JSON.stringify(log.detail) : "—"}
                    </td>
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

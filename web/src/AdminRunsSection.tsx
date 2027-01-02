import { useEffect, useState } from "react";
import { formatDuration, formatPace } from "./checkin";
import { formatKm } from "./leaderboard";
import { thumbnailUrl } from "./me";
import {
  AdminApiError,
  adminCsvHref,
  adminRunStatusClasses,
  adminRunStatusLabels,
  adminRunVerifyClasses,
  adminRunVerifyLabels,
  anomalyLabels,
  fetchAdminRuns,
  setAdminRunStatus,
  verifyAdminRun,
  type AdminRunItem,
  type Paged,
  type RunStatus,
  type RunVerifyState,
} from "./admin";
import { AdminMessage, AdminPagination, AdminSectionBar, adminButtonClass, adminChipClass } from "./AdminUi";

interface AdminRunsSectionProps {
  onUnauthorized: () => void;
  initialVerifyState?: RunVerifyState | "";
  initialStatus?: RunStatus | "";
  initialAnomaly?: boolean;
}

export default function AdminRunsSection({
  onUnauthorized,
  initialVerifyState = "",
  initialStatus = "",
  initialAnomaly = false,
}: AdminRunsSectionProps) {
  const [verifyState, setVerifyState] = useState<RunVerifyState | "">(initialVerifyState);
  const [status, setStatus] = useState<RunStatus | "">(initialStatus);
  const [anomalyOnly, setAnomalyOnly] = useState(initialAnomaly);
  const [page, setPage] = useState(1);
  const [data, setData] = useState<Paged<AdminRunItem> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [actionError, setActionError] = useState("");
  const [actingId, setActingId] = useState<number | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError("");
    fetchAdminRuns({
      verifyState: verifyState || undefined,
      status: status || undefined,
      anomaly: anomalyOnly,
      page,
      pageSize: 20,
    })
      .then((result) => {
        if (!cancelled) setData(result);
      })
      .catch((reason: unknown) => {
        if (reason instanceof AdminApiError && reason.statusCode === 401) {
          onUnauthorized();
          return;
        }
        if (!cancelled) setError(reason instanceof Error ? reason.message : "里程记录加载失败");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [verifyState, status, anomalyOnly, page, reloadKey, onUnauthorized]);

  async function handleAction(run: AdminRunItem, kind: "verify" | "flag" | "remove" | "restore") {
    let note: string | undefined;
    if (kind === "remove" || kind === "restore") {
      const input = window.prompt(
        kind === "remove" ? "下线备注（选填，取消则不操作）" : "恢复备注（选填，取消则不操作）",
        "",
      );
      if (input === null) return;
      note = input.trim() || undefined;
    }
    setActingId(run.id);
    setMessage("");
    setActionError("");
    try {
      if (kind === "verify" || kind === "flag") {
        await verifyAdminRun(run.id, kind, note);
      } else {
        await setAdminRunStatus(run.id, kind === "remove" ? "removed" : "published", note);
      }
      setMessage(
        kind === "verify"
          ? `已将「${run.name}」的里程记录标记为已核验。`
          : kind === "flag"
            ? `已将「${run.name}」的里程记录标记为异常，等待复核。`
            : kind === "remove"
              ? `已下线「${run.name}」的里程记录，排行榜立即扣除该距离。`
              : `已恢复「${run.name}」的里程记录，重新计入排行榜。`,
      );
      setReloadKey((value) => value + 1);
    } catch (reason: unknown) {
      if (reason instanceof AdminApiError && reason.statusCode === 401) {
        onUnauthorized();
        return;
      }
      setActionError(reason instanceof Error ? reason.message : "操作失败，请稍后再试");
    } finally {
      setActingId(null);
    }
  }

  const csvHref = adminCsvHref("/api/admin/runs", {
    verifyState: verifyState || undefined,
    status: status || undefined,
    anomaly: anomalyOnly ? true : undefined,
  });

  const verifyOptions: { value: RunVerifyState | ""; label: string }[] = [
    { value: "", label: "全部核验状态" },
    { value: "unverified", label: "待核验" },
    { value: "verified", label: "已核验" },
    { value: "flagged", label: "异常" },
  ];
  const statusOptions: { value: RunStatus | ""; label: string }[] = [
    { value: "", label: "全部状态" },
    { value: "published", label: "已发布" },
    { value: "removed", label: "已下线" },
  ];

  function renderActions(run: AdminRunItem) {
    const busy = actingId === run.id;
    return (
      <div className="flex flex-wrap gap-2">
        {run.verifyState !== "verified" && (
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleAction(run, "verify")}
            className="min-h-11 border border-mountain/50 px-3 text-xs transition-colors hover:bg-mountain/10 disabled:opacity-50"
          >
            标记已核验
          </button>
        )}
        {run.verifyState !== "flagged" && (
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleAction(run, "flag")}
            className="min-h-11 border border-cinnabar/45 px-3 text-xs text-cinnabar transition-colors hover:bg-cinnabar/5 disabled:opacity-50"
          >
            标记异常
          </button>
        )}
        {run.status === "published" ? (
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleAction(run, "remove")}
            className="min-h-11 border border-cinnabar/45 px-3 text-xs text-cinnabar transition-colors hover:bg-cinnabar/5 disabled:opacity-50"
          >
            下线
          </button>
        ) : (
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleAction(run, "restore")}
            className="min-h-11 border border-ink/25 px-3 text-xs transition-colors hover:border-mountain disabled:opacity-50"
          >
            恢复
          </button>
        )}
      </div>
    );
  }

  return (
    <section aria-labelledby="admin-runs-title">
      <div id="admin-runs-title">
        <AdminSectionBar title="里程核验" count={data ? `共 ${data.total} 条` : undefined}>
          <a href={csvHref} className={adminButtonClass} download>导出 CSV</a>
        </AdminSectionBar>
      </div>
      <p className="mt-3 text-xs leading-5 text-muted">
        提交即上榜，管理员在此事后核验：可标记「已核验 / 异常」，或下线 / 恢复记录；下线后立即退出排行榜。异常提示仅作辅助筛选，不自动拦截提交。
      </p>

      <div className="mt-4 flex flex-wrap gap-2" role="group" aria-label="按核验状态筛选">
        {verifyOptions.map((item) => (
          <button
            key={item.value || "all"}
            type="button"
            aria-pressed={verifyState === item.value}
            onClick={() => {
              setVerifyState(item.value);
              setPage(1);
            }}
            className={adminChipClass(verifyState === item.value)}
          >
            {item.label}
          </button>
        ))}
      </div>
      <div className="mt-2 flex flex-wrap gap-2" role="group" aria-label="按发布状态与异常筛选">
        {statusOptions.map((item) => (
          <button
            key={item.value || "all"}
            type="button"
            aria-pressed={status === item.value}
            onClick={() => {
              setStatus(item.value);
              setPage(1);
            }}
            className={adminChipClass(status === item.value)}
          >
            {item.label}
          </button>
        ))}
        <button
          type="button"
          aria-pressed={anomalyOnly}
          onClick={() => {
            setAnomalyOnly((value) => !value);
            setPage(1);
          }}
          className={adminChipClass(anomalyOnly)}
        >
          仅看异常记录
        </button>
        <button
          type="button"
          onClick={() => {
            setVerifyState("");
            setStatus("");
            setAnomalyOnly(false);
            setPage(1);
          }}
          className={adminButtonClass}
        >
          重置筛选
        </button>
      </div>

      <AdminMessage message={message} error={error || actionError} />

      {loading && !data ? (
        <p className="mt-6 text-sm text-muted" role="status">里程记录加载中…</p>
      ) : data && data.items.length === 0 ? (
        <p className="mt-6 border border-dashed border-gold/50 p-8 text-center text-sm text-muted">暂无符合条件的里程记录。</p>
      ) : data ? (
        <>
          <div className="mt-5 space-y-4 md:hidden">
            {data.items.map((run) => (
              <article key={run.id} className={`border p-4 text-sm ${run.status === "removed" ? "border-cinnabar/40 bg-cinnabar/5" : "border-gold/40"}`}>
                <div className="flex gap-3">
                  <a href={run.photoUrl} target="_blank" rel="noreferrer" className="block h-14 w-14 shrink-0" aria-label="查看里程凭证原图">
                    <img src={thumbnailUrl(run.photoUrl)} alt="里程凭证" loading="lazy" className="h-14 w-14 border border-gold/40 object-cover" />
                  </a>
                  <div className="min-w-0 flex-1">
                    <p className="break-words">{run.name} <span className="ml-1 font-mono text-xs text-muted">{run.studentId}</span></p>
                    <p className="mt-1 text-xs text-muted">{run.runDate} · {formatKm(run.distanceKm)} km · {formatDuration(run.durationSec)} · {formatPace(run.paceSecPerKm)}/km</p>
                    <div className="mt-2 flex flex-wrap items-center gap-2">
                      <span className={`border px-2 py-0.5 text-xs ${adminRunVerifyClasses[run.verifyState]}`}>{adminRunVerifyLabels[run.verifyState]}</span>
                      <span className={`border px-2 py-0.5 text-xs ${adminRunStatusClasses[run.status]}`}>{adminRunStatusLabels[run.status]}</span>
                    </div>
                  </div>
                </div>
                {run.anomalyFlags.length > 0 && (
                  <p className="mt-2 break-words text-xs leading-5 text-cinnabar">
                    异常提示：{run.anomalyFlags.map((flag) => anomalyLabels[flag] ?? flag).join("；")}
                  </p>
                )}
                {run.verifyNote && <p className="mt-2 break-words text-xs text-muted">核验备注：{run.verifyNote}</p>}
                {run.note && <p className="mt-2 break-words text-xs leading-5">{run.note}</p>}
                <div className="mt-3">{renderActions(run)}</div>
              </article>
            ))}
          </div>

          <div className="mt-5 hidden overflow-x-auto md:block">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-gold/40 text-xs text-muted">
                  <th className="py-3 pr-3 font-medium">日期</th>
                  <th className="py-3 pr-3 font-medium">成员 / 凭证</th>
                  <th className="py-3 pr-3 font-medium">距离 · 用时 · 配速</th>
                  <th className="py-3 pr-3 font-medium">核验 / 状态</th>
                  <th className="py-3 pr-3 font-medium">异常提示</th>
                  <th className="py-3 font-medium">操作</th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((run) => (
                  <tr key={run.id} className="border-b border-gold/20 align-top">
                    <td className="whitespace-nowrap py-3 pr-3 font-mono text-xs">{run.runDate}</td>
                    <td className="py-3 pr-3">
                      <div className="flex items-center gap-2">
                        <a href={run.photoUrl} target="_blank" rel="noreferrer" aria-label="查看里程凭证原图">
                          <img src={thumbnailUrl(run.photoUrl)} alt="里程凭证" loading="lazy" className="h-11 w-11 border border-gold/40 object-cover" />
                        </a>
                        <div className="min-w-0">
                          <span className="block text-sm">{run.name}</span>
                          <span className="mt-0.5 block font-mono text-xs text-muted">{run.studentId}</span>
                        </div>
                      </div>
                    </td>
                    <td className="whitespace-nowrap py-3 pr-3 text-xs leading-6">
                      <span className="block font-mono">{formatKm(run.distanceKm)} km · {formatDuration(run.durationSec)}</span>
                      <span className="block text-muted">配速 {formatPace(run.paceSecPerKm)}/km</span>
                    </td>
                    <td className="py-3 pr-3">
                      <div className="flex flex-col items-start gap-1">
                        <span className={`border px-2 py-0.5 text-xs ${adminRunVerifyClasses[run.verifyState]}`}>{adminRunVerifyLabels[run.verifyState]}</span>
                        <span className={`border px-2 py-0.5 text-xs ${adminRunStatusClasses[run.status]}`}>{adminRunStatusLabels[run.status]}</span>
                      </div>
                      {run.verifyNote && <p className="mt-1 max-w-[140px] break-words text-xs text-muted">{run.verifyNote}</p>}
                    </td>
                    <td className="max-w-[190px] py-3 pr-3 text-xs leading-5">
                      {run.anomalyFlags.length === 0 ? (
                        <span className="text-muted">—</span>
                      ) : (
                        <ul className="space-y-1 text-cinnabar">
                          {run.anomalyFlags.map((flag) => (
                            <li key={flag} className="break-words">{anomalyLabels[flag] ?? flag}</li>
                          ))}
                        </ul>
                      )}
                      {run.note && <p className="mt-1 break-words text-muted">备注：{run.note}</p>}
                    </td>
                    <td className="py-3">{renderActions(run)}</td>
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

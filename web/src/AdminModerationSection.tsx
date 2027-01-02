import { useEffect, useState } from "react";
import { formatPostTime, postTagClasses, postTagLabels } from "./posts";
import {
  AdminApiError,
  deleteAdminComment,
  deleteAdminPost,
  fetchAdminPosts,
  type AdminCommentItem,
  type AdminPostItem,
  type Paged,
} from "./admin";
import { AdminMessage, AdminPagination, AdminSectionBar, adminDangerButtonClass } from "./AdminUi";

export default function AdminModerationSection({ onUnauthorized }: { onUnauthorized: () => void }) {
  const [page, setPage] = useState(1);
  const [data, setData] = useState<Paged<AdminPostItem> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [actionError, setActionError] = useState("");
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError("");
    fetchAdminPosts({ page, pageSize: 20 })
      .then((result) => {
        if (!cancelled) setData(result);
      })
      .catch((reason: unknown) => {
        if (reason instanceof AdminApiError && reason.statusCode === 401) {
          onUnauthorized();
          return;
        }
        if (!cancelled) setError(reason instanceof Error ? reason.message : "内容加载失败");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [page, reloadKey, onUnauthorized]);

  async function handleRemovePost(post: AdminPostItem) {
    if (!window.confirm(`确认删除帖子「${post.title}」吗？删除后前台立即不可见，操作会写入审计日志。`)) return;
    setBusyKey(`post-${post.id}`);
    setMessage("");
    setActionError("");
    try {
      await deleteAdminPost(post.id);
      setMessage(`帖子「${post.title}」已删除（软删除），前台不再展示。`);
      setReloadKey((value) => value + 1);
    } catch (reason: unknown) {
      if (reason instanceof AdminApiError && reason.statusCode === 401) {
        onUnauthorized();
        return;
      }
      setActionError(reason instanceof Error ? reason.message : "删除帖子失败");
    } finally {
      setBusyKey(null);
    }
  }

  async function handleRemoveComment(comment: AdminCommentItem) {
    if (!window.confirm("确认删除这条评论吗？删除后前台立即不可见，操作会写入审计日志。")) return;
    setBusyKey(`comment-${comment.id}`);
    setMessage("");
    setActionError("");
    try {
      await deleteAdminComment(comment.id);
      setMessage("评论已删除（软删除），前台不再展示。");
      setReloadKey((value) => value + 1);
    } catch (reason: unknown) {
      if (reason instanceof AdminApiError && reason.statusCode === 401) {
        onUnauthorized();
        return;
      }
      setActionError(reason instanceof Error ? reason.message : "删除评论失败");
    } finally {
      setBusyKey(null);
    }
  }

  return (
    <section aria-labelledby="admin-moderation-title">
      <div id="admin-moderation-title">
        <AdminSectionBar title="内容治理" count={data ? `共 ${data.total} 篇帖子` : undefined} />
      </div>
      <p className="mt-3 text-xs leading-5 text-muted">
        先发布后治理：帖子与评论提交后立即可见；删除为软删除（status=removed），前台立即隐藏，所有删除操作写入审计日志。
      </p>

      <AdminMessage message={message} error={error || actionError} />

      {loading && !data ? (
        <p className="mt-6 text-sm text-muted" role="status">内容加载中…</p>
      ) : data && data.items.length === 0 ? (
        <p className="mt-6 border border-dashed border-gold/50 p-8 text-center text-sm text-muted">暂时没有帖子。</p>
      ) : data ? (
        <>
          <div className="mt-5 space-y-4">
            {data.items.map((post) => (
              <article key={post.id} className={`border p-4 sm:p-5 ${post.status === "removed" ? "border-cinnabar/40 bg-cinnabar/5" : "border-gold/40"}`}>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={`border px-2 py-0.5 text-xs ${postTagClasses[post.tag]}`}>{postTagLabels[post.tag]}</span>
                      <span className={`border px-2 py-0.5 text-xs ${post.status === "removed" ? "border-cinnabar/45 text-cinnabar" : "border-mountain/45 bg-mountain/10 text-ink"}`}>
                        {post.status === "removed" ? "已移除" : "已发布"}
                      </span>
                      <span className="text-xs text-muted">{post.authorName} · {formatPostTime(post.createdAt)}</span>
                    </div>
                    <h3 className="mt-2 break-words font-serif text-xl">
                      <a href={`/posts/${post.id}`} target="_blank" rel="noreferrer" className="hover:text-cinnabar">{post.title}</a>
                    </h3>
                    <p className="mt-2 line-clamp-4 break-words whitespace-pre-line text-sm leading-6 text-muted">{post.body}</p>
                  </div>
                  {post.status === "published" ? (
                    <button
                      type="button"
                      disabled={busyKey !== null}
                      onClick={() => void handleRemovePost(post)}
                      className={`${adminDangerButtonClass} shrink-0`}
                    >
                      {busyKey === `post-${post.id}` ? "删除中…" : "删除帖子"}
                    </button>
                  ) : (
                    <span className="text-xs text-cinnabar">已软删除</span>
                  )}
                </div>

                <div className="mt-4 border-t border-gold/25 pt-3">
                  <p className="text-xs text-muted">评论 {post.comments.length} 条</p>
                  {post.comments.length === 0 ? (
                    <p className="mt-2 text-xs text-muted">暂无评论</p>
                  ) : (
                    <ul className="mt-2 space-y-3">
                      {post.comments.map((comment) => (
                        <li key={comment.id} className="flex flex-wrap items-start justify-between gap-3 border-l-2 border-gold/40 pl-3">
                          <div className="min-w-0 flex-1">
                            <p className="text-xs text-muted">
                              {comment.authorName} · {formatPostTime(comment.createdAt)}
                              {comment.status === "removed" && <span className="ml-2 text-cinnabar">已移除</span>}
                            </p>
                            <p className={`mt-1 break-words text-sm leading-6 ${comment.status === "removed" ? "text-muted line-through" : ""}`}>
                              {comment.body}
                            </p>
                          </div>
                          {comment.status === "published" && (
                            <button
                              type="button"
                              disabled={busyKey !== null}
                              onClick={() => void handleRemoveComment(comment)}
                              className="min-h-11 shrink-0 border border-cinnabar/45 px-3 text-xs text-cinnabar transition-colors hover:bg-cinnabar/5 disabled:opacity-50"
                            >
                              {busyKey === `comment-${comment.id}` ? "删除中…" : "删除评论"}
                            </button>
                          )}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </article>
            ))}
          </div>
          <AdminPagination page={data.page} pageSize={data.pageSize} total={data.total} onChange={setPage} />
        </>
      ) : null}
    </section>
  );
}

import { useEffect, useRef, useState, type FormEvent } from "react";
import SiteLayout from "./SiteLayout";
import PostShareButton from "./PostShareButton";
import { readRememberedIdentity, rememberIdentity } from "./activities";
import {
  createComment,
  fetchPost,
  formatPostTime,
  postTagClasses,
  postTagLabels,
  type PostDetail,
} from "./posts";

export default function PostDetailPage({ id }: { id: number }) {
  const [post, setPost] = useState<PostDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const lightboxClose = useRef<HTMLButtonElement>(null);

  const [identity, setIdentity] = useState(() => readRememberedIdentity());
  const [commentBody, setCommentBody] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState("");
  const [commentError, setCommentError] = useState("");

  useEffect(() => {
    if (!lightboxOpen) return;
    lightboxClose.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setLightboxOpen(false);
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [lightboxOpen]);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError("");
    fetchPost(id, controller.signal)
      .then(setPost)
      .catch((reason: unknown) => {
        if (reason instanceof DOMException && reason.name === "AbortError") return;
        setError(reason instanceof Error ? reason.message : "帖子加载失败，请稍后再试");
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [id, reloadKey]);

  async function handleComment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!post) return;
    setMessage("");
    setCommentError("");
    const nextIdentity = { name: identity.name.trim(), studentId: identity.studentId.trim() };
    const trimmedBody = commentBody.trim();
    if (nextIdentity.name.length === 0) {
      setCommentError("请填写姓名");
      return;
    }
    if (nextIdentity.studentId.length < 4) {
      setCommentError("请填写正确的学号（至少 4 位）");
      return;
    }
    if (trimmedBody.length === 0) {
      setCommentError("请填写评论内容");
      return;
    }

    setSubmitting(true);
    try {
      await createComment(post.id, { ...nextIdentity, body: trimmedBody });
      rememberIdentity(nextIdentity);
      setIdentity(nextIdentity);
      setCommentBody("");
      setMessage("评论已发布，所有同学现在都能看到。");
      setReloadKey((value) => value + 1);
    } catch (reason: unknown) {
      setCommentError(reason instanceof Error ? reason.message : "评论提交失败，请稍后再试");
    } finally {
      setSubmitting(false);
    }
  }

  if (loading && !post) {
    return (
      <SiteLayout>
        <p className="mx-auto max-w-[760px] px-5 py-16 text-sm text-muted md:px-6" role="status">帖子加载中…</p>
      </SiteLayout>
    );
  }

  if (error || !post) {
    return (
      <SiteLayout>
        <div className="mx-auto max-w-[760px] px-5 py-16 md:px-6">
          <p role="alert" className="border border-cinnabar/35 bg-cinnabar/5 p-4 text-sm leading-6 text-cinnabar">
            {error || "帖子不存在或已被删除"}
          </p>
          <div className="mt-5 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => setReloadKey((value) => value + 1)}
              className="min-h-11 border border-cinnabar/40 px-5 text-sm text-cinnabar hover:bg-cinnabar/5"
            >
              重新加载
            </button>
            <a href="/posts" className="inline-flex min-h-11 items-center border border-gold/45 px-5 text-sm text-muted hover:text-cinnabar">
              返回跑友分享
            </a>
          </div>
        </div>
      </SiteLayout>
    );
  }

  return (
    <SiteLayout>
      <article className="mx-auto max-w-[760px] px-5 py-10 md:px-6 md:py-14">
        <a href="/posts" className="inline-flex min-h-11 items-center text-sm text-muted hover:text-cinnabar">← 返回跑友分享</a>

        <header className="mt-4 border-b border-gold/30 pb-7">
          <div className="flex flex-wrap items-center gap-2">
            <span className={`border px-2 py-0.5 text-xs ${postTagClasses[post.tag]}`}>
              {postTagLabels[post.tag]}
            </span>
            <span className="text-xs text-muted">{formatPostTime(post.createdAt)}</span>
          </div>
          <h1 className="mt-4 break-words font-serif text-3xl leading-tight tracking-[0.06em] sm:text-4xl">{post.title}</h1>
          <p className="mt-4 text-sm text-muted">作者：{post.authorName}</p>
          <div className="mt-5 flex flex-wrap items-center gap-3">
            <PostShareButton post={post} />
          </div>
        </header>

        {post.photoUrl && (
          <figure className="mt-7">
            <button
              type="button"
              onClick={() => setLightboxOpen(true)}
              className="block w-full cursor-zoom-in border border-gold/40 p-0 text-left"
              aria-label={`查看配图大图：${post.title}`}
            >
              <img src={post.photoUrl} alt={`${post.title} 配图`} className="max-h-[420px] w-full object-cover" />
            </button>
            <figcaption className="mt-2 text-xs text-muted">点击图片可查看大图</figcaption>
          </figure>
        )}

        <div className="mt-7 break-words whitespace-pre-line text-base leading-8">{post.body}</div>

        <section aria-labelledby="comments-title" className="mt-12 border-t border-gold/30 pt-8">
          <div className="flex items-baseline gap-3">
            <h2 id="comments-title" className="font-serif text-2xl tracking-[0.1em]">评论</h2>
            <span className="text-sm text-muted">{post.comments.length} 条</span>
          </div>

          {post.comments.length === 0 ? (
            <p className="mt-5 border border-dashed border-gold/50 p-6 text-sm text-muted">还没有评论，来说两句吧。</p>
          ) : (
            <ul className="mt-3">
              {post.comments.map((comment) => (
                <li key={comment.id} className="border-b border-gold/25 py-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
                    <span className="text-sm text-ink">{comment.authorName}</span>
                    <span>{formatPostTime(comment.createdAt)}</span>
                  </div>
                  <p className="mt-2 break-words whitespace-pre-line text-sm leading-7">{comment.body}</p>
                </li>
              ))}
            </ul>
          )}

          <form onSubmit={handleComment} noValidate className="mt-8 border border-gold/40 p-5 sm:p-6">
            <h3 className="font-serif text-xl tracking-[0.08em]">发表评论</h3>
            <p className="mt-2 text-xs leading-5 text-muted">评论直接发布即可见；请填写姓名与学号，同一学号需与首次登记姓名一致。</p>

            {message && (
              <p role="status" className="mt-4 border border-mountain/40 bg-mountain/10 p-3 text-sm leading-6">{message}</p>
            )}
            {commentError && (
              <p role="alert" className="mt-4 border border-cinnabar/35 bg-cinnabar/5 p-3 text-sm leading-6 text-cinnabar">{commentError}</p>
            )}

            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              <div className="min-w-0">
                <label htmlFor="comment-name" className="text-sm">姓名</label>
                <input
                  id="comment-name"
                  name="name"
                  value={identity.name}
                  onChange={(event) => setIdentity((current) => ({ ...current, name: event.target.value }))}
                  required
                  maxLength={30}
                  autoComplete="name"
                  className="mt-2 min-h-11 w-full border border-gold/45 bg-paper px-3 text-sm outline-none focus:border-cinnabar"
                  placeholder="请输入真实姓名"
                />
              </div>
              <div className="min-w-0">
                <label htmlFor="comment-studentId" className="text-sm">学号</label>
                <input
                  id="comment-studentId"
                  name="studentId"
                  value={identity.studentId}
                  onChange={(event) => setIdentity((current) => ({ ...current, studentId: event.target.value }))}
                  required
                  minLength={4}
                  maxLength={20}
                  inputMode="numeric"
                  autoComplete="off"
                  className="mt-2 min-h-11 w-full border border-gold/45 bg-paper px-3 text-sm outline-none focus:border-cinnabar"
                  placeholder="请输入学号"
                />
              </div>
            </div>
            <div className="mt-4">
              <label htmlFor="comment-body" className="text-sm">评论内容</label>
              <textarea
                id="comment-body"
                name="body"
                value={commentBody}
                onChange={(event) => setCommentBody(event.target.value)}
                required
                maxLength={500}
                rows={4}
                className="mt-2 w-full border border-gold/45 bg-paper px-3 py-2 text-sm leading-7 outline-none focus:border-cinnabar"
                placeholder="友善交流，分享你的经验或建议（1～500 字）"
              />
              <p className="mt-1 text-right text-xs text-muted">{commentBody.trim().length} / 500</p>
            </div>
            <button
              type="submit"
              disabled={submitting}
              className="mt-4 min-h-12 w-full bg-cinnabar px-6 text-sm text-paper transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
            >
              {submitting ? "正在发布…" : "发布评论"}
            </button>
          </form>
        </section>
      </article>

      {lightboxOpen && post.photoUrl && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-ink/85 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="配图大图预览"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setLightboxOpen(false);
          }}
        >
          <button
            ref={lightboxClose}
            type="button"
            onClick={() => setLightboxOpen(false)}
            aria-label="关闭大图"
            className="absolute right-4 top-4 flex size-11 items-center justify-center border border-paper/60 bg-paper text-xl leading-none text-ink"
          >
            ×
          </button>
          <img
            src={post.photoUrl}
            alt={`${post.title} 配图大图`}
            className="max-h-[88vh] max-w-full border border-gold/50 bg-paper object-contain"
          />
        </div>
      )}
    </SiteLayout>
  );
}

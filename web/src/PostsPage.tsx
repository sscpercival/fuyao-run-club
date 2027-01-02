import { useCallback, useEffect, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import SiteLayout from "./SiteLayout";
import { readRememberedIdentity, rememberIdentity } from "./activities";
import { ACCEPTED_IMAGE_TYPES, uploadImage, validateImageFile, type UploadedImage } from "./checkin";
import { thumbnailUrl } from "./me";
import {
  createPost,
  fetchPosts,
  formatPostTime,
  postSorts,
  postTagClasses,
  postTagLabels,
  postTags,
  type PostListData,
  type PostSort,
  type PostTag,
} from "./posts";

type TagFilter = "all" | PostTag;

const fileInputClass =
  "mt-2 block min-h-11 w-full max-w-full min-w-0 cursor-pointer overflow-hidden border border-gold/45 bg-paper text-sm file:mr-3 file:min-h-10 file:border-0 file:border-r file:border-gold/45 file:bg-mountain/10 file:px-4 file:text-sm file:text-ink";

export default function PostsPage() {
  const [tag, setTag] = useState<TagFilter>("all");
  const [sort, setSort] = useState<PostSort>("latest");
  const [data, setData] = useState<PostListData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);

  const [formOpen, setFormOpen] = useState(false);
  const [identity, setIdentity] = useState(() => readRememberedIdentity());
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [postTag, setPostTag] = useState<PostTag>("training");
  const [uploadedPhoto, setUploadedPhoto] = useState<UploadedImage | null>(null);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [fileInputKey, setFileInputKey] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState("");
  const [formError, setFormError] = useState("");
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError("");
    fetchPosts(tag, sort, 1, 50, controller.signal)
      .then(setData)
      .catch((reason: unknown) => {
        if (reason instanceof DOMException && reason.name === "AbortError") return;
        setError(reason instanceof Error ? reason.message : "帖子加载失败，请稍后再试");
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [tag, sort, reloadKey]);

  const reload = useCallback(() => setReloadKey((value) => value + 1), []);

  function toggleForm() {
    setFormOpen((value) => !value);
    setFormError("");
    setMessage("");
  }

  function openFormFromEmpty() {
    setFormOpen(true);
    setFormError("");
    setMessage("");
    window.setTimeout(() => formRef.current?.scrollIntoView({ block: "start" }), 0);
  }

  async function handlePhotoChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0] ?? null;
    setFormError("");
    setMessage("");
    if (!file) return;
    const validation = validateImageFile(file);
    if (validation) {
      setFormError(validation);
      event.target.value = "";
      return;
    }
    setUploadingPhoto(true);
    try {
      // 复用 /api/uploads：服务端压缩、生成缩略图、剥离 EXIF/GPS。
      const uploaded = await uploadImage(file, "photo");
      setUploadedPhoto(uploaded);
    } catch (reason: unknown) {
      setFormError(reason instanceof Error ? reason.message : "图片上传失败，请稍后再试");
      setFileInputKey((value) => value + 1);
    } finally {
      setUploadingPhoto(false);
    }
  }

  function removePhoto() {
    setUploadedPhoto(null);
    setFileInputKey((value) => value + 1);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    setFormError("");
    if (uploadingPhoto) {
      setFormError("图片正在上传，请稍候再发布");
      return;
    }
    const nextIdentity = { name: identity.name.trim(), studentId: identity.studentId.trim() };
    const trimmedTitle = title.trim();
    const trimmedBody = body.trim();
    if (nextIdentity.name.length === 0) {
      setFormError("请填写姓名");
      return;
    }
    if (nextIdentity.studentId.length < 4) {
      setFormError("请填写正确的学号（至少 4 位）");
      return;
    }
    if (trimmedTitle.length < 2) {
      setFormError("标题至少 2 个字");
      return;
    }
    if (trimmedBody.length < 5) {
      setFormError("正文至少 5 个字");
      return;
    }

    setSubmitting(true);
    try {
      const created = await createPost({
        ...nextIdentity,
        title: trimmedTitle,
        body: trimmedBody,
        tag: postTag,
        photoUrl: uploadedPhoto?.url,
      });
      rememberIdentity(nextIdentity);
      setIdentity(nextIdentity);
      setTitle("");
      setBody("");
      setUploadedPhoto(null);
      setFileInputKey((value) => value + 1);
      setFormOpen(false);
      setTag("all");
      setSort("latest");
      setMessage(`发布成功：「${created.title}」${created.photoUrl ? "（含配图）" : ""}已直接显示在跑友分享列表中。`);
      reload();
    } catch (reason: unknown) {
      setFormError(reason instanceof Error ? reason.message : "发帖未能完成，请稍后再试");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <SiteLayout>
      <section className="mx-auto max-w-[1080px] px-5 py-10 md:px-6 md:py-14">
        <header className="flex flex-col gap-5 border-b border-gold/30 pb-7 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-xs tracking-[0.24em] text-cinnabar">RUNNER STORIES</p>
            <h1 className="mt-3 font-serif text-3xl tracking-[0.12em] sm:text-4xl">跑友分享</h1>
            <p className="mt-4 max-w-xl text-sm leading-7 text-muted">
              装备心得、训练记录、赛事见闻与新手问答。帖子与评论直接发布即可见，负责人会事后巡查并处理违规内容。
            </p>
          </div>
          <button
            type="button"
            aria-expanded={formOpen}
            onClick={toggleForm}
            className="min-h-11 shrink-0 bg-cinnabar px-6 text-sm text-paper transition-opacity hover:opacity-90"
          >
            {formOpen ? "收起发帖表单" : "我要发帖"}
          </button>
        </header>

        {formOpen && (
          <form ref={formRef} onSubmit={handleSubmit} noValidate className="mt-7 border border-gold/45 bg-paper p-5 sm:p-7">
            <h2 className="font-serif text-2xl tracking-[0.1em]">发布新帖</h2>
            <p className="mt-2 text-xs leading-5 text-muted">提交后直接发布，无需审核；标题 2～80 字，正文 5～5000 字，可附带一张配图。</p>
            {formError && (
              <p role="alert" className="mt-4 border border-cinnabar/35 bg-cinnabar/5 p-3 text-sm leading-6 text-cinnabar">{formError}</p>
            )}
            <div className="mt-5 grid gap-5 sm:grid-cols-2">
              <div className="min-w-0">
                <label htmlFor="post-name" className="text-sm">姓名<span className="text-cinnabar"> *</span></label>
                <input
                  id="post-name"
                  name="name"
                  value={identity.name}
                  onChange={(event) => setIdentity((current) => ({ ...current, name: event.target.value }))}
                  required
                  minLength={1}
                  maxLength={30}
                  autoComplete="name"
                  className="mt-2 min-h-11 w-full border border-gold/45 bg-paper px-3 text-sm outline-none focus:border-cinnabar"
                  placeholder="请输入真实姓名"
                />
              </div>
              <div className="min-w-0">
                <label htmlFor="post-studentId" className="text-sm">学号<span className="text-cinnabar"> *</span></label>
                <input
                  id="post-studentId"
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
            <div className="mt-5">
              <label htmlFor="post-tag" className="text-sm">标签<span className="text-cinnabar"> *</span></label>
              <select
                id="post-tag"
                name="tag"
                value={postTag}
                onChange={(event) => setPostTag(event.target.value as PostTag)}
                className="mt-2 min-h-11 w-full border border-gold/45 bg-paper px-3 text-sm outline-none focus:border-cinnabar sm:max-w-xs"
              >
                {postTags.map((item) => (
                  <option key={item.value} value={item.value}>{item.label}</option>
                ))}
              </select>
            </div>
            <div className="mt-5">
              <label htmlFor="post-title" className="text-sm">标题<span className="text-cinnabar"> *</span></label>
              <input
                id="post-title"
                name="title"
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                required
                minLength={2}
                maxLength={80}
                className="mt-2 min-h-11 w-full border border-gold/45 bg-paper px-3 text-sm outline-none focus:border-cinnabar"
                placeholder="用一句话概括你的分享（2～80 字）"
              />
            </div>
            <div className="mt-5">
              <label htmlFor="post-body" className="text-sm">正文<span className="text-cinnabar"> *</span></label>
              <textarea
                id="post-body"
                name="body"
                value={body}
                onChange={(event) => setBody(event.target.value)}
                required
                minLength={5}
                maxLength={5000}
                rows={6}
                className="mt-2 w-full border border-gold/45 bg-paper px-3 py-2 text-sm leading-7 outline-none focus:border-cinnabar"
                placeholder="写下你的装备心得、训练记录或想请教的问题（5～5000 字）"
              />
              <p className="mt-1 text-right text-xs text-muted">{body.trim().length} / 5000</p>
            </div>
            <div className="mt-5 min-w-0">
              <label htmlFor="post-photo" className="text-sm">添加图片（选填）</label>
              <input
                key={fileInputKey}
                id="post-photo"
                name="photo"
                type="file"
                accept={ACCEPTED_IMAGE_TYPES.join(",")}
                onChange={(event) => void handlePhotoChange(event)}
                disabled={uploadingPhoto}
                className={fileInputClass}
              />
              <p className="mt-2 text-xs leading-5 text-muted">
                支持 JPG、PNG、WebP，单张不超过 5MB；上传后自动压缩、剥离 EXIF/GPS 并去除拍摄信息，随帖子一起发布。
              </p>
              {uploadingPhoto && (
                <p role="status" className="mt-2 text-sm text-muted">正在上传图片…</p>
              )}
              {uploadedPhoto && (
                <figure className="mt-3">
                  <img
                    src={uploadedPhoto.url}
                    alt="帖子配图预览"
                    className="h-40 w-full max-w-[260px] border border-gold/40 object-cover"
                  />
                  <figcaption className="mt-2 flex flex-wrap items-center gap-3">
                    <span className="text-xs text-muted">图片已上传，将随帖子一起发布。</span>
                    <button
                      type="button"
                      onClick={removePhoto}
                      className="min-h-11 border border-cinnabar/45 px-3 text-xs text-cinnabar transition-colors hover:bg-cinnabar/5"
                    >
                      移除图片
                    </button>
                  </figcaption>
                </figure>
              )}
            </div>
            <button
              type="submit"
              disabled={submitting || uploadingPhoto}
              className="mt-4 min-h-12 w-full bg-cinnabar px-6 text-sm text-paper transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
            >
              {uploadingPhoto ? "图片上传中…" : submitting ? "正在发布…" : "发布帖子"}
            </button>
          </form>
        )}

        {message && (
          <p role="status" className="mt-6 border border-mountain/40 bg-mountain/10 p-3 text-sm leading-6">{message}</p>
        )}

        <div className="mt-7 flex flex-col gap-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap gap-2" role="group" aria-label="按标签筛选帖子">
              <button
                type="button"
                aria-pressed={tag === "all"}
                onClick={() => setTag("all")}
                className={`min-h-11 border px-4 text-sm transition-colors ${
                  tag === "all" ? "border-ink bg-ink text-paper" : "border-gold/40 bg-paper text-muted hover:border-cinnabar hover:text-cinnabar"
                }`}
              >
                全部
              </button>
              {postTags.map((item) => (
                <button
                  key={item.value}
                  type="button"
                  aria-pressed={tag === item.value}
                  onClick={() => setTag(item.value)}
                  className={`min-h-11 border px-4 text-sm transition-colors ${
                    tag === item.value ? "border-ink bg-ink text-paper" : "border-gold/40 bg-paper text-muted hover:border-cinnabar hover:text-cinnabar"
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
            <p className="text-sm text-muted">{data ? `共 ${data.total} 篇分享` : "分享加载中"}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2" role="group" aria-label="排序方式">
            <span className="text-xs text-muted">排序</span>
            {postSorts.map((item) => (
              <button
                key={item.value}
                type="button"
                aria-pressed={sort === item.value}
                onClick={() => setSort(item.value)}
                className={`min-h-11 border px-4 text-sm transition-colors ${
                  sort === item.value ? "border-ink bg-ink text-paper" : "border-gold/40 bg-paper text-muted hover:border-cinnabar hover:text-cinnabar"
                }`}
              >
                {item.label}
              </button>
            ))}
            <span className="text-xs text-muted">热门按评论数排序</span>
          </div>
        </div>

        {error ? (
          <div className="mt-10 border border-cinnabar/30 bg-cinnabar/5 p-6 text-sm">
            <p className="text-cinnabar">{error}</p>
            <button
              type="button"
              onClick={reload}
              className="mt-4 min-h-11 border border-cinnabar/40 px-5 text-cinnabar hover:bg-cinnabar/10"
            >
              重新加载
            </button>
          </div>
        ) : loading && !data ? (
          <p className="mt-12 text-sm text-muted" role="status">正在整理跑友分享…</p>
        ) : data && data.items.length === 0 ? (
          <div className="mt-10 border border-dashed border-gold/50 p-10 text-center">
            <p className="font-serif text-xl">{tag === "all" ? "这里还没有分享" : "这个标签下还没有分享"}</p>
            <p className="mt-3 text-sm text-muted">写下第一篇训练记录或装备心得，让同学们少走一点弯路。</p>
            <button
              type="button"
              onClick={openFormFromEmpty}
              className="mt-5 inline-flex min-h-11 items-center justify-center bg-cinnabar px-6 text-sm text-paper transition-opacity hover:opacity-90"
            >
              发第一篇分享
            </button>
          </div>
        ) : (
          <div className="mt-8 grid gap-5 md:grid-cols-2">
            {data?.items.map((post) => (
              <article key={post.id} className="group flex min-w-0 flex-col border border-gold/40 bg-paper p-6 transition-colors hover:border-cinnabar/60">
                {post.photoUrl && (
                  <a
                    href={`/posts/${post.id}`}
                    className="mb-4 block overflow-hidden border border-gold/30"
                    aria-label={`查看帖子：${post.title}`}
                  >
                    <img
                      src={thumbnailUrl(post.photoUrl)}
                      alt={`${post.title} 配图`}
                      loading="lazy"
                      className="h-40 w-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
                    />
                  </a>
                )}
                <div className="flex flex-wrap items-center gap-2">
                  <span className={`border px-2 py-0.5 text-xs ${postTagClasses[post.tag]}`}>{postTagLabels[post.tag]}</span>
                  <span className="text-xs text-muted">{formatPostTime(post.createdAt)}</span>
                </div>
                <h2 className="mt-3 break-words font-serif text-2xl leading-snug tracking-wide">
                  <a href={`/posts/${post.id}`} className="transition-colors group-hover:text-cinnabar">{post.title}</a>
                </h2>
                <p className="mt-4 line-clamp-3 min-h-18 break-words text-sm leading-6 text-muted">{post.excerpt}</p>
                <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-gold/25 pt-4 text-sm">
                  <span className="text-muted">作者：{post.authorName} · 评论 {post.commentCount}</span>
                  <a href={`/posts/${post.id}`} className="inline-flex min-h-11 items-center text-cinnabar hover:underline">阅读全文</a>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </SiteLayout>
  );
}

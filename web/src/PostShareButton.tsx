import { useEffect, useRef, useState } from "react";
import { useTheme } from "./ThemeContext";
import { copyText } from "./poem";
import { createPostShareBlob, postPageUrl, postShareFileName } from "./postShare";
import type { PostDetail } from "./posts";

export default function PostShareButton({ post, className = "" }: { post: PostDetail; className?: string }) {
  const { theme } = useTheme();
  const [preview, setPreview] = useState("");
  const [fileName, setFileName] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const closeButton = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!preview) return;
    closeButton.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setPreview("");
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [preview]);

  useEffect(
    () => () => {
      if (preview) URL.revokeObjectURL(preview);
    },
    [preview],
  );

  async function generate() {
    setBusy(true);
    setMessage("");
    try {
      const blob = await createPostShareBlob(post, theme);
      const name = postShareFileName(post.id);
      if (preview) URL.revokeObjectURL(preview);
      setFile(new File([blob], name, { type: "image/png" }));
      setFileName(name);
      setPreview(URL.createObjectURL(blob));
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "分享图生成失败");
    } finally {
      setBusy(false);
    }
  }

  function download() {
    if (!preview) return;
    const anchor = document.createElement("a");
    anchor.href = preview;
    anchor.download = fileName || postShareFileName(post.id);
    anchor.click();
  }

  async function share() {
    if (!file || !navigator.share) return;
    try {
      await navigator.share({
        files: [file],
        title: `扶摇跑团 · ${post.title}`,
        text: `${post.title} — 来自扶摇跑团跑友分享`,
      });
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;
      setMessage("系统分享不可用，请下载图片或复制链接");
    }
  }

  async function copyLink() {
    try {
      await copyText(postPageUrl(post.id));
      setMessage("帖子链接已复制");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "复制失败");
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => void generate()}
        disabled={busy}
        className={
          className ||
          "inline-flex min-h-11 items-center justify-center border border-cinnabar px-5 py-2 text-sm text-cinnabar transition-colors hover:bg-cinnabar hover:text-paper disabled:opacity-50"
        }
      >
        {busy ? "正在生成…" : "生成分享图"}
      </button>
      {message && !preview && (
        <p role="status" className="mt-3 text-sm text-cinnabar">{message}</p>
      )}
      {preview && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-ink/75 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="post-share-preview-title"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setPreview("");
          }}
        >
          <div className="max-h-[92vh] w-full max-w-md overflow-y-auto border border-gold/50 bg-paper p-5 text-ink">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 id="post-share-preview-title" className="font-serif text-xl">分享图预览</h2>
                <p className="mt-1 text-xs text-muted">1080 × 1440 PNG · 含帖子二维码</p>
              </div>
              <button
                ref={closeButton}
                type="button"
                onClick={() => setPreview("")}
                aria-label="关闭预览"
                className="flex size-11 items-center justify-center border border-ink/20 text-xl leading-none"
              >
                ×
              </button>
            </div>
            <img src={preview} alt={`${post.title} 的扶摇跑团分享图`} className="mt-4 w-full border border-ink/10" />
            {message && <p role="status" className="mt-3 text-sm text-cinnabar">{message}</p>}
            <div className="mt-5 grid grid-cols-2 gap-3">
              <button type="button" onClick={download} className="min-h-11 bg-ink px-4 py-3 text-sm text-paper">
                下载图片
              </button>
              {typeof navigator !== "undefined" && typeof navigator.share === "function" && (
                <button type="button" onClick={() => void share()} className="min-h-11 border border-ink/25 px-4 py-3 text-sm">
                  系统分享
                </button>
              )}
              <button
                type="button"
                onClick={() => void copyLink()}
                className="col-span-2 min-h-11 border border-ink/25 px-4 py-3 text-sm"
              >
                复制链接
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

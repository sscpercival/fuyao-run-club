import PoemShareButton from "./PoemShareButton";
import { usePoem } from "./poem";

export default function PoemCard() {
  const { poem, error } = usePoem();

  return (
    <section aria-labelledby="poem-title" className="mx-auto max-w-[1080px] px-5 py-12 md:px-6">
      <div className="flex items-baseline gap-4">
        <h2 id="poem-title" className="font-serif text-2xl tracking-[0.1em]">每日一句</h2>
        <span className="h-px flex-1 bg-gold/40" aria-hidden="true" />
        <a href="/poem" className="inline-flex min-h-11 items-center text-sm text-muted hover:text-cinnabar">读完整页</a>
      </div>
      <article className="mt-6 grid overflow-hidden border border-gold/40 bg-paper md:grid-cols-[0.85fr_1.15fr]">
        {poem && (
          <div className="relative min-h-52 overflow-hidden bg-mountain/15">
            <img src={poem.imageUrl} alt="公版中国古画配图" className="absolute inset-0 size-full object-cover" loading="lazy" />
            <div className="absolute inset-0 bg-paper/20" aria-hidden="true" />
            <a href="/poems/CREDITS.md" target="_blank" rel="noreferrer" className="absolute bottom-3 left-3 bg-paper/90 px-3 py-2 text-[11px] text-ink">古画 · 公版</a>
          </div>
        )}
        <div className="flex flex-col justify-center p-6 sm:p-8">
          {poem ? (
            <>
              <p className="font-serif text-2xl leading-[1.9] tracking-wide text-ink sm:text-[28px]">{poem.text}</p>
              <p className="mt-4 text-sm text-muted">{poem.author} · {poem.source}</p>
              <p className="mt-3 text-xs leading-6 text-muted">今日寄语：不必追赶别人的配速，跑好自己的每一公里。</p>
              <div className="mt-6"><PoemShareButton poem={poem} /></div>
            </>
          ) : (
            <p className="text-sm leading-7 text-muted">{error || "诗句加载中…"}</p>
          )}
        </div>
      </article>
    </section>
  );
}

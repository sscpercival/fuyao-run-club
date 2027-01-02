import PoemShareButton from "./PoemShareButton";
import Seal from "./Seal";
import { usePoem } from "./poem";

export default function PoemPage() {
  const { poem, error } = usePoem();

  return (
    <div className="min-h-screen bg-paper text-ink">
      <header className="border-b border-gold/25">
        <div className="mx-auto flex max-w-[1080px] items-center justify-between px-4 py-4">
          <a href="/" className="inline-flex min-h-11 items-center gap-3 text-sm text-muted hover:text-cinnabar">← 返回首页</a>
          <a href="/" className="flex items-center gap-3" aria-label="扶摇跑团首页">
            <Seal className="h-10 w-8 text-xs" />
            <span className="font-serif text-lg tracking-[0.14em]">扶摇跑团</span>
          </a>
        </div>
      </header>

      <main className="mx-auto max-w-[1080px] px-4 py-10 md:px-6 md:py-14">
        {poem ? (
          <article>
            <div className="relative overflow-hidden border border-gold/40">
              <img src={poem.imageUrl} alt="公版中国古画配图" className="h-[300px] w-full object-cover sm:h-[420px]" />
              <div className="absolute inset-0 bg-paper/35" aria-hidden="true" />
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-paper via-paper/85 to-transparent px-6 pb-8 pt-24 sm:px-10">
                <p className="text-xs tracking-[0.24em] text-muted">{poem.date} · 每日一句</p>
                <h1 className="mt-5 max-w-3xl font-serif text-[clamp(1.8rem,5vw,3.4rem)] leading-[1.7] tracking-wide">{poem.text}</h1>
                <p className="mt-5 text-sm text-muted">{poem.author} · 《{poem.source}》</p>
              </div>
            </div>

            <div className="mt-8 grid gap-8 border-b border-gold/30 pb-10 md:grid-cols-[1fr_auto] md:items-center">
              <div>
                <p className="font-serif text-xl">今日寄语</p>
                <p className="mt-3 max-w-xl text-sm leading-8 text-muted">不必追赶别人的配速，跑好自己的每一公里。让诗句陪你出发，也让每一步都算数。</p>
                <p className="mt-4 text-xs text-muted">配图：公版古画 · <a href="/poems/CREDITS.md" target="_blank" rel="noreferrer" className="underline underline-offset-4">来源与授权</a></p>
              </div>
              <PoemShareButton poem={poem} className="inline-flex min-h-11 items-center justify-center bg-ink px-7 py-3 text-sm text-paper" />
            </div>
          </article>
        ) : (
          <p className="py-24 text-center text-sm text-muted">{error || "诗句加载中…"}</p>
        )}
      </main>
    </div>
  );
}

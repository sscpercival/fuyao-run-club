import Seal from "./Seal";

function MountainLayers() {
  return (
    <svg className="absolute inset-x-0 bottom-0 h-[68%] w-full" viewBox="0 0 1200 460" preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <linearGradient id="mist-wash" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="var(--color-paper)" stopOpacity="0" />
          <stop offset="1" stopColor="var(--color-paper)" stopOpacity=".92" />
        </linearGradient>
      </defs>

      <path data-mountain-layer="1" d="M0 302C82 281 112 224 181 205c71-19 98 37 164 24 82-16 115-111 198-116 88-5 104 89 177 101 65 11 105-68 173-63 79 6 100 99 179 106 58 5 89-20 128-39v242H0Z" fill="color-mix(in srgb, var(--color-mountain) 24%, var(--color-paper))" />
      <path data-mountain-layer="2" d="M0 351c94-37 145-26 217-70 66-41 84-113 156-121 79-9 104 74 169 78 76 4 95-89 173-91 77-2 99 86 165 93 75 8 109-55 175-44 49 8 92 55 145 66v198H0Z" fill="color-mix(in srgb, var(--color-mountain) 48%, var(--color-paper))" />
      <path data-mountain-layer="3" d="M0 400c104-53 173-34 254-77 72-38 93-92 163-89 74 3 93 71 161 73 84 3 111-83 185-72 64 9 90 66 157 68 94 4 133-42 280-18v175H0Z" fill="color-mix(in srgb, var(--color-ink) 72%, var(--color-mountain))" />
      <path data-mountain-layer="4" d="M0 429c126-34 213-20 310-53 92-31 145-55 226-38 83 18 119 55 207 48 105-9 151-50 249-31 83 16 135 37 208 30v75H0Z" fill="var(--color-ink)" />

      <g fill="none" stroke="var(--color-paper)" strokeLinecap="round">
        <path d="M705 206c58-19 121-18 183 2 40 13 70 14 111 3" strokeWidth="10" opacity=".42" />
        <path d="M758 234c45-11 92-9 139 3" strokeWidth="5" opacity=".32" />
        <path d="M78 323c71-19 126-14 188 3" strokeWidth="7" opacity=".3" />
      </g>
      <path d="M0 280c180-18 318 22 486 7 203-18 343-4 714 14v159H0Z" fill="url(#mist-wash)" />
    </svg>
  );
}

function PengWing() {
  return (
    <svg className="absolute right-[-12px] top-4 h-[52%] w-[62%] text-ink/45 sm:right-2 sm:top-7 sm:w-[48%]" viewBox="0 0 560 360" fill="none" aria-hidden="true">
      <g stroke="currentColor" strokeWidth="1.4" strokeLinecap="round">
        <path d="M492 57C373 44 250 91 148 176c-38 32-70 68-96 108 69-38 132-65 198-80-45 31-83 67-116 108 72-42 139-72 211-91-38 34-67 72-91 113 61-44 119-79 183-103" />
        <path d="M479 78C362 79 259 119 177 187c-30 25-56 53-78 84 54-28 106-50 162-65" opacity=".75" />
        <path d="M463 101C365 111 282 143 215 195c-27 21-50 45-69 71 45-21 89-38 136-51" opacity=".55" />
        <path d="M446 126c-75 17-140 46-199 87-20 14-39 29-55 46 39-15 77-28 116-38" opacity=".4" />
        <path d="M492 57c25 2 47 10 66 24-27-3-49 2-68 15" />
      </g>
      <g fill="currentColor">
        <circle cx="492" cy="57" r="2.5" />
        <circle cx="527" cy="76" r="2" />
      </g>
    </svg>
  );
}

export default function Hero({ preview = false }: { preview?: boolean }) {
  return (
    <section className="relative isolate min-h-[390px] overflow-hidden border-b border-gold/30 bg-paper md:min-h-[460px]" aria-labelledby="hero-title">
      <div className="pointer-events-none absolute -left-24 top-16 size-72 rounded-full bg-mountain/10 blur-3xl" aria-hidden="true" />
      <PengWing />
      <MountainLayers />

      <div className="relative mx-auto flex min-h-[390px] max-w-[1080px] flex-col justify-center px-5 pb-32 pt-14 md:min-h-[460px] md:px-6 md:pb-36 md:pt-16">
        <p className="mb-5 flex items-center gap-3 text-[11px] tracking-[0.32em] text-muted sm:text-xs">
          <span className="h-px w-8 bg-cinnabar" aria-hidden="true" />
          怀化学院 · 扶摇跑团
        </p>
        <div className="flex w-fit items-start gap-3 sm:gap-4">
          <h1 id="hero-title" className="font-brush text-[clamp(3.6rem,10vw,7.2rem)] font-normal leading-none tracking-[0.06em] text-ink">扶摇跑团</h1>
          <Seal className="mt-1 h-[68px] w-12 -rotate-3 text-base sm:mt-2 sm:h-[78px] sm:w-[54px] sm:text-lg" />
        </div>
        <p className="mt-7 max-w-[19em] font-serif text-lg leading-[1.9] tracking-[0.08em] text-ink/85 sm:text-xl">大鹏一日同风起，扶摇直上九万里</p>
        {!preview && (
          <>
            <p className="mt-4 max-w-md text-sm leading-7 text-muted">与同校跑者一起，把每一次出发跑成坚持。无论刚接触跑步，还是正在备战下一场比赛，这里都有同行的配速与脚步。</p>
            <div className="mt-8 flex flex-wrap gap-3">
              <a href="/activities" className="inline-flex min-h-11 items-center justify-center bg-ink px-6 py-3 text-sm tracking-wide text-paper transition-opacity hover:opacity-90">查看近期活动</a>
              <a href="/join" className="inline-flex min-h-11 items-center justify-center border border-ink/35 px-6 py-3 text-sm tracking-wide text-ink transition-colors hover:border-cinnabar hover:text-cinnabar">加入我们</a>
            </div>
          </>
        )}
      </div>

      <p className="absolute right-5 top-16 hidden font-serif text-sm leading-[2.1] tracking-[0.28em] text-muted [writing-mode:vertical-rl] md:block" aria-hidden="true">乘风而起 · 与君同行</p>
      <p className="absolute bottom-5 right-6 z-10 font-serif text-[11px] tracking-[0.22em] text-paper/70">扶摇 · 怀化</p>
    </section>
  );
}

import type { ReactNode } from "react";

export const adminInputClass = "mt-1 min-h-11 w-full border border-gold/45 bg-paper px-3 text-sm outline-none focus:border-cinnabar";
export const adminButtonClass =
  "inline-flex min-h-11 items-center justify-center border border-ink/25 px-4 text-sm transition-colors hover:border-cinnabar hover:text-cinnabar disabled:cursor-not-allowed disabled:opacity-50";
export const adminDangerButtonClass =
  "inline-flex min-h-11 items-center justify-center border border-cinnabar/45 px-4 text-sm text-cinnabar transition-colors hover:bg-cinnabar/5 disabled:cursor-not-allowed disabled:opacity-50";

export function adminChipClass(active: boolean): string {
  return `inline-flex min-h-11 items-center border px-3 text-sm transition-colors ${
    active ? "border-ink bg-ink text-paper" : "border-gold/40 bg-paper text-muted hover:border-cinnabar hover:text-cinnabar"
  }`;
}

export function AdminMessage({ message, error }: { message?: string; error?: string }) {
  return (
    <>
      {message && <p role="status" className="mt-4 border-l-2 border-mountain bg-mountain/5 py-2 pl-3 text-sm leading-6">{message}</p>}
      {error && <p role="alert" className="mt-4 border-l-2 border-cinnabar bg-cinnabar/5 py-2 pl-3 text-sm leading-6 text-cinnabar">{error}</p>}
    </>
  );
}

export function AdminPagination({
  page,
  pageSize,
  total,
  onChange,
}: {
  page: number;
  pageSize: number;
  total: number;
  onChange: (page: number) => void;
}) {
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  if (total <= pageSize) {
    return <p className="mt-4 text-xs text-muted">共 {total} 条</p>;
  }
  return (
    <div className="mt-4 flex flex-wrap items-center gap-3 text-sm text-muted">
      <button type="button" disabled={page <= 1} onClick={() => onChange(page - 1)} className={`${adminButtonClass} min-h-11`}>
        上一页
      </button>
      <span>第 {page} / {pageCount} 页 · 共 {total} 条</span>
      <button type="button" disabled={page >= pageCount} onClick={() => onChange(page + 1)} className={`${adminButtonClass} min-h-11`}>
        下一页
      </button>
    </div>
  );
}

export function AdminSectionBar({ title, count, children }: { title: string; count?: string; children?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3 border-b border-gold/30 pb-4">
      <div className="flex items-baseline gap-3">
        <h2 className="font-serif text-2xl tracking-[0.08em]">{title}</h2>
        {count && <span className="text-xs text-muted">{count}</span>}
      </div>
      {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
    </div>
  );
}

'use client';

import * as React from 'react';
import Link from 'next/link';
import { ChevronRight, Search, X } from 'lucide-react';
import { cn } from '@/components/ui/button';

export type ObjectState = 'default' | 'selected' | 'expanded' | 'active' | 'disabled' | 'loading';

export function InteractiveObject({
  state = 'default',
  onClick,
  className,
  children,
}: {
  state?: ObjectState;
  onClick?: () => void;
  className?: string;
  children: React.ReactNode;
}) {
  const isDisabled = state === 'disabled' || state === 'loading';
  return (
    <div
      role={onClick ? 'button' : undefined}
      tabIndex={onClick && !isDisabled ? 0 : undefined}
      onClick={!isDisabled ? onClick : undefined}
      onKeyDown={(e) => {
        if (onClick && !isDisabled && (e.key === 'Enter' || e.key === ' ')) {
          e.preventDefault();
          onClick();
        }
      }}
      className={cn(
        'rounded-2xl border bg-card transition-all duration-150 outline-none',
        onClick &&
          !isDisabled &&
          'cursor-pointer hover:-translate-y-0.5 hover:border-[var(--role-primary)] focus-visible:ring-2 focus-visible:ring-[var(--role-primary)]',
        state === 'selected' && 'border-[var(--role-primary)] ring-1 ring-[var(--role-primary)]',
        state === 'expanded' && 'border-[var(--role-secondary)] shadow-sm',
        state === 'active' && 'border-[var(--role-primary)] bg-[var(--role-primary)]/5',
        state === 'disabled' && 'opacity-50 cursor-not-allowed',
        state === 'loading' && 'opacity-70 animate-pulse',
        className
      )}
    >
      {children}
    </div>
  );
}

export function ObjectDetailPanel({
  open,
  title,
  subtitle,
  onClose,
  children,
}: {
  open: boolean;
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  React.useEffect(() => {
    if (!open) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true">
      <div className="fixed inset-0 bg-black/35" onClick={onClose} />
      <aside className="relative z-10 w-full max-w-md bg-card border-l h-full overflow-y-auto p-6 space-y-5 shadow-xl">
        <div className="flex items-start justify-between gap-3 border-b pb-4">
          <div>
            {subtitle && (
              <p className="text-[11px] font-mono uppercase tracking-wider text-muted-foreground">
                {subtitle}
              </p>
            )}
            <h2 className="text-lg font-semibold mt-0.5">{title}</h2>
          </div>
          <button
            onClick={onClose}
            className="rounded-full border p-1.5 text-muted-foreground hover:text-foreground"
            aria-label="Đóng bảng chi tiết"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        {children}
      </aside>
    </div>
  );
}

export function ObjectBreadcrumb({
  items,
}: {
  items: Array<{ label: string; href?: string; onClick?: () => void }>;
}) {
  return (
    <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs text-muted-foreground flex-wrap">
      {items.map((item, idx) => (
        <React.Fragment key={idx}>
          {idx > 0 && <ChevronRight className="h-3.5 w-3.5 opacity-50" />}
          {item.href ? (
            <Link href={item.href} className="hover:text-foreground transition-colors">
              {item.label}
            </Link>
          ) : item.onClick ? (
            <button onClick={item.onClick} className="hover:text-foreground transition-colors">
              {item.label}
            </button>
          ) : (
            <span className="font-medium text-foreground">{item.label}</span>
          )}
        </React.Fragment>
      ))}
    </nav>
  );
}

export function BentoGrid({
  className,
  children,
}: {
  className?: string;
  children: React.ReactNode;
}) {
  return <div className={cn('grid gap-5 md:grid-cols-12 auto-rows-min', className)}>{children}</div>;
}

export function BentoCard({
  span = 'md',
  tone = 'surface',
  className,
  children,
}: {
  span?: 'sm' | 'md' | 'lg' | 'wide';
  tone?: 'surface' | 'highlight' | 'dark';
  className?: string;
  children: React.ReactNode;
}) {
  const spanCls =
    span === 'lg'
      ? 'md:col-span-6'
      : span === 'wide'
      ? 'md:col-span-8'
      : span === 'sm'
      ? 'md:col-span-3'
      : 'md:col-span-4';

  const toneCls =
    tone === 'highlight'
      ? 'bg-[var(--role-primary)] text-white border-transparent'
      : tone === 'dark'
      ? 'bg-[#131720] text-white border-white/10'
      : 'bg-card border';

  return <div className={cn('rounded-3xl p-6 md:p-7', spanCls, toneCls, className)}>{children}</div>;
}

export interface SearchableObject {
  id: string;
  kind: 'class' | 'subject' | 'exam' | 'user' | 'page';
  title: string;
  subtitle: string;
  href: string;
}

const KIND_LABELS: Record<SearchableObject['kind'], string> = {
  class: 'Lớp học',
  subject: 'Môn học',
  exam: 'Kỳ thi',
  user: 'Tài khoản',
  page: 'Không gian',
};

export function GlobalSearch({ items }: { items: SearchableObject[] }) {
  const [open, setOpen] = React.useState(false);
  const [query, setQuery] = React.useState('');

  React.useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setOpen((o) => !o);
      } else if (e.key === 'Escape') {
        setOpen(false);
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const filtered = items.filter(
    (i) =>
      i.title.toLowerCase().includes(query.toLowerCase()) ||
      i.subtitle.toLowerCase().includes(query.toLowerCase())
  );

  return (
    <>
      <button
        onClick={() => setOpen(true)}
        className="inline-flex items-center gap-2 rounded-full border bg-card px-3.5 py-1.5 text-xs text-muted-foreground hover:text-foreground transition-colors"
      >
        <Search className="h-3.5 w-3.5" />
        <span className="hidden sm:inline">Tìm nhanh...</span>
        <kbd className="hidden md:inline rounded bg-muted px-1.5 py-0.5 text-[10px] font-mono">⌘K</kbd>
      </button>

      {open && (
        <div className="fixed inset-0 z-50 flex items-start justify-center pt-20 p-4" role="dialog" aria-modal="true">
          <div className="fixed inset-0 bg-black/40" onClick={() => setOpen(false)} />
          <div className="relative z-10 w-full max-w-lg rounded-2xl border bg-card shadow-2xl overflow-hidden">
            <div className="flex items-center gap-2 border-b px-4 py-3">
              <Search className="h-4 w-4 text-muted-foreground" />
              <input
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Tìm trang, lớp học, kỳ thi..."
                className="flex-1 bg-transparent text-sm outline-none"
              />
              <button onClick={() => setOpen(false)} className="text-xs text-muted-foreground">
                ESC
              </button>
            </div>
            <div className="max-h-80 overflow-y-auto p-2 space-y-1">
              {filtered.length === 0 ? (
                <p className="p-4 text-center text-xs text-muted-foreground">Không tìm thấy kết quả phù hợp.</p>
              ) : (
                filtered.slice(0, 10).map((item) => (
                  <Link
                    key={`${item.kind}-${item.id}`}
                    href={item.href}
                    onClick={() => setOpen(false)}
                    className="flex items-center justify-between rounded-xl px-3 py-2.5 text-sm hover:bg-muted transition-colors"
                  >
                    <div>
                      <p className="font-medium">{item.title}</p>
                      <p className="text-xs text-muted-foreground">{item.subtitle}</p>
                    </div>
                    <span className="rounded-full border px-2 py-0.5 text-[10px] font-mono text-muted-foreground">
                      {KIND_LABELS[item.kind]}
                    </span>
                  </Link>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}

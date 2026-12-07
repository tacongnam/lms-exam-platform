import * as React from 'react';
import { CheckCircle2, Loader2 } from 'lucide-react';
import { cn } from '@/components/ui/button';

export function Skeleton({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn('animate-pulse rounded-xl bg-muted/70 dark:bg-muted/40', className)}
      {...props}
    />
  );
}

export interface LoadingStepItem {
  label: string;
  status: 'done' | 'loading' | 'pending';
}

export function ProgressiveLoadingOverlay({
  visible,
  title = 'Đang chuẩn bị trang...',
  steps,
  holdMs = 1100,
}: {
  visible: boolean;
  title?: string;
  steps: LoadingStepItem[];
  holdMs?: number;
}) {
  const [rendered, setRendered] = React.useState(visible);
  const [fadingOut, setFadingOut] = React.useState(false);

  React.useEffect(() => {
    if (visible) {
      // Defer state updates to avoid synchronous setState in effect body,
      // which triggers cascading renders (react-hooks/set-state-in-effect).
      const syncTimer = setTimeout(() => {
        setRendered(true);
        setFadingOut(false);
      }, 0);
      return () => clearTimeout(syncTimer);
    }

    // Keep overlay visible briefly (<= 1.5s) so all steps animate from dark gray -> colored
    const safeHold = Math.min(1500, Math.max(300, holdMs));
    const fadeTimer = setTimeout(() => {
      setFadingOut(true);
    }, Math.max(150, safeHold - 250));
    const hideTimer = setTimeout(() => {
      setRendered(false);
      setFadingOut(false);
    }, safeHold);

    return () => {
      clearTimeout(fadeTimer);
      clearTimeout(hideTimer);
    };
  }, [visible, holdMs]);

  if (!rendered && !visible) return null;

  const displaySteps = visible
    ? steps
    : steps.map((s) => ({ ...s, status: 'done' as const }));

  const doneCount = displaySteps.filter((s) => s.status === 'done').length;
  const pct = displaySteps.length > 0 ? Math.round((doneCount / displaySteps.length) * 100) : 0;

  return (
    <div
      role="status"
      aria-live="polite"
      className={cn(
        'fixed inset-0 z-[60] bg-white dark:bg-zinc-950 flex items-center justify-center p-6 transition-opacity duration-250',
        fadingOut ? 'opacity-0 pointer-events-none' : 'opacity-100'
      )}
    >
      <div className="w-full max-w-md rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6 shadow-sm space-y-5">
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-base font-bold text-zinc-900 dark:text-zinc-100">{title}</h2>
            <span className="text-xs font-semibold text-[#5B46F6]">{pct}%</span>
          </div>
          <div className="h-2 w-full rounded-full bg-zinc-100 dark:bg-zinc-800 overflow-hidden">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#5B46F6] to-emerald-500 transition-all duration-300"
              style={{ width: `${pct}%` }}
            />
          </div>
        </div>

        <ul className="space-y-2.5">
          {displaySteps.map((step) => {
            if (step.status === 'done') {
              return (
                <li
                  key={step.label}
                  className="flex items-center gap-3 rounded-xl border border-emerald-200/80 bg-emerald-50/70 dark:border-emerald-900 dark:bg-emerald-950/40 px-3.5 py-2.5 text-sm font-semibold text-emerald-700 dark:text-emerald-300 transition-all duration-300"
                >
                  <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  <span>{step.label}</span>
                  <span className="ml-auto text-[11px] font-bold uppercase tracking-wide text-emerald-600 dark:text-emerald-400">
                    Đã tải
                  </span>
                </li>
              );
            }

            if (step.status === 'loading') {
              return (
                <li
                  key={step.label}
                  className="flex items-center gap-3 rounded-xl border border-zinc-200 bg-zinc-100/80 dark:border-zinc-800 dark:bg-zinc-800/70 px-3.5 py-2.5 text-sm font-medium text-zinc-700 dark:text-zinc-300 transition-all duration-300"
                >
                  <Loader2 className="h-4 w-4 animate-spin text-zinc-600 dark:text-zinc-400 shrink-0" />
                  <span>{step.label}</span>
                  <span className="ml-auto text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                    Đang tải...
                  </span>
                </li>
              );
            }

            return (
              <li
                key={step.label}
                className="flex items-center gap-3 rounded-xl border border-transparent px-3.5 py-2.5 text-sm text-zinc-400 dark:text-zinc-600 transition-all duration-300"
              >
                <span className="h-4 w-4 rounded-full border-2 border-zinc-300 dark:border-zinc-700 shrink-0" />
                <span>{step.label}</span>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}

export function LoadingChecklist({
  title = 'Đang tải dữ liệu...',
  steps,
}: {
  title?: string;
  steps: LoadingStepItem[];
}) {
  return (
    <div className="space-y-5 max-w-4xl mx-auto py-4">
      <div className="rounded-2xl border bg-card p-5 space-y-3">
        <p className="text-sm font-semibold">{title}</p>
        <div className="grid gap-2 sm:grid-cols-2">
          {steps.map((s) => (
            <div key={s.label} className="flex items-center gap-2.5 text-sm">
              {s.status === 'done' ? (
                <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
              ) : s.status === 'loading' ? (
                <Loader2 className="h-4 w-4 animate-spin text-zinc-600 shrink-0" />
              ) : (
                <span className="h-4 w-4 rounded-full border-2 border-muted-foreground/30 shrink-0" />
              )}
              <span
                className={
                  s.status === 'done'
                    ? 'text-emerald-700 dark:text-emerald-300 font-medium'
                    : s.status === 'loading'
                    ? 'text-zinc-700 dark:text-zinc-300 font-medium'
                    : 'text-muted-foreground'
                }
              >
                {s.label}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Facebook-style shimmer skeleton cards */}
      <div className="grid gap-4 md:grid-cols-3">
        <Skeleton className="h-28 md:col-span-2" />
        <Skeleton className="h-28" />
      </div>
      <div className="space-y-3">
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-24 w-full" />
      </div>
    </div>
  );
}

export function RouteSkeleton() {
  return (
    <div className="space-y-6 animate-in fade-in duration-150">
      <div className="space-y-2">
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-4 w-96 max-w-full" />
      </div>
      <div className="grid gap-4 md:grid-cols-3">
        <Skeleton className="h-32" />
        <Skeleton className="h-32" />
        <Skeleton className="h-32" />
      </div>
      <Skeleton className="h-64 w-full" />
    </div>
  );
}

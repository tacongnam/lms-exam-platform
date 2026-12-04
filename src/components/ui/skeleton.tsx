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
                <Loader2 className="h-4 w-4 animate-spin text-primary shrink-0" />
              ) : (
                <span className="h-4 w-4 rounded-full border-2 border-muted-foreground/30 shrink-0" />
              )}
              <span
                className={
                  s.status === 'done'
                    ? 'text-foreground font-medium'
                    : s.status === 'loading'
                    ? 'text-primary font-medium'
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

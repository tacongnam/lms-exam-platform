'use client';

import * as React from 'react';
import { CheckCircle2, Info, X, AlertCircle, AlertTriangle } from 'lucide-react';
import { translateErrorToVietnamese } from '@/lib/error-messages';

export interface ToastItem {
  id: string;
  title: string;
  description?: string;
  detail?: string;
  variant?: 'default' | 'success' | 'destructive' | 'warning';
}

interface ToastContextValue {
  toast: (item: Omit<ToastItem, 'id'>) => void;
}

const ToastContext = React.createContext<ToastContextValue>({
  toast: () => {},
});

export function useToast() {
  return React.useContext(ToastContext);
}

const VARIANT_META = {
  default: {
    label: 'THÔNG BÁO',
    border: 'border-[#008299]',
    bg: 'bg-[#008299]',
    text: 'text-[#008299]',
    icon: Info,
    duration: 4500,
  },
  success: {
    label: 'THÀNH CÔNG',
    border: 'border-[#008A00]',
    bg: 'bg-[#008A00]',
    text: 'text-[#008A00]',
    icon: CheckCircle2,
    duration: 4500,
  },
  warning: {
    label: 'CẢNH BÁO',
    border: 'border-[#D24726]',
    bg: 'bg-[#D24726]',
    text: 'text-[#D24726]',
    icon: AlertTriangle,
    duration: 6000,
  },
  destructive: {
    label: 'LỖI / THẤT BẠI',
    border: 'border-[#AC193D]',
    bg: 'bg-[#AC193D]',
    text: 'text-[#AC193D]',
    icon: AlertCircle,
    duration: 7500,
  },
} as const;

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = React.useState<ToastItem[]>([]);

  const toast = React.useCallback((item: Omit<ToastItem, 'id'>) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const variant = item.variant ?? 'default';
    const meta = VARIANT_META[variant];
    const cleanTitle =
      variant === 'destructive' ? translateErrorToVietnamese(item.title) : item.title;
    const cleanDesc = item.description
      ? translateErrorToVietnamese(item.description)
      : undefined;

    setItems((prev) => [
      ...prev.slice(-3),
      {
        ...item,
        id,
        title: cleanTitle,
        description: cleanDesc,
      },
    ]);

    setTimeout(() => {
      setItems((prev) => prev.filter((t) => t.id !== id));
    }, meta.duration);
  }, []);

  const dismiss = React.useCallback((id: string) => {
    setItems((prev) => prev.filter((t) => t.id !== id));
  }, []);

  return (
    <ToastContext.Provider value={{ toast }}>
      {children}
      <div className="fixed bottom-4 right-4 z-[130] flex flex-col gap-2.5 max-w-md w-full pointer-events-none px-4 sm:px-0">
        {items.map((item) => {
          const variant = item.variant ?? 'default';
          const meta = VARIANT_META[variant];
          const Icon = meta.icon;

          return (
            <div
              key={item.id}
              className={`pointer-events-auto bg-card text-card-foreground border-2 border-l-[6px] ${meta.border} rounded-none overflow-hidden`}
              role={variant === 'destructive' ? 'alert' : 'status'}
            >
              <div className="p-3.5 flex items-start gap-3">
                <Icon className={`h-5 w-5 shrink-0 mt-0.5 ${meta.text}`} />
                <div className="flex-1 min-w-0 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className={`text-[10px] font-extrabold uppercase tracking-wider px-1.5 py-0.5 text-white ${meta.bg}`}>
                      {meta.label}
                    </span>
                    <button
                      type="button"
                      onClick={() => dismiss(item.id)}
                      className="text-muted-foreground hover:text-foreground p-0.5 rounded-none"
                      aria-label="Đóng thông báo"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                  <p className="text-sm font-bold leading-snug">{item.title}</p>
                  {item.description && (
                    <p className="text-xs text-muted-foreground leading-relaxed break-words">
                      {item.description}
                    </p>
                  )}
                  {item.detail && (
                    <p className="text-[11px] font-mono bg-muted px-2 py-1 border border-border break-all">
                      {item.detail}
                    </p>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

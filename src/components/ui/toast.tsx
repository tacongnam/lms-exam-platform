'use client';

import * as React from 'react';
import { CheckCircle2, X, AlertCircle } from 'lucide-react';

export interface ToastItem {
  id: string;
  title: string;
  description?: string;
  variant?: 'default' | 'success' | 'destructive';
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

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = React.useState<ToastItem[]>([]);

  const toast = React.useCallback((item: Omit<ToastItem, 'id'>) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setItems((prev) => [...prev, { ...item, id }]);
    setTimeout(() => {
      setItems((prev) => prev.filter((t) => t.id !== id));
    }, 4000);
  }, []);

  const dismiss = React.useCallback((id: string) => {
    setItems((prev) => prev.filter((t) => t.id !== id));
  }, []);

  return (
    <ToastContext.Provider value={{ toast }}>
      {children}
      <div className="fixed bottom-4 right-4 z-[100] flex flex-col gap-2 max-w-sm w-full pointer-events-none px-4 sm:px-0">
        {items.map((item) => {
          const isErr = item.variant === 'destructive';
          const isOk = item.variant === 'success';
          return (
            <div
              key={item.id}
              className={`pointer-events-auto flex items-start gap-3 rounded-lg border p-3.5 shadow-lg text-sm transition-all ${
                isErr
                  ? 'bg-destructive text-destructive-foreground border-destructive'
                  : isOk
                  ? 'bg-emerald-600 text-white border-emerald-700'
                  : 'bg-card text-card-foreground'
              }`}
            >
              {isErr ? (
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              ) : isOk ? (
                <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
              ) : null}
              <div className="flex-1 min-w-0">
                <p className="font-semibold">{item.title}</p>
                {item.description && <p className="text-xs opacity-90 mt-0.5">{item.description}</p>}
              </div>
              <button
                onClick={() => dismiss(item.id)}
                className="opacity-70 hover:opacity-100"
                aria-label="Đóng thông báo"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

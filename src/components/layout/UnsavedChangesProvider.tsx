'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { AlertTriangle } from 'lucide-react';
import { Button } from '@/components/ui/button';

interface UnsavedChangesContextValue {
  isDirty: boolean;
  setDirty: (dirty: boolean) => void;
  confirmNavigation: (action: () => void) => void;
}

const UnsavedChangesContext = React.createContext<UnsavedChangesContextValue>({
  isDirty: false,
  setDirty: () => {},
  confirmNavigation: (action) => action(),
});

export function useUnsavedChanges() {
  return React.useContext(UnsavedChangesContext);
}

export function UnsavedChangesProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [isDirty, setDirty] = React.useState(false);
  const [pendingAction, setPendingAction] = React.useState<(() => void) | null>(null);

  React.useEffect(() => {
    if (!isDirty) return;

    function handleBeforeUnload(e: BeforeUnloadEvent) {
      e.preventDefault();
      e.returnValue = '';
    }

    function handleDocumentClick(e: MouseEvent) {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) {
        return;
      }
      const target = e.target as HTMLElement | null;
      const anchor = target?.closest('a[href]') as HTMLAnchorElement | null;
      if (!anchor) return;
      if (anchor.target === '_blank' || anchor.hasAttribute('download')) return;

      const href = anchor.getAttribute('href');
      if (!href || href.startsWith('#') || href.startsWith('mailto:') || href.startsWith('tel:')) {
        return;
      }

      // Same-page check
      const nextUrl = new URL(anchor.href, window.location.href);
      if (
        nextUrl.origin === window.location.origin &&
        nextUrl.pathname === window.location.pathname &&
        nextUrl.search === window.location.search
      ) {
        return;
      }

      e.preventDefault();
      e.stopPropagation();
      setPendingAction(() => () => {
        setDirty(false);
        if (nextUrl.origin === window.location.origin) {
          router.push(nextUrl.pathname + nextUrl.search + nextUrl.hash);
        } else {
          window.location.href = anchor.href;
        }
      });
    }

    window.addEventListener('beforeunload', handleBeforeUnload);
    document.addEventListener('click', handleDocumentClick, true);
    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload);
      document.removeEventListener('click', handleDocumentClick, true);
    };
  }, [isDirty, router]);

  const confirmNavigation = React.useCallback(
    (action: () => void) => {
      if (!isDirty) {
        action();
        return;
      }
      setPendingAction(() => () => {
        setDirty(false);
        action();
      });
    },
    [isDirty]
  );

  return (
    <UnsavedChangesContext.Provider value={{ isDirty, setDirty, confirmNavigation }}>
      {children}

      {pendingAction && (
        <div className="fixed inset-0 z-[100] bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-card border rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl">
            <div className="flex items-start gap-3">
              <div className="h-10 w-10 rounded-full bg-amber-500/15 text-amber-600 flex items-center justify-center shrink-0">
                <AlertTriangle className="h-5 w-5" />
              </div>
              <div className="space-y-1">
                <h2 className="text-lg font-bold">Cảnh báo thay đổi chưa lưu</h2>
                <p className="text-sm text-muted-foreground leading-relaxed">
                  Bạn đang có nội dung chỉnh sửa chưa được lưu. Nếu rời khỏi trang này, các thay đổi sẽ bị mất.
                </p>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" onClick={() => setPendingAction(null)}>
                Ở lại tiếp tục chỉnh sửa
              </Button>
              <Button
                variant="destructive"
                onClick={() => {
                  const act = pendingAction;
                  setPendingAction(null);
                  act();
                }}
              >
                Rời đi (Bỏ thay đổi)
              </Button>
            </div>
          </div>
        </div>
      )}
    </UnsavedChangesContext.Provider>
  );
}

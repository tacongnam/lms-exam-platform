'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { MetroModal } from '@/components/ui/metro-modal';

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

      <MetroModal
        open={Boolean(pendingAction)}
        variant="warning"
        title="Chuyển trang khi chưa lưu thay đổi"
        content={
          <p>
            Bạn đang có nội dung chỉnh sửa chưa được lưu trên trang này. Bạn có chắc chắn muốn rời đi và bỏ qua các thay đổi vừa thực hiện không?
          </p>
        }
        note="Mọi nội dung chưa bấm nút Lưu sẽ bị mất và không thể khôi phục sau khi chuyển sang trang khác."
        onClose={() => setPendingAction(null)}
        buttons={[
          {
            label: 'Ở lại chỉnh sửa',
            variant: 'outline',
            onClick: () => setPendingAction(null),
          },
          {
            label: 'Rời đi (bỏ thay đổi)',
            variant: 'destructive',
            onClick: () => {
              const act = pendingAction;
              setPendingAction(null);
              if (act) act();
            },
          },
        ]}
      />
    </UnsavedChangesContext.Provider>
  );
}

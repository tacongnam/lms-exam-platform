'use client';

import * as React from 'react';
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';

export type MetroModalVariant = 'default' | 'info' | 'warning' | 'danger' | 'success';

export interface MetroModalButton {
  label: string;
  onClick: () => void;
  variant?: 'default' | 'outline' | 'destructive' | 'secondary' | 'ghost';
  disabled?: boolean;
}

export interface MetroModalProps {
  open: boolean;
  title: string;
  content: React.ReactNode;
  note?: React.ReactNode;
  variant?: MetroModalVariant;
  buttons: MetroModalButton[];
  onClose?: () => void;
  closeOnBackdrop?: boolean;
}

const VARIANT_HEADER_BG: Record<MetroModalVariant, string> = {
  default: 'bg-[#008299]',
  info: 'bg-[#0050EF]',
  warning: 'bg-[#D24726]',
  danger: 'bg-[#AC193D]',
  success: 'bg-[#008A00]',
};

const VARIANT_NOTE_BORDER: Record<MetroModalVariant, string> = {
  default: 'border-[#008299] bg-[#008299]/10',
  info: 'border-[#0050EF] bg-[#0050EF]/10',
  warning: 'border-[#D24726] bg-[#D24726]/10',
  danger: 'border-[#AC193D] bg-[#AC193D]/10',
  success: 'border-[#008A00] bg-[#008A00]/10',
};

function VariantIcon({ variant }: { variant: MetroModalVariant }) {
  if (variant === 'danger') return <XCircle className="h-5 w-5 shrink-0" />;
  if (variant === 'warning') return <AlertTriangle className="h-5 w-5 shrink-0" />;
  if (variant === 'success') return <CheckCircle2 className="h-5 w-5 shrink-0" />;
  return <Info className="h-5 w-5 shrink-0" />;
}

/**
 * Form modal dùng chung cho toàn hệ thống (thay thế hoàn toàn alert/confirm của trình duyệt).
 * Luôn hiển thị đầy đủ: Tiêu đề (title), Nội dung (content), Ghi chú (note), và các Nút (buttons).
 */
export function MetroModal({
  open,
  title,
  content,
  note,
  variant = 'default',
  buttons,
  onClose,
  closeOnBackdrop = false,
}: MetroModalProps) {
  React.useEffect(() => {
    if (!open || !onClose) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose?.();
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[120] bg-black/60 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="metro-modal-title"
      onClick={(e) => {
        if (closeOnBackdrop && onClose && e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div className="bg-card text-card-foreground border-2 border-foreground/20 rounded-none max-w-lg w-full overflow-hidden">
        {/* Header Bar */}
        <div
          className={`${VARIANT_HEADER_BG[variant]} text-white px-5 py-3.5 flex items-center justify-between gap-3`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <VariantIcon variant={variant} />
            <h2
              id="metro-modal-title"
              className="text-base font-bold leading-snug tracking-tight truncate"
            >
              {title}
            </h2>
          </div>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="p-1 text-white/85 hover:text-white hover:bg-black/20 rounded-none shrink-0"
              aria-label="Đóng hộp thoại"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        {/* Content & Note */}
        <div className="p-5 space-y-4">
          <div className="text-sm leading-relaxed text-foreground">{content}</div>

          {note && (
            <div className={`border-l-4 p-3 text-xs leading-relaxed ${VARIANT_NOTE_BORDER[variant]}`}>
              <span className="font-bold uppercase tracking-wide block mb-0.5">Lưu ý:</span>
              <div>{note}</div>
            </div>
          )}

          {/* Action Buttons */}
          <div className="flex flex-wrap justify-end gap-2 pt-2 border-t border-border">
            {buttons.map((btn, idx) => (
              <Button
                key={`${btn.label}-${idx}`}
                type="button"
                size="default"
                variant={btn.variant ?? 'default'}
                disabled={btn.disabled}
                onClick={btn.onClick}
                className="rounded-none min-w-[100px] font-semibold"
              >
                {btn.label}
              </Button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

export interface ConfirmOptions {
  title: string;
  content: React.ReactNode;
  note?: React.ReactNode;
  variant?: MetroModalVariant;
  confirmLabel?: string;
  cancelLabel?: string;
  confirmVariant?: 'default' | 'destructive' | 'outline' | 'secondary';
}

interface ConfirmModalContextValue {
  confirmModal: (options: ConfirmOptions) => Promise<boolean>;
  alertModal: (options: Omit<ConfirmOptions, 'cancelLabel'>) => Promise<void>;
}

const ConfirmModalContext = React.createContext<ConfirmModalContextValue>({
  confirmModal: async () => false,
  alertModal: async () => {},
});

export function useConfirmModal() {
  return React.useContext(ConfirmModalContext);
}

export function ConfirmModalProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = React.useState<{
    mode: 'confirm' | 'alert';
    options: ConfirmOptions;
    resolve: (val: boolean) => void;
  } | null>(null);

  const confirmModal = React.useCallback((options: ConfirmOptions) => {
    return new Promise<boolean>((resolve) => {
      setState({ mode: 'confirm', options, resolve });
    });
  }, []);

  const alertModal = React.useCallback((options: Omit<ConfirmOptions, 'cancelLabel'>) => {
    return new Promise<void>((resolve) => {
      setState({
        mode: 'alert',
        options,
        resolve: () => resolve(),
      });
    });
  }, []);

  const closeWith = React.useCallback((result: boolean) => {
    setState((curr) => {
      if (curr) curr.resolve(result);
      return null;
    });
  }, []);

  const buttons: MetroModalButton[] = state
    ? state.mode === 'alert'
      ? [
          {
            label: state.options.confirmLabel ?? 'Đã hiểu',
            variant: state.options.confirmVariant ?? 'default',
            onClick: () => closeWith(true),
          },
        ]
      : [
          {
            label: state.options.cancelLabel ?? 'Hủy bỏ',
            variant: 'outline',
            onClick: () => closeWith(false),
          },
          {
            label: state.options.confirmLabel ?? 'Xác nhận',
            variant:
              state.options.confirmVariant ??
              (state.options.variant === 'danger' ? 'destructive' : 'default'),
            onClick: () => closeWith(true),
          },
        ]
    : [];

  return (
    <ConfirmModalContext.Provider value={{ confirmModal, alertModal }}>
      {children}
      <MetroModal
        open={Boolean(state)}
        title={state?.options.title ?? ''}
        content={state?.options.content ?? ''}
        note={state?.options.note}
        variant={state?.options.variant ?? 'default'}
        buttons={buttons}
        onClose={() => closeWith(false)}
      />
    </ConfirmModalContext.Provider>
  );
}

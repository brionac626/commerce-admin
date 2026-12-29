import { createContext, useCallback, useContext, useState, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { cn } from '@/lib/utils';

type ToastTone = 'ok' | 'err' | 'info';

interface ToastItem {
  id: number;
  message: string;
  tone: ToastTone;
}

interface ToastContextValue {
  notify: (message: string, tone?: ToastTone) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

let nextToastId = 1;

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);

  const dismiss = useCallback((id: number) => {
    setItems((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const notify = useCallback((message: string, tone: ToastTone = 'info') => {
    const id = nextToastId++;
    setItems((prev) => [...prev, { id, message, tone }]);
    window.setTimeout(() => {
      setItems((prev) => prev.filter((item) => item.id !== id));
    }, 4000);
  }, []);

  return (
    <ToastContext.Provider value={{ notify }}>
      {children}
      <div
        role="status"
        aria-live="polite"
        className="pointer-events-none fixed right-4 bottom-4 z-50 flex w-[min(calc(100vw-2rem),24rem)] flex-col gap-2"
      >
        {items.map((item) => (
          <div
            key={item.id}
            className={cn(
              'pointer-events-auto flex items-start justify-between gap-3 rounded-lg border px-4 py-3 text-sm font-medium',
              item.tone === 'ok' && 'border-[var(--ok-bd)] bg-[var(--ok-bg)] text-[var(--ok-fg)]',
              item.tone === 'err' && 'border-[var(--err-bd)] bg-[var(--err-bg)] text-[var(--err-fg)]',
              item.tone === 'info' && 'border-[var(--info-bd)] bg-[var(--info-bg)] text-[var(--info-fg)]',
            )}
          >
            <span className="flex items-start gap-2">
              <span aria-hidden="true">
                {item.tone === 'ok' ? '✓' : item.tone === 'err' ? '✕' : 'ℹ'}
              </span>
              <span>{item.message}</span>
            </span>
            <button
              type="button"
              aria-label="關閉通知"
              onClick={() => dismiss(item.id)}
              className="cursor-pointer rounded p-0.5 hover:opacity-75"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error('useToast must be used within ToastProvider');
  }
  return ctx;
}

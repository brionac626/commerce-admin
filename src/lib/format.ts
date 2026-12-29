import type { components } from '@/api/schema';

export type Money = components['schemas']['Money'];
export type OrderStatus = components['schemas']['OrderStatus'];

const ZERO_DECIMAL_CURRENCIES = new Set(['TWD', 'JPY', 'KRW']);

export function formatMoney(money?: Money | null): string {
  if (!money) return '—';
  const currency = (money.currency || 'TWD').toUpperCase();
  const value = ZERO_DECIMAL_CURRENCIES.has(currency)
    ? money.amountMinor
    : money.amountMinor / 100;

  return new Intl.NumberFormat('zh-TW', {
    style: 'currency',
    currency,
    maximumFractionDigits: ZERO_DECIMAL_CURRENCIES.has(currency) ? 0 : 2,
  }).format(value);
}

export function formatDateTime(iso?: string | null): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat('zh-TW', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export function slugify(input: string): string {
  return input
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9\s-]+/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
}

export function extractProblemMessage(error: unknown, fallback = '操作失敗，請稍後再試'): string {
  if (error && typeof error === 'object') {
    const rec = error as { detail?: unknown; title?: unknown; message?: unknown };
    if (typeof rec.detail === 'string' && rec.detail.trim()) return rec.detail;
    if (typeof rec.title === 'string' && rec.title.trim()) return rec.title;
    if (typeof rec.message === 'string' && rec.message.trim()) return rec.message;
  }
  if (typeof error === 'string' && error.trim()) return error;
  return fallback;
}

export type BadgeTone = 'ok' | 'warn' | 'err' | 'info' | 'neutral';

export const ORDER_STATUS_META: Record<OrderStatus, { label: string; tone: BadgeTone; icon: string }> = {
  PENDING_PAYMENT: { label: '待付款', tone: 'warn', icon: '○' },
  PAID: { label: '已付款・待出貨', tone: 'info', icon: '●' },
  SHIPPED: { label: '已出貨', tone: 'ok', icon: '▸' },
  COMPLETED: { label: '已完成', tone: 'ok', icon: '✓' },
  CANCELLED: { label: '已取消', tone: 'err', icon: '✕' },
  REFUNDING: { label: '退款處理中', tone: 'warn', icon: '↻' },
  REFUNDED: { label: '已退款', tone: 'neutral', icon: '↩' },
};

export const PRODUCT_STATUS_META: Record<'draft' | 'active' | 'archived', { label: string; tone: BadgeTone; icon: string }> = {
  active: { label: '上架中', tone: 'ok', icon: '✓' },
  draft: { label: '草稿', tone: 'warn', icon: '○' },
  archived: { label: '已封存', tone: 'neutral', icon: '−' },
};

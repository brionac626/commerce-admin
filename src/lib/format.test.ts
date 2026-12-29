import { describe, expect, it } from 'vitest';
import {
  extractProblemMessage,
  formatMoney,
  ORDER_STATUS_META,
  PRODUCT_STATUS_META,
  slugify,
} from './format';

describe('formatMoney', () => {
  it('formats zero-decimal currencies without dividing by 100', () => {
    expect(formatMoney({ amountMinor: 1280, currency: 'TWD' })).toContain('1,280');
    expect(formatMoney({ amountMinor: 5500, currency: 'JPY' })).toContain('5,500');
  });

  it('divides decimal currencies by 100', () => {
    const formatted = formatMoney({ amountMinor: 1999, currency: 'USD' });
    expect(formatted).toContain('19.99');
  });

  it('returns em dash when money is missing', () => {
    expect(formatMoney(null)).toBe('—');
    expect(formatMoney(undefined)).toBe('—');
  });
});

describe('slugify', () => {
  it('converts mixed text into URL-safe lowercase hyphenated slugs', () => {
    expect(slugify('  Ocean Linen Shirt (2026)!  ')).toBe('ocean-linen-shirt-2026');
    expect(slugify('---Minimal--Mug---')).toBe('minimal-mug');
  });
});

describe('extractProblemMessage', () => {
  it('prefers RFC 7807 detail, then title, then message, then string, then fallback', () => {
    expect(extractProblemMessage({ detail: '庫存不足', title: 'Conflict' })).toBe('庫存不足');
    expect(extractProblemMessage({ title: 'Unauthorized' })).toBe('Unauthorized');
    expect(extractProblemMessage({ message: 'Network error' })).toBe('Network error');
    expect(extractProblemMessage('自訂錯誤')).toBe('自訂錯誤');
    expect(extractProblemMessage(null, '預設錯誤')).toBe('預設錯誤');
  });
});

describe('status metadata maps', () => {
  it('defines labels, tones, and icons for all order and product statuses', () => {
    const expectedOrders = [
      'PENDING_PAYMENT',
      'PAID',
      'SHIPPED',
      'COMPLETED',
      'CANCELLED',
      'REFUNDING',
      'REFUNDED',
    ] as const;

    for (const status of expectedOrders) {
      expect(ORDER_STATUS_META[status].label.length).toBeGreaterThan(0);
      expect(ORDER_STATUS_META[status].icon.length).toBeGreaterThan(0);
    }

    for (const status of ['active', 'draft', 'archived'] as const) {
      expect(PRODUCT_STATUS_META[status].label.length).toBeGreaterThan(0);
      expect(PRODUCT_STATUS_META[status].icon.length).toBeGreaterThan(0);
    }
  });
});

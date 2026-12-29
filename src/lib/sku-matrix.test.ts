import { describe, expect, it } from 'vitest';
import { generateSkuMatrix } from './sku-matrix';

describe('generateSkuMatrix', () => {
  it('generates full Cartesian combinations across dimensions', () => {
    const rows = generateSkuMatrix({
      prefix: 'tee-2026',
      dimensions: [
        { key: 'color', valuesText: 'Black, White' },
        { key: 'size', valuesText: 'S, M, L' },
      ],
      defaultPriceMinor: 1280,
      currency: 'twd',
      defaultStockQty: 25,
    });

    expect(rows).toHaveLength(6);
    expect(rows[0]).toEqual({
      skuCode: 'TEE-2026-BLACK-S',
      attributes: { color: 'Black', size: 'S' },
      price: { amountMinor: 1280, currency: 'TWD' },
      stockQty: 25,
      isActive: true,
    });
    expect(rows[5]?.skuCode).toBe('TEE-2026-WHITE-L');
  });

  it('normalizes prefix, trims values, ignores empty entries, and supports fullwidth commas', () => {
    const rows = generateSkuMatrix({
      prefix: '  bag / classic!!  ',
      dimensions: [
        { key: 'color', valuesText: ' Olive ， Sand ,  ' },
        { key: '   ', valuesText: 'Ignored' },
        { key: 'edition', valuesText: ' , ' },
      ],
      defaultPriceMinor: 2499.6,
      currency: 'usd',
      defaultStockQty: -3,
    });

    expect(rows).toHaveLength(2);
    expect(rows[0]?.skuCode).toBe('BAG-CLASSIC-OLIVE');
    expect(rows[1]?.skuCode).toBe('BAG-CLASSIC-SAND');
    expect(rows[0]?.price).toEqual({ amountMinor: 2500, currency: 'USD' });
    expect(rows[0]?.stockQty).toBe(0);
  });

  it('returns empty array when no valid dimensions remain', () => {
    expect(
      generateSkuMatrix({
        prefix: '',
        dimensions: [{ key: 'color', valuesText: ' , ' }],
        defaultPriceMinor: 500,
        currency: 'TWD',
        defaultStockQty: 10,
      }),
    ).toEqual([]);
  });

  it('falls back to SKU prefix and V{n} tokens for non-ASCII dimension values', () => {
    const rows = generateSkuMatrix({
      prefix: '   ',
      dimensions: [{ key: '材質', valuesText: '亞麻, 純棉' }],
      defaultPriceMinor: 900,
      currency: 'TWD',
      defaultStockQty: 5,
    });

    expect(rows).toHaveLength(2);
    expect(rows[0]?.skuCode).toBe('SKU-V1');
    expect(rows[0]?.attributes).toEqual({ 材質: '亞麻' });
    expect(rows[1]?.skuCode).toBe('SKU-V2');
    expect(rows[1]?.attributes).toEqual({ 材質: '純棉' });
  });
});

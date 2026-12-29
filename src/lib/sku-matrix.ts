export interface MatrixDimension {
  key: string;
  valuesText: string; // comma-separated values
}

export interface GeneratedSkuRow {
  skuCode: string;
  attributes: Record<string, string>;
  price: {
    amountMinor: number;
    currency: string;
  };
  stockQty: number;
  isActive: boolean;
}

export function generateSkuMatrix(params: {
  prefix: string;
  dimensions: MatrixDimension[];
  defaultPriceMinor: number;
  currency: string;
  defaultStockQty: number;
}): GeneratedSkuRow[] {
  const cleanPrefix = (params.prefix || 'SKU')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '') || 'SKU';

  const normalizedDims = params.dimensions
    .map((d) => ({
      key: d.key.trim(),
      values: d.valuesText
        .split(/[,，]/)
        .map((v) => v.trim())
        .filter(Boolean),
    }))
    .filter((d) => d.key.length > 0 && d.values.length > 0);

  if (normalizedDims.length === 0) {
    return [];
  }

  let combos: Array<Array<{ key: string; value: string }>> = [[]];
  for (const dim of normalizedDims) {
    const next: Array<Array<{ key: string; value: string }>> = [];
    for (const prefixCombo of combos) {
      for (const value of dim.values) {
        next.push([...prefixCombo, { key: dim.key, value }]);
      }
    }
    combos = next;
  }

  const currency = (params.currency || 'TWD').trim().toUpperCase().slice(0, 3);
  const priceMinor = Math.max(0, Math.round(params.defaultPriceMinor));
  const stockQty = Math.max(0, Math.round(params.defaultStockQty));

  return combos.map((entries, idx) => {
    const attributes: Record<string, string> = {};
    const codeTokens = entries.map((e) => {
      attributes[e.key] = e.value;
      const ascii = e.value.toUpperCase().replace(/[^A-Z0-9]+/g, '');
      return ascii || `V${idx + 1}`;
    });
    const skuCode = `${cleanPrefix}-${codeTokens.join('-')}`;
    return {
      skuCode,
      attributes,
      price: {
        amountMinor: priceMinor,
        currency,
      },
      stockQty,
      isActive: true,
    };
  });
}
